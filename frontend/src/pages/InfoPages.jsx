import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MapPin, Clock, ArrowRight, Check } from 'lucide-react';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import { Reveal } from '@/components/Reveal';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';

function PageShell({ kicker, title, children, testId }) {
  return (
    <main className="px-4 md:px-8 max-w-[900px] mx-auto py-12 md:py-20" data-testid={testId}>
      <Reveal y={16}>
        <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">{kicker}</p>
        <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-4xl md:text-6xl mb-10">{title}</h1>
      </Reveal>
      <div className="text-sm md:text-base leading-relaxed text-ink/80 space-y-5">{children}</div>
    </main>
  );
}

function Faq({ q, a, testId }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line">
      <button
        onClick={() => setOpen(!open)}
        data-testid={testId}
        aria-expanded={open}
        aria-controls={`${testId}-answer`}
        className="w-full flex min-h-11 items-center justify-between py-5 text-left font-medium text-sm md:text-base"
      >
        {q}
        <ChevronDown size={16} className={`shrink-0 ml-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <p id={`${testId}-answer`} hidden={!open} className="pb-5 text-sm text-ink/70 leading-relaxed">{a}</p>
    </div>
  );
}

export { default as About } from './About';

export function Contact() {
  useSeo('Contact', 'Contact NALAYAK for order support, founder inquiries, collaborations and business enquiries.');
  const [topic, setTopic] = useState('orders');
  const [form, setForm] = useState({
    name: '',
    email: '',
    orderNo: '',
    customGarment: '',
    quantity: '',
    budget: '',
    subInquiryType: '',
    instagramUrl: '',
    msg: '',
  });
  const [sending, setSending] = useState(false);
  const [submittedRef, setSubmittedRef] = useState(null);
  const [submittedTopic, setSubmittedTopic] = useState('');

  const topics = [
    { id: 'orders', number: '01', label: 'ORDERS & SHIPPING', hint: 'Tracking, delivery, exchanges & support' },
    { id: 'custom', number: '02', label: 'CUSTOM / BESPOKE', hint: '1-of-1 pieces, bulk orders & commissions' },
    { id: 'general', number: '03', label: 'GENERAL / EDITORIAL', hint: 'Collabs, press, creators & feedback' },
  ];

  const submit = async (e) => {
    e.preventDefault();

    const name = form.name.trim();
    const email = form.email.trim();
    const message = form.msg.trim();
    const orderNo = form.orderNo.trim();
    const customGarment = form.customGarment.trim();
    const quantity = form.quantity.trim();
    const budget = form.budget.trim();
    const subInquiryType = form.subInquiryType.trim();
    const instagramUrl = form.instagramUrl.trim();

    if (!name) {
      toast.error('Name required', { description: 'Please enter your full name.' });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      toast.error('Invalid email', { description: 'Please enter a valid email address.' });
      return;
    }

    if (topic === 'custom' && (!customGarment || customGarment.length < 2)) {
      toast.error('Garment idea required', {
        description: 'Please describe the customization type or garment idea.',
      });
      return;
    }

    if (topic === 'general' && instagramUrl) {
      const socialPattern = /^(https?:\/\/[^\s]+|(?:www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?|@[a-zA-Z0-9._]+|[a-zA-Z0-9._]+)$/i;
      if (!socialPattern.test(instagramUrl)) {
        toast.error('Invalid link or handle', {
          description: 'Please provide a valid website URL or Instagram @handle.',
        });
        return;
      }
    }

    if (message.length < 5) {
      toast.error('Message too short', { description: 'Please provide at least 5 characters for your message.' });
      return;
    }

    const apiBase = backendBaseUrl();
    if (!apiBase) {
      toast.error('Configuration error', { description: 'Backend service URL is not configured.' });
      return;
    }

    setSending(true);

    try {
      const response = await fetch(`${apiBase}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          email,
          topic,
          message,
          order_number: topic === 'orders' ? orderNo : '',
          custom_garment: topic === 'custom' ? customGarment : '',
          quantity: topic === 'custom' ? quantity : '',
          budget: topic === 'custom' ? budget : '',
          sub_inquiry_type: topic === 'general' ? subInquiryType : '',
          instagram_url: topic === 'general' ? instagramUrl : '',
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        let errorMsg = 'Failed to transmit message. Please try again.';
        if (response.status === 429 || data?.detail === 'too_many_requests') {
          errorMsg = 'Too many requests. Please wait a few minutes before sending another message.';
        } else if (data?.detail === 'custom_garment_required') {
          errorMsg = 'Customization type or garment idea is required for bespoke inquiries.';
        } else if (data?.detail === 'invalid_social_url') {
          errorMsg = 'The provided Instagram or portfolio link is invalid.';
        } else if (data?.detail === 'invalid_email') {
          errorMsg = 'The email address provided is invalid.';
        } else if (data?.detail) {
          errorMsg = typeof data.detail === 'string' ? data.detail : errorMsg;
        }

        toast.error('Dispatch failed', { description: errorMsg });
        // Preserve entered form data on error
        setSending(false);
        return;
      }

      // Backend confirmed receipt & storage
      setSubmittedRef(data.ref);
      setSubmittedTopic(topic);
      setForm({
        name: '',
        email: '',
        orderNo: '',
        customGarment: '',
        quantity: '',
        budget: '',
        subInquiryType: '',
        instagramUrl: '',
        msg: '',
      });
      toast.success('DISPATCH RECEIVED.', {
        description: `Reference ${data.ref} — logged at the NALAYAK studio desk.`,
      });
    } catch (err) {
      console.error('Contact transmission error:', err);
      toast.error('Transmission error', {
        description: 'Unable to connect to the studio server. Please check your connection.',
      });
      // Preserve form data on error
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="px-4 md:px-8 max-w-[1400px] mx-auto py-10 md:py-20" data-testid="contact-page">
      {/* Breadcrumb Navigation */}
      <nav className="text-[10px] tracking-[0.25em] text-smoke mb-8" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-ink transition-colors">HOME</Link>
        <span className="mx-2">/</span>
        <span className="text-ink">CONTACT</span>
      </nav>

      {/* Hero Header */}
      <Reveal y={16}>
        <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-ink/15 pb-8 mb-12 gap-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="inline-block w-2 h-2 bg-ink" />
              <p className="text-[11px] tracking-[0.35em] text-smoke uppercase">
                COMMUNICATIONS // DIRECT LINE
              </p>
            </div>
            <h1 className="font-display font-black uppercase tracking-tighter leading-[0.88] text-4xl sm:text-6xl md:text-7xl">
              TALK TO THE<br />WRONG CROWD.
            </h1>
          </div>
          <div className="max-w-md">
            <p className="text-sm md:text-base text-smoke leading-relaxed">
              No chatbot deflection labyrinths. Reach the right NALAYAK desk for orders, partnerships or founder enquiries.
            </p>
          </div>
        </div>
      </Reveal>

      {/* Main Grid: Info Sidebar & Dynamic Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
        {/* Left Column: Studio Channels & Direct Access */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Quick Channels Card */}
          <div className="border border-ink bg-ink text-paper p-6 md:p-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
              <span className="font-display font-black text-8xl text-paper">N</span>
            </div>

            <p className="text-[10px] tracking-[0.3em] text-paper/60 uppercase mb-4">
              DIRECT DESK DISPATCH
            </p>

            <div className="space-y-5">
              <div className="border-b border-paper/15 pb-4">
                <p className="text-[11px] tracking-[0.2em] text-paper/70">STORE SUPPORT & ORDERS</p>
                <a
                  href="mailto:nalayakstoresupport@gmail.com"
                  className="font-display font-bold text-base md:text-lg text-paper hover:underline decoration-1 underline-offset-4 flex items-center justify-between mt-1 group break-all"
                >
                  <span>nalayakstoresupport@gmail.com</span>
                  <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
                </a>
                <p className="text-xs text-paper/60 mt-1">Orders, delivery, exchanges and returns</p>
              </div>

              <div>
                <p className="text-[11px] tracking-[0.2em] text-paper/70">LEGAL SELLER</p>
                <p className="mt-1 text-sm text-paper/75">NALAYAK</p>
                <p className="mt-2 text-xs leading-relaxed text-paper/60">7/1 Bedia Danga, Masjid Bari Bye Lane, Bediadanga, West Bengal 700039, India</p>
                <p className="mt-2 text-xs text-paper/60">GST details are shown on the applicable tax invoice.</p>
              </div>
            </div>
          </div>

          {/* Studio Location & Shift Hours */}
          <div className="border border-line bg-white p-6 md:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <MapPin size={18} className="text-ink mt-0.5 shrink-0" />
              <div>
                <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">ATELIER & HQ</p>
                <address className="not-italic mt-1">
                  <p className="font-semibold text-sm text-ink">7/1 Bedia Danga, Masjid Bari Bye Lane</p>
                  <p className="text-xs text-smoke mt-1">Bediadanga, South 24 Parganas</p>
                  <p className="text-xs text-smoke">West Bengal 700039, India</p>
                </address>
              </div>
            </div>

            <div className="border-t border-line pt-4 flex items-start gap-3">
              <Clock size={18} className="text-ink mt-0.5 shrink-0" />
              <div>
                <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">STUDIO HOURS</p>
                <p className="font-semibold text-sm text-ink mt-0.5">Monday – Saturday · 11:00 AM – 10:00 PM IST</p>
                <p className="text-xs text-smoke mt-1">Closed on Sundays.</p>
              </div>
            </div>
          </div>

          {/* Quick Help Link */}
          <div className="bg-line/40 border border-line p-5 flex items-center justify-between text-xs">
            <span className="text-smoke">Looking for existing order tracking?</span>
            <Link
              to="/track"
              className="font-semibold tracking-[0.15em] text-ink hover:underline uppercase inline-flex items-center gap-1"
            >
              TRACK ORDER →
            </Link>
          </div>
        </aside>

        {/* Right Column: High-Fashion Form or Confirmed Success */}
        <section className="lg:col-span-7 bg-[#15181f] border border-[#303541] p-6 sm:p-8 md:p-12 shadow-[0_18px_60px_rgba(0,0,0,0.18)]">
          {submittedRef ? (
            <div className="border border-ink bg-paper p-8 sm:p-12 text-center" data-testid="contact-success-state">
              <div className="w-12 h-12 bg-ink text-paper mx-auto flex items-center justify-center mb-6">
                <Check size={24} />
              </div>
              <p className="text-[11px] tracking-[0.3em] text-smoke uppercase mb-2">
                TRANSMISSION LOGGED // ATELIER DESK
              </p>
              <h2 className="font-display font-black uppercase tracking-tighter text-3xl sm:text-4xl text-ink mb-3">
                DISPATCH CONFIRMED.
              </h2>
              <div className="inline-block border border-ink bg-white px-6 py-3 my-4">
                <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">REFERENCE NUMBER</p>
                <p className="font-display font-black text-2xl md:text-3xl tracking-wider text-ink mt-0.5" data-testid="contact-ref-id">
                  {submittedRef}
                </p>
              </div>
              <p className="text-xs text-smoke uppercase tracking-wider mb-2">
                INQUIRY TOPIC: <span className="text-ink font-semibold">{submittedTopic.toUpperCase()}</span>
              </p>
              <p className="text-sm text-smoke max-w-md mx-auto leading-relaxed mt-2">
                Your inquiry has been stored in our studio system. A human from the wrong crowd will review your details and reply within 24 hours.
              </p>
              <div className="mt-8 pt-6 border-t border-line">
                <button
                  type="button"
                  onClick={() => setSubmittedRef(null)}
                  className="bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-bold uppercase hover:bg-ink/85 transition-colors duration-300"
                >
                  SEND ANOTHER NOTE
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-8 border-b border-[#303541] pb-7">
                <p className="text-[10px] tracking-[0.3em] text-smoke uppercase mb-2">
                  DISPATCH NOTE
                </p>
                <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl sm:text-3xl text-[#f4f1ea]">
                  SEND A MESSAGE
                </h2>
                <p className="mt-2 text-sm text-[#9da3b1]">
                  Select an inquiry type below to route your note directly to the right desk.
                </p>
              </div>

              {/* Inquiry Topic Tabs */}
              <div className="mb-8">
                <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-3">
                  SELECT TOPIC
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {topics.map((t) => {
                    const active = topic === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={sending}
                        onClick={() => setTopic(t.id)}
                        className={`relative min-h-[92px] text-left p-4 border transition-all duration-200 ${
                          active
                            ? 'border-[#f4f1ea] bg-[#f4f1ea] text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.18)]'
                            : 'border-[#343946] bg-[#1d2129] text-[#f4f1ea] hover:border-[#7b8292]'
                        } ${sending ? 'opacity-60 cursor-not-allowed' : ''}`}
                      >
                        <span className={`absolute right-3 top-3 text-[9px] tracking-[0.2em] ${active ? 'text-[#171717]/45' : 'text-[#7d8494]'}`}>
                          {t.number}
                        </span>
                        <p className="pr-6 text-[11px] font-bold tracking-[0.14em] uppercase">{t.label}</p>
                        <p className={`text-[11px] mt-2 leading-snug ${active ? 'text-[#171717]/70' : 'text-[#9da3b1]'}`}>
                          {t.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Form */}
              <form onSubmit={submit} className="space-y-5" data-testid="contact-form">
                {/* Common Fields: Name & Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                      YOUR NAME <span className="text-ink">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={sending}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Kabir Sen"
                      data-testid="contact-name-input"
                      className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                      EMAIL ADDRESS <span className="text-ink">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      disabled={sending}
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="e.g. kabir@gmail.com"
                      data-testid="contact-email-input"
                      className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* TAB 1: Orders & Shipping Fields */}
                {topic === 'orders' && (
                  <div>
                    <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                      ORDER NUMBER <span className="text-smoke/60">(OPTIONAL BUT ENCOURAGED)</span>
                    </label>
                    <input
                      type="text"
                      disabled={sending}
                      value={form.orderNo}
                      onChange={(e) => setForm({ ...form, orderNo: e.target.value })}
                      placeholder="e.g. NLO-1042"
                      data-testid="contact-order-number-input"
                      className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                    />
                  </div>
                )}

                {/* TAB 2: Custom / Bespoke Fields */}
                {topic === 'custom' && (
                  <>
                    <div>
                      <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                        CUSTOMIZATION TYPE / GARMENT IDEA <span className="text-ink">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={sending}
                        value={form.customGarment}
                        onChange={(e) => setForm({ ...form, customGarment: e.target.value })}
                        placeholder="e.g. Heavyweight hoodie embroidery, 1-of-1 distressed denim jacket"
                        data-testid="contact-custom-garment-input"
                        className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                          QUANTITY <span className="text-smoke/60">(OPTIONAL)</span>
                        </label>
                        <input
                          type="text"
                          disabled={sending}
                          value={form.quantity}
                          onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                          placeholder="e.g. 1 piece (sample), 25 pieces (bulk)"
                          data-testid="contact-quantity-input"
                          className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                          BUDGET RANGE <span className="text-smoke/60">(OPTIONAL)</span>
                        </label>
                        <input
                          type="text"
                          disabled={sending}
                          value={form.budget}
                          onChange={(e) => setForm({ ...form, budget: e.target.value })}
                          placeholder="e.g. ₹2,500 – ₹5,000, Flexible"
                          data-testid="contact-budget-input"
                          className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 3: General / Editorial Fields */}
                {topic === 'general' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                        INQUIRY TYPE <span className="text-smoke/60">(OPTIONAL)</span>
                      </label>
                      <select
                        disabled={sending}
                        value={form.subInquiryType}
                        onChange={(e) => setForm({ ...form, subInquiryType: e.target.value })}
                        data-testid="contact-sub-inquiry-select"
                        className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                      >
                        <option value="">Select Category...</option>
                        <option value="Collaboration">Creator Collaboration</option>
                        <option value="Press">Press & Media</option>
                        <option value="Wholesale">Wholesale & Stockist</option>
                        <option value="Feedback">Brand Feedback</option>
                        <option value="Other">Other Query</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                        INSTAGRAM / PORTFOLIO <span className="text-smoke/60">(OPTIONAL)</span>
                      </label>
                      <input
                        type="text"
                        disabled={sending}
                        value={form.instagramUrl}
                        onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                        placeholder="e.g. @yourhandle or https://..."
                        data-testid="contact-instagram-input"
                        className="w-full min-h-12 border border-[#343946] bg-[#101319] px-4 py-3.5 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors disabled:opacity-50"
                      />
                    </div>
                  </div>
                )}

                {/* Dynamic Message Textarea */}
                <div>
                  <label className="block text-[10px] tracking-[0.25em] text-smoke uppercase mb-1.5">
                    {topic === 'orders'
                      ? 'MESSAGE / ISSUE DETAILS'
                      : topic === 'custom'
                      ? 'DESIGN BRIEF & VISION'
                      : 'PROPOSAL / MESSAGE'}{' '}
                    <span className="text-ink">*</span>
                  </label>
                  <textarea
                    required
                    rows={5}
                    disabled={sending}
                    value={form.msg}
                    onChange={(e) => setForm({ ...form, msg: e.target.value })}
                    placeholder={
                      topic === 'orders'
                        ? 'Tell us about your delivery, tracking, exchange or order issue…'
                        : topic === 'custom'
                        ? 'Describe your concept, vibe, artwork placement, colors, or deadlines…'
                        : 'Tell us about your proposal, portfolio, vision, or query…'
                    }
                    data-testid="contact-message-input"
                    className="w-full min-h-32 border border-[#343946] bg-[#101319] px-4 py-4 text-sm text-[#f4f1ea] placeholder:text-[#7d8494] focus:outline-none focus:border-[#aeb4c2] focus:ring-1 focus:ring-[#aeb4c2]/30 transition-colors resize-y leading-relaxed disabled:opacity-50"
                  />
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={sending}
                    data-testid="contact-submit-btn"
                    className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#f4f1ea] text-[#171717] px-8 py-4 text-[11px] tracking-[0.25em] font-bold uppercase hover:bg-white disabled:opacity-50 transition-all duration-300 group"
                  >
                    <span>{sending ? 'DISPATCHING...' : 'TRANSMIT MESSAGE'}</span>
                    <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" />
                  </button>

                  <span className="text-[11px] text-smoke">
                    PRIVACY PROTECTED · NO SPAM
                  </span>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export function SizeGuide() {
  useSeo(
    'Size Guide',
    'Compare NALAYAK garment measurements for tops and bottoms before choosing a size.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Size Guide', path: '/size-guide' }] }
  );
  const rows = [
    { size: 'XS', chest: 36, shoulder: 20, sleeve: 23.5, waist: 26, hip: 39, thigh: 14, inseam: 29, legOpening: 9, length: 25.5 },
    { size: 'S', chest: 38, shoulder: 21, sleeve: 24, waist: 28, hip: 41, thigh: 15, inseam: 30, legOpening: 9.5, length: 26 },
    { size: 'M', chest: 40, shoulder: 22, sleeve: 24.5, waist: 30, hip: 43, thigh: 16, inseam: 31, legOpening: 10, length: 26.5 },
    { size: 'L', chest: 42, shoulder: 23, sleeve: 25, waist: 32, hip: 45, thigh: 17, inseam: 32, legOpening: 10.5, length: 27 },
    { size: 'XL', chest: 44, shoulder: 24, sleeve: 25.5, waist: 34, hip: 47, thigh: 18, inseam: 33, legOpening: 11, length: 27.5 },
  ];
  const toCm = (inches) => `${(inches * 2.54).toFixed(1)} cm`;

  return (
    <main className="px-4 md:px-8 max-w-[1200px] mx-auto py-10 md:py-16" data-testid="size-guide-page">
      <nav className="text-[10px] tracking-[0.25em] text-smoke mb-8" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-ink transition-colors">HOME</Link>
        <span className="mx-2">/</span>
        <span className="text-ink">SIZE GUIDE</span>
      </nav>
      <Reveal y={16}>
        <header className="border-b border-line pb-8 mb-8">
          <p className="text-[11px] tracking-[0.35em] text-smoke uppercase mb-3">FIT CHECK // GARMENT SPECS</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.88] text-5xl sm:text-7xl text-ink">SIZE GUIDE</h1>
          <p className="mt-5 max-w-2xl text-sm md:text-base text-smoke leading-relaxed">
            Compare a similar garment you already own with the measurements below. These are garment dimensions, not body measurements. Product fit and available sizes can vary—check each product page before ordering.
          </p>
        </header>
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="border border-line bg-white">
          <div className="border-b border-line p-5 md:p-6">
            <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">01 // TEES, HOODIES & CREWNECKS</p>
            <h2 className="mt-1 font-display font-black uppercase text-2xl text-ink">TOPWEAR</h2>
            <p className="mt-2 text-xs text-smoke">Chest is measured around the garment; length is shoulder to hem.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="size-table">
              <thead>
                <tr className="bg-ink text-paper text-[10px] tracking-[0.18em]">
                  <th className="px-4 py-3 text-left">SIZE</th>
                  <th className="px-4 py-3 text-left">CHEST</th>
                  <th className="px-4 py-3 text-left">SHOULDER</th>
                  <th className="px-4 py-3 text-left">SLEEVE</th>
                  <th className="px-4 py-3 text-left">LENGTH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.size} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-semibold text-ink">{row.size}</td>
                    <td className="px-4 py-3 text-ink/80">{row.chest}" <span className="text-xs text-smoke">({toCm(row.chest)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.shoulder}" <span className="text-xs text-smoke">({toCm(row.shoulder)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.sleeve}" <span className="text-xs text-smoke">({toCm(row.sleeve)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.length}" <span className="text-xs text-smoke">({toCm(row.length)})</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="border border-line bg-white">
          <div className="border-b border-line p-5 md:p-6">
            <p className="text-[10px] tracking-[0.25em] text-smoke uppercase">02 // TROUSERS, CARGOS & JOGGERS</p>
            <h2 className="mt-1 font-display font-black uppercase text-2xl text-ink">BOTTOMS</h2>
            <p className="mt-2 text-xs text-smoke">Waist is measured around the garment waistband.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="bottom-size-table">
              <thead>
                <tr className="bg-ink text-paper text-[10px] tracking-[0.18em]">
                  <th className="px-4 py-3 text-left">SIZE</th>
                  <th className="px-4 py-3 text-left">WAIST</th>
                  <th className="px-4 py-3 text-left">HIP</th>
                  <th className="px-4 py-3 text-left">THIGH</th>
                  <th className="px-4 py-3 text-left">INSEAM</th>
                  <th className="px-4 py-3 text-left">LEG OPENING</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.size} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-semibold text-ink">{row.size}</td>
                    <td className="px-4 py-3 text-ink/80">{row.waist}" <span className="text-xs text-smoke">({toCm(row.waist)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.hip}" <span className="text-xs text-smoke">({toCm(row.hip)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.thigh}" <span className="text-xs text-smoke">({toCm(row.thigh)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.inseam}" <span className="text-xs text-smoke">({toCm(row.inseam)})</span></td>
                    <td className="px-4 py-3 text-ink/80">{row.legOpening}" <span className="text-xs text-smoke">({toCm(row.legOpening)})</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          ['01', 'Lay it flat', 'Use a similar garment that fits you well. Smooth it flat without stretching the fabric.'],
          ['02', 'Measure the garment', 'Measure chest across the garment and double it. Measure the waistband around its circumference.'],
          ['03', 'Choose your fit', 'Our silhouettes are generally relaxed. For a closer look, consider sizing down where the product fit allows.'],
        ].map(([number, title, copy]) => (
          <article key={number} className="border border-line bg-paper p-5">
            <p className="text-[10px] tracking-[0.2em] text-smoke">{number} / FIT NOTES</p>
            <h3 className="mt-2 font-display font-bold uppercase text-base text-ink">{title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-smoke">{copy}</p>
          </article>
        ))}
      </section>

      <p className="mt-6 border-l-2 border-ink pl-4 text-xs leading-relaxed text-smoke">
        Size measurements are garment measurements supplied in inches with centimetre conversions. Only XS–XL are currently offered.
      </p>
    </main>
  );
}

export function PreOrderPolicy() {
  useSeo(
    'Pre-Order Policy',
    'Learn how NALAYAK pre-orders work, including batch production, delivery estimates, cancellations, refunds and returns in India.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Pre-Order Policy', path: '/pre-order-policy' }] }
  );

  return (
    <LegalPage
      kicker="MADE TO ORDER // PRE-ORDER POLICY"
      title="Pre-Order Policy"
      subtitle="Made after you order. Here is how batch production, delivery, cancellations and refunds work before you place a pre-order."
      testId="pre-order-policy-page"
    >
      <LegalSection number="01" title="How Pre-Orders Work">
        <p>NALAYAK pre-order pieces are made after an order is placed. Your order is confirmed after successful payment or confirmation of an available payment-on-delivery order.</p>
        <p>Pre-order status and any release-specific terms are shown on the product page before purchase. A pre-order reserves your selected item, subject to the batch and availability terms shown for that release.</p>
      </LegalSection>

      <LegalSection number="02" title="Batch Production">
        <p>Each design has a minimum batch of 30 pieces. The batch window closes 14 days after your order, and production begins once that 30-piece batch is reached. Allow 29-34 total days: up to 14 days for the batch to fill, plus 15-20 days for production and delivery. If the batch does not fill, we cancel the pre-order and issue a full refund.</p>
        <p>If a batch cannot proceed for another reason, we will contact you with the available resolution, including a full refund where the order cannot be fulfilled.</p>
      </LegalSection>

      <LegalSection number="03" title="Delivery Estimate">
        <p>Once production begins, please allow an estimated 15-20 days for delivery. For a 30-piece batch per design, allow 29-34 total days from the order: up to 14 days for the batch to fill, plus 15-20 days after production starts.</p>
        <p>This is an estimate, not a guaranteed delivery date. Production, quality checks, courier operations, destination serviceability, weather or public holidays may affect timing. Tracking details are shared after dispatch.</p>
      </LegalSection>

      <LegalSection number="04" title="Order Updates & Delays">
        <p>We will share order and dispatch updates through the contact details provided at checkout. If your order is delayed beyond the estimated window, contact us with your order number so we can check its status and provide an updated estimate.</p>
        <p>If your order has not been dispatched within 20 days after production begins, contact support to request cancellation and a full refund. This does not limit any rights or remedies available under applicable law.</p>
      </LegalSection>

      <LegalSection number="05" title="Cancellations & Refunds">
        <p>You may request cancellation before production starts for a full refund. Once production has started, cancellation is not available except where this policy, the applicable product terms or applicable law provides otherwise.</p>
        <p>Refunds are sent to the original payment method wherever practicable and are generally processed within 5-7 working days after approval. Your bank or payment provider may take additional time to post the refund.</p>
        <p>If a batch is not filled within 14 days or NALAYAK cannot fulfil your order, you will receive a full refund for the amount paid.</p>
      </LegalSection>

      <LegalSection number="06" title="Shipping & Payment">
        <p>We deliver to eligible, serviceable addresses across India. Shipping is free on orders of ₹999 or more and ₹99 on orders below ₹999; the applicable charge is confirmed at checkout.</p>
        <p>Available payment methods, including Cash on Delivery where supported, are shown at checkout. For online payments, the full order amount is collected when you place the order. COD pre-orders require phone/address confirmation and may require any COD confirmation fee shown at checkout. The remaining balance is payable on delivery; repeated refusal after production begins may lead to verification or a future COD restriction. No extra fee or part-payment is charged unless it is clearly displayed before confirmation.</p>
        <p>See our <Link to="/shipping">Shipping & Fulfilment Policy</Link> for dispatch, tracking and delivery details.</p>
      </LegalSection>

      <LegalSection number="07" title="Returns, Exchanges & Defects">
        <p>Pre-orders follow the same product-care and issue-resolution rules as other NALAYAK orders. Change-of-mind returns are not available. Eligible size exchanges may be requested within 7 calendar days of delivery, subject to the <Link to="/returns">Returns, Exchanges & Refunds Policy</Link>.</p>
        <p>Report a damaged, defective or incorrect item within 48 hours of delivery with your order number and clear supporting photos. Nothing in this policy limits statutory consumer rights.</p>
      </LegalSection>

      <LegalSection number="08" title="Quick Answers">
        <p><strong>Why is this a pre-order?</strong> The item is made after you order rather than held as ready stock.</p>
        <p><strong>When does the delivery estimate start?</strong> The 15-20 day estimate starts when production begins after the 30-piece batch fills. Allow 29-34 total days from order.</p>
        <p><strong>What if the batch does not fill?</strong> If it is not filled within 14 days of your order, we cancel it and issue a full refund.</p>
        <p><strong>How do I ask about my order?</strong> Email <a href="mailto:nalayakstoresupport@gmail.com">nalayakstoresupport@gmail.com</a> with your order number.</p>
      </LegalSection>
    </LegalPage>
  );
}

export function Shipping() {
  useSeo(
    'Shipping & Fulfilment Policy',
    'Read the NALAYAK shipping and fulfilment policy for limited releases, dispatch estimates, delivery, tracking and damaged or incorrect orders in India.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Shipping', path: '/shipping' }] }
  );
  return (
    <LegalPage
      kicker="LOGISTICS // SHIPPING & FULFILMENT"
      title="Shipping & Fulfilment Policy"
      subtitle="Limited releases. Deliberate delivery. From order confirmation to your door, every NALAYAK order is handled with care."
      testId="shipping-page"
    >
      <LegalSection number="01" title="Limited Releases">
        <p>NALAYAK operates through limited-quantity releases. Pre-order releases are made to order and follow our <Link to="/pre-order-policy">Pre-Order Policy</Link>; the applicable product or collection page identifies the release and its availability.</p>
        <p>Each design uses a 30-piece minimum batch. The batch window lasts 14 days. Allow 29-34 total days from order: up to 14 days to fill the batch, plus 15-20 days for production and delivery. If the batch does not fill, the pre-order is cancelled and paid amounts are refunded.</p>
      </LegalSection>

      <LegalSection number="02" title="Order Confirmation">
        <p>Pre-orders are confirmed after successful payment and order confirmation. For other orders, the payment method shown at checkout applies; Cash on Delivery is available only where displayed and serviceable.</p>
        <p>COD pre-orders may require confirmation by phone or address verification. Any confirmation fee or part-payment is displayed before you place the order. Repeated refusal after production begins may result in verification or a future COD restriction.</p>
        <p>An order confirmation acknowledges receipt and secures the purchase, subject to the terms and availability stated for that release.</p>
      </LegalSection>

      <LegalSection number="03" title="Dispatch & Fulfilment">
        <p>Each order goes through product verification, quality inspection and final packaging.</p>
        <p>The estimated dispatch window for a release will be shown on its product or collection page before purchase. Dispatch estimates may vary by release and are not guaranteed dates.</p>
      </LegalSection>

      <LegalSection number="04" title="Shipping & Delivery">
        <p>We ship to eligible, serviceable locations across India. Applicable shipping charges are shown at checkout. Currently, shipping is free on orders of ₹999 or more and ₹99 on orders below ₹999.</p>
        <p>After dispatch, tracking information is sent to your registered contact details. Delivery timing depends on courier operations and destination serviceability.</p>
      </LegalSection>

      <LegalSection number="05" title="Order Accuracy">
        <p>Please provide a complete and accurate shipping address and reachable contact details at checkout.</p>
        <p>Address-change requests after an order enters processing cannot be guaranteed. Contact support promptly if you notice an error.</p>
      </LegalSection>

      <LegalSection number="06" title="Delivery Exceptions">
        <p>If tracking shows a delay, loss or delivery exception, contact our support team promptly with your order number. We will coordinate with the logistics partner to investigate and work toward a resolution.</p>
        <p>Support: <a href="mailto:nalayakstoresupport@gmail.com">nalayakstoresupport@gmail.com</a>.</p>
      </LegalSection>

      <LegalSection number="07" title="Damaged or Incorrect Orders">
        <p>Report a damaged, defective or incorrectly delivered product within 48 hours of delivery, with your order number and clear supporting photos. An unboxing video may help where available, but is not required for every genuine claim.</p>
        <p>Each claim is reviewed under our <Link to="/returns">Returns, Exchanges & Refunds Policy</Link> and applicable consumer-protection requirements.</p>
      </LegalSection>

      <LegalSection number="08" title="Our Standard">
        <p>Limited releases deserve a considered experience. From order confirmation to final delivery, we aim to handle every NALAYAK order with care, consistency and attention to detail.</p>
        <p className="font-display font-black uppercase tracking-wide text-ink">NALAYAK — Not made for everyone.</p>
      </LegalSection>
    </LegalPage>
  );
}

