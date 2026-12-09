import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useReducedMotion } from 'framer-motion';
import { useStore } from '@/context/StoreContext';
import { formatINR } from '@/data/storeData';

const cutoutCache = new Map();

/**
 * Removes connected light studio backgrounds via edge flood-fill matting
 * so garments render as clean transparent silhouettes hanging on the rack.
 */
function cutOutStudioGarment(src) {
  if (!src) return Promise.resolve(src);
  if (cutoutCache.has(src)) return cutoutCache.get(src);

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const corners = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        corners.forEach((off) => {
          bgR += data[off];
          bgG += data[off + 1];
          bgB += data[off + 2];
        });
        bgR /= 4;
        bgG /= 4;
        bgB /= 4;

        const total = w * h;
        const visited = new Uint8Array(total);
        const isBg = new Uint8Array(total);
        const queue = new Int32Array(total);
        let qHead = 0;
        let qTail = 0;

        const isBackdropPixel = (idx) => {
          const o = idx * 4;
          const r = data[o];
          const g = data[o + 1];
          const b = data[o + 2];
          const dr = r - bgR;
          const dg = g - bgG;
          const db = b - bgB;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          const luma = (r + g + b) / 3;
          return (dist < 42 && chroma < 28 && luma > 180) || (luma > 242 && chroma < 14);
        };

        for (let x = 0; x < w; x++) {
          const top = x;
          const bot = (h - 1) * w + x;
          if (!visited[top] && isBackdropPixel(top)) { visited[top] = 1; queue[qTail++] = top; }
          if (!visited[bot] && isBackdropPixel(bot)) { visited[bot] = 1; queue[qTail++] = bot; }
        }
        for (let y = 0; y < h; y++) {
          const left = y * w;
          const right = y * w + (w - 1);
          if (!visited[left] && isBackdropPixel(left)) { visited[left] = 1; queue[qTail++] = left; }
          if (!visited[right] && isBackdropPixel(right)) { visited[right] = 1; queue[qTail++] = right; }
        }

        while (qHead < qTail) {
          const curr = queue[qHead++];
          isBg[curr] = 1;
          const cx = curr % w;
          const cy = (curr / w) | 0;

          if (cx > 0) {
            const n = curr - 1;
            if (!visited[n] && isBackdropPixel(n)) { visited[n] = 1; queue[qTail++] = n; }
          }
          if (cx < w - 1) {
            const n = curr + 1;
            if (!visited[n] && isBackdropPixel(n)) { visited[n] = 1; queue[qTail++] = n; }
          }
          if (cy > 0) {
            const n = curr - w;
            if (!visited[n] && isBackdropPixel(n)) { visited[n] = 1; queue[qTail++] = n; }
          }
          if (cy < h - 1) {
            const n = curr + w;
            if (!visited[n] && isBackdropPixel(n)) { visited[n] = 1; queue[qTail++] = n; }
          }
        }

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let i = 0; i < total; i++) {
          if (isBg[i]) {
            data[i * 4 + 3] = 0;
            continue;
          }
          const x = i % w;
          const y = (i / w) | 0;
          let bgNeighbors = 0;
          if (x > 0 && isBg[i - 1]) bgNeighbors++;
          if (x < w - 1 && isBg[i + 1]) bgNeighbors++;
          if (y > 0 && isBg[i - w]) bgNeighbors++;
          if (y < h - 1 && isBg[i + w]) bgNeighbors++;

          if (bgNeighbors > 0) {
            const o = i * 4;
            const luma = (data[o] + data[o + 1] + data[o + 2]) / 3;
            if (luma > 185) {
              data[o + 3] = Math.round(255 * Math.max(0.18, 1 - bgNeighbors * 0.22));
            }
          }

          if (data[i * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }

        ctx.putImageData(imgData, 0, 0);

        const cw = Math.max(1, maxX - minX + 1);
        const ch = Math.max(1, maxY - minY + 1);
        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        out.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
        resolve(out.toDataURL('image/png'));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  cutoutCache.set(src, promise);
  return promise;
}

function stepSpring(val, vel, target, stiffness = 0.12, damping = 0.76) {
  const force = (target - val) * stiffness;
  const nextVel = (vel + force) * damping;
  return [val + nextVel, nextVel];
}

function HangerSvg() {
  return (
    <svg
      viewBox="0 0 130 46"
      className="w-20 sm:w-24 md:w-28 h-auto pointer-events-none drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]"
      fill="none"
    >
      <path d="M65 3 C65 0.5, 72 1, 72 6 C72 11, 65 12, 65 17" stroke="#525252" strokeWidth="3" strokeLinecap="round" />
      <path d="M65 3 C65 0.5, 72 1, 72 6 C72 11, 65 12, 65 17" stroke="#e5e5e5" strokeWidth="1" strokeLinecap="round" />
      <path d="M65 16 L10 38 C6 39.5, 7 44, 12 44 L118 44 C123 44, 124 39.5, 120 38 Z" fill="#231c18" stroke="#110d0b" strokeWidth="1.2" />
      <path d="M65 18 L18 38 L112 38 Z" fill="#322823" opacity="0.55" />
    </svg>
  );
}

export default function RackHero({ products = [] }) {
  const { addToCart } = useStore();
  const reduceMotion = useReducedMotion();

  const rackProducts = useMemo(() => {
    const active = (products || []).filter((p) => p && p.status !== 'archived');
    const topwear = active.filter((p) =>
      ['hoodies', 'tees', 'shirts'].includes((p.category || '').toLowerCase())
    );
    const list = topwear.length > 0 ? topwear : active;
    return list.slice(0, 8);
  }, [products]);

  const [hoveredIdx, setHoveredIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [side, setSide] = useState('front');
  const [selectedSize, setSelectedSize] = useState(null);
  const [cutouts, setCutouts] = useState({});
  const [isInView, setIsInView] = useState(true);

  const stageRef = useRef(null);
  const frameRef = useRef(null);
  const shadowRef = useRef(null);
  const slotElsRef = useRef([]);
  const flipperElsRef = useRef([]);
  const statesRef = useRef([]);
  const interactionRef = useRef({
    hoveredIdx: 0,
    selectedIdx: null,
    side: 'front',
    tiltX: 0,
    tiltY: 0,
    count: 0,
  });

  // Sync latest React interaction state into animation loop ref
  useEffect(() => {
    interactionRef.current.hoveredIdx = hoveredIdx;
    interactionRef.current.selectedIdx = selectedIdx;
    interactionRef.current.side = side;
    interactionRef.current.count = rackProducts.length;
  }, [hoveredIdx, selectedIdx, side, rackProducts.length]);

  // Reset physics state array whenever product list changes
  useEffect(() => {
    statesRef.current = rackProducts.map((_, idx) => ({
      x: 0,
      vx: 0,
      rotY: idx === 0 ? 0 : -56,
      vRotY: 0,
      swingZ: 0,
      vSwingZ: 0,
      scale: idx === 0 ? 1.06 : 0.88,
      vScale: 0,
      blur: 0,
      opacity: 1,
    }));
    setHoveredIdx(0);
    setSelectedIdx(null);
    setSide('front');
    setSelectedSize(null);
  }, [rackProducts]);

  // Pre-compute transparent garment cutouts
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
    }, { rootMargin: '120px' });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timerId;
    const sources = [...new Set(
      rackProducts.flatMap((product) => product.images?.slice(0, 2) || []).filter(Boolean)
    )];

    const processNext = () => {
      if (cancelled || sources.length === 0) return;
      const src = sources.shift();
      cutOutStudioGarment(src).then((png) => {
        if (cancelled) return;
        setCutouts((prev) => ({ ...prev, [src]: png }));
        timerId = window.setTimeout(processNext, 80);
      });
    };

    timerId = window.setTimeout(processNext, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [rackProducts]);

  // Close focus on Escape key
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && selectedIdx !== null) {
        setSelectedIdx(null);
        setSelectedSize(null);
        setSide('front');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIdx]);

  // 60fps spring-damped rack fitting & 3D animation loop
  useEffect(() => {
    if (!isInView) return undefined;
    let rafId;

    const tick = () => {
      const stageEl = stageRef.current;
      const states = statesRef.current;
      const { hoveredIdx: hIdx, selectedIdx: sIdx, side: activeSide, tiltX, tiltY, count } =
        interactionRef.current;

      if (stageEl && states.length === count && count > 0) {
        const stageW = stageEl.clientWidth || 860;
        const isMobile = stageW < 640;
        const spacing = isMobile
          ? Math.min(108, stageW * 0.28)
          : Math.min(190, stageW * 0.22);
        const centerIdx = (count - 1) / 2;

        for (let idx = 0; idx < count; idx++) {
          const st = states[idx];
          const slotEl = slotElsRef.current[idx];
          const flipperEl = flipperElsRef.current[idx];
          if (!st || !slotEl) continue;

          const isSelected = sIdx === idx;
          const isHovered = sIdx === null && hIdx === idx;
          const isDimmed = sIdx !== null && !isSelected;

          let targetX = (idx - centerIdx) * spacing;
          if (sIdx === null && hIdx !== null) {
            const partDist = isMobile ? 22 : 36;
            if (idx < hIdx) targetX -= partDist;
            if (idx > hIdx) targetX += partDist;
          } else if (isSelected) {
            targetX = 0;
          } else if (isDimmed) {
            targetX = (idx - sIdx) * (spacing * 1.15);
          }

          let targetRotY = 0;
          if (reduceMotion) {
            targetRotY = isSelected || idx === 0 ? 0 : -56;
          } else if (sIdx === null) {
            targetRotY = isHovered ? tiltX * 0.9 : idx < hIdx ? 58 : -58;
          } else if (isSelected) {
            targetRotY = tiltX * 0.7;
          } else {
            targetRotY = idx < sIdx ? 64 : -64;
          }

          const targetScale = isSelected ? (isMobile ? 1.14 : 1.24) : isHovered ? 1.07 : isDimmed ? 0.85 : 0.9;
          const targetBlur = isDimmed ? 9 : 0;
          const targetOpacity = isDimmed ? 0.34 : 1;

          if (reduceMotion) {
            st.x = targetX;
            st.rotY = targetRotY;
            st.swingZ = 0;
            st.scale = targetScale;
            st.blur = targetBlur;
            st.opacity = targetOpacity;
          } else {
            [st.x, st.vx] = stepSpring(st.x, st.vx, targetX, 0.11, 0.78);
            [st.rotY, st.vRotY] = stepSpring(st.rotY, st.vRotY, targetRotY, 0.12, 0.76);
            [st.swingZ, st.vSwingZ] = stepSpring(st.swingZ, st.vSwingZ, 0, 0.08, 0.86);
            [st.scale, st.vScale] = stepSpring(st.scale, st.vScale, targetScale, 0.12, 0.78);
            st.blur += (targetBlur - st.blur) * 0.18;
            st.opacity += (targetOpacity - st.opacity) * 0.18;
          }

          const pTiltX = !reduceMotion && (isHovered || isSelected) ? tiltY * 0.5 : 0;
          const zTranslate = reduceMotion ? 0 : isSelected ? 90 : isHovered ? 35 : 0;
          const yOffset = reduceMotion ? 0 : isSelected ? 12 : isHovered ? 4 : 0;

          slotEl.style.zIndex = String(isSelected ? 50 : isHovered ? 35 : 15 + idx);
          slotEl.style.opacity = st.opacity.toFixed(3);
          slotEl.style.filter = st.blur > 0.2 ? `blur(${st.blur.toFixed(1)}px)` : 'none';
          slotEl.style.pointerEvents = isDimmed ? 'none' : 'auto';
          slotEl.style.transform =
            `translate3d(calc(-50% + ${st.x.toFixed(2)}px), ${yOffset}px, ${zTranslate}px) ` +
            `rotateZ(${st.swingZ.toFixed(2)}deg) ` +
            `rotateY(${st.rotY.toFixed(2)}deg) ` +
            `rotateX(${pTiltX.toFixed(2)}deg) ` +
            `scale(${st.scale.toFixed(3)})`;

          if (flipperEl) {
            const hasBack = Boolean(rackProducts[idx]?.images?.[1]);
            flipperEl.style.transform =
              isSelected && activeSide === 'back' && hasBack ? 'rotateY(180deg)' : 'rotateY(0deg)';
          }
        }
      }

      if (frameRef.current) {
        frameRef.current.style.filter = sIdx !== null ? 'blur(8px)' : 'none';
        frameRef.current.style.opacity = sIdx !== null ? '0.35' : '1';
      }
      if (shadowRef.current) {
        shadowRef.current.style.opacity = sIdx !== null ? '0.35' : '1';
      }

      if (!reduceMotion) rafId = requestAnimationFrame(tick);
    };

    tick();
    return () => cancelAnimationFrame(rafId);
  }, [rackProducts, isInView, reduceMotion, hoveredIdx, selectedIdx, side]);

  const selectedProduct = selectedIdx !== null ? rackProducts[selectedIdx] : null;
  const selectedHasBack = Boolean(selectedProduct?.images?.[1]);
  const selectedSizes = selectedProduct?.sizes?.length ? selectedProduct.sizes : ['XS', 'S', 'M', 'L', 'XL'];

  const handleCloseFocus = () => {
    if (selectedIdx === null) return;
    setSelectedIdx(null);
    setSelectedSize(null);
    setSide('front');
  };

  const handleAddToBag = (e) => {
    e.stopPropagation();
    if (!selectedProduct || !selectedSize) return;
    const color = selectedProduct.colors?.[0] || { name: 'Standard', hex: '#111111' };
    addToCart(selectedProduct, selectedSize, color, 1, selectedProduct.images?.[0]);
    toast.success(`${selectedProduct.name} — added to bag`, {
      description: `Size ${selectedSize} · ${color.name}`,
    });
  };

  return (
    <section
      className="relative min-h-[680px] lg:min-h-[740px] flex flex-col items-center justify-start pt-6 pb-14 px-4 overflow-hidden select-none border-b border-line"
      style={{
        background: 'radial-gradient(ellipse 80% 55% at 50% 34%, #faf9f7 0%, #ecebe7 58%, #dcdad4 100%)',
        perspective: '1800px',
      }}
      data-testid="hero"
      onClick={handleCloseFocus}
    >
      <h1 className="sr-only">NALAYAK — Clothes for the wrong crowd</h1>
      {/* Subtle Instruction Prompt */}
      <p
        className={`mb-1 text-[10px] tracking-[0.28em] uppercase text-smoke transition-opacity duration-300 ${
          selectedIdx !== null ? 'opacity-0' : 'opacity-100'
        }`}
        aria-hidden="true"
      >
        Hover garments on rail · Click to inspect &amp; select size
      </p>

      {/* Suspended Clothing Rack Assembly */}
      <div className="relative w-full max-w-[1160px] flex flex-col items-center pt-10">
        {/* Metallic Suspension Rods & Cylindrical Top Rail */}
        <div
          ref={frameRef}
          className={`relative w-[88%] max-w-[920px] ${reduceMotion ? '' : 'transition-all duration-500'}`}
        >
          <div
            className="absolute left-[7%] -top-16 w-[3px] h-16"
            style={{ background: 'linear-gradient(90deg, #b0b0b0 0%, #f7f7f7 45%, #848484 100%)' }}
          />
          <div
            className="absolute right-[7%] -top-16 w-[3px] h-16"
            style={{ background: 'linear-gradient(90deg, #b0b0b0 0%, #f7f7f7 45%, #848484 100%)' }}
          />
          <div
            className="w-full h-[6px] rounded-full relative z-20"
            style={{
              background: 'linear-gradient(180deg, #ececec 0%, #b4b4b4 42%, #767676 62%, #d8d8d8 100%)',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
            }}
          >
            <div className="absolute -left-1 -top-[2px] w-[10px] h-[10px] rounded-full bg-neutral-500 shadow" />
            <div className="absolute -right-1 -top-[2px] w-[10px] h-[10px] rounded-full bg-neutral-500 shadow" />
          </div>
        </div>

        {/* Interactive Hanging Garments */}
        <div
          ref={stageRef}
          className="relative z-10 w-full max-w-[920px] h-[330px] sm:h-[360px] md:h-[400px] -mt-[4px]"
        >
          {rackProducts.map((product, idx) => {
            const frontRaw = product.images?.[0] || '';
            const backRaw = product.images?.[1] || frontRaw;
            const frontSrc = cutouts[frontRaw] || frontRaw;
            const backSrc = cutouts[backRaw] || backRaw;

            return (
              <button
                key={product.id || product.slug}
                ref={(el) => { slotElsRef.current[idx] = el; }}
                type="button"
                aria-label={`${product.name}, ${formatINR(product.price)}, ${selectedIdx === idx ? 'selected' : 'inspect item'}`}
                aria-pressed={selectedIdx === idx}
                data-testid={`rack-item-${product.slug}`}
                className="absolute top-0 left-1/2 flex flex-col items-center cursor-pointer bg-transparent border-0 p-0 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                style={{
                  width: '240px',
                  transformStyle: 'preserve-3d',
                  transformOrigin: '50% 0%',
                  willChange: 'transform, filter, opacity',
                }}
                onMouseEnter={() => {
                  if (selectedIdx === null && hoveredIdx !== idx) {
                    const st = statesRef.current[idx];
                    if (st) st.vSwingZ += (idx > hoveredIdx ? -1 : 1) * 0.22;
                    setHoveredIdx(idx);
                  }
                }}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  interactionRef.current.tiltX = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
                  interactionRef.current.tiltY = ((e.clientY - rect.top) / rect.height - 0.5) * -8;
                }}
                onMouseLeave={() => {
                  interactionRef.current.tiltX = 0;
                  interactionRef.current.tiltY = 0;
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedIdx === idx) return;
                  const st = statesRef.current[idx];
                  if (st) st.vSwingZ += 0.16;
                  setSelectedIdx(idx);
                  setHoveredIdx(idx);
                  setSide('front');
                  setSelectedSize(null);
                }}
              >
                <div className="relative z-20 -mb-6 pointer-events-none">
                  <HangerSvg />
                </div>
                <div
                  ref={(el) => { flipperElsRef.current[idx] = el; }}
                  className={`relative w-[175px] sm:w-[210px] md:w-[250px] h-[230px] sm:h-[265px] md:h-[310px] flex items-start justify-center mt-4 ${reduceMotion ? '' : 'transition-transform duration-700'}`}
                  style={{
                    transformStyle: 'preserve-3d',
                    transformOrigin: '50% 45%',
                    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <img
                    src={frontSrc}
                    alt={`${product.name} front`}
                    className="w-full h-full object-contain object-top pointer-events-none drop-shadow-[0_18px_24px_rgba(0,0,0,0.22)]"
                    style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                  />
                  <img
                    src={backSrc}
                    alt={`${product.name} back`}
                    className="absolute inset-0 w-full h-full object-contain object-top pointer-events-none drop-shadow-[0_18px_24px_rgba(0,0,0,0.22)]"
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Soft Studio Floor Shadow */}
        <div
          ref={shadowRef}
          className="w-[68%] max-w-[660px] h-8 -mt-4 pointer-events-none transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.14) 0%, rgba(0, 0, 0, 0.04) 48%, rgba(0, 0, 0, 0) 75%)',
          }}
        />
      </div>

      {/* Focused Quick-Shop Panel */}
      <div
        onClick={(e) => e.stopPropagation()}
        role="region"
        aria-live="polite"
        aria-label="Quick shop details"
        className={`relative z-40 -mt-2 flex flex-col items-center text-center max-w-md w-full px-4 transition-all duration-300 ${
          selectedProduct
            ? 'pointer-events-auto opacity-100 translate-y-0'
            : 'pointer-events-none opacity-0 translate-y-4'
        }`}
      >
        {selectedProduct ? (
          <>
            <h1 className="font-display text-base md:text-lg font-extrabold tracking-[0.16em] uppercase text-ink">
              {selectedProduct.name}
            </h1>
            <p className="mt-1 text-xs md:text-sm font-medium text-smoke">
              {formatINR(selectedProduct.price)}
            </p>

            {/* FRONT / BACK 3D Spin Toggle */}
            <div className="mt-3.5 inline-flex items-center rounded-full bg-white/90 border border-ink/15 p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => setSide('front')}
                className={`px-4 py-1.5 rounded-full text-[10px] tracking-[0.2em] font-bold uppercase transition-colors ${
                  side === 'front' ? 'bg-ink text-paper' : 'text-smoke hover:text-ink'
                }`}
              >
                FRONT
              </button>
              <button
                type="button"
                disabled={!selectedHasBack}
                onClick={() => selectedHasBack && setSide('back')}
                title={selectedHasBack ? 'View back' : 'Back view unavailable'}
                className={`px-4 py-1.5 rounded-full text-[10px] tracking-[0.2em] font-bold uppercase transition-colors ${
                  side === 'back'
                    ? 'bg-ink text-paper'
                    : selectedHasBack
                    ? 'text-smoke hover:text-ink'
                    : 'text-smoke/40 cursor-not-allowed'
                }`}
              >
                BACK
              </button>
            </div>

            {/* Circular Size Pills */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {selectedSizes.map((sz) => {
                const active = selectedSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`w-9 h-9 rounded-full border text-[10px] tracking-wider transition-all ${
                      active
                        ? 'border-ink bg-ink text-paper font-bold'
                        : 'border-ink/40 bg-white/85 text-ink hover:border-ink font-semibold'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>

            {/* Primary Add to Bag / Select a Size */}
            <div className="mt-4 flex flex-col items-center gap-2.5">
              <button
                type="button"
                disabled={!selectedSize}
                onClick={handleAddToBag}
                data-testid="rack-add-to-bag-btn"
                className={`px-8 py-2.5 rounded-full border text-[10px] tracking-[0.24em] font-bold uppercase transition-all duration-200 ${
                  selectedSize
                    ? 'border-ink bg-ink text-paper hover:bg-ink/85 cursor-pointer shadow-sm'
                    : 'border-ink/35 bg-white/75 text-smoke cursor-not-allowed'
                }`}
              >
                {selectedSize ? `ADD TO BAG — ${selectedSize}` : 'SELECT A SIZE'}
              </button>

              <div className="flex items-center gap-5 text-[10px] tracking-[0.22em] uppercase text-smoke">
                <Link
                  to={`/product/${selectedProduct.slug}`}
                  className="underline underline-offset-4 hover:text-ink transition-colors"
                >
                  SEE AVAILABILITY →
                </Link>
                <button
                  type="button"
                  onClick={handleCloseFocus}
                  className="underline underline-offset-4 hover:text-ink transition-colors"
                >
                  BACK TO RACK
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="h-[140px]" aria-hidden="true" />
        )}
      </div>
    </section>
  );
}
