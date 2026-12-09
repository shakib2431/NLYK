import { useEffect, useState, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Search, Heart, User, ShoppingBag, Menu, ChevronDown } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { useStore } from '@/context/StoreContext';
import AnnouncementMarquee from '@/components/AnnouncementMarquee';
import MobileNav from '@/components/MobileNav';
import MegaMenu from '@/components/MegaMenu';

const desktopNav = [
  { label: 'NEW IN', to: '/new-arrivals', megaKey: 'NEW IN' },
  { label: 'COLLECTIONS', to: '/collections', megaKey: 'COLLECTIONS' },
  { label: 'SHOP', to: '/all', megaKey: 'CATEGORIES' },
];

export default function Header() {
  const { cartCount, wishlist, setCartOpen, setSearchOpen, menuOpen, setMenuOpen } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const leaveTimeoutRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setActiveMegaMenu(null);
    setMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, setMenuOpen, setSearchOpen]);

  const handleMouseEnterNav = (megaKey) => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    if (megaKey) {
      setActiveMegaMenu(megaKey);
    } else {
      setActiveMegaMenu(null);
    }
  };

  const handleMouseLeaveNav = () => {
    if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    leaveTimeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 160);
  };

  const handleMenuMouseEnter = () => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
  };

  const handleMenuMouseLeave = () => {
    if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    leaveTimeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 140);
  };

  return (
    <>
      <AnnouncementMarquee />

      <header
        className={`sticky top-0 z-40 border-b transition-colors duration-300 ${
          scrolled || activeMegaMenu
            ? 'bg-paper border-line shadow-[0_2px_10px_rgba(23,22,20,0.05)]'
            : 'bg-paper/95 border-transparent'
        } font-header`}
        data-testid="site-header"
      >
        <div className="relative mx-auto max-w-[1600px] px-4 md:px-8 h-[68px] lg:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              data-testid="mobile-menu-btn"
              className="lg:hidden p-2 -ml-2"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={25} strokeWidth={1.6} />
            </button>

            <Link
              to="/"
              data-testid="logo-link"
              className="absolute left-1/2 -translate-x-1/2 flex items-center shrink-0 lg:static lg:translate-x-0"
              aria-label="NALAYAK Home"
            >
              <img
                src="/NALayak%20Compass%20Gothic%20Logo.png"
                alt="NALAYAK"
                className="h-12 md:h-16 w-auto object-contain brightness-0 invert"
              />
            </Link>
          </div>

          {/* Redesigned Desktop Nav with Mega Menu Triggers */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 2xl:gap-8 h-full" aria-label="Primary">
            {desktopNav.map((item) => {
              const isOpen = activeMegaMenu === item.megaKey;
              return (
                <div
                  key={item.label}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => handleMouseEnterNav(item.megaKey)}
                  onMouseLeave={handleMouseLeaveNav}
                >
                  <NavLink
                    to={item.to}
                    data-testid={`nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                    className={({ isActive }) =>
                      `text-[14px] xl:text-[15px] tracking-[0.02em] font-medium transition-all duration-200 flex items-center gap-1.5 py-1 ${
                        isOpen || isActive
                          ? 'text-ink border-b-2 border-ink pb-0.5'
                          : 'text-ink/80 hover:text-ink'
                      }`
                    }
                  >
                    <span>{item.label}</span>
                    {item.megaKey && (
                      <ChevronDown
                        size={11}
                        strokeWidth={2}
                        className={`transition-transform duration-200 text-smoke/70 ${
                          isOpen ? 'rotate-180 text-ink' : ''
                        }`}
                      />
                    )}
                  </NavLink>
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 md:gap-4">
            <button data-testid="search-open-btn" onClick={() => setSearchOpen(true)} aria-label="Search" className="hidden lg:block p-1 hover:text-smoke transition-colors duration-300">
              <Search size={22} strokeWidth={1.6} />
            </button>
            <Link to="/account" data-testid="account-link" aria-label="Account" className="p-1 hover:text-smoke transition-colors duration-300">
              <User size={21} strokeWidth={1.6} />
            </Link>
            <Link to="/wishlist" data-testid="wishlist-link" aria-label="Wishlist" className="p-1 relative hover:text-smoke transition-colors duration-300">
              <Heart size={25} strokeWidth={1.6} />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-rust text-paper text-[9px] h-4 w-4 flex items-center justify-center">{wishlist.length}</span>
              )}
            </Link>
            <button data-testid="cart-open-btn" onClick={() => setCartOpen(true)} aria-label="Open bag" className="p-1 relative hover:text-smoke transition-colors duration-300">
              <ShoppingBag size={24} strokeWidth={1.6} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-rust text-paper text-[9px] h-4 w-4 flex items-center justify-center" data-testid="cart-count-badge">{cartCount}</span>
              )}
            </button>
          </div>
        </div>

        <div className="lg:hidden border-t border-line/70 px-4 py-2">
          <button
            type="button"
            data-testid="mobile-search-bar"
            onClick={() => setSearchOpen(true)}
            aria-label="Search products"
            className="relative flex h-10 w-full items-center border border-ink/60 bg-transparent pl-3 pr-11 text-left text-base font-normal tracking-normal text-smoke shadow-[0_0_12px_rgba(184,12,42,0.2)] transition-[border-color,box-shadow] duration-300 hover:border-rust hover:shadow-[0_0_16px_rgba(184,12,42,0.32)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            <span>Search NALAYAK</span>
            <Search size={21} strokeWidth={1.6} className="absolute right-3 text-ink" />
          </button>
        </div>

        {/* Visual Mega Menu Dropdown */}
        <MegaMenu
          activeMenu={activeMegaMenu}
          onClose={() => setActiveMegaMenu(null)}
          onMouseEnter={handleMenuMouseEnter}
          onMouseLeave={handleMenuMouseLeave}
        />
      </header>

      {/* Dimmed page backdrop overlay when mega menu is open */}
      {activeMegaMenu && (
        <div
          className="fixed inset-0 top-[124px] lg:top-16 bg-black/45 backdrop-blur-[2px] z-30 transition-opacity duration-200"
          onClick={() => setActiveMegaMenu(null)}
          aria-hidden="true"
        />
      )}

      <AnimatePresence>
        {menuOpen && <MobileNav onClose={() => setMenuOpen(false)} />}
      </AnimatePresence>
    </>
  );
}
