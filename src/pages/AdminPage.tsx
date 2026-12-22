import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Download, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { INITIAL_PRODUCTS } from '../lib/seedData';
import { usePageMeta } from '../lib/seo';
import { formatEuro, getPosterCreatorHandle, slugify } from '../lib/storeUtils';
import type {
  Artist,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
} from '../lib/types';

type AdminTab = 'products' | 'artists' | 'orders';

const ORDER_STATUSES: OrderStatus[] = [
  'Pendiente',
  'Pagado',
  'Preparando',
  'Enviado',
  'Completado',
  'Cancelado',
];

const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid', 'failed', 'refunded'];

const INPUT_CLS =
  'w-full h-10 px-3.5 rounded-xl text-sm bg-[#141418] text-white placeholder:text-white/35 border border-white/15 focus:outline-none focus:border-white/50';
const TEXTAREA_CLS =
  'w-full p-3.5 rounded-xl text-sm bg-[#141418] text-white placeholder:text-white/35 border border-white/15 focus:outline-none focus:border-white/50';

export function AdminPage() {
  const { user, authReady, isAdmin, signInWithGoogle, getIdToken } = useAuth();
  const {
    artists,
    products,
    isSeedPreview,
    refreshCatalog,
    seedInitialCatalog,
  } = useStore();

  usePageMeta({
    title: 'Administración — @javii.designs',
    description: 'Gestión de productos, artistas, inventario, imágenes y pedidos.',
  });

  const [tab, setTab] = useState<AdminTab>('products');
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [syncingShopify, setSyncingShopify] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [envStatus, setEnvStatus] = useState<{
    stripeConfigured: boolean;
    webhookConfigured: boolean;
    blobConfigured: boolean;
    emailConfigured?: boolean;
    shopifyConfigured?: boolean;
    shopifyAdminConfigured?: boolean;
    shopifyWebhookConfigured?: boolean;
    shopifyStoreDomain?: string;
  } | null>(null);

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pSlug, setPSlug] = useState('');
  const [pArtistId, setPArtistId] = useState('');
  const [pCreatorHandle, setPCreatorHandle] = useState('@javii.designs');
  const [pCategory, setPCategory] = useState('Diseño Gráfico');
  const [pTags, setPTags] = useState('edición limitada');
  const [pPrice, setPPrice] = useState('10');
  const [pSize, setPSize] = useState('32 × 45 cm');
  const [pStock, setPStock] = useState('15');
  const [pImage, setPImage] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pAvailable, setPAvailable] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);

  // Artist Form State
  const [editingArtistId, setEditingArtistId] = useState<string | null>(null);
  const [aName, setAName] = useState('');
  const [aSlug, setASlug] = useState('');
  const [aImage, setAImage] = useState('');
  const [aDescription, setADescription] = useState('');
  const [savingArtist, setSavingArtist] = useState(false);
  const [confirmDeleteArtistId, setConfirmDeleteArtistId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    await refreshCatalog(true);

    try {
      const prodSnap = await getDocs(
        query(collection(db, 'products'), orderBy('name', 'asc'), limit(200))
      );
      if (prodSnap.docs.length > 0) {
        setAdminProducts(
          prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
        );
      } else {
        setAdminProducts(products);
      }
    } catch {
      setAdminProducts(products);
    }

    setLoadingOrders(true);
    try {
      const ordSnap = await getDocs(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))
      );
      const list: Order[] = [];
      for (const ordDoc of ordSnap.docs) {
        const itemsSnap = await getDocs(
          query(collection(db, 'orders', ordDoc.id, 'items'), limit(50))
        );
        const items: OrderItem[] = itemsSnap.docs.map((i) => ({
          id: i.id,
          ...(i.data() as Omit<OrderItem, 'id'>),
        }));
        list.push({
          id: ordDoc.id,
          ...(ordDoc.data() as Omit<Order, 'id'>),
          items,
        });
      }
      setOrders(list);
    } catch (err) {
      console.error('Error loading admin orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, [isAdmin, refreshCatalog, products]);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
      fetch('/api/health-config')
        .then((r) => r.json())
        .then(setEnvStatus)
        .catch(() => null);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!pArtistId && artists.length > 0) {
      setPArtistId(artists[0].id);
    }
  }, [artists, pArtistId]);

  const resetProductForm = () => {
    setEditingProductId(null);
    setPName('');
    setPSlug('');
    setPArtistId(artists[0]?.id || '');
    setPCreatorHandle('@javii.designs');
    setPCategory('Diseño Gráfico');
    setPTags('edición limitada');
    setPPrice('10');
    setPSize('32 × 45 cm');
    setPStock('15');
    setPImage('');
    setPDescription('');
    setPAvailable(true);
  };

  const resetArtistForm = () => {
    setEditingArtistId(null);
    setAName('');
    setASlug('');
    setAImage('');
    setADescription('');
  };

  const handleImageUpload = async (
    file: File,
    target: 'product' | 'artist'
  ) => {
    setFeedback(null);
    setUploadingImage(true);
    try {
      const token = await getIdToken();
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = (await res.json()) as { url?: string; storage?: string; message?: string };
      if (!res.ok || !data.url) {
        setFeedback(data.message || 'Error al subir la imagen.');
        return;
      }

      if (target === 'product') {
        setPImage(data.url);
      } else {
        setAImage(data.url);
      }
      setFeedback(
        data.storage === 'vercel-blob'
          ? 'Imagen subida a Vercel Blob correctamente.'
          : 'Imagen subida correctamente.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error subiendo la imagen.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const selectedArtist = artists.find((a) => a.id === pArtistId);
    if (!selectedArtist) {
      setFeedback('Selecciona un artista válido. Si la base de datos está en vista previa, inicializa primero el catálogo.');
      return;
    }
    if (!pImage.trim()) {
      setFeedback('Sube o indica una imagen para el póster.');
      return;
    }
    if (/^https?:\/\/(www\.)?postimg\.cc\//i.test(pImage.trim())) {
      setFeedback('Ese enlace es una página de Postimg, no una imagen directa. Sube el archivo o usa la URL directa de imagen (i.postimg.cc/...).');
      return;
    }

    if (isSeedPreview) {
      await seedInitialCatalog();
    }

    const cleanSlug = slugify(pSlug || pName);
    const id = editingProductId || `${cleanSlug}-${Date.now().toString(36)}`;
    const price = Number(pPrice);
    const stock = Math.max(0, Math.floor(Number(pStock) || 0));
    const tags = pTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    setSavingProduct(true);
    try {
      if (editingProductId) {
        await updateDoc(doc(db, 'products', id), {
          name: pName.trim(),
          slug: cleanSlug,
          artistId: selectedArtist.id,
          artistName: selectedArtist.name,
          artistSlug: selectedArtist.slug,
          creatorHandle: pCreatorHandle.trim() || '@javii.designs',
          category: pCategory.trim() || 'Diseño Gráfico',
          tags,
          description: pDescription.trim(),
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          image: pImage.trim(),
          size: pSize.trim() || '32 × 45 cm',
          stock,
          available: pAvailable,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Póster "${pName.trim()}" actualizado.`);
      } else {
        await setDoc(doc(db, 'products', id), {
          name: pName.trim(),
          slug: cleanSlug,
          artistId: selectedArtist.id,
          artistName: selectedArtist.name,
          artistSlug: selectedArtist.slug,
          creatorHandle: pCreatorHandle.trim() || '@javii.designs',
          category: pCategory.trim() || 'Diseño Gráfico',
          tags,
          description: pDescription.trim(),
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          image: pImage.trim(),
          size: pSize.trim() || '32 × 45 cm',
          stock,
          available: pAvailable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Póster "${pName.trim()}" publicado.`);
      }
      resetProductForm();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setPName(product.name);
    setPSlug(product.slug);
    setPArtistId(product.artistId);
    setPCreatorHandle(getPosterCreatorHandle(product));
    setPCategory(product.category || 'Diseño Gráfico');
    setPTags((product.tags || []).join(', '));
    setPPrice(String(product.price));
    setPSize(product.size);
    setPStock(String(product.stock));
    setPImage(product.image);
    setPDescription(product.description || '');
    setPAvailable(product.available);
    setTab('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      setConfirmDeleteProductId(null);
      setFeedback('Póster eliminado.');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleToggleProductAvailable = async (product: Product) => {
    try {
      await updateDoc(doc(db, 'products', product.id), {
        available: !product.available,
        updatedAt: serverTimestamp(),
      });
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleSaveArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!aName.trim()) return;

    if (isSeedPreview) {
      await seedInitialCatalog();
    }

    const cleanSlug = slugify(aSlug || aName);
    const id = editingArtistId || `artist-${cleanSlug}`;

    setSavingArtist(true);
    try {
      if (editingArtistId) {
        await updateDoc(doc(db, 'artists', id), {
          name: aName.trim(),
          slug: cleanSlug,
          image: aImage.trim(),
          description: aDescription.trim(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Artista "${aName.trim()}" actualizado.`);
      } else {
        await setDoc(doc(db, 'artists', id), {
          name: aName.trim(),
          slug: cleanSlug,
          image: aImage.trim(),
          description: aDescription.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Artista "${aName.trim()}" añadido al catálogo.`);
      }
      resetArtistForm();
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `artists/${id}`);
    } finally {
      setSavingArtist(false);
    }
  };

  const handleEditArtist = (artist: Artist) => {
    setEditingArtistId(artist.id);
    setAName(artist.name);
    setASlug(artist.slug);
    setAImage(artist.image || '');
    setADescription(artist.description || '');
    setTab('artists');
  };

  const handleDeleteArtist = async (artistId: string) => {
    try {
      await deleteDoc(doc(db, 'artists', artistId));
      setConfirmDeleteArtistId(null);
      setFeedback('Artista eliminado.');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `artists/${artistId}`);
    }
  };

  const handleOrderStatusChange = async (
    orderId: string,
    status: OrderStatus,
    paymentStatus: PaymentStatus
  ) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Pedido actualizado a "${status}".`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleSyncToShopify = async () => {
    setFeedback(null);
    setSyncingShopify(true);
    try {
      const token = await getIdToken();
      const sourceList = isSeedPreview ? products : adminProducts;
      const res = await fetch('/api/shopify/sync-products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ products: sourceList }),
      });
      const data = (await res.json()) as {
        syncedCount?: number;
        errorCount?: number;
        message?: string;
      };
      if (!res.ok) {
        setFeedback(
          data.message || 'No se pudo sincronizar el catálogo con Shopify.'
        );
        return;
      }
      setFeedback(
        `Sincronización con Shopify completada: ${data.syncedCount ?? 0} productos actualizados` +
          ((data.errorCount ?? 0) > 0 ? `, ${data.errorCount} con error.` : '.')
      );
      await refreshCatalog(true);
    } catch (err) {
      setFeedback(
        err instanceof Error
          ? err.message
          : 'Error al conectar con la API de sincronización de Shopify.'
      );
    } finally {
      setSyncingShopify(false);
    }
  };

  const handleExportShopifyCsv = async () => {
    setFeedback(null);
    setExportingCsv(true);
    try {
      const token = await getIdToken();
      const sourceList = isSeedPreview ? products : adminProducts;
      const res = await fetch('/api/shopify/export-csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ products: sourceList }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        setFeedback(errData.message || 'No se pudo exportar el CSV de Shopify.');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'shopify-posters.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedback('CSV para Shopify descargado correctamente (shopify-posters.csv).');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Error generando el CSV.'
      );
    } finally {
      setExportingCsv(false);
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-28 pb-16">
        <div className="h-48 rounded-2xl bg-white/[0.06] animate-pulse" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-[540px] mx-auto px-4 sm:px-6 pt-28 pb-24 text-center space-y-5 text-[#F5F5F4]">
        <h1 className="font-display text-3xl font-semibold text-white">
          Panel de administración
        </h1>
        <p className="text-sm text-white/60">
          Inicia sesión con tu cuenta de administrador para gestionar pósters, artistas, inventario y pedidos.
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-6 py-3 rounded-xl text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
          >
            Entrar con Google
          </button>
          <Link
            to="/cuenta"
            className="px-6 py-3 rounded-xl text-sm font-medium border border-white/20 text-white hover:border-white transition-colors"
          >
            Ir a Mi cuenta
          </Link>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-[560px] mx-auto px-4 sm:px-6 pt-28 pb-24 text-center space-y-4 text-[#F5F5F4]">
        <h1 className="font-display text-3xl font-semibold text-white">
          Acceso restringido
        </h1>
        <p className="text-sm text-white/60">
          Tu cuenta ({user.email}) no tiene permisos de administración.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-block rounded-xl px-5 py-2.5 text-sm font-semibold bg-white text-[#0A0A0A]"
          >
            Volver a la tienda
          </Link>
        </div>
      </main>
    );
  }

  const displayProducts = isSeedPreview ? products : adminProducts;
  const existingAdminProductIds = new Set(adminProducts.map((p) => p.id));
  const missingSeedCount = INITIAL_PRODUCTS.filter(
    (p) => !existingAdminProductIds.has(p.id)
  ).length;

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-16 space-y-8 text-[#F5F5F4]">
      {/* Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
            Administración
          </h1>
          <p className="text-sm text-white/60 mt-1">
            Gestiona pósters 32 × 45 cm, artistas dinámicos, inventario y pedidos.
          </p>
        </div>

        {envStatus && (
          <div className="text-xs text-white/60 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Shopify Storefront:{' '}
              <strong className="text-white">
                {envStatus.shopifyConfigured ? envStatus.shopifyStoreDomain || 'Activo' : 'Pendiente'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Shopify Admin:{' '}
              <strong className="text-white">
                {envStatus.shopifyAdminConfigured ? 'Activo' : 'Pendiente'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Almacenamiento:{' '}
              <strong className="text-white">
                {envStatus.blobConfigured ? 'Vercel Blob' : 'Local (/uploads)'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Email pedidos:{' '}
              <strong className="text-white">
                {envStatus.emailConfigured ? 'Activo' : 'Pendiente'}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Shopify Catalog Sync & Export Controls */}
      <div className="rounded-2xl border border-white/15 bg-[#0E0E11] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-white">
            Sincronización de productos con Shopify
          </p>
          <p className="text-xs text-white/60">
            Envía todos los pósters publicados a Shopify o descarga el CSV oficial listo para importar en tu panel de Shopify.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={syncingShopify}
            onClick={() => void handleSyncToShopify()}
            className="h-10 px-4 rounded-xl text-xs font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 disabled:opacity-50 transition-colors inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingShopify ? 'animate-spin' : ''}`} />
            <span>{syncingShopify ? 'Sincronizando...' : 'Sincronizar con Shopify'}</span>
          </button>
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportShopifyCsv()}
            className="h-10 px-4 rounded-xl text-xs font-medium border border-white/20 text-white hover:border-white disabled:opacity-50 transition-colors inline-flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingCsv ? 'Exportando...' : 'Exportar CSV Shopify'}</span>
          </button>
        </div>
      </div>

      {/* Seed / Sync Banner if Firestore not yet initialized or missing new seed posters */}
      {(isSeedPreview || missingSeedCount > 0) && (
        <div className="rounded-2xl border border-white/15 bg-[#0E0E11] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">
              {isSeedPreview
                ? 'Base de datos lista para inicializar'
                : `Hay ${missingSeedCount} pósters nuevos listos para sincronizar`}
            </p>
            <p className="text-xs text-white/60 mt-0.5">
              Guarda los pósters de @javii.designs y @jaime.stud junto con sus artistas en Firestore para editarlos libremente.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void seedInitialCatalog().then(() => loadAdminData())}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 whitespace-nowrap shrink-0"
          >
            {isSeedPreview ? 'Inicializar catálogo en Firestore' : 'Sincronizar pósters nuevos'}
          </button>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-white/15 bg-[#121216] px-4 py-3 text-sm text-white flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs text-white/60 hover:text-white"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10">
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'products'
              ? 'border-white text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          Productos ({displayProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('artists')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'artists'
              ? 'border-white text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          Artistas ({artists.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'orders'
              ? 'border-white text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          Pedidos ({orders.length})
        </button>
      </div>

      {/* TAB 1: PRODUCTS */}
      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Create / Edit Product Form */}
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 rounded-2xl border border-white/10 p-6 space-y-4 bg-[#0E0E11]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">
                {editingProductId ? 'Editar póster' : 'Nuevo póster'}
              </h2>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs text-white/60 underline hover:text-white"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            {/* Upload + Live SRA3 Preview */}
            <div className="grid grid-cols-3 gap-4 items-start">
              <div className="col-span-1">
                <SRA3PosterFrame
                  src={pImage}
                  alt={pName || 'Vista previa SRA3'}
                  interactiveTilt={false}
                  variant="wall-mounted"
                  compact
                />
              </div>
              <div className="col-span-2 space-y-2.5">
                <label className="block text-xs font-medium text-white/80">
                  Imagen del póster *
                </label>
                <label className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 border border-white/20 text-xs font-medium text-white cursor-pointer hover:border-white transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Subiendo...' : 'Subir archivo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={uploadingImage}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleImageUpload(file, 'product');
                    }}
                  />
                </label>
                <input
                  type="text"
                  value={pImage}
                  onChange={(e) => setPImage(e.target.value)}
                  placeholder="o pega URL https://..."
                  className="w-full h-9 px-3 rounded-xl text-xs bg-[#141418] text-white placeholder:text-white/35 border border-white/15 focus:outline-none focus:border-white/50"
                />
                <p className="text-[11px] text-white/55">
                  Se presentará intacta sin recorte en la galería y anillo 3D.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-name" className="block text-xs font-medium text-white/80">
                Nombre del póster *
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={pName}
                onChange={(e) => {
                  setPName(e.target.value);
                  if (!editingProductId) setPSlug(slugify(e.target.value));
                }}
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-slug" className="block text-xs font-medium text-white/80">
                  Slug URL *
                </label>
                <input
                  id="prod-slug"
                  type="text"
                  required
                  value={pSlug}
                  onChange={(e) => setPSlug(slugify(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl text-xs font-mono bg-[#141418] text-white border border-white/15 focus:outline-none focus:border-white/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-artist" className="block text-xs font-medium text-white/80">
                  Artista *
                </label>
                <select
                  id="prod-artist"
                  required
                  value={pArtistId}
                  onChange={(e) => setPArtistId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm border border-white/15 bg-[#141418] text-white focus:outline-none focus:border-white/50"
                >
                  {artists.map((a) => (
                    <option key={a.id} value={a.id} className="bg-[#111114] text-white">
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-price" className="block text-xs font-medium text-white/80">
                  Precio (€) *
                </label>
                <input
                  id="prod-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm font-num bg-[#141418] text-white border border-white/15 focus:outline-none focus:border-white/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-stock" className="block text-xs font-medium text-white/80">
                  Stock *
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  required
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm font-num bg-[#141418] text-white border border-white/15 focus:outline-none focus:border-white/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-size" className="block text-xs font-medium text-white/80">
                  Tamaño *
                </label>
                <input
                  id="prod-size"
                  type="text"
                  required
                  value={pSize}
                  onChange={(e) => setPSize(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-xs bg-[#141418] text-white border border-white/15 focus:outline-none focus:border-white/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-creator" className="block text-xs font-medium text-white/80">
                  Diseñador (Instagram)
                </label>
                <select
                  id="prod-creator"
                  value={pCreatorHandle}
                  onChange={(e) => setPCreatorHandle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm border border-white/15 bg-[#141418] text-white focus:outline-none focus:border-white/50"
                >
                  <option value="@javii.designs" className="bg-[#111114] text-white">
                    @javii.designs
                  </option>
                  <option value="@jaime.stud" className="bg-[#111114] text-white">
                    @jaime.stud
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-category" className="block text-xs font-medium text-white/80">
                  Categoría
                </label>
                <input
                  id="prod-category"
                  type="text"
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-tags" className="block text-xs font-medium text-white/80">
                Tags (separados por coma)
              </label>
              <input
                id="prod-tags"
                type="text"
                value={pTags}
                onChange={(e) => setPTags(e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-desc" className="block text-xs font-medium text-white/80">
                Descripción
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={pDescription}
                onChange={(e) => setPDescription(e.target.value)}
                className={TEXTAREA_CLS}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-white/90 cursor-pointer">
              <input
                type="checkbox"
                checked={pAvailable}
                onChange={(e) => setPAvailable(e.target.checked)}
                className="w-4 h-4 accent-white rounded"
              />
              <span>Producto activo y visible en la tienda</span>
            </label>

            <button
              type="submit"
              disabled={savingProduct || uploadingImage}
              className="w-full h-11 px-4 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingProduct
                  ? 'Guardando...'
                  : editingProductId
                  ? 'Guardar cambios'
                  : 'Publicar póster'}
              </span>
            </button>
          </form>

          {/* Products List */}
          <div className="lg:col-span-7 space-y-3">
            {displayProducts.map((product) => (
              <div
                key={product.id}
                className="rounded-2xl border border-white/10 p-4 flex items-center gap-4 bg-[#0E0E11]"
              >
                <div className="w-14 shrink-0">
                  <SRA3PosterFrame
                    src={product.image}
                    alt={product.name}
                    interactiveTilt={false}
                    variant="wall-mounted"
                    compact
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {product.name}
                    </h3>
                    <span className="font-num text-sm text-white shrink-0">
                      {formatEuro(product.price)}
                    </span>
                  </div>
                  <p className="text-xs text-white/55 mt-0.5">
                    {product.artistName} · Stock:{' '}
                    <span
                      className={`font-num font-medium ${
                        product.stock === 0 ? 'text-[#FF6B57]' : 'text-white'
                      }`}
                    >
                      {product.stock}
                    </span>{' '}
                    · {product.available ? 'Activo' : 'Oculto'}
                    {products.some((p) => p.slug === product.slug && p.shopifyVariantId) && (
                      <span className="text-[#7CE0A0] ml-1.5">· En Shopify</span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleProductAvailable(product)}
                    className="px-3 py-1.5 rounded-lg text-xs border border-white/20 text-white hover:border-white transition-colors"
                  >
                    {product.available ? 'Ocultar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    aria-label={`Editar "${product.name}"`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/20 text-white hover:border-white transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteProductId === product.id ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(product.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#D9381E] text-white"
                    >
                      Confirmar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProductId(product.id)}
                      aria-label={`Eliminar "${product.name}"`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/20 text-[#FF6B57] hover:border-[#FF6B57] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: ARTISTS */}
      {tab === 'artists' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <form
            onSubmit={handleSaveArtist}
            className="lg:col-span-5 rounded-2xl border border-white/10 p-6 space-y-4 bg-[#0E0E11]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">
                {editingArtistId ? 'Editar artista' : 'Nuevo artista'}
              </h2>
              {editingArtistId && (
                <button
                  type="button"
                  onClick={resetArtistForm}
                  className="text-xs text-white/60 underline hover:text-white"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="art-name" className="block text-xs font-medium text-white/80">
                Nombre del artista *
              </label>
              <input
                id="art-name"
                type="text"
                required
                value={aName}
                onChange={(e) => {
                  setAName(e.target.value);
                  if (!editingArtistId) setASlug(slugify(e.target.value));
                }}
                className={INPUT_CLS}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="art-slug" className="block text-xs font-medium text-white/80">
                Slug URL *
              </label>
              <input
                id="art-slug"
                type="text"
                required
                value={aSlug}
                onChange={(e) => setASlug(slugify(e.target.value))}
                className="w-full h-10 px-3.5 rounded-xl text-xs font-mono bg-[#141418] text-white border border-white/15 focus:outline-none focus:border-white/50"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="art-image" className="block text-xs font-medium text-white/80">
                Imagen (opcional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="art-image"
                  type="text"
                  value={aImage}
                  onChange={(e) => setAImage(e.target.value)}
                  placeholder="URL de imagen opcional"
                  className="flex-1 h-10 px-3.5 rounded-xl text-xs bg-[#141418] text-white placeholder:text-white/35 border border-white/15 focus:outline-none focus:border-white/50"
                />
                <label className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 border border-white/20 text-xs font-medium text-white cursor-pointer hover:border-white">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleImageUpload(file, 'artist');
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="art-desc" className="block text-xs font-medium text-white/80">
                Descripción (opcional)
              </label>
              <textarea
                id="art-desc"
                rows={3}
                value={aDescription}
                onChange={(e) => setADescription(e.target.value)}
                className={TEXTAREA_CLS}
              />
            </div>

            <button
              type="submit"
              disabled={savingArtist}
              className="w-full h-11 px-4 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors"
            >
              {savingArtist
                ? 'Guardando...'
                : editingArtistId
                ? 'Actualizar artista'
                : 'Añadir artista'}
            </button>
          </form>

          <div className="lg:col-span-7 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#0E0E11] overflow-hidden">
            {artists.map((artist) => (
              <div
                key={artist.id}
                className="p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white">{artist.name}</h3>
                  <p className="font-mono text-xs text-white/55">/posters/{artist.slug}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditArtist(artist)}
                    aria-label={`Editar "${artist.name}"`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/20 text-white hover:border-white"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteArtistId === artist.id ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteArtist(artist.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#D9381E] text-white"
                    >
                      Confirmar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteArtistId(artist.id)}
                      aria-label={`Eliminar "${artist.name}"`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/20 text-[#FF6B57] hover:border-[#FF6B57]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {loadingOrders ? (
            <div className="h-32 rounded-2xl bg-white/[0.06] animate-pulse" />
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0E0E11] p-12 text-center text-sm text-white/60">
              Todavía no se han registrado pedidos en Firestore.
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="rounded-2xl border border-white/10 p-5 bg-[#0E0E11] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <span className="font-num text-sm font-semibold text-white">
                      {order.orderNumber}
                    </span>
                    <p className="text-xs text-white/55 mt-0.5">
                      {order.customerName} ({order.customerEmail})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs text-white/60 flex items-center gap-1.5">
                      <span>Estado:</span>
                      <select
                        value={order.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            order.id,
                            e.target.value as OrderStatus,
                            order.paymentStatus
                          )
                        }
                        className="h-9 px-2.5 rounded-lg text-xs border border-white/15 bg-[#141418] text-white"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-[#111114] text-white">
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs text-white/60 flex items-center gap-1.5">
                      <span>Pago:</span>
                      <select
                        value={order.paymentStatus}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            order.id,
                            order.status,
                            e.target.value as PaymentStatus
                          )
                        }
                        className="h-9 px-2.5 rounded-lg text-xs border border-white/15 bg-[#141418] text-white"
                      >
                        {PAYMENT_STATUSES.map((ps) => (
                          <option key={ps} value={ps} className="bg-[#111114] text-white">
                            {ps}
                          </option>
                        ))}
                      </select>
                    </label>

                    <span className="font-num text-sm font-semibold text-white">
                      {formatEuro(order.total)}
                    </span>
                  </div>
                </div>

                {order.items && order.items.length > 0 && (
                  <ul className="space-y-1.5 text-sm">
                    {order.items.map((item, idx) => (
                      <li key={item.id || idx} className="flex justify-between">
                        <span className="text-white/90">
                          <span className="font-num text-xs text-white/55 mr-2">
                            {item.quantity}×
                          </span>
                          {item.productName} ({item.artistName})
                        </span>
                        <span className="font-num text-xs text-white/80">
                          {formatEuro(item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="text-xs text-white/55">
                  Envío: {order.shippingAddress.fullName}, {order.shippingAddress.line1},{' '}
                  {order.shippingAddress.postalCode} {order.shippingAddress.city},{' '}
                  {order.shippingAddress.country}
                  {order.shippingAddress.phone ? ` · Tel: ${order.shippingAddress.phone}` : ''}
                </p>
              </article>
            ))
          )}
        </div>
      )}
    </main>
  );
}
