import { useState, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import SafeImg from '@/components/SafeImg';
import ResponsiveImage from '@/components/ResponsiveImage';
import ProductCard from '@/components/ProductCard';
import { Reveal } from '@/components/Reveal';
import AdvanceFilterDrawer from '@/components/AdvanceFilterDrawer';
import {
  getCollectionBySlug,
  LAUNCH_CATEGORY_IDS,
  LAUNCH_CATEGORY_LABELS,
  LAUNCH_CATEGORY_TABS,
  LAUNCH_COLORS,
  LAUNCH_SIZES,
  sortProducts,
  useLiveCatalog,
  getProductBySlug,
} from '@/services/catalog';
import { formatINR } from '@/data/storeData';
import { useSeo } from '@/hooks/useSeo';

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

export default function CollectionDetail() {
  const { slug } = useParams();
  const { products, collections } = useLiveCatalog();
  const col = useMemo(
    () => collections.find((c) => c.slug === slug) || getCollectionBySlug(slug),
    [collections, slug]
  );

  const [sort, setSort] = useState('featured');
  const [cats, setCats] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [prices, setPrices] = useState([]);
  const [availability, setAvailability] = useState('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [denseView, setDenseView] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState('ALL');

  const rawItems = useMemo(() => {
    if (!col) return [];
    const productSlugs = col.products || [];
    return productSlugs
      .map((s) => products.find((p) => p.slug === s || p.id === s) || getProductBySlug(s))
      .filter(Boolean);
  }, [col, products]);

  useSeo(
    col?.title || 'Collection',
    col?.metaDescription || col?.desc,
    col ? {
      image: col.slug === 'co-ord-sets' ? col.image : `/og/collections/${col.slug}.jpg`,
      schema: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: col.title,
        description: col.desc,
        url: `https://nalayak.store/collections/${col.slug}`,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: rawItems.map((product, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: `https://nalayak.store/product/${product.slug}`,
            name: product.name,
          })),
        },
      },
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Collections', path: '/collections' },
        { name: col.title, path: `/collections/${col.slug}` },
      ],
    } : { robots: 'noindex,follow' }
  );

  const filtered = useMemo(() => {
    let list = rawItems;
    if (cats.length) list = list.filter((p) => cats.includes(p.category));
    if (sizes.length) list = list.filter((p) => p.sizes && p.sizes.some((s) => sizes.includes(s)));
    if (colors.length) list = list.filter((p) => p.colors && p.colors.some((c) => colors.includes(c.name)));
    if (prices.length) list = list.filter((p) => prices.some((i) => PRICE_RANGES[i]?.test(p)));
    if (availability === 'inStock') list = list.filter((p) => p.stock > 0);
    if (availability === 'outOfStock') list = list.filter((p) => p.stock === 0);
    return sortProducts(list, sort);
  }, [rawItems, cats, sizes, colors, prices, availability, sort]);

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

  const activeFiltersCount =
    cats.length +
    sizes.length +
    colors.length +
    prices.length +
    (availability !== 'all' ? 1 : 0);

  if (!col) {
    return (
      <main className="px-4 md:px-8 py-32 text-center" data-testid="collection-not-found">
        <p className="font-display font-extrabold uppercase tracking-tight text-4xl">THAT EDIT DOESN'T EXIST.</p>
        <Link to="/collections" className="inline-block mt-8 border border-ink px-8 py-4 text-[11px] tracking-[0.3em] hover:bg-ink hover:text-paper transition-colors rounded-full">
          BACK TO COLLECTIONS
        </Link>
      </main>
    );
  }

  return (
    <main data-testid={`collection-${slug}`}>
      {/* Hero Banner */}
      <section className="relative h-[55vh] min-h-[380px] overflow-hidden bg-neutral-100">
        {col.heroDesktop ? (
          <ResponsiveImage
            src={col.heroDesktop}
            mobileSrc={col.heroMobile}
            alt=""
            loading="eager"
            sizes="100vw"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <SafeImg id={col.image} w={2000} alt={col.title} className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-end pb-12 px-4 md:px-8 max-w-[1600px] mx-auto">
          <Reveal y={20}>
            <p className="text-paper/70 text-[11px] tracking-[0.3em] mb-2 uppercase">COLLECTION</p>
            <h1 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-paper text-[13vw] md:text-[6.5vw]">
              {col.title}
            </h1>
          </Reveal>
        </div>
      </section>

      {/* Product Grid Section */}
      <section className="px-4 md:px-8 max-w-[1600px] mx-auto py-12 md:py-16">
        {/* Controls Bar */}
        <div className="flex items-center justify-between border-b border-line pb-4 mb-8">
          <div className="flex items-center gap-3">
            <Link to="/collections" className="text-[11px] tracking-[0.2em] text-smoke hover:text-ink transition-colors" data-testid="back-to-collections">
              ← ALL COLLECTIONS
            </Link>
            <span className="text-[11px] tracking-[0.15em] font-mono text-smoke">
              / {filtered.length} {filtered.length === 1 ? 'PIECE' : 'PIECES'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {activeFiltersCount > 0 && (
              <button
                onClick={handleResetAll}
                className="text-[10px] tracking-[0.15em] font-mono text-smoke hover:text-ink underline uppercase hidden sm:inline-block cursor-pointer mr-1"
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
              data-testid="advance-filters-btn"
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase border border-line bg-white hover:border-ink hover:bg-neutral-50 px-4 py-2 transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={13} strokeWidth={2} />
              <span>Advanced Filters</span>
              {activeFiltersCount > 0 && (
                <span className="h-4 w-4 rounded-full bg-ink text-paper text-[9px] flex items-center justify-center font-bold">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Horizontal Category Quick Tabs (Revealed in Dense View) */}
        {denseView && (
          <div className="mb-6 flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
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
          <div className="mt-4">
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
                        <span className="font-display font-extrabold uppercase text-[11px] sm:text-xs tracking-widest text-ink text-center leading-tight">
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
                        <p className="text-[10px] font-bold uppercase tracking-tight truncate leading-tight">
                          {p.name}
                        </p>
                        <p className="text-[9px] font-mono text-paper/85 mt-0.5">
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
              <div className="py-24 text-center">
                <p className="font-display font-extrabold uppercase tracking-tight text-3xl">NOTHING MATCHES.</p>
                <p className="mt-3 text-smoke text-sm">Loosen the filters to see more collection pieces.</p>
                <button
                  onClick={handleResetAll}
                  className="mt-6 inline-block border border-ink px-8 py-3 text-xs tracking-widest font-semibold uppercase hover:bg-ink hover:text-paper transition-colors rounded-full cursor-pointer"
                >
                  RESET ALL FILTERS
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                {filtered.map((p, i) => (
                  <Reveal key={p.id} delay={Math.min(i, 7) * 0.04}>
                    <ProductCard product={p} />
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Advance Filter Drawer */}
      <AdvanceFilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        totalProducts={rawItems.length}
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
    </main>
  );
}
