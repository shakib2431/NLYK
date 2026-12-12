import './WhatsAppFloat.css';
import { useLocation } from 'react-router-dom';
import { WHATSAPP_SUPPORT_URL } from '@/services/support';

export default function WhatsAppFloat() {
  const { pathname } = useLocation();
  if (pathname === '/cart') return null;

  return (
    <div className="whatsapp-dock">
      <a
        className="whatsapp-dock__note"
        href={WHATSAPP_SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Start a WhatsApp conversation with NALAYAK at +91 79800 74936"
      >
        <span className="whatsapp-dock__eyebrow">
          <span className="whatsapp-dock__online" />
          WHATSAPP / DIRECT
        </span>
        <span className="whatsapp-dock__number">+91 79800 74936</span>
        <span className="whatsapp-dock__action">
          SAY HELLO
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
            <path d="M3 8h9m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </a>
      <a
        className="whatsapp-orb"
        href={WHATSAPP_SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open WhatsApp with a greeting for NALAYAK"
        title="Chat with NALAYAK on WhatsApp"
      >
        <span className="whatsapp-orb__pulse" aria-hidden="true" />
        <span className="whatsapp-orb__core" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M20.2 11.7a8.1 8.1 0 0 1-12 7.1L3 20l1.3-5a8.1 8.1 0 1 1 15.9-3.3Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path
              d="M8.2 8.2c.2-.5.4-.5.7-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4 0 .6l-.5.7c-.2.2-.2.4 0 .6.4.7 1.1 1.4 1.8 1.8.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.6.7c.3.1.4.3.4.5 0 .4-.2 1.1-.6 1.4-.4.4-1 .6-1.6.5-1-.2-2.2-.8-3.4-1.8-1-.8-1.7-1.8-2.1-2.8-.4-.8-.4-1.5-.1-2 .2-.4.5-.7.8-.7Z"
              fill="currentColor"
            />
          </svg>
        </span>
        <span className="whatsapp-orb__status" aria-hidden="true" />
      </a>
    </div>
  );
}
