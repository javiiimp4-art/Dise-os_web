import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { INITIAL_ARTISTS, INITIAL_PRODUCTS } from '../lib/seedData';
import { calculateCartTotals, canAddToCart, type CartTotals } from '../lib/storeUtils';
import type { Artist, CartItem, Product } from '../lib/types';

const CART_STORAGE_KEY = 'edicion_sra3_cart_v1';

interface StoreContextValue {
  artists: Artist[];
  products: Product[];
  catalogLoading: boolean;
  isSeedPreview: boolean;
  refreshCatalog: (includeUnavailable?: boolean) => Promise<void>;
  seedInitialCatalog: () => Promise<void>;
  cart: CartItem[];
  cartTotals: CartTotals;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  cartNotice: string | null;
  clearCartNotice: () => void;
  addToCart: (product: Product, quantity?: number) => boolean;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.productId === 'string' &&
        typeof item.name === 'string' &&
        typeof item.price === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0
    );
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [artists, setArtists] = useState<Artist[]>(INITIAL_ARTISTS);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [isSeedPreview, setIsSeedPreview] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(loadStoredCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  useEffect(() => {
    if (!cartNotice) return;
    const timer = window.setTimeout(() => setCartNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [cartNotice]);

  const refreshCatalog = useCallback(async (includeUnavailable = false) => {
    setCatalogLoading(true);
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
      const loadedProducts: Product[] = productsSnap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }))
        .sort((a, b) => {
          const aa = artistOrder.get(a.artistSlug) ?? Number.MAX_SAFE_INTEGER;
          const ab = artistOrder.get(b.artistSlug) ?? Number.MAX_SAFE_INTEGER;
          if (aa !== ab) return aa - ab;
          const pa = productOrder.get(a.slug) ?? Number.MAX_SAFE_INTEGER;
          const pb = productOrder.get(b.slug) ?? Number.MAX_SAFE_INTEGER;
          if (pa !== pb) return pa - pb;
          return a.name.localeCompare(b.name, 'es');
        });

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
          setProducts(INITIAL_PRODUCTS);
          setIsSeedPreview(true);
        } else {
          setArtists([]);
          setProducts([]);
          setIsSeedPreview(false);
        }
      } else {
        setArtists(loadedArtists);
        setProducts(loadedProducts);
        setIsSeedPreview(false);
      }
    } catch (error) {
      console.error('Error loading catalog from Firestore:', error);
      // Fallback safely to seed preview if Firestore is temporarily unreachable
      setArtists(INITIAL_ARTISTS);
      setProducts(INITIAL_PRODUCTS);
      setIsSeedPreview(true);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog(false);
  }, [refreshCatalog]);

  const seedInitialCatalog = useCallback(async () => {
    try {
      const batch = writeBatch(db);
      for (const artist of INITIAL_ARTISTS) {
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
        batch.set(doc(db, 'products', product.id), {
          name: product.name,
          slug: product.slug,
          artistId: product.artistId,
          artistName: product.artistName,
          artistSlug: product.artistSlug,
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
    (product: Product, quantity = 1): boolean => {
      const existing = cart.find((item) => item.productId === product.id);
      const currentQty = existing?.quantity ?? 0;
      const check = canAddToCart(product, quantity, currentQty);
      if (!check.allowed) {
        setCartNotice(check.reason || 'No disponible');
        return false;
      }

      setCart((prev) => {
        const found = prev.find((item) => item.productId === product.id);
        if (found) {
          return prev.map((item) =>
            item.productId === product.id
              ? {
                  ...item,
                  quantity: Math.min(product.stock, item.quantity + quantity),
                  stock: product.stock,
                  price: product.price,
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
            size: product.size,
            price: product.price,
            quantity,
            stock: product.stock,
          },
        ];
      });
      setCartNotice(`"${product.name}" añadido a la cesta.`);
      setIsCartOpen(true);
      return true;
    },
    [cart]
  );

  const updateCartQuantity = useCallback(
    (productId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => prev.filter((item) => item.productId !== productId));
        return;
      }
      const catalogProduct = products.find((p) => p.id === productId);
      setCart((prev) =>
        prev.map((item) => {
          if (item.productId !== productId) return item;
          const maxStock = catalogProduct ? catalogProduct.stock : item.stock;
          const clamped = Math.max(1, Math.min(maxStock, Math.floor(quantity)));
          if (quantity > maxStock) {
            setCartNotice(`Solo quedan ${maxStock} unidades disponibles de "${item.name}".`);
          }
          return { ...item, quantity: clamped, stock: maxStock };
        })
      );
    },
    [products]
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartTotals = useMemo(() => calculateCartTotals(cart), [cart]);

  return (
    <StoreContext.Provider
      value={{
        artists,
        products,
        catalogLoading,
        isSeedPreview,
        refreshCatalog,
        seedInitialCatalog,
        cart,
        cartTotals,
        isCartOpen,
        setIsCartOpen,
        cartNotice,
        clearCartNotice: () => setCartNotice(null),
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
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
