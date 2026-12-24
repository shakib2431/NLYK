import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Reveal, MaskedLines } from '@/components/Reveal';
import { useStore } from '@/context/StoreContext';
import { membership, membershipConfig, formatINR } from '@/data/storeData';
import { loadCashfreeSdk } from '@/services/cashfree';
import {
  hasClubAccess,
  getMembershipDisplay,
} from '@/services/membership';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';

function PaywallModal({ onClose, returnOrderId, selectedPlan }) {
  const { refreshMember } = useStore();
  const [stage, setStage] = useState('summary');
  const [completedPlan, setCompletedPlan] = useState(null);
  const closeRef = useRef(null);
  const returnVerificationStarted = useRef(false);
  const isFoundingPlan = selectedPlan === 'founding-500';
  const price = isFoundingPlan
    ? membershipConfig.foundingMemberPrice
    : membershipConfig.clubPrice;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && stage === 'summary') onClose();
    };

    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();

    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, stage]);

  useEffect(() => {
    if (!returnOrderId || returnVerificationStarted.current) return;
    returnVerificationStarted.current = true;
    setStage('processing');

    const verifyClubPayment = async () => {
      const response = await fetch(
        `${backendBaseUrl()}/api/club/verify-payment`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: returnOrderId }),
        }
      );
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.verified) {
        if (result.detail === 'founding_membership_capacity_review') {
          throw new Error(
            'Your payment was received but founding capacity needs manual review. Please contact support and do not pay again.'
          );
        }
        if (result.payment_status === 'REVIEW_REQUIRED') {
          throw new Error(
            'Your payment needs manual confirmation. Please contact support and do not pay again.'
          );
        }
        if (['FAILED', 'CANCELLED', 'USER_DROPPED'].includes(result.payment_status)) {
          throw new Error(
            'Payment failed or was cancelled. Your membership was not activated; you can try again.'
          );
        }
        if (
          result.payment_status === 'PENDING' &&
          ['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(result.payment_attempt_status)
        ) {
          throw new Error(
            'That payment attempt did not complete, but the membership payment order is still active. Retry checkout to reuse it; do not start a separate payment.'
          );
        }
        if (result.detail === 'membership_payment_pending_reconciliation') {
          throw new Error(
            'A previous membership payment needs review. Please contact support before trying again.'
          );
        }
        throw new Error('Payment is not confirmed yet. Please wait and try again.');
      }

      const refreshedMember = await refreshMember();
      if (!refreshedMember) {
        throw new Error(
          'Payment was verified, but membership could not be refreshed. Please sign in again.'
        );
      }

      setStage('done');
      setCompletedPlan(result.plan);
      const params = new URLSearchParams(window.location.search);
      params.delete('cashfree_club_order_id');
      params.delete('plan');
      const query = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
      );
    };

    verifyClubPayment().catch((error) => {
      toast.error(error.message || 'Payment verification failed.');
      setStage('summary');
    });
  }, [returnOrderId, refreshMember]);

  const pay = async () => {
    setStage('processing');

    const plan = selectedPlan;
    const base = backendBaseUrl() || '';

    try {
      await loadCashfreeSdk();
      const response = await fetch(`${base}/api/club/cashfree/create-order`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });

      const order = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 503 || order.detail === 'cashfree_not_configured') {
          throw new Error(
            'Payments are not configured yet. Please try again later.'
          );
        }

        if (response.status === 401) {
          throw new Error('Please sign in before joining the Club.');
        }

        throw new Error(order.detail || 'Could not create payment order.');
      }

      if (!window.Cashfree || !order.paymentSessionId) {
        throw new Error('Cashfree checkout is unavailable. Please try again.');
      }

      const cashfree = window.Cashfree({
        mode: order.paymentEnvironment,
      });
      await cashfree.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: '_self',
      });
    } catch (error) {
      toast.error(error.message || 'Checkout is unavailable. Please try again.');
      setStage('summary');
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Join Nalayak Club"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-testid="club-paywall"
    >
      <div
        className="absolute inset-0 bg-ink/60"
        onClick={stage === 'summary' ? onClose : undefined}
      />

      <motion.div
        className="relative bg-paper w-full sm:max-w-md border border-ink"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between px-6 h-14 border-b border-line">
          <p className="text-[11px] tracking-[0.3em] font-medium">
            NALAYAK CLUB
          </p>

          {stage === 'summary' && (
            <button
              ref={closeRef}
              onClick={onClose}
              aria-label="Close"
              data-testid="paywall-close"
              className="text-smoke hover:text-ink transition-colors"
            >
              <X size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>

        {stage === 'summary' && (
          <div className="p-6 md:p-8">
            <p className="font-display font-black uppercase tracking-tight text-3xl">
              NALAYAK CLUB
            </p>

            <p className="mt-1 text-[11px] tracking-[0.25em] text-smoke">
              ACCESS IS THE REWARD.
            </p>

            <div className="mt-8 divide-y divide-line border-y border-line text-sm">
              <div className="flex justify-between gap-4 py-3">
                <span className="text-smoke">Membership</span>
                <span className="font-medium text-right">
                  {isFoundingPlan ? 'Founding 500 Membership' : 'Lifetime Club Membership'}
                </span>
              </div>

              <div className="flex justify-between gap-4 py-3">
                <span className="text-smoke">Price</span>
                <span className="font-medium" data-testid="paywall-price">
                  {formatINR(price)}
                </span>
              </div>

              <div className="flex justify-between gap-4 py-3">
                <span className="text-smoke">Billing</span>
                <span className="font-medium text-right">
                  {isFoundingPlan ? 'ONE-TIME — PERMANENT FOUNDING STATUS' : 'ONE-TIME — LIFETIME ACCESS'}
                </span>
              </div>
            </div>

            <button
              onClick={pay}
              data-testid="paywall-pay-btn"
              className="mt-8 w-full bg-ink text-paper py-4 text-[12px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300"
            >
              {isFoundingPlan
                ? `CLAIM FOUNDING STATUS — ${formatINR(price)}`
                : `JOIN THE CLUB — ${formatINR(price)}`}
            </button>

            <p className="mt-4 text-[10px] tracking-[0.15em] text-smoke text-center">
              {isFoundingPlan
                ? 'ONE PAYMENT. PERMANENT STATUS. NUMBERED FOUNDING CARD.'
                : 'ONE PAYMENT. LIFETIME ACCESS. NO RENEWALS.'}
            </p>
          </div>
        )}

        {stage === 'processing' && (
          <div className="p-16 text-center" data-testid="paywall-processing">
            <p className="text-[11px] tracking-[0.35em] text-smoke animate-pulse">
              PROCESSING
            </p>
          </div>
        )}

        {stage === 'done' && (
          <div className="p-6 md:p-8 text-center" data-testid="paywall-success">
            <p className="text-[11px] tracking-[0.3em] text-smoke mb-3">
              NALAYAK CLUB
            </p>

            <p className="font-display font-black uppercase tracking-tight text-4xl">
              WELCOME TO THE CLUB.
            </p>

            <p className="mt-4 font-display font-bold uppercase tracking-tight text-xl">
              {completedPlan === 'founding-500' ? 'FOUNDING MEMBER' : 'LIFETIME MEMBER'}
            </p>

            <p className="mt-1 text-[11px] tracking-[0.25em] text-smoke">
              {completedPlan === 'founding-500'
                ? 'PERMANENT STATUS. FIRST IN. ALWAYS IN.'
                : 'FIRST IN. ALWAYS IN.'}
            </p>

            <div className="mt-8 space-y-2">
              <Link
                to="/club/drops"
                data-testid="paywall-drops-link"
                className="block w-full bg-ink text-paper py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors"
              >
                VIEW CLUB DROPS
              </Link>

              <Link
                to="/account"
                data-testid="paywall-card-link"
                className="block w-full border border-ink py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors"
              >
                VIEW MY ACCOUNT
              </Link>
              {completedPlan === 'founding-500' && (
                <Link
                  to="/membership/founding"
                  data-testid="paywall-founding-card-link"
                  className="block w-full border border-ink py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors"
                >
                  VIEW YOUR FOUNDING CARD
                </Link>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function Club() {
  useSeo('Nalayak Club', 'Access is the reward.');

  const { member } = useStore();
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [cashfreeReturnOrderId, setCashfreeReturnOrderId] = useState(null);
  const [foundingStatus, setFoundingStatus] = useState({
    claimed: null,
    limit: membershipConfig.foundingMemberLimit,
    available: false,
    loading: true,
  });
  const [selectedPlan, setSelectedPlan] = useState(() => (
    new URLSearchParams(window.location.search).get('plan') === 'founding-500'
      ? 'founding-500'
      : 'club-yearly'
  ));
  const access = hasClubAccess(member);
  const display = getMembershipDisplay(member);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('cashfree_club_order_id');
    if (params.get('plan') === 'founding-500') {
      setSelectedPlan('founding-500');
      setPaywallOpen(true);
    }
    if (orderId) {
      setCashfreeReturnOrderId(orderId);
      setPaywallOpen(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${backendBaseUrl()}/api/club/founding-status`)
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || 'founding_status_unavailable');
        return result;
      })
      .then((result) => {
        if (!active) return;
        if (
          !Number.isInteger(result.claimed)
          || !Number.isInteger(result.limit)
          || result.limit !== membershipConfig.foundingMemberLimit
          || typeof result.available !== 'boolean'
        ) {
          throw new Error('invalid_founding_status');
        }
        setFoundingStatus({
          claimed: Math.min(Math.max(result.claimed, 0), result.limit),
          limit: result.limit,
          available: result.available === true && result.claimed < result.limit,
          loading: false,
        });
      })
      .catch(() => {
        if (active) {
          setFoundingStatus({
            claimed: null,
            limit: membershipConfig.foundingMemberLimit,
            available: false,
            loading: false,
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const openPlan = (plan) => {
    setSelectedPlan(plan);
    setCashfreeReturnOrderId(null);
    setPaywallOpen(true);
  };

  const foundingClaimLabel = foundingStatus.loading
    ? 'CHECKING CLAIMS'
    : foundingStatus.claimed === null
      ? 'CLAIMS UNAVAILABLE'
      : `${foundingStatus.claimed} OF ${foundingStatus.limit} CLAIMED`;
  const foundingClaimPct = foundingStatus.claimed === null
    ? 0
    : (foundingStatus.claimed / foundingStatus.limit) * 100;

  return (
    <main data-testid="club-page">
      <section className="bg-ink text-paper">
        <div className="px-4 md:px-8 py-24 md:py-36 max-w-[1600px] mx-auto">
          <Reveal y={12}>
            <p className="text-paper/50 text-[11px] tracking-[0.35em] mb-4">
              NALAYAK CLUB
            </p>
          </Reveal>

          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-[12vw] md:text-[7vw]">
            <MaskedLines lines={['ACCESS IS', 'THE REWARD.']} delay={0.15} />
          </h1>

          <Reveal delay={0.5}>
            <p className="mt-6 text-paper/75 text-sm md:text-base max-w-lg">
              Early drops, private pieces and everything behind the scenes.
              Not a discount club — a key to the building.
            </p>

            {access && (
              <p
                className="mt-6 text-[11px] tracking-[0.25em] text-paper/60"
                data-testid="club-active-line"
              >
                {display.title} — {display.sub}
              </p>
            )}

            <div className="mt-10 flex flex-wrap gap-3">
              {access ? (
                <Link
                  to="/club/drops"
                  data-testid="club-drops-cta"
                  className="bg-paper text-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium border border-paper hover:bg-transparent hover:text-paper transition-colors duration-300"
                >
                  VIEW CLUB DROPS
                </Link>
              ) : (
                <button
                  onClick={() => openPlan('club-yearly')}
                  data-testid="join-club-btn"
                  className="bg-paper text-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium border border-paper hover:bg-transparent hover:text-paper transition-colors duration-300"
                >
                  JOIN THE CLUB
                </button>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      <section
        className="px-4 md:px-8 py-20 md:py-28 max-w-[1600px] mx-auto"
        data-testid="club-benefits"
      >
        <Reveal>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-14">
            WHAT ACCESS MEANS
          </p>
        </Reveal>

        <div className="grid md:grid-cols-2 gap-x-16">
          {membership.clubBenefits.map((benefit, index) => (
            <Reveal key={benefit} delay={index * 0.04}>
              <div className="flex items-baseline gap-6 py-5 border-b border-line">
                <span className="font-display font-black text-smoke/40 text-xl tracking-tighter shrink-0">
                  0{index + 1}
                </span>
                <span className="font-display font-bold uppercase tracking-tight text-lg md:text-xl">
                  {benefit}
                </span>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {!access && (
        <section
          className="px-4 md:px-8 pb-24 md:pb-32 max-w-[1600px] mx-auto"
          data-testid="club-pricing"
        >
          <div className="grid lg:grid-cols-2 gap-px bg-line border border-line">
            <Reveal className="bg-paper p-8 md:p-12">
              <p className="text-[11px] tracking-[0.3em] text-smoke mb-3">
                FOUNDING 500
              </p>

              <p className="font-display font-extrabold uppercase tracking-tight text-3xl md:text-4xl">
                FOUNDING MEMBER
              </p>

              <p className="mt-2 text-sm text-smoke max-w-sm">
                Permanent Founding status, a numbered card and lifetime Club access.
              </p>

              <p className="mt-8 font-display font-black tracking-tighter text-5xl">
                {formatINR(membershipConfig.foundingMemberPrice)}
              </p>

              <p className="mt-1 text-[11px] tracking-[0.25em]">
                ONE-TIME — FIRST 500
              </p>

              <div className="mt-8">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-[11px] tracking-[0.2em] text-smoke" data-testid="club-founding-progress">
                    {foundingClaimLabel}
                  </span>
                  <span className="text-[11px] tracking-[0.2em] text-smoke">LIMITED</span>
                </div>
                <div className="h-[3px] bg-line w-full">
                  <div
                    className="h-full bg-ink transition-[width] duration-500"
                    style={{ width: `${foundingClaimPct}%` }}
                  />
                </div>
              </div>

              <button
                onClick={() => openPlan('founding-500')}
                data-testid="join-founding-btn-pricing"
                disabled={!foundingStatus.available}
                className="mt-10 bg-ink text-paper px-10 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {foundingStatus.loading
                  ? 'CHECKING FOUNDING ACCESS'
                  : foundingStatus.available
                    ? 'BECOME A FOUNDING MEMBER'
                    : 'FOUNDING 500 COMPLETE'}
              </button>
            </Reveal>

            <Reveal delay={0.08} className="bg-paper p-8 md:p-12">
              <p className="text-[11px] tracking-[0.3em] text-smoke mb-3">
                CLUB MEMBERSHIP
              </p>

              <p className="font-display font-extrabold uppercase tracking-tight text-3xl md:text-4xl">
                NALAYAK CLUB
              </p>

              <p className="mt-2 text-sm text-smoke max-w-sm">
                One payment. Lifetime Club access. No renewals or expiry.
              </p>

              <p className="mt-8 font-display font-black tracking-tighter text-5xl">
                {formatINR(membershipConfig.clubPrice)}
              </p>

              <p className="mt-1 text-[11px] tracking-[0.25em]">
                ONE-TIME — LIFETIME ACCESS
              </p>

              <button
                onClick={() => openPlan('club-yearly')}
                data-testid="join-club-btn-pricing"
                className="mt-10 bg-ink text-paper px-10 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300"
              >
                JOIN THE CLUB
              </button>
            </Reveal>
          </div>
        </section>
      )}

      <AnimatePresence>
        {paywallOpen && (
          <PaywallModal
            key="club-paywall"
            returnOrderId={cashfreeReturnOrderId}
            selectedPlan={selectedPlan}
            onClose={() => setPaywallOpen(false)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}