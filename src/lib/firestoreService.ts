import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { isEventRaffleEligible } from '@/src/lib/raffleEligibility';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  emailToDocId,
  generatePassCode,
  normalizeGithubSubmissionUrl,
  normalizeGithubUsername,
  normalizeUrlInput,
} from '@/src/lib/utils';
import type {
  AdminMember,
  AttendeeProfile,
  AwardTier,
  CertificateRecord,
  EventInventorySummary,
  EventItem,
  EventStatus,
  MerchItemType,
  RankingEntry,
  ShirtSize,
  StaffRole,
  Submission,
  SubmissionStatus,
} from '@/src/types';
import { VALIDATION } from '@/src/types';

export interface EventFormInput {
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
}

export interface SubmissionFormInput {
  githubUrl: string;
  deployUrl: string;
  screenshotDataUrl?: string;
  feedbackRating: number;
  feedbackText: string;
  notes: string;
  merchPreference?: MerchItemType;
  shirtSize?: ShirtSize;
}

export interface ProfileFormInput {
  headline: string;
  githubUsername: string;
  portfolioUrl: string;
}

export interface ReviewApprovalResult {
  awardTier: AwardTier;
  awardedItem: MerchItemType;
  awardRank: number;
}

export interface RaffleDrawWinner {
  submission: Submission;
  awardedItem: MerchItemType;
}

function mapEventDoc(id: string, data: Record<string, unknown>): EventItem {
  const shirtStock = typeof data.shirtStock === 'number' ? data.shirtStock : 0;
  const bagStock = typeof data.bagStock === 'number' ? data.bagStock : 0;
  const merchStock = typeof data.merchStock === 'number' ? data.merchStock : shirtStock + bagStock;
  const hasExplicitEvidenceFlags =
    typeof data.requireScreenshot === 'boolean' ||
    typeof data.requireGithub === 'boolean' ||
    typeof data.requireDeploy === 'boolean';

  return {
    id,
    slug: String(data.slug ?? id),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    merchName: String(data.merchName ?? ''),
    merchStock,
    shirtStock,
    bagStock,
    speedWinnersCount: typeof data.speedWinnersCount === 'number' ? data.speedWinnersCount : 0,
    raffleEnabled: data.raffleEnabled === true,
    requireScreenshot: hasExplicitEvidenceFlags ? data.requireScreenshot === true : false,
    requireGithub: hasExplicitEvidenceFlags ? data.requireGithub === true : true,
    requireDeploy: hasExplicitEvidenceFlags ? data.requireDeploy === true : true,
    eventDate: String(data.eventDate ?? ''),
    location: String(data.location ?? ''),
    feedbackPrompt: String(data.feedbackPrompt ?? ''),
    status: data.status === 'closed' ? 'closed' : 'active',
    createdBy: String(data.createdBy ?? ''),
    createdAt: (data.createdAt as EventItem['createdAt']) ?? null,
    updatedAt: (data.updatedAt as EventItem['updatedAt']) ?? null,
  };
}

function normalizeMerchItem(value: unknown): MerchItemType {
  return value === 'polera' || value === 'bolsa' ? value : '';
}

function normalizeShirtSize(value: unknown): ShirtSize {
  return value === 'S' || value === 'M' || value === 'L' || value === 'XL' ? value : '';
}

function normalizeAwardTier(value: unknown): AwardTier {
  if (
    value === 'speed_champion' ||
    value === 'raffle_pool' ||
    value === 'raffle_winner' ||
    value === 'none'
  ) {
    return value;
  }
  return 'none';
}

function mapSubmissionDoc(id: string, data: Record<string, unknown>): Submission {
  return {
    id,
    eventId: String(data.eventId ?? ''),
    eventTitle: String(data.eventTitle ?? ''),
    merchName: String(data.merchName ?? ''),
    userId: String(data.userId ?? ''),
    userName: String(data.userName ?? ''),
    userEmail: String(data.userEmail ?? ''),
    userPhoto: String(data.userPhoto ?? ''),
    githubUrl: String(data.githubUrl ?? ''),
    deployUrl: String(data.deployUrl ?? ''),
    screenshotDataUrl: String(data.screenshotDataUrl ?? ''),
    feedbackRating: typeof data.feedbackRating === 'number' ? data.feedbackRating : 5,
    feedbackText: String(data.feedbackText ?? ''),
    notes: String(data.notes ?? ''),
    merchPreference: normalizeMerchItem(data.merchPreference),
    shirtSize: normalizeShirtSize(data.shirtSize),
    awardTier: normalizeAwardTier(data.awardTier),
    awardedItem: normalizeMerchItem(data.awardedItem),
    awardRank: typeof data.awardRank === 'number' ? data.awardRank : 0,
    passCode: String(data.passCode ?? ''),
    status: (data.status as SubmissionStatus) ?? 'pending',
    adminNote: String(data.adminNote ?? ''),
    reviewedBy: String(data.reviewedBy ?? ''),
    createdAt: (data.createdAt as Submission['createdAt']) ?? null,
    updatedAt: (data.updatedAt as Submission['updatedAt']) ?? null,
    reviewedAt: (data.reviewedAt as Submission['reviewedAt']) ?? null,
    claimedAt: (data.claimedAt as Submission['claimedAt']) ?? null,
  };
}

function mapRankingDoc(id: string, data: Record<string, unknown>): RankingEntry {
  const rawEvents = Array.isArray(data.approvedEventIds) ? data.approvedEventIds : [];
  return {
    id,
    userId: String(data.userId ?? id),
    userName: String(data.userName ?? 'Builder'),
    userPhoto: String(data.userPhoto ?? ''),
    approvedCount: typeof data.approvedCount === 'number' ? data.approvedCount : 0,
    claimedCount: typeof data.claimedCount === 'number' ? data.claimedCount : 0,
    approvedEventIds: rawEvents.map((e) => String(e)),
    lastEventTitle: String(data.lastEventTitle ?? ''),
    isPublic: data.isPublic === true,
    lastApprovedAt: (data.lastApprovedAt as RankingEntry['lastApprovedAt']) ?? null,
    updatedAt: (data.updatedAt as RankingEntry['updatedAt']) ?? null,
  };
}

