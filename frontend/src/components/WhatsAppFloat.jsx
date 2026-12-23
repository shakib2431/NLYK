import './WhatsAppFloat.css';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { WHATSAPP_SUPPORT_URL } from '@/services/support';

export default function WhatsAppFloat() {
  const { pathname } = useLocation();
  const orbRef = useRef(null);
  const dragRef = useRef(null);
  const movedRef = useRef(false);
  const [top, setTop] = useState(null);

  useEffect(() => {
    if (top !== null) return;
    const savedTop = Number(sessionStorage.getItem('nalayak-whatsapp-top'));
    if (Number.isFinite(savedTop) && savedTop >= 12) {
      setTop(savedTop);
    }
  }, [top]);

  useEffect(() => {
    if (top === null) return;
    sessionStorage.setItem('nalayak-whatsapp-top', String(top));
  }, [top]);

  if (pathname === '/cart' || pathname.startsWith('/product/')) return null;

  const clampTop = (value) => {
    const orbHeight = orbRef.current?.offsetHeight || 68;
    return Math.max(12, Math.min(window.innerHeight - orbHeight - 12, value));
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = orbRef.current.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetY: event.clientY - rect.top,
    };
    movedRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const nextTop = clampTop(event.clientY - drag.offsetY);
    if (Math.abs(nextTop - (top ?? event.currentTarget.getBoundingClientRect().top)) > 4) {
      movedRef.current = true;
    }
    setTop(nextTop);
  };

  const finishDrag = (event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
  };

  const handleClick = (event) => {
    if (movedRef.current) {
      event.preventDefault();
      movedRef.current = false;
    }
  };

  return (
    <div
      className="whatsapp-dock"
      style={top !== null ? { top: `${top}px`, bottom: 'auto' } : undefined}
    >
      <a
        className="whatsapp-orb"
        ref={orbRef}
        href={WHATSAPP_SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open WhatsApp with a greeting for NALAYAK"
        title="Chat with NALAYAK on WhatsApp"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={handleClick}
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
