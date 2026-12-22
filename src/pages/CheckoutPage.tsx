import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { formatEuro } from '../lib/storeUtils';

export function CheckoutPage() {
  const { user, shopifyCustomer, shopifyCustomerToken } = useAuth();
  const { cart, cartTotals, createShopifyCheckout } = useStore();

  usePageMeta({
    title: 'Checkout — @javii.designs',
    description: 'Revisa tu cesta, aplica el 20% de descuento en 2+ pósters y realiza el pago.',
  });

  const [email, setEmail] = useState(shopifyCustomer?.email || user?.email || '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  if (cart.length === 0) {
    return (
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 pt-28 pb-24 text-center space-y-4 text-[#F5F5F4]">
        <h1 className="font-display text-3xl font-semibold text-white">
          Tu cesta está vacía
        </h1>
        <p className="text-sm text-white/60">
          Añade uno o varios pósters antes de iniciar el pago.
        </p>
        <div className="pt-2">
          <Link
            to="/posters"
            className="inline-block rounded-xl px-6 py-3 text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
          >
            Explorar tienda
          </Link>
        </div>
      </main>
    );
  }

  const handleShopifyCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedEmail = (email || shopifyCustomer?.email || user?.email || '').trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSubmitError('Introduce un correo electrónico válido o déjalo vacío.');
      return;
    }

    setProcessing(true);

    try {
      const result = await createShopifyCheckout({
        email: trimmedEmail || undefined,
        customerAccessToken: shopifyCustomerToken || undefined,
      });

      if (result.error || !result.checkoutUrl) {
        setSubmitError(
          result.error || 'No se pudo iniciar el pago.'
        );
        setProcessing(false);
        return;
      }

      try {
        const safeUrl = new URL(result.checkoutUrl);
        if (safeUrl.protocol !== 'https:') {
          throw new Error('La URL de pago de Shopify no usa HTTPS.');
        }
        window.location.assign(safeUrl.toString());
      } catch {
        setSubmitError(`URL de pago inválida devuelta por Shopify: "${result.checkoutUrl}".`);
        setProcessing(false);
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Ha ocurrido un error al iniciar el pago.'
      );
      setProcessing(false);
    }
  };

  return (
    <main className="max-w-[680px] mx-auto px-4 sm:px-6 pt-24 pb-16 sm:pb-20 text-[#F5F5F4]">
      <div className="border-b border-white/10 pb-6 mb-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
          Finalizar pedido
        </h1>
      </div>

      <section className="rounded-2xl border border-white/10 bg-[#0E0E11] p-6 sm:p-8 space-y-6">
        <h2 className="font-display text-xl font-semibold text-white">
          Resumen del pedido
        </h2>

        {cartTotals.qualifiesForBulkDiscount ? (
          <div
            data-testid="checkout-discount-banner"
            className="rounded-xl border border-[#7CE0A0]/30 bg-[#7CE0A0]/10 px-3.5 py-2.5 text-xs text-[#A5F0BE]"
          >
            <strong>20% de descuento aplicado</strong> por pedir {cartTotals.itemCount} pósters. Ahorras{' '}
            <span className="font-num font-semibold">{formatEuro(cartTotals.discountAmount)}</span>.
          </div>
        ) : (
          <div
            data-testid="checkout-discount-banner"
            className="rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs text-white/80"
          >
            Añade {cartTotals.bulkDiscountRemainingQty}{' '}
            {cartTotals.bulkDiscountRemainingQty === 1 ? 'póster más' : 'pósters más'} y consigue un{' '}
            <strong className="text-white">20% de descuento automático</strong>.
          </div>
        )}

        <ul className="divide-y divide-white/10">
          {cart.map((item) => (
            <li
              key={`${item.productId}::${item.size}`}
              className="py-4 first:pt-0 flex items-center gap-4"
            >
              <div className="w-14 shrink-0">
                <SRA3PosterFrame
                  src={item.image}
                  alt={item.name}
                  interactiveTilt={false}
                  variant="wall-mounted"
                  compact
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{item.name}</p>
                <p className="text-xs text-white/55">
                  {item.artistName} · {item.size} · {item.quantity} ud{item.quantity > 1 ? 's' : ''}.
                </p>
              </div>
              <span className="font-num text-sm text-white shrink-0">
                {formatEuro(item.price * item.quantity)}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-t border-white/10 pt-4 space-y-2 text-sm">
          <div className="flex justify-between text-white/60">
            <span>Subtotal</span>
            <span className="font-num text-white">
              {formatEuro(cartTotals.subtotal)}
            </span>
          </div>
          {cartTotals.qualifiesForBulkDiscount && (
            <div className="flex justify-between text-[#7CE0A0]">
              <span>Descuento 2+ pósters (-20%)</span>
              <span className="font-num font-medium">
                -{formatEuro(cartTotals.discountAmount)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-white/60">
            <span>Envío estimado en tubo rígido</span>
            <span className="font-num text-white">
              {cartTotals.shippingCost === 0 ? 'Gratis' : formatEuro(cartTotals.shippingCost)}
            </span>
          </div>
          <div className="flex justify-between pt-3 border-t border-white/10 text-base font-semibold text-white">
            <span>Total estimado</span>
            <span className="font-num">{formatEuro(cartTotals.total)}</span>
          </div>
        </div>

        <form onSubmit={handleShopifyCheckout} noValidate className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label htmlFor="chk-email" className="block text-xs font-medium text-white/80">
              Correo electrónico (donde te llegará el seguimiento desde Shopify)
            </label>
            <input
              id="chk-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              className="w-full h-11 px-3.5 rounded-xl text-sm bg-[#141418] text-white placeholder:text-white/35 border border-white/15 focus:outline-none focus:border-white/50"
            />
          </div>

          {submitError && (
            <div
              data-testid="checkout-error"
              className="rounded-xl border border-[#D9381E]/40 bg-[#D9381E]/15 p-4 text-sm text-white"
            >
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={processing}
            data-testid="shopify-checkout-button"
            className="w-full h-12 px-6 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-white/90 disabled:opacity-45 transition-colors inline-flex items-center justify-center"
          >
            {processing
              ? 'Redirigiendo al pago...'
              : `Pagar · ${formatEuro(cartTotals.total)}`}
          </button>
        </form>
      </section>
    </main>
  );
}

