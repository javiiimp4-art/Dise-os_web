import type { CartItem, Product, ShippingAddress } from './types';

export const FREE_SHIPPING_THRESHOLD_EUR = 75;
export const STANDARD_SHIPPING_EUR = 4.9;
export const BULK_DISCOUNT_MIN_QTY = 2;
export const BULK_DISCOUNT_RATE = 0.2;

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatEuro(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export interface BulkDiscountSummary {
  qualifies: boolean;
  discountRate: number;
  originalSubtotal: number;
  discountAmount: number;
  discountedSubtotal: number;
  remainingQty: number;
}

export function calculateBulkDiscount(unitPrice: number, quantity: number): BulkDiscountSummary {
  const safePrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
  const safeQty = Math.max(0, Math.floor(quantity));
  const originalSubtotal = Number((safePrice * safeQty).toFixed(2));
  const qualifies = safeQty >= BULK_DISCOUNT_MIN_QTY && originalSubtotal > 0;
  const discountRate = qualifies ? BULK_DISCOUNT_RATE : 0;
  const discountAmount = qualifies ? Number((originalSubtotal * BULK_DISCOUNT_RATE).toFixed(2)) : 0;
  const discountedSubtotal = Number((originalSubtotal - discountAmount).toFixed(2));
  const remainingQty = Math.max(0, BULK_DISCOUNT_MIN_QTY - safeQty);
  return {
    qualifies,
    discountRate,
    originalSubtotal,
    discountAmount,
    discountedSubtotal,
    remainingQty,
  };
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  discountRate: number;
  discountAmount: number;
  discountedSubtotal: number;
  qualifiesForBulkDiscount: boolean;
  bulkDiscountRemainingQty: number;
  shippingCost: number;
  total: number;
  freeShippingRemaining: number;
}

export function calculateCartTotals(items: CartItem[]): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const subtotal = Number(
    items
      .reduce((sum, item) => sum + Math.max(0, item.price) * Math.max(0, Math.floor(item.quantity)), 0)
      .toFixed(2)
  );
  if (itemCount === 0 || subtotal === 0) {
    return {
      itemCount: 0,
      subtotal: 0,
      discountRate: 0,
      discountAmount: 0,
      discountedSubtotal: 0,
      qualifiesForBulkDiscount: false,
      bulkDiscountRemainingQty: BULK_DISCOUNT_MIN_QTY,
      shippingCost: 0,
      total: 0,
      freeShippingRemaining: FREE_SHIPPING_THRESHOLD_EUR,
    };
  }
  const qualifiesForBulkDiscount = itemCount >= BULK_DISCOUNT_MIN_QTY;
  const discountRate = qualifiesForBulkDiscount ? BULK_DISCOUNT_RATE : 0;
  const discountAmount = qualifiesForBulkDiscount
    ? Number((subtotal * BULK_DISCOUNT_RATE).toFixed(2))
    : 0;
  const discountedSubtotal = Number((subtotal - discountAmount).toFixed(2));
  const bulkDiscountRemainingQty = Math.max(0, BULK_DISCOUNT_MIN_QTY - itemCount);
  const shippingCost =
    discountedSubtotal >= FREE_SHIPPING_THRESHOLD_EUR ? 0 : STANDARD_SHIPPING_EUR;
  const total = Number((discountedSubtotal + shippingCost).toFixed(2));
  const freeShippingRemaining = Math.max(
    0,
    Number((FREE_SHIPPING_THRESHOLD_EUR - discountedSubtotal).toFixed(2))
  );
  return {
    itemCount,
    subtotal,
    discountRate,
    discountAmount,
    discountedSubtotal,
    qualifiesForBulkDiscount,
    bulkDiscountRemainingQty,
    shippingCost,
    total,
    freeShippingRemaining,
  };
}

export function canAddToCart(
  product: Pick<Product, 'available' | 'stock'>,
  requestedQty: number,
  currentCartQty: number
): { allowed: boolean; reason?: string; maxAddable: number } {
  if (!product.available || product.stock <= 0) {
    return { allowed: false, reason: 'Agotado', maxAddable: 0 };
  }
  const safeReq = Math.max(1, Math.floor(requestedQty));
  const safeCurrent = Math.max(0, Math.floor(currentCartQty));
  const remaining = Math.max(0, product.stock - safeCurrent);
  if (remaining <= 0) {
    return {
      allowed: false,
      reason: 'Has alcanzado el stock máximo disponible en tu cesta.',
      maxAddable: 0,
    };
  }
  if (safeReq > remaining) {
    return {
      allowed: false,
      reason: `Solo quedan ${remaining} unidades disponibles.`,
      maxAddable: remaining,
    };
  }
  return { allowed: true, maxAddable: remaining };
}

