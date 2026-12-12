# NALAYAK SEO and Performance Audit

**Baseline date:** 2026-12-11  
**Audited site:** https://www.nalayak.store  
**Baseline source:** Local production build, served at `http://127.0.0.1:4173/`

## Stack and deployment

- Frontend: React 19, React Router 7, Create React App / `react-scripts` 5, CRACO, Webpack.
- Routing: client-side `BrowserRouter`; public routes include home, category listings, collections, products, about, contact, sizing, shipping, returns and FAQ.
- Backend: FastAPI in `backend/`; storefront data and some page content are loaded by browser-side API calls.
- Hosting: Vercel static frontend (confirmed from the existing Vercel project/domain). No tracked `vercel.json` or frontend-specific Vercel routing configuration was found.
- Build: `npm run build` succeeded. Existing Browserslist data is six months old.

## Baseline browser checks

- Full-page screenshots:
  - Mobile, requested viewport 390 × 844: [`test_reports/nalayak-mobile-baseline.png`](./test_reports/nalayak-mobile-baseline.png) (483 × 11,608 image pixels at the browser's 1.25 device scale).
  - Desktop, requested viewport 1440 × 1000: [`test_reports/nalayak-desktop-baseline.png`](./test_reports/nalayak-desktop-baseline.png) (1,795 × 9,878 image pixels at the browser's 1.25 device scale).
- The homepage rendered without horizontal overflow at both viewport settings.
- Actual rendered homepage text and product cards appear after JavaScript executes. At mobile size, some small labels are 9–12px.
- Main observed design tokens: ink `#171614`, paper `#F3F0E8`, page background `#1D1D1D`, surfaces `#292929` / `#2A2A2A`, muted text `#AAA49A` / `#777777`, divider `#3B3B3B`, accent rust `#7A4331`.
- Main font: Archivo Narrow, imported from Google Fonts; monospace and serif fallback stacks are also used. Computed text sizes range from 9px to 100.8px. Common spacing values include 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80 and 96px.
- Client-side API calls on the isolated local static server receive the SPA fallback HTML instead of backend JSON, producing expected fetch/JSON console errors in that isolated setup. This limits how representative local performance scores are for live API-backed interactions.

## JavaScript-disabled crawl

The live homepage, `/collections`, `/collections/the-chaos-edit`, `/product/crimson-dragon-hoodie`, `/about`, and an unknown path return the same Create React App document. It has a generic title and description, a root `<div id="root"></div>`, and the default “You need to enable JavaScript to run this app” message. There is no meaningful product, collection or brand copy in the initial response. The live `/robots.txt` URL also returns the app shell. No canonical or web manifest link is present, and no sitemap or robots file is tracked.

Direct client-side routes and an unknown path therefore cannot be distinguished by crawlers from the initial HTML; meaningful route content, metadata and real 404 responses depend on JavaScript.

## Lighthouse mobile baseline

Lighthouse 12.8.2, local production bundle, mobile emulation, categories: Performance, Accessibility, Best Practices and SEO.

| Page | Performance | Accessibility | Best Practices | SEO | LCP | CLS |
|---|---:|---:|---:|---:|---:|---:|
| Home `/` | 42 | 90 | 96 | 92 | 41.2 s | 0 |
| Collection `/collections/the-chaos-edit` | 43 | 96 | 96 | 92 | 10.9 s | 0 |
| Product `/product/crimson-dragon-hoodie` | 51 | 93 | 96 | 92 | 14.4 s | 0 |

These are a local baseline, not a production-origin benchmark. Lighthouse's simulated mobile network and isolated backend can magnify timing variation; final comparisons should use the same local setup and audit version.

## Problems ranked by impact

1. **Critical — no-JavaScript discovery:** public pages have no server-rendered or prerendered content; search engines and link-preview crawlers receive an empty app shell.
2. **Critical — route-level SEO and HTTP behavior:** public routes share generic metadata. Unknown routes also receive the application shell instead of a real 404; there is no sitemap or working robots policy.
3. **High — mobile performance:** baseline Performance scores are 42–51, with LCP between 10.9 and 41.2 seconds. Large campaign/product media, client-only rendering, remote font loading and eager route imports need measurement-led optimization.
4. **High — indexing and duplicate URLs:** canonical links, route-aware Open Graph data, per-page structured data and filter/search noindex/canonical behavior are absent from initial HTML.
5. **Medium — accessibility and conversion details:** some computed text is below 16px, and accessibility scores are 90–96. Tap-target sizing, focus behavior, contrast and reduced-motion behavior need page-level verification.
6. **Medium — client-heavy bundle and third parties:** the main JavaScript bundle is 320.88 kB gzipped, with additional route-related chunks; all routes are imported in the main app module. Google Fonts, analytics and other external scripts require review.
7. **Medium — discoverability and trust content:** product/collection copy, breadcrumbs, size and returns guidance, and visible FAQ coverage should be improved using confirmed business facts only. Do not add fabricated ratings or reviews.

## Plan

1. Preserve the existing React storefront and purchase behavior. Add build-time prerendering for public routes first; avoid a wholesale framework migration unless measurements show prerendering cannot safely cover the route/data model. Keep private/admin/checkout pages out of the index.
2. Generate route-specific titles, descriptions, canonicals, social metadata and JSON-LD from verified product/collection data. Ensure the metadata and main content are in the initial HTML.
3. Generate sitemap and robots files at build time, configure Vercel rewrites/headers/status handling, and add an actual not-found response/page.
4. Improve media loading, dimensions, responsive formats, route chunking and font delivery without changing the visual identity or checkout behavior.
5. Improve mobile tap targets, accessibility, trust and FAQ content based on existing verified policy/product information.
6. Add consent-aware measurement hooks and verification placeholders without embedding credentials.
7. Re-run production build, no-JS route/status checks, Playwright viewport checks, and Lighthouse mobile/desktop. Record measured before/after scores and external account/setup actions in `CHANGELOG.md`.

## External actions

- No deployment or search-engine account changes were made during this audit.
- Search Console, Bing Webmaster Tools, canonical host/DNS redirects, analytics IDs and ownership verification need owner access and should be configured only after the final URLs are confirmed.
