import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Gift,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { AttendeeProfileCard } from '@/src/components/AttendeeProfileCard';
import { Ranking } from '@/src/components/Ranking';
import { useToast } from '@/src/components/Toast';
import { useAuth } from '@/src/context/AuthContext';
import { useOfflineSync } from '@/src/context/OfflineSyncContext';
import {
  buildCertificateData,
  downloadCertificatePdf,
  downloadCertificatePng,
  isSubmissionCertificateEligible,
} from '@/src/lib/certificateGenerator';
import {
  subscribeActiveEvents,
  subscribeUserSubmissions,
} from '@/src/lib/firestoreService';
import { cacheEventSnapshot, getAllCachedEventSnapshots } from '@/src/lib/offlineDb';
import { formatDateTime } from '@/src/lib/utils';
import type { EventItem, Submission } from '@/src/types';
import { MERCH_BANNER_IMAGE, STATUS_META } from '@/src/types';

interface HomePortalProps {
  onOpenEvent: (slug: string) => void;
  onOpenAdmin: () => void;
}

export function HomePortal({ onOpenEvent, onOpenAdmin }: HomePortalProps) {
  const { user, authReady, isAdmin, signingIn, authError, loginWithGoogle, logout } = useAuth();
  const { showToast } = useToast();
  const { isOnline, pendingItems, syncing, syncNow } = useOfflineSync();

  const [activeEvents, setActiveEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  const [myPasses, setMyPasses] = useState<Submission[]>([]);
  const [passesLoading, setPassesLoading] = useState(false);

  const [codeInput, setCodeInput] = useState('');
  const [imgFailed, setImgFailed] = useState(false);
  const [certBusyKey, setCertBusyKey] = useState<string | null>(null);

  const handleQuickCertificateDownload = async (
    pass: Submission,
    format: 'pdf' | 'png'
  ) => {
    const busyId = `${pass.id}:${format}`;
    setCertBusyKey(busyId);
    try {
      const matchedEvent = activeEvents.find((e) => e.slug === pass.eventId) ?? null;
      const certData = buildCertificateData(pass, matchedEvent, null);
      if (format === 'pdf') {
        await downloadCertificatePdf(certData);
        showToast('Certificado descargado en formato PDF.', 'success');
      } else {
        await downloadCertificatePng(certData);
        showToast('Certificado descargado como imagen PNG.', 'success');
      }
    } catch {
      showToast('No se pudo generar el certificado en este momento.', 'error');
    } finally {
      setCertBusyKey(null);
    }
  };

  const myPendingOffline = pendingItems.filter(
    (item) => item.userId === null || (user && item.userId === user.uid)
  );

  useEffect(() => {
    let active = true;
    setEventsLoading(true);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void getAllCachedEventSnapshots().then((cachedList) => {
        if (!active || cachedList.length === 0) return;
        setActiveEvents(
          cachedList
            .filter((c) => c.status === 'active')
            .map((c) => ({
              id: c.slug,
              slug: c.slug,
              title: c.title,
              description: c.description,
              merchName: c.merchName,
              merchStock: c.merchStock,
              eventDate: c.eventDate,
              location: c.location,
              feedbackPrompt: c.feedbackPrompt,
              status: c.status,
              createdBy: c.createdBy,
              createdAt: null,
              updatedAt: null,
            }))
        );
        setEventsLoading(false);
      });
    }

    const unsub = subscribeActiveEvents(
      (list) => {
        if (!active) return;
        setActiveEvents(list);
        setEventsLoading(false);
        for (const evt of list) {
          void cacheEventSnapshot({
            slug: evt.slug,
            title: evt.title,
            description: evt.description,
            merchName: evt.merchName,
            merchStock: evt.merchStock,
            eventDate: evt.eventDate,
            location: evt.location,
            feedbackPrompt: evt.feedbackPrompt,
            status: evt.status,
            createdBy: evt.createdBy,
            cachedAt: Date.now(),
          });
        }
      },
      () => {
        if (!active) return;
        void getAllCachedEventSnapshots().then((cachedList) => {
          if (!active) return;
          if (cachedList.length > 0) {
            setActiveEvents(
              cachedList
                .filter((c) => c.status === 'active')
                .map((c) => ({
                  id: c.slug,
                  slug: c.slug,
                  title: c.title,
                  description: c.description,
                  merchName: c.merchName,
                  merchStock: c.merchStock,
                  eventDate: c.eventDate,
                  location: c.location,
                  feedbackPrompt: c.feedbackPrompt,
                  status: c.status,
                  createdBy: c.createdBy,
                  createdAt: null,
                  updatedAt: null,
                }))
            );
          }
          setEventsLoading(false);
        });
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setMyPasses([]);
      setPassesLoading(false);
      return;
    }
    setPassesLoading(true);
    const unsub = subscribeUserSubmissions(
      user.uid,
      (list) => {
        setMyPasses(list);
        setPassesLoading(false);
      },
      () => {
        setPassesLoading(false);
      }
    );
    return unsub;
  }, [authReady, user]);

  const handleJumpToEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = codeInput.trim();
    if (!raw) return;
    try {
      if (raw.includes('event=')) {
        const parsed = new URL(raw.startsWith('http') ? raw : `https://example.com/${raw}`);
        const slugParam = parsed.searchParams.get('event');
        if (slugParam) {
          onOpenEvent(slugParam.trim().toLowerCase());
          return;
        }
      }
    } catch {
      // Fallback to direct slug
    }
    onOpenEvent(raw.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#242B35] bg-[#090B0E]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-[#F3F5F7] whitespace-nowrap shrink-0"
          >
            PoW Pass
          </a>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#9CA3AF]">
            <a
              href="#eventos"
              className="hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Eventos activos
            </a>
            <a
              href="#ranking"
              className="hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Ranking
            </a>
            <a
              href="#como-funciona"
              className="hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            {user && (
              <>
                <a
                  href="#mi-perfil"
                  className="hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
                >
                  Mi perfil
                </a>
                <a
                  href="#mis-pases"
                  className="hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
                >
                  Mis pases
                </a>
              </>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                Abrir Panel Admin
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#364150] hover:text-[#F3F5F7] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                Iniciar sesión
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-16">
        {/* Hero Split (items-stretch, balanced 2-column composition) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
            <div className="space-y-5">
              <p className="text-sm font-medium text-[#A3E635]">
                Proof of Work presencial · Validación y merch en tiempo real
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#F3F5F7] leading-[1.08]">
                Convierte los avances de tu evento en merch verificada
              </h1>
              <p className="text-base text-[#9CA3AF] leading-relaxed max-w-xl">
                Crea un enlace con código QR para tu charla o workshop, recibe repositorios de
                GitHub, despliegues en Vercel o Netlify y feedback de la jornada, y habilita el
                pase digital de cada asistente para retirar su merch en el stand.
              </p>
            </div>

            <div className="space-y-4">
              {/* Direct Slug / Code Jumper */}
              <form onSubmit={handleJumpToEvent} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Ingresa el código o enlace del evento (ej. build-day-2026)"
                  className="flex-1 px-4 py-3 min-h-[48px] rounded-xl bg-[#11151B] border border-[#242B35] text-sm font-mono text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0"
                >
                  Entrar al evento
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {authError && (
                <p className="text-xs text-[#FCA5A5]">{authError}</p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
                {user ? (
                  <span>
                    Sesión activa como <span className="text-[#F3F5F7]">{user.email}</span>
                    {isAdmin ? ' · Acceso administrador habilitado' : ''}
                  </span>
                ) : (
                  <span>
                    ¿Eres organizador? Inicia sesión con tu cuenta de Google autorizada para acceder
                    al Panel Admin.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Media Column */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#242B35] bg-[#11151B] min-h-[280px]">
            {!imgFailed ? (
              <img
                src={MERCH_BANNER_IMAGE}
                alt="Kit de merch oficial para builders que completan su Proof of Work"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#161B22] to-[#090B0E] flex items-center justify-center p-8">
                <Gift className="w-12 h-12 text-[#A3E635]" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B0E]/90 via-[#090B0E]/30 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 space-y-1">
              <p className="text-xs text-[#A3E635] font-medium">
                Entrega sin duplicados
              </p>
              <p className="font-display text-lg font-semibold text-[#F3F5F7]">
                Un avance verificado, un pase digital único en el stand
              </p>
            </div>
          </div>
        </section>

        {/* How it Works (Clean 3-step editorial grid without nested cards) */}
        <section id="como-funciona" className="pt-8 border-t border-[#242B35]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#A3E635]">01</p>
              <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
                Proyecta el QR al cerrar la explicación
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Cada evento genera un enlace único y una pantalla de proyección de alto contraste
                lista para escanear desde cualquier móvil.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#A3E635]">02</p>
              <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
                Los asistentes suben su Proof of Work
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Inician sesión con Google en un toque y envían su repositorio de GitHub, despliegue
                en Vercel/Netlify y feedback de la jornada.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#A3E635]">03</p>
              <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
                Aprueba y entrega merch con pase digital
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Al aprobar desde el panel, el pase del asistente se activa al instante con código
                propio para validar y marcar la entrega en el stand.
              </p>
            </div>
          </div>
        </section>

        {/* Local Offline Queue Section (Visible when offline or queued items exist in IndexedDB) */}
        {(!isOnline || myPendingOffline.length > 0) && (
          <section className="space-y-4 pt-8 border-t border-[#242B35]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F59E0B]">
                  {isOnline ? (
                    <HardDrive className="w-3.5 h-3.5" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isOnline
                      ? 'Cola local (IndexedDB)'
                      : 'Sin conexión a internet · Modo local activo'}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#F3F5F7]">
                  Envíos pendientes de sincronización
                </h2>
              </div>

              {myPendingOffline.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncing || !user}
                  onClick={() => void syncNow()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap self-start sm:self-auto disabled:opacity-50"
                >
                  {syncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {!user
                    ? 'Inicia sesión para sincronizar'
                    : isOnline
                      ? `Sincronizar ahora (${myPendingOffline.length})`
                      : 'Esperando señal...'}
                </button>
              )}
            </div>

            {myPendingOffline.length === 0 ? (
              <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 text-sm text-[#94A3B8]">
                Estás sin señal, pero puedes entrar a cualquier evento en caché y guardar tu Proof
                of Work en local. Se enviará automáticamente cuando recuperes la conexión.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myPendingOffline.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenEvent(item.eventSlug)}
                    className="text-left bg-[#11151B] border border-[#F59E0B]/40 hover:border-[#A3E635] rounded-2xl p-5 transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-base font-semibold text-[#F3F5F7] truncate">
                          {item.eventTitle}
                        </p>
                        <p className="text-xs text-[#94A3B8] truncate mt-0.5">{item.merchName}</p>
                      </div>
                      <span className="font-mono text-xs text-[#94A3B8] tabular-nums shrink-0">
                        {new Intl.DateTimeFormat('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(item.savedAt))}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-[#242B35] flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          item.syncStatus === 'error' ? 'text-[#FCA5A5]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {item.syncStatus === 'syncing' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : item.syncStatus === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5" />
                        ) : (
                          <HardDrive className="w-3.5 h-3.5" />
                        )}
                        {item.syncStatus === 'syncing'
                          ? 'Sincronizando...'
                          : item.syncStatus === 'error'
                            ? 'Requiere revisión'
                            : 'Guardado en local'}
                      </span>
                      <span className="text-[#A3E635] font-medium">Abrir envío →</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Attendee Professional Profile (Visible when logged in) */}
        {user && (
          <section id="mi-perfil" className="space-y-5 pt-8 border-t border-[#242B35]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3F5F7]">
                Mi perfil profesional
              </h2>
              <p className="text-sm text-[#94A3B8] mt-0.5">
                Vincula tu usuario de GitHub o portafolio personal para que tus envíos muestren tu
                identidad profesional al equipo organizador.
              </p>
            </div>
            <AttendeeProfileCard />
          </section>
        )}

        {/* My Digital Passes (Visible when logged in) */}
        {user && (
          <section id="mis-pases" className="space-y-5 pt-8 border-t border-[#242B35]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#F3F5F7]">
                  Mis pases digitales
                </h2>
                <p className="text-sm text-[#94A3B8] mt-0.5">
                  Tus envíos y estados de merch sincronizados en tiempo real.
                </p>
              </div>
              <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                {myPasses.length} {myPasses.length === 1 ? 'pase' : 'pases'}
              </span>
            </div>

            {passesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-28 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
                <div className="h-28 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
              </div>
            ) : myPasses.length === 0 ? (
              <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 text-sm text-[#94A3B8]">
                Aún no enviaste ningún avance. Escanea el código QR de un evento o selecciona uno
                de los eventos activos debajo para desbloquear tu pase.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myPasses.map((pass) => {
                  const st = STATUS_META[pass.status];
                  const hasCertificate = isSubmissionCertificateEligible(pass);
                  return (
                    <div
                      key={pass.id}
                      className="bg-[#11151B] border border-[#242B35] hover:border-[#A3E635] rounded-2xl transition-colors overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenEvent(pass.eventId)}
                        className="w-full text-left p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-display text-base font-semibold text-[#F3F5F7] truncate">
                              {pass.eventTitle}
                            </p>
                            <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                              {pass.merchName}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#F3F5F7] tabular-nums shrink-0">
                            {pass.passCode}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#242B35] text-xs">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                            {pass.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                            {pass.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {pass.status === 'merch_claimed' && <Gift className="w-3.5 h-3.5" />}
                            {st.label}
                          </span>
                          <span className="text-[#64748B]">{formatDateTime(pass.updatedAt)}</span>
                        </div>
                      </button>

                      {hasCertificate && (
                        <div className="px-5 py-3 bg-[#0C0F14] border-t border-[#242B35] flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#A3E635] font-medium truncate">
                            <Award className="w-3.5 h-3.5 shrink-0" />
                            Certificado disponible
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={certBusyKey !== null}
                              onClick={() => void handleQuickCertificateDownload(pass, 'pdf')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-[#A3E635] text-[#090B0E] text-[11px] font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              {certBusyKey === `${pass.id}:pdf` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <FileText className="w-3 h-3" />
                              )}
                              PDF
                            </button>
                            <button
                              type="button"
                              disabled={certBusyKey !== null}
                              onClick={() => void handleQuickCertificateDownload(pass, 'png')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border border-[#242B35] bg-[#161B22] text-[11px] font-medium text-[#F3F5F7] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              {certBusyKey === `${pass.id}:png` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <ImageIcon className="w-3 h-3" />
                              )}
                              PNG
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Active Events Directory */}
        <section id="eventos" className="space-y-5 pt-8 border-t border-[#242B35]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3F5F7]">
                Eventos abiertos ahora
              </h2>
              <p className="text-sm text-[#94A3B8] mt-0.5">
                Selecciona una jornada activa para subir tu Proof of Work.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap"
              >
                Gestionar eventos →
              </button>
            )}
          </div>

          {eventsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-36 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
              <div className="h-36 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
            </div>
          ) : activeEvents.length === 0 ? (
            <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-8 text-center space-y-4">
              <QrCode className="w-8 h-8 text-[#64748B] mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-base font-semibold text-[#F3F5F7]">
                  No hay eventos activos publicados todavía
                </p>
                <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
                  {isAdmin
                    ? 'Abre el Panel Admin para crear el primer evento y generar su código QR.'
                    : 'Cuando el organizador publique un evento, aparecerá aquí o podrás ingresar directamente escaneando el QR.'}
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors"
                >
                  Crear primer evento en Panel Admin
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeEvents.map((evt) => (
                <button
                  key={evt.slug}
                  type="button"
                  onClick={() => onOpenEvent(evt.slug)}
                  className="text-left bg-[#11151B] border border-[#242B35] hover:border-[#A3E635] rounded-2xl p-6 transition-colors flex flex-col justify-between gap-5 group"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                      <span className="text-[#A3E635] font-medium">Envíos abiertos</span>
                      {evt.eventDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {evt.eventDate}
                          </span>
                        </>
                      )}
                      {evt.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {evt.location}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#F3F5F7] group-hover:text-[#A3E635] transition-colors">
                      {evt.title}
                    </h3>
                    <p className="text-sm text-[#9CA3AF] line-clamp-2 leading-relaxed">
                      {evt.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#242B35] flex items-center justify-between gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#F3F5F7] font-medium truncate">
                      <Gift className="w-4 h-4 text-[#A3E635] shrink-0" />
                      <span className="truncate">{evt.merchName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#A3E635] font-medium whitespace-nowrap shrink-0">
                      Subir avance
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Public Attendee Ranking */}
        <div id="ranking" className="pt-8 border-t border-[#242B35]">
          <Ranking currentUserId={user?.uid} />
        </div>
      </main>

      <footer className="border-t border-[#242B35] py-6 px-4 sm:px-6 mt-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>PoW Pass · Validación de avances y entrega de merch para eventos</span>
          <span>Sincronizado en tiempo real</span>
        </div>
      </footer>
    </div>
  );
}
