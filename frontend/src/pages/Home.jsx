import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import ProductCard from '@/components/ProductCard';
import SectionHeader from '@/components/SectionHeader';
import { Reveal } from '@/components/Reveal';
import { useLiveCatalog } from '@/services/catalog';
import {
  hero, manifesto, campaign, story, newsletter, categoryTiles, customDesign, formatINR, img,
} from '@/data/storeData';
import CustomerReviews from '@/components/CustomerReviews';
import { useSeo } from '@/hooks/useSeo';

function StandardHero() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const slides = [
    {
      desktop: '/hero/hero-everyday-nalayak.jpg',
      mobile: '/hero/hero-everyday-nalayak.jpg',
      kicker: hero.kicker,
      lines: hero.lines,
      copy: hero.copy,
      primary: hero.primary,
      secondary: hero.secondary,
    },
    {
      desktop: '/hero/hero-chaos-edit.jpg',
      mobile: '/hero/hero-chaos-edit.jpg',
      kicker: 'BUILT DIFFERENT / WORN DIFFERENT',
      lines: ['THE WRONG', 'CROWD.'],
      copy: 'Statement pieces for people who were never interested in blending in.',
      primary: { label: 'SHOP THE FULL RACK', to: '/all' },
      secondary: { label: 'EXPLORE COLLECTIONS', to: '/collections' },
    },
    {
      desktop: '/hero/hero-after-hours.jpg',
      mobile: '/hero/hero-after-hours.jpg',
      kicker: 'YOUR STYLE / YOUR RULES',
      lines: ['WEAR IT', 'WRONG.'],
      copy: 'Streetwear for making your own rules and taking up your own space.',
      primary: { label: 'SHOP NEW ARRIVALS', to: '/new-arrivals' },
      secondary: { label: 'MEET THE ATELIER', to: '/about' },
    },
  ];
  const activeSlide = slides[activeIndex];

  useEffect(() => {
    if (reduceMotion) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [reduceMotion, slides.length]);

  return (
    <section
      className="relative isolate min-h-[min(70svh,720px)] overflow-hidden bg-ink text-paper"
      data-testid="hero"
      aria-roledescription="carousel"
      aria-label="Featured collections"
    >
      {slides.map((slide, index) => (
        <picture
          key={slide.desktop}
          className={`absolute inset-0 -z-20 transition-opacity duration-700 ${
            index === activeIndex ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        >
          <source media="(max-width: 767px)" srcSet={slide.mobile} />
          <img
            src={slide.desktop}
            alt=""
            loading={index === 0 ? 'eager' : 'lazy'}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            className="h-full min-h-[min(70svh,720px)] w-full object-cover object-center saturate-[0.82]"
          />
        </picture>
      ))}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/75 via-ink/30 to-ink/5 md:from-ink/70 md:via-ink/15" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/35 via-transparent to-ink/10" />
      <div className="mx-auto flex min-h-[min(70svh,720px)] max-w-[1600px] items-end px-5 pb-12 pt-16 sm:px-8 sm:pb-16 md:items-end md:px-12 md:pb-20 md:pt-24">
        <div key={activeIndex} className={`max-w-3xl ${reduceMotion ? '' : 'animate-in fade-in duration-500'}`}>
          <p className="mb-4 text-[10px] font-semibold tracking-[0.22em] text-paper/85 sm:text-xs">
            {activeSlide.kicker}
          </p>
          <h1 className="font-display text-[clamp(2rem,3.5vw,3rem)] font-black uppercase leading-[1] tracking-[-0.035em]">
            {activeSlide.lines.join(' ')}
          </h1>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-paper/85 sm:text-base">
            {activeSlide.copy}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={activeSlide.primary.to}
              className="border border-paper bg-paper px-6 py-3.5 text-[10px] font-semibold tracking-[0.2em] text-ink transition-colors hover:bg-transparent hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              {activeSlide.primary.label}
            </Link>
            <Link
              to={activeSlide.secondary.to}
              className="border border-paper/75 bg-ink/10 px-6 py-3.5 text-[10px] font-semibold tracking-[0.2em] text-paper backdrop-blur-sm transition-colors hover:bg-paper hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              {activeSlide.secondary.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function EditorialMarquee() {
  return (
    <div className="border-y border-ink bg-ink text-paper" data-testid="editorial-marquee">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 divide-y divide-paper/20 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 md:px-8">
        {['MADE IN INDIA', 'KOLKATA ROOTED', 'NOT FOR EVERYONE'].map((item, index) => (
          <div key={item} className="flex items-center justify-between py-3 text-[10px] font-semibold tracking-[0.24em] sm:justify-center sm:py-4">
            <span>{item}</span>
            <span className="font-sans font-semibold text-paper/45 sm:hidden">0{index + 1}</span>
            <span aria-hidden="true" className="hidden px-5 text-paper/35 sm:inline">✦</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function NalayakEdit({ collections }) {
  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto" data-testid="nalayak-edit">
      <SectionHeader title="COLLECTIONS" linkTo="/collections" linkLabel="VIEW ALL" />
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 md:gap-3.5">
        {collections.map((c, i) => (
          <Reveal
            key={c.slug}
            delay={i * 0.08}
            className={collections.length === 3 ? 'md:col-span-4' : i % 2 === 0 ? 'md:col-span-7' : 'md:col-span-5'}
          >
            <Link
              to={`/collections/${c.slug}`}
              data-testid={`collection-tile-${c.slug}`}
              className="home-dimensional-card group relative block overflow-hidden bg-ink aspect-[4/3] md:aspect-auto md:h-[480px]"
            >
              <SafeImg
                id={c.image} w={1200} alt={c.title}
                className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-paper">
                <h3 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-4xl">{c.title}</h3>
                {c.desc && <p className="mt-2 max-w-sm text-xs md:text-sm text-paper/70 leading-relaxed">{c.desc}</p>}
                <span className="mt-4 inline-block text-[11px] tracking-[0.25em] border-b border-paper pb-1 group-hover:translate-x-1 transition-transform duration-300">
                  EXPLORE →
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Categories({ categories }) {
  const tiles = useMemo(() => {
    const list = (categories || [])
      .filter((c) => c.is_active !== false)
      .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
    if (list.length > 0) {
      return list.map((c) => ({
        label: (c.name || c.title || c.slug || 'SHOP').toUpperCase(),
        spec: c.subtitle || c.kicker || c.desc || 'ATELIER ESSENTIAL',
        image: c.image || '/products/crimson-dragon-hoodie-front.jpg',
        to: c.to || (c.slug === 'custom-design' ? '/custom-design' : `/${c.slug}`),
      }));
    }
    return categoryTiles;
  }, [categories]);

  if (tiles.length === 0) return null;

  return (
    <section className="py-8 md:py-14 border-t border-white/10 bg-[#171717] text-paper" data-testid="shop-by-category">
      <div className="px-4 md:px-8 max-w-[1600px] mx-auto">
        <div className="mb-5 md:mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] md:text-[11px] tracking-[0.3em] text-paper/50 mb-2">FIND YOUR FREQUENCY</p>
            <h2 className="font-display font-extrabold uppercase tracking-tight leading-[0.9] text-3xl md:text-5xl">
              SHOP BY CATEGORY
            </h2>
          </div>
          <span className="hidden sm:block text-[10px] tracking-[0.22em] text-paper/45 font-semibold">
            INDEX / 0{tiles.length}
          </span>
        </div>

        <div
          className="grid grid-cols-2 auto-rows-[minmax(150px,34vw)] md:grid-cols-12 md:auto-rows-[230px] gap-2.5 sm:gap-3 md:gap-4"
          role="region"
          aria-label="Shop categories"
        >
          {tiles.map((tile, i) => {
            const layout = i === 0
              ? 'col-span-1 row-span-2 md:col-span-7 md:row-span-2'
              : i === 1
                ? 'col-span-1 md:col-span-5'
                : 'col-span-1 md:col-span-4';

            return (
              <Reveal key={tile.label} delay={i * 0.05} className={layout}>
                <Link
                  to={tile.to}
                  data-testid={`category-tile-${tile.label.toLowerCase()}`}
                  className="home-dimensional-card group relative block h-full min-h-0 overflow-hidden rounded-[18px] md:rounded-[22px] bg-[#292929]"
                >
                  <SafeImg
                    id={tile.image} w={900} alt={tile.label}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/10 group-hover:from-black/95 transition-colors duration-500" />
                  <div className="absolute top-3 left-3 z-10 rounded-full border border-white/30 bg-black/30 px-2.5 py-1 font-sans text-[9px] font-semibold tracking-[0.16em] text-paper/90 backdrop-blur-sm">
                    0{i + 1} / 0{tiles.length}
                  </div>
                  <div className="absolute top-3 right-3 z-10 pointer-events-none">
                    <img
                      src="/nalayak-icon.png"
                      alt=""
                      className="h-4 w-4 md:h-5 md:w-5 object-contain invert opacity-50 group-hover:opacity-100 group-hover:rotate-45 transition-all duration-500"
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 md:p-7 transition-transform duration-500 group-hover:translate-y-[-2px]">
                    <h3 className="max-w-[15ch] font-display font-black uppercase tracking-tight text-paper text-xl sm:text-2xl md:text-4xl leading-[0.95]">
                      {tile.label}
                    </h3>
                    <p className="mt-2 text-[9px] md:text-[10px] tracking-[0.18em] text-paper/70 uppercase line-clamp-2">
                      {tile.spec}
                    </p>
                    <span className="mt-3 inline-flex rounded-full border border-white/35 px-3 py-1.5 text-[9px] tracking-[0.18em] text-paper transition-colors group-hover:bg-paper group-hover:text-ink">
                      SHOP CATEGORY <span className="ml-2" aria-hidden="true">→</span>
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
          {tiles.length === 2 && (
            <Reveal className="col-span-1 md:col-span-5">
              <Link
                to="/new-arrivals"
                data-testid="category-first-drop"
                className="group flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-[18px] md:rounded-[22px] border border-white/10 bg-[#242424] p-4 sm:p-5 md:p-7 transition-colors hover:bg-[#2b2b2b]"
              >
                <span className="text-[9px] tracking-[0.22em] text-paper/45">NALAYAK / FIRST DROP</span>
                <span>
                  <span className="block font-display text-[clamp(1.35rem,4vw,2.4rem)] font-extrabold uppercase leading-[0.95] tracking-tight">
                    FOUR PIECES.<br />ONE POINT OF VIEW.
                  </span>
                  <span className="mt-4 inline-flex items-center gap-2 text-[10px] tracking-[0.2em] text-paper/70 group-hover:text-paper">
                    EXPLORE THE DROP <span aria-hidden="true">↗</span>
                  </span>
                </span>
              </Link>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

function DropFeature({ product }) {
  const rotateX = useSpring(0, { stiffness: 140, damping: 22 });
  const rotateY = useSpring(0, { stiffness: 140, damping: 22 });
  const reduceMotion = useReducedMotion();

  const tiltStage = (event) => {
    if (reduceMotion || event.pointerType === 'touch') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    rotateX.set(y * -8);
    rotateY.set(x * 10);
  };

  const resetStage = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <section className="px-4 py-10 md:px-8 md:py-16" data-testid="drop-feature">
      <div className="mx-auto grid max-w-[1440px] overflow-hidden border border-line bg-white md:grid-cols-[0.9fr_1.1fr]">
        <div className="order-2 flex min-h-[300px] flex-col justify-center p-7 sm:p-10 md:order-1 md:min-h-[500px] md:p-12 lg:p-16">
          <p className="text-sm font-medium text-smoke">Featured piece</p>
          <h2 className="mt-4 max-w-[18ch] font-display text-[clamp(1.75rem,3.2vw,3rem)] font-semibold leading-[1.05] tracking-tight text-ink">
            {product.name}
          </h2>
          <p className="mt-4 text-lg font-medium text-ink">{formatINR(product.price)}</p>
          <Link
            to={`/product/${product.slug}`}
            className="mt-8 inline-flex w-fit items-center gap-2 bg-ink px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-charcoal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Shop this piece <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <div
          className="home-drop-stage relative order-1 flex min-h-[320px] items-center justify-center overflow-hidden p-5 sm:min-h-[440px] sm:p-8 md:order-2 md:min-h-[500px]"
          onPointerMove={reduceMotion ? undefined : tiltStage}
          onPointerLeave={reduceMotion ? undefined : resetStage}
        >
          <motion.div
            className="relative z-10 aspect-[4/5] w-[82%] max-w-[440px]"
            style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
          >
            <SafeImg
              id={product.images?.[0]}
              w={1000}
              alt={product.name}
              className="h-full w-full object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.28)]"
            />
          </motion.div>
          <p className="absolute bottom-5 text-xs text-smoke">Drag to rotate</p>
        </div>
      </div>
    </section>
  );
}

function Campaign() {
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-8%', '8%']);

  return (
    <section ref={ref} className="relative overflow-hidden bg-ink" data-testid="campaign-section">
      <motion.div className="absolute inset-0" style={{ y: reduceMotion ? 0 : y }}>
        <SafeImg
          id={campaign.bg} w={2000} alt="" aria-hidden="true"
          className="h-[116%] w-full object-cover opacity-50"
        />
      </motion.div>
      <div className="relative z-10 px-4 md:px-8 py-12 md:py-20 max-w-[1600px] mx-auto">
        <Reveal>
          
          <h2 className="max-w-4xl font-display text-[clamp(2rem,5.6vw,4.75rem)] font-black uppercase leading-[0.94] tracking-[-0.035em] text-paper text-balance">
            {campaign.headline}
          </h2>
          <p className="mt-6 text-paper/80 text-sm md:text-base max-w-md">{campaign.copy}</p>
          <Link
            to={campaign.cta.to}
            data-testid="campaign-cta-btn"
            className="inline-block mt-10 bg-paper text-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-transparent hover:text-paper border border-paper transition-colors duration-300"
          >
            {campaign.cta.label}
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function Manifesto() {
  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="manifesto-section">
      <Reveal>
        <p className="text-[11px] tracking-[0.3em] text-smoke mb-3">THE MANIFESTO</p>
        <h2 className="font-display font-extrabold uppercase tracking-tight leading-[0.9] text-4xl md:text-6xl mb-6">
          RULES WE ACTUALLY FOLLOW
        </h2>
      </Reveal>
      <div className="grid md:grid-cols-3 gap-px bg-line border border-line">
        {manifesto.map((m, i) => (
          <Reveal key={m.n} delay={i * 0.1} className="bg-paper p-8 md:p-12">
            <p className="font-display font-black text-smoke/40 text-5xl md:text-6xl tracking-tighter">{m.n}</p>
            <h3 className="mt-6 font-display font-extrabold uppercase tracking-tight text-xl md:text-2xl leading-tight">{m.title}</h3>
            <p className="mt-4 text-sm text-smoke leading-relaxed">{m.copy}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function CustomDesignSection() {
  return (
    <section className="grid overflow-hidden border-y border-ink bg-rust text-paper md:grid-cols-2" data-testid="custom-design-section">
      <div className="relative order-2 flex min-h-[420px] flex-col justify-center overflow-hidden px-6 py-12 sm:px-10 md:order-1 md:min-h-[560px] md:px-14 lg:px-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(243,240,232,0.9) 1px, transparent 1.5px)',
            backgroundSize: '22px 22px',
            maskImage: 'linear-gradient(135deg, black, transparent 65%)',
          }}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-64 w-64 text-paper/10 md:-right-16 md:-top-16 md:h-80 md:w-80"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="77" stroke="currentColor" />
          <circle cx="100" cy="100" r="58" stroke="currentColor" strokeDasharray="2 5" />
          <path d="M100 0v200M0 100h200M31 31l138 138m0-138L31 169" stroke="currentColor" />
          <path d="m100 48 13 39 39 13-39 13-13 39-13-39-39-13 39-13 13-39Z" fill="currentColor" />
        </svg>
        <Reveal>
          <p className="relative mb-5 flex items-center gap-3 text-[10px] font-semibold tracking-[0.28em] text-paper/80">
            <span className="h-px w-8 bg-paper/70" />
            NALAYAK CUSTOM LAB / 001
          </p>
          <h2 className="relative max-w-[10ch] font-display text-[clamp(2.75rem,5vw,4.75rem)] font-black uppercase leading-[0.88] tracking-[-0.045em] text-balance">
            YOUR IDEA.
            <span className="block text-[#E8BC72]">NO RULES.</span>
          </h2>
          <p className="relative mt-5 max-w-md text-sm leading-relaxed text-paper/85 md:text-base">
            Bring a sketch, a reference, or a half-formed idea. We’ll shape a one-off concept with our atelier.
          </p>
          <Link
            to="/custom-design"
            data-testid="custom-cta-btn"
            className="group relative mt-8 inline-flex w-fit items-center gap-5 border border-paper bg-paper px-6 py-4 text-[10px] font-bold tracking-[0.18em] text-ink transition-colors duration-300 hover:bg-transparent hover:text-paper"
          >
            START YOUR CUSTOM REQUEST
            <span aria-hidden="true" className="text-base transition-transform group-hover:translate-x-1">↗</span>
          </Link>
        </Reveal>
      </div>
      <div className="group relative order-1 min-h-[320px] overflow-hidden bg-ink md:order-2 md:min-h-[560px]">
        <SafeImg
          id="/editorial/custom-atelier-studio.jpg" w={1600} alt="Custom hoodie, fabric swatches, and garment sketches laid out at the NALAYAK design atelier"
          className="absolute inset-0 h-full w-full object-cover object-center saturate-[1.15] transition-transform duration-700 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/65 via-transparent to-rust/10" />
        <div className="absolute left-5 top-5 border border-paper/40 bg-ink/40 px-3 py-2 text-[9px] font-semibold tracking-[0.2em] text-paper backdrop-blur-sm sm:left-8 sm:top-8">
          SKETCH / SELECT / MAKE
        </div>
        <div aria-hidden="true" className="absolute bottom-5 right-5 flex h-16 w-16 rotate-[-10deg] items-center justify-center rounded-full border border-paper/70 bg-rust text-center font-display text-[9px] font-black leading-tight tracking-[0.1em] text-paper sm:bottom-8 sm:right-8">
          MADE
          <br />
          YOURS
        </div>
      </div>
    </section>
  );
}

function BrandStory() {
  return (
    <section className="grid md:grid-cols-2 border-t border-line" data-testid="brand-story">
      <div className="relative overflow-hidden min-h-[360px] md:min-h-[620px]">
        <SafeImg
          id={story.image} w={1400} alt="NALAYAK streetwear campaign photographed in an Indian city"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <div className="flex flex-col justify-center px-6 md:px-16 py-8 md:py-12 bg-white">
        <Reveal>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-4">THE ATELIER</p>
          <h2 className="max-w-[18ch] font-display text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold uppercase tracking-tight leading-[0.98] text-balance">
            {story.headline}
          </h2>
          <div className="mt-6 space-y-4 max-w-md">
            {story.paragraphs.map((p, i) => (
              <p key={i} className={`text-sm md:text-base leading-relaxed ${i === story.paragraphs.length - 1 ? 'font-semibold text-ink' : 'text-ink/75'}`}>
                {p}
              </p>
            ))}
          </div>
          <Link
            to={story.cta.to}
            data-testid="story-cta-btn"
            className="inline-block mt-8 border border-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors duration-300"
          >
            {story.cta.label} →
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function IrlGrid() {
  const [uploads, setUploads] = useState([]);
  const [failedUploads, setFailedUploads] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const apiBase = process.env.REACT_APP_BACKEND_URL || '';

    fetch(`${apiBase}/api/irl/approved`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`IRL feed request failed (${response.status}).`);
        return response.json();
      })
      .then((data) => {
        const items = Array.isArray(data) ? data : data?.items;
        if (!Array.isArray(items)) throw new Error('IRL feed returned an invalid response.');
        setUploads(items);
        setLoadError(false);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          console.error('Unable to load approved NALAYAK IRL uploads:', error);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const apiBase = process.env.REACT_APP_BACKEND_URL || '';
  const tiles = uploads
    .filter((upload) => !failedUploads[upload.id])
    .slice(0, 6)
    .map((upload) => {
      const imageUrl = typeof upload.image_url === 'string' ? upload.image_url.trim() : '';
      return {
        key: upload.id,
        src: imageUrl
          ? /^https?:\/\//i.test(imageUrl) || imageUrl.startsWith('/')
            ? imageUrl
            : img(imageUrl, 900)
          : `${apiBase}/api/irl/file/${encodeURIComponent(upload.id)}`,
      };
    });

  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="nalayak-irl">
      <SectionHeader kicker="APPROVED COMMUNITY UPLOADS" title="NALAYAK IRL" />
      {tiles.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          {tiles.map((tile, index) => (
            <Reveal key={tile.key} delay={index * 0.05}>
              <div className="group relative overflow-hidden aspect-square bg-white border border-line">
                <img
                  src={tile.src}
                  alt={`Approved NALAYAK community upload ${index + 1}`}
                  loading="lazy"
                  onError={() => setFailedUploads((current) => ({ ...current, [tile.key]: true }))}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                />
                <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/30 transition-colors duration-500 flex items-center justify-center">
                  <span className="text-paper text-[10px] tracking-[0.22em] opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                    COMMUNITY ARCHIVE
                  </span>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="border border-line bg-white px-6 py-10 md:px-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div>
            <p className="font-display font-black uppercase text-lg">
              {loading
                ? 'LOADING THE COMMUNITY ARCHIVE'
                : loadError
                ? 'THE ARCHIVE IS OFFLINE'
                : uploads.length > 0
                ? 'UPLOADS COULD NOT BE DISPLAYED'
                : 'NO APPROVED UPLOADS YET'}
            </p>
            <p className="mt-2 text-sm text-smoke max-w-lg">
              {loadError
                ? 'We could not load community photos just now. Try again later, or find the NALAYAK community on Instagram.'
                : uploads.length > 0
                ? 'We could not retrieve the approved community images. Try again later, or find the NALAYAK community on Instagram.'
                : 'No staged stock shots here. When the community shares approved fits, they will appear here.'}
            </p>
          </div>
          <a
            href="https://www.instagram.com/nalayak.store/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 border border-ink px-5 py-3 text-[10px] tracking-[0.2em] hover:bg-ink hover:text-paper transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            FIND US ON INSTAGRAM ↗
          </a>
        </div>
      )}
    </section>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [subscription, setSubscription] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || ''}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), consent }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'We could not save your signup. Please try again.');
      }

      toast.success(
        data.status === 'already_subscribed' ? 'You were already on the list.' : 'You’re on the list.',
        { description: 'Drop updates, only when there is something worth saying.' }
      );
      setSubscription(
        data.unsubscribe_token
          ? { email: email.trim(), token: data.unsubscribe_token }
          : null
      );
      setEmail('');
      setConsent(false);
    } catch (error) {
      toast.error(error.message || 'We could not save your signup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const unsubscribe = async () => {
    if (!subscription?.token) return;
    setSubmitting(true);

    try {
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || ''}/api/newsletter/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'We could not update your signup. Please try again.');
      }

      toast.success('You’ve been removed from the list.');
      setSubscription(null);
    } catch (error) {
      toast.error(error.message || 'We could not update your signup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white border-t border-line" data-testid="newsletter-section">
      <div className="px-4 md:px-8 py-10 md:py-14 max-w-[1600px] mx-auto grid md:grid-cols-[1.1fr_0.9fr] gap-8 md:gap-16 items-end">
        <Reveal>
          <p className="text-[10px] tracking-[0.3em] text-smoke mb-4">THE DROP SIGNAL / EMAIL ONLY</p>
          <h2 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-[12vw] md:text-[7vw]">
            {newsletter.headline}
          </h2>
          <p className="mt-4 text-sm md:text-base text-smoke max-w-md">{newsletter.copy}</p>
        </Reveal>
        <form onSubmit={submit} className="max-w-xl md:justify-self-end w-full" data-testid="newsletter-form">
          <label htmlFor="newsletter-email" className="sr-only">Your email address</label>
          <div className="flex flex-col sm:flex-row">
            <input
              id="newsletter-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="YOUR EMAIL"
              autoComplete="email"
              required
              data-testid="newsletter-email-input"
              className="flex-1 border border-ink bg-transparent px-5 py-4 text-sm tracking-wide placeholder:text-smoke/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            />
            <button
              type="submit"
              disabled={submitting || !consent}
              data-testid="newsletter-submit-btn"
              className="mt-3 sm:mt-0 bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300 sm:border sm:border-ink sm:border-l-0 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {submitting ? 'SENDING…' : newsletter.cta}
            </button>
          </div>
          <label className="mt-4 flex items-start gap-3 text-xs leading-relaxed text-smoke cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              required
              className="mt-0.5 h-4 w-4 accent-ink"
            />
            <span>I agree to receive NALAYAK drop and launch emails. No noise; unsubscribe instructions will be included in campaign emails.</span>
          </label>
          <p className="mt-3 text-[10px] tracking-wide text-smoke">
            SIGNUPS ARE SAVED; AUTOMATED CAMPAIGN DELIVERY IS NOT CONNECTED YET.
          </p>
          {subscription && (
            <button
              type="button"
              onClick={unsubscribe}
              disabled={submitting}
              className="mt-3 text-[10px] tracking-[0.16em] underline underline-offset-4 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              REMOVE {subscription.email.toUpperCase()} FROM THE LIST
            </button>
          )}
        </form>
      </div>
    </section>
  );
}

export default function Home() {
  useSeo(null, 'NALAYAK — contemporary Indian streetwear. Clothes for people who were never interested in fitting in.');
  const { products, collections, categories } = useLiveCatalog();
  const newArrivals = useMemo(() => (products || []).slice(0, 4), [products]);
  const featuredStudy = newArrivals[0];

  return (
    <main>
      {/* 1. Standard full-width hero slide */}
      <StandardHero />

      {/* 2. Editorial Marquee */}
      <EditorialMarquee />

      {/* 3. Shop By Category (Immediate visual discovery) */}
      <Categories categories={categories} />

      {/* 4. Curated New Arrivals */}
      {newArrivals.length > 0 && (
        <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="new-arrivals-section">
          <SectionHeader
            title="NEW ARRIVALS"
            linkTo="/new-arrivals"
            linkLabel="VIEW ALL"
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
            {newArrivals.map((p, i) => (
              <Reveal key={p.id} delay={i * 0.07}>
                <ProductCard product={p} priority={i < 2} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* 5. The Nalayak Edit (Collections Showcase) */}
      <NalayakEdit collections={collections || []} />

      {/* 6. Campaign Parallax Banner */}
      <Campaign />

      {featuredStudy && <DropFeature product={featuredStudy} />}

      {/* 7. Brand Story & Atelier Craft */}
      <BrandStory />

      {/* 8. Custom Design Section */}
      <CustomDesignSection />

      {/* 9. Nalayak IRL (Community Lookbook) */}
      <IrlGrid />

      {/* 10. Customer Reviews (Transparent Archive) */}
      <CustomerReviews />

      {/* 11. Brand Manifesto (Anchoring brand philosophy) */}
      <Manifesto />

      {/* 12. Newsletter VIP Access */}
      <Newsletter />
    </main>
  );
}