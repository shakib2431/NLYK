// ─────────────────────────────────────────────────────────────
// NALAYAK — CENTRAL CONTENT & MOCK DATA LAYER
// Swap this file (or the services that read it) with Supabase later.
// ─────────────────────────────────────────────────────────────

export const img = (id, w = 1200) =>
  `https://images.unsplash.com/${id}?q=80&w=${w}&auto=format&fit=crop`;

export const FALLBACK_IMG =
  'photo-1523381210434-271e8be1f52b';

export const site = {
  name: 'NALAYAK',
  announcement: 'FREE SHIPPING ON ORDERS ABOVE ₹999',
  instagram: '@NALAYAK',
  currency: '₹',
};

export const nav = [
  { label: 'NEW IN', to: '/new-arrivals' },
  { label: 'COLLECTIONS', to: '/collections' },
  { label: 'SWEATSHIRTS & HOODIES', to: '/hoodies' },
  { label: 'SWEATPANTS', to: '/bottoms' },
  { label: 'COMMUNITY', to: '/community' },
];

// export const hero = {
//   desktop: 'photo-1515886657613-9f3515b0c78f',
//   mobile: 'photo-1509631179647-0177331693ae',
//   kicker: 'AW26 — THE WRONG CROWD',
//   lines: ['NOT FOR', 'EVERYONE.'],
//   copy: 'Clothes for people who were never interested in fitting in.',
//   primary: { label: 'SHOP NEW ARRIVALS', to: '/new-arrivals' },
//   secondary: { label: 'EXPLORE COLLECTIONS', to: '/collections' },
// };
export const hero = {
  desktop: '/slide1.png',
  mobile: '/slide1-mobile.png',
  kicker: 'AW26 — THE WRONG CROWD',
  lines: ['NOT FOR', 'EVERYONE.'],
  copy: 'Clothes for people who were never interested in fitting in.',
  primary: { label: 'SHOP NEW ARRIVALS', to: '/new-arrivals' },
  secondary: { label: 'EXPLORE COLLECTIONS', to: '/collections' },
};

export const marqueeItems = [
  'NOT FOR EVERYONE',
  'BUILT DIFFERENT. WORN DIFFERENT.',
  'YOUR STYLE. YOUR RULES.',
  'PREPAID ORDERS · UPI & CARDS',
  'MADE IN INDIA',
];

export const manifesto = [
  {
    n: '01',
    title: "WE'RE NOT FOR EVERYONE",
    copy: 'If your relatives approve of your outfit, try again.',
  },
  {
    n: '02',
    title: 'MADE IN INDIA, WORN EVERYWHERE',
    copy: 'Made in India. Loud in every timezone.',
  },
  {
    n: '03',
    title: "QUALITY ISN'T A PERSONALITY",
    copy: 'Great fabric is the baseline. The attitude is the product.',
  },
];

export const campaign = {
  bg: '/editorial/welcome-wrong-crowd-dragon-eye-desktop.jpg',
  mobileBg: '/editorial/welcome-wrong-crowd-dragon-eye-mobile.jpg',
  headline: 'WELCOME TO THE WRONG CROWD.',
  copy: 'For people who were never particularly interested in fitting in.',
  cta: { label: 'EXPLORE THE FIRST DROP', to: '/collections/limited-drops' },
};

export const story = {
  image: '/editorial/nalayak-about-rooftop-story-premium-desktop.jpg',
  headline: "WE DON'T MAKE CLOTHES FOR EVERYONE.",
  paragraphs: [
    'Made with heavyweight fabric and small-batch intention. Built for every Indian city and every person rewriting the rules.',
  ],
  cta: { label: 'OUR STORY', to: '/about' },
};

export const newsletter = {
  headline: "DON'T BE NORMAL.",
  copy: "First access to drops, private releases, and archive restocks.",
  cta: 'JOIN',
};

export const irlImages = [
  'photo-1531891437562-4301cf35b7e4',
  'photo-1524504388940-b1c1722653e1',
  'photo-1517841905240-472988babdf9',
  'photo-1492707892479-7bc8d5a4ee93',
  'photo-1469334031218-e382a71b716b',
  'photo-1483985988355-763728e1935b',
];

export const categoryTiles = [
  { label: 'SWEATSHIRTS & HOODIES', to: '/hoodies', image: '/products/01-crimson-dragon-hoodie-model-front.jpg' },
  { label: 'SWEATPANTS', to: '/bottoms', image: '/products/01-shadow-scale-sweatpants-male-model-front.jpg' },
];

