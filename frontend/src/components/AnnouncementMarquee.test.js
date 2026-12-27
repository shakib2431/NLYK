import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnnouncementMarquee from './AnnouncementMarquee';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('AnnouncementMarquee', () => {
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

  test('announces New Year discounts and the preorder payment timing', async () => {
    await act(async () => root.render(<AnnouncementMarquee />));

    const announcement = container.querySelector('[data-testid="announcement-bar"]');
    expect(announcement.getAttribute('aria-label')).toBe('New Year offers and brand announcements');
    expect(announcement.textContent).toContain('NEW YEAR OFFER: IN CITY CREWNECK 20% OFF — ₹2,399.');
    expect(announcement.textContent).toContain('NEW YEAR OFFER: SHADOW SCALE SWEATPANTS 15% OFF — ₹1,699.');
    expect(announcement.textContent).toContain('PAY ₹499 TODAY. REST AFTER DISPATCH.');
  });
});