export interface ProductFilterOptions {
  artistSlug?: string;
  searchQuery?: string;
  includeUnavailable?: boolean;
}

export function filterProducts(products: Product[], options: ProductFilterOptions = {}): Product[] {
  const { artistSlug = 'todos', searchQuery = '', includeUnavailable = false } = options;
  const normalizedArtist = artistSlug.trim().toLowerCase();
  const normalizedQuery = searchQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  return products.filter((product) => {
    if (!includeUnavailable && !product.available) {
      return false;
    }
    if (normalizedArtist && normalizedArtist !== 'todos' && product.artistSlug.toLowerCase() !== normalizedArtist) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = [
      product.name,
      product.artistName,
      product.creatorHandle ?? '',
      product.category ?? '',
      product.description ?? '',
      ...(product.tags ?? []),
    ]
      .join(' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export interface TiltTransform {
  rotateX: number;
  rotateY: number;
  scale: number;
  translateX: number;
  translateY: number;
  sheenX: number;
  sheenY: number;
  sheenOpacity: number;
}

export function computeTiltTransform(
  relX: number,
  relY: number,
  isHovering: boolean,
  reducedMotion = false
): TiltTransform {
  if (!isHovering || reducedMotion) {
    return {
      rotateX: 0,
      rotateY: 0,
      scale: 1,
      translateX: 0,
      translateY: 0,
      sheenX: 50,
      sheenY: 50,
      sheenOpacity: 0,
    };
  }

  const clampedX = Math.max(0, Math.min(1, relX));
  const clampedY = Math.max(0, Math.min(1, relY));
  const dx = (clampedX - 0.5) * 2; // -1 to 1
  const dy = (clampedY - 0.5) * 2; // -1 to 1

  const maxTiltDeg = 5.5;
  const maxParallaxPx = 4;

  return {
    rotateX: Number((-dy * maxTiltDeg).toFixed(2)),
    rotateY: Number((dx * maxTiltDeg).toFixed(2)),
    scale: 1.018,
    translateX: Number((dx * maxParallaxPx).toFixed(2)),
    translateY: Number((dy * maxParallaxPx).toFixed(2)),
    sheenX: Number((clampedX * 100).toFixed(1)),
    sheenY: Number((clampedY * 100).toFixed(1)),
    sheenOpacity: 0.22,
  };
}

export function validateShippingAddress(addr: Partial<ShippingAddress>): {
  valid: boolean;
  errors: Partial<Record<keyof ShippingAddress, string>>;
} {
  const errors: Partial<Record<keyof ShippingAddress, string>> = {};
  if (!addr.fullName || addr.fullName.trim().length < 2) {
    errors.fullName = 'Introduce tu nombre completo.';
  }
  if (!addr.line1 || addr.line1.trim().length < 4) {
    errors.line1 = 'Introduce la dirección de envío.';
  }
  if (!addr.city || addr.city.trim().length < 2) {
    errors.city = 'Introduce la ciudad.';
  }
  if (!addr.postalCode || addr.postalCode.trim().length < 3) {
    errors.postalCode = 'Introduce un código postal válido.';
  }
  if (!addr.country || addr.country.trim().length < 2) {
    errors.country = 'Introduce el país.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `SRA3-${y}${m}${d}-${rand}`;
}

export const STANDARD_POSTER_SIZE = '32 × 45 cm';

export interface PosterSizeOption {
  id: string;
  label: string;
  dimensions: string;
  sizeValue: string;
  price: number;
}

export function getPosterSizeOptions(
  basePrice: number,
  _baseSize = STANDARD_POSTER_SIZE
): PosterSizeOption[] {
  const safeBase = Number.isFinite(basePrice) && basePrice >= 0 ? basePrice : 10;
  return [
    {
      id: 'standard',
      label: STANDARD_POSTER_SIZE,
      dimensions: STANDARD_POSTER_SIZE,
      sizeValue: STANDARD_POSTER_SIZE,
      price: Number(safeBase.toFixed(2)),
    },
  ];
}

export function getPosterCreatorHandle(
  product: Pick<Product, 'creatorHandle' | 'image' | 'tags'>
): string {
  if (product.creatorHandle && product.creatorHandle.trim()) {
    const clean = product.creatorHandle.trim();
    return clean.startsWith('@') ? clean : `@${clean}`;
  }
  if (
    product.image.includes('jaime-') ||
    (product.tags || []).some((t) => t.toLowerCase().includes('jaime.stud'))
  ) {
    return '@jaime.stud';
  }
  return '@javii.designs';
}

export function findCartItemIndex(
  items: Pick<CartItem, 'productId' | 'size'>[],
  productId: string,
  size?: string
): number {
  return items.findIndex((item) =>
    size ? item.productId === productId && item.size === size : item.productId === productId
  );
}

export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

