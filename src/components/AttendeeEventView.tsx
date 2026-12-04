import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CloudOff,
  Dices,
  ExternalLink,
  Gift,
  Github,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { AttendeeProfileCard } from '@/src/components/AttendeeProfileCard';
import { BrandMark } from '@/src/components/BrandMark';
import { DigitalMerchPass } from '@/src/components/DigitalMerchPass';
import { Hero } from '@/src/components/Hero';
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
import { compressImageToDataUrl, formatQuotaOrPermissionError, normalizeGithubSubmissionUrl } from '@/src/lib/utils';
import type {
  AttendeeProfile,
  EventItem,
  MerchItemType,
  ShirtSize,
  Submission,
} from '@/src/types';
import { MERCH_BANNER_IMAGE, SHIRT_SIZES, VALIDATION } from '@/src/types';

interface AttendeeEventViewProps {
  eventSlug: string;
  onNavigateHome: () => void;
  onOpenAdmin: () => void;
}

function hydrateCachedEvent(cached: Awaited<ReturnType<typeof getCachedEventSnapshot>>): EventItem | null {
  if (!cached) return null;
  return {
    id: cached.slug,
    slug: cached.slug,
    title: cached.title,
    description: cached.description,
    merchName: cached.merchName,
    merchStock: cached.merchStock,
    shirtStock: cached.shirtStock ?? 0,
    bagStock: cached.bagStock ?? 0,
    speedWinnersCount: cached.speedWinnersCount ?? 0,
    raffleEnabled: cached.raffleEnabled ?? false,
    requireScreenshot: cached.requireScreenshot ?? false,
    requireGithub: cached.requireGithub ?? true,
    requireDeploy: cached.requireDeploy ?? true,
    eventDate: cached.eventDate,
    location: cached.location,
    feedbackPrompt: cached.feedbackPrompt,
    status: cached.status,
    createdBy: cached.createdBy,
    createdAt: null,
    updatedAt: null,
  };
}

