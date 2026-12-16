import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatEuro, getPosterSizeOptions } from '../lib/storeUtils';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterDetailModalProps {
  product: Product | null;
  onClose: () => void;
}

export function PosterDetailModal({ product, onClose }: PosterDetailModalProps) {
  const { addToCart, cart } = useStore();
  const [selectedSizeId, setSelectedSizeId] = useState('sra3');
  const [quantity, setQuantity] = useState(1);

  const sizeOptions = useMemo(
    () => (product ? getPosterSizeOptions(product.price, product.size) : []),
    [product]
  );

  useEffect(() => {
    setSelectedSizeId('sra3');
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const selectedOption =
    sizeOptions.find((opt) => opt.id === selectedSizeId) || sizeOptions[0];
  const inCartForProduct = cart
    .filter((item) => item.productId === product.id)
    .reduce((sum, item) => sum + item.quantity, 0);
  const maxSelectable = Math.max(0, product.stock - inCartForProduct);
  const isSoldOut = !product.available || product.stock <= 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalles y compra de ${product.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <div
        className="fixed inset-0 bg-black/82 backdrop-blur-md"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-4xl rounded-2xl bg-[#0B0B0D] border border-white/12 text-[#F5F5F4] p-5 sm:p-8 shadow-[0_32px_90px_rgba(0,0,0,0.9)] grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-9 items-center max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal del póster"
          className="absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left: Physical Print Preview */}
        <div className="md:col-span-5 max-w-[320px] w-full mx-auto">
          <SRA3PosterFrame
            src={product.image}
            alt={`${product.name} — ${product.artistName}`}
            interactiveTilt={false}
            variant="wall-mounted"
            priority
          />
        </div>

        {/* Right: Complete Info, Size Selector & Add to Cart */}
        <div className="md:col-span-7 space-y-5 pt-1">
          <div className="space-y-1.5 pr-8">
            <p className="text-xs font-medium text-white/55">
              Colección {product.artistName} · By @javii.designs
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {product.name}
            </h2>
          </div>

          {product.description && (
            <p className="text-sm text-white/75 leading-relaxed">
              {product.description}
            </p>
          )}

          {/* Price & Availability */}
          <div className="flex items-baseline justify-between gap-4 border-y border-white/10 py-3.5">
            <span
              data-testid="modal-dynamic-price"
              className="font-num text-2xl font-semibold text-white"
            >
              {formatEuro(selectedOption.price * quantity)}
            </span>
            <span className="text-xs text-white/65">
              {isSoldOut ? 'Agotado' : 'Unidades limitadas'}
            </span>
          </div>

          {/* Dynamic Size Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70 font-medium">Tamaño de lámina</span>
              <span className="font-num text-white/55">{selectedOption.sizeValue}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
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

          {/* Paper & Print Specifications */}
          <dl className="grid grid-cols-2 gap-y-2 text-xs text-white/65 border-t border-white/10 pt-3.5">
            <dt>Papel</dt>
            <dd className="text-right text-white/90">
              Estucado mate de archivo · 300 g/m²
            </dd>
            <dt>Acabado</dt>
            <dd className="text-right text-white/90">Impresión fina sin reflejos</dd>
            <dt>Envío</dt>
            <dd className="text-right text-white/90">Tubo rígido protector</dd>
          </dl>

          {/* Quantity + Add to Cart */}
          <div className="pt-1 flex items-stretch gap-3">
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
                className="w-9 text-center font-num text-sm flex items-center justify-center text-white"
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
                  size: selectedOption.sizeValue,
                  price: selectedOption.price,
                });
                if (added) onClose();
              }}
              className="flex-1 h-11 px-5 rounded-xl bg-white text-[#0A0A0A] hover:bg-white/90 disabled:bg-white/15 disabled:text-white/40 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {isSoldOut
                ? 'Agotado'
                : maxSelectable <= 0
                ? 'Máximo en cesta'
                : `Añadir al carrito · ${formatEuro(selectedOption.price * quantity)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
