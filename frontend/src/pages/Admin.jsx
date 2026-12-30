// ═════════════════════════════════════════════════════════════════════════
// NALAYAK ADMIN STUDIO — COMPLETE SHOPIFY-STYLE E-COMMERCE MANAGEMENT
// Products, Variants, Inventory, Collections, Discounts, Orders, CMS & Security
// ═════════════════════════════════════════════════════════════════════════

import { useEffect, useState, useMemo } from 'react';
import { toast } from 'sonner';
import { Reveal } from '@/components/Reveal';
import { refreshCatalog, markProductArchivedLocally, markCategoryDeletedLocally, unmarkCategoryDeletedLocally } from '@/services/catalog';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';
import {
  formatAdminDateTime,
  isInAdminDateRange,
  maskCustomerEmail,
  maskCustomerPhone,
  sortCustomersByJoinedDate,
} from '@/services/adminCustomerDisplay';
import AdminCommunity from '@/components/AdminCommunity';
import {
  LayoutDashboard,
  LayoutGrid,
  ShoppingBag,
  Boxes,
  Layers,
  Tag,
  PackageCheck,
  Paintbrush,
  History,
  AlertTriangle,
  Plus,
  Search,
  Copy,
  Trash2,
  Archive,
  RotateCcw,
  Edit3,
  ExternalLink,
  RefreshCw,
  LogOut,
  Upload,
  X,
  CheckCircle2,
  Users,
  Truck,
  CreditCard,
  Camera,
  Check,
  Eye,
  ShieldCheck,
  ArrowUpRight,
  Lock,
  MessageSquareQuote,
} from 'lucide-react';

const API = () => backendBaseUrl();

