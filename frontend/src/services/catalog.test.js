jest.mock('@/services/backend', () => ({
  backendBaseUrl: () => 'https://api.example.test',
}));

import { getProductBySlug, refreshCatalog } from './catalog';

const inCityGallery = [
  '/products/nalayak-in-city-sweatshirt-front.jpg',
  '/products/nalayak-in-city-sweatshirt-back.jpg',
  '/products/nalayak-in-city-sweatshirt-front-angle.jpg',
  '/products/nalayak-in-city-sweatshirt-front-back.jpg',
  '/products/nalayak-in-city-sweatshirt-back-angle.jpg',
];

test('keeps the supplied In City gallery when live catalog returns its previous image', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [{
            id: 'p_top_03',
            slug: 'nalayak-in-city-crewneck',
            price: 2499,
            compareAt: 2999,
            images: ['/products/nalayak-in-city-sweatshirt-front.jpg'],
          }],
        }
      : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  const inCity = getProductBySlug('nalayak-in-city-crewneck');
  expect(inCity.images).toEqual(inCityGallery);
  expect(inCity.price).toBe(2999);
  expect(inCity.compareAt).toBeNull();
});

test('hides the archived Warrior and keeps the Crimson Dragon price over stale live data', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [
            { id: 'p_top_02', slug: 'nalayak-warrior-crewneck', price: 2499, compareAt: 2999 },
            { id: 'p_top_01', slug: 'crimson-dragon-hoodie', price: 2899, compareAt: 3499 },
          ],
        }
      : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  expect(getProductBySlug('nalayak-warrior-crewneck')).toBeNull();
  expect(getProductBySlug('crimson-dragon-hoodie')).toMatchObject({ price: 2999, compareAt: null });
});

test('keeps the supplied Crimson Dragon gallery and price over stale live data', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [{
            id: 'p_top_01',
            slug: 'crimson-dragon-hoodie',
            price: 2899,
            compareAt: 3499,
            images: ['/products/crimson-dragon-hoodie-front.jpg'],
          }],
        }
      : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  const hoodie = getProductBySlug('crimson-dragon-hoodie');
  expect(hoodie.price).toBe(2999);
  expect(hoodie.compareAt).toBeNull();
  expect(hoodie.images).toEqual([
    '/products/crimson-dragon-hoodie-front.jpg',
    '/products/crimson-dragon-hoodie-back-zip-open.jpg',
    '/products/crimson-dragon-hoodie-back-zip-closed.jpg',
    '/products/crimson-dragon-hoodie-zip-detail-open.jpg',
    '/products/crimson-dragon-hoodie-dragon-artwork.jpg',
    '/products/crimson-dragon-hoodie-zip-detail-closed.jpg',
  ]);
});

test('excludes the retired Daily Chaos Joggers and keeps Shadow Scale pants available', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [
            { id: 'p20', slug: 'daily-chaos-joggers', status: 'active' },
            {
              id: 'p34',
              slug: 'shadow-scale-wide-leg-sweatpants',
              name: 'SHADOW SCALE WIDE-LEG SWEATPANTS',
              price: 1799,
              category: 'bottoms',
              images: ['/products/old-pants-image.jpg'],
            },
          ],
        }
      : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  expect(getProductBySlug('daily-chaos-joggers')).toBeNull();
  expect(getProductBySlug('shadow-scale-wide-leg-sweatpants')).toMatchObject({
    name: 'SHADOW SCALE WIDE-LEG SWEATPANTS',
    price: 1999,
    category: 'bottoms',
  });
});
