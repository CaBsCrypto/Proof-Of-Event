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
import { BrandMark } from '@/src/components/BrandMark';
import { Hero } from '@/src/components/Hero';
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
import {
  AWARD_TIER_META,
  formatAssignedReward,
  STATUS_META,
  USER_ROLE_META,
} from '@/src/types';

interface HomePortalProps {
  onOpenEvent: (slug: string) => void;
  onOpenAdmin: () => void;
}

export function HomePortal({ onOpenEvent, onOpenAdmin }: HomePortalProps) {
  const { user, authReady, role, isStaff, isHost, signingIn, authError, loginWithGoogle, logout } = useAuth();
  const { showToast } = useToast();
  const { isOnline, pendingItems, syncing, syncNow } = useOfflineSync();

  const [activeEvents, setActiveEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  const [myPasses, setMyPasses] = useState<Submission[]>([]);
  const [passesLoading, setPassesLoading] = useState(false);

  const [codeInput, setCodeInput] = useState('');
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
              shirtStock: c.shirtStock ?? 0,
              bagStock: c.bagStock ?? 0,
              speedWinnersCount: c.speedWinnersCount ?? 1,
              raffleEnabled: c.raffleEnabled ?? false,
              requireScreenshot: c.requireScreenshot ?? false,
              requireGithub: c.requireGithub ?? true,
              requireDeploy: c.requireDeploy ?? true,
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
            shirtStock: evt.shirtStock,
            bagStock: evt.bagStock,
            speedWinnersCount: evt.speedWinnersCount,
            raffleEnabled: evt.raffleEnabled,
            requireScreenshot: evt.requireScreenshot,
            requireGithub: evt.requireGithub,
            requireDeploy: evt.requireDeploy,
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
                  shirtStock: c.shirtStock ?? 0,
                  bagStock: c.bagStock ?? 0,
                  speedWinnersCount: c.speedWinnersCount ?? 1,
                  raffleEnabled: c.raffleEnabled ?? false,
                  requireScreenshot: c.requireScreenshot ?? false,
                  requireGithub: c.requireGithub ?? true,
                  requireDeploy: c.requireDeploy ?? true,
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
    <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#2B3139] bg-[#0B0E11]/95 backdrop-blur-md">
        <div className="event-shell min-h-14 sm:min-h-16 flex items-center justify-between gap-2 md:gap-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-[#EAECEF] whitespace-nowrap shrink-0"
          >
            <BrandMark className="w-6 h-6 shrink-0" />
            <span>PoW Pass</span>
          </a>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#848E9C]">
            <a
              href="#eventos"
              className="hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
            >
              Eventos activos
            </a>
            <a
              href="#ranking"
              className="hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
            >
              Ranking
            </a>
            <a
              href="#como-funciona"
              className="hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            {user && (
              <>
                <a
                  href="#mi-perfil"
                  className="hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
                >
                  Mi perfil
                </a>
                <a
                  href="#mis-pases"
                  className="hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
                >
                  Mis pases
                </a>
              </>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {isStaff ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                {isHost ? 'Abrir Panel Host' : 'Abrir Panel Admin'}
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#474D57] hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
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

      <main className="flex-1 bnb-hero-grid bg-no-repeat">
        <div className="event-shell py-5 sm:py-14 space-y-6 sm:space-y-16">
        <Hero
          variant="portal"
          featuredEvent={activeEvents[0] ?? null}
          codeInput={codeInput}
          onCodeInputChange={setCodeInput}
          onJumpToEvent={handleJumpToEvent}
          onOpenFeaturedEvent={onOpenEvent}
          userEmail={user?.email ?? null}
          userRoleLabel={USER_ROLE_META[role].label}
          userRoleTextClass={USER_ROLE_META[role].textClass}
          authError={authError}
        />

        {user && (
          <nav aria-label="Accesos de participante" className="flex flex-wrap gap-2 lg:hidden">
            <a href="#mis-pases" className="inline-flex min-h-11 items-center rounded-lg border border-[#2B3139] bg-[#181A20] px-3 text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B]">
              Mis pases
            </a>
            <a href="#mi-perfil" className="inline-flex min-h-11 items-center rounded-lg border border-[#2B3139] bg-[#181A20] px-3 text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B]">
              Mi perfil
            </a>
          </nav>
        )}

        {/* Active Events Directory */}
        <section id="eventos" className="space-y-3 sm:space-y-5 pt-4 sm:pt-8 scroll-mt-20 border-t border-[#2B3139]">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#EAECEF]">
                Eventos abiertos ahora
              </h2>
              <p className="text-sm text-[#848E9C] mt-0.5">
                Selecciona una jornada activa para subir tu Proof of Work.
              </p>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[44px] text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap"
              >
                Gestionar eventos →
              </button>
            )}
          </div>

          {eventsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-36 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
              <div className="h-36 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
            </div>
          ) : activeEvents.length === 0 ? (
            <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 text-center space-y-4">
              <QrCode className="w-8 h-8 text-[#5E6673] mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-base font-semibold text-[#EAECEF]">
                  No hay eventos activos publicados todavía
                </p>
                <p className="text-sm text-[#848E9C] max-w-md mx-auto">
                  {isStaff
                    ? `Abre el ${isHost ? 'Panel Host' : 'Panel Admin'} para crear el primer evento y generar su código QR.`
                    : 'Cuando el organizador publique un evento, aparecerá aquí o podrás ingresar directamente escaneando el QR.'}
                </p>
              </div>
              {isStaff && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
                >
                  {isHost ? 'Crear primer evento en Panel Host' : 'Crear primer evento en Panel Admin'}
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
                  className="text-left bg-[#181A20] border border-[#2B3139] hover:border-[#F0B90B] min-w-0 rounded-2xl p-3.5 sm:p-6 transition-colors flex flex-col justify-between gap-3 sm:gap-5 group"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#848E9C]">
                      <span className="text-[#F0B90B] font-medium">Envíos abiertos</span>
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
                    <h3 className="font-display text-lg sm:text-xl font-bold [overflow-wrap:anywhere] text-[#EAECEF] group-hover:text-[#F0B90B] transition-colors">
                      {evt.title}
                    </h3>
                    <p className="text-sm text-[#848E9C] line-clamp-2 leading-relaxed">
                      {evt.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#2B3139] flex items-center justify-between gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#EAECEF] font-medium truncate">
                      <Gift className="w-4 h-4 text-[#F0B90B] shrink-0" />
                      <span className="truncate">{evt.merchName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#F0B90B] font-medium whitespace-nowrap shrink-0">
                      Subir avance
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Local Offline Queue Section (Visible when offline or queued items exist in IndexedDB) */}
        {(!isOnline || myPendingOffline.length > 0) && (
          <section className="space-y-4 pt-8 border-t border-[#2B3139]">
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
                <h2 className="font-display text-xl font-bold text-[#EAECEF]">
                  Envíos pendientes de sincronización
                </h2>
              </div>

              {myPendingOffline.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncing || !user}
                  onClick={() => void syncNow()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap self-start sm:self-auto disabled:opacity-50"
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
              <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 text-sm text-[#848E9C]">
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
                    className="text-left bg-[#181A20] border border-[#F59E0B]/40 hover:border-[#F0B90B] rounded-2xl p-5 transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-base font-semibold text-[#EAECEF] truncate">
                          {item.eventTitle}
                        </p>
                        <p className="text-xs text-[#848E9C] truncate mt-0.5">{item.merchName}</p>
                      </div>
                      <span className="font-mono text-xs text-[#848E9C] tabular-nums shrink-0">
                        {new Intl.DateTimeFormat('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(item.savedAt))}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-[#2B3139] flex items-center justify-between gap-2 text-xs">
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
                      <span className="text-[#F0B90B] font-medium">Abrir envío →</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Attendee Professional Profile (Visible when logged in) */}
        {user && (
          <section id="mi-perfil" className="scroll-mt-20 space-y-5 pt-8 border-t border-[#2B3139]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#EAECEF]">
                Mi perfil profesional
              </h2>
              <p className="text-sm text-[#848E9C] mt-0.5">
                Vincula tu usuario de GitHub o portafolio personal para que tus envíos muestren tu
                identidad profesional al equipo organizador.
              </p>
            </div>
            <AttendeeProfileCard />
          </section>
        )}

        {/* My Digital Passes (Visible when logged in) */}
        {user && (
          <section id="mis-pases" className="scroll-mt-20 space-y-5 pt-8 border-t border-[#2B3139]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#EAECEF]">
                  Mis pases digitales
                </h2>
                <p className="text-sm text-[#848E9C] mt-0.5">
                  Tus envíos y estados de merch sincronizados en tiempo real.
                </p>
              </div>
              <span className="font-mono text-xs text-[#848E9C] tabular-nums">
                {myPasses.length} {myPasses.length === 1 ? 'pase' : 'pases'}
              </span>
            </div>

            {passesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-28 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
                <div className="h-28 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
              </div>
            ) : myPasses.length === 0 ? (
              <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 text-sm text-[#848E9C]">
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
                      className="bg-[#181A20] border border-[#2B3139] hover:border-[#F0B90B] rounded-2xl transition-colors overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenEvent(pass.eventId)}
                        className="w-full text-left p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-display text-base font-semibold text-[#EAECEF] truncate">
                              {pass.eventTitle}
                            </p>
                            <p className="text-xs text-[#848E9C] mt-0.5 truncate">
                              {pass.awardedItem
                                ? formatAssignedReward(pass.awardedItem, pass.shirtSize, pass.merchName)
                                : pass.merchName}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#EAECEF] tabular-nums shrink-0">
                            {pass.passCode}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#2B3139] text-xs">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                            {pass.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                            {pass.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {pass.status === 'merch_claimed' && <Gift className="w-3.5 h-3.5" />}
                            {pass.status === 'approved' && pass.awardTier !== 'none'
                              ? AWARD_TIER_META[pass.awardTier].label
                              : st.label}
                          </span>
                          <span className="text-[#5E6673]">{formatDateTime(pass.updatedAt)}</span>
                        </div>
                      </button>

                      {hasCertificate && (
                        <div className="px-5 py-3 bg-[#12151A] border-t border-[#2B3139] flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#F0B90B] font-medium truncate">
                            <Award className="w-3.5 h-3.5 shrink-0" />
                            Certificado disponible
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={certBusyKey !== null}
                              onClick={() => void handleQuickCertificateDownload(pass, 'pdf')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-[11px] font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-60"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border border-[#2B3139] bg-[#1E2329] text-[11px] font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-60"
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

        {/* How it Works (Clean 3-step editorial grid without nested cards) */}
        <section id="como-funciona" className="pt-4 sm:pt-8 scroll-mt-20 border-t border-[#2B3139]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-8">
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#F0B90B]">01</p>
              <h2 className="font-display text-lg font-semibold text-[#EAECEF]">
                Proyecta el QR al cerrar la explicación
              </h2>
              <p className="text-sm text-[#848E9C] leading-relaxed">
                Cada evento genera un enlace único y una pantalla de proyección de alto contraste
                lista para escanear desde cualquier móvil.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#F0B90B]">02</p>
              <h2 className="font-display text-lg font-semibold text-[#EAECEF]">
                Los asistentes suben su Proof of Work
              </h2>
              <p className="text-sm text-[#848E9C] leading-relaxed">
                Inician sesión con Google en un toque, adjuntan el pantallazo de su GitHub o enlace
                de la tarea, eligen preferencia de merch y dejan su feedback.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#F0B90B]">03</p>
              <h2 className="font-display text-lg font-semibold text-[#EAECEF]">
                Velocidad directa, lotería interna y escáner QR
              </h2>
              <p className="text-sm text-[#848E9C] leading-relaxed">
                El primero en validar asegura su elección al instante y el resto entra al sorteo de
                stock limitado, con escáner QR en el stand y certificado verificable.
              </p>
            </div>
          </div>
        </section>

        {/* Public Attendee Ranking */}
        <div id="ranking" className="pt-8 border-t border-[#2B3139]">
          <Ranking currentUserId={user?.uid} />
        </div>
        </div>
      </main>

      <footer className="border-t border-[#2B3139] py-6 px-4 sm:px-6 mt-8 bg-[#0B0E11]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5E6673]">
          <span className="inline-flex items-center gap-2">
            <BrandMark className="w-4 h-4 shrink-0" />
            <span>PoW Pass · Validación de avances y entrega de merch para eventos</span>
          </span>
          <span>Sincronizado en tiempo real</span>
        </div>
      </footer>
    </div>
  );
}
