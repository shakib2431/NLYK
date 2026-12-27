import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useSpring } from 'framer-motion';
import { toast } from 'sonner';
import './Home.css';
import SafeImg from '@/components/SafeImg';
import ResponsiveImage from '@/components/ResponsiveImage';
import ProductCard from '@/components/ProductCard';
import SectionHeader from '@/components/SectionHeader';
import { Reveal } from '@/components/Reveal';
import { useLiveCatalog } from '@/services/catalog';
import {
  manifesto, campaign, story, newsletter, categoryTiles, customDesign, formatINR, img, products as fallbackProducts,
} from '@/data/storeData';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';

export function SeasonalOfferPopup({ products = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeOfferIndex, setActiveOfferIndex] = useState(0);
  const offerDefinitions = [
    { slug: 'nalayak-in-city-crewneck', discount: 20 },
    { slug: 'shadow-scale-wide-leg-sweatpants', discount: 15 },
  ];
  const offers = offerDefinitions.flatMap((definition) => {
    const product = products.find((item) => item.slug === definition.slug);
    if (!product || !product.compareAt || product.compareAt <= product.price) return [];

    const discount = Math.round(((product.compareAt - product.price) / product.compareAt) * 100);
    return discount === definition.discount ? [{ product, discount }] : [];
  });
  const activeOffer = offers[activeOfferIndex] || offers[0];

  useEffect(() => {
    if (offers.length === 0) return undefined;

    const revealTimeout = window.setTimeout(() => setIsOpen(true), 3500);
    const rotateInterval = window.setInterval(() => {
      setActiveOfferIndex((index) => (index + 1) % offers.length);
    }, 12000);
    return () => {
      window.clearTimeout(revealTimeout);
      window.clearInterval(rotateInterval);
    };
  }, [offers.length]);

  if (!activeOffer) return null;

  const { product, discount } = activeOffer;
  return (
    <div className="santa-offer-widget" data-testid="santa-offer-widget">
      {isOpen && (
        <section
          className="santa-offer-card"
          data-testid="santa-offer-card"
          aria-label={`${discount}% off ${product.name}`}
        >
          <Link
            to={`/product/${product.slug}`}
            className="block pr-5"
            aria-label={`Shop ${product.name} at ${discount}% off`}
          >
            <div className="flex items-start gap-3">
              <span className="santa-offer-card__santa" aria-hidden="true">🎅</span>
              <div className="min-w-0">
                <p className="text-[9px] font-semibold tracking-[0.18em] text-[#6E6C68]">A NEW YEAR SURPRISE</p>
                <p className="mt-1 font-display text-3xl font-black leading-none text-[#A51E26]">{discount}% OFF</p>
                <p className="mt-2 truncate text-xs font-semibold tracking-wide text-ink">{product.name}</p>
                <p className="mt-1 text-xs text-smoke">
                  <span className="mr-2 line-through">{formatINR(product.compareAt)}</span>
                  <span className="font-bold text-ink">{formatINR(product.price)}</span>
                </p>
              </div>
            </div>
            <span className="mt-3 inline-flex rounded-full bg-[#17352B] px-4 py-2 text-[9px] font-semibold tracking-[0.18em] text-white">
              SHOP THIS PICK <span className="ml-2" aria-hidden="true">↗</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close festive offer"
            className="absolute right-3 top-3 rounded-full px-1.5 text-lg leading-none text-smoke hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rust"
          >
            ×
          </button>
        </section>
      )}
      <button
        type="button"
        className="santa-offer-trigger"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={`${isOpen ? 'Hide' : 'Show'} festive offer: ${discount}% off ${product.name}`}
        aria-expanded={isOpen}
      >
        <span aria-hidden="true">🎅</span>
        <span className="santa-offer-trigger__badge">{discount}%</span>
      </button>
    </div>
  );
}

