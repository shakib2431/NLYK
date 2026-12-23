import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useStore } from '@/context/StoreContext';
import WelcomePopup from './WelcomePopup';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/context/StoreContext', () => ({
  useStore: jest.fn(),
}));

jest.mock('@/services/supabase', () => ({ supabase: null }));
jest.mock('@/services/analytics', () => ({ trackEvent: jest.fn() }));
jest.mock('@/services/backend', () => ({ backendBaseUrl: jest.fn(() => '') }));
jest.mock('@/services/email', () => ({ sendWelcomeEmail: jest.fn() }));
jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

jest.mock('lucide-react', () => ({
  X: () => null,
  ArrowRight: () => null,
  ArrowUpRight: () => null,
}));

jest.mock('framer-motion', () => {
  const React = require('react');
  const motionElement = (tag) => ({ children, initial, animate, exit, transition, ...props }) =>
    React.createElement(tag, props, children);
  return {
    AnimatePresence: ({ children }) => children,
    motion: {
      div: motionElement('div'),
      section: motionElement('section'),
    },
  };
});

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ children, onClick, to, ...props }) => React.createElement(
      'a',
      {
        href: to,
        ...props,
        onClick: (event) => {
          event.preventDefault();
          onClick?.(event);
        },
      },
      children
    ),
  };
}, { virtual: true });

describe('WelcomePopup limited-drop announcement', () => {
  let container;
  let root;

  const renderPopup = async () => {
    await act(async () => root.render(<WelcomePopup />));
  };

  const openPopup = async () => {
    await renderPopup();
    await act(async () => jest.advanceTimersByTime(30000));
  };

  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    useStore.mockReturnValue({ member: null, joinMember: jest.fn() });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container?.remove();
    localStorage.clear();
    jest.useRealTimers();
  });

  test('announces limited drops and links to the existing pre-order destination', async () => {
    await openPopup();

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('NOT EVERY DROP COMES TWICE.');
    expect(container.textContent).toContain('Welcome to NAलAYAK.');
    expect(container.textContent).toContain('Four exclusive collections. Limited quantities.');
    const cta = container.querySelector('[data-testid="welcome-explore-drops"]');
    expect(cta.textContent).toContain('EXPLORE THE DROPS');
    expect(cta.getAttribute('href')).toBe('/new-arrivals');

    await act(async () => cta.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    ));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(localStorage.getItem('nalayak_welcomed')).toBe('1');
  });

  test('keeps the existing close button and persists dismissal across visits', async () => {
    await openPopup();
    const closeButton = container.querySelector('[data-testid="welcome-close"]');
    expect(closeButton).not.toBeNull();

    await act(async () => closeButton.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    ));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(localStorage.getItem('nalayak_welcomed')).toBe('1');

    await act(async () => root.unmount());
    root = createRoot(container);
    await renderPopup();
    await act(async () => jest.advanceTimersByTime(7000));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  test('continues exploring without blocking the page', async () => {
    await openPopup();
    const continueButton = container.querySelector('[data-testid="welcome-continue-exploring"]');
    expect(continueButton.textContent).toBe('CONTINUE EXPLORING');

    await act(async () => continueButton.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    ));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(localStorage.getItem('nalayak_welcomed')).toBe('1');
  });
});
