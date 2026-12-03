import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CloudOff,
  ExternalLink,
  Gift,
  Github,
  Globe,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { AttendeeProfileCard } from '@/src/components/AttendeeProfileCard';
import { DigitalMerchPass } from '@/src/components/DigitalMerchPass';
import { ParticipationCertificate } from '@/src/components/ParticipationCertificate';
import { Ranking } from '@/src/components/Ranking';
import { useToast } from '@/src/components/Toast';
import { useAuth } from '@/src/context/AuthContext';
import { isLikelyNetworkError, useOfflineSync } from '@/src/context/OfflineSyncContext';
import { isSubmissionCertificateEligible } from '@/src/lib/certificateGenerator';
import {
  resubmitProofOfWork,
  submitProofOfWork,
  subscribeEventBySlug,
  subscribeOwnSubmissionForEvent,
  validateSubmissionInput,
} from '@/src/lib/firestoreService';
import { cacheEventSnapshot, getCachedEventSnapshot } from '@/src/lib/offlineDb';
import { formatQuotaOrPermissionError } from '@/src/lib/utils';
import type { AttendeeProfile, EventItem, Submission } from '@/src/types';
import { MERCH_BANNER_IMAGE, VALIDATION } from '@/src/types';

interface AttendeeEventViewProps {
  eventSlug: string;
  onNavigateHome: () => void;
  onOpenAdmin: () => void;
}