function mapCertificateDoc(id: string, data: Record<string, unknown>): CertificateRecord {
  return {
    passCode: String(data.passCode ?? id),
    eventId: String(data.eventId ?? ''),
    eventTitle: String(data.eventTitle ?? ''),
    participantName: String(data.participantName ?? ''),
    merchName: String(data.merchName ?? ''),
    awardTier: normalizeAwardTier(data.awardTier),
    awardedItem: normalizeMerchItem(data.awardedItem),
    awardRank: typeof data.awardRank === 'number' ? data.awardRank : 0,
    githubUrl: String(data.githubUrl ?? ''),
    eventDate: String(data.eventDate ?? ''),
    location: String(data.location ?? ''),
    isPublic: data.isPublic === true,
    issuedAt: (data.issuedAt as CertificateRecord['issuedAt']) ?? null,
    updatedAt: (data.updatedAt as CertificateRecord['updatedAt']) ?? null,
  };
}

function sortRankings(items: RankingEntry[]): RankingEntry[] {
  return [...items].sort((a, b) => {
    if (b.approvedCount !== a.approvedCount) {
      return b.approvedCount - a.approvedCount;
    }
    if (b.claimedCount !== a.claimedCount) {
      return b.claimedCount - a.claimedCount;
    }
    const aMs = a.lastApprovedAt ? a.lastApprovedAt.toMillis() : Number.MAX_SAFE_INTEGER;
    const bMs = b.lastApprovedAt ? b.lastApprovedAt.toMillis() : Number.MAX_SAFE_INTEGER;
    if (aMs !== bMs) {
      return aMs - bMs;
    }
    return a.userName.localeCompare(b.userName, 'es');
  });
}

function extractUserIdFromSubmissionId(submissionId: string): string | null {
  const sepIndex = submissionId.indexOf('__');
  if (sepIndex === -1) return null;
  const uid = submissionId.slice(sepIndex + 2);
  return uid.length > 0 ? uid : null;
}

function sortByCreatedDesc<T extends { createdAt: { toMillis: () => number } | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs = a.createdAt ? a.createdAt.toMillis() : Date.now();
    const bMs = b.createdAt ? b.createdAt.toMillis() : Date.now();
    return bMs - aMs;
  });
}

// =============================================================================
// Inventory & Speed/Raffle Computation Helpers
// =============================================================================

export function computeEventInventory(
  event: EventItem,
  eventSubmissions: Submission[]
): EventInventorySummary {
  const shirtTotal = Math.max(0, event.shirtStock || 0);
  const bagTotal = Math.max(0, event.bagStock || 0);
  const hasItemizedStock = shirtTotal > 0 || bagTotal > 0;
  const totalStock = hasItemizedStock ? shirtTotal + bagTotal : Math.max(0, event.merchStock || 0);

  let shirtAssigned = 0;
  let bagAssigned = 0;
  let shirtClaimed = 0;
  let bagClaimed = 0;
  let totalAssigned = 0;
  let speedSlotsUsed = 0;
  let rafflePoolCount = 0;
  let raffleWinnersCount = 0;
  const sizeDemand: Record<'S' | 'M' | 'L' | 'XL', number> = { S: 0, M: 0, L: 0, XL: 0 };

  for (const s of eventSubmissions) {
    if (s.status !== 'approved' && s.status !== 'merch_claimed') continue;

    if (s.awardTier === 'raffle_pool') {
      rafflePoolCount += 1;
      if (s.merchPreference === 'polera' && s.shirtSize) {
        sizeDemand[s.shirtSize] += 1;
      }
      continue;
    }

    totalAssigned += 1;
    if (s.awardTier === 'speed_champion') speedSlotsUsed += 1;
    if (s.awardTier === 'raffle_winner') raffleWinnersCount += 1;

    if (s.awardedItem === 'polera') {
      shirtAssigned += 1;
      if (s.status === 'merch_claimed') shirtClaimed += 1;
      if (s.shirtSize) sizeDemand[s.shirtSize] += 1;
    } else if (s.awardedItem === 'bolsa') {
      bagAssigned += 1;
      if (s.status === 'merch_claimed') bagClaimed += 1;
    }
  }

  const shirtRemaining = Math.max(0, shirtTotal - shirtAssigned);
  const bagRemaining = Math.max(0, bagTotal - bagAssigned);
  const totalRemaining = hasItemizedStock
    ? shirtRemaining + bagRemaining
    : totalStock > 0
      ? Math.max(0, totalStock - totalAssigned)
      : 0;

  const speedSlotsTotal = Math.max(0, event.speedWinnersCount || 0);
  const speedSlotsRemaining = Math.max(0, speedSlotsTotal - speedSlotsUsed);

  return {
    hasItemizedStock,
    shirtTotal,
    bagTotal,
    totalStock,
    shirtAssigned,
    bagAssigned,
    shirtClaimed,
    bagClaimed,
    shirtRemaining,
    bagRemaining,
    totalAssigned,
    totalRemaining,
    speedSlotsTotal,
    speedSlotsUsed,
    speedSlotsRemaining,
    rafflePoolCount,
    raffleWinnersCount,
    sizeDemand,
  };
}

function pickAvailableItem(
  preference: MerchItemType,
  shirtRemaining: number,
  bagRemaining: number
): MerchItemType {
  if (preference === 'polera' && shirtRemaining > 0) return 'polera';
  if (preference === 'bolsa' && bagRemaining > 0) return 'bolsa';
  if (shirtRemaining > 0) return 'polera';
  if (bagRemaining > 0) return 'bolsa';
  return '';
}

// =============================================================================
// Validation Helpers (Synchronized with firebase-blueprint.json & firestore.rules)
// =============================================================================

export function validateEventInput(input: EventFormInput): string | null {
  const slug = input.slug.trim().toLowerCase();
  if (
    slug.length < VALIDATION.SLUG_MIN ||
    slug.length > VALIDATION.SLUG_MAX ||
    !VALIDATION.SLUG_PATTERN.test(slug)
  ) {
    return 'El identificador (slug) debe tener entre 3 y 64 caracteres (solo minúsculas, números y guiones).';
  }
  const title = input.title.trim();
  if (title.length < VALIDATION.EVENT_TITLE_MIN || title.length > VALIDATION.EVENT_TITLE_MAX) {
    return `El título debe tener entre ${VALIDATION.EVENT_TITLE_MIN} y ${VALIDATION.EVENT_TITLE_MAX} caracteres.`;
  }
  const desc = input.description.trim();
  if (desc.length < VALIDATION.EVENT_DESC_MIN || desc.length > VALIDATION.EVENT_DESC_MAX) {
    return `La descripción de la tarea debe tener entre ${VALIDATION.EVENT_DESC_MIN} y ${VALIDATION.EVENT_DESC_MAX} caracteres.`;
  }
  const merch = input.merchName.trim();
  if (merch.length < VALIDATION.MERCH_NAME_MIN || merch.length > VALIDATION.MERCH_NAME_MAX) {
    return `El nombre de la merch debe tener entre ${VALIDATION.MERCH_NAME_MIN} y ${VALIDATION.MERCH_NAME_MAX} caracteres.`;
  }
  const stock = Number.isFinite(input.merchStock) ? Math.floor(input.merchStock) : 0;
  if (stock < 0 || stock > VALIDATION.MERCH_STOCK_MAX) {
    return 'El cupo de merch debe estar entre 0 (sin límite) y 100.000.';
  }
  if (!input.requireScreenshot && !input.requireGithub && !input.requireDeploy) {
    return 'Activa al menos un tipo de evidencia requerida (pantallazo, enlace de GitHub o deploy).';
  }
  return null;
}

