import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useToast } from '@/src/components/Toast';
import { useAuth } from '@/src/context/AuthContext';
import { db } from '@/src/lib/firebase';
import {
  resubmitProofOfWork,
  submitProofOfWork,
  type SubmissionFormInput,
} from '@/src/lib/firestoreService';
import {
  buildOfflineRecordId,
  deleteOfflineSubmission,
  getAllOfflineSubmissions,
  putOfflineSubmission,
  type OfflineSubmissionRecord,
} from '@/src/lib/offlineDb';
import { formatQuotaOrPermissionError } from '@/src/lib/utils';
import type { EventItem } from '@/src/types';

export interface EnqueueOfflineInput {
  event: Pick<EventItem, 'slug' | 'title' | 'merchName'>;
  userId: string | null;
  mode: 'create' | 'resubmit';
  existingSubmissionId?: string | null;
  payload: SubmissionFormInput;
}

interface OfflineSyncContextValue {
  isOnline: boolean;
  pendingItems: OfflineSubmissionRecord[];
  syncing: boolean;
  enqueueSubmission: (input: EnqueueOfflineInput) => Promise<OfflineSubmissionRecord>;
  removeQueuedSubmission: (id: string) => Promise<void>;
  syncNow: (options?: { silent?: boolean }) => Promise<{ synced: number; failed: number }>;
  getQueuedForEvent: (eventSlug: string) => OfflineSubmissionRecord | null;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

export function isLikelyNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const raw = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    raw.includes('unavailable') ||
    raw.includes('client is offline') ||
    raw.includes('offline') ||
    raw.includes('network') ||
    raw.includes('failed to fetch') ||
    raw.includes('timeout') ||
    raw.includes('deadline-exceeded')
  );
}

