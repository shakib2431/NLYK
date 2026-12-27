import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ProductDetail from './ProductDetail';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockRouteParams = { slug: 'test-hoodie' };

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ children, to, ...props }) => React.createElement('a', { href: to, ...props }, children),
    useParams: () => mockRouteParams,
    useNavigate: () => jest.fn(),
  };
}, { virtual: true });

jest.mock('framer-motion', () => {
  const React = require('react');
  const MotionDiv = React.forwardRef(({ children, initial, animate, exit, transition, ...props }, ref) => (
    <div ref={ref} {...props}>{children}</div>
  ));
  return {
    motion: { div: MotionDiv },
    AnimatePresence: ({ children }) => children,
  };
});

jest.mock('@/components/Viewer3D', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/SizeGuideModal', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/MobileStickyPurchaseBar', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ProductSpecs', () => ({
  extractVerifiedSpecs: () => ({ details: [] }),
  ProductSpecBadges: () => null,
  ProductSpecDetails: () => null,
}));
jest.mock('sonner', () => ({ toast: Object.assign(jest.fn(), { error: jest.fn(), success: jest.fn() }) }));
jest.mock('@/components/SafeImg', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ id, w, ...props }) => React.createElement('img', { ...props, src: id }),
  };
});
jest.mock('@/components/ResponsiveImage', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ src, ...props }) => React.createElement('img', { ...props, src }),
  };
});
jest.mock('@/data/imageManifest.json', () => ({
  images: {
    '/products/front.jpg': { width: 768, height: 960 },
  },
}));
jest.mock('@/services/analytics', () => ({ trackEvent: jest.fn() }));
jest.mock('@/components/ProductCard', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/SectionHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/Reveal', () => {
  const React = require('react');
  return {
    Reveal: ({ children }) => React.createElement('div', null, children),
  };
});
jest.mock('@/services/catalog', () => ({
  getProductBySlug: jest.fn(),
  getRelatedProducts: () => [],
  useLiveCatalog: jest.fn(),
}));
jest.mock('@/services/membership', () => ({
  getDropState: () => 'public',
  canPurchase: () => true,
  formatReleaseLabel: () => '',
}));
jest.mock('@/data/storeData', () => ({ formatINR: (price) => `₹${price}`, products: [] }));
jest.mock('@/context/StoreContext', () => ({ useStore: jest.fn() }));
jest.mock('@/hooks/useSeo', () => ({ useSeo: jest.fn() }));

const product = {
  id: 'test-hoodie',
  slug: 'test-hoodie',
  name: 'Test Hoodie',
  category: 'hoodies',
  gender: 'unisex',
  images: ['/products/front.jpg', '/products/back.jpg', '/products/detail.jpg'],
  colors: [],
  sizes: ['M'],
  stock: 5,
  price: 100,
  desc: 'A test product.',
};

describe('ProductDetail image gallery', () => {
  let container;
  let root;

  beforeEach(() => {
    mockRouteParams.slug = 'test-hoodie';
    window.matchMedia = window.matchMedia || (() => ({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    jest.requireMock('@/services/catalog').useLiveCatalog.mockReturnValue({ products: [product] });
    jest.requireMock('@/context/StoreContext').useStore.mockReturnValue({
      addToCart: jest.fn(),
      wishlist: [],
      toggleWishlist: jest.fn(),
      addRecentlyViewed: jest.fn(),
      recentlyViewedProducts: [],
      member: null,
      dropAlerts: [],
      toggleDropAlert: jest.fn(),
      cartOpen: false,
      setCartOpen: jest.fn(),
    });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container?.remove();
  });

  test('supports desktop arrows and swipe navigation in the zoom viewer', async () => {
    await act(async () => root.render(<ProductDetail />));

    const galleryFrame = container.querySelector('[data-testid="pdp-gallery"]');
    expect(galleryFrame.style.getPropertyValue('--gallery-aspect-ratio')).toBe('768 / 960');
    expect(galleryFrame.className).toContain('aspect-[var(--gallery-aspect-ratio)]');
    expect(galleryFrame.className).toContain('lg:aspect-[3/4]');
    expect(galleryFrame.className).not.toContain('md:aspect-[3/4]');
    expect(container.querySelector('[data-testid="pdp-test-hoodie"] section').className).toContain('bg-white');
    expect(container.querySelector('[data-testid="pdp-test-hoodie"] section').className).toContain('text-ink');

    const galleryImage = () => container.querySelector('[data-testid="pdp-image-carousel"] img');
    expect(galleryImage().getAttribute('src')).toBe('/products/front.jpg');

    await act(async () => {
      container.querySelector('[aria-label="Next product image"]').dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
    });
    expect(galleryImage().getAttribute('src')).toBe('/products/back.jpg');

    await act(async () => {
      container.querySelector('[aria-label="Expand product image in fullscreen"]').dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
    });

    const zoomImage = () => container.querySelector('[data-testid="pdp-zoom-image-canvas"] img');
    expect(zoomImage().getAttribute('src')).toBe('/products/back.jpg');
    expect(zoomImage().getAttribute('draggable')).toBe('false');

    const pointerEvent = (type, x, y) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerType: { value: 'mouse' },
        pointerId: { value: 1 },
        button: { value: 0 },
        clientX: { value: x },
        clientY: { value: y },
      });
      return event;
    };

    await act(async () => {
      const canvas = container.querySelector('[data-testid="pdp-zoom-image-canvas"]');
      canvas.dispatchEvent(pointerEvent('pointerdown', 320, 300));
      canvas.dispatchEvent(pointerEvent('pointerup', 120, 300));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(zoomImage().getAttribute('src')).toBe('/products/detail.jpg');
    expect(container.querySelector('[aria-label="Product image zoom viewer"]').textContent).toContain('100%');
  });

  test('shows that the preorder balance is due after dispatch', async () => {
    const preorderProduct = { ...product, slug: 'shadow-scale-wide-leg-sweatpants' };
    mockRouteParams.slug = preorderProduct.slug;
    jest.requireMock('@/services/catalog').useLiveCatalog.mockReturnValue({ products: [preorderProduct] });

    await act(async () => root.render(<ProductDetail />));

    const partPayment = container.querySelector('[data-testid="pdp-part-payment"]');
    expect(partPayment.textContent).toContain('PAY ₹499 TODAY. REST AFTER DISPATCH.');
    expect(partPayment.textContent).toContain('only after your order has been dispatched');
    expect(container.textContent).toContain('₹499 today · ₹1,200 after dispatch · Free shipping');
  });
});
