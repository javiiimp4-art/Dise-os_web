import React, { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  calculateBulkDiscount,
  formatEuro,
  getPosterCreatorHandle,
  STANDARD_POSTER_SIZE,
} from '../lib/storeUtils';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterDetailModalProps {
  product: Product | null;
  onClose: () => void;
}

export function PosterDetailModal({ product, onClose }: PosterDetailModalProps) {
  const { addToCart, cart } = useStore();
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [product, onClose]);

  if (!product) return null;

  const creatorHandle = getPosterCreatorHandle(product);
  const inCartForProduct = cart
    .filter((item) => item.productId === product.id)
    .reduce((sum, item) => sum + item.quantity, 0);
  const maxSelectable = Math.max(0, product.stock - inCartForProduct);
  const isSoldOut = !product.available || product.stock <= 0;
  const pricePreview = calculateBulkDiscount(product.price, quantity);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalles y compra de ${product.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6"
    >
      <div
        className="fixed inset-0 bg-black/82 backdrop-blur-md"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-4xl max-h-[calc(100dvh-1.25rem)] sm:max-h-[92dvh] rounded-2xl bg-[#0B0B0D] border border-white/15 text-[#F5F5F4] shadow-[0_32px_90px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden">
        {/* Mobile Pinned Header with Always-Visible Close Button */}
        <div className="md:hidden flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10 bg-[#0B0B0D] shrink-0">
          <span className="text-xs font-medium text-white/70 truncate">
            Colección {product.artistName} · Artista: {creatorHandle}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal del póster"
            className="w-9 h-9 rounded-full bg-white/12 border border-white/25 text-white hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="hidden md:flex absolute top-4 right-4 z-30 w-10 h-10 rounded-full bg-white/10 border border-white/20 items-center justify-center text-white hover:bg-white/20 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 md:p-8 flex flex-col justify-between gap-2.5 md:grid md:grid-cols-12 md:gap-9 md:items-center">
          {/* Left: Physical Print Preview */}
          <div className="w-[min(45vw,24dvh)] md:w-full md:max-w-[320px] md:col-span-5 mx-auto shrink-0">
            <SRA3PosterFrame
              src={product.image}
              alt={`${product.name} — ${product.artistName}`}
              interactiveTilt={false}
              variant="wall-mounted"
              priority
            />
          </div>

          {/* Right: Clean Title, Price, Fixed 32×45 cm Specs & Add to Cart */}
          <div className="md:col-span-7 space-y-2 md:space-y-5 min-w-0">
            <div className="space-y-1 md:space-y-1.5 md:pr-10">
              <p className="hidden md:block text-xs font-medium text-white/55">
                Colección {product.artistName} · Artista: {creatorHandle}
              </p>
              <h2 className="font-display text-lg sm:text-3xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
                {product.name}
              </h2>
            </div>

            {/* Price & Availability */}
            <div className="border-y border-white/10 py-2 md:py-4 space-y-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span
                    data-testid="modal-dynamic-price"
                    className="font-num text-xl md:text-2xl font-semibold text-white"
                  >
                    {formatEuro(pricePreview.discountedSubtotal)}
                  </span>
                  {pricePreview.qualifies && (
                    <>
                      <span className="font-num text-xs md:text-sm text-white/45 line-through">
                        {formatEuro(pricePreview.originalSubtotal)}
                      </span>
                      <span className="text-[11px] font-semibold text-[#7CE0A0]">
                        -20% aplicado
                      </span>
                    </>
                  )}
                </div>
                <span className="text-xs text-white/65 shrink-0">
                  {isSoldOut ? 'Agotado' : 'Unidades limitadas'}
                </span>
              </div>
              <p
                data-testid="modal-discount-notice"
                className="text-[11px] md:text-xs text-white/70"
              >
                {pricePreview.qualifies
                  ? `Ahorras ${formatEuro(pricePreview.discountAmount)} con el 20% de descuento por pedir 2+ pósters.`
                  : '20% de descuento automático al pedir 2 o más pósters.'}
              </p>
            </div>

            {/* Fixed Format & Specifications */}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 md:gap-y-2.5 text-xs md:text-sm text-white/65">
              <dt>Artista</dt>
              <dd className="text-right text-white font-medium">
                {creatorHandle}
              </dd>
              <dt>Tamaño único</dt>
              <dd className="text-right font-num text-white font-medium">
                {STANDARD_POSTER_SIZE}
              </dd>
              <dt>Papel</dt>
              <dd className="text-right text-white/90">
                Estucado mate · 300 g/m²
              </dd>
              <dt>Acabado</dt>
              <dd className="text-right text-white/90">Impresión sin reflejos</dd>
              <dt>Envío</dt>
              <dd className="text-right text-white/90">Tubo rígido protector</dd>
            </dl>

            {/* Quantity + Add to Cart */}
            <div className="pt-2 border-t border-white/10 flex items-stretch gap-2.5 md:gap-3">
              <div className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.03] overflow-hidden shrink-0">
                <button
                  type="button"
                  disabled={isSoldOut || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Reducir cantidad"
                  className="w-10 h-11 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="modal-quantity"
                  className="w-8 md:w-9 text-center font-num text-sm flex items-center justify-center text-white"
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
                  className="w-10 h-11 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSoldOut || maxSelectable <= 0}
                onClick={() => {
                  const added = addToCart(product, quantity, {
                    size: STANDARD_POSTER_SIZE,
                    price: product.price,
                  });
                  if (added) onClose();
                }}
                className="flex-1 h-11 px-4 md:px-5 rounded-xl bg-white text-[#0A0A0A] hover:bg-white/90 disabled:bg-white/15 disabled:text-white/40 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {isSoldOut
                  ? 'Agotado'
                  : maxSelectable <= 0
                  ? 'Máximo en cesta'
                  : `Añadir al carrito · ${formatEuro(pricePreview.discountedSubtotal)}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