export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const { showToast } = useToast();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingItems, setPendingItems] = useState<OfflineSubmissionRecord[]>([]);
  const [syncing, setSyncing] = useState(false);

  const syncLockRef = useRef(false);
  const pendingRef = useRef<OfflineSubmissionRecord[]>([]);

  useEffect(() => {
    pendingRef.current = pendingItems;
  }, [pendingItems]);

  const refreshQueue = useCallback(async () => {
    const items = await getAllOfflineSubmissions();
    setPendingItems(items);
    return items;
  }, []);

  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  const enqueueSubmission = useCallback(
    async (input: EnqueueOfflineInput): Promise<OfflineSubmissionRecord> => {
      const id = buildOfflineRecordId(input.event.slug, input.userId);
      const record: OfflineSubmissionRecord = {
        id,
        eventSlug: input.event.slug,
        eventTitle: input.event.title,
        merchName: input.event.merchName,
        userId: input.userId,
        mode: input.mode,
        existingSubmissionId: input.existingSubmissionId ?? null,
        payload: {
          githubUrl: input.payload.githubUrl.trim(),
          deployUrl: input.payload.deployUrl.trim(),
          screenshotDataUrl: input.payload.screenshotDataUrl ?? '',
          feedbackRating: input.payload.feedbackRating,
          feedbackText: input.payload.feedbackText.trim(),
          notes: input.payload.notes.trim(),
          merchPreference: input.payload.merchPreference ?? '',
          shirtSize: input.payload.shirtSize ?? '',
        },
        savedAt: Date.now(),
        syncStatus: 'queued',
        lastError: null,
      };

      await putOfflineSubmission(record);
      await refreshQueue();
      return record;
    },
    [refreshQueue]
  );

  const removeQueuedSubmission = useCallback(
    async (id: string) => {
      await deleteOfflineSubmission(id);
      await refreshQueue();
    },
    [refreshQueue]
  );

  const syncNow = useCallback(
    async (options?: { silent?: boolean }): Promise<{ synced: number; failed: number }> => {
      if (syncLockRef.current) return { synced: 0, failed: 0 };
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { synced: 0, failed: 0 };
      }
      if (!user || !user.email) {
        return { synced: 0, failed: 0 };
      }

      const currentItems = await getAllOfflineSubmissions();
      const eligible = currentItems.filter(
        (item) => item.userId === null || item.userId === user.uid
      );
      if (eligible.length === 0) {
        setPendingItems(currentItems);
        return { synced: 0, failed: 0 };
      }

      syncLockRef.current = true;
      setSyncing(true);

      let synced = 0;
      let failed = 0;
      let lastSyncedEvent = '';
      let lastPassCode = '';

      try {
        for (const item of eligible) {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            break;
          }

          await putOfflineSubmission({
            ...item,
            syncStatus: 'syncing',
            lastError: null,
          });
          await refreshQueue();

          const submissionId = `${item.eventSlug}__${user.uid}`;
          try {
            let shouldResubmit = item.mode === 'resubmit';
            if (!shouldResubmit) {
              const existingSnap = await getDoc(doc(db, 'submissions', submissionId));
              if (existingSnap.exists()) {
                shouldResubmit = true;
              }
            }

            if (shouldResubmit) {
              await resubmitProofOfWork(item.existingSubmissionId || submissionId, item.payload);
              lastPassCode = '';
            } else {
              const syntheticEvent: EventItem = {
                id: item.eventSlug,
                slug: item.eventSlug,
                title: item.eventTitle,
                description: '',
                merchName: item.merchName,
                merchStock: 0,
                shirtStock: 0,
                bagStock: 0,
                speedWinnersCount: 0,
                raffleEnabled: false,
                requireScreenshot: false,
                requireGithub: false,
                requireDeploy: false,
                eventDate: '',
                location: '',
                feedbackPrompt: '',
                status: 'active',
                createdBy: '',
                createdAt: null,
                updatedAt: null,
              };
              lastPassCode = await submitProofOfWork(syntheticEvent, item.payload);
            }

            await deleteOfflineSubmission(item.id);
            synced += 1;
            lastSyncedEvent = item.eventTitle;
          } catch (error) {
            if (isLikelyNetworkError(error)) {
              await putOfflineSubmission({
                ...item,
                syncStatus: 'queued',
                lastError: null,
              });
              break;
            } else {
              failed += 1;
              await putOfflineSubmission({
                ...item,
                syncStatus: 'error',
                lastError: formatQuotaOrPermissionError(error),
              });
            }
          }
        }
      } finally {
        await refreshQueue();
        syncLockRef.current = false;
        setSyncing(false);
      }

      if (!options?.silent) {
        if (synced === 1) {
          showToast(
            lastPassCode
              ? `Envío sincronizado para ${lastSyncedEvent}. Código de pase: ${lastPassCode}.`
              : `Envío local sincronizado correctamente para ${lastSyncedEvent}.`,
            'success'
          );
        } else if (synced > 1) {
          showToast(
            `Se sincronizaron automáticamente ${synced} envíos guardados en local.`,
            'success'
          );
        } else if (failed > 0) {
          showToast(
            'Uno o más envíos locales requieren revisión antes de sincronizarse.',
            'error'
          );
        }
      }

      return { synced, failed };
    },
    [user, refreshQueue, showToast]
  );

  // Listen for browser online / offline events and auto-sync upon reconnecting
  useEffect(() => {
    let reconnectTimer: number | null = null;

    const handleOnline = () => {
      setIsOnline(true);
      if (pendingRef.current.length > 0) {
        reconnectTimer = window.setTimeout(() => {
          void syncNow();
        }, 650);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast(
        'Sin conexión a internet. Tus envíos se guardarán en local y se sincronizarán al volver la señal.',
        'info'
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
    };
  }, [syncNow, showToast]);

  const lastAutoSyncKeyRef = useRef<string | null>(null);

  // Auto-sync once when user signs in or connectivity transitions to online
  useEffect(() => {
    if (!authReady || !user || !isOnline) {
      lastAutoSyncKeyRef.current = null;
      return;
    }
    const hasQueued = pendingItems.some(
      (item) => item.syncStatus === 'queued' && (item.userId === null || item.userId === user.uid)
    );
    if (!hasQueued) {
      lastAutoSyncKeyRef.current = null;
      return;
    }
    const syncKey = `${user.uid}|online`;
    if (lastAutoSyncKeyRef.current === syncKey) return;
    lastAutoSyncKeyRef.current = syncKey;
    void syncNow();
  }, [authReady, user, isOnline, pendingItems, syncNow]);

  const getQueuedForEvent = useCallback(
    (eventSlug: string): OfflineSubmissionRecord | null => {
      const normalized = eventSlug.trim().toLowerCase();
      return (
        pendingItems.find(
          (item) =>
            item.eventSlug === normalized &&
            (user ? item.userId === user.uid || item.userId === null : item.userId === null)
        ) ?? null
      );
    },
    [pendingItems, user]
  );

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline,
        pendingItems,
        syncing,
        enqueueSubmission,
        removeQueuedSubmission,
        syncNow,
        getQueuedForEvent,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync(): OfflineSyncContextValue {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error('useOfflineSync debe usarse dentro de OfflineSyncProvider');
  }
  return ctx;
}
