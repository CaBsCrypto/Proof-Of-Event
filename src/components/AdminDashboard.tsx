import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Dices,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  Github,
  Globe,
  Image as ImageIcon,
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
  Trophy,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AdminPushModal } from '@/src/components/AdminPushModal';
import { AnalyticsPanel } from '@/src/components/AnalyticsPanel';
import { BrandMark } from '@/src/components/BrandMark';
import { EventFormModal } from '@/src/components/EventFormModal';
import { MerchRafflePanel } from '@/src/components/MerchRafflePanel';
import { OverviewStatsSection } from '@/src/components/OverviewStatsSection';
import { QRCodeGenerator } from '@/src/components/QRCodeGenerator';
import { QrProjectionModal } from '@/src/components/QrProjectionModal';
import { StandQrScannerModal } from '@/src/components/StandQrScannerModal';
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
  computeEventInventory,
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
  updateAdminMemberRole,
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
  StaffRole,
  Submission,
  SubmissionStatus,
} from '@/src/types';
import {
  AWARD_TIER_META,
  BOOTSTRAP_ADMIN_EMAIL,
  formatAssignedReward,
  isSubmissionStandClaimable,
  STATUS_META,
  USER_ROLE_META,
} from '@/src/types';

type AdminTab = 'overview' | 'submissions' | 'raffle' | 'stand' | 'analytics' | 'feedback' | 'team';

interface AdminDashboardProps {
  onNavigateHome: () => void;
  onOpenEventAsAttendee: (slug: string) => void;
}

