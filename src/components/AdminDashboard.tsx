import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  Github,
  Globe,
  Inbox,
  Loader2,
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  QrCode,
  Search,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AdminPushModal } from '@/src/components/AdminPushModal';
import { AnalyticsPanel } from '@/src/components/AnalyticsPanel';
import { EventFormModal } from '@/src/components/EventFormModal';
import { OverviewStatsSection } from '@/src/components/OverviewStatsSection';
import { QRCodeGenerator } from '@/src/components/QRCodeGenerator';
import { QrProjectionModal } from '@/src/components/QrProjectionModal';
import { SubmissionInspectorDrawer } from '@/src/components/SubmissionInspectorDrawer';
import { useToast } from '@/src/components/Toast';
import { useAuth } from '@/src/context/AuthContext';
import {
  ensureNotificationServiceWorker,
  getPushSupportInfo,
  loadAdminPushPreferences,
  playStandChime,
  requestAdminPushPermission,
  saveAdminPushPreferences,
  sendAdminPushNotification,
  subscribeServiceWorkerPushClicks,
  type AdminPushActionMessage,
  type AdminPushPreferences,
  type PushSupportInfo,
} from '@/src/lib/adminPushNotifications';
import {
  addAdminMember,
  confirmMerchDelivery,
  deleteEvent,
  removeAdminMember,
  reviewSubmission,
  subscribeAdmins,
  subscribeAllEvents,
  subscribeAllProfiles,
  subscribeAllSubmissions,
  syncRankingsFromSubmissions,
  toggleEventStatus,
} from '@/src/lib/firestoreService';
import {
  buildEventShareUrl,
  buildGithubProfileUrl,
  exportSubmissionsToCsv,
  formatDateTime,
  formatPortfolioHost,
  formatQuotaOrPermissionError,
} from '@/src/lib/utils';
import type {
  AdminMember,
  AttendeeProfile,
  EventItem,
  Submission,
  SubmissionStatus,
} from '@/src/types';
import { BOOTSTRAP_ADMIN_EMAIL, STATUS_META } from '@/src/types';

type AdminTab = 'overview' | 'submissions' | 'stand' | 'analytics' | 'feedback' | 'team';

interface AdminDashboardProps {
  onNavigateHome: () => void;
  onOpenEventAsAttendee: (slug: string) => void;
}

