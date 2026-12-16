export interface RingLayout {
  cardWidth: number;
  cardHeight: number;
  radius: number;
  perspective: number;
  stepDeg: number;
}

export interface RingCardPose {
  angleDeg: number;
  relDeg: number;
  frontness: number;
  depthScale: number;
  opacity: number;
  zIndex: number;
  isHighlighted: boolean;
}

export function normalizeAngleDeg(deg: number): number {
  let wrapped = ((deg % 360) + 360) % 360;
  if (wrapped > 180) wrapped -= 360;
  return wrapped;
}

/**
 * Computes responsive 3D orbital ring geometry so all posters fit comfortably
 * within the viewport without overlapping or clipping off-screen.
 */
export function computeRingLayout(
  count: number,
  viewportWidth: number,
  viewportHeight: number
): RingLayout {
  const safeCount = Math.max(1, Math.floor(count));
  const safeWidth = Math.max(320, viewportWidth);
  const safeHeight = Math.max(480, viewportHeight);
  const isMobile = safeWidth < 640;
  const isTablet = safeWidth >= 640 && safeWidth < 1024;

  // Usable vertical height inside the 100vh stage (leaving room for header + bottom HUD/scroll hint)
  const usableHeight = safeHeight - (isMobile ? 230 : 250);
  const maxCardHeightFromStage = Math.max(150, usableHeight * (isMobile ? 0.56 : 0.62));
  const maxCardWidthFromHeight = maxCardHeightFromStage * (32 / 45);

  let cardWidth = isMobile
    ? Math.min(156, safeWidth * 0.36, maxCardWidthFromHeight)
    : isTablet
    ? Math.min(198, safeWidth * 0.25, maxCardWidthFromHeight)
    : Math.min(232, safeWidth * 0.2, maxCardWidthFromHeight);

  const perspective = isMobile
    ? Math.round(safeWidth * 2.15)
    : isTablet
    ? Math.round(safeWidth * 1.45)
    : Math.round(Math.min(1450, safeWidth * 1.0));

  const spacingFactor = isMobile ? 1.14 : 1.24;
  const maxHalfSpan = safeWidth * (isMobile ? 0.46 : 0.44);

  const calcRadius = (cw: number) => {
    if (safeCount === 1) return 0;
    if (safeCount === 2) return cw * 1.1;
    const minCirc = safeCount * cw * spacingFactor;
    const byCount = minCirc / (2 * Math.PI);
    const minComfortable = isMobile ? cw * 1.38 : cw * 1.55;
    return Math.max(byCount, minComfortable);
  };

  // Scale down gently if many posters or narrow mobile width would exceed horizontal bounds
  let radius = calcRadius(cardWidth);
  if (safeCount > 1) {
    for (let iter = 0; iter < 12; iter++) {
      const projectedRadius = radius * (perspective / (perspective + radius));
      const sideMargin = cardWidth * 0.16;
      if (projectedRadius + sideMargin <= maxHalfSpan || cardWidth <= 92) {
        break;
      }
      const ratio = Math.max(0.75, (maxHalfSpan - sideMargin) / Math.max(1, projectedRadius));
      cardWidth = Math.max(92, cardWidth * ratio);
      radius = calcRadius(cardWidth);
    }
  }

  cardWidth = Math.round(cardWidth);
  const cardHeight = Math.round(cardWidth * (45 / 32));
  radius = Math.round(radius);

  return {
    cardWidth,
    cardHeight,
    radius,
    perspective,
    stepDeg: 360 / safeCount,
  };
}

export function computeRingCardPose(
  index: number,
  count: number,
  rotationDeg: number,
  hoveredIndex: number | null
): RingCardPose {
  const safeCount = Math.max(1, count);
  const angleDeg = (index / safeCount) * 360;
  const relDeg = normalizeAngleDeg(angleDeg + rotationDeg);
  const relRad = (relDeg * Math.PI) / 180;
  const frontness = Math.cos(relRad); // +1 front, -1 back
  const normalizedDepth = (frontness + 1) / 2; // 0 back, 1 front

  const isHighlighted = hoveredIndex === index;
  const baseScale = 0.86 + 0.14 * normalizedDepth;
  const depthScale = isHighlighted ? baseScale * 1.05 : baseScale;

  // Keep back posters subtly visible as ambient silhouette depth without cluttering front artwork
  const opacity = safeCount <= 2
    ? 1
    : isHighlighted
    ? 1
    : Number((0.32 + 0.68 * Math.pow(normalizedDepth, 1.35)).toFixed(3));

  const zIndex = Math.round(normalizedDepth * 100) + (isHighlighted ? 40 : 0);

  return {
    angleDeg,
    relDeg,
    frontness,
    depthScale: Number(depthScale.toFixed(4)),
    opacity,
    zIndex,
    isHighlighted,
  };
}

export function findFrontPosterIndex(count: number, rotationDeg: number): number {
  if (count <= 0) return 0;
  let bestIdx = 0;
  let bestAbsDeg = Infinity;
  for (let i = 0; i < count; i++) {
    const rel = Math.abs(normalizeAngleDeg((i / count) * 360 + rotationDeg));
    if (rel < bestAbsDeg) {
      bestAbsDeg = rel;
      bestIdx = i;
    }
  }
  return bestIdx;
}
