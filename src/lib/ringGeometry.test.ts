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

test('computeRingLayout keeps cards within horizontal viewport bounds on mobile and desktop', () => {
  const mobile = computeRingLayout(9, 390, 844);
  const mobileProjectedHalf =
    mobile.radius * (mobile.perspective / (mobile.perspective + mobile.radius)) +
    mobile.cardWidth * 0.16;
  assert.ok(mobileProjectedHalf <= 390 * 0.48, `Mobile overflow: ${mobileProjectedHalf}`);
  assert.ok(mobile.cardWidth >= 92);

  const desktop = computeRingLayout(9, 1440, 900);
  assert.ok(desktop.cardWidth > mobile.cardWidth);
  assert.ok(desktop.radius > mobile.radius);

  // Many posters shrink cleanly so they remain inside the viewport
  const dense = computeRingLayout(20, 1440, 900);
  assert.ok(dense.cardWidth <= desktop.cardWidth);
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
