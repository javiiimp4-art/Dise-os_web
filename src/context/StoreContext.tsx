import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  clearLegacyCartStorage,
  clearUserCartStorage,
  isValidCartGid,
  isValidVariantGid,
  loadUserCart,
  loadUserShopifyCartId,
  mergeCartItems,
  resolveUserCartKey,
  saveUserCart,
  saveUserShopifyCartId,
} from '../lib/cartStorage';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { INITIAL_ARTISTS, INITIAL_PRODUCTS } from '../lib/seedData';
import {
  calculateCartTotals,
  canAddToCart,
  findCartItemIndex,
  type AppliedDiscount,
  type CartTotals,
} from '../lib/storeUtils';
import type { Artist, CartItem, Product } from '../lib/types';
import { useAuth } from './AuthContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeLookupKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getBrowserLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

async function readJsonSafely<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export interface ShopifyStatus {
  configured: boolean;
  storefrontConfigured: boolean;
  adminConfigured: boolean;
  webhookConfigured: boolean;
  storeDomain: string;
  accountUrl: string;
  promoEnabled?: boolean;
}

export interface AppliedPromoState extends AppliedDiscount {
  source?: 'shopify' | 'local' | 'precheck';
  currencyCode?: string;
}

interface ShopifyProductMapping {
  shopifyProductId: string;
  shopifyVariantId: string;
  shopifyHandle: string;
  title: string;
  price: number;
  stock: number;
  available: boolean;
}

