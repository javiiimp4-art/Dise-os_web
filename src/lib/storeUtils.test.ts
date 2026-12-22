import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBulkDiscount,
  calculateCartTotals,
  canAddToCart,
  computeTiltTransform,
  filterProducts,
  findCartItemIndex,
  getPosterCreatorHandle,
  getPosterSizeOptions,
  shuffleArray,
  slugify,
  validateShippingAddress,
} from './storeUtils';
import type { CartItem, Product } from './types';

test('slugify normalizes Spanish accents and punctuation', () => {
  assert.equal(slugify('Edición Limitada — Yung Beef'), 'edicion-limitada-yung-beef');
  assert.equal(slugify('  La Pantera  '), 'la-pantera');
});

test('calculateBulkDiscount applies 20% off starting at 2 posters', () => {
  const one = calculateBulkDiscount(10, 1);
  assert.equal(one.qualifies, false);
  assert.equal(one.discountRate, 0);
  assert.equal(one.discountAmount, 0);
  assert.equal(one.discountedSubtotal, 10);
  assert.equal(one.remainingQty, 1);

  const two = calculateBulkDiscount(10, 2);
  assert.equal(two.qualifies, true);
  assert.equal(two.discountRate, 0.2);
  assert.equal(two.originalSubtotal, 20);
  assert.equal(two.discountAmount, 4);
  assert.equal(two.discountedSubtotal, 16);
  assert.equal(two.remainingQty, 0);
});

test('calculateCartTotals applies 20% discount for 2+ items and evaluates shipping threshold on discounted subtotal', () => {
  const itemsUnder: CartItem[] = [
    {
      productId: 'p1',
      name: 'Poster 1',
      slug: 'poster-1',
      artistName: 'Yung Beef',
      artistSlug: 'yung-beef',
      image: '/img.jpg',
      size: '32 × 45 cm',
      price: 38,
      quantity: 1,
      stock: 5,
    },
  ];
  const totalsUnder = calculateCartTotals(itemsUnder);
  assert.equal(totalsUnder.itemCount, 1);
  assert.equal(totalsUnder.subtotal, 38);
  assert.equal(totalsUnder.discountAmount, 0);
  assert.equal(totalsUnder.discountedSubtotal, 38);
  assert.equal(totalsUnder.qualifiesForBulkDiscount, false);
  assert.equal(totalsUnder.bulkDiscountRemainingQty, 1);
  assert.equal(totalsUnder.shippingCost, 4.9);
  assert.equal(totalsUnder.total, 42.9);
  assert.equal(totalsUnder.freeShippingRemaining, 37);

  const itemsTwo: CartItem[] = [{ ...itemsUnder[0], quantity: 2 }];
  const totalsTwo = calculateCartTotals(itemsTwo);
  assert.equal(totalsTwo.itemCount, 2);
  assert.equal(totalsTwo.subtotal, 76);
  assert.equal(totalsTwo.discountRate, 0.2);
  assert.equal(totalsTwo.discountAmount, 15.2);
  assert.equal(totalsTwo.discountedSubtotal, 60.8);
  assert.equal(totalsTwo.qualifiesForBulkDiscount, true);
  assert.equal(totalsTwo.bulkDiscountRemainingQty, 0);
  assert.equal(totalsTwo.shippingCost, 4.9);
  assert.equal(totalsTwo.total, 65.7);

  const itemsThree: CartItem[] = [{ ...itemsUnder[0], quantity: 3 }];
  const totalsThree = calculateCartTotals(itemsThree);
  assert.equal(totalsThree.subtotal, 114);
  assert.equal(totalsThree.discountAmount, 22.8);
  assert.equal(totalsThree.discountedSubtotal, 91.2);
  assert.equal(totalsThree.shippingCost, 0);
  assert.equal(totalsThree.total, 91.2);
  assert.equal(totalsThree.freeShippingRemaining, 0);
});

test('canAddToCart enforces stock and availability limits', () => {
  assert.equal(canAddToCart({ available: false, stock: 5 }, 1, 0).allowed, false);
  assert.equal(canAddToCart({ available: true, stock: 0 }, 1, 0).allowed, false);
  assert.equal(canAddToCart({ available: true, stock: 3 }, 2, 2).allowed, false);
  assert.equal(canAddToCart({ available: true, stock: 3 }, 1, 2).allowed, true);
});

