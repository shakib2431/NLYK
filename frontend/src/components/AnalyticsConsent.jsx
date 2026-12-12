import { useState } from 'react';
import { getAnalyticsConsent, saveAnalyticsConsent } from '@/services/analytics';

export default function AnalyticsConsent() {
  const [consent, setConsent] = useState(getAnalyticsConsent);
  if (consent) return null;

  const choose = (granted) => {
    if (saveAnalyticsConsent(granted)) {
      setConsent(granted ? 'granted' : 'denied');
    }
  };

  return (
    <aside
      role="region"
      aria-label="Analytics preferences"
      className="fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-3xl flex-col gap-4 border border-paper/20 bg-ink p-5 text-paper shadow-xl sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm leading-relaxed text-paper/80">
        Optional analytics help us understand what works. No analytics run unless you agree.
      </p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => choose(false)}
          className="min-h-11 border border-paper/40 px-4 text-xs font-semibold tracking-wider hover:bg-paper/10"
        >
          DECLINE
        </button>
        <button
          type="button"
          onClick={() => choose(true)}
          className="min-h-11 bg-paper px-4 text-xs font-semibold tracking-wider text-ink hover:bg-paper/85"
        >
          ACCEPT
        </button>
      </div>
    </aside>
  );
}
