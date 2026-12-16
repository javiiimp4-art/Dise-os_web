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
 * Computes responsive 3D horizontal orbital ring geometry so all posters adapt
 * to the full comfortable width of the screen without clipping off-screen.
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

  // Usable vertical height inside the 100dvh stage (leaving room for bottom cue)
  const usableHeight = safeHeight - (isMobile ? 210 : 230);
  const maxCardHeightFromStage = Math.max(
    150,
    usableHeight * (isMobile ? 0.56 : 0.62)
  );
  const maxCardWidthFromHeight = maxCardHeightFromStage * (32 / 45);

  let cardWidth = isMobile
    ? Math.min(118, safeWidth * 0.3, maxCardWidthFromHeight)
    : isTablet
    ? Math.min(168, safeWidth * 0.22, maxCardWidthFromHeight)
    : Math.min(252, safeWidth * 0.165, maxCardWidthFromHeight);

  const perspective = isMobile
    ? Math.round(safeWidth * 1.9)
    : isTablet
    ? Math.round(safeWidth * 1.35)
    : Math.round(safeWidth * 1.05);

  const maxHalfSpan = safeWidth * (isMobile ? 0.455 : isTablet ? 0.46 : 0.47);
  const spacingFactor = isMobile ? 1.12 : 1.18;

  const calcIdealRadius = (cw: number) => {
    if (safeCount === 1) return 0;
    if (safeCount === 2) return cw * 1.1;
    const minCirc = safeCount * cw * spacingFactor;
    const byCount = minCirc / (2 * Math.PI);
    const minComfortable = isMobile ? cw * 1.45 : cw * 1.55;
    return Math.max(byCount, minComfortable);
  };

  let radius = 0;
  if (safeCount > 1) {
    // On desktop/wide screens, fit the entire ring comfortably within viewport width;
    // on narrow screens with many posters, preserve circumferential spacing so cards never slice into thin strips.
    for (let iter = 0; iter < 8; iter++) {
      const sideMargin = cardWidth * 0.22;
      const availableHalfSpan = Math.max(40, maxHalfSpan - sideMargin);
      const maxAllowedRadius =
        (availableHalfSpan * perspective) /
        Math.max(1, perspective - availableHalfSpan);
      const idealRadius = calcIdealRadius(cardWidth);

      if (idealRadius <= maxAllowedRadius) {
        radius = idealRadius;
        break;
      }
      if (isMobile || isTablet) {
        radius = idealRadius;
        break;
      }
      const shrink = Math.max(0.86, Math.sqrt(maxAllowedRadius / idealRadius));
      const minWidth = 140;
      if (cardWidth <= minWidth) {
        radius = idealRadius;
        break;
      }
      cardWidth = Math.max(minWidth, cardWidth * shrink);
      radius = calcIdealRadius(cardWidth);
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
  const baseScale = 0.84 + 0.16 * normalizedDepth;
  const depthScale = isHighlighted ? baseScale * 1.05 : baseScale;

  const opacity =
    safeCount <= 2
      ? 1
      : isHighlighted
      ? 1
      : Number((0.28 + 0.72 * Math.pow(normalizedDepth, 1.35)).toFixed(3));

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
