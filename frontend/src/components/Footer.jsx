import { lazy, Suspense, useRef } from 'react';
import { useInView } from 'framer-motion';
import { Instagram } from 'lucide-react';
import { Link } from 'react-router-dom';
import { footerLinks, site } from '@/data/storeData';

const RotatingPackage3D = lazy(() => import('@/components/RotatingPackage3D'));

export default function Footer() {
  const packageRef = useRef(null);
  const showPackage = useInView(packageRef, { once: true, margin: '200px' });

  return (
    <footer className="bg-ink text-paper" data-testid="site-footer">
      <div className="mx-auto max-w-[1600px] px-4 md:px-8 pt-16 md:pt-24 pb-10">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-10 md:gap-8 pb-16 border-b border-paper/15">

<div className="col-span-2">
  <div className="flex items-center gap-4 sm:gap-6 mb-6">
    <Link to="/" aria-label="NALAYAK home" className="inline-block shrink-0">
      <img
        src="/brand/nalayak-header-name-slogan.png"
        alt="NALAYAK"
        className="block h-auto w-[180px] object-contain md:w-[210px]"
      />
    </Link>
    <div ref={packageRef} className="shrink-0 flex min-h-[95px] min-w-[80px] items-center sm:min-h-[105px] sm:min-w-[90px] md:min-h-[115px] md:min-w-[100px]" data-testid="footer-3d-package">
      {showPackage && (
        <Suspense fallback={<span className="w-[80px] h-[95px] sm:w-[90px] sm:h-[105px] md:w-[100px] md:h-[115px]" aria-hidden="true" />}>
          <RotatingPackage3D className="w-[80px] h-[95px] sm:w-[90px] sm:h-[105px] md:w-[100px] md:h-[115px]" />
        </Suspense>
      )}
    </div>
  </div>


            <p className="text-sm text-paper/70 max-w-xs leading-relaxed">
              Clothes for the wrong crowd. Made in India, shipped everywhere, worn unapologetically.
            </p>
            <div className="flex gap-3 mt-6">
             
<a
  href="https://www.instagram.com/nalayak.store/"
  target="_blank"
  rel="noopener noreferrer"
  data-testid="social-instagram"
  aria-label="Instagram"
  className="p-2 border border-paper/25 hover:bg-paper hover:text-ink transition-colors duration-300"
>
  <Instagram size={16} strokeWidth={1.5} />
</a>

              <a
                href="https://www.facebook.com/share/1CFpV6ezbz/?mibextid=wwXIfr"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="social-facebook"
                aria-label="Facebook"
                className="p-2 border border-paper/25 hover:bg-paper hover:text-ink transition-colors duration-300"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 8h3V4h-3c-3 0-5 2-5 5v3H6v4h3v4h4v-4h3l1-4h-4V9c0-.6.4-1 1-1Z" />
                </svg>
              </a>
            </div>
          </div>
          {Object.entries(footerLinks).map(([col, links]) => (
            <div key={col}>
              <p className="text-[11px] tracking-[0.3em] text-paper/50 mb-4">{col}</p>
              <ul className="space-y-2.5">
                {links.map((l) => (
                  <li key={l.label}>
                    {l.to.startsWith('http') ? (
                      <a
                        href={l.to}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`footer-${col.toLowerCase()}-${l.label.toLowerCase().replace(/\s+/g, '-')}`}
                        className="text-sm text-paper/75 hover:text-paper transition-colors duration-300"
                      >
                        {l.label}
                      </a>
                    ) : (
                      <Link
                        to={l.to}
                        data-testid={`footer-${col.toLowerCase()}-${l.label.toLowerCase().replace(/\s+/g, '-')}`}
                        className="text-sm text-paper/75 hover:text-paper transition-colors duration-300"
                      >
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* <div className="py-12 md:py-16 overflow-hidden">
  <p
    className="font-display font-extrabold uppercase tracking-tight leading-none text-[clamp(4.5rem,8vw,9rem)] text-paper/95 select-none"
    aria-hidden="true"
  >
    NALAYAK
  </p>
</div> */}




        <div className="pb-8 text-[10px] leading-relaxed tracking-[0.08em] text-paper/55">
          <p className="font-semibold text-paper/75">LEGAL SELLER: NALAYAK</p>
          <p>7/1 Bedia Danga, Masjid Bari Bye Lane, Bediadanga, West Bengal 700039, India</p>
          <p>Support: nalayakstoresupport@gmail.com · WhatsApp: +91 79800 74936 / +91 90737 15989</p>
          <p>GST details are shown on the applicable tax invoice.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-6 pt-8 border-t border-paper/15">
          <p className="text-[11px] tracking-[0.15em] text-paper/50">
           © {new Date().getFullYear()} {site.name}. ALL WRONGS RESERVED.
          </p>
          <div className="flex items-center gap-2">
            {['UPI', 'VISA', 'MASTERCARD', 'RUPAY', 'COD'].map((p) => (
              <span key={p} className="border border-paper/25 px-2 py-1 text-[9px] tracking-[0.15em] text-paper/60">{p}</span>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[11px] tracking-[0.15em] text-paper/50">
            <span>INDIA · INR</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
