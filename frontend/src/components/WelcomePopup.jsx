
import { useEffect, useState } from 'react';
import { sendWelcomeEmail } from '@/services/email';
import { Link } from 'react-router-dom';
import { X, ArrowRight, ArrowUpRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { useStore } from '@/context/StoreContext';
import { supabase } from '@/services/supabase';
import { trackEvent } from '@/services/analytics';
import { backendBaseUrl } from '@/services/backend';

export default function WelcomePopup() {
  const { member, joinMember } = useStore();

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [birthday, setBirthday] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSignup, setShowSignup] = useState(false);

  useEffect(() => {
    if (localStorage.getItem('nalayak_welcomed') === '1') return;

    const timer = setTimeout(() => setOpen(true), 6000);

    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    localStorage.setItem('nalayak_welcomed', '1');
    setOpen(false);
  };

  const join = async (event) => {
    event.preventDefault();

    if (submitting) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast.error('Please enter a valid email address.');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    if (birthday && birthday > today) {
      toast.error('Birthday cannot be in the future.');
      return;
    }

    setSubmitting(true);

    try {
      if (!supabase) {
        toast.error('Welcome signups are unavailable until Supabase is configured.');
        return;
      }

      const { error } = await supabase
        .from('welcome_signups')
        .insert({
          email: normalizedEmail,
          birthday: birthday || null,
          marketing_consent: marketingConsent,
          consent_recorded_at: marketingConsent
            ? new Date().toISOString()
            : null,
        });

      if (error) {
        if (error.code === '23505') {
          toast.error('This email has already signed up.');
        } else {
          console.error('Welcome signup failed:', error);
          toast.error('We could not save your details. Please try again.');
        }
        return;
      }

      trackEvent('membership_signup', { membership_type: 'free', method: 'email' });

      // Only create a membership if the visitor doesn't already have one.
// Existing founding and Club memberships remain unchanged.
if (!member) {
  await joinMember();
}

// Send the welcome email directly to the address entered in the popup.
try {
  const response = await fetch(
    `${backendBaseUrl()}/api/email/welcome`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: normalizedEmail,
        name: '',
        kind: 'member',
      }),
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error('[NALAYAK EMAIL] Welcome email failed:', result);
  } else {
    console.info('[NALAYAK EMAIL] Welcome email result:', result.status);
  }
} catch (emailError) {
  // Signup should remain successful even if email delivery fails.
  console.error('[NALAYAK EMAIL] Welcome email request failed:', emailError);
}

      toast.success("YOU'RE IN.", {
        description: 'Your details have been saved successfully.',
      });

      close();
    } catch (error) {
      console.error('Welcome signup failed:', error);
      toast.error('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-testid="welcome-popup-overlay"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            data-testid="welcome-popup"
            className="relative grid h-[92vh] max-h-[740px] w-full max-w-5xl grid-rows-[minmax(150px,28vh)_minmax(0,1fr)] grid-cols-1 overflow-hidden border border-paper/15 bg-paper text-ink shadow-2xl md:h-[min(740px,92vh)] md:grid-rows-1 md:grid-cols-[1.05fr_0.95fr]"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{
              duration: 0.4,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close welcome popup"
              data-testid="welcome-close"
              className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center border border-ink/15 bg-paper/95 transition hover:bg-ink hover:text-paper"
            >
              <X size={19} strokeWidth={1.5} />
            </button>

            <div className="group relative h-full min-h-0 overflow-hidden bg-ink">
              <img
                src="/hero/landing-new-arrivals.jpg"
                alt="NALAYAK new arrivals campaign in Kolkata"
                className="absolute inset-0 h-full w-full object-cover object-[center_42%] transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
              <div className="absolute left-5 top-5 inline-flex items-center gap-2 border border-paper/35 bg-ink/35 px-3 py-2 text-[9px] font-semibold tracking-[0.2em] text-paper backdrop-blur-sm md:left-7 md:top-7">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B7C58A]" />
                PRE-ORDER BOOKINGS ARE OPEN
              </div>
              <div className="absolute bottom-5 left-5 right-5 text-paper md:bottom-7 md:left-7 md:right-7">
                <p className="text-[9px] font-medium tracking-[0.32em] text-paper/75">NALAYAK STUDIOS · KOLKATA</p>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-col overflow-y-auto overscroll-contain px-5 py-4 sm:px-8 sm:py-5 md:px-10 md:py-7">
              <p className="text-[10px] font-semibold tracking-[0.28em] text-rust">
                THE NEW DROP · PRE-ORDER
              </p>

              <h2
                id="welcome-title"
                className="mt-3 max-w-md font-display text-4xl font-extrabold uppercase leading-[0.92] tracking-tight sm:text-4xl md:text-[2.6rem]"
              >
                NOT EVERY DROP COMES TWICE.
              </h2>

              <div className="mt-3 max-w-sm space-y-2 text-sm leading-relaxed text-concrete">
                <p>Welcome to NAलAYAK.</p>
                <p>Four exclusive collections. Limited quantities. Designs created to make a statement, not to be repeated.</p>
                <p>We don&apos;t believe in endless restocks or mass-produced repetition. Once a design&apos;s release is over, it moves on.</p>
                <p>Pre-orders are now open. Secure your piece while availability lasts.</p>
              </div>

              <Link
                to="/new-arrivals"
                onClick={close}
                data-testid="welcome-explore-drops"
                className="group mt-4 flex w-full items-center justify-between bg-ink px-5 py-3.5 text-paper transition-colors hover:bg-charcoal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rust"
              >
                <span>
                  <span className="block text-[11px] font-semibold tracking-[0.2em]">EXPLORE THE DROPS</span>
                  <span className="mt-1 block text-[10px] text-paper/60">Pre-orders are now open</span>
                </span>
                <ArrowUpRight size={19} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>

              <button
                type="button"
                onClick={close}
                data-testid="welcome-continue-exploring"
                className="mt-3 w-full border border-ink/15 px-5 py-3 text-[10px] font-semibold tracking-[0.18em] transition-colors hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rust"
              >
                CONTINUE EXPLORING
              </button>

              <button
                type="button"
                aria-expanded={showSignup}
                aria-controls="welcome-signup"
                onClick={() => setShowSignup((visible) => !visible)}
                className="mt-4 flex w-full items-center justify-between border-t border-ink/10 pt-3 text-left text-[9px] font-semibold tracking-[0.18em] text-concrete transition-colors hover:text-ink"
              >
                {showSignup ? 'HIDE MEMBER SIGNUP' : 'OR JOIN NALAYAK MEMBERS'}
                <ArrowRight size={14} className={`transition-transform ${showSignup ? 'rotate-90' : ''}`} />
              </button>

              {showSignup && (
                <div id="welcome-signup" className="mt-3">
                  <form onSubmit={join} className="space-y-2">
                <label htmlFor="welcome-email" className="sr-only">
                  Email address
                </label>

                <input
                  id="welcome-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Your email address"
                  className="w-full border border-ink/20 bg-white/50 px-4 py-2.5 text-sm outline-none transition placeholder:text-concrete/80 focus:border-ink"
                />

                <label htmlFor="welcome-birthday" className="text-[9px] tracking-[0.12em] text-concrete">
                  BIRTHDAY · OPTIONAL
                </label>
                <input
                  id="welcome-birthday"
                  name="birthday"
                  type="date"
                  autoComplete="bday"
                  max={new Date().toISOString().slice(0, 10)}
                  value={birthday}
                  onChange={(event) => setBirthday(event.target.value)}
                  className="w-full border border-ink/20 bg-white/50 px-4 py-2.5 text-sm text-concrete outline-none transition focus:border-ink"
                />

                <label className="flex cursor-pointer items-start gap-3 py-1 text-[11px] leading-relaxed text-concrete">
                  <input
                    type="checkbox"
                    name="marketingConsent"
                    checked={marketingConsent}
                    onChange={(event) =>
                      setMarketingConsent(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                  />

                  <span>
                    Send me new-drop and collection updates.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="welcome-join-free"
                  className="group flex w-full items-center justify-center gap-3 border border-ink/20 px-5 py-3 text-[10px] font-semibold tracking-[0.22em] text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'PLEASE WAIT...' : 'JOIN NALAYAK MEMBERS'}

                  {!submitting && (
                    <ArrowRight
                      size={15}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  )}
                </button>
              </form>

                  <p className="mt-3 text-center text-[9px] tracking-[0.16em] text-concrete">
                    FREE TO JOIN · NO SPAM · UNSUBSCRIBE ANYTIME
                  </p>
                </div>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
