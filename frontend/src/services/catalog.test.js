jest.mock('@/services/backend', () => ({
  backendBaseUrl: () => 'https://api.example.test',
}));

import { getProductBySlug, refreshCatalog } from './catalog';

const inCityGallery = [
  '/products/nalayak-in-city-sweatshirt-front.jpg',
  '/products/nalayak-in-city-sweatshirt-back.jpg',
  '/products/nalayak-in-city-sweatshirt-front-angle.jpg',
  '/products/nalayak-in-city-sweatshirt-front-back.jpg',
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
