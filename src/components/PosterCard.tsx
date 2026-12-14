import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatEuro } from '../lib/storeUtils';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterCardProps {
  product: Product;
  priority?: boolean;
}

export function PosterCard({ product, priority = false }: PosterCardProps) {
  const { addToCart } = useStore();
  const isSoldOut = !product.available || product.stock <= 0;
  const productUrl = `/posters/${product.artistSlug}/${product.slug}`;

  return (
    <article className="group flex flex-col">
      <Link to={productUrl} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]">
        <SRA3PosterFrame
          src={product.image}
          alt={`${product.name} — ${product.artistName}`}
          priority={priority}
        />
      </Link>

      <div className="pt-4 flex flex-col flex-1 justify-between gap-3.5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs font-light text-[#666664]">
            <span className="truncate">{product.artistName}</span>
            <span className="shrink-0">
              {isSoldOut ? (
                <span className="text-[#D9381E] font-medium">Agotado</span>
              ) : (
                'Disponible'
              )}
            </span>
          </div>

          <div className="mt-1 flex items-baseline justify-between gap-3">
            <Link
              to={productUrl}
              className="text-[15px] font-semibold tracking-[-0.015em] text-[#111111] group-hover:underline underline-offset-4 decoration-black/40 leading-snug"
            >
              {product.name}
            </Link>
            <span className="font-mono text-sm font-medium tabular-nums text-[#111111] shrink-0">
              {formatEuro(product.price)}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={isSoldOut}
          onClick={() => addToCart(product, 1)}
          aria-label={
            isSoldOut
              ? `${product.name} agotado`
              : `Añadir "${product.name}" a la cesta`
          }
          className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold tracking-wide transition-colors border ${
            isSoldOut
              ? 'border-black/10 text-[#888885] bg-[#F7F7F5] cursor-not-allowed'
              : 'border-black/12 text-[#111111] bg-white hover:bg-[#111111] hover:text-white hover:border-[#111111]'
          }`}
        >
          {isSoldOut ? 'Agotado' : 'Añadir a la cesta'}
        </button>
      </div>
    </article>
  );
}
