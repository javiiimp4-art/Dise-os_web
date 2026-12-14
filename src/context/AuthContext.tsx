import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { ShippingAddress, UserProfile } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateShippingProfile: (name: string, shippingAddress: ShippingAddress) => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function mapAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo electrónico o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta registrada con este correo electrónico.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Introduce un correo electrónico válido.';
    case 'auth/popup-closed-by-user':
      return 'Se cerró la ventana de inicio de sesión antes de completar el acceso.';
    case 'auth/operation-not-allowed':
      return 'El inicio de sesión con correo y contraseña aún no está activado en la consola de Firebase. Puedes iniciar sesión con Google o activarlo siguiendo el README.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.';
    default:
      return err instanceof Error ? err.message : 'Ha ocurrido un error de autenticación.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminDocExists, setAdminDocExists] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const syncUserProfile = useCallback(async (firebaseUser: User) => {
    const userPath = `users/${firebaseUser.uid}`;
    try {
      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);

      let adminRegistry = false;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        adminRegistry = adminSnap.exists();
      } catch {
        adminRegistry = false;
      }
      setAdminDocExists(adminRegistry);

      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else if (firebaseUser.emailVerified && firebaseUser.email) {
        const displayName =
          firebaseUser.displayName?.trim() ||
          firebaseUser.email.split('@')[0] ||
          'Cliente';
        const initialProfile: UserProfile = {
          uid: firebaseUser.uid,
          name: displayName,
          email: firebaseUser.email,
          role: 'customer',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, initialProfile);
        setProfile(initialProfile);
      } else {
        setProfile({
          uid: firebaseUser.uid,
          name: firebaseUser.displayName || 'Cliente',
          email: firebaseUser.email || '',
          role: 'customer',
        });
      }
    } catch (error) {
      if ((error as { message?: string })?.message?.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }
      console.error('Error syncing user profile:', error);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await syncUserProfile(firebaseUser);
      } else {
        setProfile(null);
        setAdminDocExists(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (adminDocExists ||
        profile?.role === 'admin' ||
        (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase())
  );

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const updateShippingProfile = async (name: string, shippingAddress: ShippingAddress) => {
    if (!user) return;
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          name: name.trim(),
          email: user.email || '',
          role: 'customer',
          shippingAddress,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          name: name.trim(),
          shippingAddress,
          updatedAt: serverTimestamp(),
        });
      }
      setProfile((prev) =>
        prev
          ? { ...prev, name: name.trim(), shippingAddress }
          : {
              uid: user.uid,
              name: name.trim(),
              email: user.email || '',
              role: 'customer',
              shippingAddress,
            }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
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
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
