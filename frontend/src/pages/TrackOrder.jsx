import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import SafeImg from '@/components/SafeImg';
import { Reveal } from '@/components/Reveal';
import { formatINR } from '@/data/storeData';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';

const STEPS = ['PLACED', 'SHIPPED', 'DELIVERED'];
const SHIPPING_STATUS_LABELS = {
  ready: 'Ready for fulfillment',
  creating: 'Creating shipment',
  shipment_created: 'Shipment created',
  shipment_failed: 'Shipment could not be created',
  awb_assigned: 'Waybill generated',
  pickup_scheduled: 'Pickup scheduled',
  picked_up: 'Picked up by courier',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  return_to_origin: 'Returning to sender',
  cancelled: 'Shipment cancelled',
};

function shippingStatusLabel(status) {
  return SHIPPING_STATUS_LABELS[status] || status?.replace(/_/g, ' ') || '';
}

function FitUpload({ order, trackingToken }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [state, setState] = useState('idle');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!preview) return undefined;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = (f) => {
    setError('');
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)) {
      setFile(null);
      setPreview(null);
      setError('Choose a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      setFile(null);
      setPreview(null);
      setError('Your photo must be 8 MB or smaller.');
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const submit = async () => {
    if (!file || !consent || !trackingToken) return;
    setState('uploading');
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('order_id', order.order_id);
      fd.append('token', trackingToken);
      fd.append('consent', 'true');
      const res = await fetch(
        `${backendBaseUrl()}/api/irl/upload`,
        { method: 'POST', body: fd }
      );
      if (!res.ok) {
        let detail = '';
        try {
          const response = await res.json();
          detail = response.detail || '';
        } catch {
          detail = '';
        }
        const messages = {
          consent_required: 'Please confirm your permission before sending the photo.',
          file_too_large: 'Your photo must be 8 MB or smaller.',
          invalid_image: 'That file could not be verified as a supported image.',
          order_not_found: 'We could not verify this order. Open the secure tracking link from your order email.',
          order_not_delivered: 'Photo uploads are available after your order is delivered.',
        };
        throw new Error(messages[detail] || 'We could not send your photo. Please try again.');
      }
      setState('done');
    } catch (uploadError) {
      setState('idle');
      setError(uploadError.message || 'We could not send your photo. Please try again.');
    }
  };

  if (state === 'done') {
    return (
      <div className="mt-14 border border-ink p-8 md:p-10 text-center" data-testid="fit-upload-done">
        <p className="font-display font-extrabold uppercase tracking-tight text-2xl">RECEIVED.</p>
        <p className="mt-2 text-smoke text-sm">We feature the good ones in NALAYAK IRL. No pressure.</p>
      </div>
    );
  }

  return (
    <div className="mt-14 border border-line p-6 md:p-10" data-testid="fit-upload">
      <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">DELIVERED. NOW SHOW US.</p>
      <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl">SHARE YOUR FIT</h2>
      <p className="mt-2 text-sm text-smoke max-w-md">Upload a fit pic. The good ones land in NALAYAK IRL on the homepage.</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <label
          className="border border-dashed border-smoke/60 px-6 py-8 text-center cursor-pointer hover:border-ink transition-colors text-[11px] tracking-[0.25em] font-medium"
          data-testid="fit-upload-dropzone"
        >
          {preview ? 'SWAP PHOTO' : 'CHOOSE PHOTO'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            data-testid="fit-upload-input"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        {preview && (
          <img src={preview} alt="Fit pic preview" className="h-32 w-24 object-cover border border-line" data-testid="fit-upload-preview" />
        )}
        {file && (
          <button
            onClick={submit}
            disabled={state === 'uploading' || !consent}
            data-testid="fit-upload-submit"
            className="bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {state === 'uploading' ? 'UPLOADING' : 'SEND IT'}
          </button>
        )}
      </div>
      {file && (
        <label className="mt-5 flex items-start gap-3 text-xs text-smoke cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            data-testid="fit-upload-consent"
            className="mt-0.5 accent-ink"
          />
          <span>
            I confirm I have permission to share this photo and allow NALAYAK to feature it publicly if approved.
          </span>
        </label>
      )}
      {error && <p className="mt-4 text-sm text-red-600" role="alert" data-testid="fit-upload-error">{error}</p>}
    </div>
  );
}

export function Timeline({ order }) {
  const idx = Math.max(0, STEPS.indexOf((order.status || 'placed').toUpperCase()));
  const stamps = {
    PLACED: order.created_at,
    SHIPPED: order.shipped_at,
    DELIVERED: order.delivered_at,
  };
  return (
    <div className="mt-12" data-testid="order-timeline">
      <div className="flex items-center">
        {STEPS.map((step, i) => (
          <div key={step} className="flex items-center flex-1 last:flex-none">
            <div className={`h-3 w-3 border ${i <= idx ? 'bg-ink border-ink' : 'border-smoke bg-paper'}`} />
            {i < STEPS.length - 1 && (
              <div className="flex-1 h-px bg-line relative">
                <div
                  className="absolute inset-y-0 left-0 bg-ink transition-all duration-700"
                  style={{ width: i < idx ? '100%' : '0%' }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3">
        {STEPS.map((step, i) => (
          <div key={step} className={i === 1 ? 'text-center' : i === 2 ? 'text-right' : ''}>
            <p className={`text-[11px] tracking-[0.25em] font-medium ${i <= idx ? 'text-ink' : 'text-smoke/60'}`}>{step}</p>
            <p className="text-[10px] text-smoke mt-1 tracking-wide">
              {stamps[step]
                ? new Date(stamps[step]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }).toUpperCase()
                : i === idx + 1 ? 'NEXT' : '—'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TrackOrder() {
  useSeo('Track Order', 'Track your Nalayak order.');
  const { orderId } = useParams();
  const searchParams = new URLSearchParams(window.location.search);
  const trackingToken = searchParams.get('token');
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [order, setOrder] = useState(undefined);

  useEffect(() => {
    if (!orderId) return;
    setOrder(undefined);
    const backendUrl = backendBaseUrl();
    const query = trackingToken ? `?token=${encodeURIComponent(trackingToken)}` : '';
    fetch(`${backendUrl}/api/orders/${encodeURIComponent(orderId.trim().toUpperCase())}${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setOrder)
      .catch(() => setOrder(null));
  }, [orderId, trackingToken]);

  if (!orderId) {
    return (
      <main className="px-4 md:px-8 max-w-[560px] mx-auto py-16 md:py-28" data-testid="track-lookup">
        <Reveal y={16}>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">ORDERS</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-5xl md:text-6xl">TRACK ORDER</h1>
          <p className="mt-3 text-smoke text-sm">Your order number is in your receipt email. Starts with NLO-.</p>
          <form
            className="mt-10 flex"
            onSubmit={(e) => {
              e.preventDefault();
              if (input.trim()) navigate(`/track/${input.trim().toUpperCase()}`);
            }}
            data-testid="track-form"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="NLO-0000"
              aria-label="Order number"
              data-testid="track-input"
              className="flex-1 border border-ink bg-transparent px-5 py-4 text-sm tracking-[0.15em] uppercase placeholder:text-smoke/70 focus:outline-none focus:ring-1 focus:ring-ink"
            />
            <button type="submit" data-testid="track-submit-btn" className="bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium border border-ink border-l-0 hover:bg-ink/85 transition-colors">
              TRACK
            </button>
          </form>
        </Reveal>
      </main>
    );
  }

  if (order === undefined) {
    return (
      <main className="px-4 md:px-8 py-32 text-center">
        <p className="text-[11px] tracking-[0.35em] text-smoke animate-pulse">LOCATING YOUR ORDER</p>
      </main>
    );
  }

  if (order === null) {
    return (
      <main className="px-4 md:px-8 py-32 text-center" data-testid="track-not-found">
        <p className="font-display font-extrabold uppercase tracking-tight text-4xl">NO SUCH ORDER.</p>
        <p className="mt-3 text-smoke text-sm">Check the number in your receipt email. Typos happen to the best of us.</p>
        <Link to="/track" data-testid="track-again-btn" className="inline-block mt-8 border border-ink px-8 py-4 text-[11px] tracking-[0.3em] hover:bg-ink hover:text-paper transition-colors">
          TRY AGAIN
        </Link>
      </main>
    );
  }

  const shippingStatus = (order.shipping_status || '').toLowerCase();
  const isMoving = ['picked_up', 'in_transit', 'out_for_delivery'].includes(shippingStatus)
    || (order.status || '').toLowerCase() === 'shipped';
  const isDelivered = (order.status || '').toLowerCase() === 'delivered'
    || shippingStatus === 'delivered';

  return (
    <main className="px-4 md:px-8 max-w-[900px] mx-auto py-12 md:py-20" data-testid="track-page">
      <Reveal y={16}>
        <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">ORDER {order.order_id}</p>
        <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-5xl md:text-6xl">
          {isDelivered ? "IT'S THERE." : isMoving ? "IT'S MOVING." : 'IN THE STUDIO.'}
        </h1>
        <p className="mt-3 text-smoke text-sm">
          Placed {new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </Reveal>

      <Timeline order={order} />

      {order.tracking_awb && (
        <div className="mt-8 p-4 bg-white border border-line flex flex-wrap items-center justify-between gap-4" data-testid="tracking-awb-card">
          <div>
            <p className="text-[10px] font-mono tracking-widest text-smoke uppercase">COURIER PARTNER & WAYBILL</p>
            <p className="font-semibold text-sm mt-0.5">{order.tracking_partner || 'Delhivery Express'} · AWB: {order.tracking_awb}</p>
          </div>
          {order.tracking_url && (
            <a
              href={order.tracking_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 bg-ink text-paper px-4 py-2 text-[10px] tracking-widest font-mono uppercase hover:bg-ink/80 transition-colors"
            >
              TRACK ON CARRIER PORTAL ↗
            </a>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-xs font-mono text-smoke">
        <span>PAYMENT: {order.payment_method || 'Cashfree'}</span>
        <span className="px-2 py-0.5 border border-line text-ink font-bold">{(order.payment_status || 'UNVERIFIED').toUpperCase()}</span>
      </div>
      {order.shipping_status && (
        <p className="mt-2 text-xs font-mono text-smoke">
          SHIPPING: {shippingStatusLabel(shippingStatus).toUpperCase()}
          {order.shipping_updated_at && (
            <span className="ml-2">
              · UPDATED {new Date(order.shipping_updated_at).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }).toUpperCase()}
            </span>
          )}
        </p>
      )}

      {(order.status || '').toLowerCase() === 'delivered' && trackingToken && (
        <FitUpload order={order} trackingToken={trackingToken} />
      )}
      {(order.status || '').toLowerCase() === 'delivered' && !trackingToken && (
        <p className="mt-14 border border-line p-6 text-sm text-smoke" data-testid="fit-upload-secure-link">
          To share a fit photo, open the secure tracking link from your order confirmation email.
        </p>
      )}

      <div className="mt-14 divide-y divide-line border-y border-line" data-testid="track-items">
        {order.items.map((i, n) => (
          <div key={n} className="py-4 flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{i.name}</p>
              <p className="text-[11px] text-smoke mt-1 tracking-wide">{i.color} / {i.size} × {i.qty}</p>
            </div>
            <span className="text-sm font-semibold">{formatINR(i.price * i.qty)}</span>
          </div>
        ))}
        <div className="py-4 flex justify-between text-sm">
          <span className="text-smoke">Shipping</span>
          <span className="font-medium">{order.shipping === 0 ? 'FREE' : formatINR(order.shipping)}</span>
        </div>
        <div className="py-4 flex justify-between font-semibold">
          <span>Total</span>
          <span data-testid="track-total">{formatINR(order.total)}</span>
        </div>
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/account" data-testid="track-account-link" className="border border-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors">
          VIEW YOUR ACCOUNT
        </Link>
        <Link to="/new-arrivals" className="px-8 py-4 text-[11px] tracking-[0.3em] font-medium text-smoke hover:text-ink transition-colors">
          KEEP SHOPPING
        </Link>
      </div>
    </main>
  );
}
