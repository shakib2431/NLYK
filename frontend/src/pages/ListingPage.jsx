import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import SafeImg from '@/components/SafeImg';
import ResponsiveImage from '@/components/ResponsiveImage';
import ProductCard from '@/components/ProductCard';
import { Reveal } from '@/components/Reveal';
import AdvanceFilterDrawer from '@/components/AdvanceFilterDrawer';
import {
  getListingProducts,
  LAUNCH_CATEGORY_IDS,
  LAUNCH_CATEGORY_LABELS,
  LAUNCH_CATEGORY_TABS,
  LAUNCH_COLORS,
  LAUNCH_SIZES,
  sortProducts,
  useLiveCatalog,
} from '@/services/catalog';
import { listings, formatINR } from '@/data/storeData';
import { useSeo } from '@/hooks/useSeo';

const PAGE_SIZE = 12;

const SORTS = [
  { v: 'featured', label: 'Best selling' },
  { v: 'newest', label: 'Newest' },
  { v: 'popular', label: 'Most wanted' },
  { v: 'price-asc', label: 'Price: Low to High' },
  { v: 'price-desc', label: 'Price: High to Low' },
];

const PRICE_RANGES = [
  { label: 'UNDER ₹1,000', test: (p) => p.price < 1000 },
  { label: '₹1,000 — ₹2,000', test: (p) => p.price >= 1000 && p.price <= 2000 },
  { label: 'ABOVE ₹2,000', test: (p) => p.price > 2000 },
];

const CATEGORIES = LAUNCH_CATEGORY_IDS;
const ALL_SIZES = LAUNCH_SIZES;
const ALL_COLORS = LAUNCH_COLORS;

