import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAP_ADMIN_EMAIL = 'cabscryptocontacto@gmail.com';

export const MERCH_BANNER_IMAGE = '/src/assets/images/merch_kit_showcase_1795992085672.jpg';

export type EventStatus = 'active' | 'closed';

export type SubmissionStatus =
  | 'pending'
  | 'changes_requested'
  | 'approved'
  | 'merch_claimed';

export interface AdminMember {
  id: string;
  email: string;
  displayName: string;
  addedBy: string;
  addedByEmail: string;
  createdAt: Timestamp | null;
}

export interface EventItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  merchName: string;
  merchStock: number;
  eventDate: string;
  location: string;
  feedbackPrompt: string;
  status: EventStatus;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Submission {
  id: string;
  eventId: string;
  eventTitle: string;
  merchName: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhoto: string;
  githubUrl: string;
  deployUrl: string;
  feedbackRating: number;
  feedbackText: string;
  notes: string;
  passCode: string;
  status: SubmissionStatus;
  adminNote: string;
  reviewedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  reviewedAt: Timestamp | null;
  claimedAt: Timestamp | null;
}

export interface RankingEntry {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  approvedCount: number;
  claimedCount: number;
  approvedEventIds: string[];
  lastEventTitle: string;
  isPublic: boolean;
  lastApprovedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AttendeeProfile {
  id: string;
  userId: string;
  displayName: string;
  headline: string;
  githubUsername: string;
  portfolioUrl: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const VALIDATION = {
  SLUG_MIN: 3,
  SLUG_MAX: 64,
  SLUG_PATTERN: /^[a-z0-9-]+$/,

  EMAIL_MIN: 5,
  EMAIL_MAX: 160,
  EMAIL_PATTERN: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,

  EVENT_TITLE_MIN: 3,
  EVENT_TITLE_MAX: 120,
  EVENT_DESC_MIN: 10,
  EVENT_DESC_MAX: 1500,
  MERCH_NAME_MIN: 2,
  MERCH_NAME_MAX: 120,
  MERCH_STOCK_MAX: 100000,
  EVENT_DATE_MAX: 60,
  LOCATION_MAX: 120,
  FEEDBACK_PROMPT_MAX: 240,

  USER_NAME_MIN: 1,
  USER_NAME_MAX: 100,
  USER_PHOTO_MAX: 500,

  GITHUB_URL_MIN: 12,
  GITHUB_URL_MAX: 300,
  GITHUB_URL_PATTERN: /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9_.-]+(\/[A-Za-z0-9_./?=&%#-]*)?$/,

  DEPLOY_URL_MIN: 10,
  DEPLOY_URL_MAX: 300,
  DEPLOY_URL_PATTERN: /^https?:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/.*)?$/,

  FEEDBACK_TEXT_MIN: 5,
  FEEDBACK_TEXT_MAX: 1500,
  NOTES_MAX: 1000,
  ADMIN_NOTE_MAX: 500,

  PASS_CODE_PATTERN: /^POW-[A-Z0-9]{4,8}$/,

  RANKING_MAX_COUNT: 10000,
  RANKING_MAX_EVENTS: 100,

  PROFILE_HEADLINE_MAX: 100,
  GITHUB_USERNAME_MAX: 39,
  GITHUB_USERNAME_PATTERN: /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/,
  PORTFOLIO_URL_MAX: 300,
  PORTFOLIO_URL_PATTERN: /^https?:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/.*)?$/,
} as const;

export const STATUS_META: Record<
  SubmissionStatus,
  {
    label: string;
    shortLabel: string;
    textClass: string;
    dotColor: string;
    description: string;
  }
> = {
  pending: {
    label: 'En revisión',
    shortLabel: 'Pendiente',
    textClass: 'text-[#F59E0B]',
    dotColor: '#F59E0B',
    description: 'Tu avance fue recibido. El equipo organizador lo está revisando.',
  },
  changes_requested: {
    label: 'Requiere ajustes',
    shortLabel: 'Ajustes',
    textClass: 'text-[#EF4444]',
    dotColor: '#EF4444',
    description: 'Revisa el comentario del equipo, corrige tu entrega y vuelve a enviarla.',
  },
  approved: {
    label: 'Aprobado · Listo para retirar merch',
    shortLabel: 'Aprobado',
    textClass: 'text-[#A3E635]',
    dotColor: '#A3E635',
    description: 'Muestra este pase digital o tu código en el stand para retirar tu merch.',
  },
  merch_claimed: {
    label: 'Merch entregada',
    shortLabel: 'Entregada',
    textClass: 'text-[#94A3B8]',
    dotColor: '#94A3B8',
    description: 'Entrega confirmada en el stand. Gracias por participar y construir hoy.',
  },
};
