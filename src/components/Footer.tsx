import React from 'react';

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#050505] text-[#F5F5F4]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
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
          className="font-display text-lg font-bold tracking-[-0.03em] text-white/60 hover:text-white transition-colors"
        >
          @jaime.stud
        </a>
      </div>

      <div className="border-t border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/50 text-center sm:text-left">
          <span>© {new Date().getFullYear()} @javii.designs. Todos los derechos reservados.</span>
          <span>Envío protegido en tubo rígido · Pagos seguros con Shopify</span>
        </div>
      </div>
    </footer>
  );
}

