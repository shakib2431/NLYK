import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ResponsiveImage from './ResponsiveImage';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('ResponsiveImage', () => {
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

  test('uses the mobile source when optimized variants are not in the manifest', async () => {
    await act(async () => {
      root.render(
        <ResponsiveImage
          src="/hero/unlisted-desktop.jpg"
          mobileSrc="/hero/unlisted-mobile.jpg"
          alt="Campaign"
        />
      );
    });

    const source = container.querySelector('picture > source');
    expect(source.getAttribute('media')).toBe('(max-width: 767px)');
    expect(source.getAttribute('srcset')).toBe('/hero/unlisted-mobile.jpg');
    expect(container.querySelector('picture > img').getAttribute('src')).toBe(
      '/hero/unlisted-desktop.jpg'
    );
  });
});
