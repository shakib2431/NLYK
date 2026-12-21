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

  test('shows limited-drop messaging and preserves each slide destination', async () => {
    await act(async () => root.render(<StandardHero />));

    expect(container.querySelector('h1').textContent).toBe(
      'NO RESTOCKS. NO REPEATS. NO ORDINARY.'
    );
    expect(container.textContent).toContain(
      'Four collections. Limited quantities. Every design has its moment. Once it\'s gone, it\'s gone.'
    );
    expect(container.textContent).toContain('LIMITED RELEASES | PRE-ORDERS NOW OPEN');

    const cta = () => container.querySelector('[data-testid="hero"] a');
    expect(cta().textContent.trim()).toBe('PRE-ORDER NOW');
    expect(cta().getAttribute('href')).toBe('/new-arrivals');

    await act(async () => jest.advanceTimersByTime(6000));
    expect(cta().getAttribute('href')).toBe('/collections');

    await act(async () => jest.advanceTimersByTime(6000));
    expect(cta().getAttribute('href')).toBe('/all');
  });
});
