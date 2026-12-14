import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';

export function ArtistsIndexPage() {
  const { artists, products } = useStore();

  usePageMeta({
    title: 'Artistas y Colecciones — Javii.desings',
    description:
      'Descubre los artistas y colecciones de diseño gráfico disponibles en formato SRA3.',
  });

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="border-b border-black/10 pb-8 mb-10">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#111111]">
          Artistas
        </h1>
        <p className="text-sm sm:text-base text-[#666664] mt-2 max-w-xl">
          Selecciona un artista para explorar su archivo de láminas y pósters disponibles en formato SRA3.
        </p>
      </div>

      {artists.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.08] bg-[#F7F7F5] py-16 px-6 text-center">
          <p className="text-sm text-[#666664]">Aún no hay artistas publicados.</p>
        </div>
      ) : (
        <div className="divide-y divide-black/10 border-y border-black/10">
          {artists.map((artist, idx) => {
            const count = products.filter(
              (p) => p.available && p.artistSlug === artist.slug
            ).length;
            return (
              <Link
                key={artist.id}
                to={`/posters/${artist.slug}`}
                className="group py-6 sm:py-8 flex items-center justify-between gap-6 rounded-xl hover:bg-[#F7F7F5] px-3 sm:px-4 -mx-3 sm:-mx-4 transition-colors"
              >
                <div className="flex items-baseline gap-4 sm:gap-6 min-w-0">
                  <span className="font-mono text-xs text-[#888885] tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#111111] group-hover:translate-x-1 transition-transform">
                      {artist.name}
                    </h2>
                    {artist.description && (
                      <p className="text-sm text-[#666664] mt-1 line-clamp-1">
                        {artist.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-xs text-[#666664] tabular-nums">
                    {count} {count === 1 ? 'póster' : 'pósters'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#111111] group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
