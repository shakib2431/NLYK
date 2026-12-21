jest.mock('@/services/backend', () => ({
  backendBaseUrl: () => 'https://api.example.test',
}));

import { getCollections, getProductBySlug, refreshCatalog } from './catalog';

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

test('keeps Dragon Squad as a discounted bundle with separate piece sizes', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [{
            id: 'p35',
            slug: 'dragon-squad-set',
            price: 4899,
            compareAt: null,
            images: ['/products/old-bundle-image.jpg'],
            sizes: ['HOODIE XS / PANTS XS'],
          }],
        }
      : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  expect(getProductBySlug('dragon-squad-set')).toMatchObject({
    id: 'p35',
    price: 4699,
    compareAt: 4899,
    badge: 'LIMITED PRE-ORDER',
    images: [
      '/products/dragon-squad-set-front.png',
      '/products/dragon-squad-set-back.png',
      '/products/dragon-squad-set-three-quarter.png',
      '/products/dragon-squad-set-three-angle-triptych.png',
      '/products/dragon-squad-set-full-outfit.png',
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    bundleComponents: [
      { key: 'hoodie', cartLabel: 'HOODIE' },
      { key: 'sweatpants', cartLabel: 'PANTS' },
    ],
  });
});

test('keeps the four first-drop collections and pre-order badges over legacy catalog data', async () => {
  localStorage.clear();
  global.fetch = jest.fn((url) => {
    const data = url.endsWith('/api/catalog/products')
      ? {
          products: [
            { id: 'p_top_03', slug: 'nalayak-in-city-crewneck', badge: 'NEW' },
            { id: 'p_top_01', slug: 'crimson-dragon-hoodie', badge: 'NEW' },
            { id: 'p34', slug: 'shadow-scale-wide-leg-sweatpants', badge: 'NEW' },
            { id: 'p35', slug: 'dragon-squad-set', badge: 'LIMITED' },
          ],
        }
      : url.endsWith('/api/catalog/collections')
        ? { collections: [{ slug: 'limited-drops', image: '/old-image-with-copy.jpg' }] }
        : {};

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(data),
    });
  });

  await refreshCatalog();

  expect(getCollections().map(({ slug, title, products }) => ({ slug, title, products }))).toEqual([
    {
      slug: 'limited-drops',
      title: 'THE FIRST DROP',
      products: [
        'nalayak-in-city-crewneck',
        'crimson-dragon-hoodie',
        'shadow-scale-wide-leg-sweatpants',
        'dragon-squad-set',
      ],
    },
    {
      slug: 'after-hours',
      title: 'SWEATSHIRTS & HOODIES',
      products: ['nalayak-in-city-crewneck', 'crimson-dragon-hoodie'],
    },
    {
      slug: 'everyday-nalayak',
      title: 'SWEATPANTS',
      products: ['shadow-scale-wide-leg-sweatpants'],
    },
    {
      slug: 'co-ord-sets',
      title: 'CO-ORD SETS',
      products: ['dragon-squad-set'],
    },
  ]);
  expect(getCollections()[0].image).toBe('/collections/limited-drops.jpg');
  expect(getCollections()[0].tileImage).toBe('/collections/first-drop-grid.png');
  expect(getProductBySlug('nalayak-in-city-crewneck').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('crimson-dragon-hoodie').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('shadow-scale-wide-leg-sweatpants').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('dragon-squad-set').badge).toBe('LIMITED PRE-ORDER');
});
