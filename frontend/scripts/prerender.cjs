const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer');
const chromium = process.platform === 'linux' ? require('@sparticuz/chromium').default : null;
const readStoreData = require('./read-store-data.cjs');

const buildDir = path.resolve(__dirname, '../build');
const publicDir = path.resolve(__dirname, '../public');
const siteUrl = 'https://nalayak.store';
const launchProductSlugs = new Set([
  'nalayak-in-city-crewneck',
  'crimson-dragon-hoodie',
  'shadow-scale-wide-leg-sweatpants',
  'dragon-squad-set',
]);
const publicPages = [
  '/',
  '/new-arrivals',
  '/men',
  '/women',
  '/hoodies',
  '/bottoms',
  '/shop',
  '/all',
  '/collections',
  '/about',
  '/contact',
  '/size-guide',
  '/shipping',
  '/pre-order-policy',
  '/returns',
  '/faq',
  '/membership',
  '/community',
];
const appPages = [
  '/cart',
  '/account',
  '/admin',
  '/search',
  '/wishlist',
  '/track',
  '/club',
  '/club/drops',
  '/membership/founding',
  '/custom-design',
];
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function createStaticServer() {
  return http.createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url, 'http://127.0.0.1');
      const requestedPath = decodeURIComponent(requestUrl.pathname);
      let filePath = path.resolve(buildDir, `.${requestedPath}`);
      if (!filePath.startsWith(buildDir)) {
        response.writeHead(400).end('Bad request');
        return;
      }

      try {
        const stats = await fs.stat(filePath);
        if (stats.isDirectory()) {
          const indexPath = path.join(filePath, 'index.html');
          try {
            await fs.access(indexPath);
            filePath = indexPath;
          } catch {
            filePath = path.join(buildDir, 'index.html');
          }
        }
      } catch {
        filePath = path.join(buildDir, 'index.html');
      }

      const content = await fs.readFile(filePath);
      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      });
      response.end(content);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
}

function outputPathForRoute(route) {
  return route === '/'
    ? path.join(buildDir, 'index.html')
    : path.join(buildDir, route.slice(1), 'index.html');
}

async function writeSnapshot(page, route, origin) {
  await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(
      () => document.querySelector('#root main h1') || document.querySelector('#root h1'),
      { timeout: 30000 }
    );
  } catch (error) {
    const state = await page.evaluate(() => ({
      title: document.title,
      path: window.location.pathname,
      rootText: document.querySelector('#root')?.innerText?.slice(0, 300),
    }));
    throw new Error(`Could not render ${route}: ${JSON.stringify(state)} (${error.message})`);
  }
  await new Promise((resolve) => setTimeout(resolve, 300));

  const metadata = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    h1: document.querySelector('#root main h1, #root h1')?.textContent?.trim(),
  }));
  if (!metadata.title || !metadata.description || !metadata.canonical || !metadata.h1) {
    throw new Error(`Missing rendered SEO metadata or H1 for ${route}`);
  }

  const targetPath = outputPathForRoute(route);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, await page.content());
  console.log(`Prerendered ${route}`);
}

async function writeCrawlerFiles(routes) {
  const lastmod = new Date().toISOString().slice(0, 10);
  const entries = routes.map((route) => (
    `  <url><loc>${siteUrl}${route === '/' ? '/' : route}</loc><lastmod>${lastmod}</lastmod></url>`
  ));
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9',
    '        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
  await fs.writeFile(path.join(buildDir, 'sitemap.xml'), sitemap);
  await fs.writeFile(
    path.join(buildDir, 'robots.txt'),
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /account',
      'Disallow: /admin',
      'Disallow: /cart',
      'Disallow: /checkout',
      'Disallow: /club/drops',
      'Disallow: /membership/founding',
      'Disallow: /search',
      'Disallow: /track',
      'Disallow: /wishlist',
      `Sitemap: ${siteUrl}/sitemap.xml`,
      '',
    ].join('\n')
  );
}

async function main() {
  const { products, collections } = readStoreData();
  const productRoutes = products
    .filter((product) => launchProductSlugs.has(product.slug))
    .map((product) => `/product/${product.slug}`);
  const activeCollections = collections.filter((collection) =>
    collection.products.some((slug) => launchProductSlugs.has(slug))
  );
  const collectionRoutes = activeCollections.map((collection) => `/collections/${collection.slug}`);
  const routesToRender = [...new Set([...publicPages, ...collectionRoutes, ...productRoutes, ...appPages])];
  const routesForSitemap = [...new Set([...publicPages, ...collectionRoutes, ...productRoutes])];
  const server = createStaticServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;
  let browser;
  try {
    const launchOptions = chromium
      ? {
          args: await puppeteer.defaultArgs({
            args: chromium.args,
            headless: 'shell',
          }),
          executablePath: await chromium.executablePath(),
          headless: 'shell',
        }
      : {
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        };
    browser = await puppeteer.launch(launchOptions);
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    page.on('pageerror', (error) => console.error('Prerender browser error:', error.message));
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('nalayak_welcomed', '1');
      localStorage.setItem('nalayak_analytics_consent', 'denied');
    });

    for (const route of routesToRender) {
      await writeSnapshot(page, route, origin);
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  await writeCrawlerFiles(routesForSitemap);
  console.log(`Generated sitemap.xml with ${routesForSitemap.length} public URLs.`);
}

main().catch((error) => {
  console.error('Prerender failed:', error);
  process.exitCode = 1;
});