const APPAREL_SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const SHOE_SIZES = ['UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];

const JET = { name: 'Jet', hex: '#111111' };
const CHALK = { name: 'Chalk', hex: '#F4F1EA' };
const ASH = { name: 'Ash', hex: '#8C8C8C' };
const OLIVE = { name: 'Olive', hex: '#4A5340' };
const MAROON = { name: 'Maroon', hex: '#5C2E2E' };
const PAPER = { name: 'Paper', hex: '#FFFFFF' };
const COBALT = { name: 'Cobalt', hex: '#1035FF' };
const CRIMSON = { name: 'Crimson', hex: '#B80C2A' };
const HALDI = { name: 'Haldi', hex: '#E69500' };
const FOREST = { name: 'Forest', hex: '#143822' };
const TERRACOTTA = { name: 'Terracotta', hex: '#C85A32' };

const VIOLET = { name: 'Violet', hex: '#3B1E66' };

const daysFromNow = (d) => new Date(Date.now() + d * 864e5).toISOString();
const daysAgo = (d) => daysFromNow(-d);

export const products = [
  {
    id: 'p_top_01', slug: 'crimson-dragon-hoodie', name: 'CRIMSON DRAGON HOODIE',
    price: 2399, compareAt: 2999, category: 'hoodies', gender: 'unisex',
    metaDescription: 'Shop the Crimson Dragon Hoodie by NALAYAK: a bold black hoodie with crimson dragon artwork and a hidden zip-back detail. Winter Sale ₹2,399.',
    desc: 'A heavyweight layer with a point of view. The Crimson Dragon Hoodie is cut from 420 GSM fleece in a boxy fit, with a crimson dragon wrapping across the front and cracked-scale artwork running down the sleeves. A hood and kangaroo pocket keep the silhouette familiar; the NALAYAK mark and zippered dragon-eye detail on the back make the piece unmistakably its own. Wear it loose over a tee or let it carry the whole fit. This unisex hoodie belongs to the first NALAYAK drop: made for colder evenings, late plans and people who never dressed to disappear.',
    images: [
      '/products/01-crimson-dragon-hoodie-model-front.jpg',
      '/products/02-crimson-dragon-hoodie-model-back-zip-closed.jpg',
      '/products/03-crimson-dragon-hoodie-model-back-dragon-eye-open.jpg',
      '/products/04-crimson-dragon-hoodie-model-side-profile.jpg',
      '/products/05-crimson-dragon-hoodie-model-detail-close-up.jpg',
      '/products/01-crimson-dragon-hoodie-female-model-front.jpg',
      '/products/02-crimson-dragon-hoodie-female-model-back-zip-closed.jpg',
      '/products/03-crimson-dragon-hoodie-female-model-back-zip-open.jpg',
      '/products/04-crimson-dragon-hoodie-female-model-side-profile.jpg',
    ],
    modelUrl: '/models/crimson-dragon-hoodie-concept.gltf',
    conceptPreview: true,
    sizes: APPAREL_SIZES, colors: [JET], badge: 'PRE-ORDER',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
    gsm: '420',
    composition: '100% heavyweight cotton fleece',
    printMethod: 'Soft-hand screen print',
    pockets: 'Hood and kangaroo pocket',
    modelHeight: '5’11”',
    modelSizeWorn: 'M',
  },
  {
    id: 'p_top_02', slug: 'nalayak-warrior-crewneck', name: 'NAलAYAK WARRIOR CREWNECK', status: 'archived',
    price: 2399, compareAt: 2999, category: 'hoodies', gender: 'unisex',
    metaDescription: 'Meet the NALAYAK Warrior Crewneck: 420 GSM violet fleece, a boxy cropped fit and moon-warrior artwork. Winter Sale ₹2,399.',
    desc: 'The Warrior Crewneck makes heavyweight fleece feel sharp, not ordinary. Its 420 GSM fabric holds a cropped, boxy silhouette, while contrast white seam piping draws clean lines across the deep violet body. Moon-warrior artwork moves across the front and sleeves, finished with the NALAYAK warrior emblem at the chest. The details do the talking, so the rest of the fit can stay simple: denim, cargos or whatever you already reach for. Designed as a unisex layer in the first NALAYAK drop, this sweatshirt is for people who like their everyday uniform with a little defiance built in.',
    images: ['/products/nalayak-warrior-sweatshirt-front.jpg'],
    sizes: APPAREL_SIZES, colors: [VIOLET], badge: 'NEW',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
    gsm: '420',
    composition: '100% heavyweight cotton fleece',
    printMethod: 'Soft-hand screen print',
    modelHeight: '5’8”',
    modelSizeWorn: 'M',
  },
  {
    id: 'p_top_03', slug: 'nalayak-in-city-crewneck', name: 'NAलAYAK IN CITY CREWNECK',
    price: 2399, compareAt: 2999, category: 'hoodies', gender: 'unisex',
    metaDescription: 'The NALAYAK In City Crewneck pairs 420 GSM cobalt fleece with neon skyline artwork. Contemporary Indian streetwear. Winter Sale ₹2,399.',
    desc: 'A city uniform without the uniform rules. The In City Crewneck pairs a relaxed shape with 420 GSM fleece in bold cobalt blue. NALAYAK IN CITY typography sits across the front, while a neon skyline wraps over the body and sleeves. The artwork gives the sweatshirt its energy; the straightforward crewneck cut keeps it easy to wear on repeat. Style it with relaxed trousers or layer it under a jacket when the evening turns colder. Part of the first NALAYAK drop, this unisex piece brings a bright hit of colour to everyday streetwear without asking you to dress like anyone else.',
    images: [
      '/products/01-nalayak-in-city-crewneck-male-model-front.jpg',
      '/products/02-nalayak-in-city-crewneck-female-model-front.jpg',
      '/products/03-nalayak-in-city-crewneck-male-model-back.jpg',
      '/products/04-nalayak-in-city-crewneck-female-model-back.jpg',
      '/products/05-nalayak-in-city-crewneck-male-model-side.jpg',
      '/products/06-nalayak-in-city-crewneck-female-model-side.jpg',
      '/products/07-nalayak-in-city-crewneck-male-model-detail.jpg',
      '/products/08-nalayak-in-city-crewneck-female-model-detail.jpg',
    ],
    sizes: APPAREL_SIZES, colors: [COBALT], badge: 'PRE-ORDER',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
    gsm: '420',
    composition: '100% heavyweight cotton fleece',
    printMethod: 'Soft-hand screen print',
    pockets: 'Ribbed crewneck; no hood',
    modelHeight: '5’9”',
    modelSizeWorn: 'M',
  },
  {
    id: 'p17', slug: 'off-duty-cargo', name: 'OFF DUTY CARGO',
    price: 2199, compareAt: null, category: 'bottoms', gender: 'men',
    desc: 'Six pockets, zero responsibilities. Ripstop cotton with an adjustable hem for dramatic exits.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.54 PM (1).jpeg'],
    sizes: APPAREL_SIZES, colors: [OLIVE, JET], badge: null,
    stock: 20, newArrival: true, bestSeller: false, featured: true,
  },
  {
    id: 'p18', slug: 'wrong-place-trousers', name: 'WRONG PLACE TROUSERS',
    price: 1999, compareAt: 2299, category: 'bottoms', gender: 'men',
    desc: 'Tailored enough for the wedding, loose enough to leave early. Pleated front, side adjusters, main-character drape.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.54 PM (2).jpeg'],
    sizes: APPAREL_SIZES, colors: [JET, CHALK], badge: null,
    stock: 13, newArrival: false, bestSeller: false, featured: false,
  },
  {
    id: 'p20', slug: 'daily-chaos-joggers', name: 'DAILY CHAOS JOGGERS', status: 'archived',
    price: 1799, compareAt: null, category: 'bottoms', gender: 'unisex',
    metaDescription: 'Daily Chaos Joggers by NALAYAK: unisex loopback cotton with a tapered leg and drawstring waist. Indian streetwear, ₹1,799.',
    desc: 'Built for the days that do not stay on schedule. Daily Chaos Joggers keep the design focused: loopback cotton, a tapered leg and a drawstring waist you can adjust to your fit. The clean shape makes them easy to wear with a heavyweight crewneck, a hoodie or the tee already on your chair. No complicated styling, no precious rules—just a dependable everyday layer from the first NALAYAK drop. These unisex sweatpants are made for errands, long rides and plans that change halfway through. Pull them on, take up space and let the day figure itself out.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.55 PM (1).jpeg'],
    sizes: APPAREL_SIZES, colors: [ASH, JET], badge: null,
    stock: 23, newArrival: false, bestSeller: false, featured: false,
  },
  {
    id: 'p34', slug: 'shadow-scale-wide-leg-sweatpants', name: 'SHADOW SCALE WIDE-LEG SWEATPANTS',
    price: 1699, compareAt: 1999, category: 'bottoms', gender: 'unisex',
    metaDescription: 'The Shadow Scale Wide-Leg Sweatpants pair a clean black front with tonal scale-print cuffs and an easy streetwear fit. Pre-order ₹1,699.',
    desc: 'Quiet from a distance, unmistakable up close. The Shadow Scale Wide-Leg Sweatpants pair a clean black front with tonal scale-print panels that wrap the lower legs. A subtle NALAYAK mark, drawcord waist and relaxed wide-leg shape keep the look easy; a back utility pocket adds a practical finish. Wear them with the matching dragon hoodie or let the cuff detail do its own thing.',
    images: [
      '/products/01-shadow-scale-sweatpants-male-model-front.jpg',
      '/products/02-shadow-scale-sweatpants-female-model-front.jpg',
      '/products/03-shadow-scale-sweatpants-male-model-back.jpg',
      '/products/04-shadow-scale-sweatpants-model-waist-down-detail.jpg',
    ],
    sizes: APPAREL_SIZES, colors: [JET], badge: 'PRE-ORDER',
    stock: 25, newArrival: true, bestSeller: false, featured: true,
    clubEarlyAccess: false,
    gsm: '380-420',
    composition: '100% heavyweight cotton fleece',
    printMethod: 'Soft-hand screen print',
    pockets: 'Back utility pocket',
    modelHeight: '5’11”',
    modelSizeWorn: 'M',
    fit: 'Relaxed wide-leg fit.',
    care: 'Cold wash inside out with similar colors. Do not iron directly on the print.',
  },
  {
    id: 'p35', slug: 'dragon-squad-set', name: 'DRAGON SQUAD SET',
    price: 3999, compareAt: 4999, category: 'sets', gender: 'unisex',
    metaDescription: 'Get the Dragon Squad Set: one Crimson Dragon Hoodie and matching Shadow Scale Sweatpants, with separate size selection for each piece. Set price ₹3,999.',
    desc: 'One complete look, sold as one set. The Dragon Squad Set includes one Crimson Dragon Hoodie and one matching pair of Shadow Scale Wide-Leg Sweatpants. Choose the hoodie and sweatpants sizes separately. The full outfit pairs the crimson dragon graphic and cracked-scale sleeves with relaxed black pants finished with tonal scale-print cuffs.',
    images: [
      '/products/01-dragon-coord-set-male-model-front.jpg',
      '/products/02-dragon-coord-set-female-model-front.jpg',
      '/products/03-dragon-coord-set-male-model-back-dragon-eye-open.jpg',
      '/products/04-dragon-coord-set-female-model-back-zip-closed.jpg',
      '/products/05-dragon-coord-set-model-detail.jpg',
    ],
    sizes: APPAREL_SIZES, colors: [JET], badge: 'LIMITED PRE-ORDER',
    stock: 25, newArrival: true, bestSeller: false, featured: true,
    clubEarlyAccess: false,
    gsm: '380-420',
    composition: '100% cotton fleece hoodie and sweatpants',
    printMethod: 'Screen print and tonal cuff print',
    pockets: 'Hoodie kangaroo pocket; sweatpants back utility pocket',
    modelHeight: '5’11”',
    modelSizeWorn: 'M',
    bundleComponents: [
      {
        key: 'hoodie',
        label: 'DRAGON HOODIE',
        cartLabel: 'HOODIE',
        slug: 'crimson-dragon-hoodie',
        name: 'CRIMSON DRAGON HOODIE',
        sizes: APPAREL_SIZES,
      },
      {
        key: 'sweatpants',
        label: 'DRAGON SWEATPANTS',
        cartLabel: 'PANTS',
        slug: 'shadow-scale-wide-leg-sweatpants',
        name: 'SHADOW SCALE WIDE-LEG SWEATPANTS',
        sizes: APPAREL_SIZES,
      },
    ],
  },
  {
    id: 'p21', slug: 'side-eye-cap', name: 'SIDE EYE CAP',
    price: 799, compareAt: null, category: 'accessories', gender: 'unisex',
    desc: 'Six panels of quiet judgement. Embroidered wordmark, adjustable strap, structured brim for maximum shade.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.55 PM.jpeg'],
    sizes: ['OS'], colors: [JET, CHALK], badge: null,
    stock: 45, newArrival: true, bestSeller: false, featured: false,
  },
  {
    id: 'p28', slug: 'off-script-denim', name: 'OFF SCRIPT DENIM',
    price: 2499, compareAt: null, category: 'bottoms', gender: 'unisex',
    desc: 'The early-access denim that already went public. Rigid, straight, slightly confrontational.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.58 PM.jpeg'],
    sizes: APPAREL_SIZES, colors: [ASH, JET], badge: null,
    stock: 20, newArrival: false, bestSeller: false, featured: false,
    clubEarlyAccess: true,
    clubReleaseAt: daysAgo(6),
    publicReleaseAt: daysAgo(2),
  },
];

