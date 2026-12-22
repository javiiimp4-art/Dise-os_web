import type { CartItem } from './types';

export const LEGACY_CART_KEYS = [
  'edicion_sra3_cart_v1',
  'j2_shopify_cart_id_v1',
] as const;

export const SHOPIFY_VARIANT_GID_RE = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
export const SHOPIFY_CART_GID_RE = /^gid:\/\/shopify\/Cart\/[^\s]+$/;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isValidVariantGid(id: unknown): id is string {
  return typeof id === 'string' && SHOPIFY_VARIANT_GID_RE.test(id.trim());
}

export function isValidCartGid(id: unknown): id is string {
  return typeof id === 'string' && SHOPIFY_CART_GID_RE.test(id.trim());
}

function sanitizeKeySegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
}

export interface CartOwnerIdentity {
  firebaseUid?: string | null;
  shopifyCustomerId?: string | null;
  shopifyEmail?: string | null;
}

export function resolveUserCartKey(identity: CartOwnerIdentity): string | null {
  const fb = identity.firebaseUid ? sanitizeKeySegment(identity.firebaseUid) : '';
  if (fb) return `fb_${fb}`;

  const sfId = identity.shopifyCustomerId
    ? sanitizeKeySegment(identity.shopifyCustomerId)
    : '';
  if (sfId) return `sf_${sfId}`;

  const sfEmail = identity.shopifyEmail
    ? sanitizeKeySegment(identity.shopifyEmail)
    : '';
  if (sfEmail) return `sf_${sfEmail}`;

  return null;
}

export function getCartStorageKey(userKey: string): string {
  return `cart_${userKey}`;
}

export function getShopifyCartIdStorageKey(userKey: string): string {
  return `shopify_cart_id_${userKey}`;
}

export function sanitizeCartItems(parsed: unknown): CartItem[] {
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CartItem).productId === 'string' &&
        typeof (item as CartItem).name === 'string' &&
        typeof (item as CartItem).price === 'number' &&
        Number.isFinite((item as CartItem).price) &&
        typeof (item as CartItem).quantity === 'number' &&
        Number.isFinite((item as CartItem).quantity) &&
        (item as CartItem).quantity > 0
    )
    .map((item) => {
      // Strip legacy/invalid Shopify variant IDs so they re-resolve from live Shopify catalog
      if (item.shopifyVariantId && !isValidVariantGid(item.shopifyVariantId)) {
        return { ...item, shopifyVariantId: undefined };
      }
      return item;
    });
}

export function mergeCartItems(savedItems: CartItem[], guestItems: CartItem[]): CartItem[] {
  const merged = savedItems.map((item) => ({ ...item }));

  for (const guest of guestItems) {
    if (!guest || typeof guest.quantity !== 'number' || guest.quantity <= 0) continue;
    const idx = merged.findIndex(
      (item) => item.productId === guest.productId && item.size === guest.size
    );
    if (idx >= 0) {
      const existing = merged[idx];
      const maxStock =
        Number.isFinite(guest.stock) && guest.stock > 0
          ? guest.stock
          : Number.isFinite(existing.stock) && existing.stock > 0
            ? existing.stock
            : Infinity;
      const nextQty = Math.min(maxStock, existing.quantity + guest.quantity);
      const nextVariantId = isValidVariantGid(guest.shopifyVariantId)
        ? guest.shopifyVariantId
        : isValidVariantGid(existing.shopifyVariantId)
          ? existing.shopifyVariantId
          : undefined;
      merged[idx] = {
        ...existing,
        quantity: nextQty,
        stock: Number.isFinite(maxStock) ? maxStock : existing.stock,
        price: guest.price,
        shopifyVariantId: nextVariantId,
      };
    } else {
      merged.push({
        ...guest,
        shopifyVariantId: isValidVariantGid(guest.shopifyVariantId)
          ? guest.shopifyVariantId
          : undefined,
      });
    }
  }

  return merged;
}

export function clearLegacyCartStorage(storage: StorageLike | null | undefined): void {
  if (!storage) return;
  for (const key of LEGACY_CART_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }
}

export function clearUserCartStorage(
  storage: StorageLike | null | undefined,
  userKey: string | null | undefined
): void {
  if (!storage) return;
  clearLegacyCartStorage(storage);
  if (!userKey) return;
  try {
    storage.removeItem(getCartStorageKey(userKey));
    storage.removeItem(getShopifyCartIdStorageKey(userKey));
  } catch {
    // Ignore storage access errors
  }
}

export function loadUserCart(
  storage: StorageLike | null | undefined,
  userKey: string | null | undefined
): CartItem[] {
  if (!storage || !userKey) return [];
  const key = getCartStorageKey(userKey);
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      storage.removeItem(key);
      return [];
    }
    return sanitizeCartItems(parsed);
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
    return [];
  }
}

export function saveUserCart(
  storage: StorageLike | null | undefined,
  userKey: string | null | undefined,
  items: CartItem[]
): void {
  if (!storage || !userKey) return;
  clearLegacyCartStorage(storage);
  const key = getCartStorageKey(userKey);
  try {
    if (items.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserShopifyCartId(
  storage: StorageLike | null | undefined,
  userKey: string | null | undefined
): string {
  if (!storage || !userKey) {
    clearLegacyCartStorage(storage);
    return '';
  }
  const key = getShopifyCartIdStorageKey(userKey);
  try {
    const raw = storage.getItem(key);
    if (!raw) return '';
    const trimmed = raw.trim();
    if (!isValidCartGid(trimmed)) {
      storage.removeItem(key);
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function saveUserShopifyCartId(
  storage: StorageLike | null | undefined,
  userKey: string | null | undefined,
  cartId: string
): void {
  if (!storage) return;
  clearLegacyCartStorage(storage);
  if (!userKey) return;
  const key = getShopifyCartIdStorageKey(userKey);
  try {
    if (isValidCartGid(cartId)) {
      storage.setItem(key, cartId.trim());
    } else {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}
