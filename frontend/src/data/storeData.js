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
  { label: 'MEN', to: '/men' },
  { label: 'WOMEN', to: '/women' },
  { label: 'TEES', to: '/tees' },
  { label: 'SHIRTS', to: '/shirts' },
  { label: 'HOODIES', to: '/hoodies' },
  { label: 'BOTTOMS', to: '/bottoms' },
  { label: 'ACCESSORIES', to: '/accessories' },
  { label: 'COLLECTIONS', to: '/collections' },
  { label: 'CLUB', to: '/club' },
  { label: 'CUSTOM', to: '/custom-design' },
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
    copy: 'Designed in Kolkata. Loud in every timezone.',
  },
  {
    n: '03',
    title: "QUALITY ISN'T A PERSONALITY",
    copy: 'Great fabric is the baseline. The attitude is the product.',
  },
];

export const campaign = {
  bg: '/hero/hero-chaos-edit.jpg',
  headline: 'WELCOME TO THE WRONG CROWD.',
  copy: 'For people who were never particularly interested in fitting in.',
  cta: { label: 'EXPLORE THE COLLECTION', to: '/collections/the-chaos-edit' },
};

export const story = {
  image: '/editorial/about-atelier-craft.jpg',
  headline: "WE DON'T MAKE CLOTHES FOR EVERYONE.",
  paragraphs: [
    'Heavyweight streetwear engineered in our Kolkata atelier. Built with structure, raw attitude, and zero compromise.',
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
  { label: 'HOODIES', spec: '450 GSM FLEECE', to: '/hoodies', image: '/products/crimson-dragon-hoodie-front.jpg' },
  { label: 'BOTTOMS', spec: 'TACTICAL UTILITY', to: '/bottoms', image: '/female-jeans-chain.png' },
  { label: 'CUSTOM DESIGN', spec: 'BESPOKE 1-OF-1 ATELIER', to: '/custom-design', image: '/editorial/about-hero-streetwear.jpg' },
  { label: 'ACCESSORIES', spec: 'HARDWARE & HEADWEAR', to: '/accessories', image: '/products/nalayak-chain-front.png' },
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
    price: 2899, compareAt: 3499, category: 'hoodies', gender: 'unisex',
    desc: 'Heavyweight 450 GSM boxy fleece hoodie featuring a crimson dragon front wrap, cracked-scale sleeves, hood and kangaroo pocket with NAलAYAK branding, plus a zippered dragon-eye centerpiece on the back.',
    images: ['/products/crimson-dragon-hoodie-front.jpg', '/products/crimson-dragon-hoodie-back.jpg'],
    sizes: APPAREL_SIZES, colors: [JET], badge: 'NEW',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
  },
  {
    id: 'p_top_02', slug: 'nalayak-warrior-crewneck', name: 'NAलAYAK WARRIOR CREWNECK',
    price: 2499, compareAt: 2999, category: 'hoodies', gender: 'unisex',
    desc: 'Deep violet 450 GSM cropped boxy crewneck sweatshirt with contrast white architectural seam piping, purple moon warrior artwork across the front and sleeves, and NAलayak warrior chest emblem.',
    images: ['/products/nalayak-warrior-sweatshirt-front.jpg'],
    sizes: APPAREL_SIZES, colors: [VIOLET], badge: 'NEW',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
  },
  {
    id: 'p_top_03', slug: 'nalayak-in-city-crewneck', name: 'NAलAYAK IN CITY CREWNECK',
    price: 2499, compareAt: 2999, category: 'hoodies', gender: 'unisex',
    desc: 'Cobalt blue 450 GSM relaxed crewneck sweatshirt featuring Naलayak IN CITY typography and an all-over neon city skyline wrap across the front and sleeves.',
    images: ['/products/nalayak-in-city-sweatshirt-front.jpg'],
    sizes: APPAREL_SIZES, colors: [COBALT], badge: 'NEW',
    stock: 25, newArrival: true, bestSeller: true, featured: true,
    clubEarlyAccess: false,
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
    id: 'p20', slug: 'daily-chaos-joggers', name: 'DAILY CHAOS JOGGERS',
    price: 1799, compareAt: null, category: 'bottoms', gender: 'unisex',
    desc: 'For errands, escapes and everything in between. Loopback cotton, tapered leg, drawstring waist for flexible morals.',
    images: ['/product-pack/WhatsApp Image 2026-10-08 at 2.25.55 PM (1).jpeg'],
    sizes: APPAREL_SIZES, colors: [ASH, JET], badge: null,
    stock: 23, newArrival: false, bestSeller: false, featured: false,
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
    slug: 'the-chaos-edit', title: 'THE CHAOS EDIT',
    desc: 'Prints, volume, and a complete disregard for subtlety.',
    image: '/collections/the-chaos-edit.jpg',
    products: ['crimson-dragon-hoodie', 'off-duty-cargo'],
  },
  {
    slug: 'after-hours', title: 'AFTER HOURS',
    desc: 'For the plans that start after midnight.',
    image: '/collections/after-hours.jpg',
    products: ['nalayak-warrior-crewneck', 'nalayak-in-city-crewneck'],
  },
  {
    slug: 'everyday-nalayak', title: 'EVERYDAY NALAYAK',
    desc: 'The daily uniform of the unapologetic.',
    image: '/collections/everyday-nalayak.jpg',
    products: ['daily-chaos-joggers', 'side-eye-cap'],
  },
  {
    slug: 'limited-drops', title: 'LIMITED DROPS',
    desc: 'Small runs. Big regret if you miss them.',
    image: '/collections/limited-drops.jpg',
    products: ['crimson-dragon-hoodie', 'off-script-denim', 'wrong-place-trousers'],
  },
];

