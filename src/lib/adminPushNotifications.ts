export type PushPermissionState = NotificationPermission | 'unsupported';

export interface AdminPushPreferences {
  enabled: boolean;
  notifyOnReadyForMerch: boolean;
  notifyOnNewSubmission: boolean;
  soundEnabled: boolean;
}

export interface AdminPushPayload {
  title: string;
  body: string;
  tag: string;
  eventId?: string;
  submissionId?: string;
  passCode?: string;
  targetTab: 'stand' | 'submissions' | 'overview';
  requireInteraction?: boolean;
  primaryActionLabel?: string;
  primaryActionId?: 'open_stand' | 'inspect';
}

export interface AdminPushActionMessage {
  type: 'POWPASS_PUSH_ACTION';
  action: string;
  eventId: string | null;
  submissionId: string | null;
  passCode: string | null;
  targetTab: 'stand' | 'submissions' | 'overview';
}

export interface PushSupportInfo {
  supported: boolean;
  serviceWorkerSupported: boolean;
  permission: PushPermissionState;
  inIframe: boolean;
}

const PREFS_STORAGE_KEY = 'powpass_admin_push_prefs_v1';
const SW_PATH = '/sw-notifications.js';

export const DEFAULT_ADMIN_PUSH_PREFS: AdminPushPreferences = {
  enabled: false,
  notifyOnReadyForMerch: true,
  notifyOnNewSubmission: true,
  soundEnabled: true,
};

let cachedRegistration: ServiceWorkerRegistration | null = null;

export function getPushSupportInfo(): PushSupportInfo {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const serviceWorkerSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  let inIframe = false;
  try {
    inIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    inIframe = true;
  }

  return {
    supported,
    serviceWorkerSupported,
    permission: supported ? Notification.permission : 'unsupported',
    inIframe,
  };
}

export function loadAdminPushPreferences(): AdminPushPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_ADMIN_PUSH_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ADMIN_PUSH_PREFS };
    const parsed = JSON.parse(raw) as Partial<AdminPushPreferences>;
    return {
      enabled: Boolean(parsed.enabled),
      notifyOnReadyForMerch:
        typeof parsed.notifyOnReadyForMerch === 'boolean'
          ? parsed.notifyOnReadyForMerch
          : true,
      notifyOnNewSubmission:
        typeof parsed.notifyOnNewSubmission === 'boolean'
          ? parsed.notifyOnNewSubmission
          : true,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return { ...DEFAULT_ADMIN_PUSH_PREFS };
  }
}

export function saveAdminPushPreferences(prefs: AdminPushPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export async function ensureNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (cachedRegistration && cachedRegistration.active) {
    return cachedRegistration;
  }
  try {
    const registration = await navigator.serviceWorker.register(SW_PATH, {
      scope: '/',
    });
    cachedRegistration = registration;
    return registration;
  } catch {
    return null;
  }
}

export async function requestAdminPushPermission(): Promise<{
  permission: PushPermissionState;
  serviceWorkerReady: boolean;
}> {
  const support = getPushSupportInfo();
  if (!support.supported) {
    return { permission: 'unsupported', serviceWorkerReady: false };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  let serviceWorkerReady = false;
  if (permission === 'granted') {
    const reg = await ensureNotificationServiceWorker();
    serviceWorkerReady = Boolean(reg);
  }

  return { permission, serviceWorkerReady };
}

export function playStandChime(kind: 'ready' | 'incoming' = 'ready'): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'ready' ? [587.33, 880] : [523.25, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.24);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay restriction errors before user gesture
  }
}

export async function sendAdminPushNotification(
  payload: AdminPushPayload,
  onFallbackClick?: (message: AdminPushActionMessage) => void
): Promise<'service-worker' | 'window-notification' | 'not-granted'> {
  const support = getPushSupportInfo();
  if (!support.supported || support.permission !== 'granted') {
    return 'not-granted';
  }

  const data = {
    eventId: payload.eventId ?? null,
    submissionId: payload.submissionId ?? null,
    passCode: payload.passCode ?? null,
    targetTab: payload.targetTab,
    defaultAction: payload.primaryActionId ?? 'open_stand',
  };

  // Prefer Service Worker showNotification (supports OS background click routing & action buttons)
  const registration = await ensureNotificationServiceWorker();
  if (registration && typeof registration.showNotification === 'function') {
    try {
      const swOptions: NotificationOptions & {
        renotify?: boolean;
        actions?: { action: string; title: string }[];
      } = {
        body: payload.body,
        icon: '/powpass-icon.svg',
        badge: '/powpass-icon.svg',
        tag: payload.tag,
        renotify: true,
        requireInteraction: Boolean(payload.requireInteraction),
        data,
      };

      if (payload.primaryActionId && payload.primaryActionLabel) {
        swOptions.actions = [
          {
            action: payload.primaryActionId,
            title: payload.primaryActionLabel,
          },
        ];
      }

      await registration.showNotification(payload.title, swOptions);
      return 'service-worker';
    } catch {
      // Fall through to standard Notification constructor
    }
  }

  try {
    const notification = new Notification(payload.title, {
      body: payload.body,
      icon: '/powpass-icon.svg',
      tag: payload.tag,
      requireInteraction: Boolean(payload.requireInteraction),
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
      onFallbackClick?.({
        type: 'POWPASS_PUSH_ACTION',
        action: payload.primaryActionId ?? 'open_stand',
        eventId: data.eventId,
        submissionId: data.submissionId,
        passCode: data.passCode,
        targetTab: payload.targetTab,
      });
    };

    return 'window-notification';
  } catch {
    return 'not-granted';
  }
}

export function subscribeServiceWorkerPushClicks(
  handler: (message: AdminPushActionMessage) => void
): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  const listener = (event: MessageEvent) => {
    const msg = event.data as Partial<AdminPushActionMessage> | undefined;
    if (msg && msg.type === 'POWPASS_PUSH_ACTION') {
      handler({
        type: 'POWPASS_PUSH_ACTION',
        action: msg.action || 'open',
        eventId: msg.eventId ?? null,
        submissionId: msg.submissionId ?? null,
        passCode: msg.passCode ?? null,
        targetTab: msg.targetTab || 'stand',
      });
    }
  };

  navigator.serviceWorker.addEventListener('message', listener);
  return () => {
    navigator.serviceWorker.removeEventListener('message', listener);
  };
}
