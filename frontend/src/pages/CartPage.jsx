import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import { Reveal } from '@/components/Reveal';
import { useStore } from '@/context/StoreContext';
import { formatINR, FREE_SHIPPING_THRESHOLD } from '@/data/storeData';
import { validateCouponApi } from '@/services/catalog';
import { useSeo } from '@/hooks/useSeo';
import { trackEvent } from '@/services/analytics';
import { WHATSAPP_SUPPORT_URL } from '@/services/support';
import { backendBaseUrl } from '@/services/backend';
import {
  createCheckoutAttempt,
  fingerprintCheckout,
  loadCashfreeSdk,
} from '@/services/cashfree';
import { validateCheckoutDetails } from '@/services/checkoutValidation';

const INDIAN_STATES_AND_UTS = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

function OrderCelebration() {
  return (
    <div className="order-celebration" aria-hidden="true">
      <svg className="order-celebration-burst" viewBox="0 0 400 400" fill="none">
        <g strokeLinecap="round" strokeWidth="3">
          <path d="M200 188V34" stroke="var(--brand-rust)" />
          <path d="M210 191L280 55" stroke="var(--brand-paper)" />
          <path d="M216 198L346 106" stroke="var(--brand-rust)" />
          <path d="M218 207L370 177" stroke="var(--brand-paper)" />
          <path d="M212 216L350 286" stroke="var(--brand-rust)" />
          <path d="M205 220L260 365" stroke="var(--brand-paper)" />
          <path d="M194 220L125 355" stroke="var(--brand-rust)" />
          <path d="M187 214L55 294" stroke="var(--brand-paper)" />
          <path d="M182 204L28 185" stroke="var(--brand-rust)" />
          <path d="M188 194L68 78" stroke="var(--brand-paper)" />
        </g>
        <path
          d="m200 150 12 33 34-10-23 27 25 25-35-6-10 34-11-34-34 10 23-28-25-24 35 5 9-32Z"
          fill="var(--brand-rust)"
        />
        <circle cx="200" cy="200" r="8" fill="var(--brand-paper)" />
        <circle cx="280" cy="55" r="5" fill="var(--brand-rust)" />
        <circle cx="55" cy="294" r="5" fill="var(--brand-rust)" />
        <circle cx="370" cy="177" r="4" fill="var(--brand-paper)" />
        <circle cx="125" cy="355" r="4" fill="var(--brand-paper)" />
      </svg>
    </div>
  );
}

