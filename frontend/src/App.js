import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import { AnimatePresence } from 'framer-motion';
import { Toaster } from 'sonner';
import '@/App.css';
import { StoreProvider, useStore } from '@/context/StoreContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import CartDrawer from '@/components/CartDrawer';
import SearchOverlay from '@/components/SearchOverlay';
import WelcomePopup from '@/components/WelcomePopup';
import WhatsAppFloat from '@/components/WhatsAppFloat';
import AnalyticsConsent from '@/components/AnalyticsConsent';
import { trackPageView } from '@/services/analytics';
const Home = lazy(() => import('@/pages/Home'));
const ListingPage = lazy(() => import('@/pages/ListingPage'));
const Collections = lazy(() => import('@/pages/Collections'));
const CollectionDetail = lazy(() => import('@/pages/CollectionDetail'));
const ProductDetail = lazy(() => import('@/pages/ProductDetail'));
const Wishlist = lazy(() => import('@/pages/Wishlist'));
const CartPage = lazy(() => import('@/pages/CartPage'));
const SearchPage = lazy(() => import('@/pages/SearchPage'));
const TrackOrder = lazy(() => import('@/pages/TrackOrder'));
const Admin = lazy(() => import('@/pages/Admin'));
const Account = lazy(() => import('@/pages/Account'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const Membership = lazy(() => import('@/pages/Membership'));
const Club = lazy(() => import('@/pages/Club'));
const ClubDrops = lazy(() => import('@/pages/ClubDrops'));
const FoundingCard = lazy(() => import('@/pages/FoundingCard'));
const CustomDesign = lazy(() => import('@/pages/CustomDesign'));
const Community = lazy(() => import('@/pages/Community'));
const About = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.About })));
const Contact = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.Contact })));
const SizeGuide = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.SizeGuide })));
const Shipping = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.Shipping })));
const PreOrderPolicy = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.PreOrderPolicy })));
const Returns = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.Returns })));
const FaqPage = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.FaqPage })));
const Terms = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.Terms })));
const Privacy = lazy(() => import('@/pages/InfoPages').then((module) => ({ default: module.Privacy })));

function ScrollManager() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    trackPageView(pathname);
  }, [pathname]);
  return null;
}

function Shell() {
  const { cartOpen, searchOpen } = useStore();
  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <ScrollManager />
      <Header />
      <div className="flex-1">
        <Suspense fallback={<main className="min-h-[50vh] px-4 py-20" aria-busy="true">Loading NALAYAK…</main>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/new-arrivals" element={<ListingPage key="new-arrivals" listingKey="new-arrivals" />} />
            <Route path="/men" element={<ListingPage key="men" listingKey="men" />} />
            <Route path="/women" element={<ListingPage key="women" listingKey="women" />} />
            <Route path="/tees" element={<ListingPage key="tees" listingKey="tees" />} />
            <Route path="/shirts" element={<ListingPage key="shirts" listingKey="shirts" />} />
            <Route path="/hoodies" element={<ListingPage key="hoodies" listingKey="hoodies" />} />
            <Route path="/bottoms" element={<ListingPage key="bottoms" listingKey="bottoms" />} />
            <Route path="/accessories" element={<ListingPage key="accessories" listingKey="accessories" />} />
            <Route path="/shop" element={<ListingPage key="shop" listingKey="shop" />} />
            <Route path="/all" element={<ListingPage key="all" listingKey="all" />} />
            <Route path="/collections" element={<Collections />} />
            <Route path="/collections/:slug" element={<CollectionDetail />} />
            <Route path="/product/:slug" element={<ProductDetail />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/track" element={<TrackOrder />} />
            <Route path="/track/:orderId" element={<TrackOrder />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/membership" element={<Membership />} />
            <Route path="/membership/founding" element={<FoundingCard />} />
            <Route path="/club" element={<Club />} />
            <Route path="/club/drops" element={<ClubDrops />} />
            <Route path="/custom-design" element={<CustomDesign />} />
            <Route path="/community" element={<Community />} />
            <Route path="/community/story/:slug" element={<Community />} />
            <Route path="/community/discussion/:slug" element={<Community />} />
            <Route path="/community/profile/:memberId" element={<Community />} />
            <Route path="/account" element={<Account />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/size-guide" element={<SizeGuide />} />
            <Route path="/shipping" element={<Shipping />} />
            <Route path="/pre-order-policy" element={<PreOrderPolicy />} />
            <Route path="/returns" element={<Returns />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
      <AnimatePresence>
        {cartOpen && <CartDrawer key="cart-drawer" />}
        {searchOpen && <SearchOverlay key="search-overlay" />}
      </AnimatePresence>
      <WelcomePopup />
      <WhatsAppFloat />
      <AnalyticsConsent />
      <Toaster position="bottom-right" toastOptions={{ style: { borderRadius: 0, background: 'var(--brand-ink)', color: 'var(--brand-paper)', border: '1px solid var(--brand-ink)' } }} />
    </div>
  );
}

export default function App() {
  useEffect(() => {
    const lenis = new Lenis({ smoothWheel: true, lerp: 0.09 });
    let raf;
    const loop = (t) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);

  return (
    <BrowserRouter>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </BrowserRouter>
  );
}
