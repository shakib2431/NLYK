import { useState } from 'react';

// Single editable configuration array for the top announcement ticker.
// Note: 8-hour dispatch is intentionally omitted because store shipping policy
// states a 48-hour dispatch window (InfoPages.jsx).
export const ANNOUNCEMENT_ITEMS = [
  'NEW YEAR OFFER: IN CITY CREWNECK 20% OFF — ₹2,399.',
  'NEW YEAR OFFER: SHADOW SCALE SWEATPANTS 15% OFF — ₹1,699.',
  'PAY ₹499 TODAY. REST AFTER DISPATCH.',
  'BUILT DIFFERENT. WORN DIFFERENT.',
];

function CompassCrossSeparator() {
  return (
    <svg
      viewBox="0 0 12 12"
      width="9"
      height="9"
      fill="none"
      aria-hidden="true"
      className="shrink-0 opacity-60"
    >
      <path
        d="M6 0.5L7.15 4.85L11.5 6L7.15 7.15L6 11.5L4.85 7.15L0.5 6L4.85 4.85L6 0.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MarqueeSequence({ ariaHidden = false }) {
  // Repeat sequence twice per group so one group exceeds wide desktop viewports cleanly.
  const sequence = [...ANNOUNCEMENT_ITEMS, ...ANNOUNCEMENT_ITEMS];

  return (
    <div
      className="nlyk-marquee-group flex shrink-0 items-center"
      aria-hidden={ariaHidden || undefined}
    >
      {sequence.map((text, idx) => (
        <span
          key={`${idx}-${text}`}
          className="inline-flex shrink-0 items-center gap-7 md:gap-10 pr-7 md:pr-10 whitespace-nowrap"
        >
          <span>{text}</span>
          <CompassCrossSeparator />
        </span>
      ))}
    </div>
  );
}

/**
 * Seamless CSS-driven luxury streetwear announcement ticker.
 */
export default function AnnouncementMarquee() {
  const [paused, setPaused] = useState(false);
  if (!ANNOUNCEMENT_ITEMS.length) return null;

  return (
    <div
      className="nlyk-marquee-viewport relative flex h-[34px] w-full select-none items-center overflow-hidden bg-[#A51E26] font-sans text-[11px] font-semibold uppercase leading-none tracking-[1.8px] text-paper md:h-[36px] md:text-[11.5px]"
      data-testid="announcement-bar"
      role="region"
      aria-label="New Year offers and brand announcements"
    >
      <div className={`nlyk-marquee-track flex items-center w-max${paused ? ' is-paused' : ''}`}>
        <MarqueeSequence />
        <MarqueeSequence ariaHidden />
      </div>
      <button
        type="button"
        className="absolute right-0 z-10 h-full border-l border-paper/20 bg-[#861920] px-3 text-[9px] tracking-[0.12em] text-paper/90 hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper"
        aria-label={paused ? 'Resume announcements' : 'Pause announcements'}
        aria-pressed={paused}
        onClick={() => setPaused((current) => !current)}
      >
        {paused ? 'PLAY' : 'PAUSE'}
      </button>
    </div>
  );
}