export const collections = [
  {
    slug: 'limited-drops', title: 'THE FIRST DROP',
    metaDescription: 'Explore all four exclusive pieces in NALAYAK’s first streetwear drop. Limited releases. Pre-orders now open.',
    summary: 'Four designs. No re-runs.',
    desc: 'Four designs. No re-runs. The First Drop brings together the In City Crewneck, Crimson Dragon Hoodie, Shadow Scale Wide-Leg Sweatpants and Dragon Squad Set. Limited releases, made for people who would rather set the tone than follow one.',
    image: '/collections/nalayak-first-drop-collection-hero-desktop.jpg',
    heroDesktop: '/collections/nalayak-first-drop-collection-hero-desktop.jpg',
    heroMobile: '/collections/nalayak-first-drop-collection-hero-mobile.jpg',
    tileImage: '/collections/first-drop-grid.png',
    products: [
      'nalayak-in-city-crewneck',
      'crimson-dragon-hoodie',
      'shadow-scale-wide-leg-sweatpants',
      'dragon-squad-set',
    ],
  },
  {
    slug: 'after-hours', title: 'SWEATSHIRTS & HOODIES',
    metaDescription: 'Shop the NALAYAK In City Crewneck and Crimson Dragon Hoodie. Pre-orders now open.',
    summary: 'Two heavyweight layers. Made to stand out.',
    desc: 'Two heavyweight layers, each with a different way of taking up space. The In City Crewneck and Crimson Dragon Hoodie bring considered artwork and relaxed silhouettes to the first drop.',
    image: '/collections/nalayak-sweatshirts-hoodies-collection-hero-desktop.jpg',
    heroDesktop: '/collections/nalayak-sweatshirts-hoodies-collection-hero-desktop.jpg',
    heroMobile: '/collections/nalayak-sweatshirts-hoodies-collection-hero-mobile.jpg',
    tileImage: '/collections/sweatshirts-and-hoodies-grid.png',
    products: ['nalayak-in-city-crewneck', 'crimson-dragon-hoodie'],
  },
  {
    slug: 'everyday-nalayak', title: 'SWEATPANTS',
    metaDescription: 'Shop the NALAYAK Shadow Scale Wide-Leg Sweatpants: black streetwear with tonal scale-print cuffs. Winter Sale ₹1,699.',
    summary: 'A clean black fit. A sharper finish.',
    desc: 'Quiet from a distance, unmistakable up close. The Shadow Scale Wide-Leg Sweatpants pair a clean black front with tonal scale-print panels, a relaxed wide-leg shape and a practical back pocket.',
    image: '/collections/nalayak-sweatpants-collection-hero-desktop.jpg',
    heroDesktop: '/collections/nalayak-sweatpants-collection-hero-desktop.jpg',
    heroMobile: '/collections/nalayak-sweatpants-collection-hero-mobile.jpg',
    tileImage: '/collections/sweatpants-grid.png',
    products: ['shadow-scale-wide-leg-sweatpants'],
  },
  {
    slug: 'co-ord-sets', title: 'CO-ORD SETS',
    metaDescription: 'Explore the Dragon Squad Set: a matching Dragon Hoodie and Shadow Scale Sweatpants. Limited pre-order.',
    summary: 'One complete look. One limited set.',
    desc: 'The Dragon Squad Set pairs the Crimson Dragon Hoodie with matching Shadow Scale Wide-Leg Sweatpants. Choose your sizes for each piece and secure the complete look while this limited pre-order is open.',
    image: '/collections/nalayak-co-ord-sets-collection-hero-desktop.jpg',
    heroDesktop: '/collections/nalayak-co-ord-sets-collection-hero-desktop.jpg',
    heroMobile: '/collections/nalayak-co-ord-sets-collection-hero-mobile.jpg',
    tileImage: '/collections/co-ord-sets-grid.png',
    products: ['dragon-squad-set'],
  },
];