export function validateSubmissionInput(
  input: SubmissionFormInput,
  event?: Pick<EventItem, 'requireScreenshot' | 'requireGithub' | 'requireDeploy'> | null
): string | null {
  const requireScreenshot = event ? event.requireScreenshot : false;
  const requireGithub = event ? event.requireGithub : false;
  const requireDeploy = event ? event.requireDeploy : false;

  const githubUrl = normalizeGithubSubmissionUrl(input.githubUrl);
  const deployUrl = normalizeUrlInput(input.deployUrl);
  const screenshotDataUrl = (input.screenshotDataUrl ?? '').trim();

  if (requireScreenshot && !screenshotDataUrl) {
    return 'Adjunta el pantallazo (captura de pantalla) solicitado por el organizador.';
  }
  if (screenshotDataUrl) {
    if (
      screenshotDataUrl.length > VALIDATION.SCREENSHOT_DATA_URL_MAX ||
      !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(screenshotDataUrl)
    ) {
      return 'La imagen adjunta no tiene un formato válido o supera el tamaño máximo permitido.';
    }
  }

  if (requireGithub && !githubUrl) {
    return 'Ingresa tu usuario de GitHub o un enlace a tu perfil o repositorio.';
  }
  if (githubUrl) {
    if (
      githubUrl.length < VALIDATION.GITHUB_URL_MIN ||
      githubUrl.length > VALIDATION.GITHUB_URL_MAX ||
      !VALIDATION.GITHUB_URL_PATTERN.test(githubUrl)
    ) {
      return 'Usa un usuario de GitHub válido (ej. @octocat) o un enlace de github.com.';
    }
  }

  if (requireDeploy && !deployUrl) {
    return 'Ingresa una URL pública de despliegue (Vercel, Netlify o demo).';
  }
  if (deployUrl) {
    if (
      deployUrl.length < VALIDATION.DEPLOY_URL_MIN ||
      deployUrl.length > VALIDATION.DEPLOY_URL_MAX ||
      !VALIDATION.DEPLOY_URL_PATTERN.test(deployUrl)
    ) {
      return 'Ingresa una URL pública válida de despliegue (ej. https://mi-app.vercel.app).';
    }
  }

  if (!githubUrl && !deployUrl && !screenshotDataUrl) {
    return 'Debes adjuntar al menos un pantallazo, enlace de GitHub o enlace de deploy.';
  }

  if (!Number.isInteger(input.feedbackRating) || input.feedbackRating < 1 || input.feedbackRating > 5) {
    return 'Selecciona una calificación del 1 al 5 para la jornada.';
  }
  const feedback = input.feedbackText.trim();
  if (feedback.length < VALIDATION.FEEDBACK_TEXT_MIN || feedback.length > VALIDATION.FEEDBACK_TEXT_MAX) {
    return `El feedback de la jornada debe tener al menos ${VALIDATION.FEEDBACK_TEXT_MIN} caracteres (máx. ${VALIDATION.FEEDBACK_TEXT_MAX}).`;
  }
  if (input.notes.trim().length > VALIDATION.NOTES_MAX) {
    return `Las notas adicionales no pueden superar los ${VALIDATION.NOTES_MAX} caracteres.`;
  }
  return null;
}

// =============================================================================
// Events Subscriptions & Mutations
// =============================================================================

