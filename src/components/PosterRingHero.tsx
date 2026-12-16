import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  computeRingCardPose,
  computeRingLayout,
  findFrontPosterIndex,
} from '../lib/ringGeometry';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterRingHeroProps {
  onScrollToCatalog: () => void;
  onSelectProduct: (product: Product) => void;
  isModalOpen?: boolean;
}

export function PosterRingHero({
  onScrollToCatalog,
  onSelectProduct,
  isModalOpen = false,
}: PosterRingHeroProps) {
  const { products } = useStore();
  const ringProducts = useMemo(
    () => products.filter((p) => p.available),
    [products]
  );

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rotationRef = useRef(0);
  const velocityRef = useRef(0);
  const hoveredIndexRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    lastX: number;
    lastTime: number;
    movedPx: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    movedPx: 0,
  });
  const suppressNextClickRef = useRef(false);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [, setFrontIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isHeroVisible, setIsHeroVisible] = useState(true);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) setEntered(true);
    };
    sync();
    mq.addEventListener('change', sync);
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      mq.removeEventListener('change', sync);
      cancelAnimationFrame(raf1);
    };
  }, []);

  useEffect(() => {
    const el = stageWrapRef.current;
    const updateSize = () => {
      const w = el?.clientWidth || window.innerWidth;
      const h = el?.clientHeight || window.innerHeight;
      setViewport({ w, h });
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined' && el) {
      const obs = new ResizeObserver(updateSize);
      obs.observe(el);
      window.addEventListener('resize', updateSize);
      return () => {
        obs.disconnect();
        window.removeEventListener('resize', updateSize);
      };
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const layout = useMemo(
    () => computeRingLayout(ringProducts.length, viewport.w, viewport.h),
    [ringProducts.length, viewport.w, viewport.h]
  );

  const applyPoses = useCallback(() => {
    const count = ringProducts.length;
    if (count === 0) return;
    const rot = rotationRef.current;
    const hov = hoveredIndexRef.current;

    for (let i = 0; i < count; i++) {
      const cardEl = cardRefs.current[i];
      if (!cardEl) continue;
      const pose = computeRingCardPose(i, count, rot, hov);
      const liftZ = pose.isHighlighted ? 22 : 0;
      cardEl.style.transform = `rotateY(${pose.relDeg.toFixed(3)}deg) translateZ(${layout.radius + liftZ}px) scale(${pose.depthScale})`;
      cardEl.style.opacity = String(pose.opacity);
      cardEl.style.zIndex = String(pose.zIndex);
    }

    const nextFront = findFrontPosterIndex(count, rot);
    setFrontIndex((prev) => (prev === nextFront ? prev : nextFront));
  }, [ringProducts.length, layout.radius]);

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsHeroVisible(entry.isIntersecting);
      },
      { threshold: 0.02, rootMargin: '-72px 0px 0px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Continuous 3D orbital animation + momentum decay (pauses when off-screen or modal open)
  useEffect(() => {
    if (ringProducts.length === 0) return;
    applyPoses();

    if (!isHeroVisible || isModalOpen) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const isDragging = dragStateRef.current.active;
      const isPaused = hoveredIndexRef.current !== null;
      let moved = false;

      if (!isDragging) {
        if (Math.abs(velocityRef.current) > 0.15) {
          rotationRef.current += velocityRef.current * dt;
          velocityRef.current *= Math.pow(0.08, dt);
          moved = true;
        } else if (!reducedMotion && !isPaused && ringProducts.length > 1) {
          rotationRef.current -= 7.5 * dt;
          moved = true;
        }
      }

      if (moved) {
        applyPoses();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [applyPoses, isHeroVisible, isModalOpen, reducedMotion, ringProducts.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      movedPx: 0,
    };
    velocityRef.current = 0;
    suppressNextClickRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.lastX;
    const now = performance.now();
    const dt = Math.max(0.004, (now - drag.lastTime) / 1000);

    drag.movedPx += Math.abs(dx);
    if (drag.movedPx > 7) {
      suppressNextClickRef.current = true;
    }

    const degDelta = dx * (viewport.w < 640 ? 0.38 : 0.25);
    rotationRef.current += degDelta;
    velocityRef.current = (degDelta / dt) * 0.45;

    drag.lastX = e.clientX;
    drag.lastTime = now;
    applyPoses();
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;
    drag.pointerId = null;

    if (drag.movedPx > 7) {
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
  };

  return (
    <section
      ref={stageWrapRef}
      aria-label="Galería orbital 3D de pósters"
      data-testid="poster-ring-hero"
      className="relative w-full h-[100dvh] min-h-[600px] bg-[#050505] text-white overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Subtle overhead ambient glow on #050505 */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ease-out ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 62% 50% at 50% 48%, rgba(255, 255, 255, 0.065) 0%, rgba(5, 5, 5, 0) 74%)',
        }}
      />

      {/* Top breathing room while header is hidden over the 3D carousel */}
      <div className="h-6 shrink-0" />

      {/* 3D Orbital Stage — Clean frameless & watermark-free posters */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          perspective: `${layout.perspective}px`,
          touchAction: 'pan-y',
        }}
        className={`relative flex-1 flex items-center justify-center cursor-grab active:cursor-grabbing z-10 transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          entered
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-4 scale-[0.95]'
        }`}
      >
        {ringProducts.length > 0 && (
          <div
            style={{
              width: `${layout.cardWidth}px`,
              height: `${layout.cardHeight}px`,
              transformStyle: 'preserve-3d',
              transform: `translateZ(${-layout.radius}px)`,
            }}
            className="relative"
          >
            {ringProducts.map((product, index) => {
              const isHighlighted = hoveredIndex === index;

              return (
                <div
                  key={product.id}
                  ref={(el) => {
                    cardRefs.current[index] = el;
                  }}
                  onPointerEnter={() => {
                    hoveredIndexRef.current = index;
                    setHoveredIndex(index);
                    applyPoses();
                  }}
                  onPointerLeave={() => {
                    hoveredIndexRef.current = null;
                    setHoveredIndex((prev) => (prev === index ? null : prev));
                    applyPoses();
                  }}
                  style={{
                    transformStyle: 'preserve-3d',
                    willChange: isHeroVisible ? 'transform, opacity' : 'auto',
                    transition: dragStateRef.current.active
                      ? 'none'
                      : 'filter 180ms ease',
                  }}
                  className="absolute inset-0"
                >
                  <button
                    type="button"
                    aria-label={`${product.name} — ${product.artistName}. Abrir detalles`}
                    onClick={() => {
                      if (suppressNextClickRef.current) return;
                      onSelectProduct(product);
                    }}
                    className={`w-full h-full block p-0 border-0 bg-transparent cursor-pointer transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                      isHighlighted ? 'brightness-105' : ''
                    }`}
                  >
                    <SRA3PosterFrame
                      src={product.image}
                      alt={`${product.name} — ${product.artistName}`}
                      interactiveTilt={false}
                      variant="frameless"
                      showWatermark={false}
                      priority
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Seamless atmospheric fade into #050505 before the granite wall fades in below */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 z-20"
        style={{
          background:
            'linear-gradient(to bottom, rgba(5,5,5,0) 0%, rgba(5,5,5,0.72) 58%, #050505 100%)',
        }}
      />

      {/* Minimal scroll cue centered inside the bottom gradient */}
      <div
        className={`relative z-30 pb-6 flex justify-center transition-[opacity,transform] duration-700 delay-300 ease-out ${
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        <button
          type="button"
          onClick={onScrollToCatalog}
          aria-label="Ir a comprar a la pared de pósters"
          className="group inline-flex flex-col items-center gap-1 text-xs font-medium tracking-wide text-white/65 hover:text-white transition-colors py-1.5 px-4"
        >
          <span>Comprar</span>
          <ChevronDown
            className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5"
            strokeWidth={1.75}
          />
        </button>
      </div>
    </section>
  );
}
