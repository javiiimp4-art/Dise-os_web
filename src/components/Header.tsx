import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  Instagram,
  Menu,
  Search,
  ShoppingBag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const SOCIAL_LINKS = [
  {
    handle: '@javii.designs',
    href: 'https://www.instagram.com/javii.designs/',
  },
  {
    handle: '@jaime.stud',
    href: 'https://www.instagram.com/jaime.stud/',
  },
];

export function Header({ searchQuery, onSearchChange }: HeaderProps) {
  const { user, isAdmin } = useAuth();
  const { cartTotals, setIsCartOpen } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [socialMenuOpen, setSocialMenuOpen] = useState(false);
  const [scrolledPastCarousel, setScrolledPastCarousel] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const socialMenuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const isHomeHero = location.pathname === '/';

  useEffect(() => {
    const syncScroll = () => {
      if (!isHomeHero) {
        setScrolledPastCarousel(true);
        return;
      }
      const threshold = Math.max(240, window.innerHeight * 0.56);
      setScrolledPastCarousel(window.scrollY >= threshold);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncScroll);
      window.removeEventListener('resize', syncScroll);
    };
  }, [isHomeHero]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setSocialMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!socialMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (socialMenuRef.current && !socialMenuRef.current.contains(e.target as Node)) {
        setSocialMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSocialMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [socialMenuOpen]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.pathname.startsWith('/posters') && location.pathname !== '/') {
      navigate('/');
    } else if (location.pathname === '/') {
      document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isHeaderHidden =
    isHomeHero && !scrolledPastCarousel && !mobileMenuOpen && !searchOpen;

  const navLinkClass = (active: boolean) =>
    `text-sm whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
      active
        ? 'text-white font-semibold border-b border-white'
        : 'text-white/70 hover:text-white font-medium'
    }`;

  return (
    <header
      aria-hidden={isHeaderHidden}
      data-visible={isHeaderHidden ? 'false' : 'true'}
      className={`${
        isHomeHero ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } z-40 pt-[env(safe-area-inset-top)] backdrop-blur-md border-b border-white/[0.08] bg-[#050505]/90 text-white transition-[opacity,transform,visibility] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHeaderHidden
          ? 'opacity-0 -translate-y-4 pointer-events-none invisible'
          : 'opacity-100 translate-y-0 pointer-events-auto visible'
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-10 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
        {/* Zone 1 (Left): Mobile menu trigger + Desktop primary navigation */}
        <div className="flex items-center justify-start min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-white hover:bg-white/10 transition-colors shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-4 lg:gap-6 min-w-0"
          >
            <Link to="/" className={navLinkClass(location.pathname === '/')}>
              Inicio
            </Link>
            <Link
              to="/posters"
              className={navLinkClass(
                location.pathname === '/posters' && !location.pathname.includes('/posters/')
              )}
            >
              Tienda
            </Link>
            <Link
              to="/artistas"
              className={navLinkClass(location.pathname === '/artistas')}
            >
              Artistas
            </Link>

            <div ref={socialMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSocialMenuOpen((v) => !v)}
                aria-expanded={socialMenuOpen}
                aria-haspopup="menu"
                data-testid="social-menu-trigger"
                className={`inline-flex items-center gap-1 pb-0.5 text-sm whitespace-nowrap shrink-0 transition-colors ${
                  socialMenuOpen
                    ? 'text-white font-semibold'
                    : 'text-white/70 hover:text-white font-medium'
                }`}
              >
                <span>Redes sociales</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    socialMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {socialMenuOpen && (
                <div
                  role="menu"
                  aria-label="Redes sociales en Instagram"
                  className="absolute left-0 mt-3 w-60 rounded-2xl bg-[#0F0F12] border border-white/12 shadow-2xl z-50 p-1.5 space-y-0.5"
                >
                  {SOCIAL_LINKS.map((item) => (
                    <a
                      key={item.handle}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setSocialMenuOpen(false)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-white/90 hover:bg-white/10 transition-colors flex items-center justify-between gap-3"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Instagram className="w-4 h-4 text-white/60 shrink-0" strokeWidth={1.75} />
                        <span className="font-medium truncate">{item.handle}</span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-white/45 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {isAdmin && (
              <Link
                to="/admin"
                className={navLinkClass(location.pathname.startsWith('/admin'))}
              >
                Admin
              </Link>
            )}
          </nav>
        </div>

        {/* Zone 2 (Center): Centered Brand Logo */}
        <div className="flex items-center justify-center shrink-0">
          <Link
            to="/"
            aria-label="Inicio"
            data-testid="header-brand-logo"
            className="inline-flex items-center justify-center rounded-xl px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <img
              src="/src/assets/images/logo-j2.png"
              alt="Logo J2"
              className="h-10 sm:h-11 w-auto object-contain select-none transition-transform duration-200 hover:scale-105"
              draggable={false}
            />
          </Link>
        </div>

        {/* Zone 3 (Right): Search, Account, Cart */}
        <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={searchOpen ? 'Cerrar buscador' : 'Buscar pósters'}
            aria-expanded={searchOpen}
            className="w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden lg:inline">Buscar</span>
          </button>

          <Link
            to="/cuenta"
            aria-label="Cuenta de usuario"
            className="w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <UserIcon className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden lg:inline">
              {user ? user.displayName?.split(' ')[0] || 'Cuenta' : 'Cuenta'}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Abrir cesta con ${cartTotals.itemCount} productos`}
            className="h-9 sm:h-10 px-2.5 sm:px-4 rounded-xl flex items-center gap-1.5 sm:gap-2 text-sm font-medium bg-white text-[#0A0A0A] hover:bg-white/90 transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Cesta</span>
            <span className="font-num text-xs" data-testid="cart-count">
              ({cartTotals.itemCount})
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Dark Search Bar */}
      {searchOpen && (
        <div className="border-t border-white/[0.08] bg-[#0B0B0E]">
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center gap-3"
          >
            <label htmlFor="store-search-input" className="sr-only">
              Buscar pósters por nombre, artista, categoría o etiqueta
            </label>
            <div className="flex-1 flex items-center gap-2.5 bg-[#151519] border border-white/12 rounded-xl px-3.5 h-11">
              <Search className="w-4 h-4 text-white/50 shrink-0" strokeWidth={1.75} />
              <input
                id="store-search-input"
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (location.pathname !== '/' && !location.pathname.startsWith('/posters')) {
                    navigate('/');
                  } else if (location.pathname === '/' && e.target.value.trim()) {
                    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                placeholder="Buscar por nombre del póster, artista, categoría o tag..."
                className="w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="text-xs font-medium text-white/60 hover:text-white whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-white/10"
                >
                  Limpiar
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Cerrar búsqueda"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile Dark Menu Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Menú móvil"
          className="md:hidden border-t border-white/10 bg-[#0A0A0D] px-4 py-4 flex flex-col gap-1"
        >
          <Link
            to="/"
            className="py-3 px-2 text-base font-medium text-white border-b border-white/[0.08]"
          >
            Inicio
          </Link>
          <Link
            to="/posters"
            className="py-3 px-2 text-base font-medium text-white border-b border-white/[0.08]"
          >
            Tienda
          </Link>
          <Link
            to="/artistas"
            className="py-3 px-2 text-base font-medium text-white border-b border-white/[0.08]"
          >
            Artistas
          </Link>
          <Link
            to="/cuenta"
            className="py-3 px-2 text-base font-medium text-white border-b border-white/[0.08]"
          >
            {user ? 'Mi cuenta y pedidos' : 'Iniciar sesión / Registro'}
          </Link>

          <div className="pt-3 pb-2 px-2 space-y-2 border-b border-white/[0.08]">
            <span className="block text-xs font-semibold text-white/55">
              Redes sociales
            </span>
            <div className="flex flex-col gap-1">
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.handle}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 flex items-center justify-between text-sm font-medium text-white hover:text-white/75"
                >
                  <span className="flex items-center gap-2.5">
                    <Instagram className="w-4 h-4 text-white/60" strokeWidth={1.75} />
                    <span>{item.handle}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-white/50" />
                </a>
              ))}
            </div>
          </div>

          {isAdmin && (
            <Link to="/admin" className="py-3 px-2 text-base font-semibold text-[#ff6b52]">
              Panel de administración
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