export const footerLinks = {
  SHOP: [
    { label: 'New Arrivals', to: '/new-arrivals' },
    { label: 'Sweatshirts & Hoodies', to: '/hoodies' },
    { label: 'Sweatpants', to: '/bottoms' },
    { label: 'Collections', to: '/collections' },
  ],
  HELP: [
    { label: 'Contact', to: '/contact' },
    { label: 'Shipping', to: '/shipping' },
    { label: 'Pre-Order Policy', to: '/pre-order-policy' },
    { label: 'Returns', to: '/returns' },
    { label: 'Size Guide', to: '/size-guide' },
    { label: 'FAQ', to: '/faq' },
    { label: 'Track Order', to: '/track' },
  ],
  NALAYAK: [
    { label: 'Our Story', to: '/about' },
    { label: 'COMMUNITY', to: '/community' },
    { label: 'Members', to: '/membership' },
    { label: 'Custom Design', to: '/custom-design' },
    { label: 'Instagram', to: 'https://www.instagram.com/nalayak.store/' },
    { label: 'Terms', to: '/terms' },
    { label: 'Privacy', to: '/privacy' },
  ],
};

export const listings = {
  'new-arrivals': {
    title: 'NEW ARRIVALS',
    kicker: '',
    desc: 'The four-piece NALAYAK first drop.',
    filter: () => true,
    hero: {
      image: '/hero/landing-new-arrivals.jpg',
      desktop: '/hero/nalayak-first-drop-hero-desktop.jpg',
      mobile: '/hero/nalayak-first-drop-hero-mobile.jpg',
      badge: 'AW26',
      tagline: 'AUTUMN / WINTER 2026',
      headline: 'NEW ARRIVALS',
      subhead: 'Three garments and one co-ord set. The first NALAYAK drop.',
      cta: 'EXPLORE',
      categoryPills: [
        { label: 'ALL FOUR DESIGNS', category: 'ALL' },
        { label: 'SWEATSHIRTS & HOODIES', category: 'hoodies' },
        { label: 'SWEATPANTS', category: 'bottoms' },
      ],
    },
  },
  men: {
    title: 'MEN',
    kicker: '',
    desc: 'Boxy fits and heavyweight silhouettes.',
    filter: (p) => p.gender === 'men' || p.gender === 'unisex',
    hero: {
      image: '/hero/landing-men.jpg',
      badge: 'MEN',
      tagline: 'HEAVYWEIGHT DRAPE',
      headline: 'MEN',
      subhead: '420 GSM fleece, dropped shoulder boxy cuts, and utility hardware.',
      cta: 'EXPLORE',
      categoryPills: [
        { label: 'ALL MEN', category: 'ALL' },
        { label: 'SWEATSHIRTS & HOODIES', category: 'hoodies' },
        { label: 'SWEATPANTS', category: 'bottoms' },
      ],
    },
  },
  women: {
    title: 'WOMEN',
    kicker: '',
    desc: 'Crops, structured cuts and jewelry.',
    filter: (p) => p.gender === 'women' || p.gender === 'unisex',
    hero: {
      image: '/hero/landing-women.jpg',
      badge: 'WOMEN',
      tagline: 'STRUCTURED DRAPE',
      headline: 'WOMEN',
      subhead: 'Cropped baby tees, relaxed heavyweight fleece, and tailored cuts.',
      cta: 'EXPLORE',
      categoryPills: [
        { label: 'ALL WOMEN', category: 'ALL' },
        { label: 'SWEATSHIRTS & HOODIES', category: 'hoodies' },
        { label: 'SWEATPANTS', category: 'bottoms' },
      ],
    },
  },
  tees: { title: 'TEES', kicker: '', desc: '240 GSM combed cotton silhouettes.', filter: (p) => p.category === 'tees' },
  shirts: { title: 'SHIRTS', kicker: '', desc: 'Heavy twill structured overshirts.', filter: (p) => p.category === 'shirts' },
  hoodies: {
    title: 'SWEATSHIRTS & HOODIES',
    kicker: '',
    desc: 'Three heavyweight fleece styles.',
    filter: (p) => p.category === 'hoodies',
    hero: {
      image: '/collections/after-hours.jpg',
      desktop: '/collections/nalayak-sweatshirts-hoodies-collection-hero-desktop.jpg',
      mobile: '/collections/nalayak-sweatshirts-hoodies-collection-hero-mobile.jpg',
      badge: '3 DESIGNS',
      tagline: 'THE FIRST DROP',
      headline: 'SWEATSHIRTS & HOODIES',
      subhead: 'Heavyweight fleece, cut for the after-hours.',
    },
  },
  bottoms: {
    title: 'SWEATPANTS',
    kicker: '',
    desc: 'The everyday loopback cotton essential.',
    filter: (p) => p.category === 'bottoms',
    hero: {
      image: '/collections/everyday-nalayak.jpg',
      desktop: '/collections/nalayak-sweatpants-collection-hero-desktop.jpg',
      mobile: '/collections/nalayak-sweatpants-collection-hero-mobile.jpg',
      badge: '1 PIECE',
      tagline: 'THE FIRST DROP',
      headline: 'SWEATPANTS',
      subhead: 'Easy-wearing fleece. Built to move.',
    },
  },
  accessories: { title: 'ACCESSORIES', kicker: '', desc: 'Hardware, chains and headwear.', filter: (p) => p.category === 'accessories' },
  all: { title: 'ALL PIECES', kicker: '', desc: 'Complete atelier catalog.', filter: () => true },
  shop: { title: 'SHOP ALL', kicker: '', desc: 'Complete atelier catalog.', filter: () => true },
};

