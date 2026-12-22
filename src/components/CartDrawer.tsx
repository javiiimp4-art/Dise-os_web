import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatEuro, FREE_SHIPPING_THRESHOLD_EUR } from '../lib/storeUtils';
import { SRA3PosterFrame } from './SRA3PosterFrame';

export function CartDrawer() {
  const {
    cart,
    cartTotals,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
  } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCartOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Cesta de compra"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px] transition-opacity"
        onClick={() => setIsCartOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-md bg-[#0B0B0D] text-[#F5F5F4] h-full flex flex-col border-l border-white/10 shadow-2xl">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              Cesta ({cartTotals.itemCount})
            </h2>
            <p className="text-xs text-white/60 mt-0.5">
              {cartTotals.qualifiesForBulkDiscount
                ? `20% de descuento aplicado · Ahorras ${formatEuro(cartTotals.discountAmount)}.`
                : cartTotals.itemCount === 1
                ? 'Añade 1 póster más para activar un 20% de descuento.'
                : '20% de descuento al pedir 2 o más pósters.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Cerrar cesta"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-white/10">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <p className="text-sm text-white/60">Tu cesta está vacía.</p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/posters');
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
              >
                Explorar pósters
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.productId}::${item.size}`}
                className="py-5 first:pt-0 flex gap-4"
              >
                <div className="w-20 shrink-0">
                  <SRA3PosterFrame
                    src={item.image}
                    alt={item.name}
                    interactiveTilt={false}
                    variant="wall-mounted"
                    compact
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white leading-snug truncate">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.size)}
                        aria-label={`Eliminar "${item.name}" de la cesta`}
                        className="w-8 h-8 -mr-1.5 -mt-1 flex items-center justify-center text-white/50 hover:text-[#ff6b52] transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-white/60 mt-0.5">
                      {item.artistName} · {item.size}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.03] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.quantity - 1, item.size)
                        }
                        aria-label={`Reducir cantidad de "${item.name}"`}
                        className="w-9 h-9 flex items-center justify-center text-white hover:bg-white/10 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className="w-9 text-center font-num text-xs text-white"
                        aria-label="Cantidad"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.quantity + 1, item.size)
                        }
                        disabled={item.quantity >= item.stock}
                        aria-label={`Aumentar cantidad de "${item.name}"`}
                        className="w-9 h-9 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="font-num text-sm font-semibold text-white">
                      {formatEuro(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Totals */}
        {cart.length > 0 && (
          <div className="px-6 py-5 border-t border-white/10 bg-[#121216] space-y-4">
            {!cartTotals.qualifiesForBulkDiscount && (
              <p
                data-testid="cart-discount-hint"
                className="text-xs text-white/80 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2"
              >
                Añade {cartTotals.bulkDiscountRemainingQty}{' '}
                {cartTotals.bulkDiscountRemainingQty === 1 ? 'póster más' : 'pósters más'} y obtén un{' '}
                <strong className="text-white">20% de descuento</strong> automático.
              </p>
            )}
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-white/60">
                <span>Subtotal</span>
                <span className="font-num text-white">
                  {formatEuro(cartTotals.subtotal)}
                </span>
              </div>
              {cartTotals.qualifiesForBulkDiscount && (
                <div
                  data-testid="cart-discount-row"
                  className="flex items-center justify-between text-[#7CE0A0]"
                >
                  <span>Descuento 2+ pósters (-20%)</span>
                  <span className="font-num font-medium">
                    -{formatEuro(cartTotals.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-white/60">
                <span>
                  {cartTotals.freeShippingRemaining === 0
                    ? 'Envío protegido (Gratis)'
                    : `Envío (gratis desde ${formatEuro(FREE_SHIPPING_THRESHOLD_EUR)})`}
                </span>
                <span className="font-num text-white">
                  {cartTotals.shippingCost === 0 ? 'Gratis' : formatEuro(cartTotals.shippingCost)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/10 font-semibold text-base text-white">
                <span>Total estimado</span>
                <span data-testid="cart-total-amount" className="font-num">
                  {formatEuro(cartTotals.total)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/checkout');
                }}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
              >
                Proceder al pago
              </button>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-white border border-white/15 bg-transparent hover:border-white/40 transition-colors"
              >
                Continuar comprando
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
