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
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePageMeta } from '../lib/seo';
import { formatEuro, slugify } from '../lib/storeUtils';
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
    title: 'Administración — Javii.desings',
    description: 'Gestión de productos, artistas, inventario, imágenes y pedidos.',
  });

  const [tab, setTab] = useState<AdminTab>('products');
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [envStatus, setEnvStatus] = useState<{
    stripeConfigured: boolean;
    webhookConfigured: boolean;
    blobConfigured: boolean;
  } | null>(null);

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pSlug, setPSlug] = useState('');
  const [pArtistId, setPArtistId] = useState('');
  const [pCategory, setPCategory] = useState('Diseño Gráfico');
  const [pTags, setPTags] = useState('sra3, edición limitada');
  const [pPrice, setPPrice] = useState('10');
  const [pSize, setPSize] = useState('SRA3 (32 × 45 cm)');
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
    setPCategory('Diseño Gráfico');
    setPTags('sra3');
    setPPrice('10');
    setPSize('SRA3 (32 × 45 cm)');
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
      const path = `products/${id}`;
      if (editingProductId) {
        await updateDoc(doc(db, 'products', id), {
          name: pName.trim(),
          slug: cleanSlug,
          artistId: selectedArtist.id,
          artistName: selectedArtist.name,
          artistSlug: selectedArtist.slug,
          category: pCategory.trim() || 'Diseño Gráfico',
          tags,
          description: pDescription.trim(),
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          image: pImage.trim(),
          size: pSize.trim() || 'SRA3 (32 × 45 cm)',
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
          category: pCategory.trim() || 'Diseño Gráfico',
          tags,
          description: pDescription.trim(),
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          image: pImage.trim(),
          size: pSize.trim() || 'SRA3 (32 × 45 cm)',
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

  if (!authReady) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <div className="h-48 rounded-2xl bg-[#F7F7F5] animate-pulse" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-[540px] mx-auto px-4 sm:px-6 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-semibold text-[#111111]">
          Panel de administración
        </h1>
        <p className="text-sm text-[#666664]">
          Inicia sesión con tu cuenta de administrador para gestionar pósters, artistas, inventario y pedidos.
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-6 py-3 rounded-xl text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
          >
            Entrar con Google
          </button>
          <Link
            to="/cuenta"
            className="px-6 py-3 rounded-xl text-sm font-medium border border-black/15 hover:border-black transition-colors"
          >
            Ir a Mi cuenta
          </Link>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-[560px] mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#111111]">
          Acceso restringido
        </h1>
        <p className="text-sm text-[#666664]">
          Tu cuenta ({user.email}) no tiene permisos de administración.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-block rounded-xl px-5 py-2.5 text-sm font-medium bg-[#111111] text-white"
          >
            Volver a la tienda
          </Link>
        </div>
      </main>
    );
  }

  const displayProducts = isSeedPreview ? products : adminProducts;

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-12 space-y-8">
      {/* Header */}
      <div className="border-b border-black/10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111111]">
            Administración
          </h1>
          <p className="text-sm text-[#666664] mt-1">
            Gestiona pósters SRA3, artistas dinámicos, inventario y pedidos.
          </p>
        </div>

        {envStatus && (
          <div className="text-xs text-[#666664] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Stripe: <strong className="text-[#111111]">{envStatus.stripeConfigured ? 'Activo' : 'Sin STRIPE_SECRET_KEY'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Almacenamiento: <strong className="text-[#111111]">{envStatus.blobConfigured ? 'Vercel Blob' : 'Local (/uploads)'}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Seed Banner if Firestore not yet initialized */}
      {isSeedPreview && (
        <div className="rounded-2xl border border-black/15 bg-[#F7F7F5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#111111]">
              Base de datos lista para inicializar
            </p>
            <p className="text-xs text-[#666664] mt-0.5">
              Guarda los artistas iniciales (La Pantera, Yung Beef, Jay Wheeler, Clarent, Beny Jr) y tus pósters base en Firestore para editarlos libremente.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void seedInitialCatalog().then(() => loadAdminData())}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] whitespace-nowrap shrink-0"
          >
            Inicializar catálogo en Firestore
          </button>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-black/10 bg-[#F7F7F5] px-4 py-3 text-sm text-[#111111] flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs text-[#666664] hover:text-[#111111]"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-black/10">
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'products'
              ? 'border-[#111111] text-[#111111]'
              : 'border-transparent text-[#666664] hover:text-[#111111]'
          }`}
        >
          Productos ({displayProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('artists')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'artists'
              ? 'border-[#111111] text-[#111111]'
              : 'border-transparent text-[#666664] hover:text-[#111111]'
          }`}
        >
          Artistas ({artists.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            tab === 'orders'
              ? 'border-[#111111] text-[#111111]'
              : 'border-transparent text-[#666664] hover:text-[#111111]'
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
            className="lg:col-span-5 rounded-2xl border border-black/10 p-6 space-y-4 bg-white"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                {editingProductId ? 'Editar póster' : 'Nuevo póster'}
              </h2>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs text-[#666664] underline"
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
                  compact
                />
              </div>
              <div className="col-span-2 space-y-2.5">
                <label className="block text-xs font-medium text-[#111111]">
                  Imagen del póster *
                </label>
                <label className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 border border-black/15 text-xs font-medium cursor-pointer hover:border-[#111111] transition-colors">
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
                  className="w-full h-9 px-3 rounded-xl text-xs border border-black/15 focus:outline-none focus:border-[#111111]"
                />
                <p className="text-[11px] text-[#666664]">
                  Se presentará intacta en formato SRA3 sobre fondo blanco sin recorte.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-name" className="block text-xs font-medium text-[#111111]">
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
                className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-slug" className="block text-xs font-medium text-[#111111]">
                  Slug URL *
                </label>
                <input
                  id="prod-slug"
                  type="text"
                  required
                  value={pSlug}
                  onChange={(e) => setPSlug(slugify(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl text-xs font-mono border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-artist" className="block text-xs font-medium text-[#111111]">
                  Artista *
                </label>
                <select
                  id="prod-artist"
                  required
                  value={pArtistId}
                  onChange={(e) => setPArtistId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm border border-black/15 bg-white focus:outline-none focus:border-[#111111]"
                >
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-price" className="block text-xs font-medium text-[#111111]">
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
                  className="w-full h-10 px-3 rounded-xl text-sm font-mono border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-stock" className="block text-xs font-medium text-[#111111]">
                  Stock *
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  required
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-sm font-mono border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-size" className="block text-xs font-medium text-[#111111]">
                  Tamaño *
                </label>
                <input
                  id="prod-size"
                  type="text"
                  required
                  value={pSize}
                  onChange={(e) => setPSize(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-xs border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-category" className="block text-xs font-medium text-[#111111]">
                  Categoría
                </label>
                <input
                  id="prod-category"
                  type="text"
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prod-tags" className="block text-xs font-medium text-[#111111]">
                  Tags (separados por coma)
                </label>
                <input
                  id="prod-tags"
                  type="text"
                  value={pTags}
                  onChange={(e) => setPTags(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-desc" className="block text-xs font-medium text-[#111111]">
                Descripción
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={pDescription}
                onChange={(e) => setPDescription(e.target.value)}
                className="w-full p-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#111111] cursor-pointer">
              <input
                type="checkbox"
                checked={pAvailable}
                onChange={(e) => setPAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#111111] rounded"
              />
              <span>Producto activo y visible en la tienda</span>
            </label>

            <button
              type="submit"
              disabled={savingProduct || uploadingImage}
              className="w-full h-11 px-4 rounded-xl bg-[#111111] text-white text-sm font-semibold hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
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
                className="rounded-2xl border border-black/10 p-4 flex items-center gap-4 bg-white"
              >
                <div className="w-14 shrink-0">
                  <SRA3PosterFrame
                    src={product.image}
                    alt={product.name}
                    interactiveTilt={false}
                    compact
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111111] truncate">
                      {product.name}
                    </h3>
                    <span className="font-mono text-sm tabular-nums text-[#111111] shrink-0">
                      {formatEuro(product.price)}
                    </span>
                  </div>
                  <p className="text-xs text-[#666664] mt-0.5">
                    {product.artistName} · Stock:{' '}
                    <span
                      className={`font-mono font-medium ${
                        product.stock === 0 ? 'text-[#D9381E]' : 'text-[#111111]'
                      }`}
                    >
                      {product.stock}
                    </span>{' '}
                    · {product.available ? 'Activo' : 'Oculto'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleProductAvailable(product)}
                    className="px-3 py-1.5 rounded-lg text-xs border border-black/15 hover:border-black transition-colors"
                  >
                    {product.available ? 'Ocultar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    aria-label={`Editar "${product.name}"`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center border border-black/15 hover:border-black transition-colors"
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
                      className="w-9 h-9 rounded-lg flex items-center justify-center border border-black/15 text-[#D9381E] hover:border-[#D9381E] transition-colors"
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
            className="lg:col-span-5 rounded-2xl border border-black/10 p-6 space-y-4 bg-white"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                {editingArtistId ? 'Editar artista' : 'Nuevo artista'}
              </h2>
              {editingArtistId && (
                <button
                  type="button"
                  onClick={resetArtistForm}
                  className="text-xs text-[#666664] underline"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="art-name" className="block text-xs font-medium text-[#111111]">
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
                className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="art-slug" className="block text-xs font-medium text-[#111111]">
                Slug URL *
              </label>
              <input
                id="art-slug"
                type="text"
                required
                value={aSlug}
                onChange={(e) => setASlug(slugify(e.target.value))}
                className="w-full h-10 px-3.5 rounded-xl text-xs font-mono border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="art-image" className="block text-xs font-medium text-[#111111]">
                Imagen (opcional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="art-image"
                  type="text"
                  value={aImage}
                  onChange={(e) => setAImage(e.target.value)}
                  placeholder="URL de imagen opcional"
                  className="flex-1 h-10 px-3.5 rounded-xl text-xs border border-black/15 focus:outline-none focus:border-[#111111]"
                />
                <label className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 border border-black/15 text-xs font-medium cursor-pointer hover:border-[#111111]">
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
              <label htmlFor="art-desc" className="block text-xs font-medium text-[#111111]">
                Descripción (opcional)
              </label>
              <textarea
                id="art-desc"
                rows={3}
                value={aDescription}
                onChange={(e) => setADescription(e.target.value)}
                className="w-full p-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <button
              type="submit"
              disabled={savingArtist}
              className="w-full h-11 px-4 rounded-xl bg-[#111111] text-white text-sm font-semibold hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors"
            >
              {savingArtist
                ? 'Guardando...'
                : editingArtistId
                ? 'Actualizar artista'
                : 'Añadir artista'}
            </button>
          </form>

          <div className="lg:col-span-7 divide-y divide-black/10 rounded-2xl border border-black/10 bg-white overflow-hidden">
            {artists.map((artist) => (
              <div
                key={artist.id}
                className="p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#111111]">{artist.name}</h3>
                  <p className="font-mono text-xs text-[#666664]">/posters/{artist.slug}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditArtist(artist)}
                    aria-label={`Editar "${artist.name}"`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center border border-black/15 hover:border-black"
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
                      className="w-9 h-9 rounded-lg flex items-center justify-center border border-black/15 text-[#D9381E] hover:border-[#D9381E]"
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
            <div className="h-32 rounded-2xl bg-[#F7F7F5] animate-pulse" />
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-[#F7F7F5] p-12 text-center text-sm text-[#666664]">
              Todavía no se han registrado pedidos en Firestore.
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="rounded-2xl border border-black/10 p-5 bg-white space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
                  <div>
                    <span className="font-mono text-sm font-semibold text-[#111111]">
                      {order.orderNumber}
                    </span>
                    <p className="text-xs text-[#666664] mt-0.5">
                      {order.customerName} ({order.customerEmail})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs text-[#666664] flex items-center gap-1.5">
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
                        className="h-9 px-2.5 rounded-lg text-xs border border-black/15 bg-white text-[#111111]"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs text-[#666664] flex items-center gap-1.5">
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
                        className="h-9 px-2.5 rounded-lg text-xs border border-black/15 bg-white text-[#111111]"
                      >
                        {PAYMENT_STATUSES.map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </label>

                    <span className="font-mono text-sm font-semibold tabular-nums text-[#111111]">
                      {formatEuro(order.total)}
                    </span>
                  </div>
                </div>

                {order.items && order.items.length > 0 && (
                  <ul className="space-y-1.5 text-sm">
                    {order.items.map((item, idx) => (
                      <li key={item.id || idx} className="flex justify-between">
                        <span>
                          <span className="font-mono text-xs text-[#666664] mr-2">
                            {item.quantity}×
                          </span>
                          {item.productName} ({item.artistName})
                        </span>
                        <span className="font-mono text-xs tabular-nums">
                          {formatEuro(item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="text-xs text-[#666664]">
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
