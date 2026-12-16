import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Maximize2, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  computeRingCardPose,
  computeRingLayout,
  findFrontPosterIndex,
} from '../lib/ringGeometry';
import { formatEuro } from '../lib/storeUtils';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterRingHeroProps {
  onScrollToCatalog: () => void;
}

export function PosterRingHero({ onScrollToCatalog }: PosterRingHeroProps) {
  const { products, addToCart } = useStore();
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
  const [frontIndex, setFrontIndex] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isHeroVisible, setIsHeroVisible] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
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

    if (!isHeroVisible || selectedProduct !== null) return;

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
          // Gentle continuous rotation (~7.5 deg/sec)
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
  }, [applyPoses, isHeroVisible, reducedMotion, ringProducts.length, selectedProduct]);

  useEffect(() => {
    if (!selectedProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProduct(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedProduct]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Do not hijack button clicks inside card action overlays
    if ((e.target as HTMLElement).closest('button, a')) return;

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

  const stepRing = (direction: -1 | 1) => {
    const step = layout.stepDeg;
    rotationRef.current += direction * step;
    velocityRef.current = 0;
    applyPoses();
  };

  const activeIndex = hoveredIndex !== null ? hoveredIndex : frontIndex;
  const activeProduct = ringProducts[activeIndex] || ringProducts[0] || null;

  return (
    <section
      ref={stageWrapRef}
      aria-label="Galería orbital 3D de pósters"
      data-testid="poster-ring-hero"
      className="relative w-full h-[100dvh] min-h-[600px] bg-[#050505] text-white overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Subtle architectural top radial light so prints feel physically lit on #050505 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 52% at 50% 47%, rgba(255, 255, 255, 0.075) 0%, rgba(5, 5, 5, 0) 74%)',
        }}
      />

      {/* Top clearance for fixed translucent header */}
      <div className="h-16 shrink-0" />

      {/* 3D Orbital Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          perspective: `${layout.perspective}px`,
          touchAction: 'pan-y',
        }}
        className="relative flex-1 flex items-center justify-center cursor-grab active:cursor-grabbing"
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
              const isSoldOut = !product.available || product.stock <= 0;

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
                      : 'box-shadow 180ms ease, filter 180ms ease',
                  }}
                  className="absolute inset-0"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`${product.name} — ${product.artistName}. Abrir vista ampliada`}
                    onClick={() => {
                      if (suppressNextClickRef.current) return;
                      setSelectedProduct(product);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedProduct(product);
                      }
                    }}
                    className={`group relative w-full h-full rounded-2xl overflow-hidden cursor-pointer transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                      isHighlighted
                        ? 'ring-1 ring-white/55 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.9)] brightness-105'
                        : 'ring-1 ring-white/14 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.85)]'
                    }`}
                  >
                    <SRA3PosterFrame
                      src={product.image}
                      alt={`${product.name} — ${product.artistName}`}
                      interactiveTilt={false}
                      priority
                    />

                    {/* Subtle hover/focus quick-action strip */}
                    <div
                      className={`absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2 transition-opacity duration-150 ${
                        isHighlighted ? 'opacity-100' : 'opacity-0 pointer-events-none'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedProduct(product);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md text-[11px] font-medium text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>Ampliar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(product, 1);
                        }}
                        aria-label={`Añadir "${product.name}" a la cesta`}
                        className="h-8 px-2.5 rounded-lg bg-white text-[#111111] hover:bg-white/90 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3 h-3" />
                        <span>{isSoldOut ? 'Agotado' : formatEuro(product.price)}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Spotlight Bar & Scroll Hint */}
      <div className="relative z-20 px-4 sm:px-6 lg:px-10 pb-4 sm:pb-7 flex flex-col items-center gap-3 sm:gap-4">
        {activeProduct && (
          <div className="w-full max-w-2xl rounded-2xl border border-white/12 bg-white/[0.06] backdrop-blur-md px-3.5 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => stepRing(1)}
                  aria-label="Girar anillo a la izquierda"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepRing(-1)}
                  aria-label="Girar anillo a la derecha"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-white/60 truncate">{activeProduct.artistName}</p>
                <p className="text-xs sm:text-sm font-medium text-white truncate">
                  {activeProduct.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectedProduct(activeProduct)}
                className="flex-1 sm:flex-initial h-9 px-3 rounded-xl border border-white/20 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Ver póster
              </button>
              <button
                type="button"
                disabled={!activeProduct.available || activeProduct.stock <= 0}
                onClick={() => addToCart(activeProduct, 1)}
                className="flex-1 sm:flex-initial h-9 px-3.5 rounded-xl bg-white text-[#111111] hover:bg-white/90 disabled:opacity-40 text-xs font-semibold transition-colors whitespace-nowrap font-num"
              >
                Añadir · {formatEuro(activeProduct.price)}
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onScrollToCatalog}
          className="group inline-flex flex-col items-center gap-1 text-xs text-white/65 hover:text-white transition-colors py-1"
        >
          <span>Desliza para ver el catálogo</span>
          <ChevronDown
            className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5"
            strokeWidth={1.75}
          />
        </button>
      </div>

      {/* Expanded Preview Lightbox Modal */}
      {selectedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Vista ampliada de ${selectedProduct.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setSelectedProduct(null)}
          />

          <div className="relative z-10 w-full max-w-3xl rounded-2xl bg-[#0F0F0F] border border-white/12 text-white p-5 sm:p-8 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-center max-h-[90dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="md:col-span-6 max-w-[320px] w-full mx-auto">
              <SRA3PosterFrame
                src={selectedProduct.image}
                alt={`${selectedProduct.name} — ${selectedProduct.artistName}`}
                interactiveTilt={false}
                priority
              />
            </div>

            <div className="md:col-span-6 space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
                  {selectedProduct.artistName}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
                  {selectedProduct.name}
                </h2>
                <p className="text-sm text-white/65">By @javii.designs</p>
              </div>

              <div className="flex items-baseline justify-between gap-4 border-y border-white/12 py-4">
                <span className="font-num text-2xl font-semibold text-white">
                  {formatEuro(selectedProduct.price)}
                </span>
                <span className="text-xs text-white/75">
                  {!selectedProduct.available || selectedProduct.stock <= 0
                    ? 'Agotado'
                    : 'Unidades limitadas'}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-y-2 text-xs text-white/75">
                <dt>Tamaño</dt>
                <dd className="text-right font-num text-white">{selectedProduct.size}</dd>
                <dt>Categoría</dt>
                <dd className="text-right text-white">
                  Colección {selectedProduct.artistName}
                </dd>
              </dl>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!selectedProduct.available || selectedProduct.stock <= 0}
                  onClick={() => {
                    const added = addToCart(selectedProduct, 1);
                    if (added) setSelectedProduct(null);
                  }}
                  className="flex-1 h-11 px-5 rounded-xl bg-white text-[#111111] hover:bg-white/90 disabled:opacity-40 text-sm font-semibold transition-colors"
                >
                  {!selectedProduct.available || selectedProduct.stock <= 0
                    ? 'Agotado'
                    : 'Añadir a la cesta'}
                </button>
                <Link
                  to={`/posters/${selectedProduct.artistSlug}/${selectedProduct.slug}`}
                  onClick={() => setSelectedProduct(null)}
                  className="h-11 px-5 rounded-xl border border-white/20 text-white hover:bg-white/10 text-sm font-medium inline-flex items-center justify-center transition-colors"
                >
                  Ver ficha completa
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
