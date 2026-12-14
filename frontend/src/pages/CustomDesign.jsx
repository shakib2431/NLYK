import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Upload } from 'lucide-react';
import { toast } from 'sonner';
import SafeImg from '@/components/SafeImg';
import { Reveal } from '@/components/Reveal';
import { customDesign } from '@/data/storeData';
import { useSeo } from '@/hooks/useSeo';
import { backendBaseUrl } from '@/services/backend';
import './CustomDesign.css';

const EMPTY = {
  name: '', email: '', phone: '', garment: '', description: '',
  vibes: [], colours: [], size: '', budget: '',
};

const inputCls =
  'custom-form-input w-full border px-5 py-4 text-sm tracking-wide focus:outline-none focus:ring-1';

function Field({ label, error, children, testId }) {
  return (
    <div data-testid={testId}>
      <p className="custom-form-label text-[11px] tracking-[0.25em] font-medium mb-3">{label}</p>
      {children}
      {error && <p role="alert" className="mt-2 text-[11px] tracking-[0.15em] text-red-700">{error}</p>}
    </div>
  );
}

function Pills({ options, selected, onToggle, multi = true, testPrefix }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = multi ? selected.includes(o) : selected === o;
        return (
          <button
            key={o}
            type="button"
            aria-pressed={active}
            data-testid={`${testPrefix}-${o.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
            onClick={() => onToggle(o)}
            className="custom-choice-pill border px-5 py-3 text-[11px] tracking-[0.2em] transition-colors duration-200"
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function GarmentSketch({ type = 'hoodie', className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 210"
      className={`studio-garment-sketch ${className}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {type === 'tee' ? (
        <>
          <path d="M63 27 41 35 18 52l14 32 19-9v98h78V75l19 9 14-32-23-17-22-8c-5 11-15 17-28 17S68 38 63 27Z" />
          <path d="M63 27c4 11 14 17 27 17s23-6 27-17M51 75l9 4m60 0 9-4M64 181v7m52-7v7" />
          <path d="M70 54v110m40-110v110" strokeDasharray="2 5" />
        </>
      ) : type === 'pattern' ? (
        <>
          <path d="m31 33 47-12 7 28-47 12-7-28Zm58 2 47 7-5 31-47-7 5-31Zm-46 39 48-8 9 82-48 8-9-82Zm67-3 37 9-17 72-37-9 17-72Z" />
          <path d="m40 47 29-8m19 39 38 5m-60 38 31-5m30 7 14 3M26 26l-8-7m123 22 11-6M91 154l2 15m-58-47-12 1" strokeDasharray="3 4" />
          <path d="M18 18v18m0-9h9m125 20h12m-6-6v12M23 118h10m-5-5v10" />
        </>
      ) : (
        <>
          <path d="M67 31c0-14 9-23 23-23s23 9 23 23l19 7 28 17-14 34-20-10v87c-23 8-65 8-88 0V89L18 99 4 65l28-17 19-7 16-10Z" transform="translate(9 5)" />
          <path d="M76 36c1 12 6 22 14 28 8-6 13-16 14-28M89 64v105m-22-3v-33c0-8 5-13 13-13h20c8 0 13 5 13 13v33M57 48l16 10m55-10-16 10" />
          <path d="M30 74 47 83m87 0 17-9M51 89v77m78-77v77" strokeDasharray="2 5" />
        </>
      )}
      <path d="M154 27h14m-7-7v14M8 145h14m-7-7v14" strokeDasharray="2 3" />
    </svg>
  );
}

export default function CustomDesign() {
  useSeo('Custom Design', 'Your idea. Our craft.');
  const [step, setStep] = useState('form');
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [refNo, setRefNo] = useState('');
  const fileInput = useRef(null);
  const formRef = useRef(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleMulti = (k, v) =>
    setForm((f) => ({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }));

  const addFiles = (list) => {
    Array.from(list).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (e) =>
        setFiles((prev) => [...prev, { name: file.name, preview: e.target.result }]);
      reader.readAsDataURL(file);
    });
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'WE NEED A NAME.';
    if (!form.email.includes('@')) e.email = 'A REAL EMAIL, PLEASE.';
    if (!form.garment) e.garment = 'PICK A GARMENT.';
    if (form.description.trim().length < 10) e.description = 'GIVE US AT LEAST A SENTENCE.';
    if (!form.size) e.size = 'PICK A SIZE.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const review = () => {
    if (!validate()) {
      toast.error('A few things are missing.', { description: 'Check the marked fields.' });
      return;
    }
    setStep('summary');
    window.scrollTo(0, 0);
  };

  const submit = async () => {
    let ref = `NL-${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      const res = await fetch(`${backendBaseUrl()}/api/custom-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, images: files.map((f) => f.name) }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ref) ref = data.ref;
        if (data.emailed) {
          toast.success('Confirmation email sent.', { description: form.email });
        }
      }
    } catch { /* offline — keep mock ref */ }
    setRefNo(ref);
    try {
      const prev = JSON.parse(localStorage.getItem('nalayak_custom_requests') || '[]');
      localStorage.setItem(
        'nalayak_custom_requests',
        JSON.stringify([...prev, { ref, ...form, images: files.map((f) => f.name), at: new Date().toISOString() }])
      );
    } catch { /* storage full — mock anyway */ }
    setStep('success');
    window.scrollTo(0, 0);
  };

  if (step === 'success') {
    return (
      <main className="custom-design-page custom-design-confirmation px-4 md:px-8 py-32 md:py-44 max-w-[900px] mx-auto text-center" data-testid="custom-success">
        <p className="text-[11px] tracking-[0.35em] text-smoke mb-4">REQUEST {refNo}</p>
        <h1 className="font-display font-black uppercase tracking-tighter leading-[0.85] text-[12vw] md:text-[6vw]">
          REQUEST RECEIVED.
        </h1>
        <p className="mt-6 text-smoke text-sm md:text-base max-w-md mx-auto">
          Your idea is now with the Nalayak team. We'll review it and get back to you with the next step.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/" data-testid="custom-back-home-btn" className="bg-ink text-paper px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors">
            BACK TO NALAYAK
          </Link>
          <Link to="/account" data-testid="custom-view-account-btn" className="border border-ink px-8 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors">
            VIEW YOUR ACCOUNT
          </Link>
        </div>
      </main>
    );
  }

  if (step === 'summary') {
    const rows = [
      ['GARMENT', form.garment],
      ['SIZE', form.size],
      ['VIBE', form.vibes.join(', ') || '—'],
      ['COLOURS', form.colours.join(', ') || '—'],
      ['BUDGET', form.budget || 'OPEN'],
      ['IDEA', form.description],
    ];
    return (
      <main className="custom-design-page custom-design-confirmation px-4 md:px-8 py-16 md:py-24 max-w-[900px] mx-auto" data-testid="custom-summary">
        <Reveal y={16}>
          <p className="text-[11px] tracking-[0.3em] text-smoke mb-2">LAST LOOK</p>
          <h1 className="font-display font-black uppercase tracking-tighter leading-[0.9] text-5xl md:text-7xl mb-12">YOUR REQUEST</h1>
        </Reveal>
        <div className="divide-y divide-line border-y border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid md:grid-cols-[200px_1fr] gap-2 py-5">
              <span className="text-[11px] tracking-[0.25em] text-smoke">{k}</span>
              <span className="text-sm leading-relaxed">{v}</span>
            </div>
          ))}
          <div className="grid md:grid-cols-[200px_1fr] gap-2 py-5">
            <span className="text-[11px] tracking-[0.25em] text-smoke">REFERENCE IMAGES</span>
            <div className="flex flex-wrap gap-3">
              {files.length === 0 && <span className="text-sm text-smoke">None attached</span>}
              {files.map((f) => (
                <img key={f.name} src={f.preview} alt={f.name} className="h-20 w-16 object-cover border border-line" />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <button onClick={submit} data-testid="custom-submit-btn" className="bg-ink text-paper px-10 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors">
            SUBMIT REQUEST
          </button>
          <button onClick={() => setStep('form')} data-testid="custom-edit-btn" className="border border-ink px-10 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink hover:text-paper transition-colors">
            EDIT REQUEST
          </button>
        </div>
      </main>
    );
  }

  return (
    <main data-testid="custom-design-page" className="custom-design-page min-h-screen bg-paper text-ink">
      {/* Hero Section — Editorial Split Layout */}
      <section className="custom-hero-section grid lg:grid-cols-12 border-b border-line overflow-hidden bg-transparent">
        {/* Left Column — Editorial Briefing */}
        <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-12 md:px-16 lg:px-20 py-16 md:py-24 order-2 lg:order-1">
          <Reveal y={16}>
            <div className="flex items-center gap-2 mb-4">
              <span className="w-1.5 h-1.5 bg-rust" />
              <p className="text-[11px] tracking-[0.3em] font-mono text-smoke uppercase">
                {customDesign.eyebrow || 'CUSTOM DESIGN / NALAYAK ATELIER'}
              </p>
            </div>

            <h1 className="custom-hero-heading font-display font-black uppercase tracking-tighter leading-[0.88] text-5xl sm:text-6xl md:text-7xl lg:text-8xl text-ink">
              {customDesign.title || 'MAKE IT YOURS.'}
            </h1>

            <p className="mt-6 text-base sm:text-lg text-ink/75 max-w-lg leading-relaxed font-sans">
              {customDesign.desc || "Have an idea that doesn't exist yet? Tell us what you're imagining. We'll explore the concept with you and assess the next steps."}
            </p>

            <div className="custom-hero-stamp mt-6 inline-flex items-center gap-2 border px-3.5 py-1.5">
              <span className="text-[10px] sm:text-[11px] tracking-[0.25em] font-mono uppercase">
                {customDesign.badge || 'YOUR IDEA. OUR CRAFT. BUILT TO BE DIFFERENT.'}
              </span>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}
                data-testid="start-request-btn"
                className="group inline-flex items-center gap-3 bg-ink text-paper px-9 py-4 text-xs tracking-[0.25em] font-bold uppercase hover:bg-charcoal transition-colors cursor-pointer active:scale-[0.99]"
              >
                <span>{customDesign.cta || 'START A REQUEST'}</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="transition-transform group-hover:translate-y-0.5"
                >
                  <path d="M7 13l5 5 5-5M12 6v12" />
                </svg>
              </button>
            </div>
          </Reveal>
        </div>

        {/* Right Column — Authentic Atelier Workbench Photography */}
        <div className="lg:col-span-5 relative min-h-[360px] sm:min-h-[460px] lg:min-h-[620px] bg-neutral-900 border-b lg:border-b-0 lg:border-l border-line order-1 lg:order-2 overflow-hidden group">
          <SafeImg
            id={customDesign.heroImage}
            w={1600}
            alt="Nalayak custom design atelier workbench with drafting shears, pattern sketches, and heavyweight fabric swatches"
            className="absolute inset-0 h-full w-full object-cover object-center filter brightness-[0.93] transition-transform duration-700 group-hover:scale-105"
          />
          {/* Streetwear studio atmospheric vignette */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-transparent pointer-events-none" />

          <div className="custom-hero-sketch-wrap" aria-hidden="true">
            <p className="custom-spec-note">01 / SILHOUETTE STUDY</p>
            <GarmentSketch type="hoodie" className="custom-hero-sketch" />
            <span className="custom-sketch-measure">FIT / 02</span>
          </div>

          {/* Studio Watermark & Status Pill */}
          <div className="absolute bottom-6 left-6 z-10 flex items-center gap-2 border border-paper/30 bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-full text-[10px] font-mono tracking-widest text-paper/90 uppercase">
            <span className="w-1.5 h-1.5 bg-paper" />
            <span>NALAYAK ATELIER · SAMPLE ROOM 01</span>
          </div>
        </div>
      </section>

      {/* Three-Step Bespoke Workflow Process Section */}
      <section className="custom-process-section relative isolate overflow-hidden border-b border-line px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24" data-testid="custom-process-section">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(122,67,49,0.28) 1px, transparent 1.5px)',
            backgroundSize: '24px 24px',
            maskImage: 'linear-gradient(120deg, transparent 5%, black 70%)',
          }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-32 h-[28rem] w-[28rem] rounded-full border border-rust/20 sm:-right-20 sm:-top-44 sm:h-[36rem] sm:w-[36rem]">
          <div className="absolute inset-8 rounded-full border border-rust/15" />
          <div className="absolute inset-16 rounded-full border border-dashed border-rust/20" />
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-rust/10" />
          <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-rust/10" />
        </div>
        <div className="relative z-10 mx-auto max-w-[1400px]">
          {/* Section Header */}
          <Reveal y={12}>
            <div className="mb-10 flex flex-col justify-between gap-5 border-b border-rust/25 pb-6 sm:mb-12 md:mb-16 md:flex-row md:items-end">
              <div>
                <p className="mb-3 flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.3em] text-rust">
                  <span className="h-2 w-2 rotate-45 bg-rust" />
                  FROM FIRST SKETCH TO FINAL BRIEF
                </p>
                <h2 className="max-w-[18ch] font-display text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#F3F0E8] sm:text-4xl md:text-5xl">
                  HOW YOUR CUSTOM PIECE TAKES SHAPE
                </h2>
              </div>
              <p className="custom-process-stamp inline-flex w-fit items-center gap-2 border px-3 py-2 text-[10px] font-mono uppercase tracking-[0.16em] text-rust">
                <span className="h-1.5 w-1.5 rounded-full bg-rust" />
                3 STEPS / MADE WITH YOU
              </p>
            </div>
          </Reveal>

          <div className="grid gap-4 md:grid-cols-3 md:gap-5">
            {/* Step 01 */}
            <Reveal delay={0.05}>
              <div className="custom-process-card group relative h-full min-h-[220px] overflow-hidden border p-6 transition-all duration-300 hover:-translate-y-1 sm:p-7">
                <span aria-hidden="true" className="custom-process-index pointer-events-none absolute -right-2 -top-8 font-display text-[9rem] font-black leading-none tracking-tighter">01</span>
                <GarmentSketch type="tee" className="custom-card-sketch" />
                <div className="relative z-10">
                  <div className="mb-8 flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center bg-rust font-mono text-sm font-bold text-paper">01</span>
                    <span className="h-px flex-1 bg-rust/20 mx-4" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-rust">THE BRIEF</span>
                  </div>
                  <h3 className="custom-process-title mb-3 font-display text-xl font-black uppercase tracking-tight md:text-2xl">SHARE YOUR IDEA</h3>
                  <p className="custom-process-copy font-sans text-sm leading-relaxed">
                    Tell us what garment, graphic or concept you have in mind. Upload any sketches, moodboards, or references.
                  </p>
                </div>
              </div>
            </Reveal>

            {/* Step 02 */}
            <Reveal delay={0.1}>
              <div className="custom-process-card group relative h-full min-h-[220px] overflow-hidden border p-6 transition-all duration-300 hover:-translate-y-1 sm:p-7">
                <span aria-hidden="true" className="custom-process-index pointer-events-none absolute -right-2 -top-8 font-display text-[9rem] font-black leading-none tracking-tighter">02</span>
                <GarmentSketch type="hoodie" className="custom-card-sketch" />
                <div className="relative z-10">
                  <div className="mb-8 flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center bg-rust font-mono text-sm font-bold text-paper">02</span>
                    <span className="h-px flex-1 bg-rust/20 mx-4" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-rust">THE DIRECTION</span>
                  </div>
                  <h3 className="custom-process-title mb-3 font-display text-xl font-black uppercase tracking-tight md:text-2xl">DISCUSS THE DESIGN</h3>
                  <p className="custom-process-copy font-sans text-sm leading-relaxed">
                    Our team reviews the brief and discusses feasibility, silhouette cuts, fabric weight, and next steps with you.
                  </p>
                </div>
              </div>
            </Reveal>

            {/* Step 03 */}
            <Reveal delay={0.15}>
              <div className="custom-process-card group relative h-full min-h-[220px] overflow-hidden border p-6 transition-all duration-300 hover:-translate-y-1 sm:p-7">
                <span aria-hidden="true" className="custom-process-index pointer-events-none absolute -right-2 -top-8 font-display text-[9rem] font-black leading-none tracking-tighter">03</span>
                <GarmentSketch type="pattern" className="custom-card-sketch" />
                <div className="relative z-10">
                  <div className="mb-8 flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center bg-rust font-mono text-sm font-bold text-paper">03</span>
                    <span className="h-px flex-1 bg-rust/20 mx-4" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-rust">THE MAKE</span>
                  </div>
                  <h3 className="custom-process-title mb-3 font-display text-xl font-black uppercase tracking-tight md:text-2xl">EXPLORE PRODUCTION</h3>
                  <p className="custom-process-copy font-sans text-sm leading-relaxed">
                    Confirm available options, sample iterations, quantities and costs once feasibility is agreed upon.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Workflow Footnote Disclaimer */}
          <div className="custom-process-footnote mt-12 pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono tracking-wider">
            <span>* FEASIBILITY AND ESTIMATES CONFIRMED ONLY AFTER DIRECT CONSULTATION.</span>
            <button
              type="button"
              onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="underline cursor-pointer font-medium uppercase transition-colors"
            >
              SUBMIT YOUR BRIEF BELOW ↓
            </button>
          </div>
        </div>
      </section>

      <section ref={formRef} className="custom-form-section px-4 md:px-8 py-20 md:py-28 max-w-[1000px] mx-auto" data-testid="custom-form-section">
        <div className="space-y-16">
          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">01</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">WHO ARE YOU</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="NAME" error={errors.name} testId="field-name">
                  <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="YOUR NAME" aria-label="Name" data-testid="custom-name-input" className={inputCls} />
                </Field>
                <Field label="EMAIL" error={errors.email} testId="field-email">
                  <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="YOU@EMAIL.COM" aria-label="Email" data-testid="custom-email-input" className={inputCls} />
                </Field>
                <Field label="PHONE" testId="field-phone">
                  <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="OPTIONAL" aria-label="Phone" data-testid="custom-phone-input" className={inputCls} />
                </Field>
              </div>
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">02</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">THE PIECE</h2>
              <div className="space-y-8">
                <Field label="WHAT ARE YOU LOOKING TO CREATE?" error={errors.garment} testId="field-garment">
                  <Pills options={customDesign.garments} selected={form.garment} multi={false} onToggle={(v) => set('garment', v)} testPrefix="garment" />
                </Field>
                <Field label="SIZE" error={errors.size} testId="field-size">
                  <Pills options={customDesign.sizes} selected={form.size} multi={false} onToggle={(v) => set('size', v)} testPrefix="size" />
                </Field>
              </div>
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">03</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">THE IDEA</h2>
              <Field label="DESCRIBE YOUR IDEA" error={errors.description} testId="field-description">
                <textarea
                  value={form.description}
                  onChange={(e) => set('description', e.target.value)}
                  rows={6}
                  placeholder="BE SPECIFIC. WE READ EVERY WORD."
                  aria-label="Describe your idea"
                  data-testid="custom-description-input"
                  className={inputCls}
                />
              </Field>
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">04</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">THE VIBE</h2>
              <Field label="WHAT'S THE VIBE?" testId="field-vibe">
                <Pills options={customDesign.vibes} selected={form.vibes} onToggle={(v) => toggleMulti('vibes', v)} testPrefix="vibe" />
              </Field>
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">05</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">COLOURS & BUDGET</h2>
              <div className="space-y-8">
                <Field label="PREFERRED COLOURS" testId="field-colours">
                  <div className="flex flex-wrap gap-3">
                    {customDesign.colours.map((c) => {
                      const active = form.colours.includes(c.name);
                      return (
                        <button
                          key={c.name}
                          type="button"
                          aria-pressed={active}
                          data-testid={`colour-${c.name.toLowerCase().replace(/\s+/g, '-')}`}
                          onClick={() => toggleMulti('colours', c.name)}
                          className={`flex items-center gap-2 border px-4 py-2.5 text-[11px] tracking-[0.2em] transition-colors duration-200 ${active ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'}`}
                        >
                          <span className="h-3.5 w-3.5 border border-current" style={{ backgroundColor: c.hex }} />
                          {c.name.toUpperCase()}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <Field label="BUDGET RANGE — OPTIONAL" testId="field-budget">
                  <Pills options={customDesign.budgets} selected={form.budget} multi={false} onToggle={(v) => set('budget', form.budget === v ? '' : v)} testPrefix="budget" />
                </Field>
              </div>
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal">
            <div>
              <p className="font-display font-black text-smoke/40 text-4xl tracking-tighter mb-6">06</p>
              <h2 className="font-display font-extrabold uppercase tracking-tight text-2xl md:text-3xl mb-8">INSPIRATION</h2>
              <div
                onClick={() => fileInput.current?.click()}
                onKeyDown={(e) => e.key === 'Enter' && fileInput.current?.click()}
                role="button"
                tabIndex={0}
                aria-label="Upload inspiration images"
                data-testid="upload-dropzone"
                className="border border-dashed border-smoke/60 px-6 py-14 text-center cursor-pointer hover:border-ink transition-colors duration-300"
              >
                <Upload size={22} strokeWidth={1.5} className="mx-auto text-smoke" />
                <p className="mt-4 text-[11px] tracking-[0.25em] font-medium">UPLOAD INSPIRATION</p>
                <p className="mt-2 text-[11px] text-smoke tracking-wide">Screenshots, sketches, moodboards. Images only.</p>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  data-testid="upload-input"
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
                />
              </div>
              {files.length > 0 && (
                <div className="mt-6 grid grid-cols-3 sm:grid-cols-4 gap-3" data-testid="upload-preview-list">
                  {files.map((f, i) => (
                    <div key={`${f.name}-${i}`} className="relative group border border-line">
                      <img src={f.preview} alt={f.name} className="h-28 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label={`Remove ${f.name}`}
                        data-testid={`upload-remove-${i}`}
                        className="absolute top-1.5 right-1.5 bg-ink text-paper p-1 opacity-90 hover:opacity-100"
                      >
                        <X size={12} />
                      </button>
                      <p className="px-2 py-1.5 text-[10px] tracking-wide text-smoke truncate">{f.name}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal>

          <Reveal className="custom-form-reveal custom-form-submit">
            <div className="pt-4 border-t border-ink">
              <button onClick={review} data-testid="custom-review-btn" className="bg-ink text-paper px-12 py-4 text-[11px] tracking-[0.3em] font-medium hover:bg-ink/85 transition-colors duration-300">
                REVIEW REQUEST
              </button>
              <p className="mt-4 text-[11px] tracking-[0.2em] text-smoke">CUSTOM PIECES ARE FINAL SALE. OBVIOUSLY.</p>
            </div>
          </Reveal>
        </div>
      </section>
    </main>
  );
}