export function AttendeeEventView({
  eventSlug,
  onNavigateHome,
  onOpenAdmin,
}: AttendeeEventViewProps) {
  const { user, authReady, isStaff, isHost, signingIn, authError, loginWithGoogle, logout } = useAuth();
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
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [processingImage, setProcessingImage] = useState(false);
  const [githubUrl, setGithubUrl] = useState('');
  const [deployUrl, setDeployUrl] = useState('');
  const [merchPreference, setMerchPreference] = useState<MerchItemType>('polera');
  const [shirtSize, setShirtSize] = useState<ShirtSize>('M');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevStatusRef = useRef<Submission['status'] | null>(null);
  const prevTierRef = useRef<Submission['awardTier'] | null>(null);

  const queuedOfflineItem = getQueuedForEvent(eventSlug);

  useEffect(() => {
    let active = true;
    setEventLoading(true);
    setEventError(null);
    setUsingCachedEvent(false);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void getCachedEventSnapshot(eventSlug).then((cached) => {
        if (!active || !cached) return;
        setEvent(hydrateCachedEvent(cached));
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
            shirtStock: loadedEvent.shirtStock,
            bagStock: loadedEvent.bagStock,
            speedWinnersCount: loadedEvent.speedWinnersCount,
            raffleEnabled: loadedEvent.raffleEnabled,
            requireScreenshot: loadedEvent.requireScreenshot,
            requireGithub: loadedEvent.requireGithub,
            requireDeploy: loadedEvent.requireDeploy,
            eventDate: loadedEvent.eventDate,
            location: loadedEvent.location,
            feedbackPrompt: loadedEvent.feedbackPrompt,
            status: loadedEvent.status,
            createdBy: loadedEvent.createdBy,
            cachedAt: Date.now(),
          });
        } else {
          void getCachedEventSnapshot(eventSlug).then((cached) => {
            if (!active) return;
            if (cached && typeof navigator !== 'undefined' && !navigator.onLine) {
              setEvent(hydrateCachedEvent(cached));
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
            setEvent(hydrateCachedEvent(cached));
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
        const prevTier = prevTierRef.current;
        if (
          sub &&
          prevStatus &&
          (prevStatus === 'pending' || prevStatus === 'changes_requested') &&
          isSubmissionCertificateEligible(sub)
        ) {
          if (sub.awardTier === 'speed_champion') {
            showToast(
              '¡Eres ganador por velocidad! Tu pase QR y tu certificado ya están listos.',
              'success'
            );
          } else if (sub.awardTier === 'raffle_pool') {
            showToast(
              '¡Entrega aprobada! Ya tienes tu certificado y tu ticket activo en la Lotería Interna.',
              'success'
            );
          } else {
            showToast(
              '¡Tareas aprobadas! Tu certificado de participación ya está listo para descargar.',
              'success'
            );
          }
        } else if (
          sub &&
          prevTier === 'raffle_pool' &&
          sub.awardTier === 'raffle_winner'
        ) {
          showToast(
            '¡Ganaste en la Lotería Interna! Tu código QR para retirar merch ya está desbloqueado.',
            'success'
          );
        }
        prevStatusRef.current = sub?.status ?? null;
        prevTierRef.current = sub?.awardTier ?? null;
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

  const handleImageFile = async (file: File | null) => {
    if (!file) return;
    setProcessingImage(true);
    setFormError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setScreenshotDataUrl(dataUrl);
      showToast('Pantallazo listo para enviar.', 'success');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo procesar la captura seleccionada.'
      );
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handlePasteScreenshot = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleImageFile(file);
          return;
        }
      }
    }
  };

  const startEditingExisting = () => {
    if (!submission) return;
    setScreenshotDataUrl(submission.screenshotDataUrl);
    setGithubUrl(submission.githubUrl);
    setDeployUrl(submission.deployUrl);
    setMerchPreference(submission.merchPreference || 'polera');
    setShirtSize(submission.shirtSize || 'M');
    setFeedbackRating(submission.feedbackRating);
    setFeedbackText(submission.feedbackText);
    setNotes(submission.notes);
    setFormError(null);
    setEditingOfflineDraft(false);
    setIsEditing(true);
  };

  const startEditingQueuedOffline = () => {
    if (!queuedOfflineItem) return;
    setScreenshotDataUrl(queuedOfflineItem.payload.screenshotDataUrl ?? '');
    setGithubUrl(queuedOfflineItem.payload.githubUrl);
    setDeployUrl(queuedOfflineItem.payload.deployUrl);
    setMerchPreference(queuedOfflineItem.payload.merchPreference || 'polera');
    setShirtSize(queuedOfflineItem.payload.shirtSize || 'M');
    setFeedbackRating(queuedOfflineItem.payload.feedbackRating);
    setFeedbackText(queuedOfflineItem.payload.feedbackText);
    setNotes(queuedOfflineItem.payload.notes);
    setFormError(null);
    setEditingOfflineDraft(true);
    setIsEditing(queuedOfflineItem.mode === 'resubmit');
  };

  const hasItemizedMerch = Boolean(event && (event.shirtStock > 0 || event.bagStock > 0));

  const saveLocallyToIndexedDb = async (payload: {
    githubUrl: string;
    deployUrl: string;
    screenshotDataUrl: string;
    feedbackRating: number;
    feedbackText: string;
    notes: string;
    merchPreference: MerchItemType;
    shirtSize: ShirtSize;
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

    const chosenPref: MerchItemType = hasItemizedMerch ? merchPreference : '';
    const chosenSize: ShirtSize =
      hasItemizedMerch && chosenPref === 'polera' ? shirtSize : '';

    const payload = {
      githubUrl: normalizeGithubSubmissionUrl(githubUrl),
      deployUrl,
      screenshotDataUrl,
      feedbackRating,
      feedbackText,
      notes,
      merchPreference: chosenPref,
      shirtSize: chosenSize,
    };

    const validationError = validateSubmissionInput(payload, event);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine) || !user) {
        await saveLocallyToIndexedDb(payload);
        return;
      }

      const networkTimeout = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('network-timeout')), 9000);
      });

      if (submission && (isEditing || queuedOfflineItem?.mode === 'resubmit')) {
        await Promise.race([
          resubmitProofOfWork(submission.id, payload, event),
          networkTimeout,
        ]);
        if (queuedOfflineItem) {
          await removeQueuedSubmission(queuedOfflineItem.id);
        }
        setIsEditing(false);
        setEditingOfflineDraft(false);
        showToast('Avance actualizado y enviado nuevamente a revisión.', 'success');
      } else {
        const passCode = await Promise.race([
          submitProofOfWork(event, payload),
          networkTimeout,
        ]);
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
    <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex flex-col">
      {/* Compact 3-zone header */}
      <header className="sticky top-0 z-30 bg-[#0B0E11]/95 backdrop-blur-md border-b border-[#2B3139]">
        <div className="event-shell min-h-14 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onNavigateHome}
            aria-label="Volver a PoW Pass"
            className="inline-flex items-center gap-1.5 font-display text-sm sm:gap-2 sm:text-base font-bold tracking-tight text-[#EAECEF] hover:text-[#F0B90B] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 text-[#848E9C]" />
            <BrandMark className="w-5 h-5 shrink-0" />
            <span>PoW Pass</span>
          </button>

          <p className="hidden sm:block text-sm text-[#848E9C] truncate max-w-md">
            {event ? event.title : 'Cargando evento...'}
          </p>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {isStaff && (
              <button
                type="button"
                onClick={onOpenAdmin}
                aria-label={isHost ? 'Abrir Panel Host' : 'Abrir Panel Admin'}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap shrink-0 min-h-[44px] min-w-[44px] justify-center"
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden min-[420px]:inline">{isHost ? 'Panel Host' : 'Panel Admin'}</span>
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#848E9C] hover:text-[#EAECEF] hover:border-[#474D57] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                Acceder
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="attendee-page event-shell flex-1 py-3 sm:py-10">
        {eventLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-80 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
            <div className="lg:col-span-7 h-96 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
          </div>
        ) : eventError ? (
          <div className="max-w-lg mx-auto bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F6465D]">
              <AlertCircle className="w-5 h-5" />
              <h1 className="font-display text-lg font-semibold text-[#EAECEF]">
                No se pudo cargar el evento
              </h1>
            </div>
            <p className="text-sm text-[#848E9C]">{eventError}</p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1E2329] border border-[#2B3139] text-sm font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors"
            >
              Volver al inicio
            </button>
          </div>
        ) : !event ? (
          <div className="max-w-lg mx-auto bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-4 text-center">
            <h1 className="font-display text-xl font-bold text-[#EAECEF]">
              Evento no encontrado
            </h1>
            <p className="text-sm text-[#848E9C]">
              El enlace <span className="font-mono text-[#EAECEF]">{eventSlug}</span> no
              corresponde a ningún evento registrado o fue eliminado por el organizador.
            </p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
            >
              Explorar eventos activos
            </button>
          </div>
        ) : (
          <div className="space-y-3 sm:space-y-8">
            <Hero
              variant="event"
              event={event}
              hasSubmission={Boolean(submission || queuedOfflineItem)}
              onStartSubmission={() => {
                const workspace = document.getElementById('pow-workspace');
                workspace?.focus({ preventScroll: true });
                workspace?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                  block: 'start',
                });
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 lg:gap-8 items-start">

            {/* Main task: login, submission, or pass */}
            <section id="pow-workspace" aria-label="Mi entrega" tabIndex={-1} className="min-w-0 lg:col-span-7 space-y-3 sm:space-y-5 scroll-mt-20">
              {!isOnline && (
                <div
                  role="status"
                  className="bg-[#1E2329] border border-[#F59E0B]/45 rounded-2xl px-4 py-3.5 sm:px-5 flex items-start gap-3"
                >
                  <WifiOff className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-[#EAECEF]">
                      Modo sin conexión activo
                      {usingCachedEvent ? ' · Evento cargado desde caché local' : ''}
                    </p>
                    <p className="text-xs text-[#848E9C] leading-relaxed">
                      Puedes completar y guardar tu envío en el almacenamiento local del navegador
                      (IndexedDB). Se sincronizará automáticamente apenas recuperes señal.
                    </p>
                  </div>
                </div>
              )}

              {!authReady || submissionLoading ? (
                <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 flex items-center justify-center gap-3 text-sm text-[#848E9C]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#F0B90B]" />
                  Sincronizando tu estado...
                </div>
              ) : queuedOfflineItem && !editingOfflineDraft ? (
                /* Local IndexedDB Queued Submission Card */
                <div className="bg-[#181A20] border border-[#F59E0B]/45 rounded-2xl p-3.5 sm:p-7 space-y-4 sm:space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#2B3139]">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#F59E0B] font-medium">
                        {queuedOfflineItem.syncStatus === 'syncing' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : queuedOfflineItem.syncStatus === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-[#F6465D]" />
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
                      <h2 className="font-display text-xl font-bold text-[#EAECEF]">
                        Tu Proof of Work está a salvo en este dispositivo
                      </h2>
                      <p className="text-xs text-[#848E9C]">
                        Guardado en IndexedDB a las{' '}
                        <span className="font-mono text-[#B7BDC6] tabular-nums">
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
                    <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{queuedOfflineItem.lastError}</span>
                    </div>
                  )}

                  <div className="space-y-2.5 text-xs">
                    {queuedOfflineItem.payload.screenshotDataUrl && (
                      <div className="p-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center gap-3">
                        <img
                          src={queuedOfflineItem.payload.screenshotDataUrl}
                          alt="Pantallazo guardado"
                          className="w-16 h-12 rounded-lg object-cover border border-[#2B3139]"
                        />
                        <span className="text-[#EAECEF] font-medium">
                          Pantallazo adjunto guardado en local
                        </span>
                      </div>
                    )}
                    {queuedOfflineItem.payload.githubUrl && (
                      <div className="p-3.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-mono text-[#EAECEF] truncate">
                          <Github className="w-4 h-4 text-[#848E9C] shrink-0" />
                          <span className="truncate">{queuedOfflineItem.payload.githubUrl}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] shrink-0" />
                      </div>
                    )}
                    {queuedOfflineItem.payload.deployUrl && (
                      <div className="p-3.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-mono text-[#B7BDC6] truncate">
                          <Globe className="w-4 h-4 text-[#848E9C] shrink-0" />
                          <span className="truncate">{queuedOfflineItem.payload.deployUrl}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#5E6673] shrink-0" />
                      </div>
                    )}
                    <div className="p-3.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] space-y-1">
                      <div className="flex items-center justify-between text-[#848E9C]">
                        <span>Feedback guardado</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#F0B90B] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#F0B90B]" />
                          {queuedOfflineItem.payload.feedbackRating}/5
                        </span>
                      </div>
                      <p className="text-sm text-[#B7BDC6] leading-relaxed">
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
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-50"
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
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-50"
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
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap"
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
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#FCA5A5] hover:border-[#F6465D] transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Descartar
                    </button>
                  </div>
                </div>
              ) : !user && isOnline ? (
                <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-6">
                  <div className="space-y-2">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#EAECEF]">
                      Entrega tu trabajo
                    </h2>
                    <p className="text-sm text-[#848E9C] leading-relaxed">
                      {event.status === 'closed'
                        ? 'Inicia sesión con la misma cuenta para consultar una entrega anterior. No se aceptan nuevos trabajos.'
                        : 'Inicia sesión con Google para subir tu evidencia y volver a consultar el estado desde este enlace.'}
                    </p>
                  </div>

                  {authError && (
                    <div className="p-3.5 rounded-lg bg-[#F6465D]/10 border border-[#F6465D]/30 text-sm text-[#FCA5A5]">
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void loginWithGoogle()}
                    disabled={signingIn}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[48px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors disabled:opacity-60"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    Continuar con Google
                  </button>

                  <p className="text-xs text-[#848E9C]">
                    Un envío único por cuenta de Google para este evento. Sin contraseñas adicionales.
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
                <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 sm:p-8 space-y-3">
                  <div className="flex items-center gap-2.5 text-[#F6465D]">
                    <AlertCircle className="w-5 h-5" />
                    <h2 className="font-display text-lg font-semibold text-[#EAECEF]">
                      Recepción de avances cerrada
                    </h2>
                  </div>
                  <p className="text-sm text-[#848E9C] leading-relaxed">
                    El organizador cerró el registro de nuevas entregas para este evento. Si ya
                    habías enviado tu avance con otra cuenta de Google, cambia de sesión para ver
                    tu pase digital.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  onPaste={handlePasteScreenshot}
                  noValidate
                  className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-3.5 sm:p-7 space-y-5 sm:space-y-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#2B3139]">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#EAECEF]">
                        {editingOfflineDraft
                          ? 'Editar envío local pendiente'
                          : isEditing
                            ? 'Actualizar tu Proof of Work'
                            : 'Enviar tu tarea (Proof of Work)'}
                      </h2>
                      <p className="text-xs text-[#848E9C] mt-1 [overflow-wrap:anywhere]">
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
                        className="min-h-[44px] px-2 text-xs text-[#B7BDC6] hover:text-[#EAECEF] transition-colors whitespace-nowrap"
                      >
                        Cancelar edición
                      </button>
                    )}
                  </div>

                  {submission?.status === 'changes_requested' && submission.adminNote && (
                    <div className="p-4 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 space-y-1">
                      <p className="text-xs font-semibold text-[#FCA5A5]">
                        Ajustes solicitados por el equipo
                      </p>
                      <p className="text-sm text-[#EAECEF] [overflow-wrap:anywhere]">{submission.adminNote}</p>
                    </div>
                  )}

                  {/* Screenshot / Pantallazo Uploader */}
                  {(event.requireScreenshot || screenshotDataUrl) && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <label
                          htmlFor="pow-screenshot"
                          className="flex items-center gap-2 text-sm font-medium text-[#EAECEF]"
                        >
                          <Camera className="w-4 h-4 text-[#F0B90B]" />
                          Pantallazo de tu GitHub / evidencia
                          {event.requireScreenshot && <span className="text-[#F0B90B]">*</span>}
                        </label>
                        <span className="hidden sm:inline text-[11px] text-[#848E9C]">
                          También puedes pegar (Ctrl+V)
                        </span>
                      </div>

                      <input
                        ref={fileInputRef}
                        id="pow-screenshot"
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleImageFile(e.target.files?.[0] ?? null)}
                        className="hidden"
                      />

                      {screenshotDataUrl ? (
                        <div className="rounded-xl bg-[#0B0E11] border border-[#2B3139] overflow-hidden">
                          <div className="p-2 flex items-center justify-center bg-[#0B0E11] sm:p-3">
                            <img
                              src={screenshotDataUrl}
                              alt="Vista previa del pantallazo"
                              className="max-w-full max-h-56 rounded-lg object-contain"
                            />
                          </div>
                          <div className="px-2.5 sm:px-3.5 border-t border-[#2B3139] flex flex-wrap items-center justify-between gap-x-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-[#0ECB81] font-medium">
                              <ImageIcon className="w-3.5 h-3.5" />
                              Captura optimizada lista
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="min-h-[44px] px-1 text-[#F0B90B] hover:underline font-medium"
                              >
                                Cambiar
                              </button>
                              <button
                                type="button"
                                onClick={() => setScreenshotDataUrl('')}
                                className="min-h-[44px] px-1 inline-flex items-center gap-1 text-[#FCA5A5] hover:underline"
                              >
                                <X className="w-3.5 h-3.5" />
                                Quitar
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={processingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full p-6 rounded-xl border border-dashed border-[#3B424D] bg-[#0B0E11] hover:border-[#F0B90B] transition-colors flex flex-col items-center justify-center gap-2 text-center"
                        >
                          {processingImage ? (
                            <>
                              <Loader2 className="w-6 h-6 text-[#F0B90B] animate-spin" />
                              <span className="text-sm font-medium text-[#EAECEF]">
                                Comprimiendo captura...
                              </span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-6 h-6 text-[#F0B90B]" />
                              <span className="text-sm font-medium text-[#EAECEF]">
                                Subir pantallazo o tomar foto
                              </span>
                              <span className="text-xs text-[#848E9C]">
                                PNG, JPG o WebP · Se optimiza automáticamente para subida rápida
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* GitHub Profile or Repo URL */}
                  {(event.requireGithub || !event.requireScreenshot || githubUrl) && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <label
                          htmlFor="pow-github"
                          className="flex items-center gap-2 text-sm font-medium text-[#EAECEF]"
                        >
                          <Github className="w-4 h-4 text-[#848E9C]" />
                          GitHub (usuario o enlace)
                          {event.requireGithub ? (
                            <span className="text-[#F0B90B]">*</span>
                          ) : (
                            <span className="text-xs font-normal text-[#848E9C]">(opcional)</span>
                          )}
                        </label>
                        {ownProfile?.githubUsername && !githubUrl.trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              setGithubUrl(`@${ownProfile.githubUsername}`)
                            }
                            className="min-h-[44px] text-left text-xs font-mono text-[#F0B90B] hover:underline [overflow-wrap:anywhere]"
                          >
                            Usar @{ownProfile.githubUsername}
                          </button>
                        )}
                      </div>
                      <input
                        id="pow-github"
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        aria-describedby="pow-github-hint"
                        required={event.requireGithub}
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        placeholder={
                          ownProfile?.githubUsername
                            ? `@${ownProfile.githubUsername}`
                            : '@tu-usuario'
                        }
                        maxLength={VALIDATION.GITHUB_URL_MAX}
                        className="w-full min-w-0 px-3.5 py-3 min-h-[48px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-base font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors"
                      />
                      <p id="pow-github-hint" className="text-xs text-[#B7BDC6]">
                        Escribe @usuario, usuario o pega el enlace a tu perfil o repositorio.
                      </p>
                    </div>
                  )}

                  {/* Live Deploy URL (only shown if required by organizer or already filled) */}
                  {(event.requireDeploy || deployUrl) && (
                    <div className="space-y-2">
                      <label
                        htmlFor="pow-deploy"
                        className="flex items-center gap-2 text-sm font-medium text-[#EAECEF]"
                      >
                        <Globe className="w-4 h-4 text-[#848E9C]" />
                        Despliegue en vivo (Vercel, Netlify o demo)
                        {event.requireDeploy && <span className="text-[#F0B90B]">*</span>}
                      </label>
                      <input
                        id="pow-deploy"
                        type="url"
                        required={event.requireDeploy}
                        value={deployUrl}
                        onChange={(e) => setDeployUrl(e.target.value)}
                        placeholder="https://tu-proyecto.vercel.app"
                        maxLength={VALIDATION.DEPLOY_URL_MAX}
                        className="w-full min-w-0 px-3.5 py-3 min-h-[48px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors"
                      />
                    </div>
                  )}

                  {/* Merch Preference & Shirt Size Picker */}
                  {hasItemizedMerch && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#EAECEF]">
                          Preferencia de premio <span className="text-[#F0B90B]">*</span>
                        </span>
                        <span className="text-xs text-[#848E9C]">Sujeto a stock disponible</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setMerchPreference('polera')}
                          className={`p-3.5 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                            merchPreference === 'polera'
                              ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#EAECEF]'
                              : 'bg-[#0B0E11] border-[#2B3139] text-[#848E9C] hover:border-[#474D57]'
                          }`}
                        >
                          <Shirt
                            className={`w-5 h-5 shrink-0 ${
                              merchPreference === 'polera' ? 'text-[#F0B90B]' : 'text-[#5E6673]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#EAECEF]">Polera</p>
                            <p className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                              {event.shirtStock} en stock
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMerchPreference('bolsa')}
                          className={`p-3.5 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                            merchPreference === 'bolsa'
                              ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#EAECEF]'
                              : 'bg-[#0B0E11] border-[#2B3139] text-[#848E9C] hover:border-[#474D57]'
                          }`}
                        >
                          <ShoppingBag
                            className={`w-5 h-5 shrink-0 ${
                              merchPreference === 'bolsa' ? 'text-[#F0B90B]' : 'text-[#5E6673]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#EAECEF]">Bolsa</p>
                            <p className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                              {event.bagStock} en stock
                            </p>
                          </div>
                        </button>
                      </div>

                      {merchPreference === 'polera' && (
                        <div className="space-y-1.5">
                          <span className="block text-xs text-[#848E9C]">
                            Selecciona tu talla de polera
                          </span>
                          <div className="grid grid-cols-4 gap-2">
                            {SHIRT_SIZES.map((sz) => {
                              const active = shirtSize === sz;
                              return (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => setShirtSize(sz)}
                                  className={`min-h-[42px] rounded-xl border font-mono text-sm font-semibold transition-colors ${
                                    active
                                      ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#F0B90B]'
                                      : 'bg-[#0B0E11] border-[#2B3139] text-[#848E9C] hover:border-[#474D57] hover:text-[#EAECEF]'
                                  }`}
                                >
                                  {sz}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Session Rating */}
                  <div className="space-y-2.5">
                    <span className="block text-sm font-medium text-[#EAECEF]">
                      Calificación de la jornada <span className="text-[#F0B90B]">*</span>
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
                                ? 'bg-[#F0B90B]/15 border-[#F0B90B] text-[#F0B90B]'
                                : 'bg-[#0B0E11] border-[#2B3139] text-[#848E9C] hover:border-[#474D57] hover:text-[#EAECEF]'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                selected ? 'fill-[#F0B90B] text-[#F0B90B]' : 'text-[#5E6673]'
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
                      className="block text-sm font-medium text-[#EAECEF]"
                    >
                      {event.feedbackPrompt || 'Feedback de la jornada'}{' '}
                      <span className="text-[#F0B90B]">*</span>
                    </label>
                    <textarea
                      id="pow-feedback"
                      required
                      rows={3}
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Cuéntanos qué aprendiste, qué te gustó más y qué podríamos mejorar en la próxima edición..."
                      maxLength={VALIDATION.FEEDBACK_TEXT_MAX}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors resize-y"
                    />
                  </div>

                  {/* Optional Notes */}
                  <div className="space-y-2">
                    <label
                      htmlFor="pow-notes"
                      className="block text-sm font-medium text-[#EAECEF]"
                    >
                      Notas adicionales{' '}
                      <span className="text-xs font-normal text-[#848E9C]">(opcional)</span>
                    </label>
                    <textarea
                      id="pow-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Algún comentario extra sobre tu entrega para el organizador."
                      maxLength={VALIDATION.NOTES_MAX}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none transition-colors resize-y"
                    />
                  </div>

                  {formError && (
                    <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-sm text-[#FCA5A5]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || processingImage}
                    className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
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
            {/* Secondary: event and reward details */}
            <aside className="min-w-0 lg:col-span-5 space-y-3 sm:space-y-5">
              {user && <AttendeeProfileCard compact onProfileChange={setOwnProfile} />}
              <div className="bg-[#181A20] border border-[#2B3139] border-t-2 border-t-[#F0B90B] rounded-2xl overflow-hidden">
                <div className="relative h-28 sm:h-48 bg-[#1E2329] overflow-hidden">
                  {!imgFailed ? (
                    <img
                      src={MERCH_BANNER_IMAGE}
                      alt={`Merch del evento: ${event.merchName}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#1E2329] to-[#0B0E11] flex items-center justify-center">
                      <Gift className="w-10 h-10 text-[#F0B90B]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#181A20] via-[#181A20]/50 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5">
                    <p className="text-xs text-[#F0B90B] font-medium">
                      Edición limitada de merch
                    </p>
                    <p className="font-display text-lg font-bold text-[#EAECEF] leading-snug">
                      {event.merchName}
                    </p>
                  </div>
                </div>

                {/* Event Details */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#848E9C]">
                      <span
                        className={
                          event.status === 'active'
                            ? 'text-[#F0B90B] font-medium'
                            : 'text-[#F6465D] font-medium'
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

                    <h2 className="font-display text-2xl font-bold tracking-tight text-[#EAECEF]">
                      {event.title}
                    </h2>
                  </div>

                  {/* Gamified Speed + Internal Raffle Narrative */}
                  {(event.raffleEnabled || event.speedWinnersCount > 0 || hasItemizedMerch) && (
                    <div className="pt-4 border-t border-[#2B3139] space-y-3">
                      <p className="text-xs font-semibold text-[#F0B90B] flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5" />
                        Dinámica: Proof of Work + Velocidad
                      </p>

                      <div className="space-y-2 text-xs text-[#B7BDC6] leading-relaxed">
                        {event.speedWinnersCount > 0 && (
                          <p>
                            <span className="text-[#EAECEF] font-semibold">
                              {event.speedWinnersCount === 1
                                ? '1.º más rápido validado:'
                                : `Top ${event.speedWinnersCount} más rápidos validados:`}
                            </span>{' '}
                            elige premio directo en el stand (Bolsa o Polera).
                          </p>
                        )}
                        {event.raffleEnabled && (
                          <p className="flex items-start gap-1.5">
                            <Dices className="w-3.5 h-3.5 text-[#0ECB81] shrink-0 mt-0.5" />
                            <span>
                              <span className="text-[#EAECEF] font-semibold">
                                Lotería Interna:
                              </span>{' '}
                              todas las demás entregas aprobadas entran al sorteo en vivo por el
                              merch restante y desbloquean su certificado oficial.
                            </span>
                          </p>
                        )}
                      </div>

                      {hasItemizedMerch && (
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <div className="px-3 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#848E9C]">
                              <Shirt className="w-3.5 h-3.5 text-[#F0B90B]" />
                              Poleras
                            </span>
                            <span className="font-mono text-sm font-semibold text-[#EAECEF] tabular-nums">
                              {event.shirtStock}
                            </span>
                          </div>
                          <div className="px-3 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#848E9C]">
                              <ShoppingBag className="w-3.5 h-3.5 text-[#F0B90B]" />
                              Bolsas
                            </span>
                            <span className="font-mono text-sm font-semibold text-[#EAECEF] tabular-nums">
                              {event.bagStock}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!hasItemizedMerch && event.merchStock > 0 && (
                    <div className="pt-4 border-t border-[#2B3139] flex items-center justify-between text-xs text-[#848E9C]">
                      <span>Stock disponible de merch</span>
                      <span className="font-mono text-[#EAECEF] tabular-nums">
                        {event.merchStock} unidades
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </aside>
            </div>
          </div>
        )}

        {event && (
          <div id="ranking" className="mt-10 pt-8 border-t border-[#2B3139]">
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