export const formatINR = (n) =>
  `${site.currency}${Number(n).toLocaleString('en-IN')}`;

export const FREE_SHIPPING_THRESHOLD = 999;

export const membership = {
  heroImage: 'photo-1509631179647-0177331693ae',
  positioning: 'NOT A REWARDS PROGRAM. A MEMBERSHIP.',
  subline: 'For the ones who were never interested in fitting in.',
  benefits: [
    ['EARLY ACCESS', 'Shop selected drops before everyone else.'],
    ['PRIVATE DROPS', 'Access limited pieces created exclusively for members.'],
    ['MEMBER PRICING', 'Receive selected member-only offers.'],
    ['FIRST LOOKS', 'Be the first to see upcoming collections.'],
    ['SPECIAL EXPERIENCES', 'Occasional invitations, surprises and offline experiences.'],
  ],
  levels: [
    {
      name: 'NALAYAK', tag: 'Entry membership.',
      perks: ['Member pricing on selected pieces', 'First looks at upcoming collections'],
    },
    {
      name: 'INSIDER', tag: 'For returning members.',
      perks: ['Early access to selected drops', 'Member-only offers', 'Priority on restocks'],
    },
    {
      name: 'ICON', tag: 'For the people who have made Nalayak part of their uniform.',
      perks: ['Private drops', 'Special experiences and invitations', 'Pieces held before they sell out'],
    },
  ],
  freeBenefits: [
    ['FIRST LOOKS', "See what's coming."],
    ['RESTOCK ACCESS', 'Know when the pieces return.'],
    ['WISHLIST', "Keep the ones you can't stop thinking about."],
    ['MEMBER STATUS', 'Earn your way from Nalayak to Icon.'],
  ],
  clubBenefits: [
    'EARLY DROP ACCESS',
    'PRIVATE DROPS',
    'MEMBER-ONLY PIECES',
    'PRIORITY RESTOCKS',
    'SELECTED MEMBER PRICING',
    'SPECIAL EXPERIENCES',
  ],
  comparison: [
    ['Account', true, true, true],
    ['Wishlist', true, true, true],
    ['First looks', true, true, true],
    ['Restock notifications', true, true, true],
    ['Early access', false, true, true],
    ['Private drops', false, true, true],
    ['Member-only pieces', false, true, true],
    ['Priority restocks', false, true, true],
    ['Special experiences', false, true, true],
    ['Founding status', false, false, true],
  ],
};

