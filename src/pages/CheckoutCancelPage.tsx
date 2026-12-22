import React from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/seo';

export function CheckoutCancelPage() {
  usePageMeta({
    title: 'Pago cancelado — @javii.designs',
    description: 'El proceso de pago se ha cancelado. Tu cesta sigue guardada.',
  });

  return (
    <main className="max-w-[680px] mx-auto px-4 sm:px-6 pt-28 pb-24 text-center space-y-5 text-[#F5F5F4]">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
        Pago cancelado
      </h1>
      <p className="text-sm text-white/60 max-w-md mx-auto leading-relaxed">
        No se ha realizado ningún cargo. Los pósters de tu cesta siguen guardados por si quieres retomar la compra en Shopify.
      </p>
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/checkout"
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
        >
          Volver al checkout
        </Link>
        <Link
          to="/posters"
          className="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/20 text-white hover:border-white transition-colors"
        >
          Volver a la tienda
        </Link>
      </div>
    </main>
  );
}
