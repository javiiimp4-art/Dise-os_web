import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { PosterCard } from '../components/PosterCard';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { formatEuro } from '../lib/storeUtils';

export function ProductDetailPage() {
  const { productSlug, artistSlug } = useParams<{
    productSlug: string;
    artistSlug?: string;
  }>();
  const { products, catalogLoading, addToCart, cart } = useStore();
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

  useEffect(() => {
    setQuantity(1);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [productSlug]);

  usePageMeta({
    title: product
      ? `${product.name} — ${product.artistName} | Javii.desings`
      : 'Póster no encontrado | Javii.desings',
    description:
      product?.description ||
      'Póster artístico en formato SRA3 impreso en papel de archivo.',
  });

  if (catalogLoading && !product) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
          <div className="lg:col-span-6 aspect-[32/45] rounded-2xl bg-[#F4F4F2]" />
          <div className="lg:col-span-6 space-y-5">
            <div className="h-4 w-32 rounded-lg bg-[#F4F4F2]" />
            <div className="h-10 w-3/4 rounded-xl bg-[#F4F4F2]" />
            <div className="h-6 w-24 rounded-lg bg-[#F4F4F2]" />
            <div className="h-28 w-full rounded-xl bg-[#F4F4F2]" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#111111]">
          Póster no encontrado
        </h1>
        <p className="text-sm text-[#666664]">
          Es posible que este póster haya sido retirado o ya no esté disponible.
        </p>
        <div className="pt-2">
          <Link
            to="/posters"
            className="inline-block rounded-xl px-5 py-2.5 text-sm font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
          >
            Volver al catálogo
          </Link>
        </div>
      </main>
    );
  }

  const inCartQty = cart.find((item) => item.productId === product.id)?.quantity ?? 0;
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
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Ruta de navegación" className="mb-8 flex items-center gap-2 text-xs text-[#666664]">
        <Link
          to="/posters"
          className="inline-flex items-center gap-1.5 hover:text-[#111111] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Tienda</span>
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={`/posters/${product.artistSlug}`}
          className="hover:text-[#111111] transition-colors"
        >
          {product.artistName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#111111] truncate">{product.name}</span>
      </nav>

      {/* Main PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Left: SRA3 Framed Artwork */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="max-w-[490px] mx-auto">
            <SRA3PosterFrame
              src={product.image}
              alt={`${product.name} — ${product.artistName}`}
              priority
            />
            <p className="mt-3 text-xs text-[#666664] flex items-center justify-between">
              <span>Presentación exacta sobre lámina SRA3 (320 × 450 mm)</span>
              <span className="font-mono tabular-nums">Sin recorte</span>
            </p>
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2 border-b border-black/10 pb-6">
            <Link
              to={`/posters/${product.artistSlug}`}
              className="text-xs font-semibold uppercase tracking-wider text-[#666664] hover:text-[#111111] transition-colors"
            >
              {product.artistName}
            </Link>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#111111] leading-tight [text-wrap:balance]">
              {product.name}
            </h1>
            <div className="pt-2 flex items-baseline justify-between gap-4">
              <span className="font-mono text-2xl font-medium tabular-nums text-[#111111]">
                {formatEuro(product.price)}
              </span>
              <span className="text-xs font-medium">
                {isSoldOut ? (
                  <span className="text-[#D9381E]">Agotado</span>
                ) : (
                  <span className="text-[#111111]">
                    En stock · <span className="font-mono tabular-nums">{product.stock}</span> uds.
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Specifications */}
          <dl className="grid grid-cols-2 gap-y-3 text-sm border-b border-black/10 pb-6">
            <dt className="text-[#666664]">Tamaño</dt>
            <dd className="font-mono text-xs sm:text-sm text-[#111111] text-right">
              {product.size}
            </dd>
            <dt className="text-[#666664]">Categoría</dt>
            <dd className="text-[#111111] text-right">
              {product.category || 'Diseño Gráfico'}
            </dd>
            <dt className="text-[#666664]">Envío</dt>
            <dd className="text-[#111111] text-right">Tubo rígido protector</dd>
          </dl>

          {/* Quantity + Add to Cart */}
          <div className="space-y-3">
            <div className="flex items-stretch gap-3">
              <div className="inline-flex items-center rounded-xl border border-black/15 overflow-hidden bg-white">
                <button
                  type="button"
                  disabled={isSoldOut || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Reducir cantidad"
                  className="w-11 h-12 flex items-center justify-center text-[#111111] hover:bg-black/5 disabled:opacity-35 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span
                  data-testid="pdp-quantity"
                  className="w-11 text-center font-mono text-sm tabular-nums flex items-center justify-center"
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
                  className="w-11 h-12 flex items-center justify-center text-[#111111] hover:bg-black/5 disabled:opacity-35 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSoldOut || maxSelectable <= 0}
                onClick={() => addToCart(product, quantity)}
                className="flex-1 h-12 px-6 rounded-xl text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] disabled:bg-[#F4F4F2] disabled:text-[#888885] disabled:cursor-not-allowed transition-colors"
              >
                {isSoldOut
                  ? 'Agotado'
                  : maxSelectable <= 0
                  ? 'Máximo en cesta alcanzado'
                  : 'Añadir a la cesta'}
              </button>
            </div>
            {inCartQty > 0 && (
              <p className="text-xs text-[#666664]">
                Ya tienes {inCartQty} {inCartQty === 1 ? 'unidad' : 'unidades'} de este póster en tu cesta.
              </p>
            )}
          </div>

          {/* Description */}
          {product.description && (
            <div className="pt-4 border-t border-black/10 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#111111]">
                Sobre esta obra
              </h2>
              <p className="text-sm text-[#444442] leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </div>
          )}

          {/* Unboxed typographic tags */}
          {product.tags && product.tags.length > 0 && (
            <div className="pt-2 text-xs text-[#666664] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[#111111] font-medium">Etiquetas:</span>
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
        <section className="mt-20 pt-12 border-t border-black/10">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111111]">
              Más láminas de la colección
            </h2>
            <Link
              to="/posters"
              className="text-xs font-medium text-[#111111] underline underline-offset-4"
            >
              Ver todo
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {related.map((item) => (
              <PosterCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
