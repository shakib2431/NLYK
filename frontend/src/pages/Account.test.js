import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Account from './Account';
import { useStore } from '@/context/StoreContext';
import { trackEvent } from '@/services/analytics';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/context/StoreContext', () => ({
  useStore: jest.fn(),
}));

jest.mock('@/components/Reveal', () => ({
  Reveal: ({ children }) => <>{children}</>,
}));

jest.mock('@/components/SafeImg', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/pages/TrackOrder', () => ({
  Timeline: () => null,
}));

jest.mock('react-router-dom', () => ({
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });

jest.mock('@/hooks/useSeo', () => ({
  useSeo: jest.fn(),
}));

jest.mock('@/services/analytics', () => ({
  trackEvent: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
});

const changeInput = (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
};

describe('Account sign-in', () => {
  let container;
  let root;
  let resolveInitialSession;
  let authEvent;
  const setMember = jest.fn();

  beforeEach(() => {
    localStorage.clear();
    setMember.mockClear();
    authEvent = 'sign_up';
    useStore.mockReturnValue({
      wishlistProducts: [],
      member: null,
      setMember,
    });

    global.fetch = jest.fn((url, options = {}) => {
      if (
        String(url).includes('/api/auth/me') &&
        (!options.method || options.method === 'GET')
      ) {
        return new Promise((resolve) => {
          resolveInitialSession = resolve;
        });
      }

      if (String(url).includes('/api/auth/send-email-otp')) {
        return Promise.resolve(jsonResponse({ success: true }));
      }

      if (String(url).includes('/api/auth/verify-email-otp')) {
        return Promise.resolve(jsonResponse({
          success: true,
          verified: true,
          auth_event: authEvent,
          email: 'test@example.com',
          member: {
            id: 'member-1',
            name: 'Test Customer',
            email: 'test@example.com',
            phone: '',
            membership_type: 'free',
            joined_at: '2026-01-01T00:00:00Z',
          },
        }));
      }

      return Promise.resolve({
        ...jsonResponse({ items: [] }),
        json: async () => ({ items: [] }),
      });
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    jest.clearAllMocks();
  });

  test('shows sign-in immediately and keeps a successful login when an older session check returns 401', async () => {
    await act(async () => {
      root.render(<Account />);
    });

    expect(container.querySelector('[data-testid="account-signin"]')).not.toBeNull();

    await act(async () => {
      changeInput(
        container.querySelector('[data-testid="signin-email-input"]'),
        'test@example.com'
      );
      container
        .querySelector('[data-testid="signin-form"]')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(trackEvent).not.toHaveBeenCalled();

    await act(async () => {
      changeInput(container.querySelector('[data-testid="otp-input"]'), '123456');
      container
        .querySelector('[data-testid="otp-form"]')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="account-dashboard"]')).not.toBeNull();
    expect(container.textContent).toContain('Test Customer');
    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith('sign_up', { method: 'email_otp' });
    expect(setMember).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Test Customer', email: 'test@example.com' })
    );

    await act(async () => {
      resolveInitialSession(jsonResponse({ detail: 'not_authenticated' }, 401));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="account-dashboard"]')).not.toBeNull();
    expect(container.textContent).toContain('Test Customer');
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  test('fires login for a returning account after email OTP verification', async () => {
    authEvent = 'login';
    await act(async () => {
      root.render(<Account />);
    });

    await act(async () => {
      changeInput(container.querySelector('[data-testid="signin-email-input"]'), 'test@example.com');
      container
        .querySelector('[data-testid="signin-form"]')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(trackEvent).not.toHaveBeenCalled();
    await act(async () => {
      changeInput(container.querySelector('[data-testid="otp-input"]'), '123456');
      container
        .querySelector('[data-testid="otp-form"]')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith('login', { method: 'email_otp' });
  });
});
