import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useReducedMotion } from 'framer-motion';
import { Categories, StandardHero } from './Home';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('framer-motion', () => ({
  motion: {},
  useReducedMotion: jest.fn(() => false),
  useScroll: jest.fn(),
  useSpring: jest.fn(),
  useTransform: jest.fn(),
}));

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ children, to, ...props }) => React.createElement('a', { href: to, ...props }, children),
  };
}, { virtual: true });

jest.mock('@/services/catalog', () => ({
  useLiveCatalog: jest.fn(),
}));

jest.mock('@/components/ResponsiveImage', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ src }) => React.createElement('div', { 'data-image-src': src }),
  };
});
jest.mock('@/components/SafeImg', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ id, alt, ...props }) => React.createElement('img', { ...props, src: id, alt }),
  };
});
jest.mock('@/components/Reveal', () => {
  const React = require('react');
  return {
    Reveal: ({ children, className }) => React.createElement('div', { className }, children),
  };
});
jest.mock('@/components/SectionHeader', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ title }) => React.createElement('h2', null, title),
  };
});

describe('StandardHero', () => {
  let container;
  let root;

  beforeEach(() => {
    jest.useFakeTimers();
    useReducedMotion.mockReturnValue(false);
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container?.remove();
    jest.useRealTimers();
  });

  test('shows the responsive campaign art and preserves each slide destination', async () => {
    await act(async () => root.render(<StandardHero />));

    expect(container.querySelector('h1').textContent).toBe('NOT FOR EVERYONE.');
    expect(container.querySelector('[data-image-src]').getAttribute('data-image-src')).toBe(
      '/hero/nalayak-hero-slide-1-desktop.jpg'
    );
    expect(container.textContent).toContain('Crimson Dragon Hoodie with the Shadow Scale Sweatpants.');

    const cta = () => Array.from(container.querySelectorAll('[data-testid="hero"] a'))
      .find((link) => link.textContent.trim() === 'PRE-ORDER NOW');
    expect(cta().textContent.trim()).toBe('PRE-ORDER NOW');
    expect(cta().getAttribute('href')).toBe('/new-arrivals');

    await act(async () => jest.advanceTimersByTime(6000));
    expect(container.querySelector('h1').textContent).toBe('THE CITY NEVER SLEEPS.');
    expect(cta().getAttribute('href')).toBe('/collections');

    await act(async () => jest.advanceTimersByTime(6000));
    expect(container.querySelector('h1').textContent).toBe('THE DRAGON HAS AN EYE.');
    expect(cta().getAttribute('href')).toBe('/all');
  });
});

describe('Categories', () => {
  let container;
  let root;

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

  test('uses the Shadow Scale product art and fills the first-drop tile', async () => {
    const categories = [
      { slug: 'hoodies', name: 'SWEATSHIRTS & HOODIES', image: '/wrong/hoodies.jpg', is_active: true, display_order: 1 },
      { slug: 'bottoms', name: 'SWEATPANTS', image: '/female-jeans-chain.png', is_active: true, display_order: 2 },
    ];

    await act(async () => root.render(<Categories categories={categories} />));

    const pantsTile = container.querySelector('[data-testid="category-tile-sweatpants"]');
    expect(pantsTile.querySelector('img').getAttribute('src')).toBe(
      '/products/01-shadow-scale-sweatpants-male-model-front.jpg'
    );

    const firstDrop = container.querySelector('[data-testid="category-first-drop"]');
    expect(firstDrop).not.toBeNull();
    expect(firstDrop.querySelector('img').getAttribute('src')).toBe('/collections/first-drop-grid.png');
  });
});
