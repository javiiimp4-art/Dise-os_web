import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { Product } from '../lib/types';
import { SRA3PosterFrame } from './SRA3PosterFrame';

interface PosterCardProps {
  product: Product;
  priority?: boolean;
  onSelect?: (product: Product) => void;
}

export function PosterCard({ product, priority = false, onSelect }: PosterCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (onSelect) {
      onSelect(product);
    } else {
      navigate(`/posters/${product.artistSlug}/${product.slug}`);
    }
  };

  return (
    <article className="group flex flex-col items-center">
      <button
        type="button"
        onClick={handleClick}
        aria-label={`${product.name} — ${product.artistName}. Abrir información y compra`}
        className="w-full block p-0 border-0 bg-transparent text-left cursor-pointer transition-[filter] duration-200 ease-out group-hover:brightness-[1.05] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        <SRA3PosterFrame
          src={product.image}
          alt={`${product.name} — ${product.artistName}`}
          priority={priority}
          interactiveTilt={false}
          variant="wall-mounted"
        />
      </button>
    </article>
  );
}
