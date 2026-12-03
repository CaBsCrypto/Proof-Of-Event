import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, signInWithGoogle, signOutUser } from '@/src/lib/firebase';
import { emailToDocId, formatQuotaOrPermissionError } from '@/src/lib/utils';
import { BOOTSTRAP_ADMIN_EMAIL } from '@/src/types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isBootstrapAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBootstrapAdmin, setIsBootstrapAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);

      if (!nextUser || !nextUser.email) {
        setIsAdmin(false);
        setIsBootstrapAdmin(false);
        setAuthReady(true);
        return;
      }

      const normalizedEmail = nextUser.email.toLowerCase();
      const bootstrap =
        nextUser.emailVerified && normalizedEmail === BOOTSTRAP_ADMIN_EMAIL;
      setIsBootstrapAdmin(bootstrap);

      if (bootstrap) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      try {
        const adminId = emailToDocId(normalizedEmail);
        const snap = await getDoc(doc(db, 'admins', adminId));
        if (!active) return;
        const matched =
          snap.exists() &&
          String(snap.data()?.email ?? '').toLowerCase() === normalizedEmail;
        setIsAdmin(matched);
      } catch {
        if (!active) return;
        setIsAdmin(false);
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(formatQuotaOrPermissionError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOutUser();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isBootstrapAdmin,
        signingIn,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
