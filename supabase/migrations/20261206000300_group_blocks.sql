-- Blocks now hold inside groups too: a group can't contain two people where one
-- has blocked the other. Before, only the person adding was checked against the
-- people they added, so a mutual friend could put A and someone A blocked in one
-- group, and their messages reached each other there.

-- Everyone in p_users must be a friend of p_by, not blocked either way with p_by,
-- and not blocked either way with anyone else in p_users or in p_others.
create or replace function public.check_addable(p_by uuid, p_users uuid[], p_others uuid[] default '{}')
returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_m uuid;
begin
  foreach v_m in array p_users loop
    if not public.are_friends(p_by, v_m) or public.is_blocked_between(p_by, v_m)
       or not exists (select 1 from public.profiles where id = v_m and deleted_at is null) then
      raise exception 'You can only add your friends (people who follow you back).' using errcode = '42501';
    end if;
  end loop;
  if exists (
    select 1 from public.user_blocks b
     where (b.user_id = any (p_users) and (b.blocked_id = any (p_users) or b.blocked_id = any (coalesce(p_others, '{}'))))
        or (b.blocked_id = any (p_users) and b.user_id = any (coalesce(p_others, '{}')))
  ) then
    raise exception 'Some of these people have blocked each other, so they can''t be in the same group.' using errcode = '42501';
  end if;
end $$;
-- The old two-argument version is replaced by the defaulted one above.
drop function public.check_addable(uuid, uuid[]);
revoke execute on function public.check_addable(uuid, uuid[], uuid[]) from public, anon, authenticated;

-- add_group_members: unchanged, except the newcomers are also checked against the current members.
create or replace function public.add_group_members(p_conversation uuid, p_members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := public.require_verified_user();
  v_role  text;
  v_new   uuid[];
  v_names text;
begin
  -- Lock the group so two admins adding at once can't go past the size limit.
  perform 1 from public.conversations where id = p_conversation and kind = 'group' for update;
  v_role := public.group_role(p_conversation, v_uid);
  if v_role is null then raise exception 'Group not found.' using errcode = 'P0002'; end if;
  if v_role <> 'admin' then raise exception 'Only group admins can add people.' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct m), '{}') into v_new
    from unnest(coalesce(p_members, '{}'::uuid[])) m
   where m is not null
     and not exists (select 1 from public.group_members g where g.conversation_id = p_conversation and g.user_id = m);
  if cardinality(v_new) = 0 then raise exception 'They are already in the group.' using errcode = '23514'; end if;
  if (select count(*) from public.group_members where conversation_id = p_conversation) + cardinality(v_new) > 10 then
    raise exception 'Groups can have up to 10 people.' using errcode = '23514';
  end if;
  perform public.check_addable(v_uid, v_new,
    (select coalesce(array_agg(user_id), '{}') from public.group_members where conversation_id = p_conversation));
  insert into public.group_members (conversation_id, user_id, role, added_by)
  select p_conversation, m, 'member', v_uid from unnest(v_new) m;
  select string_agg(display_name, ', ' order by lower(display_name)) into v_names from public.profiles where id = any (v_new);
  perform public.post_group_notice(p_conversation, v_uid, public.display_name_of(v_uid) || ' added ' || v_names);
end $$;
