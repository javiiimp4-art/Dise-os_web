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
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const socialMenuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const isHomeHero = location.pathname === '/';
  const [overHero, setOverHero] = useState(() =>
    typeof window !== 'undefined' ? isHomeHero && window.scrollY < Math.max(200, window.innerHeight - 96) : isHomeHero
  );

  useEffect(() => {
    setMobileMenuOpen(false);
    setSocialMenuOpen(false);
    if (!isHomeHero) {
      setOverHero(false);
      return;
    }
    const updateHeroScroll = () => {
      setOverHero(window.scrollY < Math.max(200, window.innerHeight - 96));
    };
    updateHeroScroll();
    window.addEventListener('scroll', updateHeroScroll, { passive: true });
    window.addEventListener('resize', updateHeroScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateHeroScroll);
      window.removeEventListener('resize', updateHeroScroll);
    };
  }, [isHomeHero, location.pathname, location.search]);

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

  const isDarkBar = isHomeHero && overHero && !searchOpen && !mobileMenuOpen;

  const navLinkClass = (active: boolean) =>
    `text-sm whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
      isDarkBar
        ? active
          ? 'text-white font-semibold border-b border-white'
          : 'text-white/70 hover:text-white font-medium'
        : active
        ? 'text-[#111111] font-semibold border-b border-[#111111]'
        : 'text-[#666664] hover:text-[#111111] font-medium'
    }`;

  return (
    <header
      className={`${
        isHomeHero ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } z-40 backdrop-blur-md border-b transition-colors duration-200 ${
        isDarkBar
          ? 'bg-[#050505]/75 border-white/[0.08] text-white'
          : 'bg-white/95 border-black/[0.08] text-[#111111]'
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            className={`md:hidden w-11 h-11 -ml-2 rounded-xl flex items-center justify-center transition-colors ${
              isDarkBar ? 'text-white hover:bg-white/10' : 'text-[#111111] hover:bg-black/5'
            }`}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link
            to="/"
            className={`font-display text-lg sm:text-xl font-bold tracking-[-0.03em] whitespace-nowrap shrink-0 transition-colors ${
              isDarkBar ? 'text-white' : 'text-[#111111]'
            }`}
          >
            @javii.designs
          </Link>
        </div>

        {/* Zone 2: Primary text navigation */}
        <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7">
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
                isDarkBar
                  ? socialMenuOpen
                    ? 'text-white font-semibold'
                    : 'text-white/70 hover:text-white font-medium'
                  : socialMenuOpen
                  ? 'text-[#111111] font-semibold'
                  : 'text-[#666664] hover:text-[#111111] font-medium'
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
                className="absolute left-0 mt-3 w-60 rounded-2xl bg-white border border-black/10 shadow-xl z-50 p-1.5 space-y-0.5"
              >
                {SOCIAL_LINKS.map((item) => (
                  <a
                    key={item.handle}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setSocialMenuOpen(false)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm text-[#111111] hover:bg-[#F5F5F3] transition-colors flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Instagram className="w-4 h-4 text-[#666664] shrink-0" strokeWidth={1.75} />
                      <span className="font-medium truncate">{item.handle}</span>
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#888885] shrink-0" />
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

        {/* Zone 3: Search, Account, Cart */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={searchOpen ? 'Cerrar buscador' : 'Buscar pósters'}
            aria-expanded={searchOpen}
            className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              isDarkBar ? 'text-white hover:bg-white/10' : 'text-[#111111] hover:bg-black/5'
            }`}
          >
            <Search className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Buscar</span>
          </button>

          <Link
            to="/cuenta"
            aria-label="Cuenta de usuario"
            className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              isDarkBar ? 'text-white hover:bg-white/10' : 'text-[#111111] hover:bg-black/5'
            }`}
          >
            <UserIcon className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">
              {user ? user.displayName?.split(' ')[0] || 'Cuenta' : 'Cuenta'}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Abrir cesta con ${cartTotals.itemCount} productos`}
            className={`h-10 px-3 sm:px-4 rounded-xl flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              isDarkBar
                ? 'bg-white text-[#111111] hover:bg-white/90'
                : 'bg-[#111111] text-white hover:bg-[#2a2a2a]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Cesta</span>
            <span className="font-num text-xs" data-testid="cart-count">
              ({cartTotals.itemCount})
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-black/[0.08] bg-[#F7F7F5]">
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex items-center gap-3"
          >
            <label htmlFor="store-search-input" className="sr-only">
              Buscar pósters por nombre, artista, categoría o etiqueta
            </label>
            <div className="flex-1 flex items-center gap-2.5 bg-white border border-black/10 rounded-xl px-3.5 h-11">
              <Search className="w-4 h-4 text-[#666664] shrink-0" strokeWidth={1.75} />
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
                className="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#888885] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="text-xs font-medium text-[#666664] hover:text-[#111111] whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-black/5"
                >
                  Limpiar
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Cerrar búsqueda"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#666664] hover:text-[#111111] hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Menú móvil"
          className="md:hidden border-t border-black/10 bg-white px-4 py-4 flex flex-col gap-1"
        >
          <Link
            to="/"
            className="py-3 px-2 text-base font-medium text-[#111111] border-b border-black/5"
          >
            Inicio
          </Link>
          <Link
            to="/posters"
            className="py-3 px-2 text-base font-medium text-[#111111] border-b border-black/5"
          >
            Tienda
          </Link>
          <Link
            to="/artistas"
            className="py-3 px-2 text-base font-medium text-[#111111] border-b border-black/5"
          >
            Artistas
          </Link>
          <Link
            to="/cuenta"
            className="py-3 px-2 text-base font-medium text-[#111111] border-b border-black/5"
          >
            {user ? 'Mi cuenta y pedidos' : 'Iniciar sesión / Registro'}
          </Link>

          <div className="pt-3 pb-2 px-2 space-y-2 border-b border-black/5">
            <span className="block text-xs font-semibold text-[#666664]">
              Redes sociales
            </span>
            <div className="flex flex-col gap-1">
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.handle}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 flex items-center justify-between text-sm font-medium text-[#111111] hover:text-[#666664]"
                >
                  <span className="flex items-center gap-2.5">
                    <Instagram className="w-4 h-4 text-[#666664]" strokeWidth={1.75} />
                    <span>{item.handle}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#888885]" />
                </a>
              ))}
            </div>
          </div>

          {isAdmin && (
            <Link to="/admin" className="py-3 px-2 text-base font-semibold text-[#D9381E]">
              Panel de administración
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