export function AttendeeEventView({
  eventSlug,
  onNavigateHome,
  onOpenAdmin,
}: AttendeeEventViewProps) {
  const { user, authReady, isAdmin, signingIn, authError, loginWithGoogle, logout } = useAuth();
  const { showToast } = useToast();
  const {
    isOnline,
    syncing,
    enqueueSubmission,
    removeQueuedSubmission,
    syncNow,
    getQueuedForEvent,
  } = useOfflineSync();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [eventLoading, setEventLoading] = useState(true);
  const [eventError, setEventError] = useState<string | null>(null);
  const [usingCachedEvent, setUsingCachedEvent] = useState(false);

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingOfflineDraft, setEditingOfflineDraft] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [ownProfile, setOwnProfile] = useState<AttendeeProfile | null>(null);

  // Form state
  const [githubUrl, setGithubUrl] = useState('');
  const [deployUrl, setDeployUrl] = useState('');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const prevStatusRef = useRef<Submission['status'] | null>(null);

  const queuedOfflineItem = getQueuedForEvent(eventSlug);

  useEffect(() => {
    let active = true;
    setEventLoading(true);
    setEventError(null);
    setUsingCachedEvent(false);

    // Pre-warm from IndexedDB cache if offline so attendee can submit without signal
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void getCachedEventSnapshot(eventSlug).then((cached) => {
        if (!active || !cached) return;
        setEvent({
          id: cached.slug,
          slug: cached.slug,
          title: cached.title,
          description: cached.description,
          merchName: cached.merchName,
          merchStock: cached.merchStock,
          eventDate: cached.eventDate,
          location: cached.location,
          feedbackPrompt: cached.feedbackPrompt,
          status: cached.status,
          createdBy: cached.createdBy,
          createdAt: null,
          updatedAt: null,
        });
        setUsingCachedEvent(true);
        setEventLoading(false);
      });
    }

    const unsub = subscribeEventBySlug(
      eventSlug,
      (loadedEvent) => {
        if (!active) return;
        if (loadedEvent) {
          setEvent(loadedEvent);
          setUsingCachedEvent(false);
          setEventLoading(false);
          void cacheEventSnapshot({
            slug: loadedEvent.slug,
            title: loadedEvent.title,
            description: loadedEvent.description,
            merchName: loadedEvent.merchName,
            merchStock: loadedEvent.merchStock,
            eventDate: loadedEvent.eventDate,
            location: loadedEvent.location,
            feedbackPrompt: loadedEvent.feedbackPrompt,
            status: loadedEvent.status,
            createdBy: loadedEvent.createdBy,
            cachedAt: Date.now(),
          });
        } else {
          // If Firestore returned null while offline, fall back to cached copy if available
          void getCachedEventSnapshot(eventSlug).then((cached) => {
            if (!active) return;
            if (cached && typeof navigator !== 'undefined' && !navigator.onLine) {
              setEvent({
                id: cached.slug,
                slug: cached.slug,
                title: cached.title,
                description: cached.description,
                merchName: cached.merchName,
                merchStock: cached.merchStock,
                eventDate: cached.eventDate,
                location: cached.location,
                feedbackPrompt: cached.feedbackPrompt,
                status: cached.status,
                createdBy: cached.createdBy,
                createdAt: null,
                updatedAt: null,
              });
              setUsingCachedEvent(true);
            } else {
              setEvent(null);
            }
            setEventLoading(false);
          });
        }
      },
      (err) => {
        if (!active) return;
        void getCachedEventSnapshot(eventSlug).then((cached) => {
          if (!active) return;
          if (cached) {
            setEvent({
              id: cached.slug,
              slug: cached.slug,
              title: cached.title,
              description: cached.description,
              merchName: cached.merchName,
              merchStock: cached.merchStock,
              eventDate: cached.eventDate,
              location: cached.location,
              feedbackPrompt: cached.feedbackPrompt,
              status: cached.status,
              createdBy: cached.createdBy,
              createdAt: null,
              updatedAt: null,
            });
            setUsingCachedEvent(true);
            setEventError(null);
          } else {
            setEventError(formatQuotaOrPermissionError(err));
          }
          setEventLoading(false);
        });
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [eventSlug]);

  useEffect(() => {
    if (!authReady || !user || !event) {
      setSubmission(null);
      setSubmissionLoading(false);
      return;
    }

    if (!isOnline) {
      setSubmissionLoading(false);
    } else {
      setSubmissionLoading(true);
    }

    const unsub = subscribeOwnSubmissionForEvent(
      event.slug,
      user.uid,
      (sub) => {
        const prevStatus = prevStatusRef.current;
        if (
          sub &&
          prevStatus &&
          (prevStatus === 'pending' || prevStatus === 'changes_requested') &&
          isSubmissionCertificateEligible(sub)
        ) {
          showToast(
            '¡Tareas aprobadas! Tu certificado de participación ya está listo para descargar.',
            'success'
          );
        }
        prevStatusRef.current = sub?.status ?? null;
        setSubmission(sub);
        setSubmissionLoading(false);
      },
      (err) => {
        if (!isLikelyNetworkError(err)) {
          showToast(formatQuotaOrPermissionError(err), 'error');
        }
        setSubmissionLoading(false);
      }
    );
    return unsub;
  }, [authReady, user, event, isOnline, showToast]);

  const startEditingExisting = () => {
    if (!submission) return;
    setGithubUrl(submission.githubUrl);
    setDeployUrl(submission.deployUrl);
    setFeedbackRating(submission.feedbackRating);
    setFeedbackText(submission.feedbackText);
    setNotes(submission.notes);
    setFormError(null);
    setEditingOfflineDraft(false);
    setIsEditing(true);
  };

  const startEditingQueuedOffline = () => {
    if (!queuedOfflineItem) return;
    setGithubUrl(queuedOfflineItem.payload.githubUrl);
    setDeployUrl(queuedOfflineItem.payload.deployUrl);
    setFeedbackRating(queuedOfflineItem.payload.feedbackRating);
    setFeedbackText(queuedOfflineItem.payload.feedbackText);
    setNotes(queuedOfflineItem.payload.notes);
    setFormError(null);
    setEditingOfflineDraft(true);
    setIsEditing(queuedOfflineItem.mode === 'resubmit');
  };

  const saveLocallyToIndexedDb = async (payload: {
    githubUrl: string;
    deployUrl: string;
    feedbackRating: number;
    feedbackText: string;
    notes: string;
  }) => {
    if (!event) return;
    const mode: 'create' | 'resubmit' =
      submission && (isEditing || queuedOfflineItem?.mode === 'resubmit') ? 'resubmit' : 'create';
    await enqueueSubmission({
      event: {
        slug: event.slug,
        title: event.title,
        merchName: event.merchName,
      },
      userId: user?.uid ?? null,
      mode,
      existingSubmissionId: submission?.id ?? queuedOfflineItem?.existingSubmissionId ?? null,
      payload,
    });
    setIsEditing(false);
    setEditingOfflineDraft(false);
    showToast(
      'Guardado en local (IndexedDB). Se sincronizará automáticamente al recuperar conexión.',
      'info'
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;

    const payload = {
      githubUrl,
      deployUrl,
      feedbackRating,
      feedbackText,
      notes,
    };

    const validationError = validateSubmissionInput(payload);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      // Offline path: save directly into IndexedDB without hanging on network
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine) || !user) {
        await saveLocallyToIndexedDb(payload);
        return;
      }

      // Online path with network-timeout fallback into IndexedDB for flaky event Wi-Fi
      const networkTimeout = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('network-timeout')), 9000);
      });

      if (submission && (isEditing || queuedOfflineItem?.mode === 'resubmit')) {
        await Promise.race([resubmitProofOfWork(submission.id, payload), networkTimeout]);
        if (queuedOfflineItem) {
          await removeQueuedSubmission(queuedOfflineItem.id);
        }
        setIsEditing(false);
        setEditingOfflineDraft(false);
        showToast('Avance actualizado y enviado nuevamente a revisión.', 'success');
      } else {
        const passCode = await Promise.race([submitProofOfWork(event, payload), networkTimeout]);
        if (queuedOfflineItem) {
          await removeQueuedSubmission(queuedOfflineItem.id);
        }
        setEditingOfflineDraft(false);
        showToast(`Avance registrado. Tu código de pase es ${passCode}.`, 'success');
      }
    } catch (error) {
      if (isLikelyNetworkError(error)) {
        try {
          await saveLocallyToIndexedDb(payload);
        } catch (idbErr) {
          setFormError(
            idbErr instanceof Error
              ? idbErr.message
              : 'No se pudo guardar localmente en el dispositivo.'
          );
        }
      } else {
        setFormError(formatQuotaOrPermissionError(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex flex-col">
      {/* Compact 3-zone header (<= 56px height, respects mobile 15% sticky cap) */}
      <header className="sticky top-0 z-30 h-14 bg-[#090B0E]/95 backdrop-blur-md border-b border-[#242B35]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#F3F5F7] hover:text-[#A3E635] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 text-[#94A3B8]" />
            PoW Pass
          </button>

          <p className="hidden sm:block text-sm text-[#94A3B8] truncate max-w-md">
            {event ? event.title : 'Cargando evento...'}
          </p>

          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <ShieldCheck className="w-4 h-4" />
                Panel Admin
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-[#242B35] text-xs font-medium text-[#9CA3AF] hover:text-[#F3F5F7] hover:border-[#364150] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                Acceder
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {eventLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-80 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
            <div className="lg:col-span-7 h-96 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
          </div>
        ) : eventError ? (
          <div className="max-w-lg mx-auto bg-[#11151B] border border-[#242B35] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#EF4444]">
              <AlertCircle className="w-5 h-5" />
              <h1 className="font-display text-lg font-semibold text-[#F3F5F7]">
                No se pudo cargar el evento
              </h1>
            </div>
            <p className="text-sm text-[#9CA3AF]">{eventError}</p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-4 py-2.5 min-h-[44px] rounded-lg bg-[#161B22] border border-[#242B35] text-sm font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors"
            >
              Volver al inicio
            </button>
          </div>
        ) : !event ? (
          <div className="max-w-lg mx-auto bg-[#11151B] border border-[#242B35] rounded-2xl p-6 sm:p-8 space-y-4 text-center">
            <h1 className="font-display text-xl font-bold text-[#F3F5F7]">
              Evento no encontrado
            </h1>
            <p className="text-sm text-[#9CA3AF]">
              El enlace <span className="font-mono text-[#F3F5F7]">{eventSlug}</span> no
              corresponde a ningún evento registrado o fue eliminado por el organizador.
            </p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-lg bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors"
            >
              Explorar eventos activos
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Event Brief & Merch Showcase */}
            <aside className="lg:col-span-5 space-y-5">
              <div className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
                {/* Merch visual header */}
                <div className="relative h-44 sm:h-48 bg-[#161B22] overflow-hidden">
                  {!imgFailed ? (
                    <img
                      src={MERCH_BANNER_IMAGE}
                      alt={`Merch del evento: ${event.merchName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#161B22] to-[#090B0E] flex items-center justify-center">
                      <Gift className="w-10 h-10 text-[#A3E635]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#11151B] via-[#11151B]/50 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5">
                    <p className="text-xs text-[#A3E635] font-medium">
                      Merch de la jornada
                    </p>
                    <p className="font-display text-lg font-bold text-[#F3F5F7] leading-snug">
                      {event.merchName}
                    </p>
                  </div>
                </div>

                {/* Event Details */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                      <span
                        className={
                          event.status === 'active'
                            ? 'text-[#A3E635] font-medium'
                            : 'text-[#EF4444] font-medium'
                        }
                      >
                        {event.status === 'active' ? 'Envíos abiertos' : 'Envíos cerrados'}
                      </span>
                      {event.eventDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {event.eventDate}
                          </span>
                        </>
                      )}
                      {event.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {event.location}
                          </span>
                        </>
                      )}
                    </div>

                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#F3F5F7]">
                      {event.title}
                    </h1>
                  </div>

                  <div className="pt-4 border-t border-[#242B35] space-y-2">
                    <h2 className="text-xs font-semibold text-[#94A3B8]">
                      Consigna de Proof of Work
                    </h2>
                    <p className="text-sm text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                      {event.description}
                    </p>
                  </div>

                  {event.merchStock > 0 && (
                    <div className="pt-4 border-t border-[#242B35] flex items-center justify-between text-xs text-[#94A3B8]">
                      <span>Stock disponible de merch</span>
                      <span className="font-mono text-[#F3F5F7] tabular-nums">
                        {event.merchStock} unidades
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </aside>

            {/* Right Column: Auth Gate, Offline Queue Card, Live Digital Pass, or Proof-of-Work Form */}
            <section className="lg:col-span-7 space-y-5">
              {/* Contextual Offline Mode Notice */}
              {!isOnline && (
                <div
                  role="status"
                  className="bg-[#161B22] border border-[#F59E0B]/45 rounded-2xl px-4 py-3.5 sm:px-5 flex items-start gap-3"
                >
                  <WifiOff className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-[#F3F5F7]">
                      Modo sin conexión activo
                      {usingCachedEvent ? ' · Evento cargado desde caché local' : ''}
                    </p>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                      Puedes completar y guardar tu envío en el almacenamiento local del navegador
                      (IndexedDB). Se sincronizará automáticamente apenas recuperes señal.
                    </p>
                  </div>
                </div>
              )}

              {user && <AttendeeProfileCard compact onProfileChange={setOwnProfile} />}

              {!authReady || submissionLoading ? (
                <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-8 flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#A3E635]" />
                  Sincronizando tu estado...
                </div>
              ) : queuedOfflineItem && !editingOfflineDraft ? (
                /* Local IndexedDB Queued Submission Card */
                <div className="bg-[#11151B] border border-[#F59E0B]/45 rounded-2xl p-5 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#242B35]">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#F59E0B] font-medium">
                        {queuedOfflineItem.syncStatus === 'syncing' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : queuedOfflineItem.syncStatus === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-[#EF4444]" />
                        ) : (
                          <HardDrive className="w-3.5 h-3.5" />
                        )}
                        <span
                          className={
                            queuedOfflineItem.syncStatus === 'error' ? 'text-[#FCA5A5]' : undefined
                          }
                        >
                          {queuedOfflineItem.syncStatus === 'syncing'
                            ? 'Sincronizando con el servidor...'
                            : queuedOfflineItem.syncStatus === 'error'
                              ? 'Error al sincronizar envío local'
                              : 'Guardado en local · Pendiente de sincronización'}
                        </span>
                      </div>
                      <h2 className="font-display text-xl font-bold text-[#F3F5F7]">
                        Tu Proof of Work está a salvo en este dispositivo
                      </h2>
                      <p className="text-xs text-[#94A3B8]">
                        Guardado en IndexedDB a las{' '}
                        <span className="font-mono text-[#D1D5DB] tabular-nums">
                          {new Intl.DateTimeFormat('es-ES', {
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(queuedOfflineItem.savedAt))}
                        </span>
                        {!user
                          ? ' · Inicia sesión con Google cuando tengas señal para enviarlo.'
                          : isOnline
                            ? ' · Conexión detectada, listo para sincronizar.'
                            : ' · Se enviará automáticamente al recuperar internet.'}
                      </p>
                    </div>
                  </div>

                  {queuedOfflineItem.lastError && (
                    <div className="p-3.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{queuedOfflineItem.lastError}</span>
                    </div>
                  )}

                  <div className="space-y-2.5 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#090B0E] border border-[#242B35] flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 font-mono text-[#F3F5F7] truncate">
                        <Github className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <span className="truncate">{queuedOfflineItem.payload.githubUrl}</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#090B0E] border border-[#242B35] flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 font-mono text-[#D1D5DB] truncate">
                        <Globe className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <span className="truncate">{queuedOfflineItem.payload.deployUrl}</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#090B0E] border border-[#242B35] space-y-1">
                      <div className="flex items-center justify-between text-[#94A3B8]">
                        <span>Feedback guardado</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#A3E635] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#A3E635]" />
                          {queuedOfflineItem.payload.feedbackRating}/5
                        </span>
                      </div>
                      <p className="text-sm text-[#D1D5DB] leading-relaxed">
                        {queuedOfflineItem.payload.feedbackText}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    {!user ? (
                      <button
                        type="button"
                        disabled={!isOnline || signingIn}
                        onClick={() => void loginWithGoogle()}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {signingIn ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <LogIn className="w-4 h-4" />
                        )}
                        {isOnline
                          ? 'Iniciar sesión y sincronizar'
                          : 'Esperando señal para iniciar sesión'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!isOnline || syncing}
                        onClick={() => void syncNow()}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {syncing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <RefreshCw className="w-4 h-4" />
                        )}
                        {isOnline ? 'Sincronizar ahora' : 'Esperando señal...'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={startEditingQueuedOffline}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void removeQueuedSubmission(queuedOfflineItem.id);
                        showToast('Envío local descartado.', 'info');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#242B35] text-xs font-medium text-[#FCA5A5] hover:border-[#EF4444] transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Descartar
                    </button>
                  </div>
                </div>
              ) : !user && isOnline ? (
                <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 sm:p-8 space-y-6">
                  <div className="space-y-2">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F3F5F7]">
                      Registra tu avance y desbloquea tu pase de merch
                    </h2>
                    <p className="text-sm text-[#9CA3AF] leading-relaxed">
                      Inicia sesión con tu cuenta de Google en un toque para vincular tu entrega
                      (GitHub, despliegue y feedback de la jornada) y recibir tu pase digital en
                      tiempo real.
                    </p>
                  </div>

                  {authError && (
                    <div className="p-3.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-sm text-[#FCA5A5]">
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void loginWithGoogle()}
                    disabled={signingIn}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[48px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors disabled:opacity-60"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    Continuar con Google
                  </button>

                  <p className="text-xs text-[#94A3B8]">
                    Un pase único por cuenta de Google para este evento. Sin contraseñas adicionales.
                  </p>
                </div>
              ) : submission && !isEditing ? (
                <div className="space-y-6">
                  <DigitalMerchPass
                    submission={submission}
                    onEdit={
                      submission.status === 'pending' ||
                      submission.status === 'changes_requested'
                        ? startEditingExisting
                        : undefined
                    }
                  />
                  {isSubmissionCertificateEligible(submission) && (
                    <ParticipationCertificate
                      submission={submission}
                      event={event}
                      profile={ownProfile}
                    />
                  )}
                </div>
              ) : event.status === 'closed' && !submission ? (
                <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 sm:p-8 space-y-3">
                  <div className="flex items-center gap-2.5 text-[#EF4444]">
                    <AlertCircle className="w-5 h-5" />
                    <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
                      Recepción de avances cerrada
                    </h2>
                  </div>
                  <p className="text-sm text-[#9CA3AF] leading-relaxed">
                    El organizador cerró el registro de nuevas entregas para este evento. Si ya
                    habías enviado tu avance con otra cuenta de Google, cambia de sesión para ver
                    tu pase digital.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 sm:p-7 space-y-6"
                >
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#242B35]">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#F3F5F7]">
                        {editingOfflineDraft
                          ? 'Editar envío local pendiente'
                          : isEditing
                            ? 'Actualizar tu Proof of Work'
                            : 'Subir tu Proof of Work'}
                      </h2>
                      <p className="text-xs text-[#94A3B8] mt-1">
                        {user
                          ? `Enviando como ${user.displayName || user.email} · ${user.email}`
                          : 'Guardado sin conexión · Se asociará a tu cuenta de Google cuando vuelvas a tener señal'}
                      </p>
                    </div>
                    {(isEditing || editingOfflineDraft) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditing(false);
                          setEditingOfflineDraft(false);
                        }}
                        className="text-xs text-[#94A3B8] hover:text-[#F3F5F7] transition-colors whitespace-nowrap"
                      >
                        Cancelar edición
                      </button>
                    )}
                  </div>

                  {submission?.status === 'changes_requested' && submission.adminNote && (
                    <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 space-y-1">
                      <p className="text-xs font-semibold text-[#FCA5A5]">
                        Ajustes solicitados por el equipo
                      </p>
                      <p className="text-sm text-[#F3F5F7]">{submission.adminNote}</p>
                    </div>
                  )}

                  {/* GitHub Repo URL */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="pow-github"
                        className="flex items-center gap-2 text-sm font-medium text-[#F3F5F7]"
                      >
                        <Github className="w-4 h-4 text-[#94A3B8]" />
                        Repositorio de GitHub
                        <span className="text-[#A3E635]">*</span>
                      </label>
                      {ownProfile?.githubUsername && !githubUrl.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            setGithubUrl(`https://github.com/${ownProfile.githubUsername}/`)
                          }
                          className="text-xs font-mono text-[#A3E635] hover:underline whitespace-nowrap"
                        >
                          Usar @{ownProfile.githubUsername}
                        </button>
                      )}
                    </div>
                    <input
                      id="pow-github"
                      type="url"
                      required
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder={
                        ownProfile?.githubUsername
                          ? `https://github.com/${ownProfile.githubUsername}/tu-proyecto`
                          : 'https://github.com/tu-usuario/tu-proyecto'
                      }
                      maxLength={VALIDATION.GITHUB_URL_MAX}
                      className="w-full px-3.5 py-3 min-h-[48px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm font-mono text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none transition-colors"
                    />
                  </div>

                  {/* Live Deploy URL */}
                  <div className="space-y-2">
                    <label
                      htmlFor="pow-deploy"
                      className="flex items-center gap-2 text-sm font-medium text-[#F3F5F7]"
                    >
                      <Globe className="w-4 h-4 text-[#94A3B8]" />
                      Despliegue en vivo (Vercel, Netlify o demo)
                      <span className="text-[#A3E635]">*</span>
                    </label>
                    <input
                      id="pow-deploy"
                      type="url"
                      required
                      value={deployUrl}
                      onChange={(e) => setDeployUrl(e.target.value)}
                      placeholder="https://tu-proyecto.vercel.app"
                      maxLength={VALIDATION.DEPLOY_URL_MAX}
                      className="w-full px-3.5 py-3 min-h-[48px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm font-mono text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none transition-colors"
                    />
                  </div>

                  {/* Session Rating */}
                  <div className="space-y-2.5">
                    <span className="block text-sm font-medium text-[#F3F5F7]">
                      Calificación de la jornada <span className="text-[#A3E635]">*</span>
                    </span>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((value) => {
                        const selected = feedbackRating === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setFeedbackRating(value)}
                            className={`min-h-[48px] rounded-xl border text-sm font-mono font-semibold tabular-nums flex items-center justify-center gap-1 transition-colors ${
                              selected
                                ? 'bg-[#A3E635]/15 border-[#A3E635] text-[#A3E635]'
                                : 'bg-[#090B0E] border-[#242B35] text-[#94A3B8] hover:border-[#364150] hover:text-[#F3F5F7]'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                selected ? 'fill-[#A3E635] text-[#A3E635]' : 'text-[#64748B]'
                              }`}
                            />
                            {value}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feedback Text */}
                  <div className="space-y-2">
                    <label
                      htmlFor="pow-feedback"
                      className="block text-sm font-medium text-[#F3F5F7]"
                    >
                      {event.feedbackPrompt || 'Feedback de la jornada'}{' '}
                      <span className="text-[#A3E635]">*</span>
                    </label>
                    <textarea
                      id="pow-feedback"
                      required
                      rows={3}
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Cuéntanos qué aprendiste, qué te gustó más y qué podríamos mejorar en la próxima edición..."
                      maxLength={VALIDATION.FEEDBACK_TEXT_MAX}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none transition-colors resize-y"
                    />
                  </div>

                  {/* Optional Notes */}
                  <div className="space-y-2">
                    <label
                      htmlFor="pow-notes"
                      className="block text-sm font-medium text-[#F3F5F7]"
                    >
                      Resumen del avance construido{' '}
                      <span className="text-xs font-normal text-[#94A3B8]">(opcional)</span>
                    </label>
                    <textarea
                      id="pow-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Describe brevemente qué construiste o algún detalle para quien revisa tu demo."
                      maxLength={VALIDATION.NOTES_MAX}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none transition-colors resize-y"
                    />
                  </div>

                  {formError && (
                    <div className="p-3.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {isOnline ? 'Enviando avance...' : 'Guardando en local...'}
                      </>
                    ) : !isOnline || !user ? (
                      <>
                        <CloudOff className="w-4 h-4" />
                        Guardar en local (sin conexión)
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        {isEditing ? 'Guardar y reenviar avance' : 'Enviar Proof of Work'}
                      </>
                    )}
                  </button>
                </form>
              )}
            </section>
          </div>
        )}

        {event && (
          <div id="ranking" className="mt-10 pt-8 border-t border-[#242B35]">
            <Ranking
              currentEventSlug={event.slug}
              currentEventTitle={event.title}
              currentUserId={user?.uid}
            />
          </div>
        )}
      </main>
    </div>
  );
}
