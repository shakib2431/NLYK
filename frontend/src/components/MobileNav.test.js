import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MobileNav from './MobileNav';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-router-dom', () => ({
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });

describe('MobileNav account link', () => {
  let container;
  let root;

  const renderMenu = async () => {
    container = document.createElement('div');
    root = createRoot(container);
    await act(async () => {
      root.render(<MobileNav onClose={jest.fn()} />);
    });
  };

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container?.remove();
    localStorage.clear();
  });

  test('shows the signed-in customer name', async () => {
    localStorage.setItem('nalayak_user', JSON.stringify({
      name: 'Shakib',
      email: 'shakib@example.com',
    }));

    await renderMenu();

    expect(container.querySelector('[data-testid="mobile-nav-account"]').textContent)
      .toBe('MY ACCOUNT · Shakib');
  });

  test('keeps the sign-in label for signed-out customers', async () => {
    await renderMenu();

    expect(container.querySelector('[data-testid="mobile-nav-account"]').textContent)
      .toBe('LOGIN / ACCOUNT');
  });
});
