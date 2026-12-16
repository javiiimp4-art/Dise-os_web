import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRingCardPose,
  computeRingLayout,
  findFrontPosterIndex,
  normalizeAngleDeg,
} from './ringGeometry';

test('normalizeAngleDeg wraps values cleanly to [-180, 180]', () => {
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-270), 90);
  assert.equal(normalizeAngleDeg(540), 180);
});

test('computeRingLayout adapts cleanly to mobile, tablet, desktop, and ultrawide widths', () => {
  const mobile = computeRingLayout(26, 390, 844);
  const mobileStepRad = (mobile.stepDeg * Math.PI) / 180;
  const mobileFrontSpacing = mobile.radius * Math.sin(mobileStepRad);
  assert.ok(mobileFrontSpacing >= mobile.cardWidth, `Mobile cards slice: ${mobileFrontSpacing} < ${mobile.cardWidth}`);
  assert.ok(mobile.cardWidth >= 100);

  const desktop = computeRingLayout(26, 1440, 900);
  const desktopProjectedHalf =
    desktop.radius * (desktop.perspective / (desktop.perspective + desktop.radius)) +
    desktop.cardWidth * 0.22;
  assert.ok(desktopProjectedHalf <= 1440 * 0.48, `Desktop overflow: ${desktopProjectedHalf}`);
  assert.ok(desktopProjectedHalf >= 1440 * 0.35, `Desktop should span wide: ${desktopProjectedHalf}`);
  assert.ok(desktop.cardWidth > mobile.cardWidth);
  assert.ok(desktop.radius > mobile.radius);

  const wide = computeRingLayout(26, 1920, 1080);
  assert.ok(wide.radius > desktop.radius);
});

test('computeRingCardPose gives front card largest scale, highest opacity, and top zIndex', () => {
  const front = computeRingCardPose(0, 8, 0, null);
  const side = computeRingCardPose(2, 8, 0, null);
  const back = computeRingCardPose(4, 8, 0, null);

  assert.equal(front.relDeg, 0);
  assert.ok(front.depthScale > side.depthScale);
  assert.ok(side.depthScale > back.depthScale);
  assert.ok(front.opacity > back.opacity);
  assert.ok(front.zIndex > side.zIndex && side.zIndex > back.zIndex);
});

test('findFrontPosterIndex detects closest poster to front angle', () => {
  assert.equal(findFrontPosterIndex(4, 0), 0);
  assert.equal(findFrontPosterIndex(4, -90), 1);
  assert.equal(findFrontPosterIndex(4, -182), 2);
});
