import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { PosterCard } from '../components/PosterCard';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { formatEuro, getPosterSizeOptions } from '../lib/storeUtils';

export function ProductDetailPage() {
  const { productSlug, artistSlug } = useParams<{
    productSlug: string;
    artistSlug?: string;
  }>();
  const { products, catalogLoading, addToCart, cart } = useStore();
  const [selectedSizeId, setSelectedSizeId] = useState('sra3');
  const [quantity, setQuantity] = useState(1);

  const product = useMemo(() => {
    return (
      products.find(
        (p) =>
          p.slug === productSlug &&
          (!artistSlug || p.artistSlug === artistSlug)
      ) || products.find((p) => p.slug === productSlug)
    );
  }, [products, productSlug, artistSlug]);

  const sizeOptions = useMemo(
    () => (product ? getPosterSizeOptions(product.price, product.size) : []),
    [product]
  );

  useEffect(() => {
    setSelectedSizeId('sra3');
    setQuantity(1);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [productSlug]);

  usePageMeta({
    title: product
      ? `${product.name} — ${product.artistName} | @javii.designs`
      : 'Póster no encontrado | @javii.designs',
    description:
      product?.description ||
      'Póster artístico en formato SRA3 impreso en papel de archivo.',
  });

  if (catalogLoading && !product) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
          <div className="lg:col-span-6 aspect-[32/45] rounded-2xl bg-white/[0.06]" />
          <div className="lg:col-span-6 space-y-5">
            <div className="h-4 w-32 rounded-lg bg-white/[0.06]" />
            <div className="h-10 w-3/4 rounded-xl bg-white/[0.06]" />
            <div className="h-6 w-24 rounded-lg bg-white/[0.06]" />
            <div className="h-28 w-full rounded-xl bg-white/[0.06]" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-28 pb-24 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-white">
          Póster no encontrado
        </h1>
        <p className="text-sm text-white/60">
          Es posible que este póster haya sido retirado o ya no esté disponible.
        </p>
        <div className="pt-2">
          <Link
            to="/posters"
            className="inline-block rounded-xl px-5 py-2.5 text-sm font-medium bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
          >
            Volver al catálogo
          </Link>
        </div>
      </main>
    );
  }

  const selectedOption =
    sizeOptions.find((opt) => opt.id === selectedSizeId) || sizeOptions[0];
  const inCartQty = cart
    .filter((item) => item.productId === product.id)
    .reduce((sum, item) => sum + item.quantity, 0);
  const maxSelectable = Math.max(0, product.stock - inCartQty);
  const isSoldOut = !product.available || product.stock <= 0;

  const related = products
    .filter((p) => p.available && p.id !== product.id)
    .sort((a, b) =>
      a.artistSlug === product.artistSlug && b.artistSlug !== product.artistSlug
        ? -1
        : 1
    )
    .slice(0, 3);

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-16 sm:pb-20 text-[#F5F5F4]">
      {/* Breadcrumb */}
      <nav aria-label="Ruta de navegación" className="mb-8 flex items-center gap-2 text-xs text-white/55">
        <Link
          to="/posters"
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Tienda</span>
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={`/posters/${product.artistSlug}`}
          className="hover:text-white transition-colors"
        >
          {product.artistName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-white truncate">{product.name}</span>
      </nav>

      {/* Main PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Left: Physical Artwork */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="max-w-[490px] mx-auto">
            <SRA3PosterFrame
              src={product.image}
              alt={`${product.name} — ${product.artistName}`}
              variant="wall-mounted"
              interactiveTilt={false}
              priority
            />
            <p className="mt-4 text-xs text-white/55 flex items-center justify-between">
              <span>Estucado mate de archivo · 300 g/m²</span>
              <span className="font-num">Sin recorte</span>
            </p>
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2 border-b border-white/10 pb-6">
            <Link
              to={`/posters/${product.artistSlug}`}
              className="text-xs font-semibold uppercase tracking-wider text-white/60 hover:text-white transition-colors"
            >
              {product.artistName}
            </Link>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
              {product.name}
            </h1>
            <p className="text-sm font-medium text-white/60">
              By @javii.designs
            </p>
            {product.description && (
              <p className="pt-2 text-sm text-white/75 leading-relaxed">
                {product.description}
              </p>
            )}
            <div className="pt-3 flex items-baseline justify-between gap-4">
              <span className="font-num text-2xl font-semibold text-white">
                {formatEuro(selectedOption.price * quantity)}
              </span>
              <span className="text-xs font-medium">
                {isSoldOut ? (
                  <span className="text-[#FF6B57]">Agotado</span>
                ) : (
                  <span className="text-white/80">Unidades limitadas</span>
                )}
              </span>
            </div>
          </div>

          {/* Dynamic Size Selector */}
          <div className="space-y-2.5 border-b border-white/10 pb-6">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70 font-medium">Tamaño de lámina</span>
              <span className="font-num text-white/55">{selectedOption.sizeValue}</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {sizeOptions.map((option) => {
                const isSelected = option.id === selectedOption.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSelectedSizeId(option.id)}
                    aria-pressed={isSelected}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-white bg-white text-[#0A0A0A]'
                        : 'border-white/15 bg-white/[0.03] text-white hover:border-white/40'
                    }`}
                  >
                    <span className="block text-xs font-semibold whitespace-nowrap">
                      {option.label}
                    </span>
                    <span
                      className={`block font-num text-[11px] mt-0.5 whitespace-nowrap ${
                        isSelected ? 'text-[#0A0A0A]/75' : 'text-white/60'
                      }`}
                    >
                      {option.dimensions} · {formatEuro(option.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Specifications */}
          <dl className="grid grid-cols-2 gap-y-3 text-sm border-b border-white/10 pb-6">
            <dt className="text-white/55">Tamaño</dt>
            <dd className="font-num text-xs sm:text-sm text-white text-right">
              {selectedOption.sizeValue}
            </dd>
            <dt className="text-white/55">Categoría</dt>
            <dd className="text-white text-right">
              Colección {product.artistName}
            </dd>
            <dt className="text-white/55">Papel</dt>
            <dd className="text-white text-right">Estucado mate · 300 g/m²</dd>
            <dt className="text-white/55">Envío</dt>
            <dd className="text-white text-right">Tubo rígido protector</dd>
          </dl>

          {/* Quantity + Add to Cart */}
          <div className="space-y-3">
            <div className="flex items-stretch gap-3">
              <div className="inline-flex items-center rounded-xl border border-white/15 overflow-hidden bg-white/[0.03]">
                <button
                  type="button"
                  disabled={isSoldOut || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Reducir cantidad"
                  className="w-11 h-12 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span
                  data-testid="pdp-quantity"
                  className="w-11 text-center font-num text-sm flex items-center justify-center text-white"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={isSoldOut || quantity >= maxSelectable}
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, maxSelectable), q + 1))
                  }
                  aria-label="Aumentar cantidad"
                  className="w-11 h-12 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSoldOut || maxSelectable <= 0}
                onClick={() =>
                  addToCart(product, quantity, {
                    size: selectedOption.sizeValue,
                    price: selectedOption.price,
                  })
                }
                className="flex-1 h-12 px-6 rounded-xl text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 disabled:bg-white/15 disabled:text-white/40 disabled:cursor-not-allowed transition-colors"
              >
                {isSoldOut
                  ? 'Agotado'
                  : maxSelectable <= 0
                  ? 'Máximo en cesta alcanzado'
                  : `Añadir al carrito · ${formatEuro(selectedOption.price * quantity)}`}
              </button>
            </div>
            {inCartQty > 0 && (
              <p className="text-xs text-white/60">
                Ya tienes {inCartQty} {inCartQty === 1 ? 'unidad' : 'unidades'} de este póster en tu cesta.
              </p>
            )}
          </div>

          {/* Unboxed typographic tags */}
          {product.tags && product.tags.length > 0 && (
            <div className="pt-2 text-xs text-white/55 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-white font-medium">Etiquetas:</span>
              {product.tags.map((tag, i) => (
                <React.Fragment key={tag}>
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{tag}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Related Posters */}
      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-white/10">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Más láminas de la colección
            </h2>
            <Link
              to="/posters"
              className="text-xs font-medium text-white underline underline-offset-4 hover:text-white/75"
            >
              Ver todo
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-12">
            {related.map((item) => (
              <PosterCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
