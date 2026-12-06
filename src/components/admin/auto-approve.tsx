'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { adminSetAutoApprove } from '@/app/actions/moderation';
import { timeAgo } from '@/lib/format';
import { Icon } from '../icons';
import { useToast } from '../toast';

export type UploadSettings = { auto_approve: boolean; updated_at: string; updated_by: string | null };

/**
 * The auto-approve switch. Admins can flip it (re-checked by admin_set_auto_approve in
 * Postgres and written to the audit log); moderators see its state. Turning it on asks
 * for a confirmation first, since uploads then go live without anyone looking.
 */
export function AutoApproveCard({ settings, canChange }: { settings: UploadSettings; canChange: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const on = settings.auto_approve;

  const flip = (next: boolean) => start(async () => {
    const r = await adminSetAutoApprove(next);
    if (!r.ok) return toast({ text: r.error, tone: 'error' });
    setConfirming(false);
    toast({ text: next ? 'Auto-approve is on. Clean uploads now go live straight away.' : 'Auto-approve is off. New uploads wait for review.', tone: 'ok' });
    router.refresh();
  });

  return (
    <section aria-labelledby="auto-title" className={`flex flex-col gap-3 rounded-xl p-4 shadow-[inset_0_0_0_1px_var(--line)] ${on ? 'bg-[color-mix(in_oklab,var(--accent)_8%,var(--surface-1))]' : 'bg-surface-1'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="auto-title" className="m-0 flex items-center gap-2 text-base font-semibold">
            Auto-approve uploads
            <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${on ? 'bg-accent text-on-accent' : 'bg-surface-3 text-ink-2'}`}>{on ? 'ON' : 'OFF'}</span>
          </h2>
          <p className="m-0 max-w-2xl text-[13.5px] text-ink-2">
            {on
              ? 'New uploads go live as soon as the creator publishes, without the review queue.'
              : 'New uploads from creators who aren’t trusted wait in the review queue for approval.'}
          </p>
          <p className="m-0 flex items-start gap-1.5 text-[13px] text-ink-3">
            <Icon name="shield" size={14} className="mt-0.5 shrink-0" />
            Either way, nothing goes live until every file passes the malware scan. Corrupt or infected files are flagged, block publishing, and alert the moderators.
          </p>
          <p className="m-0 text-[12px] text-ink-3">Last changed {timeAgo(settings.updated_at)}{settings.updated_by ? ` by @${settings.updated_by}` : ''}.</p>
        </div>
        {canChange ? (
          <button type="button" role="switch" aria-checked={on} aria-label="Auto-approve uploads" disabled={pending}
                  onClick={() => (on ? flip(false) : setConfirming(true))}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-accent' : 'bg-surface-3'} disabled:opacity-60`}>
            <span className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-7' : 'translate-x-1'}`} />
          </button>
        ) : <span className="text-[12px] text-ink-3">Only admins can change this.</span>}
      </div>
      {confirming && !on && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 p-3 text-[13.5px]">
          <span className="min-w-0 flex-1">Turn on? Uploads that pass the scan will be public immediately, before anyone reviews them. Templates already in the queue stay there.</span>
          <button type="button" disabled={pending} onClick={() => setConfirming(false)} className="btn btn-ghost h-9 px-3">Cancel</button>
          <button type="button" disabled={pending} onClick={() => flip(true)} className="btn btn-primary h-9 px-3">Turn on</button>
        </div>
      )}
    </section>
  );
}
