import type { Timestamp } from 'firebase/firestore';
import type { AttendeeProfile, Submission } from '@/src/types';
import { AWARD_TIER_META, MERCH_ITEM_LABEL, STATUS_META, VALIDATION } from '@/src/types';

export function emailToDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '_');
}

export function slugifyEventTitle(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);

  if (base.length >= VALIDATION.SLUG_MIN) {
    return base;
  }
  const suffix = Math.random().toString(36).slice(2, 6);
  return `evento-${base || 'pow'}-${suffix}`.slice(0, VALIDATION.SLUG_MAX);
}

export function generatePassCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `POW-${code}`;
}

export function buildEventShareUrl(slug: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?event=${encodeURIComponent(slug)}`;
}

export function buildCertificateVerifyUrl(passCode: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?verify=${encodeURIComponent(passCode.trim().toUpperCase())}`;
}

export function parseScannedPassCode(raw: string): { passCode: string; eventId?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { passCode: '' };

  // Format 1: POWPASS:<eventId>:<passCode>
  if (/^POWPASS:/i.test(trimmed)) {
    const parts = trimmed.split(':');
    const code = (parts[parts.length - 1] ?? '').trim().toUpperCase();
    const eventId = parts.length >= 3 ? parts[1].trim().toLowerCase() : undefined;
    return { passCode: code, eventId };
  }

  // Format 2: Certificate verification URL (/?verify=POW-XXXX)
  if (trimmed.includes('verify=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed}`);
      const verifyParam = parsed.searchParams.get('verify')?.trim().toUpperCase();
      if (verifyParam) {
        return { passCode: verifyParam };
      }
    } catch {
      // Fall through to regex extraction
    }
  }

  // Format 3: Embedded POW-XXXXXX code anywhere in text
  const match = trimmed.toUpperCase().match(/POW-[A-Z0-9]{4,8}/);
  if (match) {
    return { passCode: match[0] };
  }

  return { passCode: trimmed.toUpperCase() };
}

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

// Keep the stored field a URL so admin, certificates, and offline sync use the same link.
export function normalizeGithubSubmissionUrl(raw: string): string {
  const trimmed = raw.trim();
  const username = trimmed.replace(/^@/, '');
  if (VALIDATION.GITHUB_USERNAME_PATTERN.test(username) && !username.includes('--')) {
    return buildGithubProfileUrl(username);
  }
  return normalizeUrlInput(trimmed);
}

export function normalizeGithubUsername(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return '';
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  cleaned = cleaned.replace(/^(www\.)?github\.com\//i, '');
  cleaned = cleaned.replace(/^@+/, '');
  cleaned = cleaned.split(/[/?#]/)[0] ?? '';
  return cleaned.trim().slice(0, VALIDATION.GITHUB_USERNAME_MAX);
}

export function buildGithubProfileUrl(username: string): string {
  return `https://github.com/${encodeURIComponent(username)}`;
}

export function formatPortfolioHost(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '');
    const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/$/, '') : '';
    return `${host}${path}`;
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/i, '');
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1280,
  maxLength = 340000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (PNG, JPG o WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    let width = Math.max(1, Math.round(img.width * scale));
    let height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo procesar la captura en este navegador.');
    }

    const encodeAt = (w: number, h: number, quality: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#0B0E11';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    };

    const qualities = [0.82, 0.72, 0.62, 0.52, 0.42];
    for (const q of qualities) {
      const candidate = encodeAt(width, height, q);
      if (candidate.length <= maxLength) {
        return candidate;
      }
    }

    // If still too large, downscale dimensions once more
    width = Math.max(1, Math.round(width * 0.72));
    height = Math.max(1, Math.round(height * 0.72));
    const fallback = encodeAt(width, height, 0.55);
    if (fallback.length <= VALIDATION.SCREENSHOT_DATA_URL_MAX) {
      return fallback;
    }

    throw new Error(
      'La captura pesa demasiado incluso comprimida. Intenta recortarla o subir una imagen más ligera.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatDateTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Reciente';
  try {
    const date = ts.toDate();
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Reciente';
  }
}

export function formatShortTime(ts: Timestamp | null | undefined): string {
  if (!ts) return '—';
  try {
    const date = ts.toDate();
    return new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatQuotaOrPermissionError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Se alcanzó el límite diario de cuota de Firestore. Intenta nuevamente mañana o amplía el plan en Firebase Console.';
  }
  if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
    return 'Inicio de sesión cancelado. Vuelve a intentarlo cuando estés listo.';
  }
  if (raw.includes('popup-blocked')) {
    return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'No tienes permisos suficientes para esta acción o los datos no cumplen con la validación requerida.';
  }
  return 'Ocurrió un error inesperado al comunicarse con la base de datos. Intenta nuevamente.';
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportSubmissionsToCsv(
  eventSlug: string,
  submissions: Submission[],
  fileSuffix = 'asistentes',
  profilesByUser?: Record<string, AttendeeProfile>
): void {
  const headers = [
    'Nombre',
    'Email',
    'Usuario GitHub',
    'Portafolio',
    'Estado Aprobacion Pase Digital',
    'Modalidad Premio',
    'Posicion Velocidad',
    'Preferencia Merch',
    'Talla Polera',
    'Item Asignado',
    'Codigo Pase',
    'Evento',
    'Merch',
    'Adjunto Pantallazo',
    'GitHub',
    'Deploy / Demo',
    'Calificacion (1-5)',
    'Feedback de la Jornada',
    'Notas del Proyecto',
    'Nota Admin',
    'Revisado Por',
    'Fecha Envio',
    'Fecha Entrega Merch',
  ];

  const rows = submissions.map((s) => {
    const profile = profilesByUser?.[s.userId];
    return [
      s.userName,
      s.userEmail,
      profile?.githubUsername ? `@${profile.githubUsername}` : '',
      profile?.portfolioUrl ?? '',
      STATUS_META[s.status].label,
      AWARD_TIER_META[s.awardTier].label,
      s.awardRank > 0 ? `#${s.awardRank}` : '',
      MERCH_ITEM_LABEL[s.merchPreference],
      s.shirtSize,
      MERCH_ITEM_LABEL[s.awardedItem],
      s.passCode,
      s.eventTitle,
      s.merchName,
      s.screenshotDataUrl ? 'Sí' : 'No',
      s.githubUrl,
      s.deployUrl,
      s.feedbackRating,
      s.feedbackText,
      s.notes,
      s.adminNote,
      s.reviewedBy,
      s.createdAt ? s.createdAt.toDate().toISOString() : '',
      s.claimedAt ? s.claimedAt.toDate().toISOString() : '',
    ];
  });

  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pow-pass-${eventSlug}-${fileSuffix}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
