import { useEffect, useRef, useState } from 'react';
import { X, Maximize, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { motion } from 'framer-motion';
import SafeImg from '@/components/SafeImg';
import { img } from '@/data/storeData';

export default function Viewer3D({ product, onClose }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rotating, setRotating] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [frameZoom, setFrameZoom] = useState(1);
  const viewerRef = useRef(null);
  const shellRef = useRef(null);
  const closeRef = useRef(null);
  const dragXRef = useRef(null);
  const spinImages = Array.isArray(product.spinImages) && product.spinImages.length >= 12
    ? product.spinImages
    : [];
  const hasModel = Boolean(product.modelUrl?.trim());

  useEffect(() => {
    let alive = true;
    if (hasModel) {
      import('@google/model-viewer')
        .then(() => alive && setReady(true))
        .catch(() => alive && setFailed(true));
    } else {
      setReady(true);
    }
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [hasModel, onClose]);

  useEffect(() => {
    if (!spinImages.length || !rotating) return undefined;
    const timer = window.setInterval(() => {
      setFrameIndex((index) => (index + 1) % spinImages.length);
    }, Math.max(75, 3600 / spinImages.length));
    return () => window.clearInterval(timer);
  }, [rotating, spinImages.length]);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const onErr = () => setFailed(true);
    el.addEventListener('error', onErr);
    return () => el.removeEventListener('error', onErr);
  }, [ready]);

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else shellRef.current?.requestFullscreen?.();
  };

  const setFov = (delta) => {
    const el = viewerRef.current;
    if (!el) {
      setFrameZoom((zoom) => Math.min(2.5, Math.max(1, zoom + (delta < 0 ? 0.25 : -0.25))));
      return;
    }
    const cur = parseFloat(el.getAttribute('field-of-view') || '30');
    el.setAttribute('field-of-view', `${Math.min(45, Math.max(15, cur + delta))}deg`);
  };

  const posterSource = product.posterImage || product.images?.[0] || '';
  const poster = posterSource.startsWith('/') || /^https?:\/\//i.test(posterSource)
    ? posterSource
    : img(posterSource, 1200);
  const moveFrame = (steps) => {
    setFrameIndex((index) => ((index + steps) % spinImages.length + spinImages.length) % spinImages.length);
  };
  const handlePointerDown = (event) => {
    if (!spinImages.length) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragXRef.current = event.clientX;
    setRotating(false);
  };
  const handlePointerMove = (event) => {
    if (dragXRef.current === null) return;
    const delta = event.clientX - dragXRef.current;
    const steps = Math.trunc(delta / 6);
    if (steps) {
      moveFrame(steps);
      dragXRef.current += steps * 6;
    }
  };
  const handlePointerUp = () => {
    dragXRef.current = null;
  };

  return (
    <motion.div
      ref={shellRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} 360 degree product viewer`}
      className="fixed inset-0 z-50 bg-ink text-paper flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      data-testid="viewer-3d"
    >
      <div className="flex items-center justify-between px-4 md:px-8 h-16 border-b border-paper/15 shrink-0">
        <div>
          <p className="text-[10px] tracking-[0.3em] text-paper/50">
            {product.conceptPreview ? '360° CONCEPT PREVIEW' : '360° PRODUCT VIEW'}
          </p>
          <p className="font-display font-bold uppercase tracking-tight text-sm md:text-base">{product.name}</p>
          {product.conceptPreview && (
            <p className="mt-0.5 text-[9px] tracking-[0.16em] text-paper/45">
              BUILT FROM FRONT / BACK ARTWORK · SIDE DETAILS APPROXIMATED
            </p>
          )}
        </div>
        <button
          ref={closeRef}
          data-testid="viewer-3d-close"
          onClick={onClose}
          aria-label="Close 3D viewer"
          className="flex items-center gap-2 text-[11px] tracking-[0.25em] hover:text-paper/60 transition-colors"
        >
          CLOSE <X size={18} strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 relative min-h-0">
        {failed || (!hasModel && !spinImages.length) ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center" data-testid="viewer-3d-fallback">
            <div className="max-w-md w-full aspect-[3/4] max-h-[60vh] overflow-hidden border border-paper/20">
              <SafeImg id={posterSource} w={900} alt={product.name} className="h-full w-full object-cover" />
            </div>
            <p className="mt-6 text-[11px] tracking-[0.25em] text-paper/60">
              {failed ? 'THE 360° ASSET COULD NOT BE LOADED.' : 'A VERIFIED 3D MODEL OR 12+ TURNTABLE FRAMES ARE REQUIRED.'}
            </p>
          </div>
        ) : !ready ? (
          <div className="absolute inset-0 flex items-center justify-center" data-testid="viewer-3d-loading">
            <p className="text-[11px] tracking-[0.35em] text-paper/60 animate-pulse">PREPARING 360° VIEW</p>
          </div>
        ) : spinImages.length ? (
          <div
            role="application"
            tabIndex={0}
            aria-label={`360 degree view of ${product.name}. Drag to rotate or use the left and right arrow keys.`}
            className="absolute inset-0 flex items-center justify-center overflow-hidden bg-charcoal touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-paper"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                setRotating(false);
                moveFrame(event.key === 'ArrowRight' ? 1 : -1);
              }
            }}
            data-testid="viewer-360-spin"
          >
            <img
              src={spinImages[frameIndex]}
              alt=""
              draggable="false"
              onError={() => setFailed(true)}
              className="h-full w-full select-none object-contain"
              style={{ transform: `scale(${frameZoom})` }}
            />
            <span className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 bg-ink/70 px-3 py-2 text-[9px] tracking-[0.2em] text-paper/75">
              DRAG TO ROTATE · {String(frameIndex + 1).padStart(2, '0')} / {String(spinImages.length).padStart(2, '0')}
            </span>
          </div>
        ) : (
          <div className="absolute inset-0">
            <model-viewer
              ref={viewerRef}
              src={product.modelUrl}
              poster={poster}
              camera-controls
              auto-rotate={rotating}
              field-of-view="30deg"
              touch-action="none"
              shadow-intensity="1"
              exposure="1"
              style={{ width: '100%', height: '100%', background: 'transparent', touchAction: 'none' }}
              aria-label={`Interactive 3D model of ${product.name}`}
            />
            {product.conceptPreview && (
              <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap bg-ink/70 px-3 py-2 text-[9px] tracking-[0.18em] text-paper/70">
                CONCEPT MESH · NOT A FIT OR CONSTRUCTION REFERENCE
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-6 md:gap-10 px-4 h-16 border-t border-paper/15 shrink-0" data-testid="viewer-3d-controls">
        <button
          data-testid="viewer-3d-rotate"
          onClick={() => setRotating(!rotating)}
          aria-pressed={rotating}
          aria-label="Toggle auto rotation"
          className={`flex items-center gap-2 text-[11px] tracking-[0.25em] transition-colors ${rotating ? 'text-paper' : 'text-paper/50 hover:text-paper'}`}
        >
          <RotateCw size={15} strokeWidth={1.5} /> ROTATE
        </button>
        <div className="flex items-center gap-3" role="group" aria-label="Zoom controls">
          <button data-testid="viewer-3d-zoom-out" onClick={() => setFov(5)} aria-label="Zoom out" className="text-paper/50 hover:text-paper transition-colors">
            <ZoomOut size={16} strokeWidth={1.5} />
          </button>
          <span className="text-[9px] md:text-[11px] tracking-[0.16em] md:tracking-[0.25em] text-paper/50">
            {spinImages.length ? 'DRAG TO ROTATE' : (
              <>
                <span className="sm:hidden">SWIPE TO ROTATE</span>
                <span className="hidden sm:inline">DRAG · PINCH · SCROLL</span>
              </>
            )}
          </span>
          <button data-testid="viewer-3d-zoom-in" onClick={() => setFov(-5)} aria-label="Zoom in" className="text-paper/50 hover:text-paper transition-colors">
            <ZoomIn size={16} strokeWidth={1.5} />
          </button>
        </div>
        <button
          data-testid="viewer-3d-fullscreen"
          onClick={fullscreen}
          aria-label="Toggle fullscreen"
          className="flex items-center gap-2 text-[11px] tracking-[0.25em] text-paper/50 hover:text-paper transition-colors"
        >
          <Maximize size={15} strokeWidth={1.5} /> FULLSCREEN
        </button>
      </div>
    </motion.div>
  );
}
