import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ha ocurrido un error inesperado en la tienda.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-[#111111] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-black/15 p-8 space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight">Algo salió mal</h1>
            <p className="text-sm text-[#666664] leading-relaxed">
              No hemos podido completar esta vista. Recarga la página o vuelve al catálogo principal.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="px-4 py-2.5 text-sm font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
              >
                Volver a la tienda
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 text-sm font-medium border border-black/15 hover:border-black transition-colors"
              >
                Recargar
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
