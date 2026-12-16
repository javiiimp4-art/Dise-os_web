import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export function Footer() {
  const { artists } = useStore();

  return (
    <footer className="border-t border-white/[0.08] bg-[#050505] text-[#F5F5F4]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="flex flex-col items-start gap-1.5">
          <a
            href="https://www.instagram.com/javii.designs/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-display text-lg font-bold tracking-[-0.03em] text-white hover:opacity-75 transition-opacity"
          >
            @javii.designs
          </a>
          <a
            href="https://www.instagram.com/jaime.stud/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-display text-lg font-bold tracking-[-0.03em] text-white/55 hover:text-white transition-colors"
          >
            @jaime.stud
          </a>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-white">Artistas</h3>
          <ul className="space-y-2 text-sm text-white/60">
            {artists.slice(0, 6).map((artist) => (
              <li key={artist.id}>
                <Link
                  to={`/posters/${artist.slug}`}
                  className="hover:text-white transition-colors"
                >
                  {artist.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-white">Tienda</h3>
          <ul className="space-y-2 text-sm text-white/60">
            <li>
              <Link to="/posters" className="hover:text-white transition-colors">
                Todos los pósters
              </Link>
            </li>
            <li>
              <Link to="/artistas" className="hover:text-white transition-colors">
                Índice de artistas
              </Link>
            </li>
            <li>
              <Link to="/cuenta" className="hover:text-white transition-colors">
                Mi cuenta y pedidos
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-white/50">
          <span>© {new Date().getFullYear()} @javii.designs. Todos los derechos reservados.</span>
          <span>Envío protegido en tubo rígido · Pagos seguros con Stripe</span>
        </div>
      </div>
    </footer>
  );
}
