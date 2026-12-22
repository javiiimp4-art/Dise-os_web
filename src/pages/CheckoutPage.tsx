import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Lock, ShieldCheck, Truck } from 'lucide-react';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { formatEuro, FREE_SHIPPING_THRESHOLD_EUR } from '../lib/storeUtils';

export function CheckoutPage() {
  const { user, shopifyCustomer, shopifyCustomerToken } = useAuth();
  const { cart, cartTotals, shopifyStatus, createShopifyCheckout } = useStore();

  usePageMeta({
    title: 'Checkout — @javii.designs',
    description: 'Revisa tu cesta, aplica el 20% de descuento en 2+ pósters y finaliza pago y envío en Shopify.',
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
    setProcessing(true);

    try {
      const result = await createShopifyCheckout({
        email: (email || shopifyCustomer?.email || user?.email || '').trim() || undefined,
        customerAccessToken: shopifyCustomerToken || undefined,
      });

      if (result.error || !result.checkoutUrl) {
        setSubmitError(
          result.error || 'No se pudo iniciar el checkout en Shopify.'
        );
        setProcessing(false);
        return;
      }

      window.location.assign(result.checkoutUrl);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Ha ocurrido un error al conectar con Shopify Checkout.'
      );
      setProcessing(false);
    }
  };

  const shopifyReady = Boolean(shopifyStatus?.configured);

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-16 sm:pb-20 text-[#F5F5F4]">
      <div className="border-b border-white/10 pb-6 mb-10 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
          Finalizar pedido
        </h1>
        <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
          <Lock className="w-3.5 h-3.5" />
          <span>Pago y envío gestionados por Shopify</span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left: Shopify Checkout Panel */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#0E0E11] p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-white">
                Checkout seguro en Shopify
              </h2>
              <p className="text-sm text-white/65 leading-relaxed">
                En el siguiente paso introducirás tu dirección de envío, elegirás la tarifa de transporte y realizarás el pago de forma segura en la pasarela oficial de Shopify.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-white/75">
              <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                <Truck className="w-4 h-4 text-white shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>
                  Envío protegido en tubo rígido. Gratis a partir de{' '}
                  {formatEuro(FREE_SHIPPING_THRESHOLD_EUR)}.
                </span>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                <ShieldCheck className="w-4 h-4 text-white shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>
                  Seguimiento de pedido, facturas y devoluciones en tu cuenta de Shopify.
                </span>
              </div>
            </div>

            {!shopifyReady && shopifyStatus !== null && (
              <div
                data-testid="shopify-setup-notice"
                className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs sm:text-sm text-white/90 space-y-1.5"
              >
                <p className="font-semibold text-white">
                  Conexión con Shopify pendiente de configurar
                </p>
                <p className="text-white/75">
                  Añade las variables <code className="font-mono text-white">SHOPIFY_STORE_DOMAIN</code> y{' '}
                  <code className="font-mono text-white">SHOPIFY_STOREFRONT_PRIVATE_TOKEN</code> (o{' '}
                  <code className="font-mono text-white">SHOPIFY_STOREFRONT_PUBLIC_TOKEN</code>) en el entorno del servidor para activar los pagos y envíos reales con Shopify.
                </p>
              </div>
            )}

            <form onSubmit={handleShopifyCheckout} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="chk-email" className="block text-xs font-medium text-white/80">
                  Correo electrónico (opcional para agilizar el checkout)
                </label>
                <input
                  id="chk-email"
                  type="email"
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
                className="w-full h-12 px-6 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-white/90 disabled:opacity-45 transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>
                  {processing
                    ? 'Creando pedido en Shopify...'
                    : `Ir al pago en Shopify · ${formatEuro(cartTotals.total)}`}
                </span>
                {!processing && <ExternalLink className="w-4 h-4" />}
              </button>
            </form>

            {!shopifyCustomer && (
              <p className="text-xs text-white/55">
                ¿Ya tienes cuenta?{' '}
                <Link to="/cuenta" className="text-white underline underline-offset-4 hover:text-white/80">
                  Inicia sesión en Mi cuenta
                </Link>{' '}
                para asociar tus pedidos automáticamente.
              </p>
            )}
          </div>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0E0E11] p-6 space-y-6">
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
            <p className="text-[11px] text-white/45 pt-1">
              El envío final y el descuento automático del 20% se confirman en la pantalla de pago de Shopify.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

