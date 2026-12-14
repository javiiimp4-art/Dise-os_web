import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { computeTiltTransform } from '../lib/storeUtils';

interface SRA3PosterFrameProps {
  src: string;
  alt: string;
  priority?: boolean;
  interactiveTilt?: boolean;
  compact?: boolean;
  className?: string;
}

export function SRA3PosterFrame({
  src,
  alt,
  priority = false,
  interactiveTilt = true,
  compact = false,
  className = '',
}: SRA3PosterFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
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

  const paddingClass = compact ? 'p-1.5' : 'p-4 sm:p-5';
  const outerRadius = compact ? 'rounded-xl' : 'rounded-2xl';
  const innerRadius = compact ? 'rounded-lg' : 'rounded-xl';

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative w-full aspect-[32/45] bg-[#F5F5F3] ${outerRadius} ${className}`}
    >
      <div
        className={`poster-tilt-surface relative w-full h-full bg-white border border-black/[0.06] ${innerRadius} ${paddingClass} overflow-hidden will-change-transform`}
        style={{
          transform: tiltEnabled
            ? `perspective(900px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(${tilt.translateX}px, ${tilt.translateY}px, 0) scale3d(${tilt.scale}, ${tilt.scale}, 1)`
            : undefined,
          transition: isHovering
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 180ms ease'
            : 'transform 360ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 360ms ease',
          boxShadow: isHovering && tiltEnabled
            ? '0 20px 40px -14px rgba(17, 17, 17, 0.2)'
            : '0 6px 20px -10px rgba(17, 17, 17, 0.08)',
        }}
      >
        <div
          onContextMenu={(e) => e.preventDefault()}
          className={`relative w-full h-full bg-white flex items-center justify-center overflow-hidden ${compact ? 'rounded-md' : 'rounded-lg'}`}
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
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 320 450"
                preserveAspectRatio="xMidYMid meet"
                className="pointer-events-none select-none absolute inset-0 w-full h-full z-10"
              >
                <g transform="translate(160 225) rotate(-54.58)" opacity="0.4">
                  <text
                    x="-124"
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
                    x="124"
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
                </g>
              </svg>
            </>
          ) : (
            <div className="w-full h-full bg-[#F7F7F5] flex flex-col items-center justify-center gap-2 p-4 text-center">
              <ImageIcon className="w-6 h-6 text-[#888885]" strokeWidth={1.5} />
              <span className="text-xs text-[#666664] line-clamp-2">{alt}</span>
            </div>
          )}
        </div>

        {/* Subtle cursor-following specular sheen */}
        {tiltEnabled && (
          <div
            aria-hidden="true"
            className="poster-tilt-sheen pointer-events-none absolute inset-0"
            style={{
              opacity: tilt.sheenOpacity,
              background: `radial-gradient(circle at ${tilt.sheenX}% ${tilt.sheenY}%, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0) 58%)`,
              transition: isHovering ? 'opacity 120ms ease' : 'opacity 320ms ease',
            }}
          />
        )}
      </div>
    </div>
  );
}
