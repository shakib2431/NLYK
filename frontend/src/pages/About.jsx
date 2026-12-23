import { Link } from 'react-router-dom';
import ResponsiveImage from '@/components/ResponsiveImage';
import { Reveal } from '@/components/Reveal';
import { useSeo } from '@/hooks/useSeo';

const storySections = [
  {
    number: '01',
    label: 'THE PROBLEM',
    title: 'SO WE STARTED MAKING OUR OWN.',
    copy: [
      'NAलAYAK began with a simple frustration.',
      'If the streetwear we wanted didn’t exist, we would create it ourselves.',
      'Not another copy of what was already everywhere. Not another design made simply because it was trending.',
      'Something with its own identity.',
    ],
  },
  {
    number: '02',
    label: 'THE NAME',
    title: 'WE OWNED THE LABEL.',
    copy: [
      'NAलAYAK is a word people use for someone who refuses to follow the expected path.',
      'We chose to own it.',
      'Because being called NAलAYAK was never really about being useless.',
      'It was about refusing to become what everyone else expected.',
    ],
  },
  {
    number: '03',
    label: 'THE INFLUENCE',
    title: 'ROOTED IN PEOPLE. INSPIRED EVERYWHERE.',
    copy: [
      'We are rooted in India and shaped by the people who make every city their own.',
      'Real people, real movement and real lives shape what we create.',
      'We draw inspiration from Japanese streetwear and carry a darker, gothic heart.',
      'But we are not trying to copy Tokyo, London or New York.',
      'We are building something that could only come from here.',
    ],
  },
];

export default function About() {
  useSeo(
    'About — The Story of NAलAYAK',
    'The NAलAYAK story: rooted in India, inspired everywhere, and made for the ones who never fit the mould.'
  );

  return (
    <main data-testid="about-page" className="overflow-hidden bg-paper text-ink">
      <section className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 md:py-24 lg:px-10 lg:py-28">
        <Reveal y={14}>
          <div className="mb-8 flex items-center gap-4 sm:mb-10">
            <span aria-hidden="true" className="h-px w-12 bg-rust" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-rust">
              THE STORY OF NAलAYAK
            </p>
          </div>

          <h1 className="max-w-[11ch] font-display text-[clamp(2.65rem,7.6vw,7.25rem)] font-black uppercase leading-[0.88] tracking-[-0.055em] text-ink">
            <span className="block">WE DIDN’T FIND WHAT WE WANTED TO WEAR.</span>
            <span className="mt-2 block sm:mt-3">SO WE DECIDED TO MAKE IT.</span>
          </h1>

          <div className="mt-8 max-w-[720px] space-y-1 text-[15px] leading-relaxed text-ink/80 sm:text-[17px] md:mt-10">
            <p>We kept seeing the same streetwear everywhere — the same oversized tees, the same anime prints and the same recycled quotes.</p>
            <p>Everything felt copied. Everything felt safe. Everything felt predictable.</p>
            <p>And none of it felt like it was made for us.</p>
          </div>
        </Reveal>
      </section>

      <section className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-10">
        {storySections.map((section) => (
          <Reveal key={section.number} y={18}>
            <article className="border-t border-line py-16 sm:py-20 md:py-24">
              <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-rust">
                {section.number} / {section.label}
              </p>
              <h2 className="max-w-[18ch] font-display text-[clamp(2.25rem,5vw,5.25rem)] font-black uppercase leading-[0.92] tracking-[-0.035em] text-ink">
                {section.title}
              </h2>
              <div className="mt-7 max-w-[720px] space-y-3 text-[15px] leading-relaxed text-smoke sm:text-[17px] md:mt-9">
                {section.copy.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </article>
          </Reveal>
        ))}
      </section>

      <section className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-10">
        <Reveal y={18}>
          <article className="border-t border-line py-16 sm:py-20 md:py-24">
            <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-rust">
              04 / THE APPROACH
            </p>
            <h2 className="max-w-[18ch] font-display text-[clamp(2.25rem,5vw,5.25rem)] font-black uppercase leading-[0.92] tracking-[-0.035em] text-ink">
              LESS, BUT BETTER.
            </h2>
            <div className="mt-7 max-w-[720px] space-y-3 text-[15px] leading-relaxed text-smoke sm:text-[17px] md:mt-9">
              <p>We believe in limited releases and intentional designs.</p>
              <p>No endless repetition.</p>
              <p>No designs created simply because everyone else is making them.</p>
              <p>Every piece should have a reason to exist. Every drop should feel like it belongs to a particular moment.</p>
            </div>
          </article>

          <figure>
            <ResponsiveImage
              src="/editorial/03-fig02-atelier-garment-rail-desktop.jpg"
              mobileSrc="/editorial/04-fig02-atelier-garment-rail-mobile.jpg"
              alt="Dragon hoodie and crewneck on a garment rail in the NALAYAK atelier"
              loading="lazy"
              sizes="(max-width: 1380px) 100vw, 1380px"
              className="block h-auto w-full object-cover"
            />
            <figcaption className="mt-4 text-[9px] font-semibold uppercase tracking-[0.18em] text-smoke sm:text-[10px]">
              FIG. 02 — THE ATELIER
            </figcaption>
          </figure>
        </Reveal>
      </section>

      <section className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 md:py-24 lg:px-10 lg:py-28">
        <Reveal y={18}>
          <article>
            <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-rust">
              05 / THE COMMUNITY
            </p>
            <h2 className="max-w-[18ch] font-display text-[clamp(2.25rem,5vw,5.25rem)] font-black uppercase leading-[0.92] tracking-[-0.035em] text-ink">
              YOU MIGHT JUST BELONG HERE.
            </h2>
            <div className="mt-7 max-w-[720px] space-y-3 text-[15px] leading-relaxed text-smoke sm:text-[17px] md:mt-9">
              <p>NAलAYAK is for the ones who were told they were too different, too difficult or too much.</p>
              <p>The ones who never quite fit the mould.</p>
              <p>We are not simply building another clothing label.</p>
              <p>We are building a community around identity, individuality and the freedom to be unapologetically yourself.</p>
            </div>
          </article>
        </Reveal>
      </section>

      <Link
        to="/new-arrivals"
        data-testid="about-closing-band"
        className="block w-full bg-ink px-5 py-12 text-center text-paper transition-colors hover:bg-charcoal sm:py-14 md:py-16"
      >
        <h2 className="font-display text-[clamp(1.8rem,4.5vw,4.25rem)] font-black uppercase leading-[0.95] tracking-tight">
          NO COPIES. NO RE-RUNS. JUST OUR OWN WAY.
        </h2>
        <p className="mt-4 text-[clamp(1.15rem,2.5vw,2rem)] font-bold uppercase tracking-tight text-paper">
          THIS IS NAलAYAK.
        </p>
        <p className="mt-3 text-[12px] leading-relaxed text-paper/75 sm:text-[14px]">
          And if you’ve ever felt a little out of place, you might just belong here.
        </p>
      </Link>
    </main>
  );
}
