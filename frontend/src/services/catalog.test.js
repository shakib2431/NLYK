jest.mock('@/services/backend', () => ({
  backendBaseUrl: () => 'https://api.example.test',
}));

import { getCollections, getProductBySlug, refreshCatalog } from './catalog';

const inCityGallery = [
  '/products/01-nalayak-in-city-crewneck-male-model-front.jpg',
  '/products/02-nalayak-in-city-crewneck-female-model-front.jpg',
  '/products/03-nalayak-in-city-crewneck-male-model-back.jpg',
  '/products/04-nalayak-in-city-crewneck-female-model-back.jpg',
  '/products/05-nalayak-in-city-crewneck-male-model-side.jpg',
  '/products/06-nalayak-in-city-crewneck-female-model-side.jpg',
  '/products/07-nalayak-in-city-crewneck-male-model-detail.jpg',
  '/products/08-nalayak-in-city-crewneck-female-model-detail.jpg',
];

const shadowScaleGallery = [
  '/products/01-shadow-scale-sweatpants-male-model-front.jpg',
  '/products/02-shadow-scale-sweatpants-female-model-front.jpg',
  '/products/03-shadow-scale-sweatpants-male-model-back.jpg',
  '/products/04-shadow-scale-sweatpants-model-waist-down-detail.jpg',
];

const dragonSquadGallery = [
  '/products/01-dragon-coord-set-male-model-front.jpg',
  '/products/02-dragon-coord-set-female-model-front.jpg',
  '/products/03-dragon-coord-set-male-model-back-dragon-eye-open.jpg',
  '/products/04-dragon-coord-set-female-model-back-zip-closed.jpg',
  '/products/05-dragon-coord-set-model-detail.jpg',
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
  expect(inCity.price).toBe(2399);
  expect(inCity.compareAt).toBe(2999);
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
  expect(getProductBySlug('crimson-dragon-hoodie')).toMatchObject({ price: 2399, compareAt: 2999 });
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
  expect(hoodie.price).toBe(2399);
  expect(hoodie.compareAt).toBe(2999);
  expect(hoodie.images).toEqual([
    '/products/01-crimson-dragon-hoodie-model-front.jpg',
    '/products/02-crimson-dragon-hoodie-model-back-zip-closed.jpg',
    '/products/03-crimson-dragon-hoodie-model-back-dragon-eye-open.jpg',
    '/products/04-crimson-dragon-hoodie-model-side-profile.jpg',
    '/products/05-crimson-dragon-hoodie-model-detail-close-up.jpg',
    '/products/01-crimson-dragon-hoodie-female-model-front.jpg',
    '/products/02-crimson-dragon-hoodie-female-model-back-zip-closed.jpg',
    '/products/03-crimson-dragon-hoodie-female-model-back-zip-open.jpg',
    '/products/04-crimson-dragon-hoodie-female-model-side-profile.jpg',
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
    price: 1599,
    compareAt: 1999,
    category: 'bottoms',
    images: shadowScaleGallery,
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
    price: 3999,
    compareAt: 4999,
    badge: 'LIMITED PRE-ORDER',
    images: dragonSquadGallery,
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
  expect(getCollections()[0].image).toBe('/collections/nalayak-first-drop-collection-hero-desktop.jpg');
  expect(getCollections()[0].tileImage).toBe('/collections/first-drop-grid.png');
  expect(getProductBySlug('nalayak-in-city-crewneck').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('crimson-dragon-hoodie').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('shadow-scale-wide-leg-sweatpants').badge).toBe('PRE-ORDER');
  expect(getProductBySlug('dragon-squad-set').badge).toBe('LIMITED PRE-ORDER');
});
