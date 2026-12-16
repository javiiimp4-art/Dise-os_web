import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { PosterCard } from '../components/PosterCard';
import { PosterRingHero } from '../components/PosterRingHero';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../lib/seo';
import { filterProducts } from '../lib/storeUtils';

interface StorefrontPageProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  showHero?: boolean;
}

const PAGE_SIZE = 12;

export function StorefrontPage({
  searchQuery,
  onSearchChange,
  showHero = true,
}: StorefrontPageProps) {
  const { artistSlug } = useParams<{ artistSlug?: string }>();
  const navigate = useNavigate();
  const { artists, products, catalogLoading } = useStore();
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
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
      ? `Explora la colección de pósters en formato SRA3 de ${activeArtist.name} en @javii.designs.`
      : 'Tienda online de pósters originales de diseño gráfico en formato SRA3.',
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
        <PosterRingHero onScrollToCatalog={scrollToCatalog} />
      )}
      <main
        id="catalogo"
        className={`max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 ${
          showHero && !activeArtist ? 'pt-14 sm:pt-16' : 'pt-7 sm:pt-10'
        } pb-14 scroll-mt-16`}
      >
      {!activeArtist && (
        <h1 className="sr-only">Catálogo de pósters de @javii.designs</h1>
      )}

      {/* Filter & Search Toolbar */}
      <section aria-label="Filtros del catálogo" className="mb-8 sm:mb-10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {/* Required "Filtrar por artista" dropdown button */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setFilterMenuOpen((v) => !v)}
                aria-expanded={filterMenuOpen}
                aria-haspopup="listbox"
                data-testid="artist-filter-trigger"
                className="h-11 px-4 rounded-xl inline-flex items-center gap-2.5 text-sm font-medium border border-black/15 bg-white text-[#111111] hover:border-[#111111] transition-colors whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#666664]" strokeWidth={1.75} />
                <span>
                  Filtrar por artista
                  {activeArtist ? `: ${activeArtist.name}` : ''}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#666664] transition-transform duration-150 ${
                    filterMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {filterMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Seleccionar artista"
                  className="absolute left-0 mt-2 w-64 rounded-2xl bg-white border border-black/10 shadow-xl z-30 p-1.5 space-y-0.5"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={activeArtistSlug === 'todos'}
                    onClick={() => selectArtist('todos')}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between ${
                      activeArtistSlug === 'todos'
                        ? 'bg-[#111111] text-white font-medium'
                        : 'text-[#111111] hover:bg-[#F5F5F3]'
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
                            ? 'bg-[#111111] text-white font-medium'
                            : 'text-[#111111] hover:bg-[#F5F5F3]'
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

            {/* Quick desktop segmented tabs loaded dynamically from DB */}
            <div className="hidden lg:flex items-center gap-1 rounded-xl border border-black/[0.08] p-1 bg-[#F5F5F3]">
              <button
                type="button"
                onClick={() => selectArtist('todos')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeArtistSlug === 'todos'
                    ? 'bg-white text-[#111111] shadow-xs'
                    : 'text-[#666664] hover:text-[#111111]'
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
                      ? 'bg-white text-[#111111] shadow-xs'
                      : 'text-[#666664] hover:text-[#111111]'
                  }`}
                >
                  {artist.name}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Catalog Search + Result Count */}
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <label htmlFor="catalog-inline-search" className="sr-only">
                Buscar en el catálogo
              </label>
              <Search
                className="w-4 h-4 text-[#888885] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                id="catalog-inline-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar póster, artista o tag..."
                className="w-full h-11 pl-10 pr-8 rounded-xl text-sm bg-white border border-black/15 text-[#111111] placeholder:text-[#888885] focus:outline-none focus:border-[#111111] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Borrar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-[#666664] hover:text-[#111111] hover:bg-black/5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="font-num text-xs text-[#666664] whitespace-nowrap shrink-0">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'póster' : 'pósters'}
            </span>
          </div>
        </div>

        {/* Active artist header when filtered */}
        {activeArtist && (
          <div className="pt-4 pb-3 border-b border-black/10 flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]">
                {activeArtist.name}
              </h1>
              {activeArtist.description && (
                <p className="text-sm text-[#666664] mt-1 max-w-2xl">
                  {activeArtist.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => selectArtist('todos')}
              className="text-xs font-medium text-[#111111] underline underline-offset-4 hover:text-[#D9381E] transition-colors"
            >
              Volver a todos los artistas
            </button>
          </div>
        )}
      </section>

      {/* Catalog Grid: max 3 columns wide on desktop, 2 on tablet, 1 on mobile */}
      {catalogLoading ? (
        <div
          aria-label="Cargando pósters"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12"
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-4 animate-pulse">
              <div className="w-full aspect-[32/45] rounded-2xl bg-[#F4F4F2]" />
              <div className="h-3 w-24 rounded bg-[#F4F4F2]" />
              <div className="h-5 w-48 rounded bg-[#F4F4F2]" />
              <div className="h-10 w-full rounded-xl bg-[#F4F4F2]" />
            </div>
          ))}
        </div>
      ) : visibleProducts.length === 0 ? (
        <div
          data-testid="empty-catalog-state"
          className="rounded-2xl border border-black/10 bg-[#F7F7F5] py-20 px-6 text-center space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            No se encontraron pósters
          </h2>
          <p className="text-sm text-[#666664] max-w-md mx-auto">
            {searchQuery
              ? `No hay coincidencias para "${searchQuery}". Prueba con otro nombre, artista o etiqueta.`
              : 'Todavía no hay pósters publicados en esta selección.'}
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
              >
                Limpiar búsqueda
              </button>
            )}
            {activeArtistSlug !== 'todos' && (
              <button
                type="button"
                onClick={() => selectArtist('todos')}
                className="px-5 py-2.5 rounded-xl text-sm font-medium border border-black/15 bg-white text-[#111111] hover:border-black transition-colors"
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
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12"
          >
            {visibleProducts.map((product, index) => (
              <PosterCard key={product.id} product={product} priority={index < 3} />
            ))}
          </div>

          {hasMore && (
            <div className="mt-14 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="px-7 py-3 rounded-xl text-sm font-medium border border-black/15 bg-white text-[#111111] hover:border-[#111111] transition-colors"
              >
                Cargar más pósters ({filteredProducts.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </>
      )}
    </main>
    </>
  );
}