export default function ListingPage({ listingKey }) {
  const cfg = listings[listingKey];

  const [sort, setSort] = useState('featured');
  const [cats, setCats] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [prices, setPrices] = useState([]);
  const [availability, setAvailability] = useState('all');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [denseView, setDenseView] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState('ALL');

  useEffect(() => {
    setCats([]);
    setSizes([]);
    setColors([]);
    setPrices([]);
    setAvailability('all');
    setVisible(PAGE_SIZE);
    setSort('featured');
    setActiveCategoryTab('ALL');
  }, [listingKey]);

  const { products: liveProducts } = useLiveCatalog();

  const base = useMemo(() => {
    const cfg = listings[listingKey];
    const source = liveProducts && liveProducts.length > 0 ? liveProducts : getListingProducts(listingKey);
    if (!cfg) return source;
    return source.filter(cfg.filter);
  }, [listingKey, liveProducts]);

  const listingDescriptions = {
    'new-arrivals': 'Shop the NALAYAK first drop: heavyweight crewnecks, a dragon hoodie, sweatpants and the Dragon Squad co-ord set. Indian streetwear, free shipping over ₹999.',
    men: 'Explore NALAYAK men’s streetwear: relaxed unisex sweatshirts, hoodies and joggers made for every city.',
    women: 'Explore NALAYAK women’s streetwear: relaxed unisex sweatshirts, hoodies and joggers made for every city.',
    hoodies: 'Shop NALAYAK sweatshirts and hoodies in heavyweight fleece, with bold artwork and relaxed unisex fits.',
    bottoms: 'Shop NALAYAK sweatpants and joggers in relaxed unisex fits, designed for everyday streetwear.',
    all: 'Browse all currently available NALAYAK streetwear, from heavyweight sweatshirts to everyday joggers.',
    shop: 'Browse all currently available NALAYAK streetwear, from heavyweight sweatshirts to everyday joggers.',
  };
  const isEmptyListing = base.length === 0;
  useSeo(
    cfg?.title || 'NALAYAK Streetwear',
    listingDescriptions[listingKey] || cfg?.desc,
    {
      robots: isEmptyListing ? 'noindex,follow' : undefined,
      schema: isEmptyListing ? undefined : {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `NALAYAK ${cfg?.title || 'Streetwear'}`,
        description: listingDescriptions[listingKey] || cfg?.desc,
        url: `https://nalayak.store/${listingKey}`,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: base.map((product, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: `https://nalayak.store/product/${product.slug}`,
            name: product.name,
          })),
        },
      },
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: cfg?.title || 'Shop', path: `/${listingKey}` },
      ],
    }
  );

  const filtered = useMemo(() => {
    let list = base;
    if (cats.length) list = list.filter((p) => cats.includes(p.category));
    if (sizes.length) list = list.filter((p) => p.sizes && p.sizes.some((s) => sizes.includes(s)));
    if (colors.length) list = list.filter((p) => p.colors && p.colors.some((c) => colors.includes(c.name)));
    if (prices.length) list = list.filter((p) => prices.some((i) => PRICE_RANGES[i]?.test(p)));
    if (availability === 'inStock') list = list.filter((p) => p.stock > 0);
    if (availability === 'outOfStock') list = list.filter((p) => p.stock === 0);
    return sortProducts(list, sort);
  }, [base, cats, sizes, colors, prices, availability, sort]);

  // Dense View Items with Category Break Markers (like BLUORNG)
  const denseItems = useMemo(() => {
    if (!denseView) return [];

    if (activeCategoryTab !== 'ALL') {
      return filtered
        .filter((p) => p.category.toLowerCase() === activeCategoryTab.toLowerCase())
        .map((p) => ({ type: 'product', data: p }));
    }

    const result = [];
    const categoryOrder = LAUNCH_CATEGORY_IDS;

    categoryOrder.forEach((cat) => {
      const catProducts = filtered.filter((p) => p.category.toLowerCase() === cat);
      if (catProducts.length > 0) {
        result.push({
          type: 'marker',
          title: LAUNCH_CATEGORY_LABELS[cat] || cat.toUpperCase(),
          id: `marker-${cat}`,
        });
        catProducts.forEach((p) => {
          result.push({ type: 'product', data: p });
        });
      }
    });

    const remaining = filtered.filter((p) => !categoryOrder.includes(p.category.toLowerCase()));
    if (remaining.length > 0) {
      result.push({ type: 'marker', title: 'MORE', id: 'marker-more' });
      remaining.forEach((p) => result.push({ type: 'product', data: p }));
    }

    return result;
  }, [denseView, activeCategoryTab, filtered]);

  const toggle = (arr, setArr, val) =>
    setArr(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);

  const handleResetAll = () => {
    setCats([]);
    setSizes([]);
    setColors([]);
    setPrices([]);
    setAvailability('all');
    setActiveCategoryTab('ALL');
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('listing-catalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const activeFiltersCount =
    cats.length +
    sizes.length +
    colors.length +
    prices.length +
    (availability !== 'all' ? 1 : 0);
  const firstDropPieceCount = String(base.length).padStart(2, '0');

  return (
    <main data-testid={`listing-${listingKey}`} className="min-h-screen bg-paper">
      {/* Campaign Hero Banner (New In, Men, Women) */}
      {cfg?.hero ? (
        <section className="relative w-full h-[42vh] sm:h-[46vh] md:h-[48vh] min-h-[320px] max-h-[560px] bg-ink overflow-hidden select-none">
          <ResponsiveImage
            src={cfg.hero.desktop || cfg.hero.image}
            mobileSrc={cfg.hero.mobile}
            w={2400}
            alt={cfg.hero.headline || cfg.title}
            className="absolute inset-0 h-full w-full object-cover object-[center_35%] md:object-center filter brightness-[0.92] transition-transform duration-700 hover:scale-[1.02]"
          />
          {/* Streetwear atmospheric vignette and contrast gradients */}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-ink/20 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/80 via-ink/30 to-transparent pointer-events-none" />

          {/* Hero Content Container */}
          <div className="relative z-10 h-full max-w-[1600px] mx-auto px-4 md:px-8 flex flex-col justify-between pt-6 sm:pt-8 pb-10 sm:pb-12 text-paper">
            {/* Top Bar inside Hero */}
            <div className="flex items-center justify-between">
              <nav className="text-xs tracking-[0.2em] text-paper/70" aria-label="Breadcrumb">
                <Link to="/" className="hover:text-paper transition-colors" data-testid="breadcrumb-home">
                  HOME
                </Link>
                <span className="mx-2 text-paper/40">/</span>
                <span className="text-paper font-semibold uppercase">{cfg.title}</span>
              </nav>

              {cfg.hero.badge && (
                <div className="inline-flex items-center gap-2 border border-paper/30 bg-ink/60 px-3.5 py-1 text-xs font-mono tracking-widest text-paper/90 uppercase">
                  <span className="w-1.5 h-1.5 bg-rust" />
                  {cfg.hero.badge}
                </div>
              )}
            </div>

            {/* Bottom Hero Campaign Details */}
            <div className="max-w-3xl">
              <Reveal y={20}>
                {cfg.hero.tagline && (
                  <p className="text-xs sm:text-xs tracking-[0.28em] text-paper/75 font-mono mb-2.5 uppercase flex items-center gap-2">
                    <span className="inline-block w-4 h-px bg-paper/60" />
                    {cfg.hero.tagline}
                  </p>
                )}
                <h1 className="font-display font-black uppercase tracking-tight leading-[0.98] text-3xl sm:text-4xl md:text-5xl lg:text-6xl text-paper drop-shadow-sm">
                  {cfg.hero.headline || cfg.title}
                </h1>
                {cfg.hero.subhead && (
                  <p className="mt-3.5 text-sm sm:text-sm md:text-base max-w-xl font-sans leading-relaxed">
                    {cfg.hero.subhead}
                  </p>
                )}

                {/* Hero CTA button */}
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={scrollToCatalog}
                    className="group inline-flex items-center gap-3 bg-paper text-ink px-8 py-3.5 text-[13px] sm:text-xs tracking-[0.2em] font-bold uppercase hover:bg-neutral-200 transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <span>{cfg.hero.cta || 'EXPLORE CATALOG'}</span>
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      className="transition-transform group-hover:translate-y-0.5"
                    >
                      <path d="M7 13l5 5 5-5M12 6v12" />
                    </svg>
                  </button>
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      ) : (
        /* Fallback text banner for non-hero routes like /tees, /shirts, /all */
        <div className="px-4 md:px-8 max-w-[1600px] mx-auto pt-8 pb-2">
          {/* Breadcrumb */}
          <nav className="text-xs tracking-[0.2em] text-smoke mb-6" aria-label="Breadcrumb">
            <Link to="/" className="hover:text-ink transition-colors" data-testid="breadcrumb-home">
              HOME
            </Link>
            <span className="mx-2">/</span>
            <span className="text-ink uppercase">{cfg?.title}</span>
          </nav>

          {/* Header Banner */}
          <Reveal y={16}>
            <p className="text-xs tracking-[0.25em] text-smoke mb-2 uppercase">{cfg?.kicker}</p>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-5xl md:text-7xl">
                {cfg?.title}
              </h1>
              <p className="text-smoke text-sm max-w-sm">{cfg?.desc}</p>
            </div>
          </Reveal>
        </div>
      )}

      {/* Catalog & Filter Section */}
      <section id="listing-catalog" className="px-4 md:px-8 max-w-[1600px] mx-auto py-4 md:py-6">
        {/* Category Pills Navigation Strip */}
        {cfg?.hero?.categoryPills && (
          <div className="mb-6 sm:mb-8 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {cfg.hero.categoryPills.map((pill) => {
              const isAll = pill.category === 'ALL';
              const isSelected = isAll ? cats.length === 0 : cats.length === 1 && cats[0] === pill.category;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => {
                    if (isAll || isSelected) {
                      setCats([]);
                    } else {
                      setCats([pill.category]);
                    }
                  }}
                  className={`px-4 sm:px-5 py-2 text-[13px] sm:text-xs font-semibold tracking-wider whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-ink text-paper shadow-sm ring-1 ring-ink'
                      : 'bg-white border border-line text-ink/80 hover:border-ink hover:text-ink hover:bg-neutral-50'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Control Bar */}
        <div className="flex items-center justify-between border-y border-line py-3.5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <span className="text-[13px] sm:text-xs tracking-[0.16em] font-bold uppercase text-ink">
                {listingKey === 'all'
                  ? `THE FIRST DROP — ${firstDropPieceCount} EXCLUSIVE PIECES`
                  : cfg?.title}
              </span>
              {listingKey !== 'all' && (
                <span className="text-xs tracking-[0.12em] font-mono text-smoke" data-testid="product-count">
                  ({filtered.length} {filtered.length === 1 ? 'PIECE' : 'PIECES'})
                </span>
              )}
            </div>
            {listingKey === 'all' && (
              <p className="text-xs sm:text-[11px] tracking-[0.08em] text-smoke">
                FOUR DESIGNS. NO RE-RUNS. Limited releases. Pre-orders now open.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {activeFiltersCount > 0 && (
              <button
                onClick={handleResetAll}
                className="text-xs tracking-[0.12em] font-mono text-smoke hover:text-ink underline uppercase hidden sm:inline-block cursor-pointer mr-1"
              >
                CLEAR ALL ({activeFiltersCount})
              </button>
            )}

            {/* Compass Star "Show Everything" Dense View Toggle */}
            <button
              type="button"
              data-testid="toggle-dense-view-btn"
              onClick={() => setDenseView(!denseView)}
              title={denseView ? 'Switch to Editorial View' : 'Show Everything · Dense Atelier View'}
              className={`relative flex items-center justify-center h-9 w-9 border transition-colors duration-300 cursor-pointer ${
                denseView
                  ? 'bg-ink text-paper border-ink shadow-md scale-105'
                  : 'bg-white text-ink border-line hover:border-ink hover:bg-neutral-50'
              }`}
              aria-pressed={denseView}
              aria-label="Toggle Show Everything Dense View"
            >
              {/* NALAYAK Compass Star Logo */}
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill={denseView ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="1.8"
                className={denseView ? 'animate-pulse' : ''}
              >
                <path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" />
              </svg>
              {denseView && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-rust" />
              )}
            </button>

            {/* Advance Filters Button */}
            <button
              data-testid="filter-drawer-btn"
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-2 text-[13px] sm:text-xs font-semibold tracking-wider uppercase border border-line bg-white hover:border-ink hover:bg-neutral-50 px-4 py-2 transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={13} strokeWidth={2} />
              <span>Advanced Filters</span>
              {activeFiltersCount > 0 && (
                <span className="h-5 min-w-5 rounded-full bg-ink px-1 text-[11px] flex items-center justify-center font-bold">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>
        </div>

      {/* Horizontal Category Quick Tabs (Revealed in Dense View or Quick Filter) */}
      {denseView && (
        <div className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar py-2">
          {LAUNCH_CATEGORY_TABS.map((tab) => {
            const isActive = activeCategoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategoryTab(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-ink text-paper shadow-sm'
                    : 'bg-neutral-100 text-ink/80 hover:bg-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* DENSE ATELIER VIEW (Show Everything Multi-Column Grid) */}
      {denseView ? (
        <div className="mt-6">
          {denseItems.length === 0 ? (
            <div className="py-24 text-center">
              <p className="font-display font-extrabold uppercase tracking-tight text-3xl">NOTHING MATCHES.</p>
              <button
                onClick={handleResetAll}
                className="mt-6 inline-block border border-ink px-8 py-3 text-xs tracking-widest font-semibold uppercase hover:bg-ink hover:text-paper transition-colors rounded-full cursor-pointer"
              >
                RESET ALL FILTERS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2.5 sm:gap-3">
              {denseItems.map((item) => {
                if (item.type === 'marker') {
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-center p-2.5 aspect-[3/4] bg-white border border-ink select-none"
                    >
                      <span className="font-display font-extrabold uppercase text-xs sm:text-xs tracking-wider text-ink text-center leading-tight">
                        {item.title}
                      </span>
                    </div>
                  );
                }

                const p = item.data;
                return (
                  <Link
                    key={p.id}
                    to={`/product/${p.slug}`}
                    className="group relative aspect-[3/4] overflow-hidden bg-white border border-line hover:border-ink transition-colors duration-300 block"
                    title={`${p.name} — ${formatINR(p.price)}`}
                  >
                    <SafeImg
                      id={p.images[0]}
                      w={400}
                      alt={p.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-2 text-paper">
                      <p className="text-xs font-bold uppercase tracking-tight truncate leading-tight">
                        {p.name}
                      </p>
                      <p className="text-[11px] font-mono text-paper/85 mt-0.5">
                        {formatINR(p.price)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* STANDARD EDITORIAL GRID VIEW */
        <div className="mt-8">
          {filtered.length === 0 ? (
            <div className="py-24 text-center" data-testid="listing-empty">
              <p className="font-display font-extrabold uppercase tracking-tight text-3xl">
                NOTHING MATCHES.
              </p>
              <p className="mt-3 text-smoke text-sm">
                Loosen the filters. Your standards, not ours.
              </p>
              <button
                onClick={handleResetAll}
                className="mt-6 inline-block border border-ink px-8 py-3 text-xs tracking-widest font-semibold uppercase hover:bg-ink hover:text-paper transition-colors rounded-full cursor-pointer"
              >
                RESET ALL FILTERS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
              {filtered.slice(0, visible).map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 7) * 0.04}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          )}

          {/* Load More Button */}
          {visible < filtered.length && (
            <div className="mt-14 text-center">
              <button
                data-testid="load-more-btn"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="border border-ink px-10 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors duration-300 rounded-full cursor-pointer"
              >
                LOAD MORE ({filtered.length - visible} LEFT)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Advance Filter Drawer */}
      <AdvanceFilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        totalProducts={base.length}
        filteredCount={filtered.length}
        selectedSizes={sizes}
        onToggleSize={(s) => toggle(sizes, setSizes, s)}
        allSizes={ALL_SIZES}
        selectedCategories={cats}
        onToggleCategory={(c) => toggle(cats, setCats, c)}
        allCategories={CATEGORIES}
        categoryLabels={LAUNCH_CATEGORY_LABELS}
        selectedColors={colors}
        onToggleColor={(c) => toggle(colors, setColors, c)}
        allColors={ALL_COLORS}
        availability={availability}
        onChangeAvailability={setAvailability}
        selectedPrices={prices}
        onTogglePrice={(i) => toggle(prices, setPrices, i)}
        priceRanges={PRICE_RANGES}
        sort={sort}
        onChangeSort={setSort}
        sortOptions={SORTS}
        onResetAll={handleResetAll}
      />
      </section>
    </main>
  );
}