export const membershipConfig = {
  foundingActive: true,
  foundingMemberLimit: 500,
  foundingMemberPrice: 299,
  clubPrice: 999,
  clubCurrency: 'INR',
  clubBillingPeriod: 'one-time',
};

export const statusLevels = [
  { name: 'NALAYAK', minOrders: 0, copy: "You're just getting started.", unlocks: 'First looks at every collection' },
  { name: 'INSIDER', minOrders: 3, copy: "You're becoming part of the uniform.", unlocks: 'Early access to selected drops' },
  { name: 'ICON', minOrders: 6, copy: "You've made Nalayak part of yours.", unlocks: 'Private drops and special experiences' },
];

export const customDesign = {
  heroImage: '/editorial/custom-atelier-studio.jpg',
  eyebrow: 'CUSTOM DESIGN / NALAYAK ATELIER',
  title: 'MAKE IT YOURS.',
  desc: "Have an idea that doesn't exist yet? Tell us what you're imagining. We'll explore the concept with you and assess the next steps.",
  badge: 'YOUR IDEA. OUR CRAFT. BUILT TO BE DIFFERENT.',
  cta: 'START A REQUEST',
  steps: [
    {
      num: '01',
      title: 'SHARE YOUR IDEA',
      desc: 'Tell us what garment, graphic or concept you have in mind.',
    },
    {
      num: '02',
      title: 'DISCUSS THE DESIGN',
      desc: 'Our team reviews the brief and discusses feasibility and next steps.',
    },
    {
      num: '03',
      title: 'EXPLORE PRODUCTION',
      desc: 'Confirm available options, quantities and costs after the discussion.',
    },
  ],
  garments: ['T-SHIRT', 'HOODIE', 'SHIRT', 'BOTTOMS', 'OTHER'],
  vibes: ['MINIMAL', 'GRAPHIC', 'OVERSIZED', 'STREET', 'EXPERIMENTAL', 'OTHER'],
  colours: [
    { name: 'Jet', hex: '#111111' },
    { name: 'Chalk', hex: '#F4F1EA' },
    { name: 'Ash', hex: '#8C8C8C' },
    { name: 'Olive', hex: '#4A5340' },
    { name: 'Maroon', hex: '#5C2E2E' },
    { name: 'Paper', hex: '#FFFFFF' },
  ],
  sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'OTHER'],
  budgets: ['UNDER ₹3,000', '₹3,000 — ₹6,000', '₹6,000 — ₹10,000', 'WHATEVER IT TAKES'],
};