export const footerLinks = {
  SHOP: [
    { label: 'New Arrivals', to: '/new-arrivals' },
    { label: 'Men', to: '/men' },
    { label: 'Women', to: '/women' },
    { label: 'Tees', to: '/tees' },
    { label: 'Shirts', to: '/shirts' },
    { label: 'Hoodies', to: '/hoodies' },
    { label: 'Bottoms', to: '/bottoms' },
    { label: 'Accessories', to: '/accessories' },
    { label: 'Collections', to: '/collections' },
  ],
  HELP: [
    { label: 'Contact', to: '/contact' },
    { label: 'Shipping', to: '/shipping' },
    { label: 'Returns', to: '/returns' },
    { label: 'Size Guide', to: '/size-guide' },
    { label: 'FAQ', to: '/faq' },
    { label: 'Track Order', to: '/track' },
  ],
  NALAYAK: [
    { label: 'Our Story', to: '/about' },
    { label: 'Members', to: '/membership' },
    { label: 'Custom Design', to: '/custom-design' },
    { label: 'Instagram', to: 'https://www.instagram.com/nalayak.store/' },
    { label: 'Terms', to: '/faq' },
    { label: 'Privacy', to: '/faq' },
  ],
};

export const listings = {
  'new-arrivals': {
    title: 'NEW ARRIVALS',
    kicker: '',
    desc: 'Latest atelier drops and silhouettes.',
    filter: (p) => p.newArrival,
    hero: {
      image: '/hero/landing-new-arrivals.jpg',
      badge: 'AW26',
      tagline: 'AUTUMN / WINTER 2026',
      headline: 'NEW ARRIVALS',
      subhead: 'Heavyweight 300+ GSM cotton, architectural cuts, and relaxed silhouettes.',
      cta: 'EXPLORE',
      categoryPills: [
        { label: 'ALL NEW', category: 'ALL' },
        { label: 'BOXY TEES', category: 'tees' },
        { label: 'OVERSIZED HOODIES', category: 'hoodies' },
        { label: 'CAMP SHIRTS', category: 'shirts' },
        { label: 'TACTICAL CARGOS', category: 'bottoms' },
        { label: 'HARDWARE & ACCESSORIES', category: 'accessories' },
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
      subhead: '450 GSM fleece, dropped shoulder boxy cuts, and utility hardware.',
      cta: 'EXPLORE',
      categoryPills: [
        { label: 'ALL MEN', category: 'ALL' },
        { label: 'BOXY TEES', category: 'tees' },
        { label: 'OVERSIZED HOODIES', category: 'hoodies' },
        { label: 'CAMP SHIRTS', category: 'shirts' },
        { label: 'TACTICAL CARGOS', category: 'bottoms' },
        { label: 'HARDWARE & HEADWEAR', category: 'accessories' },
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
        { label: 'CROP & BABY TEES', category: 'tees' },
        { label: 'RELAXED HOODIES', category: 'hoodies' },
        { label: 'FLUID SHIRTS', category: 'shirts' },
        { label: 'WIDE-LEG BOTTOMS', category: 'bottoms' },
        { label: 'HARDWARE & JEWELRY', category: 'accessories' },
      ],
    },
  },
  tees: { title: 'TEES', kicker: '', desc: '240 GSM combed cotton silhouettes.', filter: (p) => p.category === 'tees' },
  shirts: { title: 'SHIRTS', kicker: '', desc: 'Heavy twill structured overshirts.', filter: (p) => p.category === 'shirts' },
  hoodies: { title: 'HOODIES', kicker: '', desc: '450 GSM fleece boxy fits.', filter: (p) => p.category === 'hoodies' },
  bottoms: { title: 'BOTTOMS', kicker: '', desc: 'Tactical utility cargos and relaxed pants.', filter: (p) => p.category === 'bottoms' },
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
  offers: [
    { title: 'MEMBER PRICING — THE CHAOS EDIT', desc: 'Selected pieces, quieter prices. This week only.', to: '/collections/the-chaos-edit' },
    { title: 'EARLY ACCESS — AW26 PREVIEW', desc: 'The next drop opens to members 48 hours early.', to: '/new-arrivals' },
  ],
  activity: [
    ['AUG 2026', 'Membership activated'],
    ['AUG 2026', 'First look — AW26 preview unlocked'],
    ['SEP 2026', 'Early access — private drop window'],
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
  foundingMemberPrice: 999,
  foundingMemberClaimed: 13,
  clubYearlyPrice: 999,
  clubCurrency: 'INR',
  clubBillingPeriod: 'year',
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
