'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { quickSearch, type QuickResults } from '@/app/actions/search';
import { Avatar } from './bits';
import { Cover } from './cover';
import { Icon, type IconName } from './icons';

const SHORTCUTS: [string, string, IconName][] = [
  ['/c/websites', 'Websites', 'globe'],
  ['/c/mobile-apps', 'Mobile apps', 'phone'],
  ['/c/ui-kits', 'UI kits', 'grid'],
  ['/c/inspo', 'Inspo', 'sparkle'],
  ['/ranking', 'Ranking', 'trophy'],
  ['/community', 'Community', 'comment'],
];

/**
 * Header search. A single icon in the header; opening it shows a panel under the
 * header (never over the navigation) with live template and creator results as you
 * type, and shortcuts while it's empty. Ctrl/Cmd+K opens it, Escape or a click
 * outside closes it, Enter searches all of Explore. Arrow keys move through results.
 */
export function HeaderSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<QuickResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const seq = useRef(0);

  // Closing puts keyboard focus back on the search button, where it came from.
  const close = () => { setOpen(false); setActive(-1); requestAnimationFrame(() => triggerRef.current?.focus()); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    // Keep the page from scrolling underneath while the panel is open.
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = prev; };
  }, [open]);

  const onType = (v: string) => {
    setQ(v);
    setActive(-1);
    const n = ++seq.current;
    if (v.trim().replace(/^@/, '').length < 2) { setResults(null); setLoading(false); return; }
    setLoading(true);
    setTimeout(async () => {
      if (n !== seq.current) return;
      const r = await quickSearch(v).catch(() => ({ templates: [], creators: [] }));
      if (n !== seq.current) return;
      setResults(r);
      setLoading(false);
    }, 180);
  };

  // Every selectable row, in order, for arrow-key navigation.
  const items: { href: string; key: string }[] = results
    ? [...results.templates.map((t) => ({ href: `/t/${t.slug}`, key: `t-${t.id}` })), ...results.creators.map((c) => ({ href: `/@${c.username}`, key: `c-${c.username}` }))]
    : SHORTCUTS.map(([href]) => ({ href, key: href }));
  const go = (href: string) => { close(); router.push(href); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') {
      // Keep Tab inside the panel while it's open (it's a modal dialog).
      const f = [...(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input') ?? [])];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter' && active >= 0 && items[active]) { e.preventDefault(); go(items[active].href); }
  };
  const isActive = (key: string) => active >= 0 && items[active]?.key === key;
  const rowCls = (key: string) => `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${isActive(key) ? 'bg-surface-2' : 'hover:bg-surface-2'}`;
  const term = q.trim();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Search (Ctrl+K)"
        title="Search (Ctrl+K)"
        className="group inline-flex h-10 items-center gap-2 rounded-md px-2.5 text-ink-2 hover:bg-surface-2 hover:text-ink"
      >
        <Icon name="search" size={19} />
        <kbd className="hidden rounded-[5px] px-1.5 py-[2px] font-mono text-[10.5px] text-ink-3 shadow-[inset_0_0_0_1px_var(--line)] xl:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
          <div aria-hidden="true" onMouseDown={close} className="search-backdrop absolute inset-0 bg-[color-mix(in_oklab,var(--canvas)_55%,transparent)] backdrop-blur-[3px]" />
          <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Search Yowkly"
               className="search-panel relative mx-auto mt-[72px] flex max-h-[min(70vh,560px)] w-[min(640px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-e3 ring-1 ring-line max-md:mt-2">
            <form action="/explore" onSubmit={(e) => { e.preventDefault(); go(term ? `/explore?q=${encodeURIComponent(term)}` : '/explore'); }}
                  className="flex items-center gap-3 border-b border-line px-4">
              <Icon name="search" size={18} className={`shrink-0 ${loading ? 'animate-pulse text-accent-ink' : 'text-ink-3'}`} />
              <label htmlFor="site-search" className="sr-only">Search templates, creators and stacks</label>
              <input
                ref={inputRef}
                id="site-search"
                type="search"
                name="q"
                value={q}
                onChange={(e) => onType(e.target.value)}
                placeholder="Search templates, creators, stacks…"
                autoComplete="off"
                role="combobox"
                aria-expanded="true"
                aria-controls="search-results"
                className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-3"
              />
              <button type="button" onClick={close} className="rounded-[5px] px-1.5 py-[3px] font-mono text-[11px] text-ink-3 shadow-[inset_0_0_0_1px_var(--line)] hover:text-ink" aria-label="Close search">Esc</button>
            </form>

            <div id="search-results" className="min-h-0 flex-1 overflow-y-auto p-2">
              {!results ? (
                <section aria-label="Jump to">
                  <h3 className="m-0 px-3 pt-2 pb-1.5 text-[12px] font-medium text-ink-3">Jump to</h3>
                  <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0 sm:grid-cols-3">
                    {SHORTCUTS.map(([href, label, icon], i) => (
                      <li key={href} className="search-item" style={{ animationDelay: `${i * 25}ms` }}>
                        <Link href={href} onClick={close} className={rowCls(href)}>
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-accent-ink"><Icon name={icon} size={16} /></span>
                          <span className="truncate text-[14px]">{label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="m-0 px-3 pt-3 pb-1 text-[12.5px] text-ink-3">Type at least 2 letters. Part of a word is enough, so “port” finds “portfolio”.</p>
                </section>
              ) : results.templates.length === 0 && results.creators.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <Icon name="search" size={26} className="text-ink-3" />
                  <p className="m-0 text-ink-2">Nothing matches “{term}”.</p>
                  <p className="m-0 text-[13px] text-ink-3">Try a stack like “next” or a style like “minimal”.</p>
                </div>
              ) : (
                <>
                  {results.templates.length > 0 && (
                    <section aria-label="Templates">
                      <h3 className="m-0 px-3 pt-2 pb-1.5 text-[12px] font-medium text-ink-3">Templates</h3>
                      <ul className="m-0 list-none p-0">
                        {results.templates.map((t, i) => (
                          <li key={t.id} className="search-item" style={{ animationDelay: `${i * 30}ms` }}>
                            <Link href={`/t/${t.slug}`} onClick={close} className={rowCls(`t-${t.id}`)}>
                              <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md"><Cover seed={t.slug} title={t.title} coverPath={t.cover_path} kind={t.category_kind} /></span>
                              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                                <span className="truncate text-[14px] font-medium">{t.title}</span>
                                <span className="truncate text-[12.5px] text-ink-3">{t.category_name ?? 'Template'} · @{t.owner_username}</span>
                              </span>
                              <Icon name="arrowRight" size={15} className="shrink-0 text-ink-3" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {results.creators.length > 0 && (
                    <section aria-label="Creators">
                      <h3 className="m-0 px-3 pt-3 pb-1.5 text-[12px] font-medium text-ink-3">Creators</h3>
                      <ul className="m-0 list-none p-0">
                        {results.creators.map((c, i) => (
                          <li key={c.username} className="search-item" style={{ animationDelay: `${(results.templates.length + i) * 30}ms` }}>
                            <Link href={`/@${c.username}`} onClick={close} className={rowCls(`c-${c.username}`)}>
                              <Avatar name={c.display_name} path={c.avatar_path} seed={c.username} size={32} />
                              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                                <span className="truncate text-[14px] font-medium">{c.display_name}</span>
                                <span className="truncate text-[12.5px] text-ink-3">@{c.username}</span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>

            {term.length >= 2 && (
              <button type="button" onClick={() => go(`/explore?q=${encodeURIComponent(term)}`)}
                      className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-left text-[13.5px] text-accent-ink hover:bg-surface-2">
                <span className="truncate">See all results for “{term}” in Explore</span>
                <span className="shrink-0 font-mono text-[11px] text-ink-3">Enter</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
