import React, { useEffect, useId, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { computeTiltTransform } from '../lib/storeUtils';

interface SRA3PosterFrameProps {
  src: string;
  alt: string;
  priority?: boolean;
  interactiveTilt?: boolean;
  compact?: boolean;
  variant?: 'default' | 'frameless' | 'wall-mounted';
  className?: string;
}

export function SRA3PosterFrame({
  src,
  alt,
  priority = false,
  interactiveTilt = true,
  compact = false,
  variant = 'default',
  className = '',
}: SRA3PosterFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const grainId = useId().replace(/:/g, '');
  const [imgError, setImgError] = useState(false);
  const [canHover, setCanHover] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tilt, setTilt] = useState(() => computeTiltTransform(0.5, 0.5, false, false));
  const [isHovering, setIsHovering] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  useEffect(() => {
    const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setCanHover(hoverQuery.matches);
      setReducedMotion(motionQuery.matches);
    };
    sync();
    hoverQuery.addEventListener('change', sync);
    motionQuery.addEventListener('change', sync);
    return () => {
      hoverQuery.removeEventListener('change', sync);
      motionQuery.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const tiltEnabled = interactiveTilt && canHover && !reducedMotion;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tiltEnabled || e.pointerType !== 'mouse') return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      setIsHovering(true);
      setTilt(computeTiltTransform(relX, relY, true, reducedMotion));
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    setIsHovering(false);
    setTilt(computeTiltTransform(0.5, 0.5, false, reducedMotion));
  };

  const radiusClass =
    variant === 'frameless'
      ? 'rounded-none'
      : variant === 'wall-mounted'
      ? 'rounded-[2px]'
      : compact
      ? 'rounded-xl'
      : 'rounded-2xl';

  const surfaceShadow =
    variant === 'frameless'
      ? '0 22px 48px -14px rgba(0, 0, 0, 0.92)'
      : variant === 'wall-mounted'
      ? isHovering
        ? '0 3px 6px rgba(0,0,0,0.92), 0 26px 46px -8px rgba(0,0,0,0.95), 0 54px 90px -18px rgba(0,0,0,0.9)'
        : '0 2px 4px rgba(0,0,0,0.92), 0 18px 34px -8px rgba(0,0,0,0.92), 0 40px 72px -16px rgba(0,0,0,0.88)'
      : isHovering && tiltEnabled
      ? '0 20px 44px -12px rgba(0, 0, 0, 0.68)'
      : '0 12px 28px -12px rgba(0, 0, 0, 0.55)';

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative w-full aspect-[32/45] ${radiusClass} ${className}`}
    >
      {/* Subtle 3D paper-edge thickness offset for mounted wall prints */}
      {variant === 'wall-mounted' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[1px] rounded-[3px] bg-gradient-to-br from-white/15 via-white/[0.03] to-black/95"
        />
      )}

      <div
        className={`poster-tilt-surface relative w-full h-full ${radiusClass} overflow-hidden will-change-transform bg-[#101012]`}
        style={{
          transform: tiltEnabled
            ? `perspective(900px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(${tilt.translateX}px, ${tilt.translateY}px, 0) scale3d(${tilt.scale}, ${tilt.scale}, 1)`
            : undefined,
          transition: isHovering
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 200ms ease'
            : 'transform 360ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 360ms ease',
          boxShadow: surfaceShadow,
        }}
      >
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="relative w-full h-full flex items-center justify-center overflow-hidden"
        >
          {!imgError && src ? (
            <>
              <img
                src={src}
                alt={alt}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover select-none"
                draggable={false}
              />

              {/* Diagonal attribution watermark */}
              <svg
                aria-hidden="true"
                viewBox="0 0 320 450"
                preserveAspectRatio="xMidYMid meet"
                className="pointer-events-none select-none absolute inset-0 w-full h-full z-10"
              >
                <g transform="translate(160 225) rotate(-54.58)" opacity="0.4">
                  <text
                    x="-118"
                    y="0"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="'DM Sans', system-ui, sans-serif"
                    fontWeight="700"
                    fontSize="31"
                    fill="#FFFFFF"
                  >
                    @javii.designs
                  </text>
                  <text
                    x="126"
                    y="0"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="'DM Sans', system-ui, sans-serif"
                    fontWeight="700"
                    fontSize="31"
                    fill="#FFFFFF"
                  >
                    @jaime.stud
                  </text>
                </g>
              </svg>

              {/* Matte fine-art paper micro-grain & physical overhead gallery light falloff */}
              {variant === 'wall-mounted' && (
                <>
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 w-full h-full z-20 opacity-[0.045] mix-blend-overlay"
                  >
                    <filter id={`paper-grain-${grainId}`}>
                      <feTurbulence
                        type="fractalNoise"
                        baseFrequency="0.9"
                        numOctaves="2"
                        stitchTiles="stitch"
                      />
                      <feColorMatrix type="saturate" values="0" />
                    </filter>
                    <rect
                      width="100%"
                      height="100%"
                      filter={`url(#paper-grain-${grainId})`}
                    />
                  </svg>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20"
                    style={{
                      background:
                        'linear-gradient(168deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 36%, rgba(0,0,0,0.09) 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.55)',
                    }}
                  />
                </>
              )}
            </>
          ) : (
            <div className="w-full h-full bg-[#151518] flex flex-col items-center justify-center gap-2 p-4 text-center">
              <ImageIcon className="w-6 h-6 text-white/40" strokeWidth={1.5} />
              <span className="text-xs text-white/60 line-clamp-2">{alt}</span>
            </div>
          )}
        </div>

        {/* Subtle cursor-following specular sheen */}
        {tiltEnabled && (
          <div
            aria-hidden="true"
            className="poster-tilt-sheen pointer-events-none absolute inset-0 z-30"
            style={{
              opacity: tilt.sheenOpacity,
              background: `radial-gradient(circle at ${tilt.sheenX}% ${tilt.sheenY}%, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0) 58%)`,
              transition: isHovering ? 'opacity 120ms ease' : 'opacity 320ms ease',
            }}
          />
        )}
      </div>
    </div>
  );
}
