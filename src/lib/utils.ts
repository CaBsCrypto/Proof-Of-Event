import type { Timestamp } from 'firebase/firestore';
import type { AttendeeProfile, Submission } from '@/src/types';
import { STATUS_META, VALIDATION } from '@/src/types';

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

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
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
    'Codigo Pase',
    'Evento',
    'Merch',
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
      s.passCode,
      s.eventTitle,
      s.merchName,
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
