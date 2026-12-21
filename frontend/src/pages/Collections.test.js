import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Collections from './Collections';
import { collections, products } from '@/data/storeData';
import { useLiveCatalog } from '@/services/catalog';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ children, to, ...props }) => React.createElement('a', { href: to, ...props }, children),
  };
}, { virtual: true });

jest.mock('@/services/catalog', () => ({
  LAUNCH_CATEGORY_IDS: ['hoodies', 'bottoms'],
  LAUNCH_CATEGORY_LABELS: { hoodies: 'Sweatshirts & Hoodies', bottoms: 'Sweatpants' },
  LAUNCH_COLORS: [],
  LAUNCH_SIZES: [],
  sortProducts: (items) => items,
  useLiveCatalog: jest.fn(),
}));

jest.mock('@/components/SafeImg', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ id, alt }) => React.createElement('img', { src: id, alt }),
  };
});

jest.mock('@/components/ProductCard', () => () => null);
jest.mock('@/components/Reveal', () => ({
  Reveal: ({ children }) => children,
}));
jest.mock('@/components/AdvanceFilterDrawer', () => () => null);
jest.mock('@/hooks/useSeo', () => ({ useSeo: () => {} }));

describe('Collections launch presentation', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    root = createRoot(container);
    const launchProducts = products.filter((product) =>
      [
        'nalayak-in-city-crewneck',
        'crimson-dragon-hoodie',
        'shadow-scale-wide-leg-sweatpants',
        'dragon-squad-set',
      ].includes(product.slug)
    );
    useLiveCatalog.mockReturnValue({ products: launchProducts, collections, categories: [] });
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container?.remove();
  });

  test('links the four collection tiles to their exact collection detail routes', async () => {
    await act(async () => root.render(<Collections />));

    const links = [...container.querySelectorAll('[data-testid^="collection-card-"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      collections.map((collection) => `/collections/${collection.slug}`)
    );
    expect(links.map((link) => link.querySelector('img')?.getAttribute('src'))).toEqual(
      collections.map((collection) => collection.tileImage || collection.image)
    );
    expect(container.textContent).toContain('THE FIRST DROP — 04 EXCLUSIVE PIECES');
    expect(container.textContent).toContain(
      'FOUR DESIGNS. NO RE-RUNS. Limited releases. Pre-orders now open.'
    );
  });
});