export function Returns() {
  useSeo(
    'Returns, Exchanges & Refunds',
    'Read the NALAYAK return, exchange, refund and grievance policy for India.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Returns', path: '/returns' }] }
  );

  const policySections = [
    {
      number: '01',
      title: 'Exchange Policy',
      intro: 'Exchanges are available within 7 calendar days from the date of delivery, subject to the conditions below.',
      bullets: [
        'The product must be unworn, unwashed and unused, in original condition, with every tag, label and package intact.',
        'Exchanges are generally for an eligible size or product and depend on stock availability.',
        'If the preferred replacement is unavailable, store credit may be offered with your consent.',
        'Customer-requested exchanges may attract a ₹149–₹199 logistics charge depending on location and logistics cost.',
        'Additional shipping charges may apply when the replacement has a higher value or needs a different shipping arrangement.',
        'One size exchange is allowed per order unless otherwise approved by NALAYAK.',
      ],
    },
    {
      number: '02',
      title: 'Return Policy',
      intro: 'NALAYAK does not offer unconditional returns for change of mind, personal preference or incorrect size selection.',
      bullets: [
        'Eligible returns may include damaged or defective products, incorrect items or sizes, materially different descriptions, and missing confirmed items.',
        'Report the issue within 48 hours of delivery wherever possible, with the order ID and a clear description.',
        'Clear photographs or videos may be requested. An unboxing video is helpful but is not mandatory for every genuine complaint.',
        'Approved resolutions may include replacement, repair where applicable, a refund to the original payment method or another mutually agreed remedy.',
        'No return or refund charge is imposed for a verified defective, incorrect or materially misdescribed product where a customer is legally entitled to a remedy.',
      ],
    },
    {
      number: '03',
      title: 'Refund Policy',
      intro: 'Refunds are not offered merely because a customer changes their mind, dislikes a product or selects an incorrect size.',
      bullets: [
        'Where required by applicable law or approved as the appropriate resolution, refunds are processed to the original payment method wherever practicable.',
        'Voluntarily accepted store credit is non-transferable, cannot be exchanged for cash and can be used for eligible future purchases.',
        'Store-credit validity and conditions are communicated when it is issued.',
        'Store credit is issued only after approval of the relevant request.',
        'Nothing in this policy restricts a customer’s statutory refund or other remedy.',
      ],
    },
    {
      number: '04',
      title: 'Non-Returnable & Non-Exchangeable',
      intro: 'The following items are generally excluded from voluntary return or exchange.',
      bullets: [
        'Clearance-sale and special-promotion purchases, where marked.',
        'Products marked Final Sale or Non-Exchangeable before purchase.',
        'Products that have been worn, washed, used or altered.',
        'Items returned without original tags or labels.',
        'Products damaged by improper washing, ironing, storage, handling or misuse.',
        'Products with stains, perfume, deodorant marks, pet hair or other signs of use.',
        'These exclusions do not apply to defective, incorrect or materially misdescribed products with a statutory remedy.',
      ],
    },
    {
      number: '05',
      title: 'Wash, Shade & Fabric Variations',
      intro: 'Special washes, garment dyeing, distressing and finishing techniques can create natural individuality.',
      bullets: [
        'Minor variations in shade, fading, wash intensity, texture or fabric appearance may occur.',
        'These characteristics are not automatically manufacturing defects when they remain within the disclosed product nature.',
        'Significant differences from the advertised product, incorrect specifications or genuine manufacturing defects are assessed separately.',
      ],
    },
    {
      number: '06',
      title: 'Promotional Accessories & Freebies',
      intro: 'Campaign gifts and complimentary accessories are governed by the specific offer under which they were included.',
      bullets: [
        'A gift expressly included in a confirmed order will not be silently substituted or omitted.',
        'If an advertised promotional item becomes unavailable, NALAYAK may offer an alternative, an appropriate adjustment or cancellation of the affected offer.',
        'Freebies cannot be exchanged for cash or claimed as a separate cash equivalent.',
        'Promotional gifts are not eligible for size exchange unless expressly stated.',
      ],
    },
    {
      number: '07',
      title: 'Shipping & Reverse Pickup',
      intro: 'Reverse pickup is arranged wherever available. When pickup is unavailable, eligible customers may be asked to self-ship.',
      bullets: [
        'Shipping costs for verified defective or incorrect products are borne by NALAYAK.',
        'Customer-arranged eligible shipping costs are reimbursed against reasonable proof of payment where applicable.',
        'Use only the instructions and address shared by the support team.',
        'Products sent without prior communication or to an unauthorised address may face processing delays.',
        'NALAYAK is not responsible for damage caused by inadequate packaging during customer-arranged shipping.',
      ],
    },
    {
      number: '08',
      title: 'Cancellation & Delivery Refusal',
      intro: 'Please review every order carefully before completing payment.',
      bullets: [
        'Cancellation requests must be raised before dispatch and may be restricted once processing, customisation or production has begun.',
        'Repeated refusal of prepaid or COD deliveries without a genuine reason may require additional verification.',
        'Incorrect addresses, unavailable recipients and repeated failed delivery attempts may result in additional shipping arrangements.',
        'Where cancellation charges are legally permissible, they will be communicated transparently.',
      ],
    },
    {
      number: '09',
      title: 'Written Support Only',
      intro: 'NALAYAK records every support request through written channels so no clarification or resolution is lost.',
      bullets: [
        'Routine customer support is not handled by phone.',
        'Include your order ID, registered mobile number or email, clear concern details and relevant photos or videos.',
        'The support team will respond through the appropriate email or messaging channel.',
      ],
    },
    {
      number: '10',
      title: 'Customer Conduct',
      intro: 'Every customer deserves respect, and every support representative deserves the same.',
      bullets: [
        'Abusive, threatening, discriminatory, harassing or inappropriate behaviour is not tolerated.',
        'NALAYAK may decline requests that do not meet eligibility conditions or request verification for misuse or fraud concerns.',
        'Non-essential communication may be restricted or future orders declined for documented repeated misuse, subject to applicable law.',
        'This section does not restrict a genuine complaint or the right to seek legal redress.',
      ],
    },
    {
      number: '11',
      title: 'Important Notes',
      intro: 'A few details that help avoid surprises.',
      bullets: [
        'Colours may appear slightly different due to lighting, photography, screen settings or display resolution.',
        'Please refer to the size chart before selecting a size.',
        'All eligible requests are subject to reasonable verification.',
        'Retain your order confirmation and delivery details.',
        'Promotional offers and freebies are governed by their specific disclosed terms.',
        'Applicable charges are communicated transparently.',
        'This policy may be updated prospectively. The policy in effect at the time of purchase governs that order, subject to applicable law.',
      ],
    },
  ];

  return (
    <main className="px-4 md:px-8 max-w-[1200px] mx-auto py-10 md:py-16" data-testid="returns-page">
      <nav className="text-[10px] tracking-[0.25em] text-smoke mb-8" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-ink transition-colors">HOME</Link>
        <span className="mx-2">/</span>
        <span className="text-ink">RETURNS & REFUNDS</span>
      </nav>

      <Reveal y={16}>
        <header className="border-b border-line pb-8 mb-8">
          <p className="text-[11px] tracking-[0.35em] text-smoke uppercase mb-3">POLICY // UPDATED FOR INDIA</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.88] text-4xl sm:text-6xl md:text-7xl text-ink">
            RETURNS, EXCHANGES<br />& REFUNDS
          </h1>
          <p className="mt-5 max-w-2xl text-sm md:text-base text-smoke leading-relaxed">
            We want you to love what you wear. This policy is designed to keep exchanges, eligible remedies and grievance resolution clear and fair.
          </p>
        </header>
      </Reveal>

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-line mb-10">
        {[
          ['7 DAYS', 'Exchange window'],
          ['48 HOURS', 'Report defects or wrong items'],
          ['WRITTEN', 'Documented support only'],
          ['FAIR REVIEW', 'Every genuine claim'],
        ].map(([value, label], index) => (
          <div key={value} className={`p-4 md:p-6 ${index > 0 ? 'border-l border-line' : ''} ${index > 1 ? 'border-t lg:border-t-0 border-line' : ''}`}>
            <p className="font-display font-black text-lg md:text-2xl tracking-tight text-ink">{value}</p>
            <p className="mt-1 text-[10px] md:text-xs tracking-[0.12em] uppercase text-smoke">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-4">
          {policySections.map((section) => (
            <section key={section.number} className="border border-line bg-white p-5 md:p-7">
              <div className="flex items-start gap-4">
                <span className="shrink-0 font-display font-black text-sm text-smoke border-r border-line pr-4 pt-1">
                  {section.number}
                </span>
                <div>
                  <h2 className="font-display font-black uppercase tracking-tight text-xl md:text-2xl text-ink">
                    {section.title}
                  </h2>
                  <p className="mt-2 text-sm text-smoke leading-relaxed">{section.intro}</p>
                  <ul className="mt-4 space-y-2.5">
                    {section.bullets.map((bullet) => (
                      <li key={bullet} className="flex gap-3 text-sm leading-relaxed text-ink/75">
                        <span className="mt-[9px] h-1 w-1 shrink-0 bg-ink" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ))}
        </div>

        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24 self-start">
          <div className="bg-ink text-paper p-6 md:p-7">
            <p className="text-[10px] tracking-[0.28em] text-paper/60 uppercase">Need help?</p>
            <h2 className="mt-2 font-display font-black text-2xl uppercase tracking-tight">Support Desk</h2>
            <p className="mt-3 text-sm text-paper/70 leading-relaxed">For exchanges, eligible returns, complaints or order questions:</p>
            <a href="mailto:nalayakstoresupport@gmail.com" className="mt-5 block break-all border-b border-paper/25 pb-3 text-sm font-semibold hover:text-white">
              nalayakstoresupport@gmail.com
            </a>
            <div className="mt-5 space-y-2 text-sm">
              <a href="https://wa.me/917980074936" target="_blank" rel="noreferrer" className="block text-paper/80 hover:text-paper">WhatsApp · +91 79800 74936</a>
              <a href="https://instagram.com/nalayak.store" target="_blank" rel="noreferrer" className="block text-paper/80 hover:text-paper">Instagram · @nalayak.store</a>
            </div>
          </div>

          <div className="border border-line bg-white p-6 md:p-7">
            <p className="text-[10px] tracking-[0.28em] text-smoke uppercase">Grievance Redressal</p>
            <p className="mt-3 text-sm leading-relaxed text-ink/75">
              Grievance Officer: <strong className="text-ink">NALAYAK Support Desk</strong>
            </p>
            <a href="mailto:nalayakstoresupport@gmail.com" className="mt-3 block break-all text-sm font-semibold text-ink underline underline-offset-4">
              nalayakstoresupport@gmail.com
            </a>
            <p className="mt-4 text-xs leading-relaxed text-smoke">
              Complaints are acknowledged within 48 hours and addressed within the applicable statutory timeline.
            </p>
          </div>

          <div className="border border-line bg-white p-6 md:p-7">
            <p className="text-[10px] tracking-[0.28em] text-smoke uppercase">Business Address</p>
            <address className="mt-3 not-italic text-sm leading-relaxed text-ink/75">
              7/1 Bedia Danga, Masjid Bari Bye Lane<br />
              Bediadanga, South 24 Parganas<br />
              West Bengal 700039, India
            </address>
          </div>
        </aside>
      </div>

      <footer className="mt-10 border-t border-line pt-7 text-xs leading-relaxed text-smoke">
        Please mention your order ID in every communication. Please keep your order confirmation and delivery details.
        This policy is subject to applicable Indian consumer protection laws and may be updated prospectively.
      </footer>
    </main>
  );
}

export function FaqPage() {
  const faqs = [
    ['Are your clothes actually good quality?', 'Offensively so. 240–400 GSM fabrics, reinforced stitching, prints that survive both washes and opinions. Quality is the baseline; the attitude is the product.'],
    ['When do new drops happen?', 'Roughly once a month, in small runs. Join the newsletter or find out from someone better dressed than you.'],
    ['Do you restock sold-out pieces?', 'Rarely. Limited means limited. If you loved it and hesitated, consider this a character-building moment.'],
    ['Where do you ship?', 'All over India right now. International shipping is in the works.'],
    ['What does Nalayak even mean?', 'Look it up. Then buy the tee anyway.'],
    ['Can I return a limited drop?', 'Limited drops marked Final Sale or Non-Exchangeable are not eligible for voluntary return or exchange. Genuine defects, incorrect items and statutory remedies remain eligible for review.'],
    ['How much does shipping cost?', 'Shipping is free on orders above ₹999. Orders below ₹999 have a flat ₹99 shipping charge.'],
    ['How long does delivery take?', 'Ready-to-ship orders are usually dispatched within 48 hours. Pre-orders follow the dispatch estimate shown for that release on its product or collection page. After dispatch, delivery timing depends on your destination and courier operations; tracking is sent to your registered contact details.'],
    ['What is the exchange window?', 'You have 7 calendar days from delivery to request an eligible exchange. Items must be unworn, unwashed, unused and returned with original tags and packaging.'],
    ['How do I choose my size?', 'Compare the topwear chest and length or bottoms waist measurements with a similar garment you own. Fit and available sizes vary by product; check the product page before ordering.'],
    ['Is NALAYAK membership free?', 'Yes. Membership is free and gives members access to drops and perks.'],
  ];
  useSeo(
    'FAQ',
    'Answers about NALAYAK shipping, returns, sizing, streetwear drops and free membership.',
    {
      schema: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map(([question, answer]) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
      },
      breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'FAQ', path: '/faq' }],
    }
  );
  return (
    <PageShell kicker="ANSWERS" title="FAQ" testId="faq-page">
      <div className="border-t border-line">
        {faqs.map(([q, a], i) => (
          <Faq key={q} q={q} a={a} testId={`faq-item-${i}`} />
        ))}
      </div>
    </PageShell>
  );
}

function LegalPage({ kicker, title, subtitle, testId, children }) {
  return (
    <main className="mx-auto max-w-[1100px] px-4 py-12 md:px-8 md:py-20" data-testid={testId}>
      <nav className="mb-8 text-[10px] tracking-[0.25em] text-smoke" aria-label="Breadcrumb">
        <Link to="/" className="transition-colors hover:text-ink">HOME</Link>
        <span className="mx-2">/</span>
        <span className="text-ink">{title}</span>
      </nav>

      <Reveal y={16}>
        <header className="mb-10 border-b border-line pb-8">
          <p className="mb-3 text-[11px] uppercase tracking-[0.35em] text-smoke">{kicker}</p>
          <h1 className="max-w-3xl font-display text-5xl font-black uppercase leading-[0.88] tracking-tighter text-ink sm:text-6xl md:text-7xl">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-smoke md:text-base">{subtitle}</p>
        </header>
      </Reveal>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-line bg-ink/[0.025] p-5">
            <p className="text-[10px] tracking-[0.22em] text-smoke">DOCUMENT</p>
            <p className="mt-2 text-sm font-semibold text-ink">NALAYAK / INDIA</p>
            <p className="mt-4 text-xs leading-relaxed text-smoke">Last updated<br /><span className="font-medium text-ink">20 December 2026</span></p>
          </div>
        </aside>
        <article className="border-t border-line">{children}</article>
      </div>
    </main>
  );
}

function LegalSection({ number, title, children }) {
  return (
    <section className="grid border-b border-line py-7 sm:grid-cols-[72px_1fr] sm:gap-5">
      <p className="mb-3 text-[11px] font-semibold tracking-[0.2em] text-rust sm:mb-0">{number}</p>
      <div>
        <h2 className="font-display text-xl font-black uppercase tracking-tight text-ink md:text-2xl">{title}</h2>
        <div className="mt-3 space-y-3 text-sm leading-7 text-smoke [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_a]:font-medium [&_a]:text-rust [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </div>
      </div>
    </section>
  );
}

export function Terms() {
  useSeo(
    'Terms of Service',
    'NALAYAK terms covering products, orders, payments, shipping, returns, website use and Indian law.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Terms of Service', path: '/terms' }] }
  );

  return (
    <LegalPage
      kicker="THE RULES // TERMS OF SERVICE"
      title="Terms of Service"
      subtitle="Read it clearly. Shop without surprises. These terms apply to the NALAYAK website and every order placed through it."
      testId="terms-page"
    >
      <LegalSection number="01" title="Acceptance & Scope">
        <p>By accessing this website, creating an account or placing an order, you agree to these Terms of Service and to the policies displayed at the time of purchase, including Shipping and Returns, Exchanges & Refunds.</p>
        <p>We may update these terms prospectively. The version available on the website when you place an order governs that order, together with mandatory rights under applicable Indian law.</p>
      </LegalSection>

      <LegalSection number="02" title="Products, Listings & Pricing">
        <p>Products are offered only while available. Listings, photographs, colours and descriptions are intended to represent the product accurately, but minor differences may occur due to lighting, screen settings, garment wash or production variations.</p>
        <ul>
          <li>Prices are shown in Indian rupees and include or exclude applicable taxes as disclosed at checkout.</li>
          <li>We may correct genuine pricing, catalogue or inventory errors and decline or cancel an affected order when such an error is identified.</li>
          <li>Limited drops, pre-orders and complimentary gifts may have offer-specific conditions disclosed with the product or campaign.</li>
        </ul>
      </LegalSection>

      <LegalSection number="03" title="Orders & Availability">
        <p>An order is not accepted until NALAYAK confirms it and begins processing. We may verify identity, address, payment or stock before dispatch.</p>
        <p>We may refuse or cancel an order due to stock exhaustion, fraud or misuse risk, incorrect address or contact information, duplicate or suspicious activity, pricing errors or operational limitations. If an accepted payment is cancelled for these reasons, the refund process will be communicated.</p>
      </LegalSection>

      <LegalSection number="04" title="Payments">
        <p>Payment must be completed through the options displayed at checkout. Online payments are processed by secure third-party providers; NALAYAK does not receive or store your complete card or UPI credentials.</p>
        <p>Cash on Delivery is available only where supported for the selected delivery address. Failed, declined or reversed payments may prevent dispatch. If a payment gateway reports an error, review the provider and contact us through written support if an amount was debited.</p>
      </LegalSection>

      <LegalSection number="05" title="Shipping & Delivery">
        <p>Dispatch and delivery dates are estimates, not guarantees. Courier delays, weather, transport disruptions, address issues and events outside reasonable control may affect delivery.</p>
        <p>Customers are responsible for providing a complete and accurate shipping address and a reachable recipient. Repeated failed deliveries or address changes may result in extra verification or shipping arrangements.</p>
      </LegalSection>

      <LegalSection number="06" title="Returns, Exchanges & Refunds">
        <p>Any return or exchange is subject to the <Link to="/returns">NALAYAK Returns, Exchanges & Refunds Policy</Link>. Items must meet the eligibility, timing and condition requirements stated there.</p>
        <p>Change-of-mind returns are not unconditional. Genuine defective, damaged, incorrect or materially misdescribed products are assessed in good faith and subject to verification and applicable law.</p>
      </LegalSection>

      <LegalSection number="07" title="Accounts & Checkout">
        <p>You are responsible for keeping account access confidential and ensuring that your name, email, phone number and shipping details are accurate. You may not create accounts or submit orders through bots, false identities or payment abuse.</p>
        <p>NALAYAK may restrict or suspend accounts involved in fraudulent, malicious or repeated policy abuse, while preserving the right to seek legitimate remedies.</p>
      </LegalSection>

      <LegalSection number="08" title="Website & Intellectual Property">
        <p>The NALAYAK name, logos, photographs, graphics, copy, layout and designs are protected by applicable intellectual-property laws. You may use the website for personal shopping, but may not copy, reproduce, scrape, resell or commercially exploit our content or brand assets without written permission.</p>
        <p>Unauthorised attempts to interfere with the website, bypass security, distribute malware or disrupt checkout or support operations are prohibited.</p>
      </LegalSection>

      <LegalSection number="09" title="Disclaimer & Liability">
        <p>The website is provided on a reasonable-efforts basis. NALAYAK does not guarantee uninterrupted availability or that every defect or incompatibility will be absent.</p>
        <p>To the extent permitted by law, NALAYAK is not liable for indirect or consequential losses caused by courier delays, misuse, unauthorised account access or events outside our reasonable control. Nothing in these terms excludes rights or remedies that cannot legally be excluded in India.</p>
      </LegalSection>

      <LegalSection number="10" title="Governing Law & Disputes">
        <p>These terms are governed by the laws of India. Courts in Kolkata, West Bengal may have jurisdiction, subject to mandatory consumer and grievance procedures applicable to your location.</p>
        <p>For a concern, first contact the relevant support channel so we can investigate and resolve it through written communication.</p>
      </LegalSection>

      <LegalSection number="11" title="Contact">
        <p>Order and delivery support: <a href="mailto:nalayakstoresupport@gmail.com">nalayakstoresupport@gmail.com</a></p>
        <p>All support, partnership and general enquiries: <a href="mailto:nalayakstoresupport@gmail.com">nalayakstoresupport@gmail.com</a></p>
        <p>7/1 Bedia Danga, Masjid Bari Bye Lane, West Bengal 700039, Bediadanga, South 24 Parganas, India.</p>
      </LegalSection>
    </LegalPage>
  );
}