export default function CartPage() {
  useSeo('Bag', 'Review your bag.');
  const { cart, cartSubtotal, updateQty, removeFromCart, clearCart } = useStore();
  const [placing, setPlacing] = useState(false);
  const [order, setOrder] = useState(() => {
    const codPreview = process.env.NODE_ENV === 'development'
      && new URLSearchParams(window.location.search).get('preview') === 'cod-success';
    return codPreview
      ? {
          id: 'DEMO-COD-001',
          trackingToken: 'preview-only-token',
          emailed: false,
          total: 2999,
          paymentMethod: 'Cash on Delivery (COD)',
          inventoryStatus: 'reserved',
        }
      : null;
  });
const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [preOrderPolicyAccepted, setPreOrderPolicyAccepted] = useState(false);
  const [checkoutAuthRequired, setCheckoutAuthRequired] = useState(false);
const [checkoutName, setCheckoutName] = useState('');
const [checkoutEmail, setCheckoutEmail] = useState('');
const [checkoutPhone, setCheckoutPhone] = useState('');
const [checkoutAddress, setCheckoutAddress] = useState('');
const [checkoutCity, setCheckoutCity] = useState('');
const [checkoutState, setCheckoutState] = useState('');
const [checkoutPincode, setCheckoutPincode] = useState('');
  const [shippingErrors, setShippingErrors] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('Cashfree');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const paymentReturnHandled = useRef(false);
  const checkoutAttemptRef = useRef(null);
  const discountAmount = appliedCoupon ? appliedCoupon.discount : 0;
  const discountedSubtotal = Math.max(0, cartSubtotal - discountAmount);
  const shipping = discountedSubtotal >= FREE_SHIPPING_THRESHOLD || discountedSubtotal === 0 ? 0 : 99;
  const finalTotal = discountedSubtotal + shipping;
  const preOrderDeposit = 499 * cart.reduce((sum, item) => sum + item.qty, 0);
  const preOrderBalance = Math.max(0, finalTotal - preOrderDeposit);

  const [shippingValidationAttempted, setShippingValidationAttempted] = useState(false);

  const updateShippingField = (field, setter, value) => {
    setter(value);
    if (shippingValidationAttempted) {
      setShippingErrors(validateCheckoutDetails({
        name: checkoutName,
        email: checkoutEmail,
        phone: checkoutPhone,
        address: checkoutAddress,
        city: checkoutCity,
        state: checkoutState,
        pincode: checkoutPincode,
        [field]: value,
      }));
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('cashfree_order_id');
    if (!orderId || paymentReturnHandled.current) return;
    paymentReturnHandled.current = true;

    let returnDetails = {};
    try {
      returnDetails = JSON.parse(
        sessionStorage.getItem(`cashfree_order_${orderId}`) || '{}'
      );
    } catch {
      returnDetails = {};
    }

    fetch(
      `${backendBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/verify-payment`,
      { method: 'POST', credentials: 'include' }
    )
      .then(async (res) => {
        if (!res.ok) throw new Error('payment_verification_failed');
        return res.json();
      })
      .then((payment) => {
        if (payment.payment_status === 'PAID') {
          setOrder({
            id: orderId,
            trackingToken: returnDetails.trackingToken || '',
            emailed: payment.emailed || returnDetails.emailed || false,
            total: returnDetails.total || 0,
            depositAmount: returnDetails.depositAmount || 499,
            balanceDue: returnDetails.balanceDue || 0,
            paymentMethod: 'Cashfree',
          });
          trackEvent('purchase', {
            transaction_id: orderId,
            currency: 'INR',
            value: returnDetails.total || 0,
            items: returnDetails.items || [],
          });
          clearCart();
          sessionStorage.removeItem(`cashfree_order_${orderId}`);
          sessionStorage.removeItem('nalayak_checkout_attempt');
          checkoutAttemptRef.current = null;
        } else {
          if (['FAILED', 'CANCELLED', 'USER_DROPPED'].includes(payment.payment_status)) {
            toast.error('Payment failed or was cancelled. No order was placed; you can try again.');
            sessionStorage.removeItem('nalayak_checkout_attempt');
            checkoutAttemptRef.current = null;
          } else if (
            payment.payment_status === 'PENDING' &&
            ['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(payment.payment_attempt_status)
          ) {
            toast.error(
              'That payment attempt did not complete, but its Cashfree order is still active. Retry checkout to reuse it; do not start a separate order.'
            );
          } else if (payment.payment_status === 'REVIEW_REQUIRED') {
            toast.error('Payment needs manual confirmation. Contact support and do not pay again.');
          } else {
            toast.error('Payment is not confirmed yet. Check your orders shortly.');
          }
          sessionStorage.removeItem(`cashfree_order_${orderId}`);
        }
      })
      .catch(() => {
        toast.error('We could not verify this payment. Please contact support before trying again.');
      })
      .finally(() => {
        params.delete('cashfree_order_id');
        const query = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
        );
      });
  }, [clearCart]);

  const checkout = async () => {
  if (!checkoutOpen) {
    trackEvent('begin_checkout', {
      currency: 'INR',
      value: finalTotal,
      items: cart.map((item) => ({
        item_id: item.id || item.slug,
        item_name: item.name,
        item_variant: [item.size, item.color].filter(Boolean).join(' / '),
        price: item.price,
        quantity: item.qty,
      })),
    });
    let user = null;

    try {
      user = JSON.parse(
        localStorage.getItem('nalayak_user') || 'null'
      );
    } catch {
      /* ignore */
    }

   setCheckoutName(user?.name || '');
setCheckoutEmail(user?.email || '');
setCheckoutPhone(user?.phone || '');
setCheckoutAddress(user?.shipping_address || '');
setShippingErrors({});
setShippingValidationAttempted(false);
setPreOrderPolicyAccepted(false);
setCheckoutOpen(true);
return;
  }

  if (!preOrderPolicyAccepted) {
    toast.error('Please review and accept the pre-order terms before continuing.');
    return;
  }

  setShippingValidationAttempted(true);
  const validationErrors = validateCheckoutDetails({
    name: checkoutName,
    email: checkoutEmail,
    phone: checkoutPhone,
    address: checkoutAddress,
    city: checkoutCity,
    state: checkoutState,
    pincode: checkoutPincode,
  });
  setShippingErrors(validationErrors);
  if (Object.keys(validationErrors).length) {
    const firstInvalidField = Object.keys(validationErrors)[0];
    document.getElementById(`checkout-${firstInvalidField}`)?.focus();
    toast.error('Check the highlighted delivery details.');
    return;
  }
  setShippingErrors({});
  setPlacing(true);

  try {
    if (paymentMethod === 'Cashfree') {
      await loadCashfreeSdk();
    }
    const checkoutPayload = {
      payment_method: paymentMethod,
      email: checkoutEmail.trim(),
      name: checkoutName.trim(),
      phone: checkoutPhone.trim(),
      shipping_address: checkoutAddress.trim(),
      shipping_city: checkoutCity.trim(),
      shipping_state: checkoutState.trim(),
      shipping_pincode: checkoutPincode.trim(),
      items: cart.map((i) => ({
        slug: i.slug,
        name: i.name,
        size: i.size,
        color: i.color,
        qty: i.qty,
        price: i.price,
      })),
      subtotal: cartSubtotal,
      shipping,
      total: finalTotal,
      discount_code: appliedCoupon ? appliedCoupon.code : null,
    };
    const checkoutSignature = await fingerprintCheckout(checkoutPayload);
    let checkoutAttempt = checkoutAttemptRef.current;
    if (!checkoutAttempt) {
      try {
        checkoutAttempt = JSON.parse(
          sessionStorage.getItem('nalayak_checkout_attempt') || 'null'
        );
      } catch {
        checkoutAttempt = null;
      }
    }
    if (!checkoutAttempt || checkoutAttempt.signature !== checkoutSignature) {
      checkoutAttempt = {
        ...createCheckoutAttempt(),
        signature: checkoutSignature,
      };
    }
    checkoutAttemptRef.current = checkoutAttempt;
    sessionStorage.setItem(
      'nalayak_checkout_attempt',
      JSON.stringify(checkoutAttempt)
    );

    const res = await fetch(
      `${backendBaseUrl()}/api/orders`,
     {
  method: 'POST',
  credentials: 'include',
  headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...checkoutPayload,
          checkout_attempt_id: checkoutAttempt.id,
          tracking_token: checkoutAttempt.trackingToken,
        }),
      }
    );

    if (res.status === 401) {
      setCheckoutAuthRequired(true);
      throw new Error('checkout_requires_sign_in');
    }

    if (!res.ok) {
      throw new Error('order_failed');
    }

    setCheckoutAuthRequired(false);
    const data = await res.json();
    if (paymentMethod === 'Cash on Delivery (COD)') {
      setOrder({
        id: data.orderId,
        trackingToken: data.trackingToken,
        emailed: data.emailed,
        total: data.total || finalTotal,
        depositAmount: data.depositAmount || preOrderDeposit,
        balanceDue: data.balanceDue || preOrderBalance,
        paymentMethod,
        inventoryStatus: data.inventoryStatus,
      });
      trackEvent('purchase', {
        transaction_id: data.orderId,
        currency: 'INR',
        value: data.total || finalTotal,
        items: cart.map((item) => ({
          item_id: item.id || item.slug,
          item_name: item.name,
          item_variant: [item.size, item.color].filter(Boolean).join(' / '),
          price: item.price,
          quantity: item.qty,
        })),
      });
      clearCart();
      sessionStorage.removeItem('nalayak_checkout_attempt');
      checkoutAttemptRef.current = null;
      setCheckoutOpen(false);
      return;
    }
    if (!window.Cashfree || !data.paymentSessionId) {
      throw new Error('cashfree_sdk_unavailable');
    }
    sessionStorage.setItem(
      `cashfree_order_${data.orderId}`,
      JSON.stringify({
        trackingToken: data.trackingToken,
        emailed: data.emailed,
        total: data.total || finalTotal,
        depositAmount: data.depositAmount || preOrderDeposit,
        balanceDue: data.balanceDue || preOrderBalance,
        items: cart.map((item) => ({
          item_id: item.id || item.slug,
          item_name: item.name,
          item_variant: [item.size, item.color].filter(Boolean).join(' / '),
          price: item.price,
          quantity: item.qty,
        })),
      })
    );
    const cashfree = window.Cashfree({ mode: data.paymentEnvironment });
    await cashfree.checkout({
      paymentSessionId: data.paymentSessionId,
      redirectTarget: '_self',
    });
    setCheckoutOpen(false);
  } catch (error) {
    console.error(`${paymentMethod} checkout failed:`, error);
    if (error?.message === 'checkout_requires_sign_in') {
      toast.error(
        'Sign in before placing your order.',
        { description: 'Your bag is saved. Sign in with email OTP, then return here and retry.' }
      );
    } else {
      toast.error(
        paymentMethod === 'Cash on Delivery (COD)'
          ? 'Could not place your COD order. Please try again.'
          : error?.message?.includes('Cashfree SDK')
          ? 'Cashfree checkout is unavailable right now. Please try again shortly.'
          : 'Payment could not be started. Please try again.'
      );
    }
  } finally {
    setPlacing(false);
  }
};

  if (order) {
    return (
      <main className="relative isolate max-w-[900px] mx-auto overflow-hidden px-4 py-32 text-center md:px-8 md:py-40" data-testid="order-success">
        <OrderCelebration />
        <div className="relative z-10">
          <p className="text-[11px] tracking-[0.35em] text-smoke mb-4">ORDER {order.id}</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-[12vw] md:text-[6vw]">
            GOOD CHOICE.
          </h1>
          <p className="mt-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-rust">
            Thanks for being NALAYAK.
          </p>
          <p className="mt-4 text-smoke text-sm md:text-base max-w-md mx-auto">
            {order.paymentMethod === 'Cash on Delivery (COD)'
              ? order.inventoryStatus === 'review_required'
                ? `We received your Cash on Delivery order and are confirming stock availability.${order.emailed ? ' Details sent to your email.' : ''}`
                : `Order confirmed with Cash on Delivery. Please pay ₹${order.total.toLocaleString('en-IN')} when it arrives.${order.emailed ? ' Confirmation sent to your email.' : ''}`
              : order.emailed
                ? 'Payment confirmed and receipt sent to your email. We are preparing your order.'
                : 'Payment confirmed. We are preparing your order.'}
          </p>
          {order.paymentMethod === 'Cashfree' ? (
            <>
              <p className="mt-2 text-sm font-semibold">Paid today — ₹{(order.depositAmount || 499).toLocaleString('en-IN')}</p>
              <p className="mt-1 text-sm text-smoke">Balance due before dispatch — ₹{(order.balanceDue || 0).toLocaleString('en-IN')}</p>
              <p className="mt-1 text-xs text-smoke">Order total — ₹{order.total.toLocaleString('en-IN')}</p>
            </>
          ) : (
            <p className="mt-2 text-sm font-semibold">Total — ₹{order.total.toLocaleString('en-IN')}</p>
          )}
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link
  to={`/track/${order.id}?token=${encodeURIComponent(order.trackingToken)}`}
  data-testid="order-track-btn"
  className="bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors"
>
  TRACK YOUR ORDER
</Link>
            <Link to="/new-arrivals" data-testid="order-continue-btn" className="border border-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors">
              CONTINUE SHOPPING
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 md:px-8 max-w-[1200px] mx-auto py-10 md:py-16" data-testid="cart-page">
      <Reveal y={16}>
        <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">REVIEW THE DAMAGE</p>
        <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-5xl md:text-7xl">YOUR BAG</h1>
      </Reveal>

      {cart.length === 0 ? (
        <div className="py-24 text-center" data-testid="cart-page-empty">
          <p className="font-display font-extrabold uppercase tracking-tight text-3xl">EMPTY.</p>
          <p className="mt-3 text-smoke text-sm">Nothing in here. Very disciplined. Very unlike you.</p>
          <Link to="/new-arrivals" data-testid="cart-page-shop-btn" className="inline-block mt-8 bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors">
            SHOP NEW ARRIVALS
          </Link>
        </div>
      ) : (
        <div className="mt-12 grid lg:grid-cols-[1fr_360px] gap-12">
          <div className="divide-y divide-line border-y border-line">
            {cart.map((item) => (
              <div key={item.key} className="py-5 flex gap-5" data-testid={`cart-page-item-${item.key}`}>
                <Link to={`/product/${item.slug}`} className="h-32 w-24 bg-white border border-line overflow-hidden shrink-0">
                  <SafeImg id={item.image} w={300} alt={item.name} className="h-full w-full object-cover" />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-3">
                    <Link to={`/product/${item.slug}`} className="text-sm font-medium leading-snug hover:text-smoke transition-colors">
                      {item.name}
                    </Link>
                    <button data-testid={`cart-page-remove-${item.key}`} onClick={() => removeFromCart(item.key)} aria-label="Remove item" className="text-smoke hover:text-ink transition-colors">
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                  <p className="text-[11px] text-smoke mt-1 tracking-wide">{item.color} / {item.size}</p>
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center border border-ink">
                      <button data-testid={`cart-page-dec-${item.key}`} onClick={() => updateQty(item.key, -1)} className="px-3 py-1.5 hover:bg-ink hover:text-paper transition-colors" aria-label="Decrease quantity">
                        <Minus size={12} />
                      </button>
                      <span className="px-4 text-[13px] font-medium">{item.qty}</span>
                      <button data-testid={`cart-page-inc-${item.key}`} onClick={() => updateQty(item.key, 1)} className="px-3 py-1.5 hover:bg-ink hover:text-paper transition-colors" aria-label="Increase quantity">
                        <Plus size={12} />
                      </button>
                    </div>
                    <span className="text-sm font-semibold">{formatINR(item.price * item.qty)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:sticky lg:top-28 self-start border border-ink p-6" data-testid="order-summary">
            <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl">SUMMARY</h2>
            <div className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-smoke">Subtotal</span>
                <span className="font-medium" data-testid="summary-subtotal">{formatINR(cartSubtotal)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-rust font-medium">
                  <span>Promo ({appliedCoupon.code})</span>
                  <span>-{formatINR(appliedCoupon.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-smoke">Shipping</span>
                <span className="font-medium">{shipping === 0 ? 'FREE' : formatINR(shipping)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-line text-base font-semibold">
                <span>Total</span>
                <span data-testid="summary-total">{formatINR(finalTotal)}</span>
              </div>
              {paymentMethod === 'Cashfree' && (
                <>
                  <div className="flex justify-between rounded-lg bg-[#F4F2EE] px-3 py-2 text-sm font-semibold text-ink">
                    <span>Pay today</span>
                    <span>{formatINR(preOrderDeposit)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-smoke">Balance due before dispatch</span>
                    <span className="font-medium">{formatINR(preOrderBalance)}</span>
                  </div>
                </>
              )}
            </div>
            <div className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-smoke" data-testid="cart-preorder-notice">
              <p className="font-semibold text-ink">PRE-ORDER · MADE TO ORDER</p>
              <p className="mt-1">30-piece batch per design. Allow 29-34 total days: 14 days for the batch to fill, plus 15-20 days for production and delivery after production starts. If the batch does not fill within 14 days of your order, you receive a full refund.{' '}
                <Link to="/pre-order-policy" data-testid="cart-preorder-policy-link" className="font-medium text-rust underline underline-offset-4">Read the Pre-Order Policy</Link>
              </p>
            </div>

            {/* Promo Code Input */}
            <div className="mt-4 pt-3 border-t border-line">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="PROMO CODE"
                  className="w-full border border-line px-3 py-2 text-xs font-mono tracking-widest outline-none uppercase"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!couponInput.trim()) return;
                    const res = await validateCouponApi(couponInput, cartSubtotal);
                    if (res.valid) {
                      setAppliedCoupon({ code: res.code, discount: res.discount });
                      toast.success(res.message);
                    } else {
                      toast.error(res.message || 'Invalid coupon code');
                    }
                  }}
                  className="px-3 py-2 bg-ink text-paper text-xs font-mono font-medium hover:bg-ink/85 transition-colors"
                >
                  APPLY
                </button>
              </div>
            </div>
            {checkoutOpen && (
              <section
                id="checkout-shipping-details"
                aria-labelledby="checkout-shipping-heading"
                className="mt-6 border border-line bg-ink/[0.03] p-4 sm:p-5"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-smoke">SHIPPING · STEP 1</p>
                    <h3 id="checkout-shipping-heading" className="mt-1 font-display text-xl font-extrabold uppercase tracking-tight">
                      Delivery details
                    </h3>
                  </div>
                  <span className="mt-1 text-[11px] font-medium text-smoke">India</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label htmlFor="checkout-name" className="block text-xs font-semibold tracking-wide">
                    Full name
                    <input
                      id="checkout-name"
                      type="text"
                      value={checkoutName}
                      onChange={(e) => updateShippingField('name', setCheckoutName, e.target.value)}
                      autoComplete="name"
                      minLength={2}
                      maxLength={100}
                      required
                      aria-invalid={Boolean(shippingErrors.name)}
                      aria-describedby={shippingErrors.name ? 'checkout-name-error' : undefined}
                      placeholder="Name on the order"
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.name ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.name && <span id="checkout-name-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.name}</span>}
                  </label>

                  <label htmlFor="checkout-email" className="block text-xs font-semibold tracking-wide">
                    Email address
                    <input
                      id="checkout-email"
                      type="email"
                      value={checkoutEmail}
                      onChange={(e) => updateShippingField('email', setCheckoutEmail, e.target.value)}
                      autoComplete="email"
                      maxLength={254}
                      required
                      aria-invalid={Boolean(shippingErrors.email)}
                      aria-describedby={shippingErrors.email ? 'checkout-email-error' : undefined}
                      placeholder="you@example.com"
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.email ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.email && <span id="checkout-email-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.email}</span>}
                  </label>

                  <label htmlFor="checkout-phone" className="block text-xs font-semibold tracking-wide sm:col-span-2">
                    Mobile number
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={checkoutPhone}
                      onChange={(e) => updateShippingField('phone', setCheckoutPhone, e.target.value)}
                      autoComplete="tel"
                      inputMode="tel"
                      maxLength={20}
                      required
                      aria-invalid={Boolean(shippingErrors.phone)}
                      aria-describedby={shippingErrors.phone ? 'checkout-phone-error' : undefined}
                      placeholder="Your phone number"
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.phone ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.phone && <span id="checkout-phone-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.phone}</span>}
                  </label>

                  <label htmlFor="checkout-address" className="block text-xs font-semibold tracking-wide sm:col-span-2">
                    Street address
                    <textarea
                      id="checkout-address"
                      value={checkoutAddress}
                      onChange={(e) => updateShippingField('address', setCheckoutAddress, e.target.value)}
                      rows={3}
                      autoComplete="street-address"
                      minLength={8}
                      maxLength={250}
                      required
                      aria-invalid={Boolean(shippingErrors.address)}
                      aria-describedby={shippingErrors.address ? 'checkout-address-error' : undefined}
                      placeholder="House / flat, street, area"
                      className={`mt-1.5 min-h-24 w-full resize-y border ${shippingErrors.address ? 'border-red-600' : 'border-line'} bg-paper px-3 py-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.address && <span id="checkout-address-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.address}</span>}
                  </label>

                  <label htmlFor="checkout-city" className="block text-xs font-semibold tracking-wide">
                    City
                    <input
                      id="checkout-city"
                      type="text"
                      value={checkoutCity}
                      onChange={(e) => updateShippingField('city', setCheckoutCity, e.target.value)}
                      autoComplete="address-level2"
                      minLength={2}
                      maxLength={80}
                      required
                      aria-invalid={Boolean(shippingErrors.city)}
                      aria-describedby={shippingErrors.city ? 'checkout-city-error' : undefined}
                      placeholder="City"
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.city ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.city && <span id="checkout-city-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.city}</span>}
                  </label>

                  <label htmlFor="checkout-state" className="block text-xs font-semibold tracking-wide">
                    State
                    <select
                      id="checkout-state"
                      value={checkoutState}
                      onChange={(e) => updateShippingField('state', setCheckoutState, e.target.value)}
                      required
                      aria-invalid={Boolean(shippingErrors.state)}
                      aria-describedby={shippingErrors.state ? 'checkout-state-error' : undefined}
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.state ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    >
                      <option value="">Select state or union territory</option>
                      {INDIAN_STATES_AND_UTS.map((state) => <option key={state} value={state}>{state}</option>)}
                    </select>
                    {shippingErrors.state && <span id="checkout-state-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.state}</span>}
                  </label>

                  <label htmlFor="checkout-pincode" className="block text-xs font-semibold tracking-wide sm:col-span-2">
                    6-digit PIN code
                    <input
                      id="checkout-pincode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      pattern="[1-9][0-9]{5}"
                      required
                      value={checkoutPincode}
                      onChange={(e) => updateShippingField('pincode', setCheckoutPincode, e.target.value.replace(/\D/g, '').slice(0, 6))}
                      autoComplete="postal-code"
                      aria-invalid={Boolean(shippingErrors.pincode)}
                      aria-describedby={shippingErrors.pincode ? 'checkout-pincode-error' : undefined}
                      placeholder="e.g. 700001"
                      className={`mt-1.5 min-h-12 w-full border ${shippingErrors.pincode ? 'border-red-600' : 'border-line'} bg-paper px-3 text-base text-ink outline-none placeholder:text-smoke focus:border-rust focus:ring-2 focus:ring-rust/25`}
                    />
                    {shippingErrors.pincode && <span id="checkout-pincode-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{shippingErrors.pincode}</span>}
                  </label>
                </div>

                <a
                  href={WHATSAPP_SUPPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-rust underline underline-offset-4"
                >
                  Need help? Message us on WhatsApp
                </a>

                <fieldset className="mt-5 border-t border-line pt-4">
                  <legend className="text-xs font-semibold tracking-wide">Payment method</legend>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 border border-line bg-paper px-3 py-2 text-sm">
                      <input
                        type="radio"
                        name="checkout-payment-method"
                        value="Cashfree"
                        checked={paymentMethod === 'Cashfree'}
                        onChange={() => setPaymentMethod('Cashfree')}
                      />
                      <span>
                        <span className="block font-semibold">Pay online</span>
                        <span className="text-xs text-smoke">Secure payment by Cashfree</span>
                      </span>
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 border border-line bg-paper px-3 py-2 text-sm">
                      <input
                        type="radio"
                        name="checkout-payment-method"
                        value="Cash on Delivery (COD)"
                        checked={paymentMethod === 'Cash on Delivery (COD)'}
                        onChange={() => setPaymentMethod('Cash on Delivery (COD)')}
                      />
                      <span>
                        <span className="block font-semibold">Cash on Delivery</span>
                        <span className="text-xs text-smoke">Pay in cash when your order arrives</span>
                      </span>
                    </label>
                  </div>
                </fieldset>
              </section>
            )}
            {checkoutOpen && (
              <label className="mt-5 flex items-start gap-3 text-xs leading-relaxed text-smoke" data-testid="checkout-preorder-consent">
                <input
                  type="checkbox"
                  checked={preOrderPolicyAccepted}
                  onChange={(event) => setPreOrderPolicyAccepted(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                  data-testid="checkout-preorder-consent-checkbox"
                />
                <span>
                  I understand this is a pre-order and have read the delivery, batch and refund terms in the{' '}
                  <Link to="/pre-order-policy" target="_blank" rel="noopener noreferrer" className="font-medium text-rust underline underline-offset-4">Pre-Order Policy</Link>.
                </span>
              </label>
            )}
            {checkoutAuthRequired && (
              <p
                role="alert"
                className="mt-4 border border-rust/40 bg-rust/5 p-3 text-xs leading-relaxed text-ink"
                data-testid="checkout-auth-required"
              >
                A NALAYAK account is required to place an order.{' '}
                <Link
                  to="/account"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-rust underline underline-offset-4"
                >
                  Sign in with email OTP
                </Link>{' '}
                in a new tab, then return here and retry. Your bag and delivery details will stay open.
              </p>
            )}
            <button
              type="button"
              data-testid="summary-checkout-btn"
              disabled={placing}
              onClick={checkout}
              aria-expanded={checkoutOpen}
              aria-controls="checkout-shipping-details"
              aria-busy={placing}
              className="mt-6 flex min-h-12 w-full items-center justify-center bg-ink px-4 py-4 text-[12px] tracking-[0.2em] font-semibold text-paper hover:bg-ink/85 transition-colors duration-300 disabled:opacity-50"
            >
              {placing
                ? paymentMethod === 'Cash on Delivery (COD)' ? 'PLACING YOUR ORDER' : 'CONNECTING TO CASHFREE'
                : checkoutOpen
                  ? paymentMethod === 'Cash on Delivery (COD)'
                    ? `PLACE COD ORDER · ${formatINR(finalTotal)}`
                    : `PRE-ORDER · PAY ₹${preOrderDeposit.toLocaleString('en-IN')}`
                  : 'ENTER SHIPPING DETAILS'}
            </button>
            <p className="mt-3 text-xs text-smoke text-center tracking-wide">
              {paymentMethod === 'Cash on Delivery (COD)'
                ? 'Pay cash to the courier when your order is delivered.'
                : 'Secure payments powered by Cashfree.'}
            </p>
            <Link to="/new-arrivals" data-testid="summary-continue-btn" className="block mt-4 text-center text-[11px] tracking-[0.25em] text-smoke hover:text-ink transition-colors">
              CONTINUE SHOPPING
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
}
