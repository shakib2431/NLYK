import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import SafeImg from '@/components/SafeImg';
import { useLiveCatalog } from '@/services/catalog';

export const megaMenuData = {
  COLLECTIONS: {
    label: 'COLLECTIONS',
    viewAllLink: '/collections',
    viewAllText: 'VIEW ALL COLLECTIONS',
    items: [],
  },
  'NEW IN': {
    label: 'NEW IN',
    viewAllLink: '/new-arrivals',
    viewAllText: 'SHOP ALL NEW ARRIVALS',
    items: [],
  },
  CATEGORIES: {
    label: 'CATEGORIES',
    viewAllLink: '/shop',
    viewAllText: 'SHOP THE FIRST DROP',
    items: [],
  },
};

export default function MegaMenu({ activeMenu, onClose, onMouseEnter, onMouseLeave }) {
  const { categories, collections, products } = useLiveCatalog();
  const staticMenu = megaMenuData[activeMenu];
  if (!staticMenu) return null;

  const items = activeMenu === 'COLLECTIONS'
    ? collections.map((collection) => ({
        title: collection.title,
        subtitle: collection.desc,
        image: collection.image,
        to: `/collections/${collection.slug}`,
      }))
    : activeMenu === 'NEW IN'
    ? products.map((product) => ({
        title: product.name,
        subtitle: product.category === 'hoodies' ? 'SWEATSHIRT / HOODIE' : 'SWEATPANTS',
        image: product.images?.[0],
        to: `/product/${product.slug}`,
      }))
    : (categories || []).filter((c) => c.is_active !== false).map((c) => ({
        title: c.name || c.title || (c.slug ? c.slug.toUpperCase() : 'CATEGORY'),
        subtitle: c.subtitle || c.kicker || c.desc || '',
        image: c.image || '/products/crimson-dragon-hoodie-front.jpg',
        to: c.to || (c.slug === 'custom-design' ? '/custom-design' : `/${c.slug}`),
      }));

  const menu = {
    ...staticMenu,
    items,
  };
  const isCategoryMenu = activeMenu === 'CATEGORIES';
  const menuColumns = menu.items.length >= 4 ? 'md:grid-cols-4' : menu.items.length === 3 ? 'md:grid-cols-3' : '';
  const renderCategoryCard = (item) => (
    <Link
      key={item.title}
      to={item.to}
      onClick={onClose}
      className="group relative block aspect-[3/2] overflow-hidden border border-line bg-paper"
      data-testid={`mega-menu-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
    >
      <SafeImg
        id={item.image}
        w={800}
        alt={item.title}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 md:p-5 text-paper">
        <div>
          <h4 className="text-sm md:text-base font-bold tracking-wider uppercase leading-snug">
            {item.title}
          </h4>
          {item.subtitle && (
            <p className="mt-1 text-[9px] tracking-[0.15em] font-mono uppercase text-paper/75">
              {item.subtitle}
            </p>
          )}
        </div>
        <span className="flex items-center gap-1 text-[10px] tracking-[0.15em] font-bold uppercase shrink-0">
          SHOP <ArrowRight size={12} />
        </span>
      </div>
    </Link>
  );

  return (
    <AnimatePresence>
      <motion.div
        key={activeMenu}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className="absolute top-full left-0 right-0 bg-paper border-b border-line shadow-[0_30px_70px_rgba(23,22,20,0.14)] z-50 overflow-hidden"
        data-testid={`mega-menu-drawer-${activeMenu.toLowerCase().replace(/\s+/g, '-')}`}
      >
        <div className="mx-auto max-w-[1600px] px-6 md:px-8 pt-5 pb-7">
          {/* Header Row */}
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-line">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-ink" />
              <span className="text-[10px] tracking-[0.25em] font-mono text-smoke uppercase">
                {menu.label} // NALAYAK ATELIER
              </span>
            </div>
            <Link
              to={menu.viewAllLink}
              onClick={onClose}
              className="text-[10px] tracking-[0.2em] font-bold uppercase text-ink hover:text-smoke transition-colors flex items-center gap-1 group/all"
            >
              <span>{menu.viewAllText}</span>
              <ArrowRight size={12} className="transition-transform group-hover/all:translate-x-0.5" />
            </Link>
          </div>

          {isCategoryMenu ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(190px,0.62fr)_repeat(2,minmax(0,1fr))] lg:gap-6">
              <nav className="flex flex-col justify-center" aria-label="Shop categories">
                <p className="mb-4 text-[9px] tracking-[0.2em] font-mono text-smoke uppercase">
                  THE FIRST DROP / 04 PIECES
                </p>
                <Link
                  to="/all"
                  onClick={onClose}
                  className="border-b border-line py-3 text-[12px] font-bold tracking-[0.12em] uppercase text-ink hover:text-smoke transition-colors"
                >
                  Shop All
                </Link>
                {menu.items.map((item) => (
                  <Link
                    key={item.title}
                    to={item.to}
                    onClick={onClose}
                    className="border-b border-line py-3 text-[12px] font-bold tracking-[0.12em] uppercase text-ink hover:text-smoke transition-colors"
                  >
                    {item.title}
                  </Link>
                ))}
              </nav>
              {menu.items.map(renderCategoryCard)}
            </div>
          ) : (
            <div className={`grid gap-3.5 xl:gap-4.5 grid-cols-2 ${menuColumns}`}>
              {menu.items.map((item) => (
                <Link
                  key={item.title}
                  to={item.to}
                  onClick={onClose}
                  className="group block"
                  data-testid={`mega-menu-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-paper border border-line transition-colors duration-300 group-hover:border-ink/60">
                    <SafeImg
                      id={item.image}
                      w={600}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  </div>
                  <div className="pt-3 text-center">
                    <h4 className="text-[12px] xl:text-[13px] font-bold tracking-wider uppercase text-ink group-hover:text-smoke transition-colors leading-snug">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-[9.5px] tracking-[0.15em] font-mono text-smoke uppercase truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

