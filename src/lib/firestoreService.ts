import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  emailToDocId,
  generatePassCode,
  normalizeGithubUsername,
  normalizeUrlInput,
} from '@/src/lib/utils';
import type {
  AdminMember,
  AttendeeProfile,
  EventItem,
  EventStatus,
  RankingEntry,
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
  eventDate: string;
  location: string;
  feedbackPrompt: string;
  status: EventStatus;
}

export interface SubmissionFormInput {
  githubUrl: string;
  deployUrl: string;
  feedbackRating: number;
  feedbackText: string;
  notes: string;
}

export interface ProfileFormInput {
  headline: string;
  githubUsername: string;
  portfolioUrl: string;
}

function mapEventDoc(id: string, data: Record<string, unknown>): EventItem {
  return {
    id,
    slug: String(data.slug ?? id),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    merchName: String(data.merchName ?? ''),
    merchStock: typeof data.merchStock === 'number' ? data.merchStock : 0,
    eventDate: String(data.eventDate ?? ''),
    location: String(data.location ?? ''),
    feedbackPrompt: String(data.feedbackPrompt ?? ''),
    status: data.status === 'closed' ? 'closed' : 'active',
    createdBy: String(data.createdBy ?? ''),
    createdAt: (data.createdAt as EventItem['createdAt']) ?? null,
    updatedAt: (data.updatedAt as EventItem['updatedAt']) ?? null,
  };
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
    feedbackRating: typeof data.feedbackRating === 'number' ? data.feedbackRating : 5,
    feedbackText: String(data.feedbackText ?? ''),
    notes: String(data.notes ?? ''),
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
  return null;
}

export function validateSubmissionInput(input: SubmissionFormInput): string | null {
  const githubUrl = normalizeUrlInput(input.githubUrl);
  if (
    githubUrl.length < VALIDATION.GITHUB_URL_MIN ||
    githubUrl.length > VALIDATION.GITHUB_URL_MAX ||
    !VALIDATION.GITHUB_URL_PATTERN.test(githubUrl)
  ) {
    return 'Ingresa un enlace válido de GitHub (ej. https://github.com/usuario/proyecto).';
  }
  const deployUrl = normalizeUrlInput(input.deployUrl);
  if (
    deployUrl.length < VALIDATION.DEPLOY_URL_MIN ||
    deployUrl.length > VALIDATION.DEPLOY_URL_MAX ||
    !VALIDATION.DEPLOY_URL_PATTERN.test(deployUrl)
  ) {
    return 'Ingresa una URL pública válida de despliegue (ej. https://mi-app.vercel.app o https://mi-app.netlify.app).';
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
      merchStock: Math.max(0, Math.min(VALIDATION.MERCH_STOCK_MAX, Math.floor(input.merchStock || 0))),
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

  const path = `events/${slug}`;
  try {
    await updateDoc(doc(db, 'events', slug), {
      title: input.title.trim().slice(0, VALIDATION.EVENT_TITLE_MAX),
      description: input.description.trim().slice(0, VALIDATION.EVENT_DESC_MAX),
      merchName: input.merchName.trim().slice(0, VALIDATION.MERCH_NAME_MAX),
      merchStock: Math.max(0, Math.min(VALIDATION.MERCH_STOCK_MAX, Math.floor(input.merchStock || 0))),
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

  const normalizedInput: SubmissionFormInput = {
    githubUrl: normalizeUrlInput(input.githubUrl).slice(0, VALIDATION.GITHUB_URL_MAX),
    deployUrl: normalizeUrlInput(input.deployUrl).slice(0, VALIDATION.DEPLOY_URL_MAX),
    feedbackRating: Math.max(1, Math.min(5, Math.round(input.feedbackRating))),
    feedbackText: input.feedbackText.trim().slice(0, VALIDATION.FEEDBACK_TEXT_MAX),
    notes: input.notes.trim().slice(0, VALIDATION.NOTES_MAX),
  };

  const validationError = validateSubmissionInput(normalizedInput);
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
      feedbackRating: normalizedInput.feedbackRating,
      feedbackText: normalizedInput.feedbackText,
      notes: normalizedInput.notes,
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
  input: SubmissionFormInput
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Debes iniciar sesión con Google para actualizar tu avance.');
  }

  const normalizedInput: SubmissionFormInput = {
    githubUrl: normalizeUrlInput(input.githubUrl).slice(0, VALIDATION.GITHUB_URL_MAX),
    deployUrl: normalizeUrlInput(input.deployUrl).slice(0, VALIDATION.DEPLOY_URL_MAX),
    feedbackRating: Math.max(1, Math.min(5, Math.round(input.feedbackRating))),
    feedbackText: input.feedbackText.trim().slice(0, VALIDATION.FEEDBACK_TEXT_MAX),
    notes: input.notes.trim().slice(0, VALIDATION.NOTES_MAX),
  };

  const validationError = validateSubmissionInput(normalizedInput);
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
      feedbackRating: normalizedInput.feedbackRating,
      feedbackText: normalizedInput.feedbackText,
      notes: normalizedInput.notes,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reviewSubmission(
  submissionId: string,
  nextStatus: 'pending' | 'approved' | 'changes_requested',
  adminNote: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      status: nextStatus,
      adminNote: adminNote.trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const targetUserId = extractUserIdFromSubmissionId(submissionId);
    if (targetUserId) {
      await recomputeUserRanking(targetUserId, nextStatus !== 'approved');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmMerchDelivery(
  submissionId: string,
  adminNote?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sesión administrativa requerida.');

  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      status: 'merch_claimed',
      adminNote: (adminNote ?? '').trim().slice(0, VALIDATION.ADMIN_NOTE_MAX),
      reviewedBy: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      claimedAt: serverTimestamp(),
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

    // Remove stale ranking docs for users who no longer have any approved submissions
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
        return {
          id: d.id,
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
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

export async function addAdminMember(emailInput: string, displayNameInput: string): Promise<void> {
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

  const adminId = emailToDocId(email);
  const path = `admins/${adminId}`;
  try {
    await setDoc(doc(db, 'admins', adminId), {
      email,
      displayName: displayNameInput.trim().slice(0, VALIDATION.USER_NAME_MAX),
      addedBy: user.uid,
      addedByEmail: user.email.toLowerCase().slice(0, VALIDATION.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
