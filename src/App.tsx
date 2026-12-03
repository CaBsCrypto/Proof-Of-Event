import { useCallback, useEffect, useState } from 'react';
import { Loader2, LogIn, ShieldAlert } from 'lucide-react';
import { AdminDashboard } from '@/src/components/AdminDashboard';
import { AttendeeEventView } from '@/src/components/AttendeeEventView';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { HomePortal } from '@/src/components/HomePortal';
import { ToastProvider } from '@/src/components/Toast';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { OfflineSyncProvider } from '@/src/context/OfflineSyncContext';

type RouteState =
  | { view: 'home' }
  | { view: 'admin' }
  | { view: 'event'; slug: string };

function readRouteFromUrl(): RouteState {
  const params = new URLSearchParams(window.location.search);
  const eventSlug = params.get('event')?.trim().toLowerCase();
  if (eventSlug) {
    return { view: 'event', slug: eventSlug };
  }
  if (params.get('view') === 'admin' || window.location.hash === '#admin') {
    return { view: 'admin' };
  }
  return { view: 'home' };
}

function AppRouter() {
  const { user, authReady, isAdmin, signingIn, loginWithGoogle } = useAuth();
  const [route, setRoute] = useState<RouteState>(() => readRouteFromUrl());

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRoute({ view: 'home' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateAdmin = useCallback(() => {
    window.history.pushState({}, '', '/?view=admin');
    setRoute({ view: 'admin' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateEvent = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase();
    if (!clean) return;
    window.history.pushState({}, '', `/?event=${encodeURIComponent(clean)}`);
    setRoute({ view: 'event', slug: clean });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (route.view === 'event') {
    return (
      <AttendeeEventView
        eventSlug={route.slug}
        onNavigateHome={navigateHome}
        onOpenAdmin={navigateAdmin}
      />
    );
  }

  if (route.view === 'admin') {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin text-[#A3E635]" />
          Verificando permisos de administrador...
        </div>
      );
    }

    if (!user) {
      return (
        <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11151B] border border-[#242B35] rounded-2xl p-6 sm:p-8 space-y-5">
            <h1 className="font-display text-2xl font-bold text-[#F3F5F7]">
              Acceso al Panel Admin
            </h1>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              Inicia sesión con tu cuenta de Google autorizada para crear eventos, proyectar
              códigos QR y confirmar entregas de merch.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                Continuar con Google
              </button>
              <button
                type="button"
                onClick={navigateHome}
                className="px-4 py-3 min-h-[46px] rounded-xl border border-[#242B35] text-sm font-medium text-[#9CA3AF] hover:text-[#F3F5F7] transition-colors"
              >
                Inicio
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11151B] border border-[#242B35] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5 text-[#F59E0B]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-lg font-bold text-[#F3F5F7]">
                Acceso restringido a organizadores
              </h1>
            </div>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              La cuenta <span className="text-[#F3F5F7] font-mono">{user.email}</span> no está
              autorizada como administradora. Pide al organizador principal que agregue tu correo
              en la sección Equipo Admin.
            </p>
            <button
              type="button"
              onClick={navigateHome}
              className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors"
            >
              Volver a la portada
            </button>
          </div>
        </div>
      );
    }

    return (
      <AdminDashboard
        onNavigateHome={navigateHome}
        onOpenEventAsAttendee={navigateEvent}
      />
    );
  }

  return (
    <HomePortal
      onOpenEvent={navigateEvent}
      onOpenAdmin={navigateAdmin}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <OfflineSyncProvider>
            <AppRouter />
          </OfflineSyncProvider>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