// ─────────────────────────────────────────────────────────────
// DEMO REVIEWS DATA LAYER (MOCK / DEVELOPMENT)
// NOTE: These are pre-launch editorial mock reviews for design
// & development. Replace with live review API / Supabase later.
// ─────────────────────────────────────────────────────────────
export const demoReviews = [
  {
    id: 'rev-01',
    author: 'Rohan D.',
    initials: 'RD',
    avatar_url: 'photo-1507003211169-0a1dd7228f2d',
    image: '/products/devanagari-chaos-tee-front.jpg',
    productSlug: 'nalayak-standard-tee',
    location: 'Kolkata, WB',
    piece: 'NALAYAK Standard Tee',
    variant: 'Jet Black / Size L',
    rating: 5,
    category: 'fabric',
    categoryLabel: 'FABRIC & WEIGHT',
    highlight: '240 GSM THAT HOLDS ITS SHAPE',
    quote:
      'The 240 GSM weight is no joke. Most Indian streetwear brands claim boxy and send you a limp regular tee. This holds its silhouette even after three hard washes in Kolkata humidity.',
    specs: [
      { label: 'WEIGHT', value: '240 GSM' },
      { label: 'CUT', value: 'Drop Shoulder' },
      { label: 'DURABILITY', value: 'Zero Shrinkage' },
    ],
    date: 'OCT 2026',
    batch: 'BATCH 001 · ARCHIVE',
    tag: '240 GSM HEAVYWEIGHT',
    verifiedBadge: '✦ VERIFIED BUYER',
  },
  {
    id: 'rev-02',
    author: 'Ananya M.',
    initials: 'AM',
    avatar_url: 'photo-1494790108377-be9c29b29330',
    image: '/products/everyday-nalayak-essential-tee-front.jpg',
    productSlug: 'no-approval-oversized-tee',
    location: 'Mumbai, MH',
    piece: 'No Approval Oversized Tee',
    variant: 'Chalk White / Size M',
    rating: 5,
    category: 'identity',
    categoryLabel: 'BRAND IDENTITY',
    highlight: 'FAMILY UNCLE APPROVED? DEFINITELY NOT',
    quote:
      'Wore the No Approval tee to a family Diwali function. My uncle stared at the back graphic for two straight minutes without speaking. 10/10, brand promise fulfilled.',
    specs: [
      { label: 'GRAPHIC', value: 'High-Density Screen' },
      { label: 'REACTION', value: 'Pure Disapproval' },
      { label: 'SILHOUETTE', value: 'True Oversized' },
    ],
    date: 'SEP 2026',
    batch: 'DROP 02 · VERBATIM',
    tag: 'NO APPROVAL · DROP 02',
    verifiedBadge: '✦ FOUNDING MEMBER',
  },
  {
    id: 'rev-03',
    author: 'Kabir S.',
    initials: 'KS',
    avatar_url: 'photo-1500648767791-00dcc994a43e',
    image: '/products/archive-specimen-series-001-front.jpg',
    productSlug: 'chaos-club-tee',
    location: 'Delhi NCR',
    piece: 'Chaos Club Tee',
    variant: 'Ash Grey / Size XL',
    rating: 5,
    category: 'fit',
    categoryLabel: 'FIT & SILHOUETTE',
    highlight: 'TRUE DROP SHOULDER WITHOUT EXCESS BAGGAGE',
    quote:
      'True drop shoulder that actually drapes down the tricep rather than just looking two sizes too big. Collar ribbing is tight 1.25" and doesn’t bacon after line drying.',
    specs: [
      { label: 'COLLAR', value: '1.25" Heavy Rib' },
      { label: 'DRAPE', value: 'Structured Boxy' },
      { label: 'ROTATION', value: 'Daily Essential' },
    ],
    date: 'AUG 2026',
    batch: 'DROP 01 · CORE',
    tag: '1.25" HEAVY RIB',
    verifiedBadge: '✦ VERIFIED BUYER',
  },
  {
    id: 'rev-04',
    author: 'Tanya K.',
    initials: 'TK',
    avatar_url: 'photo-1524504388940-b1c1722653e1',
    image: '/products/wrong-crowd-tee-front.jpg',
    productSlug: 'basically-famous-tee',
    location: 'Bengaluru, KA',
    piece: 'Basically Famous Tee',
    variant: 'Jet Black / Size S',
    rating: 5,
    category: 'print',
    categoryLabel: 'PRINT QUALITY',
    highlight: 'SCREENPRINT IN THE FIBERS, NOT PLASTIC',
    quote:
      'The screenprint feels embedded into the cotton fibers instead of a thick rubbery sticker slapped on top. Breathable even when riding in 32° heat.',
    specs: [
      { label: 'PRINT TYPE', value: 'Discharge Inks' },
      { label: 'FEEL', value: 'Soft Breathable' },
      { label: 'FABRIC', value: '100% Combed' },
    ],
    date: 'OCT 2026',
    batch: 'BATCH 003 · EDITORIAL',
    tag: 'DISCHARGE INK',
    verifiedBadge: '✦ ATELIER TESTED',
  },
  {
    id: 'rev-05',
    author: 'Varun P.',
    initials: 'VP',
    avatar_url: 'photo-1506794778202-cad84cf45f1d',
    image: '/products/after-hours-stealth-hoodie-front.jpg',
    productSlug: 'after-hours-stealth-hoodie',
    location: 'Pune, MH',
    piece: 'Acid Wash Oversized Hoodie',
    variant: 'Vintage Charcoal / Size L',
    rating: 5,
    category: 'fabric',
    categoryLabel: 'WINTER WEIGHT',
    highlight: 'DOUBLE-LAYER HOOD THAT ACTUALLY STANDS UP',
    quote:
      'Heaviest hoodie in my rotation. The double-layered hood actually stays upright and doesn’t collapse flat against your collarbones. Ribbed cuffs don’t stretch out.',
    specs: [
      { label: 'WEIGHT', value: '420 GSM Fleece' },
      { label: 'HOOD', value: 'Double-Layered' },
      { label: 'CUFFS', value: 'Form-Retaining' },
    ],
    date: 'SEP 2026',
    batch: 'WINTER 26 · HEAVY',
    tag: '420 GSM FLEECE',
    verifiedBadge: '✦ VERIFIED BUYER',
  },
  {
    id: 'rev-06',
    author: 'Meera V.',
    initials: 'MV',
    avatar_url: 'photo-1531746020798-e6953c6e8e04',
    image: '/products/her-chaos-crop-tee-front.jpg',
    productSlug: 'her-chaos-crop-tee',
    location: 'Hyderabad, TS',
    piece: 'Her Chaos Crop Tee',
    variant: 'Paper White / Size M',
    rating: 5,
    category: 'fit',
    categoryLabel: 'PROPORTIONS & CUT',
    highlight: 'SHARP BOXY CROP WITHOUT BEING FLIMSY',
    quote:
      'Most women’s streetwear crops are either paper-thin or cut like an awkward square box. This has proper structured shoulders and sits right at the high waistband.',
    specs: [
      { label: 'WEIGHT', value: '220 GSM' },
      { label: 'CROP', value: 'High Waist Cut' },
      { label: 'HEM', value: 'Reinforced Twin' },
    ],
    date: 'AUG 2026',
    batch: 'DROP 02 · WOMENS',
    tag: 'STRUCTURED CROP',
    verifiedBadge: '✦ VERIFIED BUYER',
  },
];
