import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { ArtistsIndexPage } from './pages/ArtistsIndexPage';
import { CheckoutCancelPage } from './pages/CheckoutCancelPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CheckoutSuccessPage } from './pages/CheckoutSuccessPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { StorefrontPage } from './pages/StorefrontPage';

function StoreShell() {
  const [searchQuery, setSearchQuery] = useState('');
  const { cartNotice, clearCartNotice, isCartOpen } = useStore();

  return (
    <div className="min-h-screen flex flex-col bg-[#050505] text-[#F5F5F4]">
      <Header searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <StorefrontPage
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showHero
              />
            }
          />
          <Route
            path="/posters"
            element={
              <StorefrontPage
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showHero={false}
              />
            }
          />
          <Route
            path="/posters/:artistSlug"
            element={
              <StorefrontPage
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showHero={false}
              />
            }
          />
          <Route path="/posters/:artistSlug/:productSlug" element={<ProductDetailPage />} />
          <Route path="/producto/:productSlug" element={<ProductDetailPage />} />
          <Route path="/artistas" element={<ArtistsIndexPage />} />
          <Route path="/cuenta" element={<AccountPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
          <Route path="/checkout/cancel" element={<CheckoutCancelPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route
            path="*"
            element={
              <StorefrontPage
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showHero
              />
            }
          />
        </Routes>
      </div>

      <Footer />
      <CartDrawer />

      {cartNotice && !isCartOpen && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 rounded-xl bg-[#141418] text-white border border-white/15 px-4 py-3 text-xs font-medium shadow-2xl flex items-center gap-3 max-w-xs"
        >
          <span>{cartNotice}</span>
          <button
            type="button"
            onClick={clearCartNotice}
            className="text-white/70 hover:text-white"
            aria-label="Cerrar aviso"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <BrowserRouter>
            <StoreShell />
          </BrowserRouter>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
