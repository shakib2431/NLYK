import { useEffect } from 'react';

const SITE_URL = 'https://nalayak.store';
const DEFAULT_OPTIONS = {};
const PRIVATE_PATHS = [
  /^\/account(?:\/|$)/,
  /^\/admin(?:\/|$)/,
  /^\/cart(?:\/|$)/,
  /^\/club\/drops(?:\/|$)/,
  /^\/membership\/founding(?:\/|$)/,
  /^\/search(?:\/|$)/,
  /^\/track(?:\/|$)/,
  /^\/wishlist(?:\/|$)/,
];

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setCanonical(url) {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.rel = 'canonical';
    document.head.appendChild(element);
  }
  element.href = url;
}

function setPageSchema(schema) {
  const id = 'nalayak-page-schema';
  document.getElementById(id)?.remove();
  if (!schema) return;

  const script = document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(schema).replace(/</g, '\\u003c');
  document.head.appendChild(script);
}

function makeBreadcrumbSchema(items, canonical) {
  if (!items?.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: index === items.length - 1 ? canonical : new URL(item.path, SITE_URL).href,
    })),
  };
}

export function useSeo(title, description, options = DEFAULT_OPTIONS) {
  const optionsKey = JSON.stringify(options);

  useEffect(() => {
    const seoOptions = JSON.parse(optionsKey || '{}');
    const path = window.location.pathname;
    const canonical = `${SITE_URL}${seoOptions.canonical || path}`;
    const pageTitle = title
      ? `${title.replace(/\s*[|—-]\s*NALAYAK$/i, '')} | NALAYAK`
      : 'NALAYAK — Indian Streetwear | Not For Everyone';
    const pageDescription = (description || 'Shop contemporary Indian streetwear by NALAYAK. Free membership unlocks drops and perks.').slice(0, 155);
    const image = seoOptions.image?.startsWith('http')
      ? seoOptions.image
      : `${SITE_URL}${seoOptions.image || '/og-image.png'}`;
    const hasQuery = Boolean(window.location.search);
    const isPrivate = PRIVATE_PATHS.some((pattern) => pattern.test(path));
    const robots = seoOptions.robots || (isPrivate || hasQuery ? 'noindex,follow' : 'index,follow');

    document.documentElement.lang = 'en-IN';
    document.title = pageTitle.slice(0, 60);
    setMeta('name', 'description', pageDescription);
    setMeta('name', 'robots', robots);
    setMeta('property', 'og:title', document.title);
    setMeta('property', 'og:description', pageDescription);
    setMeta('property', 'og:type', seoOptions.type || 'website');
    setMeta('property', 'og:url', canonical);
    setMeta('property', 'og:image', image);
    setMeta('property', 'og:image:width', seoOptions.imageWidth || '1200');
    setMeta('property', 'og:image:height', seoOptions.imageHeight || '630');
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', document.title);
    setMeta('name', 'twitter:description', pageDescription);
    setMeta('name', 'twitter:image', image);
    setCanonical(canonical);

    const schemas = [
      seoOptions.schema,
      makeBreadcrumbSchema(seoOptions.breadcrumbs, canonical),
    ].filter(Boolean);
    setPageSchema(schemas.length ? schemas : null);
  }, [title, description, optionsKey]);
}
