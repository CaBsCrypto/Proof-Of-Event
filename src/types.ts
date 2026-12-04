import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAP_ADMIN_EMAIL = 'cabscryptocontacto@gmail.com';

export const MERCH_BANNER_IMAGE = '/src/assets/images/bnb_merch_kit_showcase_1796351347039.jpg';

export type EventStatus = 'active' | 'closed';

export type SubmissionStatus =
  | 'pending'
  | 'changes_requested'
  | 'approved'
  | 'merch_claimed';

export type MerchItemType = '' | 'polera' | 'bolsa';

export type ShirtSize = '' | 'S' | 'M' | 'L' | 'XL';

export type AwardTier = 'none' | 'speed_champion' | 'raffle_pool' | 'raffle_winner';

export type StaffRole = 'admin' | 'host';

export type UserRole = 'admin' | 'host' | 'participant';

export const USER_ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    textClass: string;
  }
> = {
  admin: {
    label: 'Administrador',
    shortLabel: 'Admin',
    description: 'Control total de eventos, roles, aprobaciones, sorteos y eliminaciones.',
    textClass: 'text-[#F0B90B]',
  },
  host: {
    label: 'Host de evento',
    shortLabel: 'Host',
    description: 'Opera sus eventos asignados o creados: QR, revisiones, lista en espera y stand.',
    textClass: 'text-[#0ECB81]',
  },
  participant: {
    label: 'Participante de evento',
    shortLabel: 'Participante',
    description: 'Envía avances Proof of Work, recibe pase digital, entra en espera y descarga certificado.',
    textClass: 'text-[#B7BDC6]',
  },
};

export interface AdminMember {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedEventIds: string[];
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
  shirtStock: number;
  bagStock: number;
  speedWinnersCount: number;
  raffleEnabled: boolean;
  requireScreenshot: boolean;
  requireGithub: boolean;
  requireDeploy: boolean;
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
  screenshotDataUrl: string;
  feedbackRating: number;
  feedbackText: string;
  notes: string;
  merchPreference: MerchItemType;
  shirtSize: ShirtSize;
  awardTier: AwardTier;
  awardedItem: MerchItemType;
  awardRank: number;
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

export interface CertificateRecord {
  passCode: string;
  eventId: string;
  eventTitle: string;
  participantName: string;
  merchName: string;
  awardTier: AwardTier;
  awardedItem: MerchItemType;
  awardRank: number;
  githubUrl: string;
  eventDate: string;
  location: string;
  isPublic: boolean;
  issuedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EventInventorySummary {
  hasItemizedStock: boolean;
  shirtTotal: number;
  bagTotal: number;
  totalStock: number;
  shirtAssigned: number;
  bagAssigned: number;
  shirtClaimed: number;
  bagClaimed: number;
  shirtRemaining: number;
  bagRemaining: number;
  totalAssigned: number;
  totalRemaining: number;
  speedSlotsTotal: number;
  speedSlotsUsed: number;
  speedSlotsRemaining: number;
  rafflePoolCount: number;
  raffleWinnersCount: number;
  sizeDemand: Record<'S' | 'M' | 'L' | 'XL', number>;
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
  ITEM_STOCK_MAX: 10000,
  SPEED_WINNERS_MAX: 100,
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

  SCREENSHOT_DATA_URL_MAX: 450000,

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

export const MERCH_ITEM_LABEL: Record<MerchItemType, string> = {
  '': 'Sin especificar',
  polera: 'Polera',
  bolsa: 'Bolsa',
};

export const SHIRT_SIZES: readonly ('S' | 'M' | 'L' | 'XL')[] = ['S', 'M', 'L', 'XL'];

export const AWARD_TIER_META: Record<
  AwardTier,
  {
    label: string;
    shortLabel: string;
    textClass: string;
  }
> = {
  none: {
    label: 'Pase estándar',
    shortLabel: 'Estándar',
    textClass: 'text-[#848E9C]',
  },
  speed_champion: {
    label: 'Ganador por velocidad · Elección directa',
    shortLabel: 'Velocidad #1',
    textClass: 'text-[#F0B90B]',
  },
  raffle_pool: {
    label: 'En espera · Lotería Interna',
    shortLabel: 'En espera',
    textClass: 'text-[#F0B90B]',
  },
  raffle_winner: {
    label: 'Ganador de Lotería Interna',
    shortLabel: 'Ganador lotería',
    textClass: 'text-[#0ECB81]',
  },
};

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
    textClass: 'text-[#F0B90B]',
    dotColor: '#F0B90B',
    description: 'Tu avance fue recibido. El equipo organizador lo está revisando.',
  },
  changes_requested: {
    label: 'Requiere ajustes',
    shortLabel: 'Ajustes',
    textClass: 'text-[#F6465D]',
    dotColor: '#F6465D',
    description: 'Revisa el comentario del equipo, corrige tu entrega y vuelve a enviarla.',
  },
  approved: {
    label: 'Aprobado · Listo para retirar merch',
    shortLabel: 'Aprobado',
    textClass: 'text-[#0ECB81]',
    dotColor: '#0ECB81',
    description: 'Muestra este pase digital o tu código en el stand para retirar tu merch.',
  },
  merch_claimed: {
    label: 'Merch entregada',
    shortLabel: 'Entregada',
    textClass: 'text-[#848E9C]',
    dotColor: '#848E9C',
    description: 'Entrega confirmada en el stand. Gracias por participar y construir hoy.',
  },
};

export function formatAssignedReward(
  awardedItem: MerchItemType,
  shirtSize: ShirtSize,
  fallbackMerchName?: string
): string {
  if (awardedItem === 'polera') {
    return shirtSize ? `Polera (talla ${shirtSize})` : 'Polera';
  }
  if (awardedItem === 'bolsa') {
    return 'Bolsa';
  }
  return fallbackMerchName || 'Merch del evento';
}

export function isSubmissionStandClaimable(submission: Submission): boolean {
  if (submission.status !== 'approved') return false;
  return submission.awardTier !== 'raffle_pool';
}
