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

              <div className="border-b border-paper/15 pb-4">
                <p className="text-[11px] tracking-[0.2em] text-paper/70">FOUNDERS & COLLABORATIONS</p>
                <a
                  href="mailto:nalayakfounders@gmail.com"
                  className="font-display font-bold text-base md:text-lg text-paper hover:underline decoration-1 underline-offset-4 flex items-center justify-between mt-1 group break-all"
                >
                  <span>nalayakfounders@gmail.com</span>
                  <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
                </a>
                <p className="text-xs text-paper/60 mt-1">Press, lookbooks, wholesale and creator queries</p>
              </div>

              <div>
                <p className="text-[11px] tracking-[0.2em] text-paper/70">BUSINESS & STUDIO INFORMATION</p>
                <a
                  href="mailto:nalayak.store.info@gmail.com"
                  className="font-display font-bold text-base md:text-lg text-paper hover:underline decoration-1 underline-offset-4 flex items-center justify-between mt-1 group break-all"
                >
                  <span>nalayak.store.info@gmail.com</span>
                  <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
                </a>
                <p className="text-xs text-paper/60 mt-1">General enquiries and business information</p>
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
    { size: 'XS', chest: 36, waist: 26, length: 25.5 },
    { size: 'S', chest: 38, waist: 28, length: 26 },
    { size: 'M', chest: 40, waist: 30, length: 26.5 },
    { size: 'L', chest: 42, waist: 32, length: 27 },
    { size: 'XL', chest: 44, waist: 34, length: 27.5 },
    { size: 'XXL', chest: 46, waist: 36, length: 28 },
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
                  <th className="px-4 py-3 text-left">LENGTH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.size} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-semibold text-ink">{row.size}</td>
                    <td className="px-4 py-3 text-ink/80">{row.chest}" <span className="text-xs text-smoke">({toCm(row.chest)})</span></td>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.size} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-semibold text-ink">{row.size}</td>
                    <td className="px-4 py-3 text-ink/80">{row.waist}" <span className="text-xs text-smoke">({toCm(row.waist)})</span></td>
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
        Size measurements are supplied in inches with centimetre conversions. Sizes currently offered are shown on each product page; XXL measurement references do not mean every item is currently available in XXL.
      </p>
    </main>
  );
}

export function Shipping() {
  useSeo(
    'Shipping',
    'NALAYAK ships across India. Get free shipping over ₹999, or pay ₹99 below that. See dispatch and delivery timelines.',
    { breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Shipping', path: '/shipping' }] }
  );
  return (
    <PageShell kicker="LOGISTICS" title="SHIPPING" testId="shipping-page">
      <p><span className="font-medium text-ink">Free shipping</span> on all orders above ₹999. Below that, a flat ₹99 — someone has to pay the courier, and we'd rather it be you on small orders.</p>
      <p>Orders dispatch within 48 hours from our Kolkata studio. Metro cities receive orders in 2–4 working days; everywhere else in India, 4–7 working days.</p>
      <p>Tracking hits your inbox the moment your order ships. If it hasn't moved in 5 days, write to us and we'll start making calls.</p>
      <p>International shipping is coming. The wrong crowd is global; our logistics are catching up.</p>
    </PageShell>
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
              <a href="https://wa.me/919073175989" target="_blank" rel="noreferrer" className="block text-paper/80 hover:text-paper">WhatsApp · +91 90731 75989</a>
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
    ['How long does delivery take?', 'Orders dispatch within 48 hours. Metro cities usually receive orders in 2–4 working days; other destinations in India take 4–7 working days.'],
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