interface StoreContextValue {
  artists: Artist[];
  products: Product[];
  catalogLoading: boolean;
  isSeedPreview: boolean;
  shopifyStatus: ShopifyStatus | null;
  shopifyProductsCount: number;
  refreshCatalog: (includeUnavailable?: boolean) => Promise<void>;
  seedInitialCatalog: () => Promise<void>;
  cart: CartItem[];
  cartTotals: CartTotals;
  appliedDiscount: AppliedPromoState | null;
  promoLoading: boolean;
  promoError: string | null;
  promoMessage: string | null;
  applyPromoCode: (rawCode: string, emailOverride?: string) => Promise<boolean>;
  removePromoCode: () => Promise<void>;
  clearPromoFeedback: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  cartNotice: string | null;
  clearCartNotice: () => void;
  addToCart: (
    product: Product,
    quantity?: number,
    variant?: { size: string; price: number }
  ) => boolean;
  updateCartQuantity: (productId: string, quantity: number, size?: string) => void;
  removeFromCart: (productId: string, size?: string) => void;
  clearCart: () => void;
  createShopifyCheckout: (opts?: {
    email?: string;
    customerAccessToken?: string;
    discountCode?: string;
  }) => Promise<{ checkoutUrl?: string; error?: string; discountAmount?: number }>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady, shopifyCustomer, shopifyCustomerToken } = useAuth();
  const userCartKey = useMemo(
    () =>
      resolveUserCartKey({
        firebaseUid: user?.uid,
        shopifyCustomerId: shopifyCustomer?.id,
        shopifyEmail: shopifyCustomer?.email,
      }),
    [user?.uid, shopifyCustomer?.id, shopifyCustomer?.email]
  );

  const randomRankRef = useRef<Map<string, number>>(new Map());
  const sortRandomly = useCallback((list: Product[]): Product[] => {
    const ranks = randomRankRef.current;
    for (const item of list) {
      if (!ranks.has(item.id)) {
        ranks.set(item.id, Math.random());
      }
    }
    return [...list].sort(
      (a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0)
    );
  }, []);

  const [artists, setArtists] = useState<Artist[]>(INITIAL_ARTISTS);
  const [products, setProducts] = useState<Product[]>(() =>
    sortRandomly(INITIAL_PRODUCTS)
  );
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [isSeedPreview, setIsSeedPreview] = useState(false);
  const [shopifyStatus, setShopifyStatus] = useState<ShopifyStatus | null>(null);
  const [shopifyProductsCount, setShopifyProductsCount] = useState(0);

  // Cart starts strictly empty in memory so guests never inherit persisted carts
  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedDiscount, setAppliedDiscount] = useState<AppliedPromoState | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoMessage, setPromoMessage] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const shopifyCartIdRef = useRef<string>('');
  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;
  const prevUserKeyRef = useRef<string | null>(null);
  const hydratedUserKeyRef = useRef<string | null>(null);

  // Always wipe legacy global cart keys on boot
  useEffect(() => {
    clearLegacyCartStorage(getBrowserLocalStorage());
  }, []);

  // Coordinate auth state transitions: guest cleanup, login merge, account switch, logout wipe
  useEffect(() => {
    if (!authReady) return;
    const storage = getBrowserLocalStorage();
    const prevKey = prevUserKeyRef.current;

    if (prevKey === null && userCartKey !== null) {
      // Returning signed-in user on reload OR guest just signed in -> load & merge guest items
      const saved = loadUserCart(storage, userCartKey);
      const merged = mergeCartItems(saved, cartRef.current);
      prevUserKeyRef.current = userCartKey;
      hydratedUserKeyRef.current = userCartKey;
      setCart(merged);
      saveUserCart(storage, userCartKey, merged);
      return;
    }

    if (prevKey !== null && userCartKey === null) {
      // Explicit logout -> clear in-memory cart, promo code, and delete saved cart + Shopify cartId
      prevUserKeyRef.current = null;
      hydratedUserKeyRef.current = null;
      shopifyCartIdRef.current = '';
      clearUserCartStorage(storage, prevKey);
      setCart([]);
      setAppliedDiscount(null);
      setPromoError(null);
      setPromoMessage(null);
      return;
    }

    if (prevKey !== null && userCartKey !== null && prevKey !== userCartKey) {
      // Switched account -> load the new user's saved cart without leaking previous user's items
      const saved = loadUserCart(storage, userCartKey);
      prevUserKeyRef.current = userCartKey;
      hydratedUserKeyRef.current = userCartKey;
      shopifyCartIdRef.current = '';
      clearLegacyCartStorage(storage);
      setCart(saved);
      setAppliedDiscount(null);
      setPromoError(null);
      setPromoMessage(null);
      return;
    }

    if (userCartKey === null) {
      // Confirmed guest session -> ensure no legacy cart or cartId lingers in localStorage
      clearLegacyCartStorage(storage);
      hydratedUserKeyRef.current = null;
    }
  }, [authReady, userCartKey]);

  // Persist cart ONLY when authenticated and hydrated for the active user
  useEffect(() => {
    if (!authReady || !userCartKey || hydratedUserKeyRef.current !== userCartKey) {
      return;
    }
    saveUserCart(getBrowserLocalStorage(), userCartKey, cart);
  }, [cart, authReady, userCartKey]);

  useEffect(() => {
    if (!cartNotice) return;
    const timer = window.setTimeout(() => setCartNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [cartNotice]);

  const fetchShopifyMappings = useCallback(async (): Promise<ShopifyProductMapping[]> => {
    try {
      const [statusRes, productsRes] = await Promise.all([
        fetch('/api/shopify/status'),
        fetch('/api/shopify/products'),
      ]);
      if (statusRes.ok) {
        const statusData = await readJsonSafely<ShopifyStatus>(statusRes);
        if (statusData) {
          setShopifyStatus(statusData);
        }
      }
      if (productsRes.ok) {
        const data = await readJsonSafely<{
          configured?: boolean;
          products?: ShopifyProductMapping[];
        }>(productsRes);
        if (data?.configured && Array.isArray(data.products)) {
          setShopifyProductsCount(data.products.length);
          return data.products;
        }
        setShopifyProductsCount(0);
      } else {
        setShopifyProductsCount(0);
      }
    } catch {
      // Silently keep local/Firestore catalog available if Shopify proxy is unreachable
    }
    return [];
  }, []);

  const applyShopifyMappings = useCallback(
    (list: Product[], shopifyProducts: ShopifyProductMapping[]): Product[] => {
      if (shopifyProducts.length === 0) return list;
      const byExactHandle = new Map<string, ShopifyProductMapping>();
      const byNormHandle = new Map<string, ShopifyProductMapping>();
      const byNormTitle = new Map<string, ShopifyProductMapping>();

      for (const sp of shopifyProducts) {
        if (!sp || !isValidVariantGid(sp.shopifyVariantId)) continue;
        if (sp.shopifyHandle) {
          byExactHandle.set(sp.shopifyHandle.toLowerCase(), sp);
          byNormHandle.set(normalizeLookupKey(sp.shopifyHandle), sp);
        }
        if (sp.title) {
          byNormTitle.set(normalizeLookupKey(sp.title), sp);
        }
      }

      return list.map((p) => {
        const match =
          byExactHandle.get(p.slug.toLowerCase()) ||
          byNormHandle.get(normalizeLookupKey(p.slug)) ||
          byNormTitle.get(normalizeLookupKey(p.name));
        if (!match) return p;
        return {
          ...p,
          shopifyProductId: match.shopifyProductId,
          shopifyVariantId: match.shopifyVariantId,
          shopifyHandle: match.shopifyHandle,
        };
      });
    },
    []
  );

  const refreshCatalog = useCallback(async (includeUnavailable = false) => {
    setCatalogLoading(true);
    const shopifyMapPromise = fetchShopifyMappings();
    try {
      const artistsSnap = await getDocs(
        query(collection(db, 'artists'), limit(100))
      );
      const artistOrder = new Map(INITIAL_ARTISTS.map((a, idx) => [a.slug, idx]));
      const productOrder = new Map(INITIAL_PRODUCTS.map((p, idx) => [p.slug, idx]));

      const loadedArtists: Artist[] = artistsSnap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Artist, 'id'>),
        }))
        .sort((a, b) => {
          const oa = artistOrder.get(a.slug) ?? Number.MAX_SAFE_INTEGER;
          const ob = artistOrder.get(b.slug) ?? Number.MAX_SAFE_INTEGER;
          if (oa !== ob) return oa - ob;
          return a.name.localeCompare(b.name, 'es');
        });

      const productsQuery = includeUnavailable
        ? query(collection(db, 'products'), limit(200))
        : query(
            collection(db, 'products'),
            where('available', '==', true),
            limit(200)
          );
      const productsSnap = await getDocs(productsQuery);
      const seedById = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
      const loadedProducts: Product[] = productsSnap.docs
        .map((d) => {
          const raw = {
            id: d.id,
            ...(d.data() as Omit<Product, 'id'>),
          };
          const seed = seedById.get(raw.id);
          if (seed) {
            const isBrokenPostimgPage =
              /^https?:\/\/(www\.)?postimg\.cc\//i.test(raw.image || '') ||
              !raw.image?.trim();
            return {
              ...raw,
              image: isBrokenPostimgPage ? seed.image : raw.image,
              name: raw.name.replace(/\bLUV\b/g, 'LVF'),
              slug: raw.slug.replace(/\bluv\b/g, 'lvf'),
            };
          }
          return raw;
        })
        .sort((a, b) => {
          const aa = artistOrder.get(a.artistSlug) ?? Number.MAX_SAFE_INTEGER;
          const ab = artistOrder.get(b.artistSlug) ?? Number.MAX_SAFE_INTEGER;
          if (aa !== ab) return aa - ab;
          const pa = productOrder.get(a.slug) ?? Number.MAX_SAFE_INTEGER;
          const pb = productOrder.get(b.slug) ?? Number.MAX_SAFE_INTEGER;
          if (pa !== pb) return pa - pb;
          return a.name.localeCompare(b.name, 'es');
        });

      const shopifyMap = await shopifyMapPromise;

      if (loadedArtists.length === 0 && loadedProducts.length === 0) {
        let alreadySeeded = false;
        try {
          const seedSnap = await getDoc(doc(db, 'meta', 'seed'));
          alreadySeeded = seedSnap.exists();
        } catch {
          alreadySeeded = false;
        }

        if (!alreadySeeded) {
          setArtists(INITIAL_ARTISTS);
          const mappedSeeds = applyShopifyMappings(INITIAL_PRODUCTS, shopifyMap);
          setProducts(includeUnavailable ? mappedSeeds : sortRandomly(mappedSeeds));
          setIsSeedPreview(true);
        } else {
          setArtists([]);
          setProducts([]);
          setIsSeedPreview(false);
        }
      } else {
        // Merge any newly added seed artists/products not yet pushed to Firestore
        const existingArtistIds = new Set(loadedArtists.map((a) => a.id));
        const existingProductIds = new Set(loadedProducts.map((p) => p.id));
        const hasMissingSeeds =
          INITIAL_ARTISTS.some((a) => !existingArtistIds.has(a.id)) ||
          INITIAL_PRODUCTS.some((p) => !existingProductIds.has(p.id));
        if (hasMissingSeeds) {
          const mergedArtists = [
            ...loadedArtists,
            ...INITIAL_ARTISTS.filter((a) => !existingArtistIds.has(a.id)),
          ].sort((a, b) => {
            const oa = artistOrder.get(a.slug) ?? Number.MAX_SAFE_INTEGER;
            const ob = artistOrder.get(b.slug) ?? Number.MAX_SAFE_INTEGER;
            if (oa !== ob) return oa - ob;
            return a.name.localeCompare(b.name, 'es');
          });
          const mergedProducts = applyShopifyMappings(
            [
              ...loadedProducts,
              ...INITIAL_PRODUCTS.filter((p) => !existingProductIds.has(p.id)),
            ],
            shopifyMap
          );
          setArtists(mergedArtists);
          setProducts(includeUnavailable ? mergedProducts : sortRandomly(mergedProducts));
        } else {
          const mapped = applyShopifyMappings(loadedProducts, shopifyMap);
          setArtists(loadedArtists);
          setProducts(includeUnavailable ? mapped : sortRandomly(mapped));
        }
        setIsSeedPreview(false);
      }
    } catch (error) {
      console.error('Error loading catalog from Firestore:', error);
      const shopifyMap = await shopifyMapPromise;
      const mappedSeeds = applyShopifyMappings(INITIAL_PRODUCTS, shopifyMap);
      setArtists(INITIAL_ARTISTS);
      setProducts(includeUnavailable ? mappedSeeds : sortRandomly(mappedSeeds));
      setIsSeedPreview(true);
    } finally {
      setCatalogLoading(false);
    }
  }, [sortRandomly, fetchShopifyMappings, applyShopifyMappings]);

  useEffect(() => {
    void refreshCatalog(false);
  }, [refreshCatalog]);

  // Keep cart items' shopifyVariantId synced with latest catalog mappings
  useEffect(() => {
    if (products.length === 0) return;
    setCart((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const match = products.find((p) => p.id === item.productId || p.slug === item.slug);
        if (match?.shopifyVariantId && match.shopifyVariantId !== item.shopifyVariantId) {
          changed = true;
          return { ...item, shopifyVariantId: match.shopifyVariantId };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [products]);

  const seedInitialCatalog = useCallback(async () => {
    try {
      const [existingArtistsSnap, existingProductsSnap] = await Promise.all([
        getDocs(query(collection(db, 'artists'), limit(200))),
        getDocs(query(collection(db, 'products'), limit(300))),
      ]);
      const existingArtistIds = new Set(existingArtistsSnap.docs.map((d) => d.id));
      const existingProductIds = new Set(existingProductsSnap.docs.map((d) => d.id));

      const batch = writeBatch(db);
      for (const artist of INITIAL_ARTISTS) {
        if (existingArtistIds.has(artist.id)) continue;
        batch.set(doc(db, 'artists', artist.id), {
          name: artist.name,
          slug: artist.slug,
          image: artist.image || '',
          description: artist.description || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const product of INITIAL_PRODUCTS) {
        if (existingProductIds.has(product.id)) continue;
        batch.set(doc(db, 'products', product.id), {
          name: product.name,
          slug: product.slug,
          artistId: product.artistId,
          artistName: product.artistName,
          artistSlug: product.artistSlug,
          creatorHandle: product.creatorHandle || '@javii.designs',
          category: product.category || 'Diseño Gráfico',
          tags: product.tags || [],
          description: product.description || '',
          price: product.price,
          image: product.image,
          size: product.size,
          stock: product.stock,
          available: product.available,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'meta', 'seed'), {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await refreshCatalog(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/seed');
    }
  }, [refreshCatalog]);

  const addToCart = useCallback(
    (
      product: Product,
      quantity = 1,
      variant?: { size: string; price: number }
    ): boolean => {
      const targetSize = variant?.size || product.size;
      const targetPrice =
        variant && Number.isFinite(variant.price) && variant.price >= 0
          ? variant.price
          : product.price;
      const currentProductQty = cart
        .filter((item) => item.productId === product.id)
        .reduce((sum, item) => sum + item.quantity, 0);
      const check = canAddToCart(product, quantity, currentProductQty);
      if (!check.allowed) {
        setCartNotice(check.reason || 'No disponible');
        return false;
      }

      setCart((prev) => {
        const idx = findCartItemIndex(prev, product.id, targetSize);
        if (idx >= 0) {
          return prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  quantity: Math.min(product.stock, item.quantity + quantity),
                  stock: product.stock,
                  price: targetPrice,
                  shopifyVariantId: product.shopifyVariantId || item.shopifyVariantId,
                }
              : item
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            slug: product.slug,
            artistName: product.artistName,
            artistSlug: product.artistSlug,
            image: product.image,
            size: targetSize,
            price: targetPrice,
            quantity,
            stock: product.stock,
            shopifyVariantId: product.shopifyVariantId,
          },
        ];
      });
      setCartNotice(`"${product.name}" (${targetSize}) añadido a la cesta.`);
      setIsCartOpen(true);
      return true;
    },
    [cart]
  );

  const updateCartQuantity = useCallback(
    (productId: string, quantity: number, size?: string) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter((item) =>
            size ? !(item.productId === productId && item.size === size) : item.productId !== productId
          )
        );
        return;
      }
      const catalogProduct = products.find((p) => p.id === productId);
      setCart((prev) =>
        prev.map((item) => {
          const matches = size
            ? item.productId === productId && item.size === size
            : item.productId === productId;
          if (!matches) return item;
          const maxStock = catalogProduct ? catalogProduct.stock : item.stock;
          const otherSizeQty = prev
            .filter((other) => other.productId === productId && other.size !== item.size)
            .reduce((sum, other) => sum + other.quantity, 0);
          const availableForThis = Math.max(1, maxStock - otherSizeQty);
          const clamped = Math.max(1, Math.min(availableForThis, Math.floor(quantity)));
          if (quantity > availableForThis) {
            setCartNotice(`Solo quedan ${maxStock} unidades disponibles de "${item.name}".`);
          }
          return { ...item, quantity: clamped, stock: maxStock };
        })
      );
    },
    [products]
  );

  const removeFromCart = useCallback((productId: string, size?: string) => {
    setCart((prev) =>
      prev.filter((item) =>
        size ? !(item.productId === productId && item.size === size) : item.productId !== productId
      )
    );
  }, []);

  const buildCartLinesPayload = useCallback(() => {
    return cart.map((item) => {
      const catalogMatch = products.find(
        (p) => p.id === item.productId || p.slug === item.slug
      );
      const candidateId = isValidVariantGid(item.shopifyVariantId)
        ? item.shopifyVariantId
        : isValidVariantGid(catalogMatch?.shopifyVariantId)
          ? catalogMatch!.shopifyVariantId!
          : '';
      return {
        merchandiseId: candidateId,
        variantId: candidateId,
        quantity: item.quantity,
        slug: item.slug,
        title: item.name,
      };
    });
  }, [cart, products]);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedDiscount(null);
    setPromoError(null);
    setPromoMessage(null);
    shopifyCartIdRef.current = '';
    clearUserCartStorage(getBrowserLocalStorage(), userCartKey);
  }, [userCartKey]);

  const clearPromoFeedback = useCallback(() => {
    setPromoError(null);
    setPromoMessage(null);
  }, []);

  const applyPromoCode = useCallback(
    async (rawCode: string, emailOverride?: string): Promise<boolean> => {
      const code = rawCode.trim().toUpperCase().replace(/\s+/g, '');
      setPromoError(null);
      setPromoMessage(null);

      if (!code) {
        setPromoError('Introduce un código de descuento.');
        return false;
      }

      const storage = getBrowserLocalStorage();
      const rawEmail = (emailOverride || shopifyCustomer?.email || user?.email || '').trim();
      const safeEmail = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail : undefined;
      const lines = buildCartLinesPayload();

      setPromoLoading(true);
      try {
        const res = await fetch('/api/shopify/discount/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            lines,
            ...(safeEmail ? { email: safeEmail } : {}),
            ...(shopifyCustomerToken ? { customerAccessToken: shopifyCustomerToken } : {}),
          }),
        });
        const data = await readJsonSafely<{
          valid?: boolean;
          code?: string;
          cartId?: string;
          discountAmount?: number | null;
          discountRate?: number;
          currencyCode?: string;
          source?: 'shopify' | 'local' | 'precheck';
          message?: string;
        }>(res);

        if (!res.ok || !data?.valid || !data.code) {
          setAppliedDiscount(null);
          setPromoError(data?.message || 'El código promocional no es válido.');
          return false;
        }

        if (isValidCartGid(data.cartId)) {
          shopifyCartIdRef.current = data.cartId;
          if (userCartKey) {
            saveUserShopifyCartId(storage, userCartKey, data.cartId);
          } else {
            clearLegacyCartStorage(storage);
          }
        }

        setAppliedDiscount({
          code: data.code,
          discountAmount: typeof data.discountAmount === 'number' ? data.discountAmount : null,
          discountRate: typeof data.discountRate === 'number' ? data.discountRate : undefined,
          source: data.source,
          currencyCode: data.currencyCode || 'EUR',
        });
        setPromoMessage(
          data.source === 'shopify'
            ? `Código ${data.code} aplicado y verificado en la tienda.`
            : `Código ${data.code} aplicado. Se validará al ir al pago.`
        );
        return true;
      } catch (err) {
        setPromoError(
          err instanceof Error ? err.message : 'No se pudo validar el código.'
        );
        return false;
      } finally {
        setPromoLoading(false);
      }
    },
    [buildCartLinesPayload, shopifyCustomer?.email, shopifyCustomerToken, user?.email, userCartKey]
  );

  const removePromoCode = useCallback(async () => {
    const activeCartId = shopifyCartIdRef.current;
    setAppliedDiscount(null);
    setPromoError(null);
    setPromoMessage(null);
    if (isValidCartGid(activeCartId)) {
      await fetch('/api/shopify/cart/discount-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartId: activeCartId, discountCodes: [] }),
      }).catch(() => {});
    }
  }, []);

  // Reset Shopify discount amount when cart contents change so totals stay accurate
  useEffect(() => {
    if (cart.length === 0) {
      setAppliedDiscount(null);
      setPromoError(null);
      setPromoMessage(null);
      shopifyCartIdRef.current = '';
      return;
    }
    if (appliedDiscount?.source === 'shopify') {
      // Force fresh recalculation with current cart quantities
      setAppliedDiscount((prev) => (prev ? { ...prev, discountAmount: null, source: 'precheck' } : null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.length, cart.reduce((sum, i) => sum + i.quantity, 0)]);

  const createShopifyCheckout = useCallback(
    async (opts?: {
      email?: string;
      customerAccessToken?: string;
      discountCode?: string;
    }): Promise<{ checkoutUrl?: string; error?: string; discountAmount?: number }> => {
      const storage = getBrowserLocalStorage();
      // Ensure stale/invalid stored cartId (or legacy guest key) is purged before creating a fresh checkout
      loadUserShopifyCartId(storage, userCartKey);

      const lines = buildCartLinesPayload();
      const rawEmail = typeof opts?.email === 'string' ? opts.email.trim() : '';
      const safeEmail = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail : undefined;
      const rawToken =
        typeof opts?.customerAccessToken === 'string' ? opts.customerAccessToken.trim() : '';
      const safeToken = rawToken.length >= 8 && !/\s/.test(rawToken) ? rawToken : undefined;
      const activeCode = (opts?.discountCode || appliedDiscount?.code || '').trim().toUpperCase();

      try {
        const res = await fetch('/api/shopify/cart/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines,
            ...(safeEmail ? { email: safeEmail } : {}),
            ...(safeToken ? { customerAccessToken: safeToken } : {}),
            ...(activeCode ? { discountCodes: [activeCode] } : {}),
          }),
        });
        const data = await readJsonSafely<{
          cartId?: string;
          checkoutUrl?: string;
          discountAmount?: number;
          applicableCodes?: string[];
          rejectedCodes?: string[];
          message?: string;
          error?: string;
        }>(res);

        if (!res.ok || !data?.checkoutUrl) {
          saveUserShopifyCartId(storage, userCartKey, '');
          if (data?.error === 'DISCOUNT_NOT_FIRST_ORDER') {
            setAppliedDiscount(null);
            setPromoError(data.message || 'Este código solo es válido para tu primera compra.');
          }
          return {
            error:
              data?.message ||
              `No se pudo iniciar el checkout en Shopify (HTTP ${res.status}).`,
          };
        }

        if (activeCode && Array.isArray(data.rejectedCodes) && data.rejectedCodes.includes(activeCode)) {
          setAppliedDiscount(null);
          setPromoError('Este código solo es válido para tu primera compra o no se pudo aplicar.');
          return {
            error: 'Este código solo es válido para tu primera compra o no está activo para este pedido.',
          };
        }

        if (isValidCartGid(data.cartId)) {
          shopifyCartIdRef.current = data.cartId;
        }

        // Only persist Shopify cartId for signed-in users
        if (userCartKey && isValidCartGid(data.cartId)) {
          saveUserShopifyCartId(storage, userCartKey, data.cartId);
        } else {
          clearLegacyCartStorage(storage);
        }

        // Validate checkoutUrl before redirecting so Safari never throws pattern errors
        try {
          const parsed = new URL(data.checkoutUrl);
          if (parsed.protocol !== 'https:') {
            throw new Error('Protocolo inválido');
          }
          return {
            checkoutUrl: parsed.toString(),
            discountAmount: typeof data.discountAmount === 'number' ? data.discountAmount : undefined,
          };
        } catch {
          saveUserShopifyCartId(storage, userCartKey, '');
          return {
            error: `Shopify devolvió una URL de pago inválida: "${data.checkoutUrl}".`,
          };
        }
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : 'Error de conexión con Shopify.',
        };
      }
    },
    [appliedDiscount?.code, buildCartLinesPayload, userCartKey]
  );

  const cartTotals = useMemo(
    () => calculateCartTotals(cart, appliedDiscount),
    [cart, appliedDiscount]
  );

  return (
    <StoreContext.Provider
      value={{
        artists,
        products,
        catalogLoading,
        isSeedPreview,
        shopifyStatus,
        shopifyProductsCount,
        refreshCatalog,
        seedInitialCatalog,
        cart,
        cartTotals,
        appliedDiscount,
        promoLoading,
        promoError,
        promoMessage,
        applyPromoCode,
        removePromoCode,
        clearPromoFeedback,
        isCartOpen,
        setIsCartOpen,
        cartNotice,
        clearCartNotice: () => setCartNotice(null),
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        createShopifyCheckout,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