export function AdminDashboard({
  onNavigateHome,
  onOpenEventAsAttendee,
}: AdminDashboardProps) {
  const { user, role, isAdmin, isHost, canManageEvent, logout } = useAuth();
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
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  // Admins, Hosts & Attendee Profiles state
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [profilesByUser, setProfilesByUser] = useState<Record<string, AttendeeProfile>>({});
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('host');
  const [newAssignedEventIds, setNewAssignedEventIds] = useState<string[]>([]);
  const [adminSaving, setAdminSaving] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);

  useEffect(() => {
    setEventsLoading(true);
    const unsub = subscribeAllEvents(
      (list) => {
        setEvents(list);
        setEventsLoading(false);
      },
      (err) => {
        showToast(formatQuotaOrPermissionError(err), 'error');
        setEventsLoading(false);
      }
    );
    return unsub;
  }, [showToast]);

  const manageableEvents = useMemo(
    () => (isAdmin ? events : events.filter((e) => canManageEvent(e))),
    [events, isAdmin, canManageEvent]
  );

  useEffect(() => {
    setSelectedSlug((prev) => {
      if (prev && manageableEvents.some((e) => e.slug === prev)) return prev;
      return manageableEvents[0]?.slug ?? null;
    });
  }, [manageableEvents]);

  const activeEvents = useMemo(
    () => manageableEvents.filter((e) => e.status === 'active'),
    [manageableEvents]
  );

  const visibleSidebarEvents = useMemo(
    () => (eventFilter === 'active' ? activeEvents : manageableEvents),
    [eventFilter, activeEvents, manageableEvents]
  );

  const selectedEvent = useMemo(
    () => manageableEvents.find((e) => e.slug === selectedSlug) ?? null,
    [manageableEvents, selectedSlug]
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
    if (!isAdmin) {
      setAdmins([]);
      return;
    }
    const unsub = subscribeAdmins(
      (list) => setAdmins(list),
      (err) => showToast(formatQuotaOrPermissionError(err), 'error')
    );
    return unsub;
  }, [isAdmin, showToast]);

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

  const eventInventory = useMemo(
    () => (selectedEvent ? computeEventInventory(selectedEvent, submissions) : null),
    [selectedEvent, submissions]
  );

  const standClaimableCount = useMemo(
    () => submissions.filter(isSubmissionStandClaimable).length,
    [submissions]
  );

  const standMatches = useMemo(() => {
    const raw = standQuery.trim().toUpperCase();
    const cleaned = raw.startsWith('POWPASS:') ? raw.split(':').pop() || raw : raw;
    if (!cleaned) {
      return submissions.filter(isSubmissionStandClaimable);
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
      const outcome = await reviewSubmission(sub.id, 'approved', sub.adminNote, {
        event: selectedEvent,
        eventSubmissions: submissions,
      });
      if (outcome.awardTier === 'speed_champion') {
        const rewardLabel = formatAssignedReward(
          outcome.awardedItem,
          sub.shirtSize,
          selectedEvent?.merchName ?? sub.merchName
        );
        showToast(
          `¡Velocidad #${outcome.awardRank}! ${sub.userName} aseguró ${rewardLabel} (${sub.passCode}).`,
          'success'
        );
      } else if (outcome.awardTier === 'raffle_pool') {
        showToast(
          `Validado #${outcome.awardRank}: ${sub.userName} ingresó a la Lotería Interna (${sub.passCode}).`,
          'success'
        );
      } else {
        showToast(`Avance de ${sub.userName} aprobado (${sub.passCode}).`, 'success');
      }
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
      await addAdminMember(newAdminEmail, newAdminName, newStaffRole, newAssignedEventIds);
      setNewAdminEmail('');
      setNewAdminName('');
      setNewAssignedEventIds([]);
      showToast(
        newStaffRole === 'host'
          ? 'Host de evento autorizado correctamente.'
          : 'Administrador agregado al equipo.',
        'success'
      );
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

  const handleToggleMemberRole = async (member: AdminMember) => {
    const nextRole: StaffRole = member.role === 'admin' ? 'host' : 'admin';
    setRoleBusyId(member.id);
    try {
      await updateAdminMemberRole(member.id, {
        role: nextRole,
        assignedEventIds: nextRole === 'host' ? member.assignedEventIds : [],
      });
      showToast(
        `Rol actualizado para ${member.email}: ${nextRole === 'host' ? 'Host de evento' : 'Administrador'}.`,
        'success'
      );
    } catch (err) {
      showToast(formatQuotaOrPermissionError(err), 'error');
    } finally {
      setRoleBusyId(null);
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
    { id: 'raffle', label: 'En espera y Lotería', icon: Dices, count: eventInventory?.rafflePoolCount },
    { id: 'stand', label: 'Stand de merch', icon: Gift, count: standClaimableCount },
    { id: 'analytics', label: 'Estadísticas', icon: BarChart3 },
    { id: 'feedback', label: 'Feedback y CSV', icon: MessageSquare },
    ...(isAdmin ? [{ id: 'team' as const, label: 'Equipo y roles', icon: Users }] : []),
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
      <div className="h-14 px-5 border-b border-[#2B3139] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#EAECEF] hover:text-[#F0B90B] transition-colors whitespace-nowrap"
        >
          <BrandMark className="w-5 h-5 shrink-0" />
          <span>PoW Pass</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 text-[#848E9C] hover:text-[#EAECEF]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="p-3 space-y-1 border-b border-[#2B3139]">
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
                  ? 'bg-[#1E2329] text-[#F0B90B]'
                  : 'text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#181A20]'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#EAECEF]">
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
          <span className="text-xs font-semibold text-[#848E9C]">Eventos</span>
          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setShowEventModal(true);
              setMobileMenuOpen(false);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo
          </button>
        </div>

        {/* Active vs All Event Filter */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0E11] border border-[#2B3139]">
          <button
            type="button"
            onClick={() => setEventFilter('active')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors tabular-nums ${
              eventFilter === 'active'
                ? 'bg-[#1E2329] text-[#F0B90B]'
                : 'text-[#848E9C] hover:text-[#EAECEF]'
            }`}
          >
            Activos ({activeEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setEventFilter('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors tabular-nums ${
              eventFilter === 'all'
                ? 'bg-[#1E2329] text-[#EAECEF]'
                : 'text-[#848E9C] hover:text-[#EAECEF]'
            }`}
          >
            Todos ({manageableEvents.length})
          </button>
        </div>

        {eventsLoading ? (
          <div className="space-y-2 px-1">
            <div className="h-10 rounded-lg bg-[#1E2329] animate-pulse" />
            <div className="h-10 rounded-lg bg-[#1E2329] animate-pulse" />
          </div>
        ) : visibleSidebarEvents.length === 0 ? (
          <p className="px-2 py-2 text-xs text-[#5E6673]">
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
                      ? 'bg-[#1E2329] border-[#3B424D] text-[#EAECEF]'
                      : 'bg-transparent border-transparent text-[#848E9C] hover:bg-[#181A20] hover:text-[#EAECEF]'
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
                  <p className="text-xs text-[#5E6673] truncate mt-0.5 font-mono tabular-nums">
                    {evt.status === 'active' ? 'Activo' : 'Cerrado'} · {evtCounts?.total ?? 0} envíos
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Push Notifications Control */}
      <div className="px-3 py-2.5 border-t border-[#2B3139] shrink-0">
        <button
          type="button"
          onClick={() => {
            setShowPushModal(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-[#B7BDC6] hover:bg-[#181A20] hover:text-[#EAECEF] transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2 truncate">
            {pushSupport.permission === 'granted' && pushPrefs.enabled ? (
              <BellRing className="w-4 h-4 text-[#F0B90B] shrink-0" />
            ) : (
              <Bell className="w-4 h-4 text-[#848E9C] shrink-0" />
            )}
            <span className="truncate">Notificaciones push</span>
          </span>
          <span
            className={`font-mono text-[11px] shrink-0 ${
              pushSupport.permission === 'granted' && pushPrefs.enabled
                ? 'text-[#F0B90B]'
                : pushSupport.permission === 'denied'
                  ? 'text-[#FCA5A5]'
                  : 'text-[#5E6673]'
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
      <div className="p-3 border-t border-[#2B3139] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-medium text-[#EAECEF] truncate">
              {user?.displayName || 'Organizador'}
            </p>
            <span className={`text-[10px] font-semibold shrink-0 ${USER_ROLE_META[role].textClass}`}>
              · {USER_ROLE_META[role].shortLabel}
            </span>
          </div>
          <p className="text-[11px] text-[#5E6673] truncate">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Cerrar sesión"
          className="p-2 rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#2B3139] bg-[#12151A] sticky top-0 h-screen">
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
          <div className="w-72 max-w-[85vw] bg-[#12151A] border-r border-[#2B3139] h-full">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 border-b border-[#2B3139] bg-[#0B0E11]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#848E9C] hover:text-[#EAECEF]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#848E9C] hidden sm:inline whitespace-nowrap">
                {isHost ? 'Panel Host' : 'Panel Admin'}
              </span>
              <span className="text-[#474D57] hidden sm:inline">/</span>
              <span className="font-medium text-[#EAECEF] truncate">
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
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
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
              className="bg-[#1E2329] border border-[#F0B90B]/50 rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                {incomingAlerts[0].kind === 'approved_ready' ? (
                  <Gift className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5 sm:mt-0" />
                ) : (
                  <BellRing className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5 sm:mt-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#EAECEF] truncate">
                    {incomingAlerts.length === 1
                      ? incomingAlerts[0].kind === 'approved_ready'
                        ? `${incomingAlerts[0].userName} completó sus tareas · listo para entregar merch`
                        : incomingAlerts[0].kind === 'new'
                          ? `Nuevo envío recibido de ${incomingAlerts[0].userName}`
                          : `${incomingAlerts[0].userName} reenvió su tarea corregida`
                      : `${incomingAlerts.length} nuevas alertas de tareas y entregas en tiempo real`}
                  </p>
                  <p className="text-xs text-[#848E9C] truncate">
                    {incomingAlerts[0].eventTitle} ·{' '}
                    <span className="font-mono text-[#B7BDC6] tabular-nums">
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
                  className="px-3.5 py-2 min-h-[38px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
                >
                  {incomingAlerts[0].kind === 'approved_ready'
                    ? 'Entregar en stand'
                    : 'Revisar ahora'}
                </button>
                <button
                  type="button"
                  onClick={() => setIncomingAlerts([])}
                  aria-label="Descartar alertas"
                  className="px-3 py-2 min-h-[38px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#848E9C] hover:text-[#EAECEF] hover:border-[#474D57] transition-colors whitespace-nowrap"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* Analytics & Team tabs work across events */}
          {activeTab === 'analytics' ? (
            <AnalyticsPanel
              events={manageableEvents}
              submissions={
                isAdmin
                  ? allSubmissions
                  : allSubmissions.filter((s) =>
                      manageableEvents.some((e) => e.slug === s.eventId)
                    )
              }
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
          ) : activeTab === 'team' && isAdmin ? (
            <section className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#EAECEF]">
                  Equipo y roles de acceso
                </h1>
                <p className="text-sm text-[#848E9C] mt-1">
                  Administra los tres niveles de acceso de la plataforma: Administrador, Host de
                  evento y Participante de evento.
                </p>
              </div>

              {/* 3-Role Reference Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {(['admin', 'host', 'participant'] as const).map((r) => (
                  <div
                    key={r}
                    className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-4 space-y-1.5"
                  >
                    <p className={`text-xs font-semibold ${USER_ROLE_META[r].textClass}`}>
                      {USER_ROLE_META[r].label}
                    </p>
                    <p className="text-xs text-[#848E9C] leading-relaxed">
                      {USER_ROLE_META[r].description}
                    </p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddAdmin}
                className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4 space-y-1.5">
                    <label htmlFor="admin-email" className="block text-xs font-medium text-[#848E9C]">
                      Correo de Google
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="host@comunidad.dev"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3 space-y-1.5">
                    <label htmlFor="admin-name" className="block text-xs font-medium text-[#848E9C]">
                      Nombre (opcional)
                    </label>
                    <input
                      id="admin-name"
                      type="text"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Ej. Host Stand"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label htmlFor="staff-role" className="block text-xs font-medium text-[#848E9C]">
                      Rol
                    </label>
                    <select
                      id="staff-role"
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm text-[#EAECEF] focus:border-[#F0B90B] focus:outline-none"
                    >
                      <option value="host">Host de evento</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <button
                      type="submit"
                      disabled={adminSaving}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
                    >
                      {adminSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                      Autorizar rol
                    </button>
                  </div>
                </div>

                {newStaffRole === 'host' && events.length > 0 && (
                  <div className="pt-3 border-t border-[#2B3139] space-y-2">
                    <p className="text-xs text-[#848E9C]">
                      Eventos asignados al Host (si no marcas ninguno, podrá gestionar todos los
                      eventos):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {events.map((evt) => {
                        const checked = newAssignedEventIds.includes(evt.slug);
                        return (
                          <button
                            key={evt.slug}
                            type="button"
                            onClick={() =>
                              setNewAssignedEventIds((prev) =>
                                prev.includes(evt.slug)
                                  ? prev.filter((id) => id !== evt.slug)
                                  : [...prev, evt.slug]
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                              checked
                                ? 'bg-[#1E2329] border-[#0ECB81] text-[#0ECB81]'
                                : 'bg-[#0B0E11] border-[#2B3139] text-[#848E9C] hover:text-[#EAECEF]'
                            }`}
                          >
                            {evt.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>

              <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#2B3139] flex items-center justify-between text-xs text-[#848E9C]">
                  <span>Admins y Hosts con acceso al panel</span>
                  <span className="font-mono tabular-nums">{admins.length + 1} cuentas</span>
                </div>

                <div className="divide-y divide-[#2B3139]">
                  {/* Bootstrap Owner */}
                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#EAECEF] truncate">
                        {BOOTSTRAP_ADMIN_EMAIL}
                      </p>
                      <p className="text-xs text-[#848E9C] mt-0.5">
                        Administrador principal · Acceso permanente
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#F0B90B] shrink-0">
                      Administrador
                    </span>
                  </div>

                  {admins.map((member) => (
                    <div
                      key={member.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-[#EAECEF] truncate">
                            {member.email}
                          </p>
                          <span
                            className={`text-xs font-semibold shrink-0 ${USER_ROLE_META[member.role].textClass}`}
                          >
                            · {USER_ROLE_META[member.role].label}
                          </span>
                        </div>
                        <p className="text-xs text-[#848E9C] mt-0.5">
                          {[
                            member.displayName || USER_ROLE_META[member.role].label,
                            member.role === 'host'
                              ? member.assignedEventIds.length > 0
                                ? `Eventos: ${member.assignedEventIds.join(', ')}`
                                : 'Todos los eventos'
                              : 'Acceso global',
                            `Agregado ${formatDateTime(member.createdAt)}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={roleBusyId === member.id}
                          onClick={() => void handleToggleMemberRole(member)}
                          className="px-3 py-1.5 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          Cambiar a {member.role === 'admin' ? 'Host' : 'Admin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveAdmin(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#FCA5A5] hover:border-[#F6465D] transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ) : eventsLoading ? (
            <div className="space-y-4">
              <div className="h-28 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
              <div className="h-72 rounded-2xl bg-[#181A20] border border-[#2B3139] animate-pulse" />
            </div>
          ) : !selectedEvent ? (
            /* Empty State when no events exist yet */
            <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto my-8 space-y-5">
              <div className="w-12 h-12 rounded-xl bg-[#1E2329] border border-[#2B3139] flex items-center justify-center mx-auto text-[#F0B90B]">
                <QrCode className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#EAECEF]">
                  Crea tu primer evento con código QR
                </h1>
                <p className="text-sm text-[#848E9C] leading-relaxed">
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
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Crear primer evento
              </button>
            </div>
          ) : (
            <>
              {/* Shared 4-column KPI strip across event views */}
              <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#2B3139] rounded-2xl bg-[#181A20] divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-[#2B3139] overflow-hidden">
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#848E9C]">Avances recibidos</p>
                  <p className="font-mono text-2xl font-semibold text-[#EAECEF] tabular-nums mt-1">
                    {metrics.total}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#848E9C]">Pendientes de revisión</p>
                  <p className="font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums mt-1">
                    {metrics.pending}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#848E9C]">Aprobados por retirar</p>
                  <p className="font-mono text-2xl font-semibold text-[#F0B90B] tabular-nums mt-1">
                    {metrics.approved}
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <p className="text-xs text-[#848E9C]">Merch entregada</p>
                  <p className="font-mono text-2xl font-semibold text-[#EAECEF] tabular-nums mt-1">
                    {metrics.claimed}
                    {selectedEvent.merchStock > 0 && (
                      <span className="text-sm font-normal text-[#5E6673]">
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
                      <div className="flex items-center gap-2 text-xs text-[#848E9C]">
                        <h2 className="font-display text-sm font-semibold text-[#EAECEF]">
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
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Crear evento
                      </button>
                    </div>

                    {activeEvents.length === 0 ? (
                      <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#848E9C]">
                        <span>Todos tus eventos están cerrados actualmente.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(null);
                            setShowEventModal(true);
                          }}
                          className="text-xs font-semibold text-[#F0B90B] hover:underline whitespace-nowrap"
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
                                  ? 'bg-[#1E2329] border-[#F0B90B]/60'
                                  : 'bg-[#181A20] border-[#2B3139] hover:border-[#474D57]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-display text-sm font-semibold text-[#EAECEF] truncate">
                                  {evt.title}
                                </p>
                                <span className="text-[11px] font-medium text-[#F0B90B] shrink-0">
                                  Activo
                                </span>
                              </div>
                              <p className="text-xs text-[#848E9C] truncate">
                                {evt.merchName}
                                {evt.eventDate ? ` · ${evt.eventDate}` : ''}
                              </p>
                              <div className="pt-2 border-t border-[#2B3139] flex items-center justify-between text-xs font-mono tabular-nums text-[#848E9C]">
                                <span>{c.total} envíos</span>
                                <span className={c.pending > 0 ? 'text-[#F59E0B]' : 'text-[#5E6673]'}>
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
                    <div className="lg:col-span-7 bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#848E9C]">
                            <span
                              className={
                                selectedEvent.status === 'active'
                                  ? 'text-[#F0B90B] font-semibold'
                                  : 'text-[#F6465D] font-semibold'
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#F0B90B] hover:text-[#EAECEF] transition-colors whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleEventStatus()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#474D57] hover:text-[#EAECEF] transition-colors whitespace-nowrap"
                            >
                              {selectedEvent.status === 'active' ? 'Cerrar envíos' : 'Reabrir envíos'}
                            </button>
                          </div>
                        </div>

                        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#EAECEF]">
                          {selectedEvent.title}
                        </h1>

                        <p className="text-sm text-[#B7BDC6] leading-relaxed whitespace-pre-line">
                          {selectedEvent.description}
                        </p>

                        <div className="pt-4 border-t border-[#2B3139] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-xs text-[#848E9C]">Merch de recompensa</p>
                            <p className="font-medium text-[#EAECEF] mt-0.5">
                              {selectedEvent.merchName}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-[#848E9C]">Pregunta de feedback</p>
                            <p className="text-[#B7BDC6] mt-0.5">
                              {selectedEvent.feedbackPrompt || 'Feedback general de la jornada'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Direct Link Copy Box & Danger Zone */}
                      <div className="space-y-4 pt-4 border-t border-[#2B3139]">
                        <div className="space-y-1.5">
                          <p className="text-xs text-[#848E9C]">Enlace público para asistentes</p>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 px-3 py-2.5 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs font-mono text-[#F0B90B] truncate">
                              {shareUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopyLink()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap shrink-0"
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
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F0B90B] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Probar perspectiva de asistente
                          </button>

                          {isAdmin &&
                            (confirmDeleteSlug === selectedEvent.slug ? (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="text-[#FCA5A5]">¿Eliminar evento?</span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEvent(selectedEvent.slug)}
                                  className="px-2.5 py-1 rounded-md bg-[#F6465D] text-white font-semibold"
                                >
                                  Sí, eliminar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSlug(null)}
                                  className="px-2.5 py-1 rounded-md border border-[#2B3139] text-[#848E9C]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSlug(selectedEvent.slug)}
                                className="inline-flex items-center gap-1 text-xs text-[#5E6673] hover:text-[#F6465D] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar evento
                              </button>
                            ))}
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
                  <section className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#2B3139] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h2 className="font-display text-base font-bold text-[#EAECEF]">
                          Tareas enviadas en tiempo real para aprobación
                        </h2>
                        <p className="text-xs text-[#848E9C]">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-40"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Exportar CSV ({submissions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('submissions')}
                          className="text-xs font-medium text-[#F0B90B] hover:underline whitespace-nowrap"
                        >
                          Ver bandeja completa ({metrics.total}) →
                        </button>
                      </div>
                    </div>

                    {submissionsLoading ? (
                      <div className="p-5 space-y-3">
                        <div className="h-12 rounded-lg bg-[#1E2329] animate-pulse" />
                        <div className="h-12 rounded-lg bg-[#1E2329] animate-pulse" />
                      </div>
                    ) : pendingSubmissions.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#848E9C]">
                        {metrics.total === 0
                          ? 'Esperando el primer avance del evento. Proyecta el código QR para iniciar la recepción en vivo.'
                          : 'No quedan tareas pendientes de aprobación en este evento.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-[#2B3139]">
                        {pendingSubmissions.slice(0, 6).map((sub) => {
                          const profile = profilesByUser[sub.userId];
                          return (
                          <div
                            key={sub.id}
                            className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#1E2329] transition-colors"
                          >
                            <div className="min-w-0 space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#848E9C]">
                                <span className="font-semibold text-sm text-[#EAECEF]">
                                  {sub.userName}
                                </span>
                                {profile?.githubUsername && (
                                  <a
                                    href={buildGithubProfileUrl(profile.githubUsername)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[#F0B90B] hover:underline"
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
                                      className="text-[#B7BDC6] hover:text-[#F0B90B] transition-colors"
                                    >
                                      {formatPortfolioHost(profile.portfolioUrl)}
                                    </a>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#B7BDC6] tabular-nums">
                                  {sub.passCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDateTime(sub.createdAt)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-mono text-[#F0B90B] tabular-nums">
                                  <Star className="w-3 h-3 fill-[#F0B90B]" />
                                  {sub.feedbackRating}/5
                                </span>
                              </div>
                              <p className="text-xs text-[#848E9C] line-clamp-1">
                                {sub.feedbackText}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                                {sub.screenshotDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setInspectingId(sub.id)}
                                    className="inline-flex items-center gap-1 text-[#F0B90B] hover:underline font-medium"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    Pantallazo
                                  </button>
                                )}
                                {sub.githubUrl && (
                                  <a
                                    href={sub.githubUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors"
                                  >
                                    <Github className="w-3.5 h-3.5" />
                                    GitHub
                                  </a>
                                )}
                                {sub.deployUrl && (
                                  <a
                                    href={sub.deployUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors"
                                  >
                                    <Globe className="w-3.5 h-3.5" />
                                    Deploy en vivo
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setInspectingId(sub.id)}
                                className="px-3.5 py-2 min-h-[40px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:border-[#474D57] hover:text-[#EAECEF] transition-colors whitespace-nowrap"
                              >
                                Inspeccionar
                              </button>
                              <button
                                type="button"
                                disabled={quickApproveBusyId === sub.id}
                                onClick={() => void handleQuickApprove(sub)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-60"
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
                    <div className="flex items-center gap-1 p-1 bg-[#181A20] border border-[#2B3139] rounded-xl overflow-x-auto">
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
                              ? 'bg-[#1E2329] text-[#F0B90B]'
                              : 'text-[#848E9C] hover:text-[#EAECEF]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 text-[#5E6673] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar nombre, correo o código..."
                          className="w-full pl-9 pr-3.5 py-2 min-h-[42px] rounded-xl bg-[#181A20] border border-[#2B3139] text-sm text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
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
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0 tabular-nums disabled:opacity-40"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        Exportar CSV ({filteredSubmissions.length})
                      </button>
                    </div>
                  </div>

                  {/* High-Density Data Table */}
                  <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden">
                    {submissionsLoading ? (
                      <div className="p-6 space-y-3">
                        <div className="h-11 rounded-lg bg-[#1E2329] animate-pulse" />
                        <div className="h-11 rounded-lg bg-[#1E2329] animate-pulse" />
                        <div className="h-11 rounded-lg bg-[#1E2329] animate-pulse" />
                      </div>
                    ) : filteredSubmissions.length === 0 ? (
                      <div className="p-10 text-center space-y-3">
                        <p className="font-display text-base font-semibold text-[#EAECEF]">
                          {submissions.length === 0
                            ? 'Todavía no hay avances en este evento'
                            : 'Sin resultados para este filtro'}
                        </p>
                        <p className="text-sm text-[#848E9C] max-w-md mx-auto">
                          {submissions.length === 0
                            ? 'Proyecta el código QR o comparte el enlace para que los asistentes comiencen a subir sus tareas.'
                            : 'Prueba limpiando la búsqueda o seleccionando otro estado.'}
                        </p>
                        {submissions.length === 0 && (
                          <button
                            type="button"
                            onClick={() => setShowProjection(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors"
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
                            <tr className="border-b border-[#2B3139] text-xs text-[#848E9C]">
                              <th className="py-3 px-4 font-medium">Asistente</th>
                              <th className="py-3 px-4 font-medium">Código</th>
                              <th className="py-3 px-4 font-medium">Enlaces</th>
                              <th className="py-3 px-4 font-medium">Estado</th>
                              <th className="py-3 px-4 font-medium text-right">Rating</th>
                              <th className="py-3 px-4 font-medium text-right">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#2B3139] text-sm">
                            {filteredSubmissions.map((sub) => {
                              const st = STATUS_META[sub.status];
                              const profile = profilesByUser[sub.userId];
                              return (
                                <tr
                                  key={sub.id}
                                  onClick={() => setInspectingId(sub.id)}
                                  className="hover:bg-[#1E2329] transition-colors cursor-pointer"
                                >
                                  <td className="py-3 px-4">
                                    <div className="min-w-[180px] space-y-0.5">
                                      <div className="flex items-center gap-2 max-w-[260px]">
                                        <p className="font-medium text-[#EAECEF] truncate">
                                          {sub.userName}
                                        </p>
                                        {profile?.headline && (
                                          <span className="text-[11px] text-[#848E9C] truncate hidden xl:inline">
                                            · {profile.headline}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-xs text-[#5E6673] truncate max-w-[240px]">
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
                                              className="inline-flex items-center gap-1 font-mono text-[#F0B90B] hover:underline"
                                            >
                                              <Github className="w-3 h-3" />
                                              @{profile.githubUsername}
                                            </a>
                                          )}
                                          {profile.githubUsername && profile.portfolioUrl && (
                                            <span className="text-[#474D57]" aria-hidden="true">
                                              ·
                                            </span>
                                          )}
                                          {profile.portfolioUrl && (
                                            <a
                                              href={profile.portfolioUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors truncate max-w-[160px]"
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
                                  <td className="py-3 px-4 font-mono text-xs text-[#B7BDC6] tabular-nums whitespace-nowrap">
                                    {sub.passCode}
                                  </td>
                                  <td
                                    className="py-3 px-4 whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex items-center gap-2.5 text-xs">
                                      {sub.screenshotDataUrl && (
                                        <button
                                          type="button"
                                          onClick={() => setInspectingId(sub.id)}
                                          className="inline-flex items-center gap-1 text-[#F0B90B] hover:underline font-medium"
                                        >
                                          <ImageIcon className="w-3.5 h-3.5" />
                                          Captura
                                        </button>
                                      )}
                                      {sub.githubUrl && (
                                        <a
                                          href={sub.githubUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors"
                                        >
                                          <Github className="w-3.5 h-3.5" />
                                          GitHub
                                        </a>
                                      )}
                                      {sub.deployUrl && (
                                        <a
                                          href={sub.deployUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-[#B7BDC6] hover:text-[#F0B90B] transition-colors"
                                        >
                                          <Globe className="w-3.5 h-3.5" />
                                          Deploy
                                        </a>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className="space-y-0.5">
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
                                      {sub.awardTier !== 'none' && (
                                        <p className={`text-[11px] font-medium ${AWARD_TIER_META[sub.awardTier].textClass}`}>
                                          {AWARD_TIER_META[sub.awardTier].shortLabel}
                                          {sub.awardedItem
                                            ? ` · ${formatAssignedReward(sub.awardedItem, sub.shirtSize, selectedEvent.merchName)}`
                                            : ''}
                                        </p>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-xs text-[#B7BDC6] tabular-nums whitespace-nowrap">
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
                                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors disabled:opacity-60"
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
                                        className="px-3 py-1.5 min-h-[34px] rounded-lg border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors"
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

              {/* TAB 2.5: INTERNAL MERCH RAFFLE & STOCK */}
              {activeTab === 'raffle' && (
                <MerchRafflePanel
                  event={selectedEvent}
                  submissions={submissions}
                  onGoToStandWithCode={(code) => {
                    setStandQuery(code);
                    setActiveTab('stand');
                  }}
                  onEditEvent={() => {
                    setEditingEvent(selectedEvent);
                    setShowEventModal(true);
                  }}
                />
              )}

              {/* TAB 3: MERCH STAND VERIFIER */}
              {activeTab === 'stand' && (
                <section className="space-y-5">
                  <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-bold text-[#EAECEF]">
                          Verificador de pases en el stand
                        </h2>
                        <p className="text-sm text-[#848E9C] mt-1">
                          Escanea el QR del asistente o ingresa el código (ej.{' '}
                          <span className="font-mono text-[#EAECEF]">POW-7X3K</span>) para confirmar
                          la entrega de{' '}
                          <span className="text-[#EAECEF] font-medium">
                            {selectedEvent.merchName}
                          </span>
                          .
                        </p>
                      </div>

                      {pushSupport.permission === 'granted' && pushPrefs.enabled ? (
                        <button
                          type="button"
                          onClick={() => setShowPushModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#2B3139] bg-[#0B0E11] text-xs font-medium text-[#F0B90B] hover:border-[#F0B90B] transition-colors whitespace-nowrap shrink-0 self-start"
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0 self-start"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          Activar alertas push
                        </button>
                      )}
                    </div>

                    {eventInventory?.hasItemizedStock && (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#B7BDC6] font-mono tabular-nums">
                          <span>
                            Poleras disponibles:{' '}
                            <strong className="text-[#EAECEF]">
                              {eventInventory.shirtRemaining}/{eventInventory.shirtTotal}
                            </strong>
                          </span>
                          <span className="text-[#474D57]" aria-hidden="true">
                            ·
                          </span>
                          <span>
                            Bolsas disponibles:{' '}
                            <strong className="text-[#EAECEF]">
                              {eventInventory.bagRemaining}/{eventInventory.bagTotal}
                            </strong>
                          </span>
                          {selectedEvent.raffleEnabled && (
                            <>
                              <span className="text-[#474D57]" aria-hidden="true">
                                ·
                              </span>
                              <span>
                                En lotería:{' '}
                                <strong className="text-[#F0B90B]">
                                  {eventInventory.rafflePoolCount}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                        {selectedEvent.raffleEnabled && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('raffle')}
                            className="inline-flex items-center gap-1.5 text-[#F0B90B] font-medium hover:underline whitespace-nowrap"
                          >
                            <Dices className="w-3.5 h-3.5" />
                            Abrir Lotería Interna →
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-5 h-5 text-[#5E6673] absolute left-4 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={standQuery}
                          onChange={(e) => setStandQuery(e.target.value)}
                          placeholder="Código de pase (POW-...) o nombre del asistente"
                          className="w-full pl-12 pr-4 py-3.5 min-h-[52px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-base font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowQrScanner(true)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[52px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Camera className="w-4 h-4" />
                        Escanear QR
                      </button>
                    </div>
                  </div>

                  {/* Stand Results */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#848E9C] px-1">
                      <span>
                        {standQuery.trim()
                          ? 'Resultados de búsqueda'
                          : 'Pases listos para retirar merch en el stand'}
                      </span>
                      <span className="font-mono tabular-nums">{standMatches.length}</span>
                    </div>

                    {standMatches.length === 0 ? (
                      <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-8 text-center text-sm text-[#848E9C]">
                        {standQuery.trim()
                          ? 'No se encontró ningún pase con ese código o nombre en este evento.'
                          : eventInventory && eventInventory.rafflePoolCount > 0
                            ? 'No hay pases pendientes de retiro ahora. Sortea ganadores en la pestaña Lotería y Stock para habilitar nuevos canjes.'
                            : 'No hay pases aprobados pendientes de retiro en este momento.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {standMatches.map((sub) => {
                          const st = STATUS_META[sub.status];
                          const profile = profilesByUser[sub.userId];
                          const claimable = isSubmissionStandClaimable(sub);
                          const rewardText = formatAssignedReward(
                            sub.awardedItem,
                            sub.shirtSize,
                            selectedEvent.merchName
                          );
                          return (
                            <div
                              key={sub.id}
                              className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-5 flex flex-col justify-between gap-4"
                            >
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="font-mono text-lg font-bold text-[#EAECEF] tabular-nums">
                                      {sub.passCode}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                      <p className="text-sm font-semibold text-[#EAECEF] truncate">
                                        {sub.userName}
                                      </p>
                                      {profile?.githubUsername && (
                                        <span className="font-mono text-xs text-[#F0B90B]">
                                          @{profile.githubUsername}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[#848E9C] truncate">{sub.userEmail}</p>
                                  </div>
                                  <span
                                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${st.textClass}`}
                                  >
                                    {sub.status === 'approved' && (
                                      <CheckCircle2 className="w-4 h-4" />
                                    )}
                                    {sub.status === 'merch_claimed' && (
                                      <Gift className="w-4 h-4" />
                                    )}
                                    {sub.status === 'pending' && <Clock className="w-4 h-4" />}
                                    {sub.status === 'changes_requested' && (
                                      <AlertCircle className="w-4 h-4" />
                                    )}
                                    {st.shortLabel}
                                  </span>
                                </div>

                                {(sub.awardTier !== 'none' || sub.awardedItem) && (
                                  <div className="px-3 py-2 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex items-center justify-between gap-2 text-xs">
                                    <span
                                      className={`inline-flex items-center gap-1.5 font-medium ${AWARD_TIER_META[sub.awardTier].textClass}`}
                                    >
                                      {sub.awardTier === 'speed_champion' && (
                                        <Zap className="w-3.5 h-3.5" />
                                      )}
                                      {sub.awardTier === 'raffle_winner' && (
                                        <Trophy className="w-3.5 h-3.5" />
                                      )}
                                      {sub.awardTier === 'raffle_pool' && (
                                        <Dices className="w-3.5 h-3.5" />
                                      )}
                                      {AWARD_TIER_META[sub.awardTier].shortLabel}
                                    </span>
                                    <span className="font-medium text-[#EAECEF] truncate">
                                      {sub.awardTier === 'raffle_pool'
                                        ? 'Esperando sorteo'
                                        : rewardText}
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="pt-3 border-t border-[#2B3139] flex items-center justify-between gap-3">
                                {claimable ? (
                                  <button
                                    type="button"
                                    disabled={standBusyId === sub.id}
                                    onClick={() => void handleQuickStandClaim(sub)}
                                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                                  >
                                    {standBusyId === sub.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Gift className="w-4 h-4" />
                                    )}
                                    Confirmar entrega ({rewardText})
                                  </button>
                                ) : sub.status === 'approved' && sub.awardTier === 'raffle_pool' ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('raffle')}
                                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#F0B90B]/50 text-xs font-medium text-[#F0B90B] hover:bg-[#1E2329] transition-colors flex items-center justify-center gap-2"
                                  >
                                    <Dices className="w-4 h-4" />
                                    En Lotería Interna · Ir al sorteo
                                  </button>
                                ) : sub.status === 'merch_claimed' ? (
                                  <p className="text-xs text-[#848E9C]">
                                    Ya retirada el {formatDateTime(sub.claimedAt)} · No entregar
                                    duplicado
                                  </p>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setInspectingId(sub.id)}
                                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#2B3139] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] transition-colors"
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
                      <h2 className="font-display text-xl font-bold text-[#EAECEF]">
                        Feedback de la jornada y exportación
                      </h2>
                      <p className="text-sm text-[#848E9C] mt-0.5">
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
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Exportar CSV ({submissions.length})
                    </button>
                  </div>

                  {/* Rating Breakdown */}
                  <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-4 space-y-1">
                      <p className="text-xs text-[#848E9C]">Promedio general</p>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-4xl font-bold text-[#EAECEF] tabular-nums">
                          {metrics.total > 0 ? metrics.avgRating.toFixed(1) : '—'}
                        </span>
                        <span className="text-sm text-[#5E6673] font-mono">/ 5.0</span>
                      </div>
                      <p className="text-xs text-[#848E9C] tabular-nums">
                        Basado en {metrics.total} respuestas
                      </p>
                    </div>

                    <div className="md:col-span-8 space-y-2">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = ratingDistribution[star - 1];
                        const pct = metrics.total > 0 ? (count / metrics.total) * 100 : 0;
                        return (
                          <div key={star} className="flex items-center gap-3 text-xs">
                            <span className="w-8 font-mono text-[#B7BDC6] tabular-nums flex items-center gap-1">
                              {star}
                              <Star className="w-3 h-3 text-[#F0B90B] fill-[#F0B90B]" />
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-[#0B0E11] overflow-hidden">
                              <div
                                className="h-full bg-[#F0B90B] rounded-full transition-all duration-200"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-mono text-[#848E9C] tabular-nums">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Written Feedback Feed */}
                  <div className="bg-[#181A20] border border-[#2B3139] rounded-2xl divide-y divide-[#2B3139]">
                    {submissions.length === 0 ? (
                      <p className="p-8 text-center text-sm text-[#848E9C]">
                        Aún no hay respuestas de feedback registradas para este evento.
                      </p>
                    ) : (
                      submissions.map((sub) => (
                        <div key={sub.id} className="p-5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#848E9C]">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#EAECEF]">{sub.userName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{sub.passCode}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatDateTime(sub.createdAt)}</span>
                            </div>
                            <span className="inline-flex items-center gap-1 font-mono text-[#F0B90B] tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-[#F0B90B]" />
                              {sub.feedbackRating}/5
                            </span>
                          </div>
                          <p className="text-sm text-[#B7BDC6] leading-relaxed">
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
          eventSubmissions={submissions}
          profile={profilesByUser[inspectingSubmission.userId] ?? null}
          onClose={() => setInspectingId(null)}
        />
      )}

      {showQrScanner && (
        <StandQrScannerModal
          onDetected={(result) => {
            if (result.eventId && events.some((e) => e.slug === result.eventId)) {
              setSelectedSlug(result.eventId);
            }
            setStandQuery(result.passCode);
            setActiveTab('stand');
            setShowQrScanner(false);
            showToast(`Pase detectado: ${result.passCode}`, 'success');
          }}
          onClose={() => setShowQrScanner(false)}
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
