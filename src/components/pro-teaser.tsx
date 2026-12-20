import { Icon } from './icons';

/** Teaser for the paid creator plan. No checkout yet: billing is not built. */
export function ProTeaser() {
  const perks: [string, string, string][] = [
    ['upload', 'More room', 'Higher upload limits and bigger files.'],
    ['grid', 'Real analytics', 'Views, downloads and votes over time, and where visitors come from.'],
    ['lock', 'Private templates', 'Unlisted work you share by link only.'],
    ['sparkle', 'Stand out', 'Pro badge, custom profile banner and pinned templates.'],
  ];
  return (
    <section aria-labelledby="pro-teaser" className="mx-auto mt-24 max-w-[1440px] px-4 md:px-10">
      <div className="hero-glow relative overflow-hidden rounded-3xl p-8 shadow-[inset_0_0_0_1px_var(--line)] md:p-12">
        <div className="flex flex-col gap-3">
          <span className="eyebrow inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 shadow-[inset_0_0_0_1px_var(--line)]">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />Coming soon
          </span>
          <h2 id="pro-teaser" className="reveal m-0 font-display text-[40px] leading-none font-normal tracking-[-0.02em] md:text-[64px]">
            Yowkly <em className="text-accent-ink">Pro</em>
          </h2>
          <p className="m-0 max-w-xl text-[17px] text-ink-2">
            For creators who ship a lot. Yowkly stays free to browse, vote and publish. Pro adds more for people who want it.
          </p>
        </div>
        <ul className="m-0 mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {perks.map(([icon, title, body], i) => (
            <li key={title} className="reveal card-hover flex flex-col gap-2 rounded-2xl bg-surface-1 p-5 shadow-[inset_0_0_0_1px_var(--line)]" style={{ animationDelay: `${i * 80}ms` }}>
              <Icon name={icon as 'bit'} size={22} className="text-accent-ink" />
              <span className="font-semibold">{title}</span>
              <span className="text-[15px] text-ink-2">{body}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
