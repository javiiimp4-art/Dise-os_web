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
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px] transition-opacity"
        onClick={() => setIsCartOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-black/10 shadow-2xl">
        {/* Header */}
        <div className="px-6 py-5 border-b border-black/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#111111]">
              Cesta ({cartTotals.itemCount})
            </h2>
            <p className="text-xs text-[#666664] mt-0.5">
              {cartTotals.freeShippingRemaining === 0 && cartTotals.itemCount > 0
                ? 'Tienes envío gratuito en tubo rígido incluido.'
                : `Envío gratuito a partir de ${formatEuro(FREE_SHIPPING_THRESHOLD_EUR)}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Cerrar cesta"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#111111] hover:bg-black/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-black/10">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <p className="text-sm text-[#666664]">Tu cesta está vacía.</p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/posters');
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
              >
                Explorar pósters
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.productId} className="py-5 first:pt-0 flex gap-4">
                <div className="w-20 shrink-0">
                  <SRA3PosterFrame
                    src={item.image}
                    alt={item.name}
                    interactiveTilt={false}
                    compact
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#111111] leading-snug truncate">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId)}
                        aria-label={`Eliminar "${item.name}" de la cesta`}
                        className="w-8 h-8 -mr-1.5 -mt-1 flex items-center justify-center text-[#666664] hover:text-[#D9381E] transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#666664] mt-0.5">
                      {item.artistName} · {item.size}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center rounded-xl border border-black/15 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.productId, item.quantity - 1)}
                        aria-label={`Reducir cantidad de "${item.name}"`}
                        className="w-9 h-9 flex items-center justify-center text-[#111111] hover:bg-black/5 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className="w-9 text-center font-mono text-xs tabular-nums"
                        aria-label="Cantidad"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.productId, item.quantity + 1)}
                        disabled={item.quantity >= item.stock}
                        aria-label={`Aumentar cantidad de "${item.name}"`}
                        className="w-9 h-9 flex items-center justify-center text-[#111111] hover:bg-black/5 disabled:opacity-35 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="font-mono text-sm font-medium tabular-nums text-[#111111]">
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
          <div className="px-6 py-5 border-t border-black/10 bg-[#F7F7F5] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-[#666664]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#111111]">
                  {formatEuro(cartTotals.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#666664]">
                <span>Envío protegido</span>
                <span className="font-mono tabular-nums text-[#111111]">
                  {cartTotals.shippingCost === 0 ? 'Gratis' : formatEuro(cartTotals.shippingCost)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-black/10 font-semibold text-base text-[#111111]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatEuro(cartTotals.total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/checkout');
                }}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
              >
                Proceder al pago
              </button>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-[#111111] border border-black/15 bg-white hover:border-black transition-colors"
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
