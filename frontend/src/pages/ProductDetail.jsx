import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Heart, Minus, Plus, Truck, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import Viewer3D from '@/components/Viewer3D';
import SizeGuideModal from '@/components/SizeGuideModal';
import MobileStickyPurchaseBar from '@/components/MobileStickyPurchaseBar';
import { extractVerifiedSpecs, ProductSpecBadges, ProductSpecDetails } from '@/components/ProductSpecs';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import ResponsiveImage from '@/components/ResponsiveImage';
import imageManifest from '@/data/imageManifest.json';
import { trackEvent } from '@/services/analytics';
import ProductCard from '@/components/ProductCard';
import SectionHeader from '@/components/SectionHeader';
import { Reveal } from '@/components/Reveal';
import { getProductBySlug, getRelatedProducts, useLiveCatalog } from '@/services/catalog';
import { getDropState, canPurchase, formatReleaseLabel } from '@/services/membership';
import { formatINR, products as fallbackProducts } from '@/data/storeData';
import { useStore } from '@/context/StoreContext';
import { useSeo } from '@/hooks/useSeo';

const supports360 = (product) =>
  Boolean(
    product?.modelUrl?.trim() ||
    (Array.isArray(product?.spinImages) && product.spinImages.length >= 12)
  );

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { products } = useLiveCatalog();
  const product = useMemo(() => {
    const currentProduct = products.find((p) => p.slug === slug || p.id === slug) || getProductBySlug(slug);
    const conceptProduct = fallbackProducts.find((p) => p.slug === 'crimson-dragon-hoodie');
    if (!currentProduct || currentProduct.slug !== conceptProduct?.slug || !conceptProduct.conceptPreview) {
      return currentProduct;
    }

    const has360Asset = Boolean(
      currentProduct.modelUrl?.trim() ||
      (Array.isArray(currentProduct.spinImages) && currentProduct.spinImages.length >= 12)
    );
    return has360Asset
      ? currentProduct
      : { ...currentProduct, modelUrl: conceptProduct.modelUrl, conceptPreview: true };
  }, [products, slug]);
  const { addToCart, wishlist, toggleWishlist, addRecentlyViewed, recentlyViewedProducts, member, dropAlerts, toggleDropAlert, cartOpen, setCartOpen } = useStore();

  const [imgIndex, setImgIndex] = useState(0);
  const [loadedGalleryRatio, setLoadedGalleryRatio] = useState(null);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [bundleSizes, setBundleSizes] = useState({});
  const [sizeError, setSizeError] = useState(false);
  const [qty, setQty] = useState(1);
  const [show3D, setShow3D] = useState(false);
  const [showZoom, setShowZoom] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [detailsTab, setDetailsTab] = useState('details');
  const sizeGuideTriggerRef = useRef(null);
  const gallerySwipeStartRef = useRef(null);
  const zoomSwipeStartRef = useRef(null);
  const zoomSwipeHandledClickRef = useRef(false);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const mainPurchaseRef = useRef(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isHovered, setIsHovered] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const categoryPath = product?.category === 'sets' ? '/all' : `/${product?.category || 'shop'}`;
  const categoryLabel = product?.category === 'sets'
    ? 'SHOP ALL'
    : product?.category === 'hoodies'
      ? 'SWEATSHIRTS & HOODIES'
      : (product?.category || 'shop').toUpperCase();
  const preOrderBalance = product?.slug === 'dragon-squad-set'
    ? 3500
    : product?.slug === 'shadow-scale-wide-leg-sweatpants'
      ? 1100
      : product?.slug === 'crimson-dragon-hoodie' || product?.slug === 'nalayak-in-city-crewneck'
        ? 1900
        : null;
  const selectedColorImage = product?.colorImages?.[color?.name] || null;
  const galleryImageSource = selectedColorImage || product?.images?.[imgIndex] || product?.images?.[0];
  const galleryImageDimensions = imageManifest.images[galleryImageSource];
  const loadedGalleryAspect = loadedGalleryRatio?.source === galleryImageSource
    ? loadedGalleryRatio?.aspect
    : null;
  const galleryAspect = galleryImageDimensions
    ? `${galleryImageDimensions.width} / ${galleryImageDimensions.height}`
    : loadedGalleryAspect || '4 / 5';
  const handleGalleryImageLoad = (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (naturalWidth && naturalHeight) {
      setLoadedGalleryRatio({
        source: galleryImageSource,
        aspect: `${naturalWidth} / ${naturalHeight}`,
      });
    }
  };
  const canView360 = supports360(product);
  const galleryImageCount = product?.images?.length || 0;
  const canNavigateGallery = galleryImageCount > 1 && !selectedColorImage;

  const navigateGallery = useCallback((direction) => {
    if (!canNavigateGallery) return;
    setZoomLevel(1);
    setIsHovered(false);
    setMousePos({ x: 50, y: 50 });
    setImgIndex((current) => (current + direction + galleryImageCount) % galleryImageCount);
  }, [canNavigateGallery, galleryImageCount]);

  useEffect(() => {
    if (!showZoom) return undefined;

    const handleZoomKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowZoom(false);
        return;
      }
      if (!canNavigateGallery) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navigateGallery(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigateGallery(1);
      }
    };

    window.addEventListener('keydown', handleZoomKeyDown);
    return () => window.removeEventListener('keydown', handleZoomKeyDown);
  }, [showZoom, canNavigateGallery, navigateGallery]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const mq = window.matchMedia('(hover: none), (pointer: coarse)');
      setIsTouchDevice(mq.matches);
      const listener = (e) => setIsTouchDevice(e.matches);
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, []);

  useEffect(() => {
    const el = mainPurchaseRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Bar appears on mobile when main purchase controls scroll out of the viewport
        const isPastCta = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        setShowStickyBar(isPastCta);
      },
      { threshold: 0 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [slug]);

  useEffect(() => {
    setIsHovered(false);
    setMousePos({ x: 50, y: 50 });
  }, [imgIndex, color, slug]);

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setMousePos({ x, y });
    setIsHovered(true);
  };

  const handlePointerEnter = (e) => {
    if (e.pointerType === 'touch') return;
    setIsHovered(true);
  };

  const handlePointerLeave = (e) => {
    if (e.pointerType === 'touch') return;
    setIsHovered(false);
    setMousePos({ x: 50, y: 50 });
  };

  const handleGalleryPointerDown = (event) => {
    if (event.pointerType !== 'touch' || galleryImageCount < 2) return;
    gallerySwipeStartRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleGalleryPointerUp = (event) => {
    const start = gallerySwipeStartRef.current;
    gallerySwipeStartRef.current = null;
    if (!start || event.pointerType !== 'touch' || galleryImageCount < 2) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    setImgIndex((current) => (
      current + (deltaX < 0 ? 1 : galleryImageCount - 1)
    ) % galleryImageCount);
  };

  const handleGalleryKeyDown = (event) => {
    if (event.key === 'ArrowRight' && canNavigateGallery) {
      event.preventDefault();
      navigateGallery(1);
    } else if (event.key === 'ArrowLeft' && canNavigateGallery) {
      event.preventDefault();
      navigateGallery(-1);
    }
  };

  const handleZoomPointerDown = (event) => {
    if (!canNavigateGallery || zoomLevel !== 1 || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }
    zoomSwipeStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
    if (event.currentTarget.setPointerCapture) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handleZoomPointerUp = (event) => {
    const start = zoomSwipeStartRef.current;
    zoomSwipeStartRef.current = null;
    if (!start || start.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    zoomSwipeHandledClickRef.current = true;
    navigateGallery(deltaX < 0 ? 1 : -1);
  };

  const handleZoomImageClick = () => {
    if (zoomSwipeHandledClickRef.current) {
      zoomSwipeHandledClickRef.current = false;
      return;
    }
    setZoomLevel((current) => (current === 1 ? 2 : 1));
  };

  const prefersReducedMotion = typeof window !== 'undefined'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  const zoomStyle = {
    transformOrigin: `${mousePos.x}% ${mousePos.y}%`,
    transform: isHovered && !prefersReducedMotion ? 'scale(1.85)' : 'scale(1)',
    transition: isHovered
      ? 'transform 200ms cubic-bezier(0.2, 0, 0.2, 1)'
      : 'transform 300ms cubic-bezier(0.2, 0, 0.2, 1), transform-origin 0ms',
    willChange: isHovered ? 'transform, transform-origin' : 'auto',
  };

  useEffect(() => {
    setImgIndex(0); 
    setQty(1);
    setBundleSizes({});
    setShowStickyBar(false);
    setDetailsTab('details');
    if (product) {
      if (product.colors && product.colors.length > 0) {
        setColor(product.colors[0]);
      } else {
        setColor({ name: 'Standard', hex: '#171614' });
      }
      addRecentlyViewed(product.slug);
      if (product.sizes?.length === 1) {
        setSize(product.sizes[0]);
      } else {
        setSize(null);
      }
    }
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const related = useMemo(() => (product ? getRelatedProducts(product, 4) : []), [product]);
  const completeTheLook = useMemo(
    () => (product ? getRelatedProducts(product, 8).slice(4, 8) : []),
    [product]
  );
  const trackedProductSlug = product?.slug;
  const trackedProductId = product?.id || trackedProductSlug;
  const trackedProductName = product?.name;
  const trackedProductPrice = product?.price;

  useEffect(() => {
    if (!trackedProductSlug) return;
    trackEvent('view_item', {
      currency: 'INR',
      value: trackedProductPrice,
      items: [{
        item_id: trackedProductId,
        item_name: trackedProductName,
        price: trackedProductPrice,
      }],
    });
  }, [trackedProductSlug, trackedProductId, trackedProductName, trackedProductPrice]);

  useSeo(
    product ? product.name : 'Product',
    product?.metaDescription || product?.desc,
    product ? {
      image: product.bundleComponents?.length
        ? product.images?.[0]
        : `/og/products/${product.slug}.jpg`,
      type: 'product',
      schema: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.metaDescription || product.desc,
        image: (product.images || []).map((image) =>
          image.startsWith('http') ? image : `https://nalayak.store${image}`
        ),
        sku: product.sku || product.id || product.slug,
        brand: { '@type': 'Brand', name: 'NALAYAK' },
        offers: {
          '@type': 'Offer',
          url: `https://nalayak.store/product/${product.slug}`,
          priceCurrency: 'INR',
          price: Number(product.price).toFixed(2),
          availability: product.stock > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
        },
      },
      breadcrumbs: [
        { name: 'Home', path: '/' },
        {
          name: categoryLabel,
          path: categoryPath,
        },
        { name: product.name, path: `/product/${product.slug}` },
      ],
    } : { robots: 'noindex,follow' }
  );

  if (!product) {
    return (
      <main className="px-4 md:px-8 py-32 text-center" data-testid="product-not-found">
        <p className="font-display font-extrabold uppercase tracking-tight text-4xl">WRONG PRODUCT. RIGHT VIBE.</p>
        <Link to="/new-arrivals" className="inline-block mt-8 bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em]">
          SHOP NEW ARRIVALS
        </Link>
      </main>
    );
  }

  const soldOut = product.stock === 0;
  const dropState = getDropState(product, member);
  const purchasable = canPurchase(product, member) && !soldOut;
  const wished = wishlist.includes(product.slug);
  const discount = product.compareAt
    ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100)
    : 0;
  const productSpecs = extractVerifiedSpecs(product);
  const careInstructions = productSpecs.details.find((item) => item.label === 'CARE INSTRUCTIONS');

  const subscribed = dropAlerts.includes(product.slug);
  const toggleNotify = () => {
    toggleDropAlert(product.slug);
    toast(
      subscribed ? 'Alert removed.' : "YOU'RE ON THE LIST.",
      { description: `${product.name} — we come to you first.` }
    );
  };

  const tryAdd = (buyNow = false) => {
    if (product.bundleComponents?.length) {
      const missingComponent = product.bundleComponents.find((component) => !bundleSizes[component.key]);
      if (missingComponent) {
        setSizeError(true);
        mainPurchaseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast.error(`Pick the ${missingComponent.label.toLowerCase()} size first.`);
        return;
      }
    }
    if (!size && !product.bundleComponents?.length) {
      setSizeError(true);
      mainPurchaseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast.error('Pick a size first.', { description: 'Even rebels need the right fit.' });
      return;
    }
    setSizeError(false);
    const selectedSize = product.bundleComponents?.length
      ? product.bundleComponents.map((component) => `${component.cartLabel} ${bundleSizes[component.key]}`).join(' / ')
      : size;
    addToCart(product, selectedSize, color, qty);
    trackEvent('add_to_cart', {
      currency: 'INR',
      value: product.price * qty,
      items: [{
        item_id: product.id || product.slug,
        item_name: product.name,
        item_variant: [selectedSize, color?.name].filter(Boolean).join(' / '),
        price: product.price,
        quantity: qty,
      }],
    });
    if (buyNow) {
      toast.success('Proceeding to checkout.', { description: `${product.name} — ${selectedSize}` });
      navigate('/cart');
    } else {
      setCartOpen(true);
    }
  };

  const handleStickyAdd = () => {
    if (dropState === 'locked' || dropState === 'coming-soon') {
      mainPurchaseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!size && !product.bundleComponents?.length) {
      mainPurchaseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast.error('Pick a size first.', { description: 'Even rebels need the right fit.' });
      return;
    }
    tryAdd(false);
  };

  if (!product) {
    return (
      <main className="max-w-[1600px] mx-auto py-24 px-4 text-center min-h-[50vh] flex flex-col items-center justify-center">
        <h1 className="text-2xl font-serif tracking-widest uppercase mb-4">Piece Not Found</h1>
        <p className="text-smoke text-xs mb-8">This piece may have retired or dropped off the radar.</p>
        <Link to="/" className="inline-block bg-ink text-paper px-8 py-3 text-xs tracking-widest font-mono uppercase">
          Back to Store
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-[1600px] mx-auto pb-24 md:pb-0" data-testid={`pdp-${product.slug}`}>
      <section className="mx-3 md:mx-8 mt-4 overflow-hidden rounded-[24px] md:rounded-[30px] border border-line bg-white text-ink">
      <div className="px-4 md:px-8 pt-5 md:pt-7">
        <nav className="text-[10px] tracking-[0.2em] text-smoke" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-ink transition-colors">HOME</Link>
          <span className="mx-2">/</span>
          <Link to={categoryPath} className="hover:text-ink transition-colors">{categoryLabel}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink">{product.name}</span>
        </nav>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-8 px-3 sm:px-5 md:px-8 py-4 md:py-6">
        <div className="min-w-0">
          <motion.div
            key={`${imgIndex}-${color?.name || 'default'}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="relative w-full bg-neutral-100 border border-line rounded-[18px] md:rounded-[22px] aspect-[var(--gallery-aspect-ratio)] lg:aspect-[3/4] overflow-hidden group select-none"
            style={{ '--gallery-aspect-ratio': galleryAspect }}
            data-testid="pdp-gallery"
          >
            <div
              role="group"
              aria-roledescription="carousel"
              aria-label={`Product images for ${product.name}`}
              tabIndex={0}
              onPointerEnter={handlePointerEnter}
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              onPointerDown={handleGalleryPointerDown}
              onPointerUp={handleGalleryPointerUp}
              onPointerCancel={() => {
                gallerySwipeStartRef.current = null;
              }}
              onKeyDown={handleGalleryKeyDown}
              className="absolute inset-0 z-0 overflow-hidden touch-pan-y cursor-crosshair lg:cursor-auto focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
              data-testid="pdp-image-carousel"
            >
              {selectedColorImage ? (
                <ResponsiveImage
                  src={selectedColorImage}
                  alt={`${product.name} — ${color?.name || ''}`}
                  className="h-full w-full object-contain lg:object-cover select-none pointer-events-none"
                  style={zoomStyle}
                  onLoad={handleGalleryImageLoad}
                  draggable="false"
                />
              ) : (
                <SafeImg
                  id={product.images?.[imgIndex] || product.images?.[0] || 'photo-1523381210434-271e8be1f52b'}
                  w={1400}
                  alt={`${product.name} — view ${imgIndex + 1}`}
                  className="h-full w-full object-contain lg:object-cover select-none pointer-events-none"
                  style={zoomStyle}
                  onLoad={handleGalleryImageLoad}
                  draggable="false"
                />
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setZoomLevel(1);
                zoomSwipeHandledClickRef.current = false;
                setShowZoom(true);
              }}
              className="absolute top-3 right-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white/95 text-ink shadow-sm backdrop-blur-sm"
              aria-label="Expand product image in fullscreen"
              data-testid="pdp-zoom-image"
            >
              <ZoomIn size={18} />
            </button>

            {canNavigateGallery && (
              <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-20 hidden items-center justify-between px-3 lg:flex">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigateGallery(-1);
                  }}
                  className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white/95 text-ink shadow-lg backdrop-blur-sm opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Previous product image"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigateGallery(1);
                  }}
                  className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white/95 text-ink shadow-lg backdrop-blur-sm opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Next product image"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}

            <div
              className={`pointer-events-none absolute bottom-3 right-3 z-10 hidden items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-sm px-3 py-1.5 text-[9px] tracking-[0.16em] font-medium uppercase text-ink/75 border border-line transition-opacity duration-300 lg:flex ${
                isHovered ? 'opacity-0' : 'opacity-85 group-hover:opacity-100'
              }`}
              aria-hidden="true"
            >
              <ZoomIn size={12} className="text-ink" />
              <span>HOVER TO EXPLORE</span>
            </div>

            {galleryImageCount > 1 && (
              <div
                className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-line bg-white/95 px-3.5 py-1.5 text-[11px] font-medium tabular-nums text-ink backdrop-blur-sm lg:hidden"
                aria-live="polite"
                aria-label={`Image ${imgIndex + 1} of ${galleryImageCount}`}
                data-testid="pdp-image-count"
              >
                {imgIndex + 1} / {galleryImageCount}
              </div>
            )}

            {product.badge && (
              <span className="pointer-events-none absolute top-4 left-4 z-10 rounded-full px-3 py-1.5 text-[10px] tracking-[0.16em] font-medium bg-paper text-ink">
                {product.badge}
              </span>
            )}
          </motion.div>
          
          <div className="mt-3 hidden gap-2.5 overflow-x-auto no-scrollbar lg:flex">
            {(product.images || []).map((id, i) => (
              <button
                key={id}
                data-testid={`pdp-thumb-${i}`}
                onClick={() => {
                  setImgIndex(i);
                  setIsHovered(false);
                  setMousePos({ x: 50, y: 50 });
                }}
                className={`h-20 w-16 shrink-0 rounded-xl bg-neutral-100 border overflow-hidden transition-colors ${i === imgIndex ? 'border-ink' : 'border-line hover:border-ink/50'}`}
                aria-label={`View image ${i + 1}`}
              >
                <SafeImg id={id} w={200} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          {canView360 && (
            <button
              data-testid="pdp-view-3d"
              onClick={() => setShow3D(true)}
              className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl border border-line py-3 text-[11px] tracking-[0.25em] font-medium text-ink/85 hover:bg-ink hover:text-paper transition-colors duration-300"
            >
              <RotateCw size={14} strokeWidth={1.5} /> {product.conceptPreview ? 'VIEW 360° CONCEPT' : 'VIEW 360°'}
            </button>
          )}
        </div>

        <div className="lg:sticky lg:top-28 self-start rounded-[18px] md:rounded-[22px] border border-line bg-white p-4 sm:p-5 md:p-7">
          <Reveal y={16}>
            <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">{product.category} — {product.gender}</p>
            <h1 className="mt-2 font-display font-extrabold uppercase tracking-tight leading-[0.98] text-3xl md:text-5xl text-ink">
              {product.name}
            </h1>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-xl font-semibold text-rust" data-testid="pdp-price">{formatINR(product.price)}</span>
              {product.compareAt && (
                <>
                  <span className="text-smoke line-through">{formatINR(product.compareAt)}</span>
                  <span className="rounded-full text-[10px] tracking-[0.12em] bg-rust/10 text-rust px-2.5 py-1">-{discount}%</span>
                </>
              )}
            </div>
            <p className="mt-1 text-[11px] text-smoke tracking-wide">MRP incl. of all taxes</p>
            {preOrderBalance !== null && (
              <div className="mt-4 rounded-xl border border-line bg-[#F4F2EE] p-4" data-testid="pdp-part-payment">
                <p className="text-[11px] font-bold tracking-[0.14em] text-ink">PAY ₹499 TODAY. REST BEFORE DISPATCH.</p>
                <p className="mt-2 text-xs leading-relaxed text-[#6E6C68]">
                  Lock your piece for ₹499. Pay the remaining ₹{preOrderBalance.toLocaleString('en-IN')} only when your order is ready to ship. No extra charge. Full refund if the batch does not fill.
                </p>
              </div>
            )}
            {(product.modelHeight || product.modelSizeWorn) && (
              <p className="mt-2 text-[11px] tracking-wide text-smoke">
                {product.modelHeight ? `Model ${product.modelHeight}` : 'Model'}{product.modelSizeWorn ? ` · wearing size ${product.modelSizeWorn}` : ''}
              </p>
            )}
            <div className="mt-4 border border-line bg-neutral-50 p-4" data-testid="pdp-preorder-notice">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-ink">PRE-ORDER · MADE TO ORDER</p>
              <p className="mt-2 text-xs leading-relaxed text-smoke">
                30-piece batch per design. The batch closes 14 days after your order; allow 29-34 total days: 14 days to fill the batch, plus 15-20 days for production and delivery. If the batch does not fill, you receive a full refund.{' '}
                <Link to="/pre-order-policy" data-testid="pdp-preorder-policy-link" className="text-rust underline underline-offset-4">Read the policy</Link>
              </p>
            </div>

            {/* Verified atelier specification badges */}
            <ProductSpecBadges product={product} />

            <div className="mt-8">
              <p className="text-[10px] tracking-[0.2em] font-medium mb-3 text-smoke">
                COLOUR — <span className="text-ink">{color?.name.toUpperCase()}</span>
              </p>
              <div className="flex gap-2">
                {(product.colors || []).map((c) => (
                  <button
                    key={c.name}
                    data-testid={`pdp-color-${c.name.toLowerCase()}`}
                    onClick={() => {
                      setColor(c);
                      setImgIndex(0);
                      setIsHovered(false);
                      setMousePos({ x: 50, y: 50 });
                    }}
                    title={c.name}
                    aria-label={`Colour ${c.name}`}
                    className={`h-8 w-8 rounded-full border-2 transition-all ${color?.name === c.name ? 'border-ink ring-2 ring-ink/20 ring-offset-2 ring-offset-white' : 'border-line hover:border-ink/70'}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="mt-8" data-testid="pdp-size-section">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] tracking-[0.2em] font-medium text-ink/75">
                  {product.bundleComponents?.length ? 'SELECT BOTH PIECE SIZES' : 'SELECT SIZE'}
                </p>
                <button
                  ref={sizeGuideTriggerRef}
                  type="button"
                  onClick={() => setShowSizeGuide(true)}
                  data-testid="pdp-size-guide-link"
                  aria-haspopup="dialog"
                  aria-expanded={showSizeGuide}
                  className="rounded-full border border-line px-3 py-1.5 text-[9px] tracking-[0.14em] text-smoke hover:border-ink/40 hover:text-ink transition-colors cursor-pointer"
                >
                  SIZE GUIDE
                </button>
              </div>
              {product.bundleComponents?.length ? (
                <div className="space-y-4">
                  {product.bundleComponents.map((component) => (
                    <div key={component.key}>
                      <p className="mb-2 text-[9px] tracking-[0.18em] text-smoke">{component.label}</p>
                      <div className={`flex flex-wrap gap-2 p-1 transition-all duration-300 ${sizeError && !bundleSizes[component.key] ? "rounded-xl ring-1 ring-red-400 bg-red-50" : ""}`}>
                        {component.sizes.map((s) => (
                          <button
                            key={s}
                            data-testid={`pdp-${component.key}-size-${s.toLowerCase().replace(' ', '-')}`}
                            onClick={() => setBundleSizes((current) => ({ ...current, [component.key]: s }))}
                            className={`min-w-[48px] rounded-full border px-4 py-2.5 text-[11px] tracking-[0.08em] transition-all duration-200 ${bundleSizes[component.key] === s ? 'bg-ink text-paper border-ink' : 'bg-white text-ink border-line hover:border-ink/70'}`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`flex flex-wrap gap-2 p-1 transition-all duration-300 ${sizeError ? "rounded-xl ring-1 ring-red-400 bg-red-50" : ""}`}>
                  {(product.sizes || []).map((s) => (
                    <button
                      key={s}
                      data-testid={`pdp-size-${s.toLowerCase().replace(' ', '-')}`}
                      onClick={() => { setSize(s); setSizeError(false); }}
                      className={`min-w-[48px] rounded-full border px-4 py-2.5 text-[11px] tracking-[0.08em] transition-all duration-200 ${size === s ? 'bg-ink text-paper border-ink' : 'bg-white text-ink border-line hover:border-ink/70'}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {soldOut && (
                <p className="mt-3 text-[11px] tracking-[0.2em] text-smoke" data-testid="pdp-soldout">
                  SOLD OUT.
                </p>
              )}
            </div>

            <div className="mt-8 flex items-center gap-4">
              <p className="text-[10px] tracking-[0.2em] font-medium text-smoke">QTY</p>
              <div className="flex items-center rounded-full border border-line overflow-hidden">
                <button data-testid="pdp-qty-dec" onClick={() => setQty(Math.max(1, qty - 1))} className="px-3 py-2 hover:bg-ink hover:text-paper transition-colors" aria-label="Decrease quantity">
                  <Minus size={13} />
                </button>
                <span className="px-3 text-sm font-medium" data-testid="pdp-qty">{qty}</span>
                <button data-testid="pdp-qty-inc" onClick={() => setQty(qty + 1)} className="px-3 py-2 hover:bg-ink hover:text-paper transition-colors" aria-label="Increase quantity">
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div ref={mainPurchaseRef} data-testid="pdp-purchase-section">
              {dropState === 'locked' || dropState === 'coming-soon' ? (
                <div className="mt-8 rounded-2xl border border-line bg-neutral-50 p-6 md:p-8 text-center" data-testid="pdp-locked">
                  <p className="text-[11px] tracking-[0.25em] text-smoke mb-2">
                    {dropState === 'coming-soon'
                      ? `COMING SOON — CLUB ACCESS ${formatReleaseLabel(product.clubReleaseAt)}`
                      : 'CLUB ACCESS ONLY'}
                  </p>
                  <p className="font-display font-extrabold uppercase tracking-tight text-2xl text-ink">
                    THIS PIECE ISN'T PUBLIC YET.
                  </p>
                  <Link
                    to="/club"
                    data-testid="pdp-join-club-btn"
                    className="inline-block mt-5 rounded-xl bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.25em] font-medium hover:bg-charcoal transition-colors duration-300"
                  >
                    JOIN THE CLUB
                  </Link>
                  {dropState === 'coming-soon' && (
                    <button
                      onClick={toggleNotify}
                      data-testid="pdp-notify-btn"
                      className="block mx-auto mt-4 text-[11px] tracking-[0.25em] text-smoke hover:text-ink transition-colors underline underline-offset-4"
                    >
                      {subscribed ? "YOU'RE ON THE LIST." : 'NOTIFY ME AT PUBLIC RELEASE'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {dropState === 'club-live' && (
                    <p className="mt-8 text-[11px] tracking-[0.25em] text-smoke" data-testid="pdp-club-live">
                      CLUB EARLY ACCESS — YOU'RE IN FIRST.
                    </p>
                  )}
                  <div className={`${dropState === 'club-live' ? 'mt-3' : 'mt-8'} grid grid-cols-[1fr_auto] gap-2`}>
                    <button
                      data-testid="pdp-add-to-bag"
                      disabled={soldOut}
                      onClick={() => tryAdd(false)}
                      className="rounded-xl bg-ink text-paper py-4 text-[11px] tracking-[0.22em] font-semibold hover:bg-charcoal transition-colors duration-300 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {soldOut ? 'SOLD OUT' : 'PRE-ORDER — PAY ₹499'}
                    </button>
                    <button
                      data-testid="pdp-wishlist-btn"
                      onClick={() => {
                        toggleWishlist(product.slug);
                        toast(wished ? 'Removed from wishlist' : 'Saved to wishlist', { description: product.name });
                      }}
                      aria-label="Toggle wishlist"
                      className="rounded-xl border border-line px-4 text-ink hover:bg-ink hover:text-paper transition-colors duration-300"
                    >
                      <Heart size={17} strokeWidth={1.5} className={wished ? 'fill-current' : ''} />
                    </button>
                  </div>
                  {!soldOut && (
                    <button
                      data-testid="pdp-buy-now"
                      onClick={() => tryAdd(true)}
                      className="mt-2.5 w-full rounded-xl border border-ink py-3.5 text-[11px] tracking-[0.22em] font-medium text-ink hover:bg-ink hover:text-paper transition-colors duration-300"
                    >
                      PRE-ORDER — PAY ₹499
                    </button>
                  )}
                  {preOrderBalance !== null && (
                    <p className="mt-3 text-center text-[10px] tracking-[0.08em] text-smoke">
                      ₹499 today · ₹{preOrderBalance.toLocaleString('en-IN')} before dispatch · Free shipping
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-line bg-neutral-50 p-3">
                <Truck size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-smoke" />
                <p className="text-[10px] leading-relaxed text-smoke">Free shipping on orders ₹999+; ₹99 below.<br /><span className="text-ink">Allow 29-34 days total per 30-piece batch; 14 days to fill + 15-20 days to deliver.</span></p>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-line bg-neutral-50 p-3">
                <RotateCcw size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-smoke" />
                <p className="text-[10px] leading-relaxed text-smoke"><span className="text-ink">Eligible exchanges within 7 days.</span><br />₹149–₹199 logistics fee; unused with tags.</p>
              </div>
            </div>

            {dropState === 'sold-out' && (
              <button
                onClick={toggleNotify}
                data-testid="pdp-restock-btn"
                className="mt-3 w-full rounded-xl border border-line py-4 text-[11px] tracking-[0.22em] font-medium text-ink hover:bg-ink hover:text-paper transition-colors duration-300"
              >
                {subscribed ? "YOU'RE ON THE LIST." : 'NOTIFY WHEN BACK'}
              </button>
            )}

            <p className="mt-5 text-[10px] tracking-[0.16em] text-smoke" data-testid="pdp-member-line">
              {member && (member.membershipType || 'free') !== 'free' ? (
                'CLUB MEMBERS GET EARLY ACCESS.'
              ) : (
                <>
                  MEMBERS GET FIRST LOOKS.{' '}
                  {!member && (
                    <>
                      —{' '}
                      <Link to="/membership" data-testid="pdp-members-link" className="text-ink underline underline-offset-4 hover:text-rust transition-colors">
                        JOIN FREE
                      </Link>
                    </>
                  )}
                </>
              )}
            </p>

            <div className="mt-7 border-t border-line pt-5">
              <div className="flex gap-5 overflow-x-auto no-scrollbar border-b border-line" role="tablist" aria-label="Product information">
                {[
                  { id: 'details', label: 'DETAILS & DESCRIPTION' },
                  { id: 'washcare', label: 'WASHCARE' },
                  { id: 'shipping', label: 'SHIPPING' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`pdp-tab-${tab.id}`}
                    aria-selected={detailsTab === tab.id}
                    aria-controls="pdp-tab-panel"
                    data-testid={`pdp-details-tab-${tab.id}`}
                    onClick={() => setDetailsTab(tab.id)}
                    className={`relative shrink-0 pb-3 text-[9px] tracking-[0.14em] transition-colors ${
                      detailsTab === tab.id ? 'text-ink' : 'text-smoke hover:text-ink'
                    }`}
                  >
                    {tab.label}
                    {detailsTab === tab.id && <span className="absolute inset-x-0 bottom-0 h-px bg-ink" />}
                  </button>
                ))}
              </div>
              <div
                id="pdp-tab-panel"
                role="tabpanel"
                aria-labelledby={`pdp-tab-${detailsTab}`}
                data-testid="pdp-tab-content"
                className="min-h-24 py-4 text-[12px] leading-relaxed text-smoke"
              >
                {detailsTab === 'details' && (
                  <div className="space-y-4">
                    <p>{product.desc}</p>
                    <ProductSpecDetails product={product} hideCare />
                  </div>
                )}
                {detailsTab === 'washcare' && (
                  <p>{careInstructions?.value || 'Care instructions are not available for this item.'}</p>
                )}
                {detailsTab === 'shipping' && (
                  <div className="space-y-3">
                    <p>This piece is made to order in a 30-piece batch per design. Allow 29-34 total days: 14 days for the batch to fill, plus 15-20 days for production and delivery after production starts. If the batch is not filled within 14 days of your order, you receive a full refund.</p>
                    <p>Shipping is free on orders of ₹999 or more and ₹99 on orders below ₹999; the applicable charge is confirmed at checkout. After dispatch, delivery timing depends on courier operations and destination serviceability. Tracking is sent to your registered contact details.</p>
                    <p>Eligible size exchanges may be requested within 7 days of delivery. See the <Link to="/pre-order-policy" className="text-rust underline underline-offset-4">Pre-Order Policy</Link> and <Link to="/returns" className="text-rust underline underline-offset-4">Returns Policy</Link> for details.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-line bg-neutral-50 p-5 md:p-6" data-testid="pdp-custom-cta">
              <p className="text-[10px] tracking-[0.2em] text-smoke mb-2">LOOKING FOR SOMETHING CUSTOM?</p>
              <p className="font-display font-extrabold uppercase tracking-tight text-xl md:text-2xl text-ink">WANT SOMETHING DIFFERENT?</p>
              <Link
                to="/custom-design"
                data-testid="pdp-custom-link"
                className="inline-block mt-4 text-[10px] tracking-[0.2em] border-b border-ink/50 pb-1 text-ink/75 hover:text-rust hover:border-rust transition-colors"
              >
                TALK TO NALAYAK →
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
      </section>

      <section className="px-4 md:px-8 py-8 md:py-12 border-t border-line" data-testid="complete-the-look">
        <SectionHeader title="COMPLETE THE LOOK" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
          {(completeTheLook.length ? completeTheLook : related).map((p, i) => (
            <Reveal key={p.id} delay={i * 0.06}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>

      <section className="px-4 md:px-8 py-8 md:py-12 border-t border-line" data-testid="you-may-also-like">
        <SectionHeader title="YOU MAY ALSO LIKE" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
          {related.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.06}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>

      {recentlyViewedProducts.filter((p) => p.slug !== product.slug).length > 0 && (
        <section className="px-4 md:px-8 py-16 border-t border-line" data-testid="recently-viewed">
          <SectionHeader title="RECENTLY VIEWED" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
            {recentlyViewedProducts.filter((p) => p.slug !== product.slug).slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <AnimatePresence>
        {show3D && <Viewer3D key="viewer-3d" product={product} onClose={() => setShow3D(false)} />}
        {showZoom && (
          <motion.div
            key="product-zoom"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-3 md:p-8"
            onClick={() => setShowZoom(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setShowZoom(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Product image zoom viewer"
            tabIndex={-1}
          >
            <div
              className="absolute top-4 left-4 z-20 flex items-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(1, z - 0.5))}
                className="p-3 bg-white text-black disabled:opacity-40"
                disabled={zoomLevel <= 1}
                aria-label="Zoom out"
              >
                <ZoomOut size={18} />
              </button>
              <span className="text-white text-xs min-w-12 text-center">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(3, z + 0.5))}
                className="p-3 bg-white text-black disabled:opacity-40"
                disabled={zoomLevel >= 3}
                aria-label="Zoom in"
              >
                <ZoomIn size={18} />
              </button>
            </div>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setShowZoom(false);
              }}
              className="absolute right-4 top-4 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:bg-paper/90"
              aria-label="Close zoom viewer"
            >
              <X size={20} />
            </button>

            {canNavigateGallery && (
              <>
                <div className="absolute inset-y-0 left-4 right-4 z-20 hidden items-center justify-between md:flex">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigateGallery(-1);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:bg-paper/90"
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigateGallery(1);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:bg-paper/90"
                    aria-label="Next image"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>

                <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 md:hidden">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigateGallery(-1);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:bg-paper/90"
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigateGallery(1);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:bg-paper/90"
                    aria-label="Next image"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
              </>
            )}

            <div
              className="h-full w-full overflow-auto flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="flex items-center justify-center min-w-full min-h-full touch-pan-y select-none"
                style={{ cursor: zoomLevel > 1 ? 'zoom-out' : 'zoom-in' }}
                onPointerDown={handleZoomPointerDown}
                onPointerUp={handleZoomPointerUp}
                onPointerCancel={() => {
                  zoomSwipeStartRef.current = null;
                }}
                onClick={handleZoomImageClick}
                data-testid="pdp-zoom-image-canvas"
              >
                {selectedColorImage ? (
                  <ResponsiveImage
                    src={selectedColorImage}
                    alt={`${product.name} — ${color?.name || ''}`}
                    draggable="false"
                    className="max-h-[85vh] max-w-full object-contain"
                    style={{
                      transform: `scale(${zoomLevel})`,
                      transformOrigin: 'center center',
                      transition: 'transform 200ms ease',
                    }}
                  />
                ) : (
                  <SafeImg
                    id={product.images?.[imgIndex] || product.images?.[0] || 'photo-1523381210434-271e8be1f52b'}
                    w={1800}
                    alt={`${product.name} — enlarged view`}
                    draggable="false"
                    className="max-h-[85vh] max-w-full object-contain"
                    style={{
                      transform: `scale(${zoomLevel})`,
                      transformOrigin: 'center center',
                      transition: 'transform 200ms ease',
                    }}
                  />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Product Size Guide & Fit Advisory Modal */}
      <SizeGuideModal
        isOpen={showSizeGuide}
        onClose={() => {
          setShowSizeGuide(false);
          sizeGuideTriggerRef.current?.focus();
        }}
        product={product}
        selectedSize={size}
        onSelectSize={(s) => setSize(s)}
      />

      {/* Mobile Sticky Add to Bag Bar */}
      <MobileStickyPurchaseBar
        isVisible={showStickyBar && !showSizeGuide && !showZoom && !cartOpen}
        product={product}
        size={size}
        setSize={setSize}
        color={color}
        selectedColorImage={selectedColorImage}
        imgIndex={imgIndex}
        soldOut={soldOut}
        dropState={dropState}
        onAddToCart={handleStickyAdd}
      />
    </main>
  );
}