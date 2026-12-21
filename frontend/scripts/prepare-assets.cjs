const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const readStoreData = require('./read-store-data.cjs');

sharp.concurrency(1);

const publicDir = path.resolve(__dirname, '../public');
const outputDir = path.join(publicDir, 'image-variants');
const manifestPath = path.resolve(__dirname, '../src/data/imageManifest.json');
const brandSourcePath = path.resolve(__dirname, '../src/assets/brand/nalayak-brand-mark-source.jpeg');
const wordmarkSourcePath = path.resolve(__dirname, '../src/assets/brand/nalayak-wordmark-source.jpeg');
const widths = [320, 640, 960, 1280, 1600];
const imageDirectories = ['hero', 'products', 'collections', 'editorial'];
const individualImages = [
  'og-image.png',
  'female-jeans-chain.png',
  'product-pack/WhatsApp Image 2026-10-08 at 2.25.55 PM (1).jpeg',
];

async function collectImages() {
  const files = [...individualImages];

  for (const directory of imageDirectories) {
    const root = path.join(publicDir, directory);
    const entries = await fs.readdir(root, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && /\.(?:jpe?g|png)$/i.test(entry.name)) {
        files.push(path.join(directory, entry.name));
      }
    }
  }

  return [...new Set(files)];
}

async function writeVariants(relativePath) {
  const sourcePath = path.join(publicDir, relativePath);
  const sourceUrl = `/${relativePath.split(path.sep).join('/')}`;
  const metadata = await sharp(sourcePath).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error(`Image dimensions are missing: ${relativePath}`);
  }

  const isShadowScalePant = path
    .basename(relativePath)
    .startsWith('shadow-scale-wide-leg-sweatpants-');
  const availableWidths = widths.filter((width) => width < metadata.width);
  if (isShadowScalePant && !availableWidths.includes(metadata.width)) {
    availableWidths.push(metadata.width);
  }
  if (availableWidths.length === 0) availableWidths.push(metadata.width);

  const parsedPath = path.parse(relativePath);
  const imageManifest = {
    width: metadata.width,
    height: metadata.height,
    avif: [],
    webp: [],
  };

  for (const width of availableWidths) {
    const variantName = `${parsedPath.name}-${width}`;
    const relativeDirectory = parsedPath.dir
      ? path.join(parsedPath.dir, variantName)
      : variantName;
    const variantDirectory = path.join(outputDir, path.dirname(relativeDirectory));
    await fs.mkdir(variantDirectory, { recursive: true });

    const outputWidth = Math.min(width, metadata.width);
    for (const format of ['avif', 'webp']) {
      const outputName = `${relativeDirectory}.${format}`;
      const outputPath = path.join(outputDir, `${relativeDirectory}.${format}`);
      let pipeline = sharp(sourcePath).resize({ width: outputWidth, withoutEnlargement: true });
      pipeline = format === 'avif'
        ? pipeline.avif({ quality: isShadowScalePant ? 72 : 48, effort: 4 })
        : pipeline.webp({ quality: isShadowScalePant ? 88 : 72, effort: 4 });
      await pipeline.toFile(outputPath);
      imageManifest[format].push({
        src: `/image-variants/${outputName.split(path.sep).join('/')}`,
        width: outputWidth,
      });
    }
  }

  return [sourceUrl, imageManifest];
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function removeWhiteBackground(sourcePath, canvasWidth, canvasHeight, padding) {
  const { data, info } = await sharp(sourcePath)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);

  for (let pixel = 0, offset = 0; pixel < info.width * info.height; pixel += 1, offset += 4) {
    const red = data[pixel * 3];
    const green = data[pixel * 3 + 1];
    const blue = data[pixel * 3 + 2];
    const background = Math.min(red, green, blue);
    const alpha = 255 - background;
    if (alpha < 20) continue;

    rgba[offset] = Math.min(255, Math.round(((red - background) * 255) / alpha));
    rgba[offset + 1] = Math.min(255, Math.round(((green - background) * 255) / alpha));
    rgba[offset + 2] = Math.min(255, Math.round(((blue - background) * 255) / alpha));
    rgba[offset + 3] = alpha;
  }

  const lightArtwork = await sharp(rgba, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
    .resize(canvasWidth - padding * 2, canvasHeight - padding * 2, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: padding,
      bottom: padding,
      left: padding,
      right: padding,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  const darkPixels = await sharp(lightArtwork).raw().toBuffer();
  for (let offset = 0; offset < darkPixels.length; offset += 4) {
    if (Math.max(darkPixels[offset], darkPixels[offset + 1], darkPixels[offset + 2]) < 64) {
      darkPixels[offset] = 243;
      darkPixels[offset + 1] = 240;
      darkPixels[offset + 2] = 232;
    }
  }

  return {
    light: lightArtwork,
    inverse: await sharp(darkPixels, {
      raw: { width: canvasWidth, height: canvasHeight, channels: 4 },
    }).png().toBuffer(),
  };
}

async function createBrandMarks() {
  const markDir = path.join(publicDir, 'brand');
  await fs.mkdir(markDir, { recursive: true });
  const mark = await removeWhiteBackground(brandSourcePath, 512, 512, 44);
  const wordmark = await removeWhiteBackground(wordmarkSourcePath, 1200, 320, 24);
  await fs.writeFile(path.join(markDir, 'nalayak-mark.png'), mark.light);
  await fs.writeFile(path.join(markDir, 'nalayak-mark-inverse.png'), mark.inverse);
  await fs.writeFile(path.join(markDir, 'nalayak-wordmark.png'), wordmark.light);
  await fs.writeFile(path.join(markDir, 'nalayak-wordmark-inverse.png'), wordmark.inverse);

  for (const [filename, size] of [
    ['favicon-32.png', 32],
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ]) {
    await sharp(mark.light)
      .flatten({ background: '#FFFFFF' })
      .resize(size, size)
      .png()
      .toFile(path.join(markDir, filename));
  }
}

async function createSocialImages() {
  const { products, collections } = readStoreData();
  const mark = await sharp(path.join(publicDir, 'brand', 'nalayak-mark.png'))
    .resize(64, 64)
    .png()
    .toBuffer();

  for (const product of products) {
    const source = product.images?.[0];
    if (!source?.startsWith('/')) continue;
    const sourcePath = path.join(publicDir, source.slice(1));
    const outputPath = path.join(publicDir, 'og', 'products', `${product.slug}.jpg`);
    const overlay = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="#171614" stop-opacity="0"/>
            <stop offset="1" stop-color="#171614" stop-opacity=".88"/>
          </linearGradient>
        </defs>
        <rect width="1200" height="630" fill="url(#shade)"/>
        <text x="148" y="535" fill="#F3F0E8" font-family="Arial,sans-serif" font-size="34" font-weight="700">${escapeXml(product.name)}</text>
        <text x="148" y="578" fill="#F3F0E8" font-family="Arial,sans-serif" font-size="17" letter-spacing="3">INDIAN STREETWEAR · NOT FOR EVERYONE</text>
      </svg>
    `);

    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await sharp(sourcePath)
      .resize(1200, 630, { fit: 'cover', position: 'attention' })
      .composite([
        { input: overlay },
        { input: mark, left: 64, top: 490 },
      ])
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(outputPath);
  }

  for (const collection of collections) {
    const sourcePath = path.join(publicDir, collection.image.slice(1));
    const outputPath = path.join(publicDir, 'og', 'collections', `${collection.slug}.jpg`);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await sharp(sourcePath)
      .resize(1200, 630, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(outputPath);
  }
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await mapper(items[index]);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

async function main() {
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });
  await createBrandMarks();
  const imageEntries = await mapWithConcurrency(await collectImages(), 2, writeVariants);
  const images = Object.fromEntries(imageEntries);
  await fs.writeFile(manifestPath, `${JSON.stringify({ images }, null, 2)}\n`);
  await createSocialImages();
  console.log(`Optimized ${Object.keys(images).length} storefront images.`);
}

main().catch((error) => {
  console.error('Asset preparation failed:', error);
  process.exitCode = 1;
});