export function StandardHero() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const slides = [
    {
      desktop: '/hero/nalayak-festive-hero-1-coord-desktop-2400x1200.jpg',
      mobile: '/hero/nalayak-festive-hero-1-coord-mobile-1200x1500-v2.jpg',
      label: 'THE FESTIVE DROP — 20% OFF',
      title: 'NOT FOR EVERYONE.',
      description: 'Dragon co-ord set ₹3,999. Pay ₹499 today. Rest after dispatch.',
      primary: { to: '/new-arrivals' },
    },
    {
      desktop: '/hero/nalayak-festive-hero-2-crewneck-desktop-2400x1200.jpg',
      mobile: '/hero/nalayak-festive-hero-2-crewneck-mobile-1200x1500-v2.jpg',
      label: 'IN CITY CREWNECK — 420 GSM · 20% OFF',
      title: 'THE CITY NEVER SLEEPS.',
      description: '₹2,399. Pay ₹499 today. Rest after dispatch.',
      primary: { to: '/collections' },
    },
    {
      desktop: '/hero/nalayak-festive-hero-3-hoodie-sweatpants-desktop-2400x1200.jpg',
      mobile: '/hero/nalayak-festive-hero-3-hoodie-sweatpants-mobile-1200x1500-v2.jpg',
      label: 'WINTER SALE — HOODIE 20% OFF · SWEATPANTS 15% OFF',
      title: 'WEAR THE DRAGON.',
      description: 'Hoodie ₹2,399 · Sweatpants ₹1,699. Pay ₹499 today. Rest after dispatch.',
      primary: { to: '/all' },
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
      className="relative bg-paper text-ink"
      data-testid="hero"
      aria-roledescription="carousel"
      aria-label="Featured collections"
    >
      <div
        key={activeIndex}
        className={`relative aspect-[4/5] w-full overflow-hidden bg-paper md:aspect-[2/1] ${reduceMotion ? '' : 'animate-in fade-in duration-500'}`}
        role="group"
        aria-roledescription="slide"
        aria-label={`${activeIndex + 1} of ${slides.length}: ${activeSlide.title}`}
      >
        <h1 className="sr-only">{activeSlide.title}</h1>
        <p className="sr-only">{activeSlide.label}. {activeSlide.description}</p>
        <div className="hero-snow" data-testid="hero-snow" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index} className="hero-snowflake" />
          ))}
        </div>
        <Link
          to={activeSlide.primary.to}
          aria-label={`PRE-ORDER NOW: ${activeSlide.label}`}
          className="absolute inset-0 z-10 block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-rust"
        >
          <ResponsiveImage
            src={activeSlide.desktop}
            mobileSrc={activeSlide.mobile}
            alt=""
            loading={activeIndex === 0 ? 'eager' : 'lazy'}
            fetchPriority={activeIndex === 0 ? 'high' : 'auto'}
            sizes="100vw"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </Link>
      </div>
      <div className="relative z-20 flex justify-center bg-paper py-3 md:absolute md:bottom-8 md:left-1/2 md:-translate-x-1/2 md:bg-transparent md:py-0 lg:bottom-10">
        <Link
          to={activeSlide.primary.to}
          aria-label={`PRE-ORDER NOW: ${activeSlide.label}`}
          className="rounded-full bg-ink px-7 py-3 text-[10px] font-semibold tracking-[0.22em] text-paper shadow-lg"
        >
          PRE-ORDER NOW
        </Link>
      </div>
    </section>
  );
}

function PreorderPromise() {
  return (
    <div className="border-b border-line bg-white px-4 py-3 text-center text-[10px] font-semibold tracking-[0.12em] text-ink sm:text-[11px]" data-testid="homepage-preorder-promise">
      30-PIECE BATCH PER DESIGN · ALLOW 15–17 DAYS TOTAL FROM ORDER · FULL REFUND IF BATCH DOESN'T FILL IN 14 DAYS
    </div>
  );
}