async function adminFetch(path, key, options = {}) {
  const token = key || localStorage.getItem('nalayak_admin_session') || '';
  const res = await fetch(`${API()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Session': token,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    window.dispatchEvent(new Event('nalayak-admin-session-expired'));
    throw new Error('unauthorized');
  }
  if (!res.ok) {
    let detail = 'failed';
    try {
      const body = await res.json();
      if (typeof body.detail === 'string') detail = body.detail;
    } catch {
      // Keep the HTTP failure visible even when the response is not JSON.
    }
    throw new Error(detail);
  }
  return res.json();
}

function canCreateShiprocketShipment(order) {
  if (order?.payment_method === 'Cashfree') {
    return order.payment_status === 'PAID';
  }
  return (
    order?.payment_method === 'Cash on Delivery (COD)' &&
    ['PENDING', 'PAID'].includes(order.payment_status) &&
    order.inventory_status === 'reserved'
  );
}

function AdminIrlImage({ item, adminSession }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl;
    let cancelled = false;
    setSrc('');
    setFailed(false);

    fetch(`${API()}/api/admin/irl-file/${encodeURIComponent(item.id)}`, {
      headers: {
        'X-Admin-Session': adminSession || '',
      },
    })
      .then((response) => {
        if (!response.ok) throw new Error('irl_image_unavailable');
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [adminSession, item.id]);

  if (failed) {
    return <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 font-mono">IMAGE UNAVAILABLE</div>;
  }
  if (!src) {
    return <div className="w-full h-full animate-pulse bg-zinc-800" aria-label="Loading customer photo" />;
  }
  return (
    <img
      src={src}
      alt={item.caption || item.name || 'Customer-submitted fit photo'}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
    />
  );
}

function StatusButton({ label, onClick, testId }) {
  return (
    <button
      onClick={onClick}
      data-testid={testId}
      className="border border-ink/40 dark:border-white/20 px-3 py-1.5 text-[10px] tracking-[0.2em] font-medium hover:bg-ink hover:text-paper dark:hover:bg-white dark:hover:text-black transition-colors"
    >
      {label}
    </button>
  );
}

const REQ_NEXT = { received: 'in-progress', 'in-progress': 'completed' };
const SHIPROCKET_STATUS_LABELS = {
  ready: 'Ready for Fulfillment',
  inventory_review: 'Inventory Review Required',
  creating: 'Creating Shiprocket Order',
  shipment_created: 'Shiprocket Order Created',
  shipment_failed: 'Shipment Failed — Retry Available',
  creation_uncertain: 'Shipment Needs Reconciliation',
  awb_assigning: 'Generating AWB',
  awb_assigned: 'AWB Generated',
  awb_failed: 'AWB Failed — Retry Available',
  awb_assignment_uncertain: 'AWB Needs Reconciliation',
  label_generating: 'Generating Label',
  label_ready: 'Label Generated',
  label_failed: 'Label Failed — Retry Available',
  label_uncertain: 'Label Needs Reconciliation',
  pickup_scheduling: 'Scheduling Pickup',
  pickup_scheduled: 'Pickup Scheduled',
  pickup_failed: 'Pickup Failed — Retry Available',
  pickup_uncertain: 'Pickup Needs Reconciliation',
  cancelling: 'Cancelling Shiprocket Order',
  cancel_failed: 'Cancellation Failed — Retry Available',
  cancellation_uncertain: 'Cancellation Needs Reconciliation',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  return_to_origin: 'Return to Origin',
  cancelled: 'Cancelled',
};

function shiprocketStatusLabel(status) {
  return SHIPROCKET_STATUS_LABELS[status] || status?.replace(/_/g, ' ') || 'Not Ready';
}

export default function Admin() {
  useSeo('Admin Studio', 'NALAYAK Operations & Catalogue Command.');
  const [key, setKey] = useState(() => localStorage.getItem('nalayak_admin_session') || '');
  const [input, setInput] = useState('');
  const [tab, setTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  // Studio Data State
  const [analytics, setAnalytics] = useState(null);
  const [products, setProducts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [storefront, setStorefront] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  // Preserved Sub-module Data State
  const [requests, setRequests] = useState([]);
  const [irl, setIrl] = useState([]);
  const [irlError, setIrlError] = useState('');
  const [tickets, setTickets] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [signupStats, setSignupStats] = useState(null);
  const [customerDataError, setCustomerDataError] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerDateRange, setCustomerDateRange] = useState('all');
  const [customerSubView, setCustomerSubView] = useState('customers'); // 'customers' | 'accounts'
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [orderPaymentFilter, setOrderPaymentFilter] = useState('ALL');
  const [adminReviews, setAdminReviews] = useState([]);
  const [reviewsStatusFilter, setReviewsStatusFilter] = useState('ALL');
  const [reviewsSearch, setReviewsSearch] = useState('');
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [irlFilter, setIrlFilter] = useState('ALL');
  const [addingIrl, setAddingIrl] = useState(false);
  const [newIrlData, setNewIrlData] = useState({ name: '', handle: '', city: 'Kolkata', image_url: '', caption: '' });

  // Modals & Drawers State
  const [editingProduct, setEditingProduct] = useState(null); // null or product object
  const [categories, setCategories] = useState([]);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingCollection, setEditingCollection] = useState(null);
  const [editingDiscount, setEditingDiscount] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const selectedOrderCanShiprocket = canCreateShiprocketShipment(selectedOrder);
  const [shiprocketCouriers, setShiprocketCouriers] = useState([]);
  const [shiprocketCourierId, setShiprocketCourierId] = useState('');
  const [testingShiprocketConnection, setTestingShiprocketConnection] = useState(false);
  const [shiprocketConnection, setShiprocketConnection] = useState(null);
  const [inventoryBatch, setInventoryBatch] = useState({});
  useEffect(() => {
    localStorage.removeItem('nalayak_admin');
    const expireSession = () => {
      if (!localStorage.getItem('nalayak_admin_session')) return;
      localStorage.removeItem('nalayak_admin_session');
      setKey('');
      setError(true);
      toast.error('Your admin session expired. Sign in again.');
    };
    window.addEventListener('nalayak-admin-session-expired', expireSession);
    return () => {
      window.removeEventListener('nalayak-admin-session-expired', expireSession);
    };
  }, []);

  useEffect(() => {
    setShiprocketCouriers([]);
    setShiprocketCourierId('');
  }, [selectedOrder?.order_id]);

  // Filter States
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('ALL');
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    const matchesSearch = (customer) =>
      !query
      || customer.name?.toLowerCase().includes(query)
      || customer.email?.toLowerCase().includes(query)
      || customer.phone?.toLowerCase().includes(query)
      || customer.city?.toLowerCase().includes(query);
    return sortCustomersByJoinedDate(
      customers.filter((customer) =>
        matchesSearch(customer)
        && isInAdminDateRange(customer.created_at, customerDateRange)
      )
    );
  }, [customers, customerSearch, customerDateRange]);
  const filteredAccounts = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    return sortCustomersByJoinedDate(
      accounts.filter((account) => {
        const matchesSearch =
          !query
          || account.name?.toLowerCase().includes(query)
          || account.email?.toLowerCase().includes(query);
        return matchesSearch
          && isInAdminDateRange(account.created_at, customerDateRange);
      })
    );
  }, [accounts, customerSearch, customerDateRange]);

  // Load all studio data
  const loadStudio = async (activeKey) => {
    setLoading(true);
    try {
      // 1. Orders (Supabase/DB)
      try {
        const o = await adminFetch('/api/admin/orders', activeKey);
        setOrders(o.orders || []);
      } catch {
        setOrders([]);
      }

      // 2. Catalogue Products
      try {
        const p = await adminFetch('/api/admin/catalog/products', activeKey);
        setProducts(p.products || []);
      } catch {
        setProducts([]);
      }

      // 3. Analytics
      try {
        const a = await adminFetch('/api/admin/analytics', activeKey);
        setAnalytics(a.analytics || null);
      } catch {
        setAnalytics(null);
      }

      // 4. Collections
      try {
        const c = await adminFetch('/api/admin/catalog/collections', activeKey);
        setCollections(c.collections || []);
      } catch {
        setCollections([]);
      }

      // 4b. Categories
      try {
        const catRes = await adminFetch('/api/admin/catalog/categories', activeKey);
        setCategories(catRes.categories || []);
      } catch {
        setCategories([]);
      }

      // 5. Discounts
      try {
        const d = await adminFetch('/api/admin/catalog/discounts', activeKey);
        setDiscounts(d.discounts || []);
      } catch {
        setDiscounts([]);
      }

      // 6. Storefront CMS
      try {
        const s = await adminFetch('/api/admin/catalog/storefront', activeKey);
        setStorefront(s.content || null);
      } catch {
        setStorefront(null);
      }

      // 7. Audit Logs
      try {
        const l = await adminFetch('/api/admin/audit-logs', activeKey);
        setAuditLogs(l.audit_logs || []);
      } catch {
        setAuditLogs([]);
      }

      // 8. Custom Requests & IRL & Support
      try {
        const r = await adminFetch('/api/admin/custom-requests', activeKey);
        setRequests(r.requests || []);
      } catch { setRequests([]); }

      try {
        const i = await adminFetch('/api/admin/irl', activeKey);
        setIrl(i.items || i.irl || []);
        setIrlError('');
      } catch (irlLoadError) {
        setIrl([]);
        setIrlError(irlLoadError.message === 'unauthorized'
          ? 'Your admin session expired. Sign in again to review IRL submissions.'
          : `Could not load IRL submissions (${irlLoadError.message}).`);
      }

      const customerErrors = [];
      try {
        const custData = await adminFetch('/api/admin/customers', activeKey);
        setCustomers(custData.customers || []);
      } catch (customerError) {
        setCustomers([]);
        customerErrors.push(`profiles: ${customerError.message}`);
      }

      try {
        const accData = await adminFetch('/api/admin/accounts', activeKey);
        setAccounts(accData.accounts || []);
      } catch (accountError) {
        setAccounts([]);
        customerErrors.push(`sign-in accounts: ${accountError.message}`);
      }
      try {
        setSignupStats(await adminFetch('/api/admin/customer-signup-stats', activeKey));
      } catch (statsError) {
        setSignupStats(null);
        customerErrors.push(`signup metrics: ${statsError.message}`);
      }
      setCustomerDataError(customerErrors.join('; '));

      try {
        const t = await adminFetch('/api/admin/support/tickets', activeKey);
        setTickets(t.tickets || []);
      } catch { setTickets([]); }

      try {
        const revData = await adminFetch('/api/admin/reviews', activeKey);
        setAdminReviews(revData.reviews || []);
      } catch { setAdminReviews([]); }

      setError(false);
    } catch (err) {
      console.error('Admin load failed:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveReview = async (reviewId, verified) => {
    try {
      const url = `/api/admin/reviews/${reviewId}/approve${verified !== undefined ? `?verified=${verified}` : ''}`;
      const res = await adminFetch(url, key, { method: 'POST' });
      if (res && res.success) {
        toast.success('Review approved and live on storefront.');
        setAdminReviews((prev) => prev.map((r) => (r.id === reviewId ? res.review : r)));
      }
    } catch (err) {
      toast.error(`Approve failed: ${err.message}`);
    }
  };

  const handleRejectReview = async (reviewId) => {
    try {
      const res = await adminFetch(`/api/admin/reviews/${reviewId}/reject`, key, { method: 'POST' });
      if (res && res.success) {
        toast.success('Review marked as rejected.');
        setAdminReviews((prev) => prev.map((r) => (r.id === reviewId ? res.review : r)));
      }
    } catch (err) {
      toast.error(`Reject failed: ${err.message}`);
    }
  };

  const handleToggleVerifiedBuyer = async (review) => {
    try {
      const newStatus = !review.is_verified_buyer;
      const res = await adminFetch(`/api/admin/reviews/${review.id}`, key, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified_buyer: newStatus }),
      });
      if (res && res.success) {
        toast.success(newStatus ? 'Marked as ✦ Verified Buyer' : 'Unmarked Verified Buyer');
        setAdminReviews((prev) => prev.map((r) => (r.id === review.id ? res.review : r)));
      }
    } catch (err) {
      toast.error(`Toggle failed: ${err.message}`);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm(`Permanently delete review ${reviewId}? This cannot be undone.`)) return;
    try {
      const res = await adminFetch(`/api/admin/reviews/${reviewId}`, key, { method: 'DELETE' });
      if (res && res.deleted) {
        toast.success(`Review ${reviewId} deleted.`);
        setAdminReviews((prev) => prev.filter((r) => r.id !== reviewId));
      }
    } catch (err) {
      toast.error(`Delete failed: ${err.message}`);
    }
  };

  const handleSyncGoogle = async () => {
    setSyncingGoogle(true);
    try {
      const res = await adminFetch('/api/admin/reviews/google-sync', key, { method: 'POST' });
      if (res && res.configured) {
        toast.success(`Google sync complete! Synced ${res.imported_count} reviews.`);
        const revData = await adminFetch('/api/admin/reviews', key);
        setAdminReviews(revData.reviews || []);
      } else {
        toast.info(res.message || 'Google Places API credentials not configured in backend/.env.');
      }
    } catch (err) {
      toast.error(`Google sync error: ${err.message}`);
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handleLogin = async (passOrKey) => {
    const trimmed = passOrKey.trim();
    if (!trimmed) return;
    try {
      const res = await fetch(`${API()}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: trimmed }),
      });

      if (!res.ok) {
        let detail = 'Access denied. Invalid administrator passkey.';
        try {
          const errorData = await res.json();
          if (errorData.detail === 'admin_not_configured') {
            detail = 'Administrator access is not configured on the server.';
          } else if (errorData.detail === 'admin_login_temporarily_locked') {
            detail = 'Too many attempts. Wait before trying again.';
          }
        } catch {
          detail = `Administrator sign-in failed (${res.status}).`;
        }
        throw new Error(detail);
      }

      const data = await res.json();
      if (!data.token) throw new Error('Admin session was not created.');
      localStorage.removeItem('nalayak_admin');
      localStorage.setItem('nalayak_admin_session', data.token);
      setKey(data.token);
      setError(false);
      setInput('');
      toast.success('Access granted. Welcome to NALAYAK Studio.');
      await loadStudio(data.token);
    } catch (loginError) {
      setError(true);
      toast.error(loginError.message || 'Administrator sign-in failed.');
    } finally {
      setInput('');
    }
  };

  const handleLogout = async () => {
    try {
      if (key) await adminFetch('/api/admin/logout', key, { method: 'POST' });
      toast.info('Logged out from Studio.');
    } catch (logoutError) {
      if (logoutError.message !== 'unauthorized') {
        console.error('ADMIN LOGOUT ERROR:', logoutError);
        toast.error('Could not revoke the server session. It will expire automatically.');
      }
    } finally {
      localStorage.removeItem('nalayak_admin');
      localStorage.removeItem('nalayak_admin_session');
      setKey('');
    }
  };

  useEffect(() => {
    if (key) {
      loadStudio(key);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Helper action runner
  const act = async (fn, successMsg) => {
    try {
      await fn();
      toast.success(successMsg);
      await loadStudio(key);
      refreshCatalog();
    } catch (err) {
      toast.error('Action failed. Check logs.');
    }
  };

  const runShiprocketAction = async (path, options, successMsg) => {
    try {
      const result = await adminFetch(path, key, options);
      if (result.order) setSelectedOrder(result.order);
      if (Array.isArray(result.couriers)) {
        setShiprocketCouriers(result.couriers);
        if (result.couriers.length === 0) {
          toast.error('Shiprocket returned no eligible couriers for this parcel and PIN code.');
        } else {
          toast.success(successMsg);
        }
      } else if (result.found === false) {
        toast.info('No exact Shiprocket order was found yet. No duplicate order was created.');
      } else {
        toast.success(successMsg);
      }
      await loadStudio(key);
    } catch (actionError) {
      toast.error(actionError.message || 'Shiprocket action failed.');
    }
  };

  const testShiprocketConnection = async () => {
    setTestingShiprocketConnection(true);
    setShiprocketConnection(null);
    try {
      const result = await adminFetch('/api/admin/shiprocket/connection', key);
      setShiprocketConnection(result);
      toast.success('Shiprocket API authentication succeeded.');
    } catch (actionError) {
      toast.error(actionError.message || 'Shiprocket connection test failed.');
    } finally {
      setTestingShiprocketConnection(false);
    }
  };

  // ── FILTERED DATA ──────────────────────────────────────────────
  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (productCatFilter !== 'ALL') {
      list = list.filter((p) => (p.category || '').toLowerCase() === productCatFilter.toLowerCase());
    }
    if (productStatusFilter !== 'ALL') {
      list = list.filter((p) => (p.status || 'active').toLowerCase() === productStatusFilter.toLowerCase());
    }
    if (lowStockOnly) {
      list = list.filter((p) => (p.stock || 0) <= 10);
    }
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      list = list.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.slug || '').toLowerCase().includes(q) ||
          (p.kicker || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [products, productCatFilter, productStatusFilter, lowStockOnly, productSearch]);

  const filteredOrders = useMemo(() => {
    let list = [...orders];
    if (orderStatusFilter !== 'ALL') {
      list = list.filter((o) => (o.status || 'placed').toLowerCase() === orderStatusFilter.toLowerCase());
    }
    if (orderPaymentFilter !== 'ALL') {
      list = list.filter((o) => {
        const pStatus = (o.payment_status || '').toUpperCase();
        const pMethod = (o.payment_method || '').toUpperCase();
        if (orderPaymentFilter === 'PAID') return pStatus === 'PAID';
        if (orderPaymentFilter === 'PENDING') return pStatus === 'PENDING';
        if (orderPaymentFilter === 'COD') return pMethod.includes('COD') || pMethod.includes('CASH');
        return true;
      });
    }
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase();
      list = list.filter(
        (o) =>
          (o.order_id || '').toLowerCase().includes(q) ||
          (o.email || '').toLowerCase().includes(q) ||
          (o.name || '').toLowerCase().includes(q) ||
          (o.phone || '').includes(q)
      );
    }
    return list;
  }, [orders, orderStatusFilter, orderPaymentFilter, orderSearch]);

  const orderFinancials = useMemo(() => {
    return (orders || []).reduce(
      (acc, o) => {
        const total = Number(o.total || 0);
        acc.gross += total;
        const pStatus = (o.payment_status || '').toUpperCase();
        const pMethod = (o.payment_method || '').toUpperCase();
        if (pStatus === 'PAID' || pMethod.includes('RAZORPAY') || pMethod.includes('PREPAID') || pMethod.includes('CARD') || pMethod.includes('UPI')) {
          acc.cashfreePaid += total;
        } else if (pMethod.includes('COD') || pMethod.includes('CASH') || pStatus === 'PENDING') {
          acc.codPending += total;
        }
        acc.discountsTotal += Number(o.discount || 0);
        return acc;
      },
      { gross: 0, cashfreePaid: 0, codPending: 0, discountsTotal: 0 }
    );
  }, [orders]);

  // ── GATE / LOGIN SCREEN ─────────────────────────────────────────
  if (!key) {
    return (
      <main className="px-4 md:px-8 max-w-[460px] mx-auto py-24 md:py-36 min-h-screen flex flex-col justify-center" data-testid="admin-gate">
        <Reveal y={16}>
          <div className="border border-ink/20 dark:border-white/10 p-8 bg-zinc-950/80 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center gap-2 mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <p className="text-[10px] tracking-[0.35em] text-zinc-400 font-mono">STAFF ONLY // PROTOCOL</p>
            </div>
            <h1 className="font-display font-black uppercase tracking-tighter leading-none text-4xl md:text-5xl text-white">
              NALAYAK<br /><span className="text-zinc-500 text-3xl">ADMIN STUDIO</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-3 font-mono">Authorised access for catalogue, inventory, pricing & fulfillment.</p>

            <form
              className="mt-8 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                handleLogin(input);
              }}
              data-testid="admin-gate-form"
            >
              <input
                type="password"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="ENTER ACCESS KEY"
                aria-label="Admin access key"
                data-testid="admin-key-input"
                className="w-full border border-zinc-700 bg-zinc-900/90 text-white px-4 py-3.5 text-xs font-mono tracking-widest placeholder:text-zinc-600 focus:outline-none focus:border-white transition-colors"
              />
              {error && <p role="alert" className="text-[11px] font-mono tracking-widest text-red-400">ACCESS DENIED. INVALID CREDENTIALS.</p>}
              <button
                type="submit"
                data-testid="admin-enter-btn"
                className="w-full bg-white text-black py-3.5 text-[11px] tracking-[0.3em] font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                ENTER STUDIO
              </button>
            </form>
          </div>
        </Reveal>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 pb-24" data-testid="admin-page">
      {/* ── TOP STATUS & NAVIGATION BAR ───────────────────────── */}
      <header className="border-b border-zinc-800 bg-zinc-900/60 sticky top-0 z-40 backdrop-blur-md px-4 md:px-8 py-4">
        <div className="max-w-[1500px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="font-display font-black tracking-tighter text-xl text-white flex items-center gap-2">
              NALAYAK <span className="text-zinc-500 text-xs font-mono tracking-widest px-2 py-0.5 border border-zinc-800 bg-zinc-900">STUDIO 2.0</span>
            </h1>
            <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE STORE
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-[10px] tracking-widest font-mono text-zinc-400 hover:text-white px-3 py-1.5 border border-zinc-800 hover:border-zinc-600 transition-colors"
            >
              <span>VIEW STORE</span>
              <ExternalLink size={12} />
            </a>

            <button
              onClick={() => {
                loadStudio(key);
                toast.success('Storefront & catalogue refreshed');
              }}
              className="flex items-center gap-1.5 text-[10px] tracking-widest font-mono text-zinc-400 hover:text-white px-3 py-1.5 border border-zinc-800 hover:border-zinc-600 transition-colors"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>SYNC</span>
            </button>

            <button
              onClick={handleLogout}
              data-testid="admin-logout-btn"
              className="flex items-center gap-1.5 text-[10px] tracking-widest font-mono text-red-400 hover:text-red-300 px-3 py-1.5 border border-red-900/40 hover:border-red-800 transition-colors"
            >
              <LogOut size={12} />
              <span>EXIT</span>
            </button>
          </div>
        </div>

        {/* ── TABS BAR ────────────────────────────────────────── */}
        <div className="max-w-[1500px] mx-auto mt-4 flex gap-1 overflow-x-auto no-scrollbar border-t border-zinc-800/60 pt-2" role="tablist">
          {[
            { id: 'dashboard', label: 'DASHBOARD', icon: LayoutDashboard, count: null },
            { id: 'products', label: 'PRODUCTS', icon: ShoppingBag, count: products.length },
            { id: 'inventory', label: 'INVENTORY', icon: Boxes, count: products.reduce((acc, p) => acc + (p.stock || 0), 0) },
            { id: 'collections', label: 'COLLECTIONS', icon: Layers, count: collections.length },
            { id: 'categories', label: 'CATEGORIES', icon: LayoutGrid, count: categories.length },
            { id: 'discounts', label: 'DISCOUNTS', icon: Tag, count: discounts.length },
            { id: 'orders', label: 'ORDERS', icon: PackageCheck, count: orders.length },
            { id: 'customers', label: 'CUSTOMERS', icon: Users, count: customers.length },
            { id: 'storefront', label: 'STOREFRONT CMS', icon: Paintbrush, count: null },
            { id: 'audit', label: 'AUDIT TRAIL', icon: History, count: auditLogs.length },
            { id: 'custom', label: 'CUSTOM', icon: null, count: requests.length },
            { id: 'support', label: 'SUPPORT', icon: null, count: tickets.length },
            { id: 'irl', label: 'IRL', icon: null, count: irl.length },
            { id: 'reviews', label: 'REVIEWS', icon: MessageSquareQuote, count: adminReviews.filter((r) => r.status === 'pending').length },
            { id: 'community', label: 'COMMUNITY', icon: MessageSquareQuote, count: null },
            { id: 'drops', label: 'DROPS', icon: null, count: null },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                data-testid={`admin-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-3.5 py-2 text-[10px] font-mono tracking-widest whitespace-nowrap transition-colors border-b-2 ${
                  active
                    ? 'border-white text-white bg-zinc-900 font-bold'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40'
                }`}
              >
                {Icon && <Icon size={13} />}
                <span>{t.label}</span>
                {t.count !== null && (
                  <span className={`text-[9px] px-1.5 py-0.2 rounded ${active ? 'bg-white text-black font-bold' : 'bg-zinc-800 text-zinc-400'}`}>
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ── MAIN CONTENT CONTAINER ──────────────────────────── */}
      <div className="max-w-[1500px] mx-auto px-4 md:px-8 mt-6">
        {/* ══════════════════════════════════════════════════════
            TAB 1: DASHBOARD
        ══════════════════════════════════════════════════════ */}
        {tab === 'dashboard' && (
          <div className="space-y-8">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="border border-zinc-800 bg-zinc-900/60 p-5">
                <p className="text-[10px] tracking-widest font-mono text-zinc-400 uppercase">Total Revenue</p>
                <p className="font-display font-black text-2xl md:text-3xl text-white mt-1">
                  ₹{orders.reduce((acc, o) => acc + (o.total || 0), 0).toLocaleString('en-IN')}
                </p>
                <p className="text-[10px] font-mono text-zinc-500 mt-2">Server verified gross merchandise</p>
              </div>

              <div className="border border-zinc-800 bg-zinc-900/60 p-5">
                <p className="text-[10px] tracking-widest font-mono text-zinc-400 uppercase">Orders Placed</p>
                <p className="font-display font-black text-2xl md:text-3xl text-white mt-1">{orders.length}</p>
                <p className="text-[10px] font-mono text-zinc-500 mt-2">Active store order count</p>
              </div>

              <div className="border border-zinc-800 bg-zinc-900/60 p-5">
                <p className="text-[10px] tracking-widest font-mono text-zinc-400 uppercase">Active Products</p>
                <p className="font-display font-black text-2xl md:text-3xl text-white mt-1">
                  {products.filter((p) => p.status === 'active').length}
                </p>
                <p className="text-[10px] font-mono text-zinc-500 mt-2">{products.length} total in catalogue</p>
              </div>

              <div className="border border-zinc-800 bg-zinc-900/60 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] tracking-widest font-mono text-zinc-400 uppercase">Low Stock Alerts</p>
                  <AlertTriangle size={14} className="text-amber-400" />
                </div>
                <p className="font-display font-black text-2xl md:text-3xl text-amber-400 mt-1">
                  {products.filter((p) => (p.stock || 0) <= 10).length}
                </p>
                <button
                  onClick={() => {
                    setTab('inventory');
                    setLowStockOnly(true);
                  }}
                  className="text-[10px] font-mono text-zinc-400 hover:text-white underline mt-2 inline-block"
                >
                  View stock matrix &rarr;
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ['New signups today', signupStats?.new_signups_today],
                ['New signups last 7 days', signupStats?.new_signups_last_7_days],
                ['Total customers', signupStats?.total_customers],
              ].map(([label, count]) => (
                <div key={label} className="border border-zinc-800 bg-zinc-900/40 p-4">
                  <p className="text-[10px] tracking-widest font-mono text-zinc-400 uppercase">{label}</p>
                  <p className="font-display font-black text-xl text-white mt-1">
                    {count === undefined ? '—' : count}
                  </p>
                </div>
              ))}
            </div>

            {/* Quick Actions & Recent Orders */}
            <div className="grid md:grid-cols-3 gap-6">
              {/* Quick Actions */}
              <div className="border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
                <h3 className="text-xs font-mono tracking-widest text-zinc-300 font-bold uppercase">Storefront Actions</h3>
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setEditingProduct({
                        name: '',
                        slug: '',
                        kicker: 'NALAYAK HEAVYWEIGHT',
                        price: 999,
                        compareAt: null,
                        category: 'tees',
                        gender: 'unisex',
                        badge: 'NEW',
                        desc: '',
                        fit: 'Oversized boxy drop-shoulder cut.',
                        composition: '100% Combed Heavyweight Cotton.',
                        care: 'Cold machine wash inside out. Dry in shade.',
                        story: '',
                        images: [],
                        modelUrl: '',
                        spinImages: [],
                        colors: [{ name: 'BLACK', hex: '#0a0a0a' }],
                        sizes: ['XS', 'S', 'M', 'L', 'XL'],
                        collections: [],
                        stock: 25,
                        status: 'active',
                        newArrival: true,
                        bestSeller: false,
                        featured: false,
                        tags: ['tees', 'streetwear'],
                      });
                    }}
                    className="w-full flex items-center justify-between p-3 border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono transition-colors text-left"
                  >
                    <span>+ ADD NEW PRODUCT</span>
                    <Plus size={14} />
                  </button>

                  <button
                    onClick={() => setTab('inventory')}
                    className="w-full flex items-center justify-between p-3 border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono transition-colors text-left"
                  >
                    <span>BULK INVENTORY MATRIX</span>
                    <Boxes size={14} />
                  </button>

                  <button
                    onClick={() => setTab('discounts')}
                    className="w-full flex items-center justify-between p-3 border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono transition-colors text-left"
                  >
                    <span>CREATE COUPON / PROMO</span>
                    <Tag size={14} />
                  </button>

                  <button
                    onClick={() => setTab('storefront')}
                    className="w-full flex items-center justify-between p-3 border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono transition-colors text-left"
                  >
                    <span>EDIT HOMEPAGE BANNERS</span>
                    <Paintbrush size={14} />
                  </button>
                </div>
              </div>

              {/* Recent Orders Overview */}
              <div className="md:col-span-2 border border-zinc-800 bg-zinc-900/40 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-mono tracking-widest text-zinc-300 font-bold uppercase">Latest Orders</h3>
                  <button onClick={() => setTab('orders')} className="text-[10px] font-mono text-zinc-400 hover:text-white underline">
                    ALL ORDERS ({orders.length}) &rarr;
                  </button>
                </div>

                <div className="divide-y divide-zinc-800/80">
                  {orders.slice(0, 5).map((o) => (
                    <div key={o.order_id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-mono font-bold text-white">{o.order_id}</p>
                        <p className="text-[11px] text-zinc-400 font-mono">{o.name || o.email} · ₹{(o.total || 0).toLocaleString('en-IN')}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-[9px] font-mono px-2 py-0.5 border ${
                          o.status === 'delivered'
                            ? 'border-emerald-700 bg-emerald-950/60 text-emerald-400'
                            : o.status === 'shipped'
                            ? 'border-cyan-700 bg-cyan-950/60 text-cyan-400'
                            : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                        }`}>
                          {(o.status || 'placed').toUpperCase()}
                        </span>
                        <button
                          onClick={() => setSelectedOrder(o)}
                          className="text-[10px] font-mono text-zinc-400 hover:text-white underline"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                  {orders.length === 0 && <p className="text-xs text-zinc-500 py-6 text-center font-mono">No orders yet.</p>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 2: PRODUCTS
        ══════════════════════════════════════════════════════ */}
        {tab === 'products' && (
          <div className="space-y-6">
            {/* Filter & Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[240px]">
                  <Search size={14} className="absolute left-3 top-3 text-zinc-500" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search by title, SKU, or kicker..."
                    className="w-full bg-zinc-900 border border-zinc-800 pl-9 pr-4 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                  />
                </div>

                <select
                  value={productCatFilter}
                  onChange={(e) => setProductCatFilter(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white outline-none"
                >
                  <option value="ALL">ALL CATEGORIES</option>
                  {categories.map((c) => (
                    <option key={c.slug || c.id} value={c.slug || c.id}>
                      {(c.title || c.name || c.slug).toUpperCase()}
                    </option>
                  ))}
                </select>

                <select
                  value={productStatusFilter}
                  onChange={(e) => setProductStatusFilter(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white outline-none"
                >
                  <option value="ALL">ALL STATUSES</option>
                  <option value="active">ACTIVE</option>
                  <option value="draft">DRAFT</option>
                  <option value="archived">ARCHIVED</option>
                </select>
              </div>

              <button
                onClick={() => {
                  setEditingProduct({
                    name: '',
                    slug: '',
                    kicker: 'NALAYAK HEAVYWEIGHT',
                    price: 999,
                    compareAt: null,
                    category: 'tees',
                    gender: 'unisex',
                    badge: 'NEW',
                    desc: '',
                    fit: 'Oversized boxy drop-shoulder cut.',
                    composition: '100% Combed Heavyweight Cotton. 240+ GSM.',
                    care: 'Cold machine wash inside out. Dry in shade.',
                    story: '',
                    images: [],
                    modelUrl: '',
                    spinImages: [],
                    colors: [{ name: 'BLACK', hex: '#0a0a0a' }],
                    sizes: ['XS', 'S', 'M', 'L', 'XL'],
                        collections: [],
                    stock: 25,
                    status: 'active',
                    newArrival: true,
                    bestSeller: false,
                    featured: false,
                    tags: ['tees', 'streetwear'],
                  });
                }}
                className="flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                <Plus size={14} />
                <span>ADD PRODUCT</span>
              </button>
            </div>

            {/* Products Table */}
            <div className="border border-zinc-800 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-zinc-900 border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="p-3 w-16">IMAGE</th>
                    <th className="p-3">PRODUCT</th>
                    <th className="p-3">CATEGORY</th>
                    <th className="p-3">PRICE</th>
                    <th className="p-3">STOCK</th>
                    <th className="p-3">STATUS</th>
                    <th className="p-3 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filteredProducts.map((p) => {
                    const thumb = p.images?.[0] || '/editorial/custom-atelier-studio.jpg';
                    const isOOS = (p.stock || 0) <= 0;
                    const isLow = (p.stock || 0) <= 10;
                    return (
                      <tr key={p.id} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="p-3">
                          <img
                            src={thumb.startsWith('http') || thumb.startsWith('/') ? thumb : `https://images.unsplash.com/${thumb}?w=100`}
                            alt={p.name}
                            className="w-12 h-14 object-cover border border-zinc-800 bg-zinc-900"
                          />
                        </td>
                        <td className="p-3">
                          <p className="font-bold text-white">{p.name}</p>
                          <p className="text-[10px] text-zinc-500">{p.slug} · {p.kicker}</p>
                          {p.badge && (
                            <span className="inline-block mt-1 text-[8px] px-1.5 py-0.2 bg-zinc-800 text-amber-300 border border-zinc-700">
                              {p.badge}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-zinc-400 uppercase">{p.category} · {p.gender}</td>
                        <td className="p-3">
                          <span className="text-white font-bold">₹{p.price}</span>
                          {p.compareAt && <span className="line-through text-zinc-500 ml-2">₹{p.compareAt}</span>}
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 border text-[10px] ${
                            isOOS
                              ? 'border-red-800 text-red-400 bg-red-950/40'
                              : isLow
                              ? 'border-amber-800 text-amber-400 bg-amber-950/40'
                              : 'border-zinc-800 text-zinc-300'
                          }`}>
                            {p.stock} in stock
                          </span>
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 text-[9px] uppercase border font-bold ${
                            p.status === 'active'
                              ? 'border-emerald-800 text-emerald-400 bg-emerald-950/40'
                              : p.status === 'archived'
                              ? 'border-amber-800/80 text-amber-400 bg-amber-950/40'
                              : p.status === 'draft'
                              ? 'border-zinc-700 text-zinc-400 bg-zinc-900'
                              : 'border-zinc-700 text-zinc-500'
                          }`}>
                            {p.status === 'archived' ? 'ARCHIVED' : (p.status || 'active')}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setEditingProduct(p)}
                              title="Edit"
                              className="p-1.5 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white transition-colors"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              onClick={() => {
                                act(
                                  () => adminFetch(`/api/admin/catalog/products/${p.id}/duplicate`, key, { method: 'POST' }),
                                  `Duplicated ${p.name}`
                                );
                              }}
                              title="Duplicate"
                              className="p-1.5 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white transition-colors"
                            >
                              <Copy size={13} />
                            </button>
                            {p.status === 'archived' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (window.confirm(`Restore ${p.name} to live website?`)) {
                                      await act(
                                        () => adminFetch(`/api/admin/catalog/products/${p.id}/unarchive`, key, { method: 'POST' }),
                                        `Restored ${p.name} to live website`
                                      );
                                      markProductArchivedLocally(p.slug || p.id, false);
                                    }
                                  }}
                                  title="Restore to Live Website"
                                  className="p-1.5 border border-zinc-800 hover:border-emerald-700 text-emerald-400 hover:bg-emerald-950/40 transition-colors"
                                >
                                  <RotateCcw size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (window.confirm(`Permanently DELETE ${p.name}? This action cannot be reversed.`)) {
                                      await act(
                                        () => adminFetch(`/api/admin/catalog/products/${p.id}?permanent=true`, key, { method: 'DELETE' }),
                                        `Permanently deleted ${p.name}`
                                      );
                                      markProductArchivedLocally(p.slug || p.id, true);
                                    }
                                  }}
                                  title="Permanently Delete"
                                  className="p-1.5 border border-zinc-800 hover:border-red-700 text-red-400 hover:bg-red-950/40 transition-colors"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (window.confirm(`Archive ${p.name}? This will immediately hide it from the live website.`)) {
                                    await act(
                                      () => adminFetch(`/api/admin/catalog/products/${p.id}`, key, { method: 'DELETE' }),
                                      `Archived ${p.name} (hidden from live site)`
                                    );
                                    markProductArchivedLocally(p.slug || p.id, true);
                                  }
                                }}
                                title="Archive & Hide from Website"
                                className="p-1.5 border border-zinc-800 hover:border-amber-700 text-zinc-400 hover:text-amber-400 hover:bg-amber-950/40 transition-colors"
                              >
                                <Archive size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 3: INVENTORY MATRIX
        ══════════════════════════════════════════════════════ */}
        {tab === 'inventory' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setLowStockOnly(!lowStockOnly)}
                  className={`px-3 py-1.5 text-xs font-mono border transition-colors ${
                    lowStockOnly ? 'bg-amber-400 text-black font-bold border-amber-400' : 'border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {lowStockOnly ? 'SHOWING LOW STOCK (<=10)' : 'FILTER LOW STOCK ONLY'}
                </button>
                <span className="text-xs font-mono text-zinc-500">
                  Total store stock: {products.reduce((acc, p) => acc + (p.stock || 0), 0)} units
                </span>
              </div>

              {Object.keys(inventoryBatch).length > 0 && (
                <button
                  onClick={async () => {
                    const updates = Object.entries(inventoryBatch).map(([sku, stock]) => ({
                      sku,
                      stock: Number(stock),
                    }));
                    await act(
                      () =>
                        adminFetch('/api/admin/catalog/inventory', key, {
                          method: 'PATCH',
                          body: JSON.stringify({ updates }),
                        }),
                      `Saved inventory stock for ${updates.length} items.`
                    );
                    setInventoryBatch({});
                  }}
                  className="bg-emerald-400 text-black px-4 py-2 text-xs font-mono font-bold hover:bg-emerald-300 transition-colors uppercase"
                >
                  SAVE {Object.keys(inventoryBatch).length} CHANGES
                </button>
              )}
            </div>

            <div className="border border-zinc-800 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-zinc-900 border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="p-3">PRODUCT</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">SIZE</th>
                    <th className="p-3">COLOR</th>
                    <th className="p-3">CURRENT STOCK</th>
                    <th className="p-3">ADJUST STOCK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {products.flatMap((prod) => {
                    const variants = prod.variants || [];
                    if (lowStockOnly && prod.stock > 10) return [];
                    return variants.map((v) => {
                      const currentVal = inventoryBatch[v.sku] !== undefined ? inventoryBatch[v.sku] : v.stock;
                      return (
                        <tr key={v.sku || v.id} className="hover:bg-zinc-900/40">
                          <td className="p-3 font-bold text-white">{prod.name}</td>
                          <td className="p-3 text-zinc-400">{v.sku}</td>
                          <td className="p-3 text-white font-bold">{v.size}</td>
                          <td className="p-3 flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full border border-zinc-700" style={{ backgroundColor: v.color_hex }} />
                            <span>{v.color_name}</span>
                          </td>
                          <td className="p-3">
                            <span className={`font-bold ${currentVal <= 5 ? 'text-red-400' : currentVal <= 10 ? 'text-amber-400' : 'text-emerald-400'}`}>
                              {currentVal}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setInventoryBatch((prev) => ({ ...prev, [v.sku]: Math.max(0, currentVal - 1) }))}
                                className="w-7 h-7 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 flex items-center justify-center font-bold"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                value={currentVal}
                                onChange={(e) => setInventoryBatch((prev) => ({ ...prev, [v.sku]: Math.max(0, parseInt(e.target.value) || 0) }))}
                                className="w-16 bg-zinc-900 border border-zinc-800 text-center py-1 text-xs text-white"
                              />
                              <button
                                onClick={() => setInventoryBatch((prev) => ({ ...prev, [v.sku]: currentVal + 1 }))}
                                className="w-7 h-7 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 flex items-center justify-center font-bold"
                              >
                                +
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 4: COLLECTIONS
        ══════════════════════════════════════════════════════ */}
        {tab === 'collections' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h2 className="text-xs font-mono tracking-widest text-zinc-400 uppercase">ACTIVE STORE COLLECTIONS</h2>
              <button
                onClick={() => {
                  setEditingCollection({
                    slug: '',
                    title: '',
                    kicker: 'COLLECTION',
                    desc: '',
                    image: '/collections/the-chaos-edit.jpg',
                    products: [],
                    isActive: true,
                  });
                }}
                className="flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                <Plus size={14} />
                <span>NEW COLLECTION</span>
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {collections.map((col) => (
                <div key={col.slug} className="border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
                  <div className="relative h-44 overflow-hidden border border-zinc-800 bg-zinc-950">
                    <img src={col.image} alt={col.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent p-4 flex flex-col justify-end">
                      <p className="text-[10px] font-mono tracking-widest text-zinc-400">{col.kicker}</p>
                      <h3 className="font-display font-black text-xl text-white tracking-tight">{col.title}</h3>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-400 font-mono">{col.desc}</p>
                  <div className="flex items-center justify-between text-xs font-mono border-t border-zinc-800/80 pt-3">
                    <span className="text-zinc-500">{(col.products || []).length} pieces attached</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setEditingCollection(col)}
                        className="border border-zinc-800 hover:border-zinc-600 px-3 py-1.5 text-zinc-300 hover:text-white"
                      >
                        EDIT
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Delete ${col.title}?`)) {
                            act(
                              () => adminFetch(`/api/admin/catalog/collections/${col.slug}`, key, { method: 'DELETE' }),
                              `Deleted ${col.title}`
                            );
                          }
                        }}
                        className="border border-zinc-800 hover:border-red-800 px-3 py-1.5 text-red-400"
                      >
                        DELETE
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB: CATEGORIES (ATELIER SILHOUETTES & PIECES)
        ══════════════════════════════════════════════════════ */}
        {tab === 'categories' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <p className="text-[10px] font-mono tracking-widest text-zinc-500 uppercase">CATALOGUE TAXONOMY</p>
                <h2 className="text-sm font-mono tracking-widest text-white uppercase font-bold">
                  ACTIVE ATELIER CATEGORIES ({categories.length})
                </h2>
              </div>
              <button
                onClick={() => {
                  setEditingCategory({
                    slug: '',
                    name: '',
                    title: '',
                    subtitle: '',
                    desc: '',
                    image: '',
                    display_order: (categories.length + 1) * 10,
                    is_active: true,
                  });
                }}
                className="flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                <Plus size={14} />
                <span>NEW CATEGORY</span>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat) => {
                const count = cat.product_count !== undefined
                  ? cat.product_count
                  : products.filter((p) => (p.category || '').toLowerCase() === (cat.slug || '').toLowerCase() && p.status !== 'archived').length;
                return (
                  <div key={cat.slug || cat.id} className="border border-zinc-800 bg-zinc-900/40 flex flex-col justify-between overflow-hidden group hover:border-zinc-700 transition-colors">
                    <div>
                      {/* Category Cover Preview */}
                      <div className="relative h-44 overflow-hidden border-b border-zinc-800 bg-zinc-950">
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.title || cat.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 font-mono text-xs gap-2">
                            <LayoutGrid size={28} className="opacity-40" />
                            <span>NO COVER IMAGE</span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-4 flex flex-col justify-end">
                          <span className={`text-[9px] font-mono px-2 py-0.5 border self-start mb-1 font-bold ${
                            cat.is_active !== false ? 'border-emerald-800 bg-emerald-950/80 text-emerald-400' : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                          }`}>
                            {cat.is_active !== false ? 'ACTIVE' : 'HIDDEN'}
                          </span>
                          <h3 className="font-display font-black text-xl text-white tracking-tight">
                            {(cat.title || cat.name || cat.slug).toUpperCase()}
                          </h3>
                          <p className="text-[10px] font-mono tracking-wider text-zinc-400 truncate">
                            {cat.subtitle || 'ATELIER ESSENTIAL'}
                          </p>
                        </div>
                      </div>

                      {/* Details & Specs */}
                      <div className="p-4 space-y-3 font-mono text-xs">
                        <div className="flex items-center justify-between text-zinc-400">
                          <span className="text-zinc-500">SLUG:</span>
                          <span className="text-zinc-300">/{cat.slug}</span>
                        </div>
                        {cat.desc && (
                          <p className="text-zinc-400 line-clamp-2 text-[11px] leading-relaxed">
                            {cat.desc}
                          </p>
                        )}
                        <div className="flex items-center justify-between pt-1 text-[11px]">
                          <span className="text-zinc-500">LIVE PIECES:</span>
                          <span className="px-2 py-0.5 bg-zinc-800 text-white font-bold rounded">
                            {count} {count === 1 ? 'PIECE' : 'PIECES'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="p-4 border-t border-zinc-800/80 bg-zinc-950/60 flex items-center justify-between font-mono text-xs">
                      <a
                        href={`/${cat.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-zinc-500 hover:text-white flex items-center gap-1 text-[10px]"
                        title="View on storefront"
                      >
                        <ExternalLink size={11} />
                        <span>VIEW</span>
                      </a>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditingCategory({ ...cat })}
                          className="border border-zinc-800 hover:border-zinc-500 px-3 py-1 text-zinc-300 hover:text-white transition-colors"
                        >
                          EDIT
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Delete category "${cat.title || cat.name || cat.slug}"? Existing products will not be deleted.`)) {
                              act(
                                async () => {
                                  await adminFetch(`/api/admin/catalog/categories/${cat.slug || cat.id}`, key, { method: 'DELETE' });
                                  markCategoryDeletedLocally(cat.slug || cat.id);
                                  const refreshed = await adminFetch('/api/admin/catalog/categories', key);
                                  setCategories(refreshed.categories || []);
                                  await refreshCatalog();
                                },
                                `Deleted category "${cat.title || cat.name || cat.slug}".`
                              );
                            }
                          }}
                          className="border border-zinc-800 hover:border-red-800 px-3 py-1 text-red-400 hover:bg-red-950/30 transition-colors"
                        >
                          DELETE
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 5: DISCOUNTS & COUPONS
        ══════════════════════════════════════════════════════ */}
        {tab === 'discounts' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h2 className="text-xs font-mono tracking-widest text-zinc-400 uppercase">PROMOTIONAL CODES & DISCOUNTS</h2>
              <button
                onClick={() => {
                  setEditingDiscount({
                    code: '',
                    discount_type: 'percentage',
                    value: 10,
                    min_order_amount: 999,
                    max_discount: null,
                    usage_limit: 500,
                    is_active: true,
                    description: '',
                  });
                }}
                className="flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                <Plus size={14} />
                <span>CREATE COUPON</span>
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              {discounts.map((d) => (
                <div key={d.code} className="border border-zinc-800 bg-zinc-900/60 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-base text-white tracking-widest bg-zinc-800 px-2 py-1">
                      {d.code}
                    </span>
                    <span className={`text-[9px] font-mono px-2 py-0.5 border ${d.is_active ? 'border-emerald-800 text-emerald-400' : 'border-zinc-700 text-zinc-500'}`}>
                      {d.is_active ? 'ACTIVE' : 'DISABLED'}
                    </span>
                  </div>

                  <p className="text-2xl font-display font-black text-white">
                    {d.discount_type === 'percentage' ? `${d.value}% OFF` : `₹${d.value} OFF`}
                  </p>
                  <p className="text-xs text-zinc-400 font-mono">
                    Min order: ₹{d.min_order_amount || 0}
                    {d.max_discount ? ` · Max discount: ₹${d.max_discount}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    Used: {d.usage_count || 0} {d.usage_limit ? `/ ${d.usage_limit} times` : 'times'}
                  </p>

                  <div className="border-t border-zinc-800 pt-3 flex items-center justify-between">
                    <button
                      onClick={() => setEditingDiscount(d)}
                      className="text-xs font-mono text-zinc-400 hover:text-white underline"
                    >
                      Edit Rules
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete coupon ${d.code}?`)) {
                          act(
                            () => adminFetch(`/api/admin/catalog/discounts/${d.code}`, key, { method: 'DELETE' }),
                            `Deleted coupon ${d.code}`
                          );
                        }
                      }}
                      className="text-xs font-mono text-red-400 hover:text-red-300"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 6: ORDERS, TRACKING & PAYMENT BREAKDOWN
        ══════════════════════════════════════════════════════ */}
        {tab === 'orders' && (
          <div className="space-y-6" data-testid="admin-orders">
            {/* Financial Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">TOTAL GROSS REVENUE</span>
                <span className="text-lg font-bold text-white block mt-1">₹{orderFinancials.gross.toLocaleString('en-IN')}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">{orders.length} orders total</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-emerald-500 uppercase block tracking-wider">CASHFREE PREPAID</span>
                <span className="text-lg font-bold text-emerald-400 block mt-1">₹{orderFinancials.cashfreePaid.toLocaleString('en-IN')}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">UPI, Cards, NetBanking</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-amber-500 uppercase block tracking-wider">COD PENDING</span>
                <span className="text-lg font-bold text-amber-400 block mt-1">₹{orderFinancials.codPending.toLocaleString('en-IN')}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Collect on delivery</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-indigo-400 uppercase block tracking-wider">COUPONS REDEEMED</span>
                <span className="text-lg font-bold text-indigo-300 block mt-1">₹{orderFinancials.discountsTotal.toLocaleString('en-IN')}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">CHAOS500, WELCOME10</span>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search by Order ID, name, email, AWB..."
                  className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none w-72"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white outline-none"
                >
                  <option value="ALL">ALL STATUSES</option>
                  <option value="placed">PLACED</option>
                  <option value="confirmed">CONFIRMED</option>
                  <option value="processing">PROCESSING</option>
                  <option value="shipped">SHIPPED</option>
                  <option value="delivered">DELIVERED</option>
                  <option value="cancelled">CANCELLED</option>
                </select>
                <select
                  value={orderPaymentFilter}
                  onChange={(e) => setOrderPaymentFilter(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white outline-none"
                >
                  <option value="ALL">ALL PAYMENTS</option>
                  <option value="PAID">PAID (CASHFREE)</option>
                  <option value="PENDING">PENDING PAYMENT</option>
                  <option value="COD">CASH ON DELIVERY</option>
                </select>
              </div>

              <span className="text-xs font-mono text-zinc-400">
                {filteredOrders.length} orders matching
              </span>
            </div>

            {/* Orders List */}
            <div className="divide-y divide-zinc-800 border border-zinc-800">
              {filteredOrders.length === 0 && <p className="py-12 text-zinc-500 text-xs font-mono text-center">No orders match criteria.</p>}
              {filteredOrders.map((o) => {
                const isPaid = (o.payment_status || '').toUpperCase() === 'PAID';
                const awb = o.tracking_awb || o.tracking_number;
                const partner = o.tracking_partner || o.courier_name || 'Delhivery Express';
                return (
                  <div key={o.order_id} className="p-4 grid lg:grid-cols-[1.5fr_1fr_auto] gap-4 items-center hover:bg-zinc-900/40 transition-colors" data-testid={`admin-order-${o.order_id}`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-mono font-bold text-white text-sm">{o.order_id}</p>
                        <span className="text-zinc-500 font-mono text-xs">— {o.email}</span>
                      </div>
                      <p className="text-xs text-zinc-400 font-mono mt-1">
                        {o.name} · {o.phone} · ₹{(o.total || 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-zinc-500 font-mono mt-0.5">
                        {o.items?.map((i) => `${i.name} (${i.size || 'OS'} · ${i.color || 'Standard'}) × ${i.qty || 1}`).join(', ')}
                      </p>
                      {awb && (
                        <div className="flex items-center gap-2 mt-2">
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-cyan-950/50 text-cyan-400 border border-cyan-800 flex items-center gap-1">
                            <Truck size={10} />
                            <span>{partner} · AWB: {awb}</span>
                          </span>
                          <a
                            href={`/track/${o.order_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] font-mono text-zinc-400 hover:text-white underline flex items-center gap-0.5"
                          >
                            <span>LIVE TRACK</span>
                            <ArrowUpRight size={10} />
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Payment Details Column */}
                    <div className="text-xs font-mono space-y-1">
                      <div className="flex items-center gap-1.5">
                        <CreditCard size={12} className={isPaid ? 'text-emerald-400' : 'text-amber-400'} />
                        <span className="text-zinc-300 font-semibold">{o.payment_method || 'Cashfree'}</span>
                        <span className={`text-[9px] px-1.5 py-0.2 font-bold uppercase ${
                          isPaid ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
                        }`}>
                          {o.payment_status || (o.payment_method?.includes('COD') ? 'PENDING' : 'PAID')}
                        </span>
                      </div>
                              {o.cashfree_payment_id && (
                                <p className="text-[10px] text-zinc-500 truncate" title={o.cashfree_payment_id}>
                                  Cashfree ref: {o.cashfree_payment_id}
                        </p>
                      )}
                      <p className="text-[10px] text-zinc-400">
                        Net: ₹{o.total} {o.discount ? `(₹${o.discount} off)` : ''}
                      </p>
                    </div>

                    {/* Actions Column */}
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                      <span className={`text-[10px] font-mono tracking-widest px-2.5 py-1 border ${
                        o.status === 'delivered'
                          ? 'border-emerald-800 text-emerald-400 bg-emerald-950/40'
                          : o.status === 'shipped'
                          ? 'border-cyan-800 text-cyan-400 bg-cyan-950/40'
                          : 'border-zinc-700 text-zinc-300'
                      }`}>
                        {(o.status || 'placed').toUpperCase()}
                      </span>

                      <button
                        onClick={() => setSelectedOrder(o)}
                        className="bg-white text-black hover:bg-zinc-200 px-3 py-1.5 text-[10px] font-mono font-bold tracking-widest uppercase transition-colors"
                      >
                        TRACK / FULFILL
                      </button>

                      {o.status === 'shipped' && (
                        <StatusButton
                          label="MARK DELIVERED"
                          testId={`admin-deliver-${o.order_id}`}
                          onClick={() =>
                            act(
                              () =>
                                adminFetch(`/api/orders/${o.order_id}/status`, key, {
                                  method: 'POST',
                                  body: JSON.stringify({ status: 'delivered' }),
                                }),
                              `${o.order_id} → DELIVERED.`
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 6.5: CUSTOMERS & SIGN-IN ACCOUNTS
        ══════════════════════════════════════════════════════ */}
        {tab === 'customers' && (
          <div className="space-y-6" data-testid="admin-customers">
            {customerDataError && (
              <p className="border border-red-900 bg-red-950/30 p-3 text-xs font-mono text-red-300" role="alert">
                Customer data could not be loaded ({customerDataError}). Refresh or sign in again.
              </p>
            )}
            {/* Customer KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">TOTAL CUSTOMERS</span>
                <span className="text-lg font-bold text-white block mt-1">{customers.length}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Active streetwear client base</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-yellow-500 uppercase block tracking-wider">VIP CLUB MEMBERS</span>
                <span className="text-lg font-bold text-yellow-400 block mt-1">
                  {customers.filter((c) => (c.membership_tier || '').includes('CLUB') || (c.membership_tier || '').includes('VIP')).length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Lifetime Founding Access</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">SIGN-IN ACCOUNTS</span>
                <span className="text-lg font-bold text-white block mt-1">{accounts.length}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Registered credentials</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">LIFETIME VOLUME</span>
                <span className="text-lg font-bold text-white block mt-1">
                  ₹{customers.reduce((acc, c) => acc + (c.total_spent || 0), 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Cumulative customer spend</span>
              </div>
            </div>

            {/* Sub-view Navigation & Search */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCustomerSubView('customers')}
                  className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                    customerSubView === 'customers'
                      ? 'bg-white text-black font-bold'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  CUSTOMER PROFILES ({customers.length})
                </button>
                <button
                  onClick={() => setCustomerSubView('accounts')}
                  className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                    customerSubView === 'accounts'
                      ? 'bg-white text-black font-bold'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  SIGN-IN ACCOUNTS & AUTH ({accounts.length})
                </button>
              </div>

              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search by customer name, email, phone, city..."
                className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none w-72"
              />
              <select
                aria-label="Filter customers by join date"
                value={customerDateRange}
                onChange={(e) => setCustomerDateRange(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-mono text-white focus:outline-none"
              >
                <option value="today">Today</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="all">All</option>
              </select>
            </div>

            {/* View 1: Customer Profiles */}
            {customerSubView === 'customers' && (
              <div className="border border-zinc-800 overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-zinc-900 border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="p-3">CUSTOMER</th>
                      <th className="p-3">CONTACT</th>
                      <th className="p-3">JOINED</th>
                      <th className="p-3">LOCATION</th>
                      <th className="p-3">ORDERS</th>
                      <th className="p-3">TOTAL SPENT</th>
                      <th className="p-3">MEMBERSHIP</th>
                      <th className="p-3 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {filteredCustomers.map((c) => (
                        <tr key={c.id || c.email} className="hover:bg-zinc-900/50">
                          <td className="p-3 font-bold text-white flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] text-zinc-300 font-mono">
                              {(c.name || 'C')[0]}
                            </span>
                            <span>{c.name}</span>
                          </td>
                          <td className="p-3 text-zinc-300">
                            <div>{maskCustomerEmail(c.email)}</div>
                            <div className="text-[10px] text-zinc-500">{maskCustomerPhone(c.phone)}</div>
                          </td>
                          <td className="p-3 text-zinc-400 text-[11px]">
                            {formatAdminDateTime(c.created_at)}
                          </td>
                          <td className="p-3 text-zinc-400">
                            {c.city !== '—' ? `${c.city}, ${c.state || ''}` : '—'}
                          </td>
                          <td className="p-3 font-semibold text-white">{c.total_orders || 0}</td>
                          <td className="p-3 font-bold text-white">₹{(c.total_spent || 0).toLocaleString('en-IN')}</td>
                          <td className="p-3">
                            <span className={`text-[9px] px-2 py-0.5 font-bold uppercase tracking-wider ${
                              (c.membership_tier || '').includes('CLUB') || (c.membership_tier || '').includes('VIP')
                                ? 'bg-yellow-950 text-yellow-400 border border-yellow-800'
                                : 'bg-zinc-800 text-zinc-300'
                            }`}>
                              {c.membership_tier || 'GUEST'}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => setViewingCustomer(c)}
                              className="px-2.5 py-1 text-[10px] font-mono border border-zinc-700 hover:border-white text-zinc-200 hover:text-white uppercase transition-colors"
                            >
                              VIEW PROFILE
                            </button>
                          </td>
                        </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* View 2: Sign-in Accounts & Auth Credentials */}
            {customerSubView === 'accounts' && (
              <div className="border border-zinc-800 overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-zinc-900 border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="p-3">ACCOUNT EMAIL</th>
                      <th className="p-3">NAME</th>
                      <th className="p-3">JOINED</th>
                      <th className="p-3">AUTH PROVIDER</th>
                      <th className="p-3">ROLE</th>
                      <th className="p-3">LAST SIGN IN</th>
                      <th className="p-3 text-right">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {filteredAccounts.map((acc) => (
                      <tr key={acc.id || acc.email} className="hover:bg-zinc-900/50">
                        <td className="p-3 font-bold text-white flex items-center gap-1.5">
                          <Lock size={12} className="text-zinc-500" />
                          <span>{maskCustomerEmail(acc.email)}</span>
                        </td>
                        <td className="p-3 text-zinc-300">{acc.name || '—'}</td>
                        <td className="p-3 text-zinc-400 text-[11px]">
                          {formatAdminDateTime(acc.created_at)}
                        </td>
                        <td className="p-3">
                          <span className="text-[10px] px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-300 uppercase">
                            {acc.auth_provider || 'Email OTP'}
                          </span>
                        </td>
                        <td className="p-3 text-zinc-300">{acc.role || 'Customer'}</td>
                        <td className="p-3 text-zinc-400 text-[11px]">
                          {acc.last_sign_in ? formatAdminDateTime(acc.last_sign_in) : '—'}
                        </td>
                        <td className="p-3 text-right">
                          <span className="text-[9px] px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800 font-bold uppercase">
                            VERIFIED
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 7: STOREFRONT CMS
        ══════════════════════════════════════════════════════ */}
        {tab === 'storefront' && storefront && (
          <div className="space-y-8 max-w-[900px]">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h2 className="text-xs font-mono tracking-widest text-zinc-400 uppercase">VISUAL STOREFRONT CONTENT EDITOR</h2>
              <button
                onClick={async () => {
                  await act(
                    () =>
                      adminFetch('/api/admin/catalog/storefront', key, {
                        method: 'PUT',
                        body: JSON.stringify({ content: storefront }),
                      }),
                    'Storefront content updated and published live.'
                  );
                }}
                className="bg-white text-black px-5 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
              >
                PUBLISH STOREFRONT CHANGES
              </button>
            </div>

            {/* Announcement Bar */}
            <div className="border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
              <h3 className="text-xs font-mono tracking-widest text-zinc-300 font-bold uppercase">Announcement Ticker</h3>
              <div className="space-y-3">
                <label className="block text-[10px] font-mono text-zinc-400">TICKER TEXT</label>
                <input
                  type="text"
                  value={storefront.announcement?.text || ''}
                  onChange={(e) =>
                    setStorefront({
                      ...storefront,
                      announcement: { ...(storefront.announcement || {}), text: e.target.value },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 p-3 text-xs font-mono text-white"
                />
              </div>
            </div>

            {/* Hero Banner Section */}
            <div className="border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
              <h3 className="text-xs font-mono tracking-widest text-zinc-300 font-bold uppercase">Homepage Hero Banner</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-mono text-zinc-400 mb-1">KICKER</label>
                  <input
                    type="text"
                    value={storefront.hero?.kicker || ''}
                    onChange={(e) =>
                      setStorefront({
                        ...storefront,
                        hero: { ...(storefront.hero || {}), kicker: e.target.value },
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 p-2.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-zinc-400 mb-1">DESKTOP IMAGE PATH</label>
                  <input
                    type="text"
                    value={storefront.hero?.desktop || ''}
                    onChange={(e) =>
                      setStorefront({
                        ...storefront,
                        hero: { ...(storefront.hero || {}), desktop: e.target.value },
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 p-2.5 text-xs font-mono text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono text-zinc-400 mb-1">EDITORIAL COPY</label>
                  <textarea
                    rows={2}
                    value={storefront.hero?.copy || ''}
                    onChange={(e) =>
                      setStorefront({
                        ...storefront,
                        hero: { ...(storefront.hero || {}), copy: e.target.value },
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 p-2.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            {/* Campaign Banner Section */}
            <div className="border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
              <h3 className="text-xs font-mono tracking-widest text-zinc-300 font-bold uppercase">Campaign Section</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-mono text-zinc-400 mb-1">CAMPAIGN HEADLINE</label>
                  <input
                    type="text"
                    value={storefront.campaign?.headline || ''}
                    onChange={(e) =>
                      setStorefront({
                        ...storefront,
                        campaign: { ...(storefront.campaign || {}), headline: e.target.value },
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 p-2.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-zinc-400 mb-1">BACKGROUND IMAGE</label>
                  <input
                    type="text"
                    value={storefront.campaign?.bg || ''}
                    onChange={(e) =>
                      setStorefront({
                        ...storefront,
                        campaign: { ...(storefront.campaign || {}), bg: e.target.value },
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 p-2.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            TAB 8: AUDIT TRAIL
        ══════════════════════════════════════════════════════ */}
        {tab === 'audit' && (
          <div className="space-y-4">
            <h2 className="text-xs font-mono tracking-widest text-zinc-400 uppercase">ADMINISTRATIVE AUDIT LOG</h2>
            <div className="border border-zinc-800 divide-y divide-zinc-800/60">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3 text-xs font-mono flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-emerald-400 font-bold uppercase">{log.action}</span>
                    <span className="text-zinc-500 mx-2">·</span>
                    <span className="text-zinc-300">{log.entity_type} [{log.entity_id}]</span>
                    {log.details && (
                      <span className="text-zinc-500 block text-[10px] mt-0.5">
                        {JSON.stringify(log.details)}
                      </span>
                    )}
                  </div>
                  <div className="text-right text-[10px] text-zinc-500">
                    <span>{log.admin_identity}</span> · <span>{new Date(log.timestamp).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              ))}
              {auditLogs.length === 0 && <p className="p-6 text-center text-xs font-mono text-zinc-500">No audit logs recorded yet.</p>}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════
            PRESERVED TABS: CUSTOM REQUESTS, SUPPORT, IRL, DROPS
        ══════════════════════════════════════════════════════ */}
        {tab === 'custom' && (
          <div className="divide-y divide-zinc-800 border border-zinc-800" data-testid="admin-custom">
            {(requests || []).length === 0 && <p className="py-10 text-zinc-500 text-xs font-mono text-center">No custom requests yet.</p>}
            {(requests || []).map((r) => (
              <div key={r.ref} className="p-4 grid md:grid-cols-[1fr_auto_auto] gap-3 items-center" data-testid={`admin-req-${r.ref}`}>
                <div>
                  <p className="font-mono font-bold">{r.ref} <span className="text-zinc-500 font-normal">— {r.name} · {r.email}</span></p>
                  <p className="text-[11px] text-zinc-400 font-mono mt-0.5">{r.garment} · {r.size} · {(r.description || '').slice(0, 80)}</p>
                </div>
                <span className="text-[10px] tracking-widest font-mono text-zinc-400">{(r.status || 'received').toUpperCase()}</span>
                {REQ_NEXT[r.status || 'received'] ? (
                  <StatusButton
                    label={`MARK ${REQ_NEXT[r.status || 'received'].replace('-', ' ').toUpperCase()}`}
                    testId={`admin-advance-${r.ref}`}
                    onClick={() => act(() => adminFetch(`/api/custom-requests/${r.ref}/status`, key, { method: 'POST', body: JSON.stringify({ status: REQ_NEXT[r.status || 'received'] }) }), `${r.ref} updated.`)}
                  />
                ) : (
                  <span className="text-[10px] font-mono text-zinc-500">DONE</span>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'support' && (
          <div className="divide-y divide-zinc-800 border border-zinc-800" data-testid="admin-support">
            {(tickets || []).length === 0 && <p className="py-10 text-zinc-500 text-xs font-mono text-center">No support tickets.</p>}
            {(tickets || []).map((ticket) => (
              <div key={ticket.ticket_number} className="p-4 space-y-3" data-testid={`admin-ticket-${ticket.ticket_number}`}>
                <div className="flex items-center justify-between">
                  <p className="font-mono font-bold text-sm">{ticket.ticket_number} · Order {ticket.order_id || '—'}</p>
                  <span className="text-[10px] font-mono tracking-widest px-2 py-0.5 border border-zinc-700">{(ticket.status || 'open').toUpperCase()}</span>
                </div>
                <p className="text-xs text-zinc-400 font-mono">{ticket.description}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'irl' && (
          <div className="space-y-6" data-testid="admin-irl">
            {/* Header with Add Button */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider">
                  NALAYAK IRL & COMMUNITY ATELIER GALLERY
                </h2>
                <p className="text-xs font-mono text-zinc-400 mt-1">
                  Curate community streetwear fit pics and brand lookbooks live to the homepage.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setAddingIrl(true)}
                  className="flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase"
                >
                  <Plus size={14} />
                  <span>ADD LOOKBOOK PHOTO</span>
                </button>
              </div>
            </div>

            {irlError && (
              <p className="border border-red-900 bg-red-950/40 p-3 text-xs font-mono text-red-300" role="alert">
                {irlError}
              </p>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">TOTAL SUBMISSIONS</span>
                <span className="text-lg font-bold text-white block mt-1">{irl.length}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">All community & editorial fits</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-emerald-500 uppercase block tracking-wider">LIVE ON SITE</span>
                <span className="text-lg font-bold text-emerald-400 block mt-1">
                  {irl.filter((i) => i.status === 'approved').length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Visible on Homepage IRL grid</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-amber-500 uppercase block tracking-wider">PENDING REVIEW</span>
                <span className="text-lg font-bold text-amber-400 block mt-1">
                  {irl.filter((i) => i.status === 'pending').length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Awaiting editorial sign-off</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">COMMUNITY IMPACT</span>
                <span className="text-lg font-bold text-white block mt-1">100% RAW</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Authentic client streetwear</span>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-2 border-b border-zinc-800 pb-3">
              {[
                { id: 'ALL', label: `ALL FITS (${irl.length})` },
                { id: 'pending', label: `PENDING REVIEW (${irl.filter((i) => i.status === 'pending').length})` },
                { id: 'approved', label: `LIVE ON SITE (${irl.filter((i) => i.status === 'approved').length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setIrlFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                    irlFilter === f.id
                      ? 'bg-white text-black font-bold'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Gallery Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {irl
                .filter((item) => irlFilter === 'ALL' || item.status === irlFilter)
                .map((item) => {
                  const isApproved = item.status === 'approved';
                  const imgSrc = item.image_url?.startsWith('http') || item.image_url?.startsWith('/')
                    ? item.image_url
                    : item.image_url
                    ? `https://images.unsplash.com/${item.image_url}?w=600`
                    : '';
                  const encodedId = encodeURIComponent(item.id);
                  return (
                    <div
                      key={item.id}
                      className="border border-zinc-800 bg-zinc-900 overflow-hidden flex flex-col justify-between group"
                    >
                      <div className="relative aspect-[3/4] overflow-hidden bg-black">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.caption || item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <AdminIrlImage item={item} adminSession={key} />
                        )}
                        <span className={`absolute top-2 left-2 text-[9px] font-bold px-2 py-0.5 uppercase tracking-wider font-mono ${
                          isApproved ? 'bg-emerald-500 text-black' : 'bg-amber-500 text-black'
                        }`}>
                          {isApproved ? 'LIVE ON SITE' : 'PENDING'}
                        </span>
                        {item.city && (
                          <span className="absolute bottom-2 left-2 bg-black/75 backdrop-blur-sm text-white text-[9px] font-mono px-2 py-0.5 uppercase">
                            {item.city}
                          </span>
                        )}
                      </div>

                      <div className="p-3 text-xs font-mono space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white uppercase">{item.name || 'COMMUNITY SUBMISSION'}</span>
                            <span className="text-zinc-500 text-[10px]">{item.handle}</span>
                          </div>
                          {item.caption && (
                            <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                              {item.caption}
                            </p>
                          )}
                          {item.order_id && (
                            <p className="text-[10px] text-cyan-400 mt-1">
                              Verified Order: {item.order_id}
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                          {!isApproved ? (
                            <button
                              onClick={() =>
                                act(
                                  async () => {
                                    await adminFetch(`/api/admin/irl/${encodedId}/status`, key, {
                                      method: 'POST',
                                      body: JSON.stringify({ status: 'approved' }),
                                    });
                                    const refreshed = await adminFetch('/api/admin/irl', key);
                                    setIrl(refreshed.items || refreshed.irl || []);
                                    setIrlError('');
                                  },
                                  `Approved & published fit by ${item.name || 'community member'} to homepage.`
                                )
                              }
                              className="flex-1 bg-white text-black hover:bg-zinc-200 py-1.5 text-[10px] font-bold uppercase transition-colors text-center"
                            >
                              APPROVE & PUBLISH
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                act(
                                  async () => {
                                    await adminFetch(`/api/admin/irl/${encodedId}/status`, key, {
                                      method: 'POST',
                                      body: JSON.stringify({ status: 'pending' }),
                                    });
                                    const refreshed = await adminFetch('/api/admin/irl', key);
                                    setIrl(refreshed.items || refreshed.irl || []);
                                    setIrlError('');
                                  },
                                  `Unpublished fit by ${item.name || 'community member'}.`
                                )
                              }
                              className="flex-1 border border-zinc-700 hover:border-zinc-500 text-zinc-300 py-1.5 text-[10px] font-bold uppercase transition-colors text-center"
                            >
                              UNPUBLISH
                            </button>
                          )}

                          <button
                            onClick={() => {
                              if (window.confirm(`Delete photo submission by ${item.name}?`)) {
                                act(
                                  async () => {
                                    await adminFetch(`/api/admin/irl/${encodedId}`, key, { method: 'DELETE' });
                                    const refreshed = await adminFetch('/api/admin/irl', key);
                                    setIrl(refreshed.items || refreshed.irl || []);
                                    setIrlError('');
                                  },
                                  'Fit removed from gallery.'
                                );
                              }
                            }}
                            className="p-1.5 text-zinc-500 hover:text-red-400 border border-zinc-800"
                            title="Delete fit"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="space-y-6" data-testid="admin-reviews-panel">
            {/* Header with Google Sync and Purge Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider">
                  CUSTOMER REVIEWS & ATELIER MODERATION
                </h2>
                <p className="text-xs font-mono text-zinc-400 mt-1">
                  Inspect customer fit submissions, verify buyers, approve dispatches to storefront, and manage Google Reviews sync.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleSyncGoogle}
                  disabled={syncingGoogle}
                  className="flex items-center gap-2 bg-zinc-800 text-white border border-zinc-700 px-4 py-2 text-xs font-mono font-bold hover:bg-zinc-700 transition-colors uppercase disabled:opacity-50"
                  title="Check or sync Google Business Profile reviews"
                >
                  <RefreshCw size={13} className={syncingGoogle ? 'animate-spin' : ''} />
                  <span>{syncingGoogle ? 'SYNCING GOOGLE...' : 'SYNC GOOGLE REVIEWS'}</span>
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-zinc-500 uppercase block tracking-wider">TOTAL SUBMISSIONS</span>
                <span className="text-lg font-bold text-white block mt-1">{adminReviews.length}</span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">All customer & Google entries</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-amber-400 uppercase block tracking-wider">PENDING APPROVAL</span>
                <span className="text-lg font-bold text-amber-400 block mt-1">
                  {adminReviews.filter((r) => r.status === 'pending').length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Requires atelier review</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-emerald-400 uppercase block tracking-wider">LIVE ON STOREFRONT</span>
                <span className="text-lg font-bold text-emerald-400 block mt-1">
                  {adminReviews.filter((r) => r.status === 'approved').length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Visible to all visitors</span>
              </div>
              <div className="p-3 border border-zinc-800 bg-zinc-900/60">
                <span className="text-[10px] text-rose-400 uppercase block tracking-wider">REJECTED / SPAM</span>
                <span className="text-lg font-bold text-rose-400 block mt-1">
                  {adminReviews.filter((r) => r.status === 'rejected').length}
                </span>
                <span className="text-[9px] text-zinc-400 block mt-0.5">Hidden from public</span>
              </div>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-3">
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                {[
                  { id: 'ALL', label: `ALL (${adminReviews.length})` },
                  { id: 'pending', label: `PENDING (${adminReviews.filter((r) => r.status === 'pending').length})` },
                  { id: 'approved', label: `LIVE ON SITE (${adminReviews.filter((r) => r.status === 'approved').length})` },
                  { id: 'rejected', label: `REJECTED (${adminReviews.filter((r) => r.status === 'rejected').length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setReviewsStatusFilter(f.id)}
                    className={`px-3 py-1.5 border transition-colors uppercase ${
                      reviewsStatusFilter === f.id
                        ? 'border-white bg-white text-black font-bold'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-3 top-2.5 text-zinc-500" />
                <input
                  type="text"
                  placeholder="SEARCH REVIEWS, PIECES..."
                  value={reviewsSearch}
                  onChange={(e) => setReviewsSearch(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-xs font-mono text-white pl-9 pr-3 py-2 focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>

            {/* Review Cards Grid */}
            <div className="space-y-4">
              {adminReviews
                .filter((r) => {
                  if (reviewsStatusFilter !== 'ALL' && r.status !== reviewsStatusFilter) return false;
                  if (reviewsSearch) {
                    const q = reviewsSearch.toLowerCase();
                    const text = `${r.author || ''} ${r.piece || ''} ${r.quote || ''} ${r.highlight || ''} ${r.email || ''}`.toLowerCase();
                    if (!text.includes(q)) return false;
                  }
                  return true;
                })
                .map((rev) => (
                  <div
                    key={rev.id}
                    className="p-5 border border-zinc-800 bg-zinc-900/60 rounded flex flex-col md:flex-row md:items-start justify-between gap-5 font-mono text-xs"
                    data-testid={`admin-review-card-${rev.id}`}
                  >
                    {/* Left: Review Details */}
                    <div className="space-y-2 flex-grow max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white uppercase text-sm">{rev.author}</span>
                        {rev.email && <span className="text-zinc-500 text-[11px]">&lt;{rev.email}&gt;</span>}
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-400 text-[11px]">{rev.date || rev.created_at?.slice(0, 10)}</span>

                        {/* Status Badge */}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rev.status === 'approved'
                              ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/60'
                              : rev.status === 'pending'
                              ? 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
                              : 'bg-rose-950/80 text-rose-400 border border-rose-800/60'
                          }`}
                        >
                          {rev.status === 'approved' ? '● LIVE' : rev.status === 'pending' ? '⏳ PENDING' : '✕ REJECTED'}
                        </span>

                        {/* Source Badge */}
                        <span className="px-2 py-0.5 rounded text-[10px] bg-zinc-800 text-zinc-300 uppercase">
                          {rev.source === 'customer' ? 'CUSTOMER SUBMISSION' : rev.source === 'google' ? 'GOOGLE MAPS' : 'COMMUNITY ARCHIVE'}
                        </span>

                        {/* Verified Buyer Badge */}
                        {rev.is_verified_buyer && (
                          <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-900/40 text-emerald-300 border border-emerald-700/40 font-bold uppercase">
                            ✦ VERIFIED BUYER
                          </span>
                        )}
                      </div>

                      {/* Piece & Rating */}
                      <div className="flex items-center gap-3 pt-1">
                        <span className="text-zinc-300 font-bold uppercase">{rev.piece || 'ATELIER PIECE'}</span>
                        {rev.variant && <span className="text-zinc-500 text-[11px]">({rev.variant})</span>}
                        <span className="text-zinc-600">·</span>
                        <span className="text-amber-400 font-bold">★ {rev.rating || 5}.0</span>
                      </div>

                      {/* Highlight */}
                      <p className="font-bold text-white uppercase text-sm pt-1">
                        “{rev.highlight}”
                      </p>

                      {/* Quote */}
                      <blockquote className="text-zinc-300 font-sans text-xs leading-relaxed bg-black/40 p-3 rounded border border-zinc-800/60">
                        “{rev.quote}”
                      </blockquote>
                    </div>

                    {/* Right: Actions Toolbar */}
                    <div className="flex md:flex-col items-center md:items-end gap-2 flex-shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-800">
                      {rev.status !== 'approved' && (
                        <button
                          onClick={() => handleApproveReview(rev.id)}
                          className="w-full sm:w-auto px-3 py-1.5 bg-emerald-600 text-white text-[11px] font-bold uppercase hover:bg-emerald-500 transition-colors"
                        >
                          APPROVE & PUBLISH
                        </button>
                      )}

                      {rev.status !== 'rejected' && (
                        <button
                          onClick={() => handleRejectReview(rev.id)}
                          className="w-full sm:w-auto px-3 py-1.5 bg-zinc-800 text-zinc-300 text-[11px] font-bold uppercase hover:bg-zinc-700 hover:text-white transition-colors"
                        >
                          REJECT
                        </button>
                      )}

                      <button
                        onClick={() => handleToggleVerifiedBuyer(rev)}
                        className="w-full sm:w-auto px-3 py-1.5 border border-zinc-700 text-zinc-300 text-[11px] uppercase hover:border-zinc-500 transition-colors"
                        title="Toggle Verified Buyer status"
                      >
                        {rev.is_verified_buyer ? 'UNVERIFY BUYER' : '✦ VERIFY BUYER'}
                      </button>

                      <button
                        onClick={() => handleDeleteReview(rev.id)}
                        className="w-full sm:w-auto px-3 py-1.5 text-rose-400 hover:text-rose-300 text-[11px] uppercase transition-colors"
                        title="Permanently delete review"
                      >
                        DELETE
                      </button>
                    </div>
                  </div>
                ))}

              {adminReviews.filter((r) => {
                if (reviewsStatusFilter !== 'ALL' && r.status !== reviewsStatusFilter) return false;
                if (reviewsSearch) {
                  const q = reviewsSearch.toLowerCase();
                  const text = `${r.author || ''} ${r.piece || ''} ${r.quote || ''} ${r.highlight || ''} ${r.email || ''}`.toLowerCase();
                  if (!text.includes(q)) return false;
                }
                return true;
              }).length === 0 && (
                <div className="py-12 text-center text-zinc-500 font-mono text-xs border border-dashed border-zinc-800 rounded">
                  NO REVIEWS MATCHING THIS FILTER
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'community' && (
          <AdminCommunity adminFetch={adminFetch} adminKey={key} />
        )}

        {tab === 'drops' && (
          <div className="p-6 border border-zinc-800 text-center font-mono text-xs text-zinc-400 space-y-4">
            <p>BROADCAST DROP ALERTS TO REGISTERED VIP MEMBERS</p>
            <button
              onClick={() => {
                if (window.confirm('Broadcast live drop email to all registered members?')) {
                  act(
                    () => adminFetch('/api/drops/go-live', key, { method: 'POST', body: JSON.stringify({ drop_slug: 'the-chaos-edit' }) }),
                    'Drop alerts dispatched.'
                  );
                }
              }}
              className="bg-white text-black px-4 py-2 font-bold uppercase"
            >
              TRIGGER DROP VIP NOTIFICATION
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════
          MODAL: PRODUCT EDITOR & VARIANT BUILDER
      ══════════════════════════════════════════════════════ */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Sticky Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-zinc-900/95 backdrop-blur z-20 shrink-0">
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                  <h2 className="text-sm font-mono tracking-widest font-bold uppercase text-white">
                    {editingProduct.id ? `EDIT PIECE: ${editingProduct.name || 'UNTITLED'}` : 'CREATE NEW PIECE'}
                  </h2>
                  <p className="text-[10px] text-zinc-500 font-mono">
                    {(editingProduct.category || 'TEES').toUpperCase()} · {(editingProduct.gender || 'UNISEX').toUpperCase()} · {(editingProduct.status || 'ACTIVE').toUpperCase()}
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setEditingProduct(null)} 
                className="text-zinc-400 hover:text-white p-1.5 hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-colors"
                title="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body with High-Contrast Accessible Scrollbar */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 admin-scroll overscroll-contain">

            <div className="grid sm:grid-cols-2 gap-4 text-xs font-mono">
              <div>
                <label className="block text-zinc-400 mb-1">TITLE</label>
                <input
                  type="text"
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value.toUpperCase() })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">SLUG</label>
                <input
                  type="text"
                  value={editingProduct.slug || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, slug: e.target.value })}
                  placeholder="auto-generated-if-empty"
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">PRICE (₹)</label>
                <input
                  type="number"
                  value={editingProduct.price || 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: parseInt(e.target.value) || 0 })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white font-bold"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">COMPARE AT PRICE (₹)</label>
                <input
                  type="number"
                  value={editingProduct.compareAt || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, compareAt: e.target.value ? parseInt(e.target.value) : null })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">CATEGORY</label>
                <select
                  value={editingProduct.category || 'tees'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white uppercase font-mono"
                >
                  {categories.length > 0 ? (
                    categories.map((c) => (
                      <option key={c.slug || c.id} value={c.slug || c.id}>
                        {(c.title || c.name || c.slug).toUpperCase()}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="tees">TEES</option>
                      <option value="hoodies">HOODIES</option>
                      <option value="shirts">SHIRTS</option>
                      <option value="bottoms">BOTTOMS</option>
                      <option value="accessories">ACCESSORIES</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">GENDER</label>
                <select
                  value={editingProduct.gender || 'unisex'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, gender: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                >
                  <option value="unisex">UNISEX</option>
                  <option value="men">MEN</option>
                  <option value="women">WOMEN</option>
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">BADGE</label>
                <input
                  type="text"
                  value={editingProduct.badge || ''}
                  placeholder="NEW, BEST SELLER, LIMITED, etc."
                  onChange={(e) => setEditingProduct({ ...editingProduct, badge: e.target.value || null })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">STATUS</label>
                <select
                  value={editingProduct.status || 'active'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, status: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                >
                  <option value="active">ACTIVE (PUBLISHED ON STORE)</option>
                  <option value="draft">DRAFT (HIDDEN)</option>
                  <option value="archived">ARCHIVED</option>
                </select>
              </div>

              {/* Collection Mapping */}
              <div className="sm:col-span-2 border border-zinc-800 p-3 bg-zinc-950 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-zinc-300 font-bold uppercase text-[11px] flex items-center gap-1.5">
                    <Layers size={13} className="text-white" />
                    <span>MAP TO COLLECTIONS & DROPS</span>
                  </label>
                  <span className="text-[10px] text-zinc-500">
                    {(editingProduct.collections || []).length} collections mapped
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400">
                  Select which curated collections (e.g. The Chaos Edit, After Hours, Everyday Nalayak) will feature this piece.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
                  {collections.map((col) => {
                    const mapped = (editingProduct.collections || []).includes(col.slug);
                    return (
                      <button
                        key={col.slug}
                        type="button"
                        onClick={() => {
                          const current = editingProduct.collections || [];
                          const updated = mapped
                            ? current.filter((s) => s !== col.slug)
                            : [...current, col.slug];
                          setEditingProduct({ ...editingProduct, collections: updated });
                        }}
                        className={`p-2 border text-left flex items-center justify-between transition-colors ${
                          mapped
                            ? 'border-white bg-zinc-800 text-white font-bold'
                            : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        <span className="truncate text-[10px] uppercase">{col.title}</span>
                        {mapped ? <CheckCircle2 size={12} className="text-white shrink-0 ml-1" /> : <Plus size={12} className="text-zinc-600 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Storefront Placement Toggles */}
              <div className="sm:col-span-2 border border-zinc-800 p-3 bg-zinc-950 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2.5 p-2 bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.newArrival)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, newArrival: e.target.checked })}
                    className="accent-white h-4 w-4 rounded"
                  />
                  <div>
                    <span className="text-[11px] font-bold text-white block uppercase">NEW IN LANDING</span>
                    <span className="text-[9px] text-zinc-400 block">Show in /new-arrivals</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.bestSeller)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, bestSeller: e.target.checked })}
                    className="accent-white h-4 w-4 rounded"
                  />
                  <div>
                    <span className="text-[11px] font-bold text-white block uppercase">BEST SELLER</span>
                    <span className="text-[9px] text-zinc-400 block">Featured as Most Wanted</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, featured: e.target.checked })}
                    className="accent-white h-4 w-4 rounded"
                  />
                  <div>
                    <span className="text-[11px] font-bold text-white block uppercase">HOMEPAGE HERO</span>
                    <span className="text-[9px] text-zinc-400 block">Editorial homepage placement</span>
                  </div>
                </label>
              </div>

              {/* Available Sizes Picker */}
              <div className="sm:col-span-2 border border-zinc-800 p-3 bg-zinc-950 space-y-2">
                <label className="block text-zinc-300 font-bold uppercase text-[11px]">OFFERED SIZES</label>
                <div className="flex flex-wrap gap-2">
                  {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'OS'].map((sz) => {
                    const active = (editingProduct.sizes || []).includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          const current = editingProduct.sizes || [];
                          const updated = active
                            ? current.filter((s) => s !== sz)
                            : [...current, sz];
                          setEditingProduct({ ...editingProduct, sizes: updated });
                        }}
                        className={`px-3 py-1.5 border text-xs font-mono font-bold uppercase transition-colors ${
                          active
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-600'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Colors Swatches Manager */}
              <div className="sm:col-span-2 border border-zinc-800 p-3 bg-zinc-950 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-zinc-300 font-bold uppercase text-[11px]">COLOR SWATCHES</label>
                  <button
                    type="button"
                    onClick={() => {
                      const name = window.prompt('Color name (e.g. COBALT BLUE, CHALK WHITE):');
                      if (!name) return;
                      const hex = window.prompt('Color hex code (e.g. #1035FF, #F4F1EA):', '#0a0a0a') || '#0a0a0a';
                      setEditingProduct({
                        ...editingProduct,
                        colors: [...(editingProduct.colors || []), { name: name.toUpperCase(), hex }],
                      });
                    }}
                    className="text-[10px] text-zinc-300 hover:text-white underline font-mono uppercase"
                  >
                    + ADD COLOR SWATCH
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(editingProduct.colors || []).map((col, cIdx) => (
                    <div
                      key={cIdx}
                      className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-2.5 py-1 text-xs"
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-zinc-700" style={{ backgroundColor: col.hex }} />
                      <span className="text-zinc-200 font-bold">{col.name}</span>
                      <span className="text-zinc-500 font-mono text-[10px]">{col.hex}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct({
                            ...editingProduct,
                            colors: editingProduct.colors.filter((_, i) => i !== cIdx),
                          });
                        }}
                        className="text-zinc-500 hover:text-red-400 ml-1"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-zinc-400 mb-1">SEARCH & EDITORIAL TAGS (COMMA-SEPARATED)</label>
                <input
                  type="text"
                  value={Array.isArray(editingProduct.tags) ? editingProduct.tags.join(', ') : (editingProduct.tags || '')}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const parsed = raw.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
                    setEditingProduct({ ...editingProduct, tags: parsed });
                  }}
                  placeholder="oversized, heavyweight, 240-gsm, acid-wash, brutalist, aw26"
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-zinc-400 mb-1">EDITORIAL DESCRIPTION</label>
                <textarea
                  rows={2}
                  value={editingProduct.desc || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, desc: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div className="sm:col-span-2 border border-zinc-800 bg-zinc-950 p-3 space-y-3">
                <div>
                  <label className="block text-zinc-300 font-bold text-xs">TRUE 360° PRODUCT VIEW</label>
                  <p className="mt-1 text-[10px] text-zinc-500">
                    Add this piece's real GLB/GLTF model or at least 12 ordered turntable frames. Gallery photos are not used as spin frames.
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">3D MODEL URL (GLB / GLTF)</label>
                  <input
                    type="text"
                    value={editingProduct.modelUrl || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, modelUrl: e.target.value || null })}
                    placeholder="https://.../product-model.glb"
                    className="w-full bg-zinc-900 border border-zinc-800 p-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">360° FRAME URLS (ONE PER LINE, CLOCKWISE ORDER)</label>
                  <textarea
                    rows={4}
                    value={(editingProduct.spinImages || []).join('\n')}
                    onChange={(e) => setEditingProduct({
                      ...editingProduct,
                      spinImages: e.target.value.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
                    })}
                    placeholder={'/uploads/product-spin-01.jpg\n/uploads/product-spin-02.jpg\n...'}
                    className="w-full bg-zinc-900 border border-zinc-800 p-2 text-xs text-white font-mono"
                  />
                  <p className="mt-1 text-[9px] text-zinc-500">
                    {(editingProduct.spinImages || []).length} frames · 12 minimum for the 360° control to appear.
                  </p>
                </div>
              </div>

              {/* Media Uploader */}
              <div className="sm:col-span-2 border border-zinc-800 p-3 bg-zinc-950 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-zinc-300 font-bold block text-xs">PRODUCT MEDIA ASSETS</label>
                    <span className="text-[10px] text-zinc-500">First image is the primary cover. Upload photo files or paste URLs below.</span>
                  </div>
                  <label className="cursor-pointer bg-white hover:bg-zinc-200 text-black px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto transition-colors">
                    <Upload size={13} />
                    <span>UPLOAD PHOTOS</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        if (files.length === 0) return;
                        toast.info(`Uploading ${files.length} photo${files.length > 1 ? 's' : ''}...`);
                        const uploadedUrls = [];
                        for (const file of files) {
                          const formData = new FormData();
                          formData.append('file', file);
                          try {
                            const res = await fetch(`${API()}/api/admin/catalog/media/upload`, {
                              method: 'POST',
                              headers: {
                                'X-Admin-Session': key || '',
                              },
                              body: formData,
                            });
                            if (res.ok) {
                              const data = await res.json();
                              if (data.url) uploadedUrls.push(data.url);
                            }
                          } catch (err) {
                            console.error('File upload error:', err);
                          }
                        }
                        if (uploadedUrls.length > 0) {
                          setEditingProduct((prev) => ({
                            ...prev,
                            images: [...(prev.images || []), ...uploadedUrls],
                          }));
                          toast.success(`Added ${uploadedUrls.length} photo${uploadedUrls.length > 1 ? 's' : ''}`);
                        } else {
                          toast.error('Image upload failed.');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    id="admin_img_url_input"
                    placeholder="Or paste image URL / public path (e.g. /editorial/... or https://...)"
                    className="flex-1 bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white placeholder-zinc-500 font-mono"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = e.target.value.trim();
                        if (val) {
                          setEditingProduct((prev) => ({
                            ...prev,
                            images: [...(prev.images || []), val],
                          }));
                          e.target.value = '';
                          toast.success('Image added');
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const input = document.getElementById('admin_img_url_input');
                      const val = input?.value?.trim();
                      if (val) {
                        setEditingProduct((prev) => ({
                          ...prev,
                          images: [...(prev.images || []), val],
                        }));
                        input.value = '';
                        toast.success('Image added');
                      }
                    }}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white px-3 py-1.5 text-xs font-mono font-bold"
                  >
                    + ADD URL
                  </button>
                </div>
                <div className="flex flex-wrap gap-3">
                  {(editingProduct.images || []).map((imgUrl, idx) => {
                    const isCover = idx === 0;
                    return (
                      <div key={idx} className={`relative group w-24 h-32 border ${isCover ? 'border-emerald-500 ring-1 ring-emerald-500/50' : 'border-zinc-800'} bg-zinc-900 flex flex-col justify-between overflow-hidden`}>
                        <img
                          src={imgUrl.startsWith('http') || imgUrl.startsWith('/') ? imgUrl : `https://images.unsplash.com/${imgUrl}?w=200`}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        {isCover && (
                          <span className="absolute top-1 left-1 bg-emerald-500 text-black text-[8px] font-bold px-1.5 py-0.5 tracking-wider uppercase">
                            PRIMARY
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-black/80 backdrop-blur-sm p-1 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                          {!isCover && (
                            <button
                              type="button"
                              onClick={() => {
                                const newImgs = [...editingProduct.images];
                                const [selected] = newImgs.splice(idx, 1);
                                newImgs.unshift(selected);
                                setEditingProduct({ ...editingProduct, images: newImgs });
                                toast.success('Set as primary cover image');
                              }}
                              className="text-[8px] text-zinc-300 hover:text-white uppercase font-bold"
                            >
                              MAKE COVER
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                images: editingProduct.images.filter((_, i) => i !== idx),
                              })
                            }
                            className="bg-red-600/80 hover:bg-red-600 text-white p-1 ml-auto"
                            title="Delete image"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {(editingProduct.images || []).length === 0 && (
                    <div className="w-full py-8 text-center border border-dashed border-zinc-800 bg-zinc-950/40 text-zinc-500 text-xs">
                      No images added yet. Click &quot;UPLOAD IMAGE FILE&quot; above to select your product photography.
                    </div>
                  )}
                </div>
              </div>
            </div>

            </div>

            {/* Sticky Footer */}
            <div className="border-t border-zinc-800 px-6 py-4 bg-zinc-950/95 backdrop-blur flex items-center justify-between gap-3 shrink-0 z-20">
              <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-400">
                <span><strong className="text-white">{(editingProduct.images || []).length}</strong> photos</span>
                <span>·</span>
                <span><strong className="text-white">{(editingProduct.sizes || []).length}</strong> sizes</span>
                <span>·</span>
                <span><strong className="text-white">₹{editingProduct.price || 0}</strong></span>
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white font-mono text-xs hover:bg-zinc-900 transition-colors"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!editingProduct.name.trim()) {
                      toast.error('Product title is required.');
                      return;
                    }
                    const method = editingProduct.id ? 'PUT' : 'POST';
                    const endpoint = editingProduct.id
                      ? `/api/admin/catalog/products/${editingProduct.id}`
                      : '/api/admin/catalog/products';

                    await act(
                      () => adminFetch(endpoint, key, { method, body: JSON.stringify(editingProduct) }),
                      `Saved product ${editingProduct.name}`
                    );
                    setEditingProduct(null);
                  }}
                  className="bg-white text-black px-6 py-2 text-xs font-mono font-bold hover:bg-zinc-200 transition-colors uppercase shadow-md flex items-center gap-1.5"
                >
                  <Check size={14} />
                  <span>SAVE PIECE</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          MODAL: ORDER FULFILLMENT & TRACKING
      ══════════════════════════════════════════════════════ */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Sticky Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-zinc-900/95 backdrop-blur shrink-0 z-20">
              <div>
                <p className="text-xs font-mono text-zinc-400">ORDER FULFILLMENT</p>
                <h2 className="text-base font-mono font-bold text-white">{selectedOrder.order_id}</h2>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-zinc-500 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6 admin-scroll overscroll-contain">


            <div className="space-y-4 text-xs font-mono">
              <div className="p-3 bg-zinc-950 border border-zinc-800">
                <p className="text-zinc-400 text-[10px] mb-1">SHIPPING DESTINATION</p>
                <p className="text-white font-bold">{selectedOrder.name} ({selectedOrder.phone})</p>
                <p className="text-zinc-400 mt-1">{selectedOrder.shipping_address}</p>
                <p className="text-zinc-400 mt-1">
                  {[selectedOrder.shipping_city, selectedOrder.shipping_state, selectedOrder.shipping_pincode].filter(Boolean).join(', ')}
                </p>
                <p className="text-zinc-500 text-[10px] mt-1">{selectedOrder.email}</p>
              </div>

              <div className="space-y-2">
                <p className="text-zinc-400 text-[10px]">ORDER ITEMS</p>
                {(selectedOrder.items || []).map((i, idx) => (
                  <div key={idx} className="flex justify-between border-b border-zinc-800 py-1.5">
                    <span>{i.name} ({i.size} · {i.color}) × {i.qty}</span>
                    <span className="text-white font-bold">₹{(i.price || 0) * (i.qty || 1)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold pt-2 text-white">
                  <span>TOTAL CHARGED</span>
                  <span>₹{selectedOrder.total}</span>
                </div>
              </div>

              {/* Payment Details in Modal */}
              <div className="p-3 bg-zinc-950 border border-zinc-800 space-y-1">
                <span className="text-zinc-500 text-[10px] uppercase block tracking-wider">PAYMENT AUDIT TRAIL</span>
                <div className="flex flex-wrap items-center justify-between text-xs pt-1">
                  <span>Method: <strong className="text-white">{selectedOrder.payment_method || 'Cashfree'}</strong></span>
                  <span className={`px-2 py-0.5 font-bold uppercase text-[9px] ${
                    (selectedOrder.payment_status || 'PAID') === 'PAID'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : 'bg-amber-950 text-amber-400 border border-amber-800'
                  }`}>
                    {selectedOrder.payment_status || (selectedOrder.payment_method?.includes('COD') ? 'PENDING' : 'PAID')}
                  </span>
                </div>
                {selectedOrder.cashfree_payment_id && (
                  <p className="text-[10px] text-zinc-400 mt-1 font-mono">
                    Cashfree ID: {selectedOrder.cashfree_payment_id}
                  </p>
                )}
              </div>

              {/* Direct Customer Tracking Portal Link */}
              <div className="flex items-center justify-between p-2.5 bg-zinc-950 border border-zinc-800">
                <div className="flex items-center gap-2">
                  <Truck size={14} className="text-cyan-400" />
                  <span className="text-zinc-300 text-xs">Customer Tracking View</span>
                </div>
                <a
                  href={`/track/${selectedOrder.order_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-400 hover:text-cyan-300 underline uppercase"
                >
                  <span>OPEN LIVE TRACKING PORTAL</span>
                  <ArrowUpRight size={11} />
                </a>
              </div>

              <div className="pt-4 border-t border-zinc-800 space-y-3">
                <p className="text-[10px] tracking-widest text-zinc-400">SHIPROCKET FULFILLMENT</p>
                <p className="text-[11px] text-zinc-500">
                  Payment: {selectedOrder.payment_status || 'UNVERIFIED'} · Shipping: {shiprocketStatusLabel(selectedOrder.shipping_status)}
                </p>
                <button
                  type="button"
                  disabled={testingShiprocketConnection}
                  onClick={testShiprocketConnection}
                  className="w-full border border-zinc-700 text-zinc-300 px-4 py-2 text-xs font-mono disabled:opacity-50"
                >
                  {testingShiprocketConnection ? 'TESTING SHIPROCKET API…' : 'TEST SHIPROCKET API CONNECTION'}
                </button>
                {shiprocketConnection?.authenticated && (
                  <p className="text-[11px] text-emerald-400">
                    API authentication succeeded · token renews before expiry.
                  </p>
                )}
                {selectedOrder.shiprocket_error && (
                  <p className="text-xs text-amber-400 border border-amber-900/70 bg-amber-950/20 p-2" role="status">
                    Shiprocket error: {selectedOrder.shiprocket_error}
                  </p>
                )}
                {!selectedOrderCanShiprocket && (
                  <p className="text-xs text-amber-400">
                    {selectedOrder.payment_method === 'Cash on Delivery (COD)'
                      ? 'Shipment actions unlock after COD order inventory is reserved.'
                      : 'Shipment actions unlock only after Cashfree payment is verified.'}
                  </p>
                )}
                {selectedOrderCanShiprocket && !selectedOrder.shiprocket_shipment_id && (
                  selectedOrder.shipping_status === 'inventory_review' ? (
                    <p className="text-xs text-amber-300 border border-amber-800 bg-amber-950/30 p-3" role="status">
                      Inventory could not be confirmed for this order. Shipment creation is blocked; reconcile stock and arrange a customer resolution before fulfillment.
                    </p>
                  ) : ['creation_uncertain', 'creating'].includes(selectedOrder.shipping_status) ? (
                    <button
                      type="button"
                      onClick={() => runShiprocketAction(
                        `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/reconcile`,
                        { method: 'POST' },
                        'Shiprocket order reconciled.'
                      )}
                      className="w-full border border-amber-700 text-amber-300 px-4 py-3 text-xs font-mono font-bold"
                    >
                      {selectedOrder.shipping_status === 'creating'
                        ? 'CHECK SHIPROCKET ORDER STATUS'
                        : 'RECONCILE SHIPROCKET ORDER'}
                    </button>
                  ) : ['ready', 'shipment_failed'].includes(selectedOrder.shipping_status) ? (
                    <button
                      type="button"
                      disabled={selectedOrder.shipping_status === 'creating'}
                      onClick={() => runShiprocketAction(
                        `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/create`,
                        { method: 'POST' },
                        selectedOrder.shipping_status === 'shipment_failed'
                          ? 'Shiprocket order retry succeeded.'
                          : 'Shiprocket order created.'
                      )}
                      className="w-full bg-cyan-700 text-white px-4 py-3 text-xs font-mono font-bold disabled:opacity-50"
                    >
                      {selectedOrder.shipping_status === 'shipment_failed'
                        ? 'RETRY SHIPROCKET ORDER'
                        : 'CREATE SHIPROCKET ORDER'}
                    </button>
                  ) : (
                    <p className="text-xs text-amber-400" role="status">
                      Shipment creation is unavailable until inventory checks finish. Current status: {shiprocketStatusLabel(selectedOrder.shipping_status)}.
                    </p>
                  )
                )}
                {selectedOrder.shiprocket_shipment_id &&
                  !selectedOrder.shiprocket_awb &&
                  selectedOrder.shipping_status !== 'awb_assignment_uncertain' && (
                  <>
                    <button
                      type="button"
                      onClick={() => runShiprocketAction(
                        `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/couriers`,
                        { method: 'GET' },
                        'Available couriers loaded.'
                      )}
                      className="w-full border border-cyan-700 text-cyan-300 px-4 py-2 text-xs font-mono"
                    >
                      FIND AVAILABLE COURIERS
                    </button>
                    {shiprocketCouriers.length > 0 && (
                      <div className="flex gap-2">
                        <select
                          value={shiprocketCourierId}
                          onChange={(event) => setShiprocketCourierId(event.target.value)}
                          className="flex-1 bg-zinc-950 border border-zinc-800 p-2 text-white text-xs"
                        >
                          <option value="">SELECT COURIER</option>
                          {shiprocketCouriers.map((courier) => (
                            <option key={courier.courier_company_id} value={courier.courier_company_id}>
                              {courier.courier_name} · ₹{courier.rate} · {courier.etd || 'ETA unavailable'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!shiprocketCourierId}
                          onClick={() => runShiprocketAction(
                            `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/awb`,
                            { method: 'POST', body: JSON.stringify({ courier_id: Number(shiprocketCourierId) }) },
                            'AWB assigned.'
                          )}
                          className="bg-white text-black px-3 text-xs font-mono font-bold disabled:opacity-50"
                        >
                          {selectedOrder.shipping_status === 'awb_failed' ? 'RETRY AWB' : 'ASSIGN AWB'}
                        </button>
                      </div>
                    )}
                  </>
                )}
                {selectedOrder.shipping_status === 'awb_assignment_uncertain' && (
                  <p className="text-xs text-amber-400">
                    AWB status needs Shiprocket reconciliation before retrying.
                  </p>
                )}
                {selectedOrder.shiprocket_awb && (
                  <>
                    <p className="text-xs text-cyan-300 font-mono">
                      {selectedOrder.shiprocket_courier_name || 'Shiprocket'} · AWB {selectedOrder.shiprocket_awb}
                      {selectedOrder.shiprocket_courier_rate != null && ` · ₹${selectedOrder.shiprocket_courier_rate}`}
                    </p>
                    <button
                      type="button"
                      onClick={() => runShiprocketAction(
                        `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/tracking`,
                        { method: 'POST' },
                        'Shipment tracking refreshed.'
                      )}
                      className="w-full border border-cyan-800 text-cyan-300 px-4 py-2 text-xs font-mono"
                    >
                      REFRESH TRACKING
                    </button>
                  </>
                )}
                {selectedOrder.shiprocket_awb && !selectedOrder.shiprocket_label_url &&
                  !['label_generating', 'label_uncertain'].includes(selectedOrder.shipping_status) && (
                  <button
                    type="button"
                    onClick={() => runShiprocketAction(
                      `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/label`,
                      { method: 'POST' },
                      'Shipping label generated.'
                    )}
                    className="w-full border border-zinc-700 text-white px-4 py-2 text-xs font-mono"
                  >
                    {selectedOrder.shipping_status === 'label_failed' ? 'RETRY LABEL GENERATION' : 'GENERATE LABEL'}
                  </button>
                )}
                {selectedOrder.shiprocket_label_url && (
                  <a
                    href={selectedOrder.shiprocket_label_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-cyan-300 text-xs underline"
                  >
                    OPEN SHIPPING LABEL
                  </a>
                )}
                {selectedOrder.shiprocket_label_url &&
                  ['label_ready', 'pickup_failed'].includes(selectedOrder.shipping_status) && (
                  <button
                    type="button"
                    onClick={() => runShiprocketAction(
                      `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/pickup`,
                      { method: 'POST' },
                      'Pickup scheduled with Shiprocket.'
                    )}
                    className="w-full bg-cyan-700 text-white px-4 py-3 text-xs font-mono font-bold"
                  >
                    {selectedOrder.shipping_status === 'pickup_failed' ? 'RETRY PICKUP REQUEST' : 'SCHEDULE PICKUP'}
                  </button>
                )}
                {['creation_uncertain', 'awb_assignment_uncertain', 'label_uncertain', 'pickup_uncertain', 'cancellation_uncertain'].includes(selectedOrder.shipping_status) && (
                  <p className="text-xs text-amber-400">
                    Do not retry an uncertain operation. Reconcile its status in Shiprocket first to avoid duplicate fulfillment actions.
                  </p>
                )}
                {selectedOrder.shiprocket_order_id &&
                  !selectedOrder.shiprocket_awb &&
                  ['shipment_created', 'cancel_failed'].includes(selectedOrder.shipping_status) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Cancel this Shiprocket order? This cannot be undone.')) {
                        runShiprocketAction(
                          `/api/admin/orders/${encodeURIComponent(selectedOrder.order_id)}/shiprocket/cancel`,
                          { method: 'POST' },
                          'Shiprocket order cancelled.'
                        );
                      }
                    }}
                    className="w-full border border-red-900 text-red-300 px-4 py-2 text-xs font-mono"
                  >
                    {selectedOrder.shipping_status === 'cancel_failed' ? 'RETRY SHIPROCKET CANCELLATION' : 'CANCEL SHIPROCKET ORDER'}
                  </button>
                )}
              </div>
            </div>

            </div>

            {/* Sticky Footer */}
            <div className="border-t border-zinc-800 px-6 py-4 bg-zinc-950/95 backdrop-blur flex justify-end gap-3 shrink-0 z-20">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white font-mono text-xs hover:bg-zinc-900 transition-colors"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          MODAL: DISCOUNT / COUPON EDITOR
      ══════════════════════════════════════════════════════ */}
      {editingDiscount && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-lg p-6 space-y-5 text-xs font-mono">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="font-bold text-white uppercase">{editingDiscount.code ? `EDIT: ${editingDiscount.code}` : 'NEW COUPON'}</h2>
              <button onClick={() => setEditingDiscount(null)} className="text-zinc-500 hover:text-white"><X size={18} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-zinc-400 mb-1">COUPON CODE (UPPERCASE)</label>
                <input
                  type="text"
                  value={editingDiscount.code || ''}
                  onChange={(e) => setEditingDiscount({ ...editingDiscount, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. VIP20, DROP500"
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">DISCOUNT TYPE</label>
                  <select
                    value={editingDiscount.discount_type || 'percentage'}
                    onChange={(e) => setEditingDiscount({ ...editingDiscount, discount_type: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  >
                    <option value="percentage">PERCENTAGE (%)</option>
                    <option value="fixed">FLAT CASH (₹)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">VALUE</label>
                  <input
                    type="number"
                    value={editingDiscount.value || 0}
                    onChange={(e) => setEditingDiscount({ ...editingDiscount, value: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">MIN ORDER (₹)</label>
                  <input
                    type="number"
                    value={editingDiscount.min_order_amount || 0}
                    onChange={(e) => setEditingDiscount({ ...editingDiscount, min_order_amount: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">MAX DISCOUNT (₹, Optional)</label>
                  <input
                    type="number"
                    value={editingDiscount.max_discount || ''}
                    onChange={(e) => setEditingDiscount({ ...editingDiscount, max_discount: e.target.value ? parseFloat(e.target.value) : null })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="coupon-active-toggle"
                  checked={editingDiscount.is_active}
                  onChange={(e) => setEditingDiscount({ ...editingDiscount, is_active: e.target.checked })}
                  className="w-4 h-4"
                />
                <label htmlFor="coupon-active-toggle" className="text-zinc-300">Coupon is active and redeemable</label>
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-4 flex justify-end gap-3">
              <button onClick={() => setEditingDiscount(null)} className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white">
                CANCEL
              </button>
              <button
                onClick={async () => {
                  if (!editingDiscount.code.trim()) {
                    toast.error('Coupon code is required.');
                    return;
                  }
                  await act(
                    () => adminFetch('/api/admin/catalog/discounts', key, { method: 'POST', body: JSON.stringify(editingDiscount) }),
                    `Coupon ${editingDiscount.code} saved.`
                  );
                  setEditingDiscount(null);
                }}
                className="bg-white text-black px-6 py-2 font-bold uppercase hover:bg-zinc-200"
              >
                SAVE COUPON
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          MODAL: COLLECTION EDITOR
      ══════════════════════════════════════════════════════ */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-xs font-mono">
            {/* Sticky Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-zinc-900/95 backdrop-blur shrink-0 z-20">
              <div>
                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">CATEGORY STUDIO</p>
                <h2 className="text-base font-bold text-white uppercase font-mono">
                  {editingCategory.slug ? `EDIT CATEGORY: ${editingCategory.title || editingCategory.name || editingCategory.slug}` : 'NEW CATEGORY'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="text-zinc-500 hover:text-white p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 admin-scroll overscroll-contain">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">CATEGORY TITLE *</label>
                <input
                  type="text"
                  placeholder="e.g. TEES, HOODIES, SHIRTS, BOMBERS"
                  value={editingCategory.title || editingCategory.name || ''}
                  onChange={(e) => {
                    const title = e.target.value.toUpperCase();
                    const updates = { ...editingCategory, title, name: title };
                    if (!editingCategory.id && (!editingCategory.slug || editingCategory.slug === (editingCategory.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''))) {
                      updates.slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                    }
                    setEditingCategory(updates);
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2.5 text-white font-bold focus:border-white outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">SLUG (URL PATH) *</label>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 px-2.5 focus-within:border-white">
                  <span className="text-zinc-500">/</span>
                  <input
                    type="text"
                    placeholder="tees"
                    value={editingCategory.slug || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                    className="w-full bg-transparent p-2 text-white outline-none"
                  />
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">Used in storefront URL: e.g. /{editingCategory.slug || 'category-name'}</p>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">SPECIFICATION / SUBTITLE</label>
                <input
                  type="text"
                  placeholder="e.g. 240 GSM COMBED COTTON, HEAVYWEIGHT TWILL & RELAXED"
                  value={editingCategory.subtitle || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, subtitle: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2.5 text-white focus:border-white outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">EDITORIAL DESCRIPTION</label>
                <textarea
                  rows={2}
                  placeholder="Category editorial philosophy or cut description..."
                  value={editingCategory.desc || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, desc: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2.5 text-white focus:border-white outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">COVER IMAGE</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    placeholder="/editorial/sample.jpg or https://..."
                    value={editingCategory.image || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, image: e.target.value })}
                    className="flex-1 bg-zinc-950 border border-zinc-800 p-2 text-white focus:border-white outline-none"
                  />
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer transition-colors shrink-0">
                    <Upload size={13} />
                    <span className="text-[11px]">UPLOAD</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const fd = new FormData();
                        fd.append('file', file);
                        try {
                          const res = await fetch('/api/admin/catalog/upload-image', {
                            method: 'POST',
                            headers: { Authorization: `Bearer ${key}` },
                            body: fd,
                          });
                          const json = await res.json();
                          if (json.url) {
                            setEditingCategory((prev) => ({ ...prev, image: json.url }));
                            toast.success('Category cover uploaded.');
                          } else {
                            toast.error('Upload failed: ' + (json.detail || 'Unknown error'));
                          }
                        } catch {
                          toast.error('Network error uploading image.');
                        }
                      }}
                    />
                  </label>
                </div>
                {editingCategory.image && (
                  <div className="relative h-32 border border-zinc-800 bg-zinc-950 overflow-hidden">
                    <img
                      src={editingCategory.image}
                      alt="Category preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-zinc-400 mb-1">DISPLAY ORDER</label>
                  <input
                    type="number"
                    value={editingCategory.display_order ?? 10}
                    onChange={(e) => setEditingCategory({ ...editingCategory, display_order: parseInt(e.target.value) || 0 })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white focus:border-white outline-none"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-white">
                    <input
                      type="checkbox"
                      checked={editingCategory.is_active !== false}
                      onChange={(e) => setEditingCategory({ ...editingCategory, is_active: e.target.checked })}
                      className="accent-white h-4 w-4 cursor-pointer"
                    />
                    <span>VISIBLE ON STORE</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="border-t border-zinc-800 px-6 py-4 bg-zinc-950/95 backdrop-blur flex justify-end gap-3 shrink-0 z-20">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingCategory.title?.trim() && !editingCategory.name?.trim()) {
                    toast.error('Category title is required.');
                    return;
                  }
                  if (!editingCategory.slug?.trim()) {
                    toast.error('Category slug is required.');
                    return;
                  }
                  await act(
                    async () => {
                      const payload = {
                        ...editingCategory,
                        title: (editingCategory.title || editingCategory.name).trim().toUpperCase(),
                        name: (editingCategory.name || editingCategory.title).trim().toUpperCase(),
                        slug: editingCategory.slug.trim().toLowerCase(),
                      };
                      unmarkCategoryDeletedLocally(payload.slug);
                      await adminFetch('/api/admin/catalog/categories', key, {
                        method: 'POST',
                        body: JSON.stringify(payload),
                      });
                      const refreshed = await adminFetch('/api/admin/catalog/categories', key);
                      setCategories(refreshed.categories || []);
                      await refreshCatalog();
                    },
                    `Category "${editingCategory.title || editingCategory.slug}" saved.`
                  );
                  setEditingCategory(null);
                }}
                className="bg-white text-black px-6 py-2 font-bold uppercase hover:bg-zinc-200 transition-colors"
              >
                SAVE CATEGORY
              </button>
            </div>
          </div>
        </div>
      )}

      {editingCollection && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-xl p-6 space-y-5 text-xs font-mono">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="font-bold text-white uppercase">{editingCollection.title || 'NEW COLLECTION'}</h2>
              <button onClick={() => setEditingCollection(null)} className="text-zinc-500 hover:text-white"><X size={18} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-zinc-400 mb-1">COLLECTION TITLE</label>
                <input
                  type="text"
                  value={editingCollection.title || ''}
                  onChange={(e) => setEditingCollection({ ...editingCollection, title: e.target.value.toUpperCase() })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white font-bold"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">SLUG (URL IDENTIFIER)</label>
                <input
                  type="text"
                  value={editingCollection.slug || ''}
                  onChange={(e) => setEditingCollection({ ...editingCollection, slug: e.target.value.toLowerCase() })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">HERO BANNER IMAGE PATH</label>
                <input
                  type="text"
                  value={editingCollection.image || ''}
                  onChange={(e) => setEditingCollection({ ...editingCollection, image: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">DESCRIPTION</label>
                <textarea
                  rows={2}
                  value={editingCollection.desc || ''}
                  onChange={(e) => setEditingCollection({ ...editingCollection, desc: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-4 flex justify-end gap-3">
              <button onClick={() => setEditingCollection(null)} className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white">
                CANCEL
              </button>
              <button
                onClick={async () => {
                  if (!editingCollection.title.trim()) {
                    toast.error('Title is required');
                    return;
                  }
                  await act(
                    () => adminFetch('/api/admin/catalog/collections', key, { method: 'POST', body: JSON.stringify(editingCollection) }),
                    `Collection ${editingCollection.title} saved.`
                  );
                  setEditingCollection(null);
                }}
                className="bg-white text-black px-6 py-2 font-bold uppercase hover:bg-zinc-200"
              >
                SAVE COLLECTION
              </button>
            </div>
          </div>
        </div>
      )}
          {/* ══════════════════════════════════════════════════════
          MODAL: CUSTOMER PROFILE & ORDER HISTORY
      ══════════════════════════════════════════════════════ */}
      {viewingCustomer && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-xs font-mono">
            {/* Sticky Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-zinc-900/95 backdrop-blur shrink-0 z-20">
              <div>
                <p className="text-zinc-500 uppercase tracking-widest text-[10px]">CLIENT PROFILE</p>
                <h2 className="text-base font-bold text-white uppercase">{viewingCustomer.name}</h2>
              </div>
              <button onClick={() => setViewingCustomer(null)} className="text-zinc-500 hover:text-white p-1"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6 admin-scroll overscroll-contain">

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3 bg-zinc-950 border border-zinc-800 space-y-1">
                <span className="text-[10px] text-zinc-500 uppercase block">CONTACT INFO</span>
                <p className="text-white font-bold">{viewingCustomer.email}</p>
                <p className="text-zinc-400">{viewingCustomer.phone}</p>
                {viewingCustomer.city && viewingCustomer.city !== '—' && (
                  <p className="text-zinc-500 text-[10px] pt-1">{viewingCustomer.city}, {viewingCustomer.state} {viewingCustomer.pincode}</p>
                )}
              </div>

              <div className="p-3 bg-zinc-950 border border-zinc-800 space-y-1">
                <span className="text-[10px] text-zinc-500 uppercase block">MEMBERSHIP & VALUE</span>
                <p className="text-yellow-400 font-bold uppercase">{viewingCustomer.membership_tier || 'GUEST'}</p>
                <p className="text-zinc-400">Total Spent: ₹{(viewingCustomer.total_spent || 0).toLocaleString('en-IN')}</p>
                <p className="text-zinc-500 text-[10px]">Orders count: {viewingCustomer.total_orders || 0}</p>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">COMPLETE ORDER HISTORY</span>
              <div className="divide-y divide-zinc-800 border border-zinc-800 max-h-60 overflow-y-auto">
                {(viewingCustomer.orders || []).length === 0 && (
                  <p className="p-4 text-center text-zinc-500">No orders recorded yet.</p>
                )}
                {(viewingCustomer.orders || []).map((ord, oIdx) => (
                  <div key={oIdx} className="p-3 flex items-center justify-between hover:bg-zinc-950">
                    <div>
                      <span className="font-bold text-white block">{ord.order_id}</span>
                      <span className="text-[10px] text-zinc-500 block">
                        {ord.date ? new Date(ord.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent'} · {ord.items_count || 1} items · {(ord.status || 'placed').toUpperCase()}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-white block">₹{ord.total}</span>
                      <a
                        href={`/track/${ord.order_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-cyan-400 hover:text-cyan-300 underline uppercase"
                      >
                        VIEW TRACKING ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            </div>
            {/* Sticky Footer */}
            <div className="border-t border-zinc-800 px-6 py-4 bg-zinc-950/95 backdrop-blur flex justify-end shrink-0 z-20">
              <button
                type="button"
                onClick={() => setViewingCustomer(null)}
                className="bg-white text-black px-5 py-2 font-bold uppercase hover:bg-zinc-200 transition-colors"
              >
                CLOSE PROFILE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          MODAL: ADD LOOKBOOK & COMMUNITY FIT PHOTO
      ══════════════════════════════════════════════════════ */}
      {addingIrl && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-lg p-6 space-y-4 text-xs font-mono">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-sm font-bold text-white uppercase">ADD BRAND LOOKBOOK PHOTO</h2>
              <button onClick={() => setAddingIrl(false)} className="text-zinc-500 hover:text-white"><X size={18} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-zinc-400 mb-1">IMAGE URL OR UPLOAD PATH</label>
                <input
                  type="text"
                  value={newIrlData.image_url}
                  onChange={(e) => setNewIrlData({ ...newIrlData, image_url: e.target.value })}
                  placeholder="/hero/hero-chaos-edit.jpg or photo-1531891437562-4301cf35b7e4"
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">SUBMITTER / MODEL NAME</label>
                  <input
                    type="text"
                    value={newIrlData.name}
                    onChange={(e) => setNewIrlData({ ...newIrlData, name: e.target.value })}
                    placeholder="Kabir M."
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">INSTAGRAM HANDLE</label>
                  <input
                    type="text"
                    value={newIrlData.handle}
                    onChange={(e) => setNewIrlData({ ...newIrlData, handle: e.target.value })}
                    placeholder="@kabir_nlyk"
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">CITY / ATELIER LOCATION</label>
                  <input
                    type="text"
                    value={newIrlData.city}
                    onChange={(e) => setNewIrlData({ ...newIrlData, city: e.target.value })}
                    placeholder="Mumbai / Kolkata / Delhi"
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">STATUS</label>
                  <select
                    value={newIrlData.status || 'approved'}
                    onChange={(e) => setNewIrlData({ ...newIrlData, status: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                  >
                    <option value="approved">LIVE ON HOMEPAGE</option>
                    <option value="pending">PENDING REVIEW</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">EDITORIAL CAPTION</label>
                <textarea
                  rows={2}
                  value={newIrlData.caption}
                  onChange={(e) => setNewIrlData({ ...newIrlData, caption: e.target.value })}
                  placeholder="AW26 stealth hoodie fit. Boxy streetwear silhouette."
                  className="w-full bg-zinc-950 border border-zinc-800 p-2 text-white"
                />
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-3 flex justify-end gap-3">
              <button onClick={() => setAddingIrl(false)} className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-white">
                CANCEL
              </button>
              <button
                onClick={async () => {
                  if (!newIrlData.image_url.trim()) {
                    toast.error('Image URL is required.');
                    return;
                  }
                  await act(
                    async () => {
                      await adminFetch('/api/admin/irl/create', key, {
                        method: 'POST',
                        body: JSON.stringify(newIrlData),
                      });
                      const refreshed = await adminFetch('/api/admin/irl', key);
                      setIrl(refreshed.items || refreshed.irl || []);
                    },
                    'Brand lookbook photo published.'
                  );
                  setAddingIrl(false);
                  setNewIrlData({ name: '', handle: '', city: 'Kolkata', image_url: '', caption: '' });
                }}
                className="bg-white text-black px-6 py-2 font-bold uppercase hover:bg-zinc-200"
              >
                PUBLISH FIT
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