export function subscribeEventBySlug(
  slug: string,
  onData: (event: EventItem | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `events/${slug}`;
  return onSnapshot(
    doc(db, 'events', slug),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapEventDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeActiveEvents(
  onData: (events: EventItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'events';
  const q = query(collection(db, 'events'), where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapEventDoc(d.id, d.data() as Record<string, unknown>));
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeAllEvents(
  onData: (events: EventItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'events';
  return onSnapshot(
    collection(db, 'events'),
    (snap) => {
      const items = snap.docs.map((d) => mapEventDoc(d.id, d.data() as Record<string, unknown>));
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createEvent(input: EventFormInput): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Debes iniciar sesión para crear un evento.');

  const slug = input.slug.trim().toLowerCase().slice(0, VALIDATION.SLUG_MAX);
  const validationError = validateEventInput({ ...input, slug });
  if (validationError) throw new Error(validationError);

  const shirtStock = Math.max(0, Math.min(VALIDATION.ITEM_STOCK_MAX, Math.floor(input.shirtStock || 0)));
  const bagStock = Math.max(0, Math.min(VALIDATION.ITEM_STOCK_MAX, Math.floor(input.bagStock || 0)));
  const computedTotal = shirtStock + bagStock > 0 ? shirtStock + bagStock : Math.max(0, Math.min(VALIDATION.MERCH_STOCK_MAX, Math.floor(input.merchStock || 0)));
  const speedWinnersCount = Math.max(
    0,
    Math.min(VALIDATION.SPEED_WINNERS_MAX, Math.floor(input.speedWinnersCount || 0))
  );

  const path = `events/${slug}`;
  const ref = doc(db, 'events', slug);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      throw new Error(`Ya existe un evento con el identificador "${slug}". Elige otro slug.`);
    }

    await setDoc(ref, {
      slug,
      title: input.title.trim().slice(0, VALIDATION.EVENT_TITLE_MAX),
      description: input.description.trim().slice(0, VALIDATION.EVENT_DESC_MAX),
      merchName: input.merchName.trim().slice(0, VALIDATION.MERCH_NAME_MAX),
      merchStock: computedTotal,
      shirtStock,
      bagStock,
      speedWinnersCount,
      raffleEnabled: Boolean(input.raffleEnabled),
      requireScreenshot: Boolean(input.requireScreenshot),
      requireGithub: Boolean(input.requireGithub),
      requireDeploy: Boolean(input.requireDeploy),
      eventDate: input.eventDate.trim().slice(0, VALIDATION.EVENT_DATE_MAX),
      location: input.location.trim().slice(0, VALIDATION.LOCATION_MAX),
      feedbackPrompt: input.feedbackPrompt.trim().slice(0, VALIDATION.FEEDBACK_PROMPT_MAX),
      status: input.status,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return slug;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Ya existe un evento')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvent(
  slug: string,
  input: Omit<EventFormInput, 'slug'>
): Promise<void> {
  const validationError = validateEventInput({ ...input, slug });
  if (validationError) throw new Error(validationError);

  const shirtStock = Math.max(0, Math.min(VALIDATION.ITEM_STOCK_MAX, Math.floor(input.shirtStock || 0)));
  const bagStock = Math.max(0, Math.min(VALIDATION.ITEM_STOCK_MAX, Math.floor(input.bagStock || 0)));
  const computedTotal = shirtStock + bagStock > 0 ? shirtStock + bagStock : Math.max(0, Math.min(VALIDATION.MERCH_STOCK_MAX, Math.floor(input.merchStock || 0)));
  const speedWinnersCount = Math.max(
    0,
    Math.min(VALIDATION.SPEED_WINNERS_MAX, Math.floor(input.speedWinnersCount || 0))
  );

  const path = `events/${slug}`;
  try {
    await updateDoc(doc(db, 'events', slug), {
      title: input.title.trim().slice(0, VALIDATION.EVENT_TITLE_MAX),
      description: input.description.trim().slice(0, VALIDATION.EVENT_DESC_MAX),
      merchName: input.merchName.trim().slice(0, VALIDATION.MERCH_NAME_MAX),
      merchStock: computedTotal,
      shirtStock,
      bagStock,
      speedWinnersCount,
      raffleEnabled: Boolean(input.raffleEnabled),
      requireScreenshot: Boolean(input.requireScreenshot),
      requireGithub: Boolean(input.requireGithub),
      requireDeploy: Boolean(input.requireDeploy),
      eventDate: input.eventDate.trim().slice(0, VALIDATION.EVENT_DATE_MAX),
      location: input.location.trim().slice(0, VALIDATION.LOCATION_MAX),
      feedbackPrompt: input.feedbackPrompt.trim().slice(0, VALIDATION.FEEDBACK_PROMPT_MAX),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleEventStatus(slug: string, nextStatus: EventStatus): Promise<void> {
  const path = `events/${slug}`;
  try {
    await updateDoc(doc(db, 'events', slug), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvent(slug: string): Promise<void> {
  const path = `events/${slug}`;
  try {
    await deleteDoc(doc(db, 'events', slug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Submissions Subscriptions & Mutations
// =============================================================================

export function subscribeOwnSubmissionForEvent(
  eventId: string,
  userId: string,
  onData: (submission: Submission | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const submissionId = `${eventId}__${userId}`;
  const path = `submissions/${submissionId}`;
  return onSnapshot(
    doc(db, 'submissions', submissionId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapSubmissionDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeUserSubmissions(
  userId: string,
  onData: (submissions: Submission[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'submissions';
  const q = query(collection(db, 'submissions'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeEventSubmissions(
  eventId: string,
  onData: (submissions: Submission[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'submissions';
  const q = query(collection(db, 'submissions'), where('eventId', '==', eventId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeAllSubmissions(
  onData: (submissions: Submission[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'submissions';
  return onSnapshot(
    collection(db, 'submissions'),
    (snap) => {
      const items = snap.docs.map((d) =>
        mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function submitProofOfWork(
  event: EventItem,
  input: SubmissionFormInput
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Debes iniciar sesión con Google para enviar tu avance.');
  }

  const merchPreference = normalizeMerchItem(input.merchPreference);
  const shirtSize: ShirtSize = merchPreference === 'polera' ? normalizeShirtSize(input.shirtSize) : '';

  const normalizedInput: SubmissionFormInput = {
    githubUrl: normalizeGithubSubmissionUrl(input.githubUrl).slice(0, VALIDATION.GITHUB_URL_MAX),
    deployUrl: normalizeUrlInput(input.deployUrl).slice(0, VALIDATION.DEPLOY_URL_MAX),
    screenshotDataUrl: (input.screenshotDataUrl ?? '').trim(),
    feedbackRating: Math.max(1, Math.min(5, Math.round(input.feedbackRating))),
    feedbackText: input.feedbackText.trim().slice(0, VALIDATION.FEEDBACK_TEXT_MAX),
    notes: input.notes.trim().slice(0, VALIDATION.NOTES_MAX),
    merchPreference,
    shirtSize,
  };

  const validationError = validateSubmissionInput(normalizedInput, event);
  if (validationError) throw new Error(validationError);

  const submissionId = `${event.slug}__${user.uid}`;
  const path = `submissions/${submissionId}`;
  const passCode = generatePassCode();

  try {
    await setDoc(doc(db, 'submissions', submissionId), {
      eventId: event.slug,
      eventTitle: event.title.slice(0, VALIDATION.EVENT_TITLE_MAX),
      merchName: event.merchName.slice(0, VALIDATION.MERCH_NAME_MAX),
      userId: user.uid,
      userName: (user.displayName || user.email.split('@')[0] || 'Builder').slice(
        0,
        VALIDATION.USER_NAME_MAX
      ),
      userEmail: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      userPhoto: (user.photoURL || '').slice(0, VALIDATION.USER_PHOTO_MAX),
      githubUrl: normalizedInput.githubUrl,
      deployUrl: normalizedInput.deployUrl,
      screenshotDataUrl: normalizedInput.screenshotDataUrl ?? '',
      feedbackRating: normalizedInput.feedbackRating,
      feedbackText: normalizedInput.feedbackText,
      notes: normalizedInput.notes,
      merchPreference,
      shirtSize,
      awardTier: 'none',
      awardedItem: '',
      awardRank: 0,
      passCode,
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedAt: null,
      claimedAt: null,
    });
    return passCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resubmitProofOfWork(
  submissionId: string,
  input: SubmissionFormInput,
  event?: EventItem | null
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Debes iniciar sesión con Google para actualizar tu avance.');
  }

  const merchPreference = normalizeMerchItem(input.merchPreference);
  const shirtSize: ShirtSize = merchPreference === 'polera' ? normalizeShirtSize(input.shirtSize) : '';

  const normalizedInput: SubmissionFormInput = {
    githubUrl: normalizeGithubSubmissionUrl(input.githubUrl).slice(0, VALIDATION.GITHUB_URL_MAX),
    deployUrl: normalizeUrlInput(input.deployUrl).slice(0, VALIDATION.DEPLOY_URL_MAX),
    screenshotDataUrl: (input.screenshotDataUrl ?? '').trim(),
    feedbackRating: Math.max(1, Math.min(5, Math.round(input.feedbackRating))),
    feedbackText: input.feedbackText.trim().slice(0, VALIDATION.FEEDBACK_TEXT_MAX),
    notes: input.notes.trim().slice(0, VALIDATION.NOTES_MAX),
    merchPreference,
    shirtSize,
  };

  const validationError = validateSubmissionInput(normalizedInput, event);
  if (validationError) throw new Error(validationError);

  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      userName: (user.displayName || user.email.split('@')[0] || 'Builder').slice(
        0,
        VALIDATION.USER_NAME_MAX
      ),
      userPhoto: (user.photoURL || '').slice(0, VALIDATION.USER_PHOTO_MAX),
      githubUrl: normalizedInput.githubUrl,
      deployUrl: normalizedInput.deployUrl,
      screenshotDataUrl: normalizedInput.screenshotDataUrl ?? '',
      feedbackRating: normalizedInput.feedbackRating,
      feedbackText: normalizedInput.feedbackText,
      notes: normalizedInput.notes,
      merchPreference,
      shirtSize,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function upsertPublicCertificate(
  sub: Submission,
  event: EventItem | null,
  awardTier: AwardTier,
  awardedItem: MerchItemType,
  awardRank: number
): Promise<void> {
  if (!sub.passCode || !VALIDATION.PASS_CODE_PATTERN.test(sub.passCode)) return;
  const certRef = doc(db, 'certificates', sub.passCode);
  try {
    const existingSnap = await getDoc(certRef);
    const existingIssuedAt = existingSnap.exists()
      ? (existingSnap.data().issuedAt as CertificateRecord['issuedAt'])
      : null;

    await setDoc(certRef, {
      passCode: sub.passCode,
      eventId: sub.eventId,
      eventTitle: (event?.title || sub.eventTitle || sub.eventId).slice(0, VALIDATION.EVENT_TITLE_MAX),
      participantName: (sub.userName || 'Participante').slice(0, VALIDATION.USER_NAME_MAX),
      merchName: (event?.merchName || sub.merchName || 'Merch').slice(0, VALIDATION.MERCH_NAME_MAX),
      awardTier,
      awardedItem,
      awardRank: Math.max(0, Math.floor(awardRank)),
      githubUrl: (sub.githubUrl || '').slice(0, VALIDATION.GITHUB_URL_MAX),
      eventDate: (event?.eventDate || '').slice(0, VALIDATION.EVENT_DATE_MAX),
      location: (event?.location || '').slice(0, VALIDATION.LOCATION_MAX),
      isPublic: true,
      issuedAt: existingIssuedAt ?? sub.reviewedAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking certificate ledger sync so primary approval never fails silently
  }
}

async function removePublicCertificate(passCode: string): Promise<void> {
  if (!passCode || !VALIDATION.PASS_CODE_PATTERN.test(passCode)) return;
  try {
    const certRef = doc(db, 'certificates', passCode);
    const snap = await getDoc(certRef);
    if (snap.exists()) {
      await deleteDoc(certRef);
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function reviewSubmission(
  submissionId: string,
  nextStatus: 'pending' | 'approved' | 'changes_requested',
  adminNote: string,
  options?: {
    event?: EventItem | null;
    eventSubmissions?: Submission[];
    overrideAwardTier?: AwardTier;
    overrideAwardedItem?: MerchItemType;
  }
): Promise<ReviewApprovalResult> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    const subRef = doc(db, 'submissions', submissionId);
    const subSnap = await getDoc(subRef);
    if (!subSnap.exists()) {
      throw new Error('La entrega ya no existe.');
    }
    const currentSub = mapSubmissionDoc(subSnap.id, subSnap.data() as Record<string, unknown>);

    let eventObj = options?.event ?? null;
    if (!eventObj && currentSub.eventId) {
      const evSnap = await getDoc(doc(db, 'events', currentSub.eventId));
      if (evSnap.exists()) {
        eventObj = mapEventDoc(evSnap.id, evSnap.data() as Record<string, unknown>);
      }
    }

    let awardTier: AwardTier = 'none';
    let awardedItem: MerchItemType = '';
    let awardRank = 0;

    if (nextStatus === 'approved') {
      let siblingSubs = options?.eventSubmissions;
      if (!siblingSubs && currentSub.eventId) {
        const siblingsSnap = await getDocs(
          query(collection(db, 'submissions'), where('eventId', '==', currentSub.eventId))
        );
        siblingSubs = siblingsSnap.docs.map((d) =>
          mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
        );
      }

      const otherSubs = (siblingSubs ?? []).filter((s) => s.id !== currentSub.id);
      const maxExistingRank = otherSubs.reduce((acc, s) => {
        if (s.status === 'approved' || s.status === 'merch_claimed') {
          return Math.max(acc, s.awardRank || 0);
        }
        return acc;
      }, 0);

      awardRank = currentSub.awardRank > 0 ? currentSub.awardRank : maxExistingRank + 1;

      if (eventObj) {
        const inv = computeEventInventory(eventObj, otherSubs);

        if (options?.overrideAwardTier) {
          awardTier = options.overrideAwardTier;
        } else if (
          currentSub.awardTier === 'speed_champion' ||
          currentSub.awardTier === 'raffle_winner'
        ) {
          awardTier = currentSub.awardTier;
        } else if (eventObj.raffleEnabled) {
          if (
            inv.speedSlotsRemaining > 0 &&
            (!inv.hasItemizedStock || inv.totalRemaining > 0)
          ) {
            awardTier = 'speed_champion';
          } else {
            awardTier = 'raffle_pool';
          }
        } else if (inv.totalStock > 0 && inv.totalRemaining <= 0) {
          // Even when raffle mode is off, participants who finish after direct merch runs out
          // automatically enter the waiting list ('en espera')
          awardTier = 'raffle_pool';
        } else {
          awardTier = 'none';
        }

        if (options?.overrideAwardedItem !== undefined) {
          awardedItem = options.overrideAwardedItem;
        } else if (awardTier === 'raffle_pool') {
          awardedItem = '';
        } else if (currentSub.awardedItem) {
          awardedItem = currentSub.awardedItem;
        } else if (inv.hasItemizedStock) {
          awardedItem = pickAvailableItem(
            currentSub.merchPreference,
            inv.shirtRemaining,
            inv.bagRemaining
          );
        } else {
          awardedItem = currentSub.merchPreference;
        }
      } else {
        awardTier = options?.overrideAwardTier ?? currentSub.awardTier;
        awardedItem = options?.overrideAwardedItem ?? currentSub.awardedItem;
      }
    }

    await updateDoc(subRef, {
      status: nextStatus,
      adminNote: adminNote.trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      awardTier,
      awardedItem,
      awardRank,
    });

    if (nextStatus === 'approved') {
      await upsertPublicCertificate(currentSub, eventObj, awardTier, awardedItem, awardRank);
    } else {
      await removePublicCertificate(currentSub.passCode);
    }

    const targetUserId = extractUserIdFromSubmissionId(submissionId);
    if (targetUserId) {
      await recomputeUserRanking(targetUserId, nextStatus !== 'approved');
    }

    return { awardTier, awardedItem, awardRank };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSubmissionAward(
  submissionId: string,
  patch: {
    awardTier: AwardTier;
    awardedItem: MerchItemType;
    adminNote?: string;
    event?: EventItem | null;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    const subRef = doc(db, 'submissions', submissionId);
    const snap = await getDoc(subRef);
    if (!snap.exists()) throw new Error('Entrega no encontrada.');
    const sub = mapSubmissionDoc(snap.id, snap.data() as Record<string, unknown>);

    await updateDoc(subRef, {
      status: sub.status === 'merch_claimed' ? 'merch_claimed' : 'approved',
      adminNote: (patch.adminNote ?? sub.adminNote).trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      awardTier: patch.awardTier,
      awardedItem: patch.awardedItem,
      awardRank: sub.awardRank,
    });

    await upsertPublicCertificate(
      sub,
      patch.event ?? null,
      patch.awardTier,
      patch.awardedItem,
      sub.awardRank
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function pickUnbiasedRandomIndex(length: number): number {
  if (length <= 1) return 0;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % length;
  }
  return Math.floor(Math.random() * length);
}

/**
 * Automatically builds the waiting list ('en espera') of participants who finished the challenge
 * (status === 'approved') but did not receive direct merch.
 */
/** Refresh the selected event before drawing. Never use cached or other-event submissions. */
export async function loadRaffleEventSubmissions(event: Pick<EventItem, 'slug'>): Promise<Submission[]> {
  const snapshot = await getDocsFromServer(
    query(collection(db, 'submissions'), where('eventId', '==', event.slug))
  );
  return snapshot.docs.map((d) => mapSubmissionDoc(d.id, d.data()));
}

export function getWaitlistParticipants(
  event: Pick<EventItem, 'slug'>,
  eventSubmissions: Submission[]
): Submission[] {
  return eventSubmissions
    .filter((s) => isEventRaffleEligible(s, event.slug))
    .sort((a, b) => {
      const rankA = a.awardRank > 0 ? a.awardRank : Number.MAX_SAFE_INTEGER;
      const rankB = b.awardRank > 0 ? b.awardRank : Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      const timeA = a.reviewedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
      const timeB = b.reviewedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
      return timeA - timeB;
    });
}

/**
 * Selects 1 random "Ganador Extra" from the automatic waitlist ('en espera').
 * Works both when stock remains AND when nominal stock is already 0 (extra/bonus merch).
 */
export async function selectExtraWinner(
  event: EventItem,
  eventSubmissions: Submission[],
  preferredItemOverride?: MerchItemType
): Promise<RaffleDrawWinner | null> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión de organizador requerida.');

  const waitlist = getWaitlistParticipants(event, eventSubmissions);
  if (waitlist.length === 0) return null;

  const chosen = waitlist[pickUnbiasedRandomIndex(waitlist.length)];
  const inv = computeEventInventory(event, eventSubmissions);

  let awardedItem: MerchItemType = '';
  if (preferredItemOverride !== undefined) {
    awardedItem = preferredItemOverride;
  } else if (inv.hasItemizedStock && inv.totalRemaining > 0) {
    awardedItem = pickAvailableItem(
      chosen.merchPreference,
      inv.shirtRemaining,
      inv.bagRemaining
    );
  } else {
    // Extra/bonus winner when nominal stock is exhausted: honor preference or general event merch
    awardedItem = chosen.merchPreference;
  }

  const path = `submissions/${chosen.id}`;
  try {
    await updateDoc(doc(db, 'submissions', chosen.id), {
      status: 'approved',
      adminNote: chosen.adminNote,
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      awardTier: 'raffle_winner',
      awardedItem,
      awardRank: chosen.awardRank,
    });

    await upsertPublicCertificate(chosen, event, 'raffle_winner', awardedItem, chosen.awardRank);
    return { submission: chosen, awardedItem };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function drawRaffleWinners(
  event: EventItem,
  eventSubmissions: Submission[],
  count: number
): Promise<RaffleDrawWinner[]> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const inv = computeEventInventory(event, eventSubmissions);
  const pool = getWaitlistParticipants(event, eventSubmissions);

  if (pool.length === 0) return [];

  let shirtLeft = inv.hasItemizedStock ? inv.shirtRemaining : 0;
  let bagLeft = inv.hasItemizedStock ? inv.bagRemaining : 0;
  const maxAwards = inv.hasItemizedStock
    ? Math.min(count, pool.length, shirtLeft + bagLeft)
    : inv.totalStock > 0
      ? Math.min(count, pool.length, inv.totalRemaining)
      : Math.min(count, pool.length);

  if (maxAwards <= 0) return [];

  // Fisher-Yates unbiased shuffle using cryptographic randomness
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = pickUnbiasedRandomIndex(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const chosen = shuffled.slice(0, maxAwards);
  const winners: RaffleDrawWinner[] = [];

  for (const sub of chosen) {
    let awardedItem: MerchItemType = '';
    if (inv.hasItemizedStock) {
      awardedItem = pickAvailableItem(sub.merchPreference, shirtLeft, bagLeft);
      if (awardedItem === 'polera') shirtLeft = Math.max(0, shirtLeft - 1);
      else if (awardedItem === 'bolsa') bagLeft = Math.max(0, bagLeft - 1);
    } else {
      awardedItem = sub.merchPreference;
    }

    const subRef = doc(db, 'submissions', sub.id);
    await updateDoc(subRef, {
      status: 'approved',
      adminNote: sub.adminNote,
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      awardTier: 'raffle_winner',
      awardedItem,
      awardRank: sub.awardRank,
    });

    await upsertPublicCertificate(sub, event, 'raffle_winner', awardedItem, sub.awardRank);
    winners.push({ submission: sub, awardedItem });
  }

  return winners;
}

export async function revokeRaffleWinner(
  submissionId: string,
  event?: EventItem | null
): Promise<void> {
  await updateSubmissionAward(submissionId, {
    awardTier: 'raffle_pool',
    awardedItem: '',
    event,
  });
}

export async function confirmMerchDelivery(
  submissionId: string,
  adminNote?: string,
  awardedItemOverride?: MerchItemType
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status: 'merch_claimed',
      adminNote: (adminNote ?? '').trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      claimedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (awardedItemOverride !== undefined) {
      updatePayload.awardedItem = awardedItemOverride;
    }
    await updateDoc(doc(db, 'submissions', submissionId), updatePayload);
    const targetUserId = extractUserIdFromSubmissionId(submissionId);
    if (targetUserId) {
      await recomputeUserRanking(targetUserId, true);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function undoMerchDelivery(
  submissionId: string,
  adminNote?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      status: 'approved',
      adminNote: (adminNote ?? '').trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      claimedAt: null,
      updatedAt: serverTimestamp(),
    });
    const targetUserId = extractUserIdFromSubmissionId(submissionId);
    if (targetUserId) {
      await recomputeUserRanking(targetUserId, true);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =============================================================================
// Public Certificate Verification
// =============================================================================

export async function getPublicCertificateByPassCode(
  rawPassCode: string
): Promise<CertificateRecord | null> {
  const clean = rawPassCode.trim().toUpperCase();
  if (!VALIDATION.PASS_CODE_PATTERN.test(clean)) {
    return null;
  }
  const path = `certificates/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'certificates', clean));
    if (!snap.exists()) return null;
    return mapCertificateDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// =============================================================================
// Public Leaderboard / Rankings Subscriptions & Admin Sync
// =============================================================================

export function subscribeRankings(
  onData: (entries: RankingEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'rankings';
  const q = query(collection(db, 'rankings'), where('isPublic', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapRankingDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(sortRankings(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

function buildRankingPayloadFromSubmissions(
  userId: string,
  userSubmissions: Submission[]
): {
  userId: string;
  userName: string;
  userPhoto: string;
  approvedCount: number;
  claimedCount: number;
  approvedEventIds: string[];
  lastEventTitle: string;
  isPublic: true;
} | null {
  const approvedSubs = userSubmissions.filter(
    (s) => s.status === 'approved' || s.status === 'merch_claimed'
  );
  if (approvedSubs.length === 0) return null;

  const sortedRecent = [...approvedSubs].sort((a, b) => {
    const aMs = (a.reviewedAt ?? a.updatedAt ?? a.createdAt)?.toMillis() ?? 0;
    const bMs = (b.reviewedAt ?? b.updatedAt ?? b.createdAt)?.toMillis() ?? 0;
    return bMs - aMs;
  });

  const latest = sortedRecent[0];
  const approvedEventIds = Array.from(
    new Set(
      sortedRecent
        .map((s) => s.eventId.trim().toLowerCase())
        .filter((slug) => VALIDATION.SLUG_PATTERN.test(slug))
    )
  ).slice(0, VALIDATION.RANKING_MAX_EVENTS);

  if (approvedEventIds.length === 0) return null;

  const approvedCount = Math.min(VALIDATION.RANKING_MAX_COUNT, approvedSubs.length);
  const claimedCount = Math.min(
    approvedCount,
    approvedSubs.filter((s) => s.status === 'merch_claimed').length
  );

  const safeName = (latest.userName || 'Builder').trim().slice(0, VALIDATION.USER_NAME_MAX) || 'Builder';
  const safePhoto = (latest.userPhoto || '').trim().slice(0, VALIDATION.USER_PHOTO_MAX);
  const safeEventTitle =
    (latest.eventTitle || latest.eventId || 'Evento').trim().slice(0, VALIDATION.EVENT_TITLE_MAX) ||
    'Evento';

  return {
    userId,
    userName: safeName,
    userPhoto: safePhoto,
    approvedCount,
    claimedCount,
    approvedEventIds,
    lastEventTitle: safeEventTitle,
    isPublic: true,
  };
}

export async function recomputeUserRanking(
  userId: string,
  preserveLastApprovedAt = false
): Promise<void> {
  const rankingPath = `rankings/${userId}`;
  try {
    const subsSnap = await getDocs(
      query(collection(db, 'submissions'), where('userId', '==', userId))
    );
    const userSubs = subsSnap.docs.map((d) =>
      mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
    );
    const payload = buildRankingPayloadFromSubmissions(userId, userSubs);
    const rankingRef = doc(db, 'rankings', userId);
    const existingSnap = await getDoc(rankingRef);

    if (!payload) {
      if (existingSnap.exists()) {
        await deleteDoc(rankingRef);
      }
      return;
    }

    const existingLastApprovedAt = existingSnap.exists()
      ? (existingSnap.data().lastApprovedAt as RankingEntry['lastApprovedAt'])
      : null;

    await setDoc(rankingRef, {
      ...payload,
      lastApprovedAt:
        preserveLastApprovedAt && existingLastApprovedAt
          ? existingLastApprovedAt
          : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rankingPath);
  }
}

export async function syncRankingsFromSubmissions(allSubmissions: Submission[]): Promise<void> {
  try {
    const byUser = new Map<string, Submission[]>();
    for (const sub of allSubmissions) {
      if (!sub.userId) continue;
      const list = byUser.get(sub.userId);
      if (list) list.push(sub);
      else byUser.set(sub.userId, [sub]);
    }

    const existingSnap = await getDocs(collection(db, 'rankings'));
    const existingByUser = new Map<string, RankingEntry>();
    for (const d of existingSnap.docs) {
      existingByUser.set(d.id, mapRankingDoc(d.id, d.data() as Record<string, unknown>));
    }

    const tasks: Promise<void>[] = [];

    for (const [userId, subs] of byUser.entries()) {
      const payload = buildRankingPayloadFromSubmissions(userId, subs);
      const current = existingByUser.get(userId);

      if (!payload) {
        if (current) {
          tasks.push(deleteDoc(doc(db, 'rankings', userId)));
        }
        continue;
      }

      const sameEvents =
        current !== undefined &&
        current.approvedEventIds.length === payload.approvedEventIds.length &&
        current.approvedEventIds.every((id, idx) => id === payload.approvedEventIds[idx]);

      const isUpToDate =
        current !== undefined &&
        current.approvedCount === payload.approvedCount &&
        current.claimedCount === payload.claimedCount &&
        current.userName === payload.userName &&
        current.userPhoto === payload.userPhoto &&
        current.lastEventTitle === payload.lastEventTitle &&
        sameEvents;

      if (!isUpToDate) {
        tasks.push(
          setDoc(doc(db, 'rankings', userId), {
            ...payload,
            lastApprovedAt: current?.lastApprovedAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const existingUid of existingByUser.keys()) {
      if (!byUser.has(existingUid)) {
        tasks.push(deleteDoc(doc(db, 'rankings', existingUid)));
      }
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'rankings');
  }
}

// =============================================================================
// Admins Management
// =============================================================================

export function subscribeAdmins(
  onData: (admins: AdminMember[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'admins';
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      const items: AdminMember[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const role: StaffRole = data.role === 'host' ? 'host' : 'admin';
        const assignedEventIds = Array.isArray(data.assignedEventIds)
          ? data.assignedEventIds.filter((s): s is string => typeof s === 'string' && s.length > 0)
          : [];
        return {
          id: d.id,
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
          role,
          assignedEventIds,
          addedBy: String(data.addedBy ?? ''),
          addedByEmail: String(data.addedByEmail ?? ''),
          createdAt: (data.createdAt as AdminMember['createdAt']) ?? null,
        };
      });
      onData(sortByCreatedDesc(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function addAdminMember(
  emailInput: string,
  displayNameInput: string,
  role: StaffRole = 'host',
  assignedEventIds: string[] = []
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const email = emailInput.trim().toLowerCase();
  if (
    email.length < VALIDATION.EMAIL_MIN ||
    email.length > VALIDATION.EMAIL_MAX ||
    !VALIDATION.EMAIL_PATTERN.test(email)
  ) {
    throw new Error('Ingresa un correo electrónico válido.');
  }

  const sanitizedAssigned =
    role === 'host'
      ? Array.from(
          new Set(
            assignedEventIds
              .map((s) => s.trim().toLowerCase())
              .filter((s) => VALIDATION.SLUG_PATTERN.test(s))
          )
        ).slice(0, 20)
      : [];

  const adminId = emailToDocId(email);
  const path = `admins/${adminId}`;
  try {
    await setDoc(doc(db, 'admins', adminId), {
      email,
      displayName: displayNameInput.trim().slice(0, VALIDATION.USER_NAME_MAX),
      role,
      assignedEventIds: sanitizedAssigned,
      addedBy: user.uid,
      addedByEmail: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminMemberRole(
  adminId: string,
  patch: {
    role: StaffRole;
    displayName?: string;
    assignedEventIds?: string[];
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const sanitizedAssigned =
    patch.role === 'host'
      ? Array.from(
          new Set(
            (patch.assignedEventIds ?? [])
              .map((s) => s.trim().toLowerCase())
              .filter((s) => VALIDATION.SLUG_PATTERN.test(s))
          )
        ).slice(0, 20)
      : [];

  const path = `admins/${adminId}`;
  try {
    const payload: Record<string, unknown> = {
      role: patch.role,
      assignedEventIds: sanitizedAssigned,
    };
    if (patch.displayName !== undefined) {
      payload.displayName = patch.displayName.trim().slice(0, VALIDATION.USER_NAME_MAX);
    }
    await updateDoc(doc(db, 'admins', adminId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAdminMember(adminId: string): Promise<void> {
  const path = `admins/${adminId}`;
  try {
    await deleteDoc(doc(db, 'admins', adminId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Attendee Professional Profiles
// =============================================================================

function mapProfileDoc(id: string, data: Record<string, unknown>): AttendeeProfile {
  return {
    id,
    userId: String(data.userId ?? id),
    displayName: String(data.displayName ?? ''),
    headline: String(data.headline ?? ''),
    githubUsername: String(data.githubUsername ?? ''),
    portfolioUrl: String(data.portfolioUrl ?? ''),
    createdAt: (data.createdAt as AttendeeProfile['createdAt']) ?? null,
    updatedAt: (data.updatedAt as AttendeeProfile['updatedAt']) ?? null,
  };
}

export function validateProfileInput(input: ProfileFormInput): string | null {
  const headline = input.headline.trim();
  if (headline.length > VALIDATION.PROFILE_HEADLINE_MAX) {
    return `El rol o especialidad no puede superar los ${VALIDATION.PROFILE_HEADLINE_MAX} caracteres.`;
  }

  const gh = normalizeGithubUsername(input.githubUsername);
  if (gh.length > 0) {
    if (
      gh.length > VALIDATION.GITHUB_USERNAME_MAX ||
      !VALIDATION.GITHUB_USERNAME_PATTERN.test(gh)
    ) {
      return 'Ingresa un usuario de GitHub válido (solo letras, números y guiones, sin espacios).';
    }
  }

  const portfolio = normalizeUrlInput(input.portfolioUrl);
  if (portfolio.length > 0) {
    if (
      portfolio.length > VALIDATION.PORTFOLIO_URL_MAX ||
      !VALIDATION.PORTFOLIO_URL_PATTERN.test(portfolio)
    ) {
      return 'Ingresa una URL pública válida para tu portafolio (ej. https://tu-portafolio.dev).';
    }
  }

  return null;
}

export function subscribeOwnProfile(
  userId: string,
  onData: (profile: AttendeeProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `profiles/${userId}`;
  return onSnapshot(
    doc(db, 'profiles', userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapProfileDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeAllProfiles(
  onData: (profilesByUser: Record<string, AttendeeProfile>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'profiles';
  return onSnapshot(
    collection(db, 'profiles'),
    (snap) => {
      const map: Record<string, AttendeeProfile> = {};
      for (const d of snap.docs) {
        map[d.id] = mapProfileDoc(d.id, d.data() as Record<string, unknown>);
      }
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveAttendeeProfile(input: ProfileFormInput): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Debes iniciar sesión con Google para guardar tu perfil profesional.');
  }

  const headline = input.headline.trim().slice(0, VALIDATION.PROFILE_HEADLINE_MAX);
  const githubUsername = normalizeGithubUsername(input.githubUsername);
  const portfolioUrl = normalizeUrlInput(input.portfolioUrl).slice(0, VALIDATION.PORTFOLIO_URL_MAX);

  const validationError = validateProfileInput({
    headline,
    githubUsername,
    portfolioUrl,
  });
  if (validationError) throw new Error(validationError);

  const displayName = (user.displayName || user.email.split('@')[0] || 'Builder').slice(
    0,
    VALIDATION.USER_NAME_MAX
  );
  const path = `profiles/${user.uid}`;
  const ref = doc(db, 'profiles', user.uid);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName,
        headline,
        githubUsername,
        portfolioUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: user.uid,
        displayName,
        headline,
        githubUsername,
        portfolioUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