test('filterProducts matches by artist slug, name, category, and tags', () => {
  const catalog: Product[] = [
    {
      id: '1',
      name: 'Monolito Brutalista',
      slug: 'monolito-brutalista',
      artistId: 'a1',
      artistName: 'Yung Beef',
      artistSlug: 'yung-beef',
      category: 'Tipografía',
      tags: ['risografia', 'rojo'],
      description: 'Edición numerada',
      price: 38,
      image: '/a.jpg',
      size: 'SRA3 (32 × 45 cm)',
      stock: 10,
      available: true,
    },
    {
      id: '2',
      name: 'Cromo Líquido',
      slug: 'cromo-liquido',
      artistId: 'a2',
      artistName: 'La Pantera',
      artistSlug: 'la-pantera',
      category: '3D Editorial',
      tags: ['metal', 'grid'],
      description: 'Lámina cromada',
      price: 42,
      image: '/b.jpg',
      size: 'SRA3 (32 × 45 cm)',
      stock: 0,
      available: true,
    },
    {
      id: '3',
      name: 'Borrador Oculto',
      slug: 'borrador-oculto',
      artistId: 'a2',
      artistName: 'La Pantera',
      artistSlug: 'la-pantera',
      price: 40,
      image: '/c.jpg',
      size: 'SRA3 (32 × 45 cm)',
      stock: 4,
      available: false,
    },
  ];

  assert.equal(filterProducts(catalog).length, 2);
  assert.equal(filterProducts(catalog, { artistSlug: 'yung-beef' }).length, 1);
  assert.equal(filterProducts(catalog, { searchQuery: 'risografía' }).length, 1);
  assert.equal(filterProducts(catalog, { searchQuery: 'cromo' }).length, 1);
  assert.equal(filterProducts(catalog, { includeUnavailable: true }).length, 3);
});

test('computeTiltTransform respects reduced motion and resets on leave', () => {
  const resting = computeTiltTransform(0.5, 0.5, false, false);
  assert.equal(resting.rotateX, 0);
  assert.equal(resting.sheenOpacity, 0);

  const reduced = computeTiltTransform(1, 0, true, true);
  assert.equal(reduced.rotateX, 0);
  assert.equal(reduced.scale, 1);

  const active = computeTiltTransform(1, 0, true, false);
  assert.ok(active.rotateX > 0);
  assert.ok(active.rotateY > 0);
  assert.equal(active.sheenX, 100);
  assert.equal(active.sheenY, 0);
});

test('validateShippingAddress rejects incomplete shipping payloads', () => {
  assert.equal(validateShippingAddress({}).valid, false);
  assert.equal(
    validateShippingAddress({
      fullName: 'Lucía Martín',
      line1: 'Calle Mayor 14, 3º',
      city: 'Madrid',
      postalCode: '28013',
      country: 'España',
    }).valid,
    true
  );
});

test('getPosterSizeOptions returns the single 32 × 45 cm format at base price', () => {
  const options = getPosterSizeOptions(10);
  assert.equal(options.length, 1);
  assert.equal(options[0].sizeValue, '32 × 45 cm');
  assert.equal(options[0].price, 10);
});

test('findCartItemIndex distinguishes items by productId and size', () => {
  const items = [
    { productId: 'p1', size: '32 × 45 cm' },
    { productId: 'p2', size: '32 × 45 cm' },
  ];
  assert.equal(findCartItemIndex(items, 'p1', '32 × 45 cm'), 0);
  assert.equal(findCartItemIndex(items, 'p2', '32 × 45 cm'), 1);
  assert.equal(findCartItemIndex(items, 'p1', '50 × 70 cm'), -1);
  assert.equal(findCartItemIndex(items, 'p1'), 0);
});

test('getPosterCreatorHandle returns explicit handle or derives creator correctly', () => {
  assert.equal(
    getPosterCreatorHandle({ creatorHandle: '@jaime.stud', image: '/x.jpg', tags: [] }),
    '@jaime.stud'
  );
  assert.equal(
    getPosterCreatorHandle({ creatorHandle: 'javii.designs', image: '/x.jpg', tags: [] }),
    '@javii.designs'
  );
  assert.equal(
    getPosterCreatorHandle({ image: '/src/assets/images/jaime-dano.jpg', tags: [] }),
    '@jaime.stud'
  );
  assert.equal(
    getPosterCreatorHandle({ image: '/src/assets/images/la-pantera-poster-2027.jpg', tags: [] }),
    '@javii.designs'
  );
});

test('shuffleArray preserves all items without mutating input', () => {
  const original = ['a', 'b', 'c', 'd', 'e'];
  let seed = 0;
  const detRng = () => {
    seed = (seed + 0.37) % 1;
    return seed;
  };
  const shuffled = shuffleArray(original, detRng);
  assert.deepEqual(original, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual([...shuffled].sort(), [...original].sort());
  assert.notDeepEqual(shuffled, original);
});

