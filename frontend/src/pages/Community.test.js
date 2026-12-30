import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Community from './Community';
import { trackEvent } from '@/services/analytics';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/services/backend', () => ({
  backendBaseUrl: () => 'http://api.test',
}));

jest.mock('@/services/analytics', () => ({
  trackEvent: jest.fn(),
}));

jest.mock('@/hooks/useSeo', () => ({
  useSeo: jest.fn(),
}));

jest.mock('react-router-dom', () => {
  const ReactRouterMock = jest.requireActual('react');
  return {
    Link: ({ children, to, ...props }) => ReactRouterMock.createElement('a', { href: to, ...props }, children),
    useLocation: () => ({ pathname: global.window.location.pathname }),
    useParams: () => {
      const story = global.window.location.pathname.match(/^\/community\/story\/([^/]+)/);
      const discussion = global.window.location.pathname.match(/^\/community\/discussion\/([^/]+)/);
      const profile = global.window.location.pathname.match(/^\/community\/profile\/([^/]+)/);
      return {
        slug: story?.[1] || discussion?.[1],
        memberId: profile?.[1],
      };
    },
  };
}, { virtual: true });

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    info: jest.fn(),
    success: jest.fn(),
  },
}));

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  };
}

describe('Community', () => {
  let container;
  let root;

  beforeEach(() => {
    window.history.pushState({}, '', '/community');
    window.fetch = jest.fn(async (url) => {
      const path = String(url);
      if (path.endsWith('/api/auth/me')) return jsonResponse({ detail: 'not_authenticated' }, 401);
      if (path.endsWith('/api/community/stats')) return jsonResponse({ members: 4, stories: 2 });
      if (path.endsWith('/api/community/prompts')) return jsonResponse({ current: null, archive: [] });
      if (path.includes('/api/community/discussions')) return jsonResponse({ discussions: [] });
      if (path.includes('/api/community/stories?')) return jsonResponse({ stories: [], has_more: false });
      if (path.includes('/api/community/comments?')) return jsonResponse({ comments: [] });
      return jsonResponse({ detail: 'not_found' }, 404);
    });
    trackEvent.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
      root = null;
    }
    container.remove();
  });

  test('public community page loads without requiring sign-in', async () => {
    await act(async () => {
      root.render(<Community />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain('THE WRONG');
    expect(container.textContent).toContain('The story wall.');
    expect(container.querySelector('a[href="/account"]')?.textContent).toContain('SIGN IN TO JOIN');
  });

  test('story page is readable without signing in and records an approved-story view', async () => {
    window.history.pushState({}, '', '/community/story/a-member-story');
    window.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/api/auth/me')) return jsonResponse({ detail: 'not_authenticated' }, 401);
      if (path.endsWith('/api/community/stories/a-member-story')) {
        return jsonResponse({
          story: {
            id: 'story-id',
            slug: 'a-member-story',
            author_id: 'member-id',
            display_name: 'A Member',
            city: 'Kolkata',
            tags: ['creativity'],
            when_called: 'They said I was not serious.',
            what_next: 'I kept making things.',
            building_now: 'I am building a label.',
            excerpt: 'A real story.',
            support_count: 0,
            created_at: '2026-12-28T00:00:00+00:00',
            approved_at: '2026-12-28T00:00:00+00:00',
          },
        });
      }
      if (path.includes('/api/community/comments?')) return jsonResponse({ comments: [] });
      return jsonResponse({ detail: 'not_found' }, 404);
    });

    await act(async () => {
      root.render(<Community />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain('A Member’s story');
    expect(container.textContent).toContain('They said I was not serious.');
    expect(container.querySelector('a[href="/account"]')?.textContent).toContain('SIGN IN TO JOIN');
    expect(trackEvent).toHaveBeenCalledWith('story_approved_view');
  });

  test('invalid successful API bodies do not crash the community page', async () => {
    window.fetch.mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/api/auth/me')) return jsonResponse({ detail: 'not_authenticated' }, 401);
      if (path.includes('/api/community/')) {
        return {
          ok: true,
          status: 200,
          text: async () => '<!doctype html><html></html>',
          json: async () => null,
        };
      }
      return jsonResponse({}, 200);
    });

    await act(async () => {
      root.render(<Community />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain('THE WRONG');
    const formToggle = Array.from(container.querySelectorAll('button')).find((button) => button.textContent.includes('TELL YOUR STORY'));
    expect(formToggle).toBeTruthy();
    await act(async () => formToggle.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(container.querySelector('[data-testid="story-submit-form"]')).not.toBeNull();
  });
});
