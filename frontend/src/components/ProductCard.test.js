import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ProductCard from './ProductCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ children, to, ...props }) => React.createElement('a', { href: to, ...props }, children),
  };
}, { virtual: true });

jest.mock('framer-motion', () => ({ motion: {} }));

jest.mock('sonner', () => ({ toast: jest.fn() }));

jest.mock('@/components/SafeImg', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ id, w, ...props }) => React.createElement('img', { ...props, src: id }),
  };
});

jest.mock('@/context/StoreContext', () => ({
  useStore: () => ({
    wishlist: [],
    toggleWishlist: jest.fn(),
    addToCart: jest.fn(),
    member: null,
  }),
}));

jest.mock('@/services/membership', () => ({ canPurchase: () => true }));

describe('ProductCard image carousel', () => {
  let container;
  let root;

  const product = {
    slug: 'test-hoodie',
    name: 'Test Hoodie',
    images: ['/products/front.jpg', '/products/back.jpg', '/products/detail.jpg'],
    colors: [{ name: 'Jet', hex: '#171614' }],
    sizes: ['S', 'M'],
    stock: 5,
    price: 100,
  };

  beforeEach(() => {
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

  test('selects product images with dots and advances on touch swipe without navigating', async () => {
    await act(async () => root.render(<ProductCard product={product} />));

    const link = container.querySelector('[data-testid="product-link-test-hoodie"]');
    const dots = container.querySelectorAll('[data-testid^="product-image-dot-test-hoodie-"]');
    const image = () => link.querySelector('img').getAttribute('src');

    expect(dots).toHaveLength(3);
    expect(image()).toBe('/products/front.jpg');

    await act(async () => {
      dots[2].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(image()).toBe('/products/detail.jpg');
    expect(dots[2].getAttribute('aria-pressed')).toBe('true');

    const pointerEvent = (type, x, y) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerType: { value: 'touch' },
        clientX: { value: x },
        clientY: { value: y },
      });
      return event;
    };

    let clickEvent;
    await act(async () => {
      link.dispatchEvent(pointerEvent('pointerdown', 300, 100));
      link.dispatchEvent(pointerEvent('pointerup', 240, 100));
      clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      link.dispatchEvent(clickEvent);
    });

    expect(image()).toBe('/products/front.jpg');
    expect(clickEvent.defaultPrevented).toBe(true);
  });
});
