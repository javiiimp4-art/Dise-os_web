import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, SlidersHorizontal, Tag } from 'lucide-react';
import { PosterCard } from '../components/PosterCard';
import { PosterDetailModal } from '../components/PosterDetailModal';
import { PosterRingHero } from '../components/PosterRingHero';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { filterProducts } from '../lib/storeUtils';
import type { Product } from '../lib/types';

interface StorefrontPageProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  showHero?: boolean;
}

const PAGE_SIZE = 36;

export function StorefrontPage({
  searchQuery,
  onSearchChange,
  showHero = true,
}: StorefrontPageProps) {
  const { artistSlug } = useParams<{ artistSlug?: string }>();
  const navigate = useNavigate();
  const { artists, products, catalogLoading, isCartOpen } = useStore();
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeArtistSlug = artistSlug || 'todos';
  const activeArtist = useMemo(
    () => artists.find((a) => a.slug === activeArtistSlug) || null,
    [artists, activeArtistSlug]
  );

  usePageMeta({
    title: activeArtist
      ? `${activeArtist.name} — Pósters | @javii.designs`
      : '@javii.designs — Pósters de Diseño Gráfico',
    description: activeArtist
      ? `Explora la colección de pósters de ${activeArtist.name} en @javii.designs.`
      : 'Tienda online de pósters originales de diseño gráfico en papel de archivo.',
  });

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeArtistSlug, searchQuery]);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [filterMenuOpen]);

  const filteredProducts = useMemo(
    () =>
      filterProducts(products, {
        artistSlug: activeArtistSlug,
        searchQuery,
        includeUnavailable: false,
      }),
    [products, activeArtistSlug, searchQuery]
  );

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProducts.length;

  const selectArtist = (slug: string) => {
    setFilterMenuOpen(false);
    if (slug === 'todos') {
      navigate(showHero ? '/' : '/posters');
    } else {
      navigate(`/posters/${slug}`);
    }
  };

  const scrollToCatalog = () => {
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {showHero && !activeArtist && (
        <PosterRingHero
          onScrollToCatalog={scrollToCatalog}
          onSelectProduct={setSelectedProduct}
          isModalOpen={selectedProduct !== null || isCartOpen}
        />
      )}

      {/* Black Gallery Wall */}
      <main
        id="catalogo"
        data-testid="gallery-wall"
        className="relative overflow-hidden scroll-mt-16 bg-[#050505] text-[#F5F5F4]"
      >

        <div
          className={`relative z-10 max-w-[1280px] mx-auto px-4 sm:px-8 lg:px-12 ${
            showHero && !activeArtist ? 'pt-28 sm:pt-36' : 'pt-24 sm:pt-28'
          } pb-20`}
        >
          {!activeArtist && (
            <h1 className="sr-only">Galería de pósters de @javii.designs</h1>
          )}

          {/* Subtle Gallery Wall Filter & Search Strip */}
          <section
            aria-label="Filtros del catálogo"
            className="mb-12 sm:mb-16 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFilterMenuOpen((v) => !v)}
                  aria-expanded={filterMenuOpen}
                  aria-haspopup="listbox"
                  data-testid="artist-filter-trigger"
                  className="h-10 px-4 rounded-xl inline-flex items-center gap-2.5 text-sm font-medium border border-white/12 bg-black/35 backdrop-blur-sm text-white/90 hover:border-white/35 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal
                    className="w-4 h-4 text-white/60"
                    strokeWidth={1.75}
                  />
                  <span>
                    Filtrar por artista
                    {activeArtist ? `: ${activeArtist.name}` : ''}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-white/60 transition-transform duration-150 ${
                      filterMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {filterMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Seleccionar artista"
                    className="absolute left-0 mt-2 w-64 max-h-80 overflow-y-auto rounded-2xl bg-[#111114] border border-white/12 shadow-2xl z-30 p-1.5 space-y-0.5"
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={activeArtistSlug === 'todos'}
                      onClick={() => selectArtist('todos')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between ${
                        activeArtistSlug === 'todos'
                          ? 'bg-white text-[#0A0A0A] font-medium'
                          : 'text-white/85 hover:bg-white/10'
                      }`}
                    >
                      <span>Todos</span>
                      <span className="font-num text-xs opacity-70">
                        {products.filter((p) => p.available).length}
                      </span>
                    </button>

                    {artists.map((artist) => {
                      const count = products.filter(
                        (p) => p.available && p.artistSlug === artist.slug
                      ).length;
                      const isSelected = activeArtistSlug === artist.slug;
                      return (
                        <button
                          key={artist.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => selectArtist(artist.slug)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between ${
                            isSelected
                              ? 'bg-white text-[#0A0A0A] font-medium'
                              : 'text-white/85 hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">{artist.name}</span>
                          <span className="font-num text-xs opacity-70">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div
                data-testid="catalog-discount-notice"
                className="inline-flex items-center gap-2 text-xs sm:text-sm text-white/85 border border-white/15 bg-white/[0.04] rounded-xl px-3.5 py-2 self-start sm:self-auto"
              >
                <Tag className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={1.75} />
                <span>
                  <strong className="font-semibold text-white">20% de descuento</strong> al pedir 2 o más pósters
                </span>
              </div>
            </div>

            {activeArtist && (
              <div className="pt-4 pb-3 border-b border-white/10 flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                    {activeArtist.name}
                  </h1>
                  {activeArtist.description && (
                    <p className="text-sm text-white/60 mt-1 max-w-2xl">
                      {activeArtist.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => selectArtist('todos')}
                  className="text-xs font-medium text-white underline underline-offset-4 hover:text-white/75 transition-colors"
                >
                  Volver a todos los artistas
                </button>
              </div>
            )}
          </section>

          {/* Realistic Gallery Wall Poster Grid: ONLY mounted clean physical prints, ZERO card text/prices/buttons */}
          {catalogLoading ? (
            <div
              aria-label="Cargando pósters"
              className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-10 sm:gap-y-14 lg:gap-x-14 lg:gap-y-20"
            >
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="w-full aspect-[32/45] rounded-[2px] bg-white/[0.04] animate-pulse"
                />
              ))}
            </div>
          ) : visibleProducts.length === 0 ? (
            <div
              data-testid="empty-catalog-state"
              className="rounded-2xl border border-white/10 bg-black/40 py-20 px-6 text-center space-y-4"
            >
              <h2 className="font-display text-xl font-semibold text-white">
                No se encontraron pósters
              </h2>
              <p className="text-sm text-white/60 max-w-md mx-auto">
                {searchQuery
                  ? `No hay coincidencias para "${searchQuery}". Prueba con otro nombre, artista o etiqueta.`
                  : 'Todavía no hay pósters publicados en esta selección.'}
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="px-5 py-2.5 rounded-xl text-sm font-medium bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors"
                  >
                    Limpiar búsqueda
                  </button>
                )}
                {activeArtistSlug !== 'todos' && (
                  <button
                    type="button"
                    onClick={() => selectArtist('todos')}
                    className="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/20 text-white hover:border-white transition-colors"
                  >
                    Ver todos los artistas
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div
                data-testid="poster-grid"
                className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-10 sm:gap-y-14 lg:gap-x-14 lg:gap-y-20"
              >
                {visibleProducts.map((product, index) => (
                  <PosterCard
                    key={product.id}
                    product={product}
                    priority={index < 3}
                    onSelect={setSelectedProduct}
                  />
                ))}
              </div>

              {hasMore && (
                <div className="mt-16 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="px-7 py-3 rounded-xl text-sm font-medium border border-white/20 bg-black/40 text-white hover:border-white transition-colors"
                  >
                    Cargar más pósters ({filteredProducts.length - visibleCount} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <PosterDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </>
  );
}
