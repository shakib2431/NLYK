import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import Marquee from 'react-fast-marquee';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import ProductCard from '@/components/ProductCard';
import SectionHeader from '@/components/SectionHeader';
import { Reveal, MaskedLines, ease } from '@/components/Reveal';
import { getNewArrivals, getBestSellers, useLiveCatalog } from '@/services/catalog';
import {
  hero, marqueeItems, manifesto, campaign, story, newsletter,
  irlImages, categoryTiles, collections, customDesign,
} from '@/data/storeData';
import CustomerReviews from '@/components/CustomerReviews';
import { useSeo } from '@/hooks/useSeo';


const HERO_FALLBACK_IMAGES = [
  '/hero/hero-chaos-edit.jpg',
  '/hero/hero-after-hours.jpg',
  '/hero/hero-everyday-nalayak.jpg',
];

function Hero({ products = [] }) {
  const [slide, setSlide] = useState(0);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });

  const slides = useMemo(() => {
    const catalogSlides = (products || [])
      .filter((product) => product.status !== 'archived')
      .slice(0, 12)
      .map((product) => ({
        image: product.images?.[0] || product.image || HERO_FALLBACK_IMAGES[0],
        name: product.name || 'NALAYAK ORIGINAL',
        price: product.price,
        to: `/product/${product.slug || product.id}`,
      }));

    return catalogSlides.length
      ? catalogSlides
      : HERO_FALLBACK_IMAGES.map((image, index) => ({
          image,
          name: ['CHAOS EDIT', 'AFTER HOURS', 'EVERYDAY NALAYAK'][index],
          price: null,
          to: '/new-arrivals',
        }));
  }, [products]);
  const safeSlides = slides?.length
    ? slides
    : HERO_FALLBACK_IMAGES.map((image, index) => ({
          image,
          name: ['CHAOS EDIT', 'AFTER HOURS', 'EVERYDAY NALAYAK'][index],
          price: null,
          to: '/new-arrivals',
        }));

  useEffect(() => {
    const timer = setInterval(() => {
      setSlide((current) => (current + 1) % safeSlides.length);
    }, 4200);

    return () => clearInterval(timer);
  }, [safeSlides.length]);

  const currentSlide = safeSlides[slide] || safeSlides[0];

  const handlePointerMove = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: ((event.clientX - bounds.left) / bounds.width - 0.5) * 2,
      y: ((event.clientY - bounds.top) / bounds.height - 0.5) * 2,
    });
  };

  return (
    <section
      className="relative h-[100svh] min-h-[680px] overflow-hidden bg-ink"
      data-testid="hero"
      onMouseLeave={() => {
        setPointer({ x: 0, y: 0 });
      }}
      onMouseMove={handlePointerMove}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_48%,rgba(244,241,234,0.16),transparent_24%),linear-gradient(110deg,#111111_0%,#111111_58%,#1b1b1b_100%)]" />
      <div
        className="absolute -right-[12%] top-[-35%] h-[95%] w-[75%] rounded-full border border-paper/10"
        style={{ transform: `translate(${pointer.x * -8}px, ${pointer.y * -8}px) rotate(-12deg)` }}
      />
      <div
        className="absolute right-[8%] top-[9%] h-[70%] w-[52%] rounded-full border border-paper/10"
        style={{ transform: `translate(${pointer.x * 10}px, ${pointer.y * 10}px) rotate(18deg)` }}
      />

      <div className="relative z-10 h-full max-w-[1600px] mx-auto w-full px-4 md:px-8 grid md:grid-cols-[52%_48%] items-center">
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease }}
          className="relative z-20 pt-12 md:pt-0 max-w-3xl"
        >
          <p className="mb-5 text-[10px] tracking-[0.38em] text-paper/55">AW26 — THE WRONG CROWD</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.78] text-paper text-[15vw] sm:text-[11vw] md:text-[7.2vw]">
            <span className="block">NOT FOR</span>
            <span className="block text-paper/92">EVERYONE.</span>
          </h1>
          <p className="mt-6 text-sm md:text-base text-paper/70 max-w-md leading-relaxed">
            Clothes for people who were never interested in fitting in.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={hero.primary.to}
              data-testid="hero-shop-new-btn"
              className="bg-paper text-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper border border-paper transition-colors duration-300"
            >
              {hero.primary.label}
            </Link>
            <Link
              to={hero.secondary.to}
              data-testid="hero-explore-btn"
              className="border border-paper/70 text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-paper hover:text-ink transition-colors duration-300"
            >
              {hero.secondary.label}
            </Link>
          </div>
        </motion.div>

        <div className="absolute md:relative inset-y-0 right-0 w-[62%] md:w-full flex items-center justify-center perspective-[1400px]">
          <div
            className="relative h-[66vh] min-h-[440px] max-h-[760px] w-[92%] md:w-[88%] transition-transform duration-700"
            style={{
              transform: `rotateY(${pointer.x * -5}deg) rotateX(${pointer.y * 3}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            <AnimatePresence mode="sync">
              <motion.div
                key={`${currentSlide.image}-${slide}`}
                className="absolute left-[8%] top-[4%] z-30 h-[88%] w-[84%] overflow-hidden rounded-sm border border-paper/25 bg-[#dedbd3] shadow-[0_40px_100px_rgba(0,0,0,0.55)]"
                initial={{ opacity: 0, x: 110, rotateY: -24, scale: 0.92, filter: 'blur(8px)' }}
                animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, x: -90, rotateY: 20, scale: 0.94, filter: 'blur(6px)' }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
              >
                <Link to={currentSlide.to} aria-label={`Shop ${currentSlide.name}`} className="block h-full w-full">
                  <img
                    src={currentSlide.image}
                    alt={currentSlide.name}
                    className="h-full w-full object-cover"
                    loading={slide === 0 ? 'eager' : 'lazy'}
                  />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-ink/90 via-ink/30 to-transparent px-5 pb-6 pt-24 md:px-8 md:pb-8">
                    <div>
                      <p className="text-[9px] tracking-[0.28em] text-paper/65">THE WRONG CROWD / {String(slide + 1).padStart(2, '0')}</p>
                      <p className="mt-2 text-sm md:text-base font-medium tracking-[0.12em] text-paper">{currentSlide.name}</p>
                    </div>
                    {currentSlide.price ? (
                      <p className="text-xs md:text-sm text-paper">₹{currentSlide.price}</p>
                    ) : null}
                  </div>
                </Link>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="absolute z-40 left-4 right-4 md:left-8 md:right-8 bottom-7 flex items-center gap-5">
          <span className="shrink-0 text-[10px] tracking-[0.28em] text-paper/65">
            {String(slide + 1).padStart(2, '0')} / {String(safeSlides.length).padStart(2, '0')}
          </span>
          <div
            className="h-px flex-1 overflow-hidden bg-paper/25"
            role="progressbar"
            aria-label="Featured products"
            aria-valuemin={0}
            aria-valuemax={safeSlides.length}
            aria-valuenow={slide + 1}
          >
            <motion.div
              key={slide}
              className="h-full origin-left bg-paper"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 4.2, ease: 'linear' }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
function EditorialMarquee() {
  return (
    <div className="bg-ink text-paper py-4 border-y border-ink overflow-hidden" data-testid="editorial-marquee">
      <Marquee speed={35} gradient={false} pauseOnHover>
        {marqueeItems.map((item) => (
          <span key={item} className="mx-8 font-display font-bold uppercase tracking-[0.2em] text-lg md:text-xl whitespace-nowrap">
            {item} <span className="text-paper/40 mx-5 text-sm">✦</span>
          </span>
        ))}
      </Marquee>
    </div>
  );
}

function NalayakEdit() {
  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto" data-testid="nalayak-edit">
      <SectionHeader title="COLLECTIONS" linkTo="/collections" linkLabel="VIEW ALL" />
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 md:gap-3.5">
        {collections.map((c, i) => (
          <Reveal key={c.slug} delay={i * 0.08} className={i % 4 === 0 || i % 4 === 3 ? 'md:col-span-7' : 'md:col-span-5'}>
            <Link
              to={`/collections/${c.slug}`}
              data-testid={`collection-tile-${c.slug}`}
              className="group relative block overflow-hidden bg-ink aspect-[4/3] md:aspect-auto md:h-[480px]"
            >
              <SafeImg
                id={c.image} w={1200} alt={c.title}
                className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-paper">
                <h3 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-4xl">{c.title}</h3>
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

function Categories() {
  const { categories } = useLiveCatalog();

  const tiles = useMemo(() => {
    const list = (categories || []).filter((c) => c.is_active !== false);
    if (list.length > 0) {
      return list.map((c) => ({
        label: (c.name || c.title || c.slug).toUpperCase(),
        spec: c.subtitle || c.kicker || c.desc || 'ATELIER ESSENTIAL',
        image: c.image || '/products/devanagari-chaos-tee-front.jpg',
        to: c.to || (c.slug === 'custom-design' ? '/custom-design' : `/${c.slug}`),
      }));
    }
    return categoryTiles;
  }, [categories]);

  if (tiles.length === 0) return null;

  return (
    <section className="py-7 md:py-10 border-t border-line bg-paper" data-testid="shop-by-category">
      <div className="px-4 md:px-8 max-w-[1600px] mx-auto mb-4 md:mb-6">
        <h2 className="font-display font-extrabold uppercase tracking-tight text-3xl md:text-5xl">
          CATEGORIES
        </h2>
      </div>

      <div className="flex gap-2.5 sm:gap-3 md:gap-3.5 overflow-x-auto no-scrollbar px-4 md:px-8 max-w-[1600px] mx-auto">
        {tiles.map((tile, i) => (
          <Reveal key={tile.label} delay={i * 0.05} className="shrink-0 w-[68vw] sm:w-[38vw] md:w-[19%] md:min-w-0 md:flex-1">
            <Link
              to={tile.to}
              data-testid={`category-tile-${tile.label.toLowerCase()}`}
              className="group relative block overflow-hidden bg-ink aspect-[3/4]"
            >
              <SafeImg
                id={tile.image} w={700} alt={tile.label}
                className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-[1.05]"
              />



              {/* Animated Compass Star Watermark */}
              <div className="absolute top-3 right-3 z-10 pointer-events-none">
                <img
                  src="/nalayak-icon.png"
                  alt=""
                  className="h-4 w-4 md:h-5 md:w-5 object-contain invert opacity-45 group-hover:opacity-100 group-hover:rotate-45 transition-all duration-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                />
              </div>

              <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent group-hover:from-ink/95 transition-colors duration-500" />
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <h3 className="font-display font-black uppercase tracking-tight text-paper text-xl md:text-2xl">
                  {tile.label}
                </h3>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function ShopByDepartment() {
  const departments = [
    {
      title: "MEN",
      to: '/men',
      image: '/products/devanagari-chaos-tee-front.jpg',
      cta: 'SHOP MEN →',
    },
    {
      title: "WOMEN",
      to: '/women',
      image: '/products/her-chaos-crop-tee-front.jpg',
      cta: 'SHOP WOMEN →',
    },
    {
      title: 'UNISEX',
      to: '/collections',
      image: '/collections/the-chaos-edit.jpg',
      cta: 'EXPLORE ALL →',
    },
  ];

  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="shop-by-department">
      <SectionHeader
        title="DEPARTMENTS"
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3 md:gap-3.5">
        {departments.map((d, i) => (
          <Reveal key={d.title} delay={i * 0.08}>
            <Link
              to={d.to}
              data-testid={`department-card-${d.to.replace('/', '')}`}
              className="group relative block overflow-hidden bg-ink aspect-[3/4]"
            >
              <SafeImg
                id={d.image}
                w={900}
                alt={d.title}
                className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-paper">
                <h3 className="font-display font-black uppercase tracking-tight text-2xl md:text-3xl leading-tight">
                  {d.title}
                </h3>
                <span className="mt-4 inline-block text-[11px] tracking-[0.25em] border-b border-paper pb-1 font-medium group-hover:translate-x-1 transition-transform duration-300">
                  {d.cta}
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Campaign() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-8%', '8%']);

  return (
    <section ref={ref} className="relative overflow-hidden bg-ink" data-testid="campaign-section">
      <motion.div className="absolute inset-0" style={{ y }}>
        <SafeImg
          id={campaign.bg} w={2000} alt="NALAYAK campaign"
          className="h-[116%] w-full object-cover opacity-50"
        />
      </motion.div>
      <div className="relative z-10 px-4 md:px-8 py-12 md:py-20 max-w-[1600px] mx-auto">
        <Reveal>
          
          <h2 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-paper text-[13vw] md:text-[7.5vw] max-w-5xl text-balance">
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
    <section className="grid md:grid-cols-2 border-t border-line" data-testid="custom-design-section">
      <div className="flex flex-col justify-center px-6 md:px-16 py-8 md:py-12 order-2 md:order-1 bg-white">
        <Reveal>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-4">CUSTOM DESIGN</p>
          <h2 className="font-display font-extrabold uppercase tracking-tight leading-[0.9] text-3xl md:text-5xl">
            MAKE IT YOURS.
          </h2>
          <p className="mt-4 text-sm md:text-base text-ink/70 max-w-md leading-relaxed">
            Bespoke 1-of-1 pieces engineered directly with our atelier.
          </p>
          <Link
            to="/custom-design"
            data-testid="custom-cta-btn"
            className="inline-block self-start mt-8 border border-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors duration-300"
          >
            START A REQUEST
          </Link>
        </Reveal>
      </div>
      <div className="relative overflow-hidden min-h-[320px] md:min-h-[520px] order-1 md:order-2">
        <SafeImg
          id={customDesign.heroImage} w={1400} alt="Nalayak custom design studio"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
    </section>
  );
}

function BrandStory() {
  return (
    <section className="grid md:grid-cols-2 border-t border-line" data-testid="brand-story">
      <div className="relative overflow-hidden min-h-[360px] md:min-h-[620px]">
        <SafeImg
          id={story.image} w={1400} alt="Inside the NALAYAK atelier workbench"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <div className="flex flex-col justify-center px-6 md:px-16 py-8 md:py-12 bg-white">
        <Reveal>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-4">THE ATELIER</p>
          <h2 className="font-display font-extrabold uppercase tracking-tight leading-[0.9] text-3xl md:text-5xl text-balance">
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

  useEffect(() => {
    fetch(`${process.env.REACT_APP_BACKEND_URL}/api/irl/approved`)
      .then((r) => r.json())
      .then((d) => setUploads(d.items || []))
      .catch(() => {});
  }, []);

  const tiles = [
    ...uploads.map((u) => ({ key: u.id, src: `${process.env.REACT_APP_BACKEND_URL}/api/irl/file/${u.id}` })),
    ...irlImages.map((id) => ({ key: id, id })),
  ].slice(0, 6);

  return (
    <section className="py-8 md:py-12 px-4 md:px-8 max-w-[1600px] mx-auto border-t border-line" data-testid="nalayak-irl">
      <SectionHeader title="NALAYAK IRL" />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        {tiles.map((t, i) => (
          <Reveal key={t.key} delay={i * 0.05}>
            <div className="group relative overflow-hidden aspect-square bg-white border border-line">
              <SafeImg
                id={t.src || t.id} w={500} alt={`NALAYAK community look ${i + 1}`}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
              />
              <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/30 transition-colors duration-500 flex items-center justify-center">
                <span className="text-paper text-[11px] tracking-[0.3em] opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                  @NALAYAK
                </span>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!email.includes('@')) {
      toast.error('That email looks wrong, even by our standards.');
      return;
    }
    toast.success('You’re in. Regret nothing.', { description: 'First access to drops, unlocked.' });
    setEmail('');
  };

  return (
    <section className="bg-white border-t border-line" data-testid="newsletter-section">
      <div className="px-4 md:px-8 py-10 md:py-14 max-w-[1600px] mx-auto">
        <Reveal>
          <h2 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-[12vw] md:text-[7vw]">
            {newsletter.headline}
          </h2>
          <p className="mt-4 text-sm md:text-base text-smoke max-w-md">{newsletter.copy}</p>
          <form onSubmit={submit} className="mt-10 flex flex-col sm:flex-row max-w-xl" data-testid="newsletter-form">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="YOUR EMAIL"
              data-testid="newsletter-email-input"
              className="flex-1 border border-ink bg-transparent px-5 py-4 text-sm tracking-wide placeholder:text-smoke/70 focus:outline-none focus:ring-1 focus:ring-ink"
            />
            <button
              type="submit"
              data-testid="newsletter-submit-btn"
              className="mt-3 sm:mt-0 bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300 sm:border sm:border-ink sm:border-l-0"
            >
              {newsletter.cta}
            </button>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

export default function Home() {
  useSeo(null, 'NALAYAK — contemporary Indian streetwear. Clothes for people who were never interested in fitting in.');
  const { products } = useLiveCatalog();
  const newArrivals = useMemo(() => (products || []).filter((p) => p.newArrival).slice(0, 4), [products]);
  const bestSellers = useMemo(() => (products || []).filter((p) => p.bestSeller).slice(0, 8), [products]);

  return (
    <main>
      {/* 1. Campaign Hero */}
      <Hero products={products} />

      {/* 2. Editorial Marquee */}
      <EditorialMarquee />

      {/* 3. Shop By Category (Immediate visual discovery) */}
      <Categories />

      {/* 4. Curated New Arrivals */}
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

      {/* 5. Distinct Men's, Women's & Unisex Discovery */}
      <ShopByDepartment />

      {/* 6. The Nalayak Edit (Collections Showcase) */}
      <NalayakEdit />

      {/* 7. Campaign Parallax Banner */}
      <Campaign />

      {/* 8. Best Sellers Rail */}
      <section className="py-20 md:py-28 border-t border-line" data-testid="best-sellers-section">
        <div className="px-4 md:px-8 max-w-[1600px] mx-auto">
          <SectionHeader
            title="BEST SELLERS"
            linkTo="/shop"
            linkLabel="VIEW ALL"
          />
        </div>
        <div className="flex gap-4 md:gap-5 overflow-x-auto no-scrollbar px-4 md:px-8 max-w-[1600px] mx-auto">
          {bestSellers.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.05} className="shrink-0 w-[62vw] sm:w-[38vw] md:w-[23%] md:flex-1 md:min-w-0">
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* 9. Brand Story & Atelier Craft */}
      <BrandStory />

      {/* 10. Custom Design Section */}
      <CustomDesignSection />

      {/* 11. Nalayak IRL (Community Lookbook) */}
      <IrlGrid />

      {/* 12. Customer Reviews (Transparent Archive) */}
      <CustomerReviews />

      {/* 13. Brand Manifesto (Anchoring brand philosophy) */}
      <Manifesto />

      {/* 14. Newsletter VIP Access */}
      <Newsletter />
    </main>
  );
}