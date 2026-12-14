import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { LogOut, ShieldCheck } from 'lucide-react';
import { mapAuthErrorMessage, useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePageMeta } from '../lib/seo';
import { formatEuro, validateShippingAddress } from '../lib/storeUtils';
import type { Order, OrderItem, ShippingAddress } from '../lib/types';

type AuthMode = 'login' | 'register' | 'reset';

export function AccountPage() {
  const {
    user,
    profile,
    authReady,
    isAdmin,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerificationEmail,
    signOutUser,
    updateShippingProfile,
  } = useAuth();

  usePageMeta({
    title: 'Mi cuenta — Javii.desings',
    description: 'Gestiona tu cuenta, dirección de envío e historial de pedidos.',
  });

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [profileName, setProfileName] = useState('');
  const [address, setAddress] = useState<ShippingAddress>({
    fullName: '',
    line1: '',
    city: '',
    postalCode: '',
    country: 'España',
    phone: '',
  });
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setProfileName(profile.name || user?.displayName || '');
      if (profile.shippingAddress) {
        setAddress({
          fullName: profile.shippingAddress.fullName || '',
          line1: profile.shippingAddress.line1 || '',
          city: profile.shippingAddress.city || '',
          postalCode: profile.shippingAddress.postalCode || '',
          country: profile.shippingAddress.country || 'España',
          phone: profile.shippingAddress.phone || '',
        });
      } else {
        setAddress((prev) => ({
          ...prev,
          fullName: prev.fullName || profile.name || '',
        }));
      }
    }
  }, [profile, user]);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      const q = query(
        collection(db, 'orders'),
        where('userId', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const loaded: Order[] = [];
      for (const orderDoc of snap.docs) {
        const data = orderDoc.data() as Omit<Order, 'id'>;
        let items: OrderItem[] = [];
        try {
          const itemsSnap = await getDocs(
            query(collection(db, 'orders', orderDoc.id, 'items'), limit(50))
          );
          items = itemsSnap.docs.map((itemDoc) => ({
            id: itemDoc.id,
            ...(itemDoc.data() as Omit<OrderItem, 'id'>),
          }));
        } catch {
          items = [];
        }
        loaded.push({ id: orderDoc.id, ...data, items });
      }
      loaded.sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds ?? 0;
        return tb - ta;
      });
      setOrders(loaded);
    } catch (error) {
      console.error('Error loading user orders:', error);
    } finally {
      setOrdersLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void loadOrders();
    } else {
      setOrders([]);
    }
  }, [authReady, user, loadOrders]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'register') {
        if (!name.trim()) {
          setAuthError('Introduce tu nombre completo.');
          setSubmitting(false);
          return;
        }
        await registerWithEmail(name, email, password);
        setAuthSuccess(
          'Cuenta creada. Hemos enviado un correo de verificación a tu dirección de email.'
        );
      } else {
        await resetPassword(email);
        setAuthSuccess(
          'Hemos enviado un enlace para restablecer tu contraseña a tu correo electrónico.'
        );
      }
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthSuccess(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    const check = validateShippingAddress(address);
    if (!check.valid) {
      setProfileFeedback(Object.values(check.errors)[0] || 'Revisa los campos.');
      return;
    }
    setProfileSaving(true);
    try {
      await updateShippingProfile(profileName || address.fullName, {
        fullName: address.fullName.trim(),
        line1: address.line1.trim(),
        city: address.city.trim(),
        postalCode: address.postalCode.trim(),
        country: address.country.trim(),
        phone: address.phone?.trim() || '',
      });
      setProfileFeedback('Datos de perfil y envío guardados correctamente.');
    } catch (err) {
      setProfileFeedback(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios.'
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleCancelPendingOrder = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'Cancelado',
        updatedAt: serverTimestamp(),
      });
      await loadOrders();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 py-16">
        <div className="h-40 rounded-2xl bg-[#F7F7F5] animate-pulse" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-[520px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="rounded-2xl border border-black/10 p-6 sm:p-8 bg-white shadow-[0_8px_30px_rgba(0,0,0,0.03)] space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]">
              {mode === 'login'
                ? 'Iniciar sesión'
                : mode === 'register'
                ? 'Crear cuenta'
                : 'Recuperar contraseña'}
            </h1>
            <p className="text-sm text-[#666664]">
              Accede para gestionar tus pedidos, dirección de envío y pagos.
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleSignIn}
            className="w-full h-11 px-4 rounded-xl border border-black/15 bg-white text-sm font-semibold text-[#111111] hover:border-[#111111] transition-colors flex items-center justify-center gap-2"
          >
            Continuar con Google
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-black/10" />
            <span className="px-3 text-xs text-[#888885]">o con tu correo</span>
            <div className="flex-grow border-t border-black/10" />
          </div>

          <div className="flex border-b border-black/10 text-sm">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setAuthError(null);
                setAuthSuccess(null);
              }}
              className={`pb-2.5 pr-4 font-medium border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-[#111111] text-[#111111]'
                  : 'border-transparent text-[#666664]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setAuthError(null);
                setAuthSuccess(null);
              }}
              className={`pb-2.5 px-4 font-medium border-b-2 transition-colors ${
                mode === 'register'
                  ? 'border-[#111111] text-[#111111]'
                  : 'border-transparent text-[#666664]'
              }`}
            >
              Registrarse
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setAuthError(null);
                setAuthSuccess(null);
              }}
              className={`pb-2.5 pl-4 font-medium border-b-2 transition-colors ${
                mode === 'reset'
                  ? 'border-[#111111] text-[#111111]'
                  : 'border-transparent text-[#666664]'
              }`}
            >
              Recuperar
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#111111]">
                  Nombre completo
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#111111]">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#111111]"
                >
                  Contraseña
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            )}

            {authError && (
              <p className="rounded-xl text-xs text-[#D9381E] bg-[#D9381E]/5 border border-[#D9381E]/20 p-3">
                {authError}
              </p>
            )}
            {authSuccess && (
              <p className="rounded-xl text-xs text-[#111111] bg-[#F7F7F5] border border-black/10 p-3">
                {authSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 px-4 rounded-xl bg-[#111111] text-white text-sm font-semibold hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Procesando...'
                : mode === 'login'
                ? 'Iniciar sesión'
                : mode === 'register'
                ? 'Crear cuenta'
                : 'Enviar enlace de recuperación'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-12">
      {/* Header */}
      <div className="border-b border-black/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111111]">
            Mi cuenta
          </h1>
          <p className="text-sm text-[#666664] mt-1">
            {user.email} · {isAdmin ? 'Administrador' : 'Cliente'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Ir al panel de administración</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-medium border border-black/15 hover:border-black transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>

      {!user.emailVerified && (
        <div className="rounded-2xl border border-[#D9381E]/30 bg-[#D9381E]/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#111111]">
            Tu correo electrónico aún no está verificado. Verifica tu bandeja de entrada para poder completar pedidos y guardar tu dirección.
          </p>
          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#111111] text-white shrink-0"
          >
            Reenviar correo
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Profile & Shipping Address */}
        <section className="lg:col-span-5 rounded-2xl border border-black/10 p-6 space-y-5 bg-white">
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            Perfil y dirección de envío
          </h2>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#111111]">
                Nombre
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="addr-fullname" className="block text-xs font-medium text-[#111111]">
                Destinatario
              </label>
              <input
                id="addr-fullname"
                type="text"
                required
                value={address.fullName}
                onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="addr-line1" className="block text-xs font-medium text-[#111111]">
                Dirección completa
              </label>
              <input
                id="addr-line1"
                type="text"
                required
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="addr-city" className="block text-xs font-medium text-[#111111]">
                  Ciudad
                </label>
                <input
                  id="addr-city"
                  type="text"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="addr-cp" className="block text-xs font-medium text-[#111111]">
                  Código postal
                </label>
                <input
                  id="addr-cp"
                  type="text"
                  required
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="addr-country" className="block text-xs font-medium text-[#111111]">
                  País
                </label>
                <input
                  id="addr-country"
                  type="text"
                  required
                  value={address.country}
                  onChange={(e) => setAddress({ ...address, country: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="addr-phone" className="block text-xs font-medium text-[#111111]">
                  Teléfono (opcional)
                </label>
                <input
                  id="addr-phone"
                  type="tel"
                  value={address.phone || ''}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-xl text-sm border border-black/15 focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            {profileFeedback && (
              <p className="rounded-xl text-xs text-[#111111] bg-[#F7F7F5] border border-black/10 p-3">
                {profileFeedback}
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving || !user.emailVerified}
              className="w-full h-10 px-4 rounded-xl bg-[#111111] text-white text-sm font-medium hover:bg-[#2a2a2a] disabled:opacity-40 transition-colors"
            >
              {profileSaving ? 'Guardando...' : 'Guardar datos de envío'}
            </button>
          </form>
        </section>

        {/* Order History */}
        <section className="lg:col-span-7 space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold text-[#111111]">
              Historial de pedidos
            </h2>
            <span className="font-mono text-xs text-[#666664] tabular-nums">
              {orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'}
            </span>
          </div>

          {ordersLoading ? (
            <div className="space-y-3">
              <div className="h-28 rounded-2xl bg-[#F7F7F5] animate-pulse" />
              <div className="h-28 rounded-2xl bg-[#F7F7F5] animate-pulse" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-black/10 bg-[#F7F7F5] p-10 text-center space-y-3">
              <p className="text-sm text-[#666664]">Todavía no has realizado ningún pedido.</p>
              <Link
                to="/posters"
                className="inline-block rounded-xl px-5 py-2.5 text-sm font-medium bg-[#111111] text-white"
              >
                Ver catálogo de pósters
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <article key={order.id} className="rounded-2xl border border-black/10 p-5 space-y-4 bg-white">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black/10 pb-3">
                    <div>
                      <span className="font-mono text-sm font-semibold text-[#111111]">
                        {order.orderNumber}
                      </span>
                      <span className="text-xs text-[#666664] ml-3">
                        Estado: <strong className="text-[#111111]">{order.status}</strong> · Pago:{' '}
                        {order.paymentStatus === 'paid'
                          ? 'Pagado'
                          : order.paymentStatus === 'refunded'
                          ? 'Reembolsado'
                          : 'Pendiente'}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#111111]">
                      {formatEuro(order.total)}
                    </span>
                  </div>

                  {order.items && order.items.length > 0 && (
                    <ul className="space-y-2 text-sm">
                      {order.items.map((item, idx) => (
                        <li key={item.id || idx} className="flex items-center justify-between gap-3">
                          <span className="text-[#111111]">
                            <span className="font-mono text-xs text-[#666664] mr-2">
                              {item.quantity}×
                            </span>
                            {item.productName}{' '}
                            <span className="text-xs text-[#666664]">({item.artistName})</span>
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#666664]">
                            {formatEuro(item.price * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="pt-2 border-t border-black/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#666664]">
                    <span>
                      Envío a {order.shippingAddress.fullName}, {order.shippingAddress.line1},{' '}
                      {order.shippingAddress.postalCode} {order.shippingAddress.city}
                    </span>

                    {order.status === 'Pendiente' && (
                      <button
                        type="button"
                        onClick={() => void handleCancelPendingOrder(order.id)}
                        className="text-[#D9381E] font-medium hover:underline"
                      >
                        Cancelar pedido
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
