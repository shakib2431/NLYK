import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useReducedMotion } from 'framer-motion';
import { StandardHero } from './Home';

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

    const cta = () => container.querySelector('[data-testid="hero"] a');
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
