import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

const STORAGE_KEY = 'nalayak_welcome_popup_closed_until';
const SUPPRESSION_MS = 7 * 24 * 60 * 60 * 1000;

const isExcludedPage = (pathname) =>
  /^\/(cart|checkout|account|membership)(\/|$)/.test(pathname);

const shouldSuppress = () => {
  const until = Number(localStorage.getItem(STORAGE_KEY) || 0);
  return until > Date.now();
};

export default function WelcomePopup() {
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const previousFocusRef = useRef(null);
  const openedRef = useRef(false);

  const openPopup = useCallback(() => {
    if (openedRef.current || shouldSuppress() || isExcludedPage(location.pathname)) return;
    previousFocusRef.current = document.activeElement;
    openedRef.current = true;
    setOpen(true);
  }, [location.pathname]);

  const close = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now() + SUPPRESSION_MS));
    setOpen(false);
  };

  useEffect(() => {
    if (isExcludedPage(location.pathname) || shouldSuppress()) {
      setOpen(false);
      openedRef.current = false;
      return undefined;
    }

    let timer;
    if (location.pathname === '/') {
      timer = window.setTimeout(openPopup, 6000);
    }

    const onExitIntent = (event) => {
      if (event.clientY <= 0) openPopup();
    };
    document.addEventListener('mouseout', onExitIntent);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mouseout', onExitIntent);
    };
  }, [location.pathname, openPopup]);

  useEffect(() => {
    if (!open) {
      if (previousFocusRef.current?.focus) previousFocusRef.current.focus();
      return undefined;
    }

    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-testid="welcome-popup-overlay"
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 md:items-center md:p-6"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.25 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            data-testid="welcome-popup"
            className="relative h-auto max-h-[98dvh] w-full overflow-y-auto bg-[#F4F2EE] text-[#121212] shadow-2xl md:h-[min(620px,calc(100vh-32px))] md:max-h-none md:max-w-[1100px] md:overflow-y-auto md:grid md:grid-cols-[45%_55%]"
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label="Close welcome popup"
              data-testid="welcome-close"
              className="absolute right-4 top-4 z-20 flex h-12 w-12 items-center justify-center border border-[#121212] bg-[#F4F2EE] text-[#121212] transition-colors hover:bg-[#121212] hover:text-white sm:h-10 sm:w-10"
            >
              <X size={22} strokeWidth={1.8} />
            </button>

            <div className="relative h-[min(30vh,240px)] min-h-[190px] overflow-hidden bg-[#F4F2EE] md:h-full md:min-h-0">
              <picture className="absolute inset-0 flex h-full w-full items-center justify-center">
                <source
                  media="(max-width: 639px)"
                  srcSet="/collections/nalayak-co-ord-sets-collection-hero-mobile.jpg"
                />
                <img
                  src="/editorial/welcome-wrong-crowd-dragon-eye-desktop.jpg"
                  alt="NALAYAK dragon hoodie and co-ord set models"
                  className="h-full w-full object-contain object-center"
                />
              </picture>
              <div className="absolute left-4 top-4 bg-[#121212] px-4 py-3 text-[11px] font-bold tracking-[0.08em] text-white md:left-6 md:top-6 md:px-5">
                PRE-ORDER OPEN · 20% OFF
              </div>
            </div>

            <div className="flex min-h-0 flex-col px-5 pb-6 pt-7 md:px-8 md:py-8 lg:px-14 lg:py-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C81E28]">
                THE FIRST DROP · PRE-ORDER
              </p>

              <h2
                id="welcome-title"
                className="mt-5 max-w-[520px] font-display text-[42px] font-black uppercase leading-[0.88] tracking-[-0.035em] lg:text-[58px]"
              >
                WELCOME TO THE WRONG CROWD.
              </h2>

              <p className="mt-5 text-[17px] font-bold text-[#121212]">
                Pay ₹499 today. Rest after dispatch.
              </p>

              <div className="mt-4 space-y-1 text-[15px] leading-[1.55] text-[#6E6C68]">
                <p>Four pieces. Limited quantities.</p>
                <p>No restocks. No re-runs.</p>
                <p>Once this drop closes, it moves on.</p>
              </div>

              <p className="mt-5 text-[15px] text-[#6E6C68]">
                Founding 500 members: ₹299 one-time.
              </p>

              <Link
                to="/new-arrivals"
                onClick={close}
                data-testid="welcome-explore-drops"
                className="mt-6 flex min-h-[74px] w-full flex-col justify-center bg-[#121212] px-5 py-3 text-white transition-colors hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C81E28]"
              >
                <span className="text-[13px] font-bold tracking-[0.12em]">
                  EXPLORE THE FIRST DROP
                </span>
                <span className="mt-1 text-[11px] text-white/60">
                  Pre-orders open · pay ₹499 to lock yours
                </span>
              </Link>

              <button
                type="button"
                onClick={close}
                data-testid="welcome-continue-exploring"
                className="mt-3 min-h-[56px] w-full border border-[#121212] bg-transparent px-5 text-[12px] font-bold tracking-[0.12em] text-[#121212] transition-colors hover:bg-[#121212] hover:text-white"
              >
                CONTINUE EXPLORING
              </button>

              <Link
                to="/membership"
                onClick={close}
                data-testid="welcome-membership-link"
                className="mt-4 text-[12px] font-bold tracking-[0.06em] text-[#6E6C68] transition-colors hover:text-[#121212]"
              >
                OR JOIN NALAYAK MEMBERS →
              </Link>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