export function AdminDashboard({
  onNavigateHome,
  onOpenEventAsAttendee,
}: AdminDashboardProps) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Events state
  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventFilter, setEventFilter] = useState<'active' | 'all'>('active');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  // Live submissions across all events (zero flash on switch + live counts per active event)
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(true);

  // Filters & drawers
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [standQuery, setStandQuery] = useState('');
  const [standBusyId, setStandBusyId] = useState<string | null>(null);
  const [quickApproveBusyId, setQuickApproveBusyId] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);

  // Real-time incoming submission & merch-ready notifications
  const [incomingAlerts, setIncomingAlerts] = useState<
    {
      id: string;
      eventId: string;
      eventTitle: string;
      merchName: string;
      userName: string;
      passCode: string;
      kind: 'new' | 'resubmitted' | 'approved_ready';
    }[]
  >([]);
  const knownSubmissionIdsRef = useRef<Set<string> | null>(null);
  const knownStatusesRef = useRef<Map<string, SubmissionStatus>>(new Map());
  const rankingSyncedRef = useRef(false);

  // Admin Web Push Notifications state
  const [pushSupport, setPushSupport] = useState<PushSupportInfo>(() => getPushSupportInfo());
  const [pushPrefs, setPushPrefs] = useState<AdminPushPreferences>(() =>
    loadAdminPushPreferences()
  );
  const [showPushModal, setShowPushModal] = useState(false);
  const pushPrefsRef = useRef<AdminPushPreferences>(pushPrefs);
  pushPrefsRef.current = pushPrefs;

  // Modals
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [showProjection, setShowProjection] = useState(false);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  // Admins & Attendee Profiles state
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [profilesByUser, setProfilesByUser] = useState<Record<string, AttendeeProfile>>({});
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);

  useEffect(() => {
    setEventsLoading(true);
    const unsub = subscribeAllEvents(
      (list) => {
        setEvents(list);
        setSelectedSlug((prev) => {
          if (prev && list.some((e) => e.slug === prev)) return prev;
          return list[0]?.slug ?? null;
        });
        setEventsLoading(false);
      },
      (err) => {
        showToast(formatQuotaOrPermissionError(err), 'error');
        setEventsLoading(false);
      }
    );
    return unsub;
  }, [showToast]);

  const activeEvents = useMemo(
    () => events.filter((e) => e.status === 'active'),
    [events]
  );

  const visibleSidebarEvents = useMemo(
    () => (eventFilter === 'active' ? activeEvents : events),
    [eventFilter, activeEvents, events]
  );

  const selectedEvent = useMemo(
    () => events.find((e) => e.slug === selectedSlug) ?? null,
    [events, selectedSlug]
  );

  const handlePushActionClick = useCallback((message: AdminPushActionMessage) => {
    if (message.eventId) {
      setSelectedSlug(message.eventId);
    }

    if (message.targetTab === 'stand' || message.action === 'open_stand') {
      setActiveTab('stand');
      if (message.passCode) {
        setStandQuery(message.passCode);
      }
      setInspectingId(null);
    } else if (message.submissionId) {
      setActiveTab('submissions');
      setInspectingId(message.submissionId);
    }

    if (message.submissionId) {
      setIncomingAlerts((prev) => prev.filter((a) => a.id !== message.submissionId));
    }
  }, []);

  useEffect(() => {
    const syncSupport = () => setPushSupport(getPushSupportInfo());
    window.addEventListener('focus', syncSupport);
    const unsubClicks = subscribeServiceWorkerPushClicks(handlePushActionClick);

    if (pushSupport.permission === 'granted' && pushPrefsRef.current.enabled) {
      void ensureNotificationServiceWorker();
    }

    return () => {
      window.removeEventListener('focus', syncSupport);
      unsubClicks();
    };
  }, [handlePushActionClick, pushSupport.permission]);

  const handleEnablePush = useCallback(async () => {
    const result = await requestAdminPushPermission();
    const updatedSupport = getPushSupportInfo();
    setPushSupport(updatedSupport);

    if (result.permission === 'granted') {
      const next: AdminPushPreferences = { ...pushPrefsRef.current, enabled: true };
      setPushPrefs(next);
      saveAdminPushPreferences(next);
      if (next.soundEnabled) {
        playStandChime('ready');
      }
      showToast('Notificaciones push activadas para el stand de merch.', 'success');
    } else if (result.permission === 'denied') {
      showToast(
        'Permiso de notificaciones bloqueado en el navegador. Habilítalo desde los ajustes del sitio.',
        'error'
      );
    } else if (result.permission === 'unsupported') {
      showToast('Este navegador no soporta notificaciones push nativas.', 'error');
    } else {
      showToast(
        updatedSupport.inIframe
          ? 'El navegador no mostró el permiso en vista embebida. Abre la app en una pestaña propia para activar push.'
          : 'No se otorgó permiso para notificaciones push.',
        'info'
      );
    }
  }, [showToast]);

  const handleDisablePush = useCallback(() => {
    const next: AdminPushPreferences = { ...pushPrefsRef.current, enabled: false };
    setPushPrefs(next);
    saveAdminPushPreferences(next);
    showToast('Notificaciones push pausadas en este dispositivo.', 'info');
  }, [showToast]);

  const handleUpdatePushPrefs = useCallback((patch: Partial<AdminPushPreferences>) => {
    setPushPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAdminPushPreferences(next);
      return next;
    });
  }, []);

  const handleSendTestPush = useCallback(async () => {
    const evtTitle = selectedEvent?.title || 'PoW Pass';
    const merchLabel = selectedEvent?.merchName || 'Kit de merch del evento';
    const status = await sendAdminPushNotification(
      {
        title: 'Merch lista para entregar · POW-TEST',
        body: `Prueba del stand en ${evtTitle}. Entrega lista: ${merchLabel}.`,
        tag: `powpass-test-${Date.now()}`,
        eventId: selectedEvent?.slug,
        passCode: '',
        targetTab: 'stand',
        primaryActionId: 'open_stand',
        primaryActionLabel: 'Ir al stand',
      },
      handlePushActionClick
    );

    if (status === 'not-granted') {
      showToast('Activa primero el permiso de notificaciones en tu navegador.', 'error');
      return;
    }

    if (pushPrefsRef.current.soundEnabled) {
      playStandChime('ready');
    }
    showToast('Notificación push de prueba enviada.', 'success');
  }, [selectedEvent, handlePushActionClick, showToast]);

  useEffect(() => {
    setSubmissionsLoading(true);
    const unsub = subscribeAllSubmissions(
      (list) => {
        if (knownSubmissionIdsRef.current === null) {
          // Initial hydration: seed known submissions silently without firing alerts
          knownSubmissionIdsRef.current = new Set(list.map((s) => s.id));
          knownStatusesRef.current = new Map(list.map((s) => [s.id, s.status]));
        } else {
          const freshAlerts: {
            id: string;
            eventId: string;
            eventTitle: string;
            merchName: string;
            userName: string;
            passCode: string;
            kind: 'new' | 'resubmitted' | 'approved_ready';
          }[] = [];

          for (const sub of list) {
            const isBrandNew = !knownSubmissionIdsRef.current.has(sub.id);
            const prevStatus = knownStatusesRef.current.get(sub.id);
            const isResubmitted =
              !isBrandNew &&
              prevStatus === 'changes_requested' &&
              sub.status === 'pending';
            const isApprovedReadyNow =
              sub.status === 'approved' &&
              (isBrandNew ||
                (prevStatus !== undefined &&
                  prevStatus !== 'approved' &&
                  prevStatus !== 'merch_claimed'));

            if (isApprovedReadyNow) {
              freshAlerts.push({
                id: sub.id,
                eventId: sub.eventId,
                eventTitle: sub.eventTitle,
                merchName: sub.merchName,
                userName: sub.userName,
                passCode: sub.passCode,
                kind: 'approved_ready',
              });
            } else if ((isBrandNew && sub.status === 'pending') || isResubmitted) {
              freshAlerts.push({
                id: sub.id,
                eventId: sub.eventId,
                eventTitle: sub.eventTitle,
                merchName: sub.merchName,
                userName: sub.userName,
                passCode: sub.passCode,
                kind: isBrandNew ? 'new' : 'resubmitted',
              });
            }
          }

          knownSubmissionIdsRef.current = new Set(list.map((s) => s.id));
          knownStatusesRef.current = new Map(list.map((s) => [s.id, s.status]));

          if (freshAlerts.length > 0) {
            const approvedAlerts = freshAlerts.filter((a) => a.kind === 'approved_ready');
            const pendingAlerts = freshAlerts.filter((a) => a.kind !== 'approved_ready');
            const currentPushPrefs = pushPrefsRef.current;

            setIncomingAlerts((prev) => {
              const incomingIds = new Set(freshAlerts.map((a) => a.id));
              const remaining = prev.filter((a) => !incomingIds.has(a.id));
              return [...freshAlerts, ...remaining].slice(0, 6);
            });

            // 1. Trigger Web Push Notifications & optional stand sound
            if (currentPushPrefs.enabled) {
              let playedSound = false;

              if (approvedAlerts.length > 0 && currentPushPrefs.notifyOnReadyForMerch) {
                const top = approvedAlerts[0];
                void sendAdminPushNotification(
                  {
                    title:
                      approvedAlerts.length === 1
                        ? `Merch lista para entregar · ${top.passCode}`
                        : `${approvedAlerts.length} pases listos para entregar merch`,
                    body:
                      approvedAlerts.length === 1
                        ? `${top.userName} completó todas sus tareas en ${top.eventTitle}. Entrega inmediata: ${top.merchName}.`
                        : `${top.userName} (${top.passCode}) y ${approvedAlerts.length - 1} más ya pueden retirar su merch en el stand.`,
                    tag: `powpass-ready-${top.id}`,
                    eventId: top.eventId,
                    submissionId: top.id,
                    passCode: top.passCode,
                    targetTab: 'stand',
                    requireInteraction: true,
                    primaryActionId: 'open_stand',
                    primaryActionLabel: 'Ir al stand',
                  },
                  handlePushActionClick
                );
                if (currentPushPrefs.soundEnabled) {
                  playStandChime('ready');
                  playedSound = true;
                }
              }

              if (pendingAlerts.length > 0 && currentPushPrefs.notifyOnNewSubmission) {
                const top = pendingAlerts[0];
                void sendAdminPushNotification(
                  {
                    title:
                      pendingAlerts.length === 1
                        ? `Tareas completadas por ${top.userName}`
                        : `${pendingAlerts.length} nuevos envíos completados`,
                    body:
                      pendingAlerts.length === 1
                        ? `${top.eventTitle} · ${top.passCode}. Revisa y aprueba para entregar ${top.merchName}.`
                        : `${top.userName} (${top.passCode}) y ${pendingAlerts.length - 1} más esperan aprobación.`,
                    tag: `powpass-submit-${top.id}`,
                    eventId: top.eventId,
                    submissionId: top.id,
                    passCode: top.passCode,
                    targetTab: 'submissions',
                    primaryActionId: 'inspect',
                    primaryActionLabel: 'Revisar',
                  },
                  handlePushActionClick
                );
                if (currentPushPrefs.soundEnabled && !playedSound) {
                  playStandChime('incoming');
                }
              }
            }

            // 2. Trigger in-app toast alert
            if (approvedAlerts.length > 0 && pendingAlerts.length === 0) {
              const item = approvedAlerts[0];
              showToast(
                approvedAlerts.length === 1
                  ? `${item.userName} completó sus tareas (${item.passCode}). Listo para entregar ${item.merchName}.`
                  : `${approvedAlerts.length} asistentes listos para retirar merch en el stand.`,
                'incoming',
                {
                  actionLabel: 'Ir al stand',
                  onAction: () => {
                    setSelectedSlug(item.eventId);
                    setActiveTab('stand');
                    setStandQuery(item.passCode);
                    setIncomingAlerts((prev) => prev.filter((a) => a.id !== item.id));
                  },
                }
              );
            } else if (freshAlerts.length === 1) {
              const item = freshAlerts[0];
              showToast(
                item.kind === 'new'
                  ? `Nuevo envío de ${item.userName} en ${item.eventTitle} (${item.passCode}).`
                  : `${item.userName} reenvió su avance corregido (${item.passCode}).`,
                'incoming',
                {
                  actionLabel: 'Revisar',
                  onAction: () => {
                    setSelectedSlug(item.eventId);
                    setInspectingId(item.id);
                    setIncomingAlerts((prev) => prev.filter((a) => a.id !== item.id));
                  },
                }
              );
            } else {
              const first = freshAlerts[0];
              showToast(
                `Se recibieron ${freshAlerts.length} actualizaciones de tareas en tiempo real.`,
                'incoming',
                {
                  actionLabel: 'Ver bandeja',
                  onAction: () => {
                    setSelectedSlug(first.eventId);
                    setActiveTab('submissions');
                  },
                }
              );
            }
          }
        }

        setAllSubmissions(list);
        setSubmissionsLoading(false);
      },
      (err) => {
        showToast(formatQuotaOrPermissionError(err), 'error');
        setSubmissionsLoading(false);
      }
    );
    return unsub;
  }, [showToast, handlePushActionClick]);

  useEffect(() => {
    if (submissionsLoading || rankingSyncedRef.current) return;
    rankingSyncedRef.current = true;
    void syncRankingsFromSubmissions(allSubmissions).catch(() => {
      // Non-blocking background sync; individual approvals also update rankings directly
    });
  }, [submissionsLoading, allSubmissions]);

  const countsByEvent = useMemo(() => {
    const map: Record<string, { total: number; pending: number; approved: number; claimed: number }> = {};
    for (const s of allSubmissions) {
      if (!map[s.eventId]) {
        map[s.eventId] = { total: 0, pending: 0, approved: 0, claimed: 0 };
      }
      map[s.eventId].total += 1;
      if (s.status === 'pending') map[s.eventId].pending += 1;
      else if (s.status === 'approved') map[s.eventId].approved += 1;
      else if (s.status === 'merch_claimed') map[s.eventId].claimed += 1;
    }
    return map;
  }, [allSubmissions]);

  const submissions = useMemo(
    () => (selectedSlug ? allSubmissions.filter((s) => s.eventId === selectedSlug) : []),
    [allSubmissions, selectedSlug]
  );

  const pendingSubmissions = useMemo(
    () => submissions.filter((s) => s.status === 'pending'),
    [submissions]
  );

  useEffect(() => {
    const unsub = subscribeAdmins(
      (list) => setAdmins(list),
      (err) => showToast(formatQuotaOrPermissionError(err), 'error')
    );
    return unsub;
  }, [showToast]);

  useEffect(() => {
    const unsub = subscribeAllProfiles(
      (map) => setProfilesByUser(map),
      () => {
        // Non-blocking: submissions still work if profiles fail to load
      }
    );
    return unsub;
  }, []);

  const metrics = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let claimed = 0;
    let changes = 0;
    let ratingSum = 0;

    for (const s of submissions) {
      ratingSum += s.feedbackRating;
      if (s.status === 'pending') pending += 1;
      else if (s.status === 'approved') approved += 1;
      else if (s.status === 'merch_claimed') claimed += 1;
      else if (s.status === 'changes_requested') changes += 1;
    }

    const total = submissions.length;
    const avgRating = total > 0 ? ratingSum / total : 0;
    return { total, pending, approved, claimed, changes, avgRating };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!needle) return true;
      const profile = profilesByUser[s.userId];
      return (
        s.userName.toLowerCase().includes(needle) ||
        s.userEmail.toLowerCase().includes(needle) ||
        s.passCode.toLowerCase().includes(needle) ||
        s.githubUrl.toLowerCase().includes(needle) ||
        (profile?.githubUsername ?? '').toLowerCase().includes(needle) ||
        (profile?.portfolioUrl ?? '').toLowerCase().includes(needle) ||
        (profile?.headline ?? '').toLowerCase().includes(needle)
      );
    });
  }, [submissions, statusFilter, searchQuery, profilesByUser]);

  const standMatches = useMemo(() => {
    const raw = standQuery.trim().toUpperCase();
    const cleaned = raw.startsWith('POWPASS:') ? raw.split(':').pop() || raw : raw;
    if (!cleaned) {
      return submissions.filter((s) => s.status === 'approved');
    }
    const lower = cleaned.toLowerCase();
    return submissions.filter(
      (s) =>
        s.passCode.toUpperCase().includes(cleaned) ||
        s.userName.toLowerCase().includes(lower) ||
        s.userEmail.toLowerCase().includes(lower)
    );
  }, [submissions, standQuery]);

  const inspectingSubmission = useMemo(
    () => submissions.find((s) => s.id === inspectingId) ?? null,
    [submissions, inspectingId]
  );

  const shareUrl = selectedEvent ? buildEventShareUrl(selectedEvent.slug) : '';

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace del evento copiado.', 'success');
    } catch {
      showToast('No se pudo copiar automáticamente.', 'error');
    }
  };

  const handleToggleEventStatus = async () => {
    if (!selectedEvent) return;
    const next = selectedEvent.status === 'active' ? 'closed' : 'active';
    try {
      await toggleEventStatus(selectedEvent.slug, next);
      showToast(
        next === 'active' ? 'Evento reactivado para recibir avances.' : 'Recepción de avances cerrada.',
        'success'
      );
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    }
  };

  const handleDeleteEvent = async (slug: string) => {
    try {
      await deleteEvent(slug);
      setConfirmDeleteSlug(null);
      showToast('Evento eliminado.', 'info');
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    }
  };

  const handleQuickStandClaim = async (sub: Submission) => {
    setStandBusyId(sub.id);
    try {
      await confirmMerchDelivery(sub.id, sub.adminNote);
      showToast(`Merch entregada a ${sub.userName} (${sub.passCode}).`, 'success');
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setStandBusyId(null);
    }
  };

  const handleQuickApprove = async (sub: Submission) => {
    setQuickApproveBusyId(sub.id);
    try {
      await reviewSubmission(sub.id, 'approved', sub.adminNote);
      showToast(`Avance de ${sub.userName} aprobado (${sub.passCode}).`, 'success');
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setQuickApproveBusyId(null);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminSaving(true);
    try {
      await addAdminMember(newAdminEmail, newAdminName);
      setNewAdminEmail('');
      setNewAdminName('');
      showToast('Organizador agregado al equipo admin.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error && err.message.includes('válido')
          ? err.message
          : formatQuotaOrPermissionError(err),
        'error'
      );
    } finally {
      setAdminSaving(false);
    }
  };

  const handleRemoveAdmin = async (member: AdminMember) => {
    try {
      await removeAdminMember(member.id);
      showToast(`Acceso revocado para ${member.email}.`, 'info');
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'overview', label: 'Eventos y QR', icon: QrCode },
    { id: 'submissions', label: 'Bandeja de avances', icon: Inbox, count: metrics.pending },
    { id: 'stand', label: 'Stand de merch', icon: Gift, count: metrics.approved },
    { id: 'analytics', label: 'Estadísticas', icon: BarChart3 },
    { id: 'feedback', label: 'Feedback y CSV', icon: MessageSquare },
    { id: 'team', label: 'Equipo admin', icon: Users },
  ];

  const ratingDistribution = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    for (const s of submissions) {
      const idx = Math.max(0, Math.min(4, Math.round(s.feedbackRating) - 1));
      counts[idx] += 1;
    }
    return counts;
  }, [submissions]);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="h-14 px-5 border-b border-[#242B35] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-lg font-bold tracking-tight text-[#F3F5F7] hover:text-[#A3E635] transition-colors whitespace-nowrap"
        >
          PoW Pass
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 text-[#94A3B8] hover:text-[#F3F5F7]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="p-3 space-y-1 border-b border-[#242B35]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#161B22] text-[#A3E635]'
                  : 'text-[#9CA3AF] hover:text-[#F3F5F7] hover:bg-[#11151B]'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#F3F5F7]">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Events Switcher */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        <div className="px-2 pt-1 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#94A3B8]">Eventos</span>
          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setShowEventModal(true);
              setMobileMenuOpen(false);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo
          </button>
        </div>

        {/* Active vs All Event Filter */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090B0E] border border-[#242B35]">
          <button
            type="button"
            onClick={() => setEventFilter('active')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors tabular-nums ${
              eventFilter === 'active'
                ? 'bg-[#161B22] text-[#A3E635]'
                : 'text-[#94A3B8] hover:text-[#F3F5F7]'
            }`}
          >
            Activos ({activeEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setEventFilter('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors tabular-nums ${
              eventFilter === 'all'
                ? 'bg-[#161B22] text-[#F3F5F7]'
                : 'text-[#94A3B8] hover:text-[#F3F5F7]'
            }`}
          >
            Todos ({events.length})
          </button>
        </div>

        {eventsLoading ? (
          <div className="space-y-2 px-1">
            <div className="h-10 rounded-lg bg-[#161B22] animate-pulse" />
            <div className="h-10 rounded-lg bg-[#161B22] animate-pulse" />
          </div>
        ) : visibleSidebarEvents.length === 0 ? (
          <p className="px-2 py-2 text-xs text-[#64748B]">
            {eventFilter === 'active'
              ? 'No hay eventos activos en este momento.'
              : 'Aún no creaste ningún evento.'}
          </p>
        ) : (
          <div className="space-y-1">
            {visibleSidebarEvents.map((evt) => {
              const isSelected = evt.slug === selectedSlug;
              const evtCounts = countsByEvent[evt.slug];
              return (
                <button
                  key={evt.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSlug(evt.slug);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors border ${
                    isSelected
                      ? 'bg-[#161B22] border-[#2D3643] text-[#F3F5F7]'
                      : 'bg-transparent border-transparent text-[#9CA3AF] hover:bg-[#11151B] hover:text-[#F3F5F7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium truncate">{evt.title}</p>
                    {evtCounts && evtCounts.pending > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-[#F59E0B] tabular-nums shrink-0">
                        {evtCounts.pending}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] truncate mt-0.5 font-mono tabular-nums">
                    {evt.status === 'active' ? 'Activo' : 'Cerrado'} · {evtCounts?.total ?? 0} envíos
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Push Notifications Control */}
      <div className="px-3 py-2.5 border-t border-[#242B35] shrink-0">
        <button
          type="button"
          onClick={() => {
            setShowPushModal(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-[#D1D5DB] hover:bg-[#11151B] hover:text-[#F3F5F7] transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2 truncate">
            {pushSupport.permission === 'granted' && pushPrefs.enabled ? (
              <BellRing className="w-4 h-4 text-[#A3E635] shrink-0" />
            ) : (
              <Bell className="w-4 h-4 text-[#94A3B8] shrink-0" />
            )}
            <span className="truncate">Notificaciones push</span>
          </span>
          <span
            className={`font-mono text-[11px] shrink-0 ${
              pushSupport.permission === 'granted' && pushPrefs.enabled
                ? 'text-[#A3E635]'
                : pushSupport.permission === 'denied'
                  ? 'text-[#FCA5A5]'
                  : 'text-[#64748B]'
            }`}
          >
            {pushSupport.permission === 'granted' && pushPrefs.enabled
              ? 'Activas'
              : pushSupport.permission === 'denied'
                ? 'Bloq.'
                : 'Off'}
          </span>
        </button>
      </div>

      {/* Account Footer */}
      <div className="p-3 border-t border-[#242B35] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#F3F5F7] truncate">
            {user?.displayName || 'Organizador'}
          </p>
          <p className="text-[11px] text-[#64748B] truncate">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Cerrar sesión"
          className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F3F5F7] hover:bg-[#161B22] transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7] flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#242B35] bg-[#0C0F14] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/70 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] bg-[#0C0F14] border-r border-[#242B35] h-full">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 border-b border-[#242B35] bg-[#090B0E]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#94A3B8] hover:text-[#F3F5F7]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#94A3B8] hidden sm:inline whitespace-nowrap">
                Panel Admin
              </span>
              <span className="text-[#4B5563] hidden sm:inline">/</span>
              <span className="font-medium text-[#F3F5F7] truncate">
                {selectedEvent
                  ? selectedEvent.title
                  : navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {selectedEvent && (
              <button
                type="button"
                onClick={() => onOpenEventAsAttendee(selectedEvent.slug)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Vista asistente
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setShowEventModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nuevo evento
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Live Visual Alert Banner for Completed Tasks & Merch Pickup */}
          {incomingAlerts.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="bg-[#161B22] border border-[#A3E635]/50 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                {incomingAlerts[0].kind === 'approved_ready' ? (
                  <Gift className="w-4 h-4 text-[#A3E635] shrink-0 mt-0.5 sm:mt-0" />
                ) : (
                  <BellRing className="w-4 h-4 text-[#A3E635] shrink-0 mt-0.5 sm:mt-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F3F5F7] truncate">
                    {incomingAlerts.length === 1
                      ? incomingAlerts[0].kind === 'approved_ready'
                        ? `${incomingAlerts[0].userName} completó sus tareas · listo para entregar merch`
                        : incomingAlerts[0].kind === 'new'
                          ? `Nuevo envío recibido de ${incomingAlerts[0].userName}`
                          : `${incomingAlerts[0].userName} reenvió su tarea corregida`
                      : `${incomingAlerts.length} nuevas alertas de tareas y entregas en tiempo real`}
                  </p>
                  <p className="text-xs text-[#94A3B8] truncate">
                    {incomingAlerts[0].eventTitle} ·{' '}
                    <span className="font-mono text-[#D1D5DB] tabular-nums">
                      {incomingAlerts[0].passCode}
                    </span>
                    {incomingAlerts[0].kind === 'approved_ready'
                      ? ` · ${incomingAlerts[0].merchName}`
                      : ''}
                    {incomingAlerts.length > 1
                      ? ` y ${incomingAlerts.length - 1} más`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const top = incomingAlerts[0];
                    setSelectedSlug(top.eventId);
                    if (top.kind === 'approved_ready') {
                      setActiveTab('stand');
                      setStandQuery(top.passCode);
                      setInspectingId(null);
                    } else {
                      setInspectingId(top.id);
                    }
                    setIncomingAlerts((prev) => prev.filter((a) => a.id !== top.id));
                  }}
                  className="px-3.5 py-2 min-h-[38px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap"
                >
                  {incomingAlerts[0].kind === 'approved_ready'
                    ? 'Entregar en stand'
                    : 'Revisar ahora'}
                </button>
                <button
                  type="button"
                  onClick={() => setIncomingAlerts([])}
                  aria-label="Descartar alertas"
                  className="px-3 py-2 min-h-[38px] rounded-lg border border-[#242B35] text-xs font-medium text-[#94A3B8] hover:text-[#F3F5F7] hover:border-[#364150] transition-colors whitespace-nowrap"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* Analytics & Team tabs work across all events */}
          {activeTab === 'analytics' ? (
            <AnalyticsPanel
              events={events}
              submissions={allSubmissions}
              loading={eventsLoading || submissionsLoading}
              selectedSlug={selectedSlug}
              onSelectEvent={(slug) => {
                setSelectedSlug(slug);
                setActiveTab('overview');
              }}
              onCreateEvent={() => {
                setEditingEvent(null);
                setShowEventModal(true);
              }}
              onOpenStand={() => setActiveTab('stand')}
            />
          ) : activeTab === 'team' ? (
            <section className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#F3F5F7]">
                  Equipo administrador
                </h1>
                <p className="text-sm text-[#94A3B8] mt-1">
                  Autoriza cuentas de Google de tu equipo para revisar avances y entregar merch en el stand al mismo tiempo.
                </p>
              </div>

              <form
                onSubmit={handleAddAdmin}
                className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-5 space-y-1.5">
                  <label htmlFor="admin-email" className="block text-xs font-medium text-[#94A3B8]">
                    Correo de Google del organizador
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="staff@comunidad.dev"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-4 space-y-1.5">
                  <label htmlFor="admin-name" className="block text-xs font-medium text-[#94A3B8]">
                    Nombre o rol (opcional)
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Ej. Stand de Merch"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#090B0E] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={adminSaving}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
                  >
                    {adminSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    Autorizar correo
                  </button>
                </div>
              </form>

              <div className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#242B35] flex items-center justify-between text-xs text-[#94A3B8]">
                  <span>Organizadores con acceso</span>
                  <span className="font-mono tabular-nums">{admins.length + 1} cuentas</span>
                </div>

                <div className="divide-y divide-[#242B35]">
                  {/* Bootstrap Owner */}
                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F3F5F7] truncate">
                        {BOOTSTRAP_ADMIN_EMAIL}
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        Administrador principal · Acceso permanente
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#A3E635] shrink-0">
                      Propietario
                    </span>
                  </div>

                  {admins.map((member) => (
                    <div
                      key={member.id}
                      className="px-5 py-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F3F5F7] truncate">
                          {member.email}
                        </p>
                        <p className="text-xs text-[#94A3B8] mt-0.5">
                          {[member.displayName || 'Organizador', `Agregado ${formatDateTime(member.createdAt)}`]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveAdmin(member)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#242B35] text-xs font-medium text-[#FCA5A5] hover:border-[#EF4444] transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ) : eventsLoading ? (
            <div className="space-y-4">
              <div className="h-28 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
              <div className="h-72 rounded-2xl bg-[#11151B] border border-[#242B35] animate-pulse" />
            </div>
          ) : !selectedEvent ? (
            /* Empty State when no events exist yet */
            <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto my-8 space-y-5">
              <div className="w-12 h-12 rounded-xl bg-[#161B22] border border-[#242B35] flex items-center justify-center mx-auto text-[#A3E635]">
                <QrCode className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#F3F5F7]">
                  Crea tu primer evento con código QR
                </h1>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Define la consigna del evento y la merch a entregar. Generaremos al instante un
                  enlace y un QR proyectable para que los asistentes suban su GitHub, despliegue y
                  feedback de la jornada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setShowEventModal(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Crear primer evento
              </button>
            </div>
          ) : (
            <>
              {/* Shared 4-column KPI strip across event views */}
              <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#242B35] rounded-2xl bg-[#11151B] divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-[#242B35] overflow-hidden">
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#94A3B8]">Avances recibidos</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F5F7] tabular-nums mt-1">
                    {metrics.total}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#94A3B8]">Pendientes de revisión</p>
                  <p className="font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums mt-1">
                    {metrics.pending}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#94A3B8]">Aprobados por retirar</p>
                  <p className="font-mono text-2xl font-semibold text-[#A3E635] tabular-nums mt-1">
                    {metrics.approved}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#94A3B8]">Merch entregada</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F5F7] tabular-nums mt-1">
                    {metrics.claimed}
                    {selectedEvent.merchStock > 0 && (
                      <span className="text-sm font-normal text-[#64748B]">
                        {' '}
                        / {selectedEvent.merchStock}
                      </span>
                    )}
                  </p>
                </div>
              </section>

              {/* TAB 1: OVERVIEW, ACTIVE EVENTS & LIVE APPROVAL QUEUE */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Active Events Directory Strip */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                        <h2 className="font-display text-sm font-semibold text-[#F3F5F7]">
                          Eventos activos
                        </h2>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {activeEvents.length} {activeEvents.length === 1 ? 'activo' : 'activos'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(null);
                          setShowEventModal(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Crear evento
                      </button>
                    </div>

                    {activeEvents.length === 0 ? (
                      <div className="bg-[#11151B] border border-[#242B35] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#94A3B8]">
                        <span>Todos tus eventos están cerrados actualmente.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(null);
                            setShowEventModal(true);
                          }}
                          className="text-xs font-semibold text-[#A3E635] hover:underline whitespace-nowrap"
                        >
                          Crear nuevo evento activo
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {activeEvents.map((evt) => {
                          const isCurrent = evt.slug === selectedEvent.slug;
                          const c = countsByEvent[evt.slug] ?? {
                            total: 0,
                            pending: 0,
                            approved: 0,
                            claimed: 0,
                          };
                          return (
                            <button
                              key={evt.slug}
                              type="button"
                              onClick={() => setSelectedSlug(evt.slug)}
                              className={`text-left rounded-xl p-4 border transition-colors space-y-2.5 ${
                                isCurrent
                                  ? 'bg-[#161B22] border-[#A3E635]/60'
                                  : 'bg-[#11151B] border-[#242B35] hover:border-[#364150]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-display text-sm font-semibold text-[#F3F5F7] truncate">
                                  {evt.title}
                                </p>
                                <span className="text-[11px] font-medium text-[#A3E635] shrink-0">
                                  Activo
                                </span>
                              </div>
                              <p className="text-xs text-[#94A3B8] truncate">
                                {evt.merchName}
                                {evt.eventDate ? ` · ${evt.eventDate}` : ''}
                              </p>
                              <div className="pt-2 border-t border-[#242B35] flex items-center justify-between text-xs font-mono tabular-nums text-[#94A3B8]">
                                <span>{c.total} envíos</span>
                                <span className={c.pending > 0 ? 'text-[#F59E0B]' : 'text-[#64748B]'}>
                                  {c.pending} pendientes
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Selected Event Details + QR Generator */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    {/* Event Details & Link Controls */}
                    <div className="lg:col-span-7 bg-[#11151B] border border-[#242B35] rounded-2xl p-6 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                            <span
                              className={
                                selectedEvent.status === 'active'
                                  ? 'text-[#A3E635] font-semibold'
                                  : 'text-[#EF4444] font-semibold'
                              }
                            >
                              {selectedEvent.status === 'active' ? 'Activo' : 'Cerrado'}
                            </span>
                            {selectedEvent.eventDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{selectedEvent.eventDate}</span>
                              </>
                            )}
                            {selectedEvent.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{selectedEvent.location}</span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEvent(selectedEvent);
                                setShowEventModal(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#A3E635] hover:text-[#F3F5F7] transition-colors whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleEventStatus()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#364150] hover:text-[#F3F5F7] transition-colors whitespace-nowrap"
                            >
                              {selectedEvent.status === 'active' ? 'Cerrar envíos' : 'Reabrir envíos'}
                            </button>
                          </div>
                        </div>

                        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3F5F7]">
                          {selectedEvent.title}
                        </h1>

                        <p className="text-sm text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                          {selectedEvent.description}
                        </p>

                        <div className="pt-4 border-t border-[#242B35] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-xs text-[#94A3B8]">Merch de recompensa</p>
                            <p className="font-medium text-[#F3F5F7] mt-0.5">
                              {selectedEvent.merchName}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-[#94A3B8]">Pregunta de feedback</p>
                            <p className="text-[#D1D5DB] mt-0.5">
                              {selectedEvent.feedbackPrompt || 'Feedback general de la jornada'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Direct Link Copy Box & Danger Zone */}
                      <div className="space-y-4 pt-4 border-t border-[#242B35]">
                        <div className="space-y-1.5">
                          <p className="text-xs text-[#94A3B8]">Enlace público para asistentes</p>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 px-3 py-2.5 rounded-xl bg-[#090B0E] border border-[#242B35] text-xs font-mono text-[#A3E635] truncate">
                              {shareUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopyLink()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#161B22] border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copiar
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenEventAsAttendee(selectedEvent.slug)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3E635] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Probar perspectiva de asistente
                          </button>

                          {confirmDeleteSlug === selectedEvent.slug ? (
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-[#FCA5A5]">¿Eliminar evento?</span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEvent(selectedEvent.slug)}
                                className="px-2.5 py-1 rounded-md bg-[#EF4444] text-white font-semibold"
                              >
                                Sí, eliminar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSlug(null)}
                                className="px-2.5 py-1 rounded-md border border-[#242B35] text-[#94A3B8]"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlug(selectedEvent.slug)}
                              className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#EF4444] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Eliminar evento
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* QRCodeGenerator Card + Projection Trigger */}
                    <div className="lg:col-span-5">
                      <QRCodeGenerator
                        slug={selectedEvent.slug}
                        eventTitle={selectedEvent.title}
                        size={210}
                        onOpenProjection={() => setShowProjection(true)}
                        onPreviewAttendee={() => onOpenEventAsAttendee(selectedEvent.slug)}
                      />
                    </div>
                  </section>

                  {/* Real-time Incoming Tasks Queue for Immediate Approval */}
                  <section className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#242B35] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h2 className="font-display text-base font-bold text-[#F3F5F7]">
                          Tareas enviadas en tiempo real para aprobación
                        </h2>
                        <p className="text-xs text-[#94A3B8]">
                          Los nuevos avances aparecen automáticamente al ser enviados por los asistentes.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          disabled={submissions.length === 0}
                          onClick={() => {
                            exportSubmissionsToCsv(
                              selectedEvent.slug,
                              submissions,
                              'asistentes',
                              profilesByUser
                            );
                            showToast(
                              `CSV exportado con ${submissions.length} ${submissions.length === 1 ? 'asistente' : 'asistentes'}.`,
                              'success'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors whitespace-nowrap disabled:opacity-40"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Exportar CSV ({submissions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('submissions')}
                          className="text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap"
                        >
                          Ver bandeja completa ({metrics.total}) →
                        </button>
                      </div>
                    </div>

                    {submissionsLoading ? (
                      <div className="p-5 space-y-3">
                        <div className="h-12 rounded-lg bg-[#161B22] animate-pulse" />
                        <div className="h-12 rounded-lg bg-[#161B22] animate-pulse" />
                      </div>
                    ) : pendingSubmissions.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#94A3B8]">
                        {metrics.total === 0
                          ? 'Esperando el primer avance del evento. Proyecta el código QR para iniciar la recepción en vivo.'
                          : 'No quedan tareas pendientes de aprobación en este evento.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-[#242B35]">
                        {pendingSubmissions.slice(0, 6).map((sub) => {
                          const profile = profilesByUser[sub.userId];
                          return (
                          <div
                            key={sub.id}
                            className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#161B22] transition-colors"
                          >
                            <div className="min-w-0 space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                                <span className="font-semibold text-sm text-[#F3F5F7]">
                                  {sub.userName}
                                </span>
                                {profile?.githubUsername && (
                                  <a
                                    href={buildGithubProfileUrl(profile.githubUsername)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[#A3E635] hover:underline"
                                  >
                                    @{profile.githubUsername}
                                  </a>
                                )}
                                {profile?.portfolioUrl && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <a
                                      href={profile.portfolioUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[#CBD5E1] hover:text-[#A3E635] transition-colors"
                                    >
                                      {formatPortfolioHost(profile.portfolioUrl)}
                                    </a>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#D1D5DB] tabular-nums">
                                  {sub.passCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDateTime(sub.createdAt)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-mono text-[#A3E635] tabular-nums">
                                  <Star className="w-3 h-3 fill-[#A3E635]" />
                                  {sub.feedbackRating}/5
                                </span>
                              </div>
                              <p className="text-xs text-[#9CA3AF] line-clamp-1">
                                {sub.feedbackText}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                                <a
                                  href={sub.githubUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#D1D5DB] hover:text-[#A3E635] transition-colors"
                                >
                                  <Github className="w-3.5 h-3.5" />
                                  GitHub
                                </a>
                                <span className="text-[#364150]">/</span>
                                <a
                                  href={sub.deployUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#D1D5DB] hover:text-[#A3E635] transition-colors"
                                >
                                  <Globe className="w-3.5 h-3.5" />
                                  Deploy en vivo
                                </a>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setInspectingId(sub.id)}
                                className="px-3.5 py-2 min-h-[40px] rounded-lg border border-[#242B35] text-xs font-medium text-[#D1D5DB] hover:border-[#364150] hover:text-[#F3F5F7] transition-colors whitespace-nowrap"
                              >
                                Inspeccionar
                              </button>
                              <button
                                type="button"
                                disabled={quickApproveBusyId === sub.id}
                                onClick={() => void handleQuickApprove(sub)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-60"
                              >
                                {quickApproveBusyId === sub.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                Aprobar
                              </button>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Real-time Recharts Statistics Section: Completion Rate + Merch Delivery Pace */}
                  <OverviewStatsSection
                    events={events}
                    submissions={allSubmissions}
                    selectedSlug={selectedEvent.slug}
                    loading={eventsLoading || submissionsLoading}
                    onOpenFullStats={() => setActiveTab('analytics')}
                    onOpenStand={() => setActiveTab('stand')}
                  />
                </div>
              )}

              {/* TAB 2: SUBMISSIONS REVIEW QUEUE */}
              {activeTab === 'submissions' && (
                <section className="space-y-4">
                  {/* Toolbar: Filter Tabs + Live Search */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#11151B] border border-[#242B35] rounded-xl overflow-x-auto">
                      {(
                        [
                          { id: 'all', label: `Todos (${metrics.total})` },
                          { id: 'pending', label: `Pendientes (${metrics.pending})` },
                          { id: 'approved', label: `Aprobados (${metrics.approved})` },
                          { id: 'merch_claimed', label: `Entregada (${metrics.claimed})` },
                          { id: 'changes_requested', label: `Ajustes (${metrics.changes})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStatusFilter(tab.id)}
                          className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                            statusFilter === tab.id
                              ? 'bg-[#161B22] text-[#A3E635]'
                              : 'text-[#94A3B8] hover:text-[#F3F5F7]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar nombre, correo o código..."
                          className="w-full pl-9 pr-3.5 py-2 min-h-[42px] rounded-xl bg-[#11151B] border border-[#242B35] text-sm text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={filteredSubmissions.length === 0}
                        onClick={() => {
                          const suffix =
                            statusFilter === 'all' ? 'asistentes' : `asistentes-${statusFilter}`;
                          exportSubmissionsToCsv(
                            selectedEvent.slug,
                            filteredSubmissions,
                            suffix,
                            profilesByUser
                          );
                          showToast(
                            `CSV exportado con ${filteredSubmissions.length} ${filteredSubmissions.length === 1 ? 'asistente' : 'asistentes'}.`,
                            'success'
                          );
                        }}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0 tabular-nums disabled:opacity-40"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        Exportar CSV ({filteredSubmissions.length})
                      </button>
                    </div>
                  </div>

                  {/* High-Density Data Table */}
                  <div className="bg-[#11151B] border border-[#242B35] rounded-2xl overflow-hidden">
                    {submissionsLoading ? (
                      <div className="p-6 space-y-3">
                        <div className="h-11 rounded-lg bg-[#161B22] animate-pulse" />
                        <div className="h-11 rounded-lg bg-[#161B22] animate-pulse" />
                        <div className="h-11 rounded-lg bg-[#161B22] animate-pulse" />
                      </div>
                    ) : filteredSubmissions.length === 0 ? (
                      <div className="p-10 text-center space-y-3">
                        <p className="font-display text-base font-semibold text-[#F3F5F7]">
                          {submissions.length === 0
                            ? 'Todavía no hay avances en este evento'
                            : 'Sin resultados para este filtro'}
                        </p>
                        <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
                          {submissions.length === 0
                            ? 'Proyecta el código QR o comparte el enlace para que los asistentes comiencen a subir sus tareas.'
                            : 'Prueba limpiando la búsqueda o seleccionando otro estado.'}
                        </p>
                        {submissions.length === 0 && (
                          <button
                            type="button"
                            onClick={() => setShowProjection(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            Proyectar código QR
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#242B35] text-xs text-[#94A3B8]">
                              <th className="py-3 px-4 font-medium">Asistente</th>
                              <th className="py-3 px-4 font-medium">Código</th>
                              <th className="py-3 px-4 font-medium">Enlaces</th>
                              <th className="py-3 px-4 font-medium">Estado</th>
                              <th className="py-3 px-4 font-medium text-right">Rating</th>
                              <th className="py-3 px-4 font-medium text-right">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#242B35] text-sm">
                            {filteredSubmissions.map((sub) => {
                              const st = STATUS_META[sub.status];
                              const profile = profilesByUser[sub.userId];
                              return (
                                <tr
                                  key={sub.id}
                                  onClick={() => setInspectingId(sub.id)}
                                  className="hover:bg-[#161B22] transition-colors cursor-pointer"
                                >
                                  <td className="py-3 px-4">
                                    <div className="min-w-[180px] space-y-0.5">
                                      <div className="flex items-center gap-2 max-w-[260px]">
                                        <p className="font-medium text-[#F3F5F7] truncate">
                                          {sub.userName}
                                        </p>
                                        {profile?.headline && (
                                          <span className="text-[11px] text-[#94A3B8] truncate hidden xl:inline">
                                            · {profile.headline}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-xs text-[#64748B] truncate max-w-[240px]">
                                        {sub.userEmail}
                                      </p>
                                      {(profile?.githubUsername || profile?.portfolioUrl) && (
                                        <div
                                          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] pt-0.5"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {profile.githubUsername && (
                                            <a
                                              href={buildGithubProfileUrl(profile.githubUsername)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 font-mono text-[#A3E635] hover:underline"
                                            >
                                              <Github className="w-3 h-3" />
                                              @{profile.githubUsername}
                                            </a>
                                          )}
                                          {profile.githubUsername && profile.portfolioUrl && (
                                            <span className="text-[#364150]" aria-hidden="true">
                                              ·
                                            </span>
                                          )}
                                          {profile.portfolioUrl && (
                                            <a
                                              href={profile.portfolioUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-[#A3E635] transition-colors truncate max-w-[160px]"
                                            >
                                              <Globe className="w-3 h-3 shrink-0" />
                                              <span className="truncate">
                                                {formatPortfolioHost(profile.portfolioUrl)}
                                              </span>
                                            </a>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 font-mono text-xs text-[#D1D5DB] tabular-nums whitespace-nowrap">
                                    {sub.passCode}
                                  </td>
                                  <td
                                    className="py-3 px-4 whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex items-center gap-3 text-xs">
                                      <a
                                        href={sub.githubUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[#D1D5DB] hover:text-[#A3E635] transition-colors"
                                      >
                                        <Github className="w-3.5 h-3.5" />
                                        GitHub
                                      </a>
                                      <span className="text-[#364150]">/</span>
                                      <a
                                        href={sub.deployUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[#D1D5DB] hover:text-[#A3E635] transition-colors"
                                      >
                                        <Globe className="w-3.5 h-3.5" />
                                        Deploy
                                      </a>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${st.textClass}`}>
                                      {sub.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                                      {sub.status === 'changes_requested' && (
                                        <AlertCircle className="w-3.5 h-3.5" />
                                      )}
                                      {sub.status === 'approved' && (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                      {sub.status === 'merch_claimed' && (
                                        <Gift className="w-3.5 h-3.5" />
                                      )}
                                      {st.shortLabel}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-xs text-[#D1D5DB] tabular-nums whitespace-nowrap">
                                    {sub.feedbackRating}/5
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      {sub.status === 'pending' && (
                                        <button
                                          type="button"
                                          disabled={quickApproveBusyId === sub.id}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleQuickApprove(sub);
                                          }}
                                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors disabled:opacity-60"
                                        >
                                          {quickApproveBusyId === sub.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                          )}
                                          Aprobar
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setInspectingId(sub.id);
                                        }}
                                        className="px-3 py-1.5 min-h-[34px] rounded-lg border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] hover:text-[#A3E635] transition-colors"
                                      >
                                        Revisar
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* TAB 3: MERCH STAND VERIFIER */}
              {activeTab === 'stand' && (
                <section className="space-y-5">
                  <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-bold text-[#F3F5F7]">
                          Verificador de pases en el stand
                        </h2>
                        <p className="text-sm text-[#94A3B8] mt-1">
                          Ingresa el código del pase digital (ej. <span className="font-mono text-[#F3F5F7]">POW-7X3K</span>) o busca por nombre para confirmar la entrega de{' '}
                          <span className="text-[#F3F5F7] font-medium">{selectedEvent.merchName}</span>.
                        </p>
                      </div>

                      {pushSupport.permission === 'granted' && pushPrefs.enabled ? (
                        <button
                          type="button"
                          onClick={() => setShowPushModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#242B35] bg-[#090B0E] text-xs font-medium text-[#A3E635] hover:border-[#A3E635] transition-colors whitespace-nowrap shrink-0 self-start"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          Push activas · Configurar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (pushSupport.permission === 'denied' || !pushSupport.supported) {
                              setShowPushModal(true);
                            } else {
                              void handleEnablePush();
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#A3E635] text-[#090B0E] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0 self-start"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          Activar alertas push
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="w-5 h-5 text-[#64748B] absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={standQuery}
                        onChange={(e) => setStandQuery(e.target.value)}
                        placeholder="Código de pase (POW-...) o nombre del asistente"
                        className="w-full pl-12 pr-4 py-3.5 min-h-[52px] rounded-xl bg-[#090B0E] border border-[#242B35] text-base font-mono text-[#F3F5F7] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Stand Results */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8] px-1">
                      <span>
                        {standQuery.trim()
                          ? 'Resultados de búsqueda'
                          : 'Pases aprobados listos para retirar merch'}
                      </span>
                      <span className="font-mono tabular-nums">{standMatches.length}</span>
                    </div>

                    {standMatches.length === 0 ? (
                      <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
                        {standQuery.trim()
                          ? 'No se encontró ningún pase con ese código o nombre en este evento.'
                          : 'No hay pases aprobados pendientes de retiro en este momento.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {standMatches.map((sub) => {
                          const st = STATUS_META[sub.status];
                          const profile = profilesByUser[sub.userId];
                          return (
                            <div
                              key={sub.id}
                              className="bg-[#11151B] border border-[#242B35] rounded-2xl p-5 flex flex-col justify-between gap-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-mono text-lg font-bold text-[#F3F5F7] tabular-nums">
                                    {sub.passCode}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                    <p className="text-sm font-semibold text-[#F3F5F7] truncate">
                                      {sub.userName}
                                    </p>
                                    {profile?.githubUsername && (
                                      <span className="font-mono text-xs text-[#A3E635]">
                                        @{profile.githubUsername}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#94A3B8] truncate">{sub.userEmail}</p>
                                </div>
                                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${st.textClass}`}>
                                  {sub.status === 'approved' && <CheckCircle2 className="w-4 h-4" />}
                                  {sub.status === 'merch_claimed' && <Gift className="w-4 h-4" />}
                                  {sub.status === 'pending' && <Clock className="w-4 h-4" />}
                                  {sub.status === 'changes_requested' && (
                                    <AlertCircle className="w-4 h-4" />
                                  )}
                                  {st.shortLabel}
                                </span>
                              </div>

                              <div className="pt-3 border-t border-[#242B35] flex items-center justify-between gap-3">
                                {sub.status === 'approved' ? (
                                  <button
                                    type="button"
                                    disabled={standBusyId === sub.id}
                                    onClick={() => void handleQuickStandClaim(sub)}
                                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                                  >
                                    {standBusyId === sub.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Gift className="w-4 h-4" />
                                    )}
                                    Confirmar entrega de merch
                                  </button>
                                ) : sub.status === 'merch_claimed' ? (
                                  <p className="text-xs text-[#94A3B8]">
                                    Ya retirada el {formatDateTime(sub.claimedAt)} · No entregar duplicado
                                  </p>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setInspectingId(sub.id)}
                                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#242B35] text-xs font-medium text-[#F3F5F7] hover:border-[#A3E635] transition-colors"
                                  >
                                    Abrir revisión de avance
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* TAB 4: FEEDBACK SUMMARY & CSV EXPORT */}
              {activeTab === 'feedback' && (
                <section className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#F3F5F7]">
                        Feedback de la jornada y exportación
                      </h2>
                      <p className="text-sm text-[#94A3B8] mt-0.5">
                        Resumen de valoraciones recopiladas junto a cada Proof of Work.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submissions.length === 0}
                      onClick={() => {
                        exportSubmissionsToCsv(
                          selectedEvent.slug,
                          submissions,
                          'asistentes',
                          profilesByUser
                        );
                        showToast(
                          `CSV exportado con ${submissions.length} ${submissions.length === 1 ? 'asistente' : 'asistentes'}.`,
                          'success'
                        );
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#A3E635] text-[#090B0E] text-sm font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Exportar CSV ({submissions.length})
                    </button>
                  </div>

                  {/* Rating Breakdown */}
                  <div className="bg-[#11151B] border border-[#242B35] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-4 space-y-1">
                      <p className="text-xs text-[#94A3B8]">Promedio general</p>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-4xl font-bold text-[#F3F5F7] tabular-nums">
                          {metrics.total > 0 ? metrics.avgRating.toFixed(1) : '—'}
                        </span>
                        <span className="text-sm text-[#64748B] font-mono">/ 5.0</span>
                      </div>
                      <p className="text-xs text-[#94A3B8] tabular-nums">
                        Basado en {metrics.total} respuestas
                      </p>
                    </div>

                    <div className="md:col-span-8 space-y-2">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = ratingDistribution[star - 1];
                        const pct = metrics.total > 0 ? (count / metrics.total) * 100 : 0;
                        return (
                          <div key={star} className="flex items-center gap-3 text-xs">
                            <span className="w-8 font-mono text-[#D1D5DB] tabular-nums flex items-center gap-1">
                              {star}
                              <Star className="w-3 h-3 text-[#A3E635] fill-[#A3E635]" />
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-[#090B0E] overflow-hidden">
                              <div
                                className="h-full bg-[#A3E635] rounded-full transition-all duration-200"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-mono text-[#94A3B8] tabular-nums">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Written Feedback Feed */}
                  <div className="bg-[#11151B] border border-[#242B35] rounded-2xl divide-y divide-[#242B35]">
                    {submissions.length === 0 ? (
                      <p className="p-8 text-center text-sm text-[#94A3B8]">
                        Aún no hay respuestas de feedback registradas para este evento.
                      </p>
                    ) : (
                      submissions.map((sub) => (
                        <div key={sub.id} className="p-5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#F3F5F7]">{sub.userName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{sub.passCode}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatDateTime(sub.createdAt)}</span>
                            </div>
                            <span className="inline-flex items-center gap-1 font-mono text-[#A3E635] tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-[#A3E635]" />
                              {sub.feedbackRating}/5
                            </span>
                          </div>
                          <p className="text-sm text-[#D1D5DB] leading-relaxed">
                            {sub.feedbackText}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      {showEventModal && (
        <EventFormModal
          existingEvent={editingEvent}
          onClose={() => {
            setShowEventModal(false);
            setEditingEvent(null);
          }}
          onSaved={(savedSlug, isNew) => {
            setSelectedSlug(savedSlug);
            setShowEventModal(false);
            setEditingEvent(null);
            if (isNew) {
              setActiveTab('overview');
              showToast('Evento creado y código QR listo para proyectar.', 'success');
            } else {
              showToast('Cambios guardados en el evento.', 'success');
            }
          }}
        />
      )}

      {showProjection && selectedEvent && (
        <QrProjectionModal
          event={selectedEvent}
          onClose={() => setShowProjection(false)}
        />
      )}

      {inspectingSubmission && (
        <SubmissionInspectorDrawer
          submission={inspectingSubmission}
          event={selectedEvent}
          profile={profilesByUser[inspectingSubmission.userId] ?? null}
          onClose={() => setInspectingId(null)}
        />
      )}

      {showPushModal && (
        <AdminPushModal
          support={pushSupport}
          prefs={pushPrefs}
          onEnablePush={handleEnablePush}
          onDisablePush={handleDisablePush}
          onUpdatePrefs={handleUpdatePushPrefs}
          onSendTestPush={handleSendTestPush}
          onClose={() => setShowPushModal(false)}
        />
      )}
    </div>
  );
}
