import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { db } from '../lib/firebase';
import { usePageMeta } from '../lib/seo';
import { formatEuro } from '../lib/storeUtils';
import type { Order, OrderItem } from '../lib/types';

export function CheckoutSuccessPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id') || '';
  const orderId = searchParams.get('order_id') || '';
  const { user, authReady, getIdToken } = useAuth();
  const { clearCart } = useStore();

  usePageMeta({
    title: 'Pedido confirmado — @javii.designs',
    description: 'Confirmación y resumen de tu pedido de pósters SRA3.',
  });

  const [order, setOrder] = useState<Order | null>(null);
  const [stripeStatus, setStripeStatus] = useState<{
    paymentStatus: string;
    amountTotal: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    clearCart();
  }, [clearCart]);

  useEffect(() => {
    if (!authReady || !user) {
      setLoading(false);
      return;
    }

    const loadDetails = async () => {
      try {
        if (orderId) {
          const orderSnap = await getDoc(doc(db, 'orders', orderId));
          if (orderSnap.exists()) {
            const itemsSnap = await getDocs(
              query(collection(db, 'orders', orderId, 'items'), limit(50))
            );
            const items: OrderItem[] = itemsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OrderItem, 'id'>),
            }));
            setOrder({
              id: orderSnap.id,
              ...(orderSnap.data() as Omit<Order, 'id'>),
              items,
            });
          }
        }

        if (sessionId) {
          const token = await getIdToken();
          const res = await fetch(
            `/api/checkout/session-status?session_id=${encodeURIComponent(sessionId)}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              paymentStatus: string;
              amountTotal: number;
            };
            setStripeStatus(data);
          }
        }
      } catch (err) {
        console.error('Error verifying order confirmation:', err);
      } finally {
        setLoading(false);
      }
    };

    void loadDetails();
  }, [authReady, user, orderId, sessionId, getIdToken]);

  return (
    <main className="max-w-[760px] mx-auto px-4 sm:px-6 pt-28 pb-20 text-[#F5F5F4]">
      <div className="rounded-2xl border border-white/12 p-8 sm:p-10 space-y-6 bg-[#0E0E11] shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-white shrink-0 mt-1" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Pedido recibido
            </h1>
            <p className="text-sm text-white/60 mt-1">
              {stripeStatus?.paymentStatus === 'paid'
                ? 'Pago confirmado. Estamos preparando tu envío en tubo rígido.'
                : 'Hemos registrado tu pedido correctamente con Shopify.'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-28 rounded-xl bg-white/[0.06] animate-pulse" />
        ) : order ? (
          <div className="border-t border-white/10 pt-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-num font-semibold text-white">
                Pedido {order.orderNumber}
              </span>
              <span className="font-num font-semibold text-white">
                {formatEuro(order.total)}
              </span>
            </div>

            {order.items && order.items.length > 0 && (
              <ul className="space-y-2 text-sm border-y border-white/10 py-4">
                {order.items.map((item, idx) => (
                  <li key={item.id || idx} className="flex justify-between gap-3">
                    <span className="text-white/90">
                      <span className="font-num text-xs text-white/55 mr-2">
                        {item.quantity}×
                      </span>
                      {item.productName}
                    </span>
                    <span className="font-num text-xs text-white/80">
                      {formatEuro(item.price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <p className="text-xs text-white/55">
              Dirección de envío: {order.shippingAddress.fullName}, {order.shippingAddress.line1},{' '}
              {order.shippingAddress.postalCode} {order.shippingAddress.city} ({order.shippingAddress.country})
            </p>
          </div>
        ) : null}

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            to="/cuenta"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
          >
            Ver mis pedidos
          </Link>
          <Link
            to="/posters"
            className="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/20 text-white hover:border-white transition-colors"
          >
            Seguir explorando
          </Link>
        </div>
      </div>
    </main>
  );
}
