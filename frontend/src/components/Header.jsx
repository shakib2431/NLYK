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
  { label: 'COMMUNITY', to: '/community' },
];

export default function Header() {
  const { cartCount, wishlist, setCartOpen, setSearchOpen, menuOpen, setMenuOpen } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const leaveTimeoutRef = useRef(null);
  const location = useLocation();
  const isHome = location.pathname === '/';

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
          isHome
            ? 'bg-paper border-line text-ink shadow-[0_2px_10px_rgba(18,18,18,0.08)]'
            : scrolled || activeMegaMenu
              ? 'bg-ink border-paper/15 shadow-[0_2px_10px_rgba(23,22,20,0.2)]'
              : 'bg-ink/95 border-transparent'
        } font-header ${isHome ? '' : 'text-paper'}`}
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
                src={isHome ? '/brand/nalayak-header-logo.png' : '/brand/nalayak-dark-name.png'}
                alt="NALAYAK"
                className="h-auto max-h-14 w-[clamp(118px,42vw,210px)] object-contain"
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
                        ? isHome
                          ? 'text-ink border-b-2 border-ink/80 pb-0.5'
                          : 'text-paper border-b-2 border-paper pb-0.5'
                        : isHome
                          ? 'text-ink/80 hover:text-rust'
                          : 'text-paper/80 hover:text-paper'
                      }`
                    }
                  >
                    <span>{item.label}</span>
                    {item.megaKey && (
                      <ChevronDown
                        size={11}
                        strokeWidth={2}
                        className={`transition-transform duration-200 ${
                          isHome ? 'text-ink/70' : 'text-paper/70'
                        } ${isOpen ? (isHome ? 'rotate-180 text-ink' : 'rotate-180 text-paper') : ''}`}
                      />
                    )}
                  </NavLink>
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 md:gap-4">
            <button data-testid="search-open-btn" onClick={() => setSearchOpen(true)} aria-label="Search products" className={`flex min-h-11 min-w-11 items-center justify-center p-2 transition-colors duration-300 ${isHome ? 'hover:text-rust' : 'hover:text-smoke'}`}>
              <Search size={22} strokeWidth={1.6} />
            </button>
            <Link to="/account" data-testid="account-link" aria-label="Account" className={`hidden min-h-11 min-w-11 items-center justify-center p-2 transition-colors duration-300 lg:flex ${isHome ? 'hover:text-rust' : 'hover:text-smoke'}`}>
              <User size={21} strokeWidth={1.6} />
            </Link>
            <Link to="/wishlist" data-testid="wishlist-link" aria-label="Wishlist" className={`relative hidden min-h-11 min-w-11 items-center justify-center p-2 transition-colors duration-300 lg:flex ${isHome ? 'hover:text-rust' : 'hover:text-smoke'}`}>
              <Heart size={25} strokeWidth={1.6} />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-rust text-paper text-[9px] h-4 w-4 flex items-center justify-center">{wishlist.length}</span>
              )}
            </Link>
            <button data-testid="cart-open-btn" onClick={() => setCartOpen(true)} aria-label="Open bag" className={`relative flex min-h-11 min-w-11 items-center justify-center p-2 transition-colors duration-300 ${isHome ? 'hover:text-rust' : 'hover:text-smoke'}`}>
              <ShoppingBag size={24} strokeWidth={1.6} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-rust text-paper text-[9px] h-4 w-4 flex items-center justify-center" data-testid="cart-count-badge">{cartCount}</span>
              )}
            </button>
          </div>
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
