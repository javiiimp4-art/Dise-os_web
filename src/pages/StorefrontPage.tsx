import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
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

const PAGE_SIZE = 24;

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
  const wallNoiseId = useId().replace(/:/g, '');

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

      {/* Realistic Dark Granite Architectural Wall */}
      <main
        id="catalogo"
        data-testid="gallery-wall"
        className="relative overflow-hidden scroll-mt-16 bg-[#050505] text-[#F5F5F4]"
      >
        {/* Honed dark granite mineral depth + overhead gallery spotlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: [
              'radial-gradient(ellipse 68% 28% at 50% 10%, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0) 72%)',
              'radial-gradient(ellipse 52% 38% at 20% 36%, rgba(220,226,238,0.05) 0%, transparent 72%)',
              'radial-gradient(ellipse 52% 38% at 80% 44%, rgba(220,226,238,0.045) 0%, transparent 72%)',
              'radial-gradient(ellipse 64% 40% at 50% 80%, rgba(220,226,238,0.04) 0%, transparent 72%)',
              showHero && !activeArtist
                ? 'linear-gradient(180deg, #050505 0%, #101215 10%, #1a1d22 24%, #1c1f24 46%, #181a1f 78%, #09090b 100%)'
                : 'linear-gradient(180deg, #16181c 0%, #1c1f24 34%, #181a1f 74%, #09090b 100%)',
            ].join(', '),
          }}
        />
        {/* Coarse granite mineral clouds & veining */}
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.22] mix-blend-soft-light"
        >
          <filter id={`wall-granite-vein-${wallNoiseId}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.065"
              numOctaves="4"
              seed="14"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.9" intercept="-0.4" />
              <feFuncG type="linear" slope="1.9" intercept="-0.4" />
              <feFuncB type="linear" slope="1.9" intercept="-0.4" />
            </feComponentTransfer>
          </filter>
          <rect
            width="100%"
            height="100%"
            filter={`url(#wall-granite-vein-${wallNoiseId})`}
          />
        </svg>
        {/* Fine crystalline quartz / mica granite flecks */}
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.19] mix-blend-screen"
        >
          <filter id={`wall-granite-fleck-${wallNoiseId}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.72"
              numOctaves="2"
              seed="7"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="discrete" tableValues="0 0 0 0 0.16 0.45" />
              <feFuncG type="discrete" tableValues="0 0 0 0 0.16 0.45" />
              <feFuncB type="discrete" tableValues="0 0 0 0 0.18 0.48" />
            </feComponentTransfer>
          </filter>
          <rect
            width="100%"
            height="100%"
            filter={`url(#wall-granite-fleck-${wallNoiseId})`}
          />
        </svg>

        {/* Top seamless #050505 -> granite dissolve over all stone & noise layers */}
        {showHero && !activeArtist && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-72 sm:h-80 z-[5]"
            style={{
              background:
                'linear-gradient(to bottom, #050505 0%, rgba(5,5,5,0.92) 22%, rgba(5,5,5,0.55) 56%, rgba(5,5,5,0) 100%)',
            }}
          />
        )}

        <div
          className={`relative z-10 max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 ${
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
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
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
                      className="absolute left-0 mt-2 w-64 rounded-2xl bg-[#111114] border border-white/12 shadow-2xl z-30 p-1.5 space-y-0.5"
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

                <div className="hidden lg:flex flex-wrap items-center gap-1 rounded-xl border border-white/10 p-1 bg-black/35 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => selectArtist('todos')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeArtistSlug === 'todos'
                        ? 'bg-white text-[#0A0A0A]'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    Todos
                  </button>
                  {artists.map((artist) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => selectArtist(artist.slug)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeArtistSlug === artist.slug
                          ? 'bg-white text-[#0A0A0A]'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {artist.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-64">
                  <label htmlFor="catalog-inline-search" className="sr-only">
                    Buscar en el catálogo
                  </label>
                  <Search
                    className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                  />
                  <input
                    id="catalog-inline-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Buscar póster o artista..."
                    className="w-full h-10 pl-10 pr-8 rounded-xl text-sm bg-black/35 border border-white/12 text-white placeholder:text-white/40 focus:outline-none focus:border-white/40 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Borrar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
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
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 lg:gap-x-14 gap-y-14 sm:gap-y-20"
            >
              {Array.from({ length: 3 }).map((_, i) => (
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
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 lg:gap-x-14 gap-y-14 sm:gap-y-20"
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
