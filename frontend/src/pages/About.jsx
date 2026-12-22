import { Link } from 'react-router-dom';
import ResponsiveImage from '@/components/ResponsiveImage';
import { useSeo } from '@/hooks/useSeo';

const pillars = [
  { num: '01', title: 'MADE IN INDIA', text: 'Cut and finished in our Kolkata atelier.' },
  { num: '02', title: 'LIMITED BY DESIGN', text: 'Small drops. Pre-order only. Then it’s gone.' },
  { num: '03', title: 'NOT FOR EVERYONE', text: 'No trends. No repeats. Welcome to the wrong crowd.' },
];

export default function About() {
  useSeo(
    'About — Brand Manifesto',
    'Born in Kolkata. Built different, worn different.'
  );

  return (
    <main
      data-testid="about-page"
      className="overflow-hidden bg-paper text-ink"
    >
      <section className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 md:py-24 lg:px-10 lg:py-28">
        <div className="mb-8 flex items-center gap-4 sm:mb-10">
          <span aria-hidden="true" className="h-px w-12 bg-rust" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-rust">
            THE MANIFESTO
          </p>
        </div>

        <h1 className="font-display text-[clamp(3.35rem,8.2vw,7.5rem)] font-black uppercase leading-[0.82] tracking-[-0.055em] text-ink">
          <span className="block whitespace-nowrap">WE DON’T MAKE</span>
          <span className="block whitespace-nowrap">CLOTHES FOR</span>
          <span className="block whitespace-nowrap">EVERYONE.</span>
        </h1>

        <div className="mt-8 space-y-1 text-[15px] leading-relaxed text-ink/80 sm:text-[17px] md:mt-10">
          <p>Born in Kolkata. Built different, worn different.</p>
          <p>Heavyweight fabric. Limited drops. No restocks.</p>
          <p>If you have to ask if it’s for you — it isn’t.</p>
        </div>
      </section>

      <section className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-10">
        <figure>
          <ResponsiveImage
            src="/editorial/nalayak-about-rooftop-story-premium-desktop.jpg"
            mobileSrc="/editorial/nalayak-about-rooftop-story-premium-mobile.jpg"
            alt="NALAYAK models overlooking Kolkata at golden hour"
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 1380px) 100vw, 1380px"
            className="block h-auto w-full"
          />
          <figcaption className="mt-4 flex items-center justify-between gap-4 text-[9px] font-semibold uppercase tracking-[0.18em] text-smoke sm:text-[10px]">
            <span>FIG. 01 — KOLKATA ROOTED</span>
            <span className="text-right">RAW LIGHT. QUIET REBELLION.</span>
          </figcaption>
        </figure>
      </section>

      <section className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 md:py-24 lg:px-10 lg:py-28">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8 lg:gap-12">
          {pillars.map((pillar) => (
            <article key={pillar.num}>
              <span aria-hidden="true" className="mb-5 block h-px w-12 bg-rust" />
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[12px] font-bold tracking-[0.16em] text-rust">
                  {pillar.num}
                </span>
                <h2 className="font-display text-xl font-black uppercase leading-none tracking-tight text-ink sm:text-2xl">
                  {pillar.title}
                </h2>
              </div>
              <p className="mt-5 max-w-[30ch] text-[14px] leading-relaxed text-smoke sm:text-[15px]">
                {pillar.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1380px] px-5 pb-16 sm:px-8 md:pb-24 lg:px-10 lg:pb-28">
        <figure>
          <ResponsiveImage
            src="/editorial/nalayak-about-atelier-craft-premium-desktop.jpg"
            mobileSrc="/editorial/nalayak-about-atelier-craft-premium-mobile.jpg"
            alt="Hands finishing a Crimson Dragon hoodie in the NALAYAK atelier"
            loading="lazy"
            sizes="(max-width: 1380px) 100vw, 1380px"
            className="block h-auto w-full"
          />
          <figcaption className="mt-4 text-[9px] font-semibold uppercase tracking-[0.18em] text-smoke sm:text-[10px]">
            FIG. 02 — THE ATELIER
          </figcaption>
        </figure>
      </section>

      <Link
        to="/new-arrivals"
        data-testid="about-first-drop-band"
        className="block w-full bg-ink px-5 py-12 text-center text-paper transition-colors hover:bg-charcoal sm:py-14 md:py-16"
      >
        <h2 className="font-display text-[clamp(1.8rem,4.5vw,4.25rem)] font-black uppercase leading-none tracking-tight">
          THE FIRST DROP IS OPEN.
        </h2>
        <p className="mt-4 text-[12px] text-paper/75 sm:text-[14px]">
          Pre-orders close soon. No restocks.
        </p>
      </Link>
    </main>
  );
}
