import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Lock } from 'lucide-react';
import { SRA3PosterFrame } from '../components/SRA3PosterFrame';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePageMeta } from '../lib/seo';
import {
  formatEuro,
  generateOrderNumber,
  validateShippingAddress,
} from '../lib/storeUtils';
import type { ShippingAddress } from '../lib/types';

export function CheckoutPage() {
  const { user, profile, authReady, signInWithGoogle, getIdToken, updateShippingProfile } =
    useAuth();
  const { cart, cartTotals } = useStore();

  usePageMeta({
    title: 'Checkout — Javii.desings',
    description: 'Revisa tu cesta, introduce tu dirección de envío y paga de forma segura con Stripe.',
  });

  const [address, setAddress] = useState<ShippingAddress>({
    fullName: '',
    line1: '',
    city: '',
    postalCode: '',
    country: 'España',
    phone: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ShippingAddress, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (profile?.shippingAddress) {
      setAddress({
        fullName: profile.shippingAddress.fullName || '',
        line1: profile.shippingAddress.line1 || '',
        city: profile.shippingAddress.city || '',
        postalCode: profile.shippingAddress.postalCode || '',
        country: profile.shippingAddress.country || 'España',
        phone: profile.shippingAddress.phone || '',
      });
    } else if (user?.displayName) {
      setAddress((prev) => ({
        ...prev,
        fullName: prev.fullName || user.displayName || '',
      }));
    }
  }, [profile, user]);

  if (cart.length === 0) {
    return (
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#111111]">
          Tu cesta está vacía
        </h1>
        <p className="text-sm text-[#666664]">
          Añade uno o varios pósters SRA3 antes de iniciar el pago.
        </p>
        <div className="pt-2">
          <Link
            to="/posters"
            className="inline-block rounded-xl px-6 py-3 text-sm font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
          >
            Explorar tienda
          </Link>
        </div>
      </main>
    );
  }

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!user) {
      setSubmitError('Inicia sesión para completar tu compra.');
      return;
    }
    if (!user.emailVerified) {
      setSubmitError(
        'Debes verificar tu correo electrónico antes de finalizar el pedido. Revisa tu cuenta.'
      );
      return;
    }

    const validation = validateShippingAddress(address);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setProcessing(true);

    const cleanAddress: ShippingAddress = {
      fullName: address.fullName.trim(),
      line1: address.line1.trim(),
      city: address.city.trim(),
      postalCode: address.postalCode.trim(),
      country: address.country.trim(),
      phone: address.phone?.trim() || '',
    };

    try {
      await updateShippingProfile(cleanAddress.fullName, cleanAddress);

      const orderRef = doc(db, 'orders', `${Date.now()}_${user.uid.slice(0, 8)}`);
      const orderNumber = generateOrderNumber();

      const batch = writeBatch(db);
      batch.set(orderRef, {
        orderNumber,
        userId: user.uid,
        customerEmail: user.email || '',
        customerName: cleanAddress.fullName,
        status: 'Pendiente',
        paymentStatus: 'pending',
        subtotal: cartTotals.subtotal,
        shippingCost: cartTotals.shippingCost,
        total: cartTotals.total,
        itemCount: cartTotals.itemCount,
        shippingAddress: cleanAddress,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      cart.forEach((item, index) => {
        const itemRef = doc(db, 'orders', orderRef.id, 'items', `item_${index}_${item.productId}`);
        batch.set(itemRef, {
          orderId: orderRef.id,
          productId: item.productId,
          productName: item.name,
          productSlug: item.slug,
          artistName: item.artistName,
          artistSlug: item.artistSlug,
          image: item.image,
          size: item.size,
          quantity: item.quantity,
          price: item.price,
        });
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderRef.id}`);
      }

      const token = await getIdToken();
      const response = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId: orderRef.id,
          orderNumber,
          shippingCost: cartTotals.shippingCost,
          items: cart.map((item) => ({
            productId: item.productId,
            name: item.name,
            size: item.size,
            price: item.price,
            quantity: item.quantity,
          })),
        }),
      });

      const payload = (await response.json()) as {
        url?: string;
        sessionId?: string;
        error?: string;
        message?: string;
      };

      if (!response.ok || !payload.url) {
        setSubmitError(
          payload.message ||
            'No se pudo iniciar la pasarela de pago Stripe. Tu pedido quedó registrado como Pendiente.'
        );
        setProcessing(false);
        return;
      }

      if (payload.sessionId) {
        await updateDoc(orderRef, {
          stripeSessionId: payload.sessionId,
          updatedAt: serverTimestamp(),
        });
      }

      window.location.assign(payload.url);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Ha ocurrido un error al procesar el checkout.'
      );
      setProcessing(false);
    }
  };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="border-b border-black/10 pb-6 mb-10 flex items-baseline justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111111]">
          Finalizar pedido
        </h1>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#666664]">
          <Lock className="w-3.5 h-3.5" />
          <span>Pago seguro mediante Stripe</span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left: Auth Gate + Shipping Form */}
        <div className="lg:col-span-7 space-y-8">
          {authReady && !user && (
            <div className="rounded-2xl border border-black/10 bg-[#F7F7F5] p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                Inicia sesión para continuar
              </h2>
              <p className="text-sm text-[#666664]">
                Necesitamos asociar tu pedido a una cuenta para enviarte el seguimiento y guardar tu historial.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
                >
                  Continuar con Google
                </button>
                <Link
                  to="/cuenta"
                  className="px-5 py-2.5 rounded-xl text-sm font-medium border border-black/15 bg-white hover:border-black transition-colors"
                >
                  Usar email y contraseña
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleCheckout} className="space-y-6">
            <h2 className="font-display text-xl font-semibold text-[#111111]">
              Dirección de envío
            </h2>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="chk-fullname" className="block text-xs font-medium text-[#111111]">
                  Nombre y apellidos *
                </label>
                <input
                  id="chk-fullname"
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
                {errors.fullName && <p className="text-xs text-[#D9381E]">{errors.fullName}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-line1" className="block text-xs font-medium text-[#111111]">
                  Calle, número, piso / puerta *
                </label>
                <input
                  id="chk-line1"
                  type="text"
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
                {errors.line1 && <p className="text-xs text-[#D9381E]">{errors.line1}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="chk-city" className="block text-xs font-medium text-[#111111]">
                    Ciudad *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    required
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                  />
                  {errors.city && <p className="text-xs text-[#D9381E]">{errors.city}</p>}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="chk-cp" className="block text-xs font-medium text-[#111111]">
                    Código postal *
                  </label>
                  <input
                    id="chk-cp"
                    type="text"
                    required
                    value={address.postalCode}
                    onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                  />
                  {errors.postalCode && (
                    <p className="text-xs text-[#D9381E]">{errors.postalCode}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="chk-country" className="block text-xs font-medium text-[#111111]">
                    País *
                  </label>
                  <input
                    id="chk-country"
                    type="text"
                    required
                    value={address.country}
                    onChange={(e) => setAddress({ ...address, country: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                  />
                  {errors.country && <p className="text-xs text-[#D9381E]">{errors.country}</p>}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="chk-phone" className="block text-xs font-medium text-[#111111]">
                    Teléfono de contacto
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    value={address.phone || ''}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl border border-[#D9381E]/30 bg-[#D9381E]/5 p-4 text-sm text-[#111111]">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={processing || !user}
              className="w-full h-12 px-6 rounded-xl bg-[#111111] text-white text-sm font-semibold hover:bg-[#2a2a2a] disabled:opacity-45 transition-colors"
            >
              {processing
                ? 'Conectando con Stripe Checkout...'
                : `Pagar ${formatEuro(cartTotals.total)} con Stripe`}
            </button>
          </form>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 rounded-2xl border border-black/10 bg-[#F7F7F5] p-6 space-y-6">
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            Resumen del pedido
          </h2>

          <ul className="divide-y divide-black/10">
            {cart.map((item) => (
              <li key={item.productId} className="py-4 first:pt-0 flex items-center gap-4">
                <div className="w-14 shrink-0">
                  <SRA3PosterFrame
                    src={item.image}
                    alt={item.name}
                    interactiveTilt={false}
                    compact
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#111111] truncate">{item.name}</p>
                  <p className="text-xs text-[#666664]">
                    {item.artistName} · {item.quantity} ud{item.quantity > 1 ? 's' : ''}.
                  </p>
                </div>
                <span className="font-mono text-sm tabular-nums text-[#111111] shrink-0">
                  {formatEuro(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-black/10 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#666664]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-[#111111]">
                {formatEuro(cartTotals.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#666664]">
              <span>Envío en tubo rígido</span>
              <span className="font-mono tabular-nums text-[#111111]">
                {cartTotals.shippingCost === 0 ? 'Gratis' : formatEuro(cartTotals.shippingCost)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-black/10 text-base font-semibold text-[#111111]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatEuro(cartTotals.total)}</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
