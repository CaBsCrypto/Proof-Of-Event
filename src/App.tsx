import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Loader2, LogIn, ShieldAlert } from 'lucide-react';
import { AttendeeEventView } from '@/src/components/AttendeeEventView';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { HomePortal } from '@/src/components/HomePortal';
import { ToastProvider } from '@/src/components/Toast';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { OfflineSyncProvider } from '@/src/context/OfflineSyncContext';
import { subscribeActiveEvents } from '@/src/lib/firestoreService';
import { getAllCachedEventSnapshots } from '@/src/lib/offlineDb';
import { singleActiveEventSlug } from '@/src/lib/eventEntry';

const AdminDashboard = lazy(() =>
  import('@/src/components/AdminDashboard').then(({ AdminDashboard }) => ({ default: AdminDashboard })),
);
const CertificateVerificationView = lazy(() =>
  import('@/src/components/CertificateVerificationView').then(({ CertificateVerificationView }) => ({ default: CertificateVerificationView })),
);

function RouteLoading() {
  return <div role="status" className="min-h-screen grid place-items-center text-sm text-[#B7BDC6]">Cargando sección…</div>;
}

type RouteState =
  | { view: 'direct' }
  | { view: 'portal' }
  | { view: 'admin' }
  | { view: 'event'; slug: string }
  | { view: 'verify'; passCode: string };

function readRouteFromUrl(): RouteState {
  const params = new URLSearchParams(window.location.search);
  const verifyCode = params.get('verify')?.trim().toUpperCase();
  if (verifyCode) {
    return { view: 'verify', passCode: verifyCode };
  }
  const eventSlug = params.get('event')?.trim().toLowerCase();
  if (eventSlug) {
    return { view: 'event', slug: eventSlug };
  }
  const viewParam = params.get('view')?.trim().toLowerCase();
  if (viewParam === 'admin' || viewParam === 'host' || window.location.hash === '#admin') {
    return { view: 'admin' };
  }
  if (viewParam === 'portal') {
    return { view: 'portal' };
  }
  return { view: 'direct' };
}

function AppRouter() {
  const { user, authReady, isStaff, signingIn, loginWithGoogle } = useAuth();
  const [route, setRoute] = useState<RouteState>(() => readRouteFromUrl());
  const [directEventSlug, setDirectEventSlug] = useState<string | null>(null);
  const [directResolving, setDirectResolving] = useState<boolean>(
    () => readRouteFromUrl().view === 'direct'
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Direct-to-task entry: when visiting bare '/', jump straight into the active event's submission form
  useEffect(() => {
    if (route.view !== 'direct') {
      setDirectResolving(false);
      return;
    }

    let active = true;
    setDirectResolving(true);

    const resolveFromCache = async () => {
      const cached = await getAllCachedEventSnapshots().catch(() => []);
      if (!active) return;
      setDirectEventSlug(singleActiveEventSlug(cached));
      setDirectResolving(false);
    };

    if (!navigator.onLine) void resolveFromCache();

    const unsub = subscribeActiveEvents(
      (list) => {
        if (!active) return;
        setDirectEventSlug(singleActiveEventSlug(list));
        setDirectResolving(false);
      },
      () => void resolveFromCache(),
    );

    return () => {
      active = false;
      unsub();
    };
  }, [route.view]);

  const navigatePortal = useCallback(() => {
    window.history.pushState({}, '', '/?view=portal');
    setRoute({ view: 'portal' });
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

  const navigateVerify = useCallback((passCode: string) => {
    const clean = passCode.trim().toUpperCase();
    if (!clean) return;
    window.history.pushState({}, '', `/?verify=${encodeURIComponent(clean)}`);
    setRoute({ view: 'verify', passCode: clean });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (route.view === 'verify') {
    return (
      <Suspense fallback={<RouteLoading />}>
        <CertificateVerificationView
          initialPassCode={route.passCode}
          onNavigateHome={navigatePortal}
          onVerifyAnother={navigateVerify}
        />
      </Suspense>
    );
  }

  if (route.view === 'event') {
    return (
      <AttendeeEventView
        key={route.slug}
        eventSlug={route.slug}
        onNavigateHome={navigatePortal}
        onOpenAdmin={navigateAdmin}
      />
    );
  }

  if (route.view === 'admin') {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex items-center justify-center gap-3 text-sm text-[#848E9C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F0B90B]" />
          Verificando permisos de administrador...
        </div>
      );
    }

    if (!user) {
      return (
        <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-5">
            <h1 className="font-display text-2xl font-bold text-[#EAECEF]">
              Acceso al Panel Admin
            </h1>
            <p className="text-sm text-[#848E9C] leading-relaxed">
              Inicia sesión con tu cuenta de Google autorizada para crear eventos, proyectar
              códigos QR y confirmar entregas de merch.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors disabled:opacity-60"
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
                onClick={navigatePortal}
                className="px-4 py-3 min-h-[46px] rounded-xl border border-[#2B3139] text-sm font-medium text-[#848E9C] hover:text-[#EAECEF] transition-colors"
              >
                Portal
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!isStaff) {
      return (
        <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5 text-[#F59E0B]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-lg font-bold text-[#EAECEF]">
                Acceso restringido a Admins y Hosts
              </h1>
            </div>
            <p className="text-sm text-[#848E9C] leading-relaxed">
              La cuenta <span className="text-[#EAECEF] font-mono">{user.email}</span> tiene rol de{' '}
              <span className="text-[#EAECEF]">Participante de evento</span>. Pide a un
              administrador que te autorice como <span className="text-[#EAECEF]">Host de evento</span>{' '}
              o <span className="text-[#EAECEF]">Administrador</span> en Equipo y roles.
            </p>
            <button
              type="button"
              onClick={navigatePortal}
              className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
            >
              Volver al portal
            </button>
          </div>
        </div>
      );
    }

    return (
      <Suspense fallback={<RouteLoading />}>
        <AdminDashboard
          onNavigateHome={navigatePortal}
          onOpenEventAsAttendee={navigateEvent}
        />
      </Suspense>
    );
  }

  if (route.view === 'direct') {
    if (directResolving) {
      return (
        <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex items-center justify-center gap-3 text-sm text-[#848E9C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F0B90B]" />
          Cargando tarea del evento...
        </div>
      );
    }

    if (directEventSlug) {
      return (
        <AttendeeEventView
          key={directEventSlug}
          eventSlug={directEventSlug}
          onNavigateHome={navigatePortal}
          onOpenAdmin={navigateAdmin}
        />
      );
    }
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
