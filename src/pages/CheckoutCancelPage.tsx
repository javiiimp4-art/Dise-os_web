import React from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/seo';

export function CheckoutCancelPage() {
  usePageMeta({
    title: 'Pago cancelado — @javii.designs',
    description: 'El proceso de pago se ha cancelado. Tu cesta sigue guardada.',
  });

  return (
    <main className="max-w-[680px] mx-auto px-4 sm:px-6 py-20 text-center space-y-5">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111111]">
        Pago cancelado
      </h1>
      <p className="text-sm text-[#666664] max-w-md mx-auto leading-relaxed">
        No se ha realizado ningún cargo. Los pósters de tu cesta siguen guardados por si quieres intentarlo de nuevo.
      </p>
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/checkout"
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
        >
          Volver al checkout
        </Link>
        <Link
          to="/posters"
          className="px-5 py-2.5 rounded-xl text-sm font-medium border border-black/15 hover:border-black transition-colors"
        >
          Volver a la tienda
        </Link>
      </div>
    </main>
  );
}