export function Privacy() {
  useSeo(
    'Privacy Policy',
    'How NALAYAK collects, uses, shares and protects customer, account, order and website information.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Privacy Policy', path: '/privacy' }] }
  );

  return (
    <LegalPage
      kicker="YOUR DATA // PRIVACY POLICY"
      title="Privacy Policy"
      subtitle="No stolen style. No silent data drama. This page explains what NALAYAK collects, why it collects it and how you can request help."
      testId="privacy-page"
    >
      <LegalSection number="01" title="Information We Collect">
        <p>We collect information needed to operate accounts and fulfil orders. Depending on how you use the website, this may include:</p>
        <ul>
          <li><strong>Account details:</strong> name, email address, phone number and sign-in activity.</li>
          <li><strong>Order details:</strong> cart items, selected variants, order value, coupon use and delivery address.</li>
          <li><strong>Payment status:</strong> payment provider, transaction reference and confirmation status. We do not collect or store your complete card or UPI credentials.</li>
          <li><strong>Support information:</strong> messages, order IDs, photos or videos you share and our responses.</li>
          <li><strong>Website information:</strong> device, browser, approximate location, pages visited and interaction events.</li>
        </ul>
      </LegalSection>

      <LegalSection number="02" title="How We Use Information">
        <ul>
          <li>Create and secure your account and prevent unauthorised sign-in.</li>
          <li>Validate checkout, process or verify orders and prevent duplicate or fraudulent transactions.</li>
          <li>Arrange payment confirmation, dispatch, courier updates, delivery and returns support.</li>
          <li>Send transactional emails or messages about sign-in, payment, orders, shipment and service requests.</li>
          <li>Operate customer support, investigate issues and comply with legal or grievance obligations.</li>
          <li>Measure website performance and improve the shopping experience. Optional analytics run only after consent where consent is required.</li>
        </ul>
      </LegalSection>

      <LegalSection number="03" title="Cookies & Analytics">
        <p>Cookies and local browser storage may remember essential state such as sign-in sessions, bag contents, checkout progress and consent choices.</p>
        <p>Where an optional analytics or advertising feature is used, it may be activated only after you accept the consent prompt. You can decline optional analytics and change browser settings to remove or block stored information. Essential cookies and storage are not disabled by the optional analytics choice.</p>
      </LegalSection>

      <LegalSection number="04" title="Information Sharing">
        <p>We share only the information reasonably required to operate NALAYAK and fulfil a request. This may include payment and checkout providers, courier and logistics partners, email or messaging providers, account and database infrastructure, hosting providers and professional advisers.</p>
        <p>Some providers process information outside India. We take reasonable steps to require appropriate confidentiality and security safeguards. We do not sell personal information for money.</p>
      </LegalSection>

      <LegalSection number="05" title="Security">
        <p>We use reasonable administrative, technical and organisational safeguards designed to protect account and order information, including secure transport and restricted administrative access.</p>
        <p>No online system is completely risk-free. Keep sign-in codes and account access private, use a current device and tell us promptly if you suspect unauthorised activity.</p>
      </LegalSection>

      <LegalSection number="06" title="Retention">
        <p>We retain account, order and support records for as long as reasonably needed for account operation, fulfilment, dispute handling, tax, bookkeeping and legal obligations.</p>
        <p>Where no longer needed, information is deleted or anonymised. Certain payment or order references may remain for security, financial reconciliation or statutory records.</p>
      </LegalSection>

      <LegalSection number="07" title="Your Choices & Rights">
        <ul>
          <li>You may ask to access or correct account and order information.</li>
          <li>You may request deletion of eligible personal information, subject to legal retention and fraud-prevention requirements.</li>
          <li>You may withdraw optional analytics consent and stop promotional contact where applicable.</li>
          <li>You may update inaccurate delivery details before dispatch by contacting support promptly.</li>
        </ul>
        <p>We may request reasonable verification before acting on a request. We do not use discriminatory practices because you exercise a valid privacy choice, subject to applicable law.</p>
      </LegalSection>

      <LegalSection number="08" title="Children & Young Users">
        <p>NALAYAK is intended for users who can place a purchase through a valid payment method and are eligible to enter into a contract. If a purchase is made on behalf of a minor, the responsible adult is responsible for the information and consent provided.</p>
      </LegalSection>

      <LegalSection number="09" title="Updates">
        <p>This policy may be updated prospectively to reflect website, legal or operational changes. The “Last updated” date and the version on this page indicate the current policy. Material changes may also be communicated through the website or other appropriate channels.</p>
      </LegalSection>

      <LegalSection number="10" title="Privacy & Grievance Contact">
        <p>For privacy requests, deletion questions or an information concern, write to <a href="mailto:nalayakstoresupport@gmail.com">nalayakstoresupport@gmail.com</a> with “Privacy Request” in the subject line. Include your name, account email or phone number and the information you are asking about.</p>
        <p>7/1 Bedia Danga, Masjid Bari Bye Lane, West Bengal 700039, Bediadanga, South 24 Parganas, India.</p>
      </LegalSection>
    </LegalPage>
  );
}
