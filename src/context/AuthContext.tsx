import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, signInWithGoogle, signOutUser } from '@/src/lib/firebase';
import { emailToDocId, formatQuotaOrPermissionError } from '@/src/lib/utils';
import type { EventItem, StaffRole, UserRole } from '@/src/types';
import { BOOTSTRAP_ADMIN_EMAIL } from '@/src/types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  role: UserRole;
  isAdmin: boolean;
  isHost: boolean;
  isStaff: boolean;
  isBootstrapAdmin: boolean;
  assignedEventIds: string[];
  canManageEvent: (event: Pick<EventItem, 'slug' | 'createdBy'>) => boolean;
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
  const [role, setRole] = useState<UserRole>('participant');
  const [isBootstrapAdmin, setIsBootstrapAdmin] = useState(false);
  const [assignedEventIds, setAssignedEventIds] = useState<string[]>([]);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);

      if (!nextUser || !nextUser.email) {
        setRole('participant');
        setIsBootstrapAdmin(false);
        setAssignedEventIds([]);
        setAuthReady(true);
        return;
      }

      const normalizedEmail = nextUser.email.toLowerCase();
      const bootstrap =
        nextUser.emailVerified && normalizedEmail === BOOTSTRAP_ADMIN_EMAIL;
      setIsBootstrapAdmin(bootstrap);

      if (bootstrap) {
        setRole('admin');
        setAssignedEventIds([]);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setRole('participant');
        setAssignedEventIds([]);
        setAuthReady(true);
        return;
      }

      try {
        const adminId = emailToDocId(normalizedEmail);
        const snap = await getDoc(doc(db, 'admins', adminId));
        if (!active) return;
        const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        const matched =
          Boolean(data) && String(data?.email ?? '').toLowerCase() === normalizedEmail;
        if (matched && data) {
          const staffRole: StaffRole = data.role === 'host' ? 'host' : 'admin';
          const rawAssigned = Array.isArray(data.assignedEventIds)
            ? data.assignedEventIds.filter((s): s is string => typeof s === 'string' && s.length > 0)
            : [];
          setRole(staffRole);
          setAssignedEventIds(staffRole === 'host' ? rawAssigned : []);
        } else {
          setRole('participant');
          setAssignedEventIds([]);
        }
      } catch {
        if (!active) return;
        setRole('participant');
        setAssignedEventIds([]);
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const isAdmin = role === 'admin';
  const isHost = role === 'host';
  const isStaff = isAdmin || isHost;

  const canManageEvent = useCallback(
    (event: Pick<EventItem, 'slug' | 'createdBy'>): boolean => {
      if (isAdmin) return true;
      if (!isHost) return false;
      if (user && event.createdBy === user.uid) return true;
      if (assignedEventIds.length === 0) return true;
      return assignedEventIds.includes(event.slug);
    },
    [isAdmin, isHost, assignedEventIds, user]
  );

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
        role,
        isAdmin,
        isHost,
        isStaff,
        isBootstrapAdmin,
        assignedEventIds,
        canManageEvent,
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
