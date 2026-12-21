import { motion, AnimatePresence } from 'framer-motion';
import SafeImg from '@/components/SafeImg';
import { formatINR } from '@/data/storeData';

export default function MobileStickyPurchaseBar({
  isVisible,
  product,
  size,
  setSize,
  color,
  selectedColorImage,
  imgIndex,
  soldOut,
  dropState,
  onAddToCart,
}) {
  if (!product) return null;

  const isLocked = dropState === 'locked' || dropState === 'coming-soon';
  const displayImage = selectedColorImage || product.images?.[imgIndex] || product.images?.[0];
  const isBundle = Boolean(product.bundleComponents?.length);
  const hasMultipleSizes = product.sizes && product.sizes.length > 1;
  const singleSize = product.sizes?.[0] || 'OS';
  const compactBundleSize = size
    ? size.replace(/^HOODIE /, '').replace(/ \/ PANTS /, ' / ')
    : 'SELECT SIZES';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-0 left-0 right-0 z-40 bg-[#1d1d1d]/95 text-paper backdrop-blur-md border-t border-white/15 px-4 pt-2.5 md:hidden shadow-[0_-4px_24px_rgba(0,0,0,0.3)]"
          style={{ paddingBottom: 'calc(0.625rem + env(safe-area-inset-bottom, 0px))' }}
          data-testid="mobile-sticky-purchase-bar"
          role="region"
          aria-label="Quick purchase bar"
        >
          <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
            {/* Product Thumbnail & Details */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-10 h-12 bg-[#292929] border border-white/15 rounded-md overflow-hidden shrink-0">
                <SafeImg
                  id={displayImage}
                  w={120}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-display font-extrabold text-[12px] uppercase tracking-tight truncate text-paper">
                  {product.name}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs font-semibold text-paper" data-testid="sticky-price">
                    {formatINR(product.price)}
                  </span>
                  {product.compareAt && (
                    <span className="text-[10px] text-paper/45 line-through">
                      {formatINR(product.compareAt)}
                    </span>
                  )}
                  {color?.name && (
                    <span className="text-[10px] text-paper/45 uppercase tracking-wider truncate">
                      • {color.name}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Variant Selector & Purchase Action */}
            <div className="flex items-center gap-2 shrink-0">
              {isBundle ? (
                <span
                  className="max-w-[56px] truncate text-[10px] font-bold uppercase tracking-wider"
                  data-testid="sticky-bundle-sizes"
                  aria-label={size ? `Selected sizes: ${size}` : 'Select both set sizes'}
                >
                  {compactBundleSize}
                </span>
              ) : hasMultipleSizes ? (
                <div className="relative">
                  <label htmlFor="sticky-size-select" className="sr-only">
                    Select Size
                  </label>
                  <select
                    id="sticky-size-select"
                    value={size || ''}
                    onChange={(e) => setSize(e.target.value)}
                    data-testid="sticky-size-select"
                    aria-label="Select product size"
                    className="bg-[#292929] border border-white/20 text-paper text-[11px] font-bold py-2.5 pl-2.5 pr-6 uppercase tracking-wider appearance-none focus:outline-none focus-visible:ring-1 focus-visible:ring-paper cursor-pointer"
                  >
                    <option value="" disabled className="bg-[#292929] text-paper">
                      SIZE
                    </option>
                    {product.sizes.map((s) => (
                      <option key={s} value={s} className="bg-[#292929] text-paper">
                        {s}
                      </option>
                    ))}
                  </select>
                  <span
                    className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-paper/60"
                    aria-hidden="true"
                  >
                    ▼
                  </span>
                </div>
              ) : (
                <div
                  className="rounded-full border border-white/20 bg-[#292929] px-2 py-2 text-[10px] font-bold text-paper uppercase tracking-wider"
                  data-testid="sticky-single-size"
                >
                  {singleSize}
                </div>
              )}

              <button
                type="button"
                data-testid="sticky-add-to-bag"
                disabled={soldOut || isLocked}
                onClick={onAddToCart}
                aria-label={
                  soldOut
                    ? 'Product sold out'
                    : isLocked
                    ? 'Club membership required'
                    : `Add ${product.name} to bag`
                }
                className="rounded-full bg-paper text-ink px-4 py-2.5 text-[10px] font-bold tracking-[0.15em] uppercase hover:bg-white/85 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-[#1d1d1d] disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {soldOut ? 'SOLD OUT' : isLocked ? 'LOCKED' : 'ADD TO BAG'}
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
