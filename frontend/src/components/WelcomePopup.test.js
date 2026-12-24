import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import WelcomePopup from './WelcomePopup';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('lucide-react', () => ({
  X: () => null,
}));

jest.mock('framer-motion', () => {
  const React = require('react');
  const motionElement = (tag) => ({ children, initial, animate, exit, transition, ...props }) =>
    React.createElement(tag, props, children);
  return {
    AnimatePresence: ({ children }) => children,
    useReducedMotion: () => false,
    motion: {
      div: motionElement('div'),
      section: motionElement('section'),
    },
  };
});

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    useLocation: () => ({ pathname: '/' }),
    Link: ({ children, onClick, to, ...props }) => React.createElement(
      'a',
      {
        href: to,
        ...props,
        onClick: (event) => {
          event.preventEventDefault?.();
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
    await act(async () => jest.advanceTimersByTime(6000));
  };

  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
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

  test('shows the exact first-drop copy after six seconds', async () => {
    await openPopup();

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('WELCOME TO THE WRONG CROWD.');
    expect(container.textContent).toContain('Pay ₹499 today. Rest before dispatch.');
    expect(container.textContent).toContain('Four pieces. Limited quantities.');

    const cta = container.querySelector('[data-testid="welcome-explore-drops"]');
    expect(cta.textContent).toContain('EXPLORE THE FIRST DROP');
    expect(cta.getAttribute('href')).toBe('/new-arrivals');
  });

  test('close button persists a seven-day suppression', async () => {
    await openPopup();

    const closeButton = container.querySelector('[data-testid="welcome-close"]');
    await act(async () => closeButton.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    ));

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(Number(localStorage.getItem('nalayak_welcome_popup_closed_until'))).toBeGreaterThan(Date.now());
  });

  test('continue exploring closes the popup', async () => {
    await openPopup();

    const continueButton = container.querySelector('[data-testid="welcome-continue-exploring"]');
    await act(async () => continueButton.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    ));

    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
