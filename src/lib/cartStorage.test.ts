import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LEGACY_CART_KEYS,
  clearLegacyCartStorage,
  clearUserCartStorage,
  getCartStorageKey,
  getShopifyCartIdStorageKey,
  loadUserCart,
  loadUserShopifyCartId,
  mergeCartItems,
  resolveUserCartKey,
  saveUserCart,
  saveUserShopifyCartId,
  type StorageLike,
} from './cartStorage.js';
import type { CartItem } from './types.js';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

const sampleItem = (overrides: Partial<CartItem> = {}): CartItem => ({
  productId: 'p1',
  name: 'Poster Uno',
  slug: 'poster-uno',
  artistName: 'Artista',
  artistSlug: 'artista',
  image: 'https://example.com/1.jpg',
  size: 'A3',
  price: 15,
  quantity: 1,
  stock: 5,
  shopifyVariantId: 'gid://shopify/ProductVariant/123456',
  ...overrides,
});

test('resolveUserCartKey distinguishes guests, Firebase users, and Shopify customers', () => {
  assert.equal(resolveUserCartKey({}), null);
  assert.equal(resolveUserCartKey({ firebaseUid: '   ' }), null);
  assert.equal(resolveUserCartKey({ firebaseUid: 'UserABC_123' }), 'fb_userabc_123');
  assert.equal(
    resolveUserCartKey({
      firebaseUid: 'uid-1',
      shopifyCustomerId: 'gid://shopify/Customer/99',
      shopifyEmail: 'a@b.com',
    }),
    'fb_uid-1'
  );
  assert.equal(
    resolveUserCartKey({ shopifyCustomerId: 'gid://shopify/Customer/99' }),
    'sf_gid_shopify_customer_99'
  );
  assert.equal(
    resolveUserCartKey({ shopifyEmail: 'Cliente@Ejemplo.com' }),
    'sf_cliente_ejemplo.com'
  );
});

test('clearLegacyCartStorage deletes old global cart and Shopify cartId keys', () => {
  const storage = createMemoryStorage({
    [LEGACY_CART_KEYS[0]]: '[{"productId":"old"}]',
    [LEGACY_CART_KEYS[1]]: 'gid://shopify/Cart/old123',
    unrelated_key: 'keep-me',
  });

  clearLegacyCartStorage(storage);

  assert.equal(storage.getItem(LEGACY_CART_KEYS[0]), null);
  assert.equal(storage.getItem(LEGACY_CART_KEYS[1]), null);
  assert.equal(storage.getItem('unrelated_key'), 'keep-me');
});

test('guest mode (null userKey) never writes cart or Shopify cartId to storage', () => {
  const storage = createMemoryStorage({
    [LEGACY_CART_KEYS[0]]: 'legacy',
    [LEGACY_CART_KEYS[1]]: 'gid://shopify/Cart/legacy',
  });

  saveUserCart(storage, null, [sampleItem()]);
  saveUserShopifyCartId(storage, null, 'gid://shopify/Cart/abc123');

  assert.equal(storage.data.size, 0);
  assert.deepEqual(loadUserCart(storage, null), []);
  assert.equal(loadUserShopifyCartId(storage, null), '');
});

test('logged-in user persists cart and valid Shopify cartId scoped to userKey', () => {
  const storage = createMemoryStorage({
    [LEGACY_CART_KEYS[0]]: 'legacy-cart',
  });
  const userKey = 'fb_user123';
  const validCartId = 'gid://shopify/Cart/validCartToken?key=abc';

  saveUserCart(storage, userKey, [
    sampleItem({ shopifyVariantId: 'gid://shopify/ProductVariant/999' }),
    sampleItem({ productId: 'p2', shopifyVariantId: 'local-invalid-id' }),
  ]);
  saveUserShopifyCartId(storage, userKey, validCartId);

  assert.equal(storage.getItem(LEGACY_CART_KEYS[0]), null);
  assert.ok(storage.getItem(getCartStorageKey(userKey)));
  assert.equal(storage.getItem(getShopifyCartIdStorageKey(userKey)), validCartId);

  const loaded = loadUserCart(storage, userKey);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].shopifyVariantId, 'gid://shopify/ProductVariant/999');
  assert.equal(loaded[1].shopifyVariantId, undefined);
  assert.equal(loadUserShopifyCartId(storage, userKey), validCartId);

  // Another user cannot see user123's cart
  assert.deepEqual(loadUserCart(storage, 'fb_otheruser'), []);
  assert.equal(loadUserShopifyCartId(storage, 'fb_otheruser'), '');
});

test('saving an empty cart removes the user cart key', () => {
  const storage = createMemoryStorage();
  const userKey = 'fb_user123';

  saveUserCart(storage, userKey, [sampleItem()]);
  assert.ok(storage.getItem(getCartStorageKey(userKey)));

  saveUserCart(storage, userKey, []);
  assert.equal(storage.getItem(getCartStorageKey(userKey)), null);
});

test('invalid Shopify cartId is removed on load', () => {
  const storage = createMemoryStorage();
  const userKey = 'fb_user123';
  storage.setItem(getShopifyCartIdStorageKey(userKey), 'not-a-gid');

  assert.equal(loadUserShopifyCartId(storage, userKey), '');
  assert.equal(storage.getItem(getShopifyCartIdStorageKey(userKey)), null);
});

test('mergeCartItems merges guest items into saved cart clamped to stock', () => {
  const saved = [
    sampleItem({ productId: 'p1', size: 'A3', quantity: 2, stock: 3, shopifyVariantId: undefined }),
  ];
  const guest = [
    sampleItem({
      productId: 'p1',
      size: 'A3',
      quantity: 4,
      stock: 3,
      shopifyVariantId: 'gid://shopify/ProductVariant/555',
    }),
    sampleItem({ productId: 'p2', size: 'A4', quantity: 1, stock: 10 }),
  ];

  const merged = mergeCartItems(saved, guest);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].quantity, 3);
  assert.equal(merged[0].shopifyVariantId, 'gid://shopify/ProductVariant/555');
  assert.equal(merged[1].productId, 'p2');
  assert.equal(merged[1].quantity, 1);
});

test('clearUserCartStorage deletes user cart, Shopify cartId, and legacy keys without touching other users', () => {
  const userKey = 'fb_user1';
  const otherKey = 'fb_user2';
  const storage = createMemoryStorage({
    [getCartStorageKey(userKey)]: '[{"productId":"p1"}]',
    [getShopifyCartIdStorageKey(userKey)]: 'gid://shopify/Cart/u1',
    [LEGACY_CART_KEYS[0]]: 'old',
    [LEGACY_CART_KEYS[1]]: 'gid://shopify/Cart/old',
    [getCartStorageKey(otherKey)]: '[{"productId":"p2"}]',
  });

  clearUserCartStorage(storage, userKey);

  assert.equal(storage.getItem(getCartStorageKey(userKey)), null);
  assert.equal(storage.getItem(getShopifyCartIdStorageKey(userKey)), null);
  assert.equal(storage.getItem(LEGACY_CART_KEYS[0]), null);
  assert.equal(storage.getItem(LEGACY_CART_KEYS[1]), null);
  assert.equal(storage.getItem(getCartStorageKey(otherKey)), '[{"productId":"p2"}]');
});