function EditorialMarquee() {
  return (
    <div className="border-y border-ink bg-ink text-paper" data-testid="editorial-marquee">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 divide-y divide-paper/20 px-4 sm:grid-cols-4 sm:divide-x sm:divide-y-0 md:px-8">
        {['INDIA CRAFTED', 'JAPANESE SOUL', 'GOTHIC HEART', 'NOT FOR EVERYONE'].map((item, index) => (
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
  if (!collections.length) return null;

  const gridColumns = {
    1: 'md:grid-cols-1',
    2: 'md:grid-cols-2',
    3: 'md:grid-cols-2 lg:grid-cols-3',
  }[collections.length] || 'md:grid-cols-2 xl:grid-cols-4';

  return (
    <section className="py-8 px-4 md:px-8 md:py-10 mx-auto max-w-[1600px]" data-testid="nalayak-edit">
      <SectionHeader title="COLLECTIONS" linkTo="/collections" linkLabel="VIEW ALL" />
      <div className={`grid grid-cols-1 ${gridColumns} gap-2.5 sm:gap-3 md:gap-3.5`}>
        {collections.map((c, i) => (
          <Reveal
            key={c.slug}
            delay={i * 0.08}
          >
            <Link
              to={`/collections/${c.slug}`}
              data-testid={`collection-tile-${c.slug}`}
              className="home-dimensional-card group relative block overflow-hidden bg-ink aspect-[4/3] md:aspect-auto md:h-[360px] lg:h-[420px]"
            >
              <SafeImg
                id={c.tileImage || c.image} w={1200} alt={c.title}
                className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-paper">
                <h3 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-4xl">{c.title}</h3>
                {c.summary && <p className="mt-2 max-w-sm text-sm text-paper/75 leading-relaxed">{c.summary}</p>}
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

export function Categories({ categories }) {
  const tiles = useMemo(() => {
    const list = (categories || [])
      .filter((c) => c.is_active !== false)
      .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
    if (list.length > 0) {
      return list.map((c) => ({
        label: (c.name || c.title || c.slug || 'SHOP').toUpperCase(),
        image: c.slug === 'bottoms'
          ? '/products/01-shadow-scale-sweatpants-male-model-front.jpg'
          : c.slug === 'hoodies'
            ? '/products/01-crimson-dragon-hoodie-model-front.jpg'
            : c.image || '/products/01-crimson-dragon-hoodie-model-front.jpg',
        to: c.to || (c.slug === 'custom-design' ? '/custom-design' : `/${c.slug}`),
      }));
    }
    return categoryTiles;
  }, [categories]);

  if (tiles.length === 0) return null;

  return (
    <section className="border-t border-line bg-paper py-8 text-ink md:py-10" data-testid="shop-by-category">
      <div className="px-4 md:px-8 max-w-[1600px] mx-auto">
        <div className="mb-5 md:mb-7 flex items-end justify-between gap-4">
          <h2 className="font-display font-extrabold uppercase tracking-tight leading-[0.9] text-3xl md:text-5xl">
            SHOP BY CATEGORY
          </h2>
          <span className="hidden text-sm text-smoke sm:block">
            Find your next favourite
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
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 md:p-7 transition-transform duration-500 group-hover:translate-y-[-2px]">
                    <h3 className="max-w-[15ch] font-display font-black uppercase tracking-tight text-paper text-xl sm:text-2xl md:text-4xl leading-[0.95]">
                      {tile.label}
                    </h3>
                    <span className="mt-3 inline-flex rounded-full border border-white/35 px-3 py-1.5 text-[9px] tracking-[0.18em] text-paper transition-colors group-hover:bg-paper group-hover:text-ink">
                      SHOP NOW <span className="ml-2" aria-hidden="true">→</span>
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
                className="home-dimensional-card group relative flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-[18px] border border-line bg-ink p-4 text-paper sm:p-5 md:rounded-[22px] md:p-7"
              >
                <SafeImg
                  id="/collections/first-drop-grid.png"
                  w={900}
                  alt="The NALAYAK first drop"
                  className="absolute inset-0 h-full w-full object-cover opacity-75 transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
                <span className="relative z-10 text-[9px] tracking-[0.22em] text-paper/75">NEW ARRIVALS</span>
                <span className="relative z-10">
                  <span className="block font-display text-[clamp(1.35rem,4vw,2.4rem)] font-extrabold uppercase leading-[0.95] tracking-tight text-paper">
                    THE FIRST DROP
                  </span>
                  <span className="mt-4 inline-flex items-center gap-2 text-[10px] tracking-[0.2em] text-paper/85 group-hover:text-paper">
                    VIEW COLLECTION <span aria-hidden="true">↗</span>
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
  const discount = product.compareAt
    ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100)
    : 0;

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
    <section className="px-4 py-10 md:px-8 md:py-12" data-testid="drop-feature">
      <div className="mx-auto grid max-w-[1440px] overflow-hidden border border-line bg-white md:grid-cols-[0.9fr_1.1fr]">
        <div className="order-2 flex min-h-[300px] flex-col justify-center p-7 sm:p-10 md:order-1 md:min-h-[500px] md:p-12 lg:p-16">
          <p className="text-sm font-medium text-smoke">Featured piece</p>
          <h2 className="mt-4 max-w-[18ch] font-display text-[clamp(1.75rem,3.2vw,3rem)] font-semibold leading-[1.05] tracking-tight text-ink">
            {product.name}
          </h2>
          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <p className="text-lg font-semibold text-ink">{formatINR(product.price)}</p>
            {product.compareAt && (
              <>
                <p className="text-sm text-smoke line-through">{formatINR(product.compareAt)}</p>
                {discount > 0 && (
                  <span className="text-[10px] font-semibold tracking-[0.12em] text-rust">{discount}% OFF</span>
                )}
              </>
            )}
          </div>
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
  return (
    <section className="relative overflow-hidden bg-[#F4F2EE]" data-testid="campaign-section">
      <div className="relative aspect-[6/5] w-full overflow-hidden md:aspect-[2/1]">
        <picture>
          <source media="(max-width: 767px)" srcSet={campaign.mobileBg} />
          <img
            src={campaign.bg}
            srcSet={`${campaign.bg} 2400w`}
            sizes="100vw"
            alt="NALAYAK models in dragon hoodie and In City crewneck, Kolkata rooftop"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-[68%_center]"
          />
        </picture>

        <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#F4F2EE]/95 via-[#F4F2EE]/75 to-transparent px-5 pb-6 pt-28 md:left-0 md:right-auto md:w-[58%] md:bg-gradient-to-r md:from-[#F4F2EE]/95 md:via-[#F4F2EE]/75 md:to-transparent md:px-8 md:pb-10 md:pt-16 lg:px-12">
          <Reveal>
            <h2 className="max-w-[13ch] font-display text-[clamp(2.1rem,8vw,4.75rem)] font-black uppercase leading-[0.94] tracking-[-0.035em] text-[#121212] text-balance">
              {campaign.headline}
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#6E6C68] md:text-base">
              {campaign.copy}
            </p>
            <Link
              to={campaign.cta.to}
              data-testid="campaign-cta-btn"
              className="mt-6 inline-block border border-[#121212] bg-[#121212] px-6 py-3.5 text-[10px] font-semibold tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-[#121212] md:px-8 md:text-[11px]"
            >
              {campaign.cta.label}
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Manifesto() {
  return (
    <section className="bg-ink text-paper" data-testid="manifesto-section">
      <div className="mx-auto max-w-[1600px] border-t border-paper/20 px-4 py-8 md:px-8 md:py-10">
        <Reveal>
          <p className="mb-3 text-[11px] tracking-[0.3em] text-paper/60">THE MANIFESTO</p>
          <h2 className="mb-6 font-display text-4xl font-extrabold uppercase leading-[0.9] tracking-tight md:text-6xl">
            RULES WE ACTUALLY FOLLOW
          </h2>
        </Reveal>
        <div className="grid gap-px border border-paper/20 bg-paper/20 md:grid-cols-3">
          {manifesto.map((m, i) => (
            <Reveal key={m.n} delay={i * 0.1} className="bg-charcoal p-8 md:p-10">
              <p className="font-display text-5xl font-black tracking-tighter text-paper/40 md:text-6xl">{m.n}</p>
              <h3 className="mt-6 font-display text-xl font-extrabold uppercase leading-tight tracking-tight md:text-2xl">{m.title}</h3>
              <p className="mt-4 text-sm leading-relaxed text-paper/70">{m.copy}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function CustomDesignSection() {
  return (
    <section className="grid overflow-hidden border-y border-ink bg-ink text-paper md:grid-cols-2" data-testid="custom-design-section">
      <div className="relative order-2 flex min-h-[420px] flex-col justify-center overflow-hidden px-6 py-12 sm:px-10 md:order-1 md:min-h-[500px] md:px-14 lg:px-20">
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
            <span className="block text-rust">NO RULES.</span>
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
      <div className="group relative order-1 min-h-[320px] overflow-hidden bg-ink md:order-2 md:min-h-[500px]">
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
    <section className="border-t border-line bg-[#F4F2EE]" data-testid="brand-story">
      <div className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 md:px-10 md:py-20">
        <Reveal>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-4">THE ATELIER</p>
          <h2 className="max-w-[18ch] font-display text-[clamp(2.25rem,6vw,4.75rem)] font-extrabold uppercase tracking-tight leading-[0.98] text-[#121212] text-balance">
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
    const apiBase = backendBaseUrl();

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

  const apiBase = backendBaseUrl();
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
    <section className="py-8 md:py-10 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="nalayak-irl">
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
      const response = await fetch(`${backendBaseUrl()}/api/newsletter/subscribe`, {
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
      const response = await fetch(`${backendBaseUrl()}/api/newsletter/unsubscribe`, {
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
      <div className="px-4 py-10 md:px-8 md:py-12 max-w-[1600px] mx-auto grid md:grid-cols-[1.1fr_0.9fr] gap-8 md:gap-16 items-end">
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
  useSeo(
    null,
    'Shop Indian streetwear, sweatshirts, hoodies and sweatpants from ₹1,799–₹2,899. Free shipping over ₹999. Free NALAYAK membership.',
    { image: '/og-image.png', canonical: '/' }
  );
  const { products, collections, categories } = useLiveCatalog();
  const newArrivals = useMemo(() => (products || []).slice(0, 4), [products]);
  const featuredStudy = newArrivals[0];

  return (
    <main className="home-theme bg-paper text-ink">
      {/* 1. Standard full-width hero slide */}
      <StandardHero />
      <SeasonalOfferPopup products={products.length ? products : fallbackProducts} />
      <PreorderPromise />

      {/* 2. Editorial Marquee */}
      <EditorialMarquee />

      {/* 3. Shop By Category (Immediate visual discovery) */}
      <Categories categories={categories} />

      {/* 4. Curated New Arrivals */}
      {newArrivals.length > 0 && (
        <section className="py-8 md:py-10 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="new-arrivals-section">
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

      {/* 11. Brand Manifesto (Anchoring brand philosophy) */}
      <Manifesto />

      {/* 12. Newsletter VIP Access */}
      <Newsletter />
    </main>
  );
}