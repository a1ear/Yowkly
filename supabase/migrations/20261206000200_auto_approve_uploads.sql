-- Auto-approve uploads (an admin switch) and staff alerts for flagged files.
--
-- With the switch on, a creator's upload goes live as soon as they publish it,
-- without waiting in the review queue. The malware scan is still the gate:
-- publish_version refuses while ANY file of the version is not 'clean'
-- (pending, scanning, infected or rejected), so a corrupt or infected file can
-- never be auto-published. When the scanner flags a file, every moderator and
-- admin now gets a notification as well as the creator.
--
-- Only admins can flip the switch; every change is written to the audit log.
-- Moderators and sub-admins can see whether it is on.

create table public.site_settings (
  id                    uuid primary key default gen_random_uuid(),
  singleton             boolean not null default true unique check (singleton),
  auto_approve_uploads  boolean not null default false,
  updated_by            uuid references public.profiles (id) on delete set null,
  updated_at            timestamptz not null default now()
);
insert into public.site_settings default values;

alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
-- No policies: clients never touch the table; the functions below do.

-- The upload settings, for staff (admin, moderator or sub-admin). Null for everyone else.
create function public.upload_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.my_staff_role() is not null then
    (select jsonb_build_object(
              'auto_approve', s.auto_approve_uploads,
              'updated_at', s.updated_at,
              'updated_by', p.username::text)
       from public.site_settings s left join public.profiles p on p.id = s.updated_by
      limit 1)
  end;
$$;

create function public.admin_set_auto_approve(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.require_user(); v_id uuid;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update public.site_settings
     set auto_approve_uploads = coalesce(p_on, false), updated_by = v_uid, updated_at = now()
   where auto_approve_uploads is distinct from coalesce(p_on, false)
  returning id into v_id;
  if v_id is null then return; end if; -- already in that state
  insert into public.moderation_log (actor_id, action, target_type, target_id)
  values (v_uid, case when p_on then 'auto_approve_on' else 'auto_approve_off' end, 'site_settings', v_id);
end $$;

-- publish_version: unchanged except that the auto-approve switch, like trusted
-- status, sends a first publish straight to 'published'.
create or replace function public.publish_version(p_version uuid, p_attest boolean)
returns public.template_status
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := public.require_verified_user();
  v_ver     record;
  v_tpl     record;
  v_trust   smallint;
  v_auto    boolean;
  v_status  public.template_status;
begin
  select * into v_ver from public.template_versions where id = p_version for update;
  if v_ver.id is null or v_ver.owner_id <> v_uid then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  if v_ver.status <> 'draft' then
    raise exception 'This version is already published' using errcode = '42501';
  end if;
  select * into v_tpl from public.templates where id = v_ver.template_id for update;
  if v_tpl.status = 'removed' then
    raise exception 'This template was removed by a moderator' using errcode = '42501';
  end if;
  if not coalesce(p_attest, false) then
    raise exception 'Confirm that you own the rights to this work' using errcode = '23514';
  end if;
  if v_tpl.category_id is null then
    raise exception 'Choose a category' using errcode = '23514';
  end if;
  if v_ver.license_code is null then
    raise exception 'Choose a license' using errcode = '23514';
  end if;
  if not exists (select 1 from public.template_media where template_id = v_tpl.id and kind = 'cover') then
    raise exception 'Add a cover image' using errcode = '23514';
  end if;
  -- The scan gate. Auto-approve never skips this: a flagged or unscanned file blocks publishing.
  if exists (select 1 from public.template_files where version_id = p_version and scan_status <> 'clean') then
    raise exception 'Every file must pass the malware scan. Remove rejected files and wait for scans to finish.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.template_files where version_id = p_version)
     and not exists (select 1 from public.template_links where template_id = v_tpl.id)
     and v_tpl.demo_url is null then
    raise exception 'Add at least one file, source link or demo URL' using errcode = '23514';
  end if;

  update public.template_versions
     set status = 'published', published_at = now(), rights_attested_at = now()
   where id = p_version;

  select trust_level into v_trust from public.profiles where id = v_uid;
  select coalesce(bool_or(auto_approve_uploads), false) into v_auto from public.site_settings;
  v_status := v_tpl.status;
  if v_tpl.status = 'draft' then
    v_status := case when v_trust >= 1 or v_auto then 'published' else 'pending_review' end;
  end if;

  update public.templates
     set current_version_id = p_version,
         status = v_status,
         status_reason = null,
         published_at = case when v_status = 'published' then coalesce(published_at, now()) else published_at end
   where id = v_tpl.id;
  return v_status;
end $$;

-- complete_scan: unchanged, plus a 'file_flagged' notification to every moderator and admin
-- (other than the uploader, who already gets 'scan_failed') when a file is rejected or infected.
create or replace function public.complete_scan(
  p_file uuid, p_status public.scan_status, p_new_path text, p_sha256 text,
  p_manifest jsonb, p_report jsonb, p_reject_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_f record;
begin
  if p_status not in ('clean', 'infected', 'rejected') then
    raise exception 'Invalid final scan status' using errcode = '22023';
  end if;
  select id, owner_id, template_id, original_name into v_f
    from public.template_files where id = p_file and scan_status = 'scanning' for update;
  if v_f.id is null then
    raise exception 'File is not being scanned' using errcode = 'P0002';
  end if;
  update public.template_files set
    scan_status   = p_status,
    scanned_at    = now(),
    bucket        = case when p_status = 'clean' then 'template-files' else bucket end,
    storage_path  = case when p_status = 'clean' then p_new_path else storage_path end,
    sha256        = p_sha256,
    manifest      = case when p_status = 'clean' then p_manifest else null end,
    scan_report   = p_report,
    reject_reason = case when p_status = 'clean' then null else p_reject_reason end
  where id = p_file;
  if p_status <> 'clean' then
    perform public.notify(v_f.owner_id, 'scan_failed', null, v_f.template_id, null,
                          jsonb_build_object('file', v_f.original_name, 'reason', p_reject_reason));
    insert into public.notifications (user_id, type, actor_id, template_id, data)
    select distinct r.user_id, 'file_flagged'::public.notification_type, v_f.owner_id, v_f.template_id,
           jsonb_build_object('file', v_f.original_name, 'reason', p_reject_reason, 'status', p_status)
      from public.user_roles r
     where r.role in ('moderator', 'admin') and r.user_id <> v_f.owner_id;
  end if;
end $$;

revoke execute on function public.upload_settings(), public.admin_set_auto_approve(boolean) from public, anon;
grant execute on function public.upload_settings(), public.admin_set_auto_approve(boolean) to authenticated;
