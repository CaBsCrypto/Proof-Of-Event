import type { Timestamp } from 'firebase/firestore';
import type { EventItem, Submission } from '@/src/types';

export type MerchPaceGranularity = 'auto' | '30m' | '1h' | '1d';
export type ResolvedGranularity = '30m' | '1h' | '1d';

export interface EventCompletionRow {
  slug: string;
  title: string;
  shortLabel: string;
  status: 'active' | 'closed';
  merchStock: number;
  total: number;
  pending: number;
  approvedReady: number;
  claimed: number;
  changesRequested: number;
  completedTotal: number;
  completionRate: number;
  merchClaimRate: number;
  passClaimRate: number;
  stockUsageRate: number | null;
}

export interface MerchPacePoint {
  bucketStartMs: number;
  label: string;
  fullLabel: string;
  delivered: number;
  cumulative: number;
  approvedInBucket: number;
}

export interface MerchPaceSummary {
  points: MerchPacePoint[];
  resolvedGranularity: ResolvedGranularity;
  totalDelivered: number;
  deliveriesPerHour: number | null;
  peakDelivered: number;
  peakLabel: string | null;
  avgPickupMinutes: number | null;
}

export function truncateChartLabel(text: string, max = 18): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function timestampToDate(ts: Timestamp | null | undefined): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function buildEventCompletionRows(
  events: EventItem[],
  submissions: Submission[]
): EventCompletionRow[] {
  const grouped: Record<string, Submission[]> = {};
  for (const s of submissions) {
    if (!grouped[s.eventId]) grouped[s.eventId] = [];
    grouped[s.eventId].push(s);
  }

  return events.map((evt) => {
    const list = grouped[evt.slug] ?? [];
    let pending = 0;
    let approvedReady = 0;
    let claimed = 0;
    let changesRequested = 0;

    for (const s of list) {
      if (s.status === 'pending') pending += 1;
      else if (s.status === 'approved') approvedReady += 1;
      else if (s.status === 'merch_claimed') claimed += 1;
      else if (s.status === 'changes_requested') changesRequested += 1;
    }

    const total = list.length;
    const completedTotal = approvedReady + claimed;
    const completionRate =
      total > 0 ? Number(((completedTotal / total) * 100).toFixed(1)) : 0;
    const merchClaimRate =
      total > 0 ? Number(((claimed / total) * 100).toFixed(1)) : 0;
    const passClaimRate =
      completedTotal > 0 ? Number(((claimed / completedTotal) * 100).toFixed(1)) : 0;
    const stockUsageRate =
      evt.merchStock > 0
        ? Number(Math.min(100, (claimed / evt.merchStock) * 100).toFixed(1))
        : null;

    return {
      slug: evt.slug,
      title: evt.title,
      shortLabel: truncateChartLabel(evt.title, 18),
      status: evt.status,
      merchStock: evt.merchStock,
      total,
      pending,
      approvedReady,
      claimed,
      changesRequested,
      completedTotal,
      completionRate,
      merchClaimRate,
      passClaimRate,
      stockUsageRate,
    };
  });
}

function getBucketStepMs(granularity: ResolvedGranularity): number {
  if (granularity === '30m') return 30 * 60 * 1000;
  if (granularity === '1h') return 60 * 60 * 1000;
  return 24 * 60 * 60 * 1000;
}

function floorToBucket(ms: number, granularity: ResolvedGranularity): number {
  const date = new Date(ms);
  if (granularity === '1d') {
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }
  if (granularity === '1h') {
    date.setMinutes(0, 0, 0);
    return date.getTime();
  }
  const mins = date.getMinutes() < 30 ? 0 : 30;
  date.setMinutes(mins, 0, 0);
  return date.getTime();
}

function formatBucketLabels(
  bucketStartMs: number,
  granularity: ResolvedGranularity,
  multiDay: boolean
): { label: string; fullLabel: string } {
  const date = new Date(bucketStartMs);
  const timeFmt = new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dayFmt = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
  });
  const fullDayFmt = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  if (granularity === '1d') {
    return {
      label: dayFmt.format(date),
      fullLabel: fullDayFmt.format(date),
    };
  }

  const endDate = new Date(bucketStartMs + getBucketStepMs(granularity));
  const startTime = timeFmt.format(date);
  const endTime = timeFmt.format(endDate);
  const dayText = dayFmt.format(date);

  return {
    label: multiDay ? `${dayText} ${startTime}` : startTime,
    fullLabel: `${dayText} · ${startTime}–${endTime}`,
  };
}

export function buildMerchPaceSeries(
  submissions: Submission[],
  granularity: MerchPaceGranularity = 'auto',
  eventSlug?: string | null
): MerchPaceSummary {
  const scoped =
    eventSlug && eventSlug !== 'all'
      ? submissions.filter((s) => s.eventId === eventSlug)
      : submissions;

  const claimedEntries: { ms: number; sub: Submission }[] = [];
  const approvalTimestamps: number[] = [];
  let pickupDiffSumMs = 0;
  let pickupDiffCount = 0;

  for (const s of scoped) {
    if (s.status === 'approved' || s.status === 'merch_claimed') {
      const revDate = timestampToDate(s.reviewedAt) ?? timestampToDate(s.updatedAt);
      if (revDate) approvalTimestamps.push(revDate.getTime());
    }

    if (s.status === 'merch_claimed') {
      const claimedDate =
        timestampToDate(s.claimedAt) ??
        timestampToDate(s.updatedAt) ??
        timestampToDate(s.createdAt);
      if (claimedDate) {
        claimedEntries.push({ ms: claimedDate.getTime(), sub: s });

        const reviewedDate = timestampToDate(s.reviewedAt);
        if (reviewedDate && claimedDate.getTime() >= reviewedDate.getTime()) {
          pickupDiffSumMs += claimedDate.getTime() - reviewedDate.getTime();
          pickupDiffCount += 1;
        }
      }
    }
  }

  const resolvedDefault: ResolvedGranularity =
    granularity === 'auto' ? '1h' : granularity;

  if (claimedEntries.length === 0) {
    return {
      points: [],
      resolvedGranularity: resolvedDefault,
      totalDelivered: 0,
      deliveriesPerHour: null,
      peakDelivered: 0,
      peakLabel: null,
      avgPickupMinutes: null,
    };
  }

  claimedEntries.sort((a, b) => a.ms - b.ms);
  const minMs = claimedEntries[0].ms;
  const maxMs = claimedEntries[claimedEntries.length - 1].ms;
  const spanMs = Math.max(0, maxMs - minMs);

  let resolvedGranularity: ResolvedGranularity;
  if (granularity === 'auto') {
    if (spanMs <= 4 * 60 * 60 * 1000) resolvedGranularity = '30m';
    else if (spanMs <= 48 * 60 * 60 * 1000) resolvedGranularity = '1h';
    else resolvedGranularity = '1d';
  } else {
    resolvedGranularity = granularity;
  }

  const stepMs = getBucketStepMs(resolvedGranularity);
  const deliveredByBucket = new Map<number, number>();
  const approvedByBucket = new Map<number, number>();

  for (const entry of claimedEntries) {
    const key = floorToBucket(entry.ms, resolvedGranularity);
    deliveredByBucket.set(key, (deliveredByBucket.get(key) ?? 0) + 1);
  }

  for (const ms of approvalTimestamps) {
    const key = floorToBucket(ms, resolvedGranularity);
    approvedByBucket.set(key, (approvedByBucket.get(key) ?? 0) + 1);
  }

  const firstBucket = floorToBucket(minMs, resolvedGranularity);
  const lastBucket = floorToBucket(maxMs, resolvedGranularity);
  const contiguousCount = Math.floor((lastBucket - firstBucket) / stepMs) + 1;

  let bucketKeys: number[] = [];
  if (contiguousCount <= 48) {
    // Include one leading zero bucket when only a single time bucket has data so the cumulative area slopes cleanly
    const startBucket = contiguousCount === 1 ? firstBucket - stepMs : firstBucket;
    for (let cursor = startBucket; cursor <= lastBucket; cursor += stepMs) {
      bucketKeys.push(cursor);
    }
  } else {
    // Sparse wide spans: keep only buckets with actual delivery activity in chronological order
    bucketKeys = Array.from(deliveredByBucket.keys()).sort((a, b) => a - b);
  }

  const firstDate = new Date(bucketKeys[0]);
  const lastDate = new Date(bucketKeys[bucketKeys.length - 1]);
  const multiDay =
    firstDate.getFullYear() !== lastDate.getFullYear() ||
    firstDate.getMonth() !== lastDate.getMonth() ||
    firstDate.getDate() !== lastDate.getDate();

  let cumulative = 0;
  let peakDelivered = 0;
  let peakLabel: string | null = null;

  const points: MerchPacePoint[] = bucketKeys.map((bucketStartMs) => {
    const delivered = deliveredByBucket.get(bucketStartMs) ?? 0;
    const approvedInBucket = approvedByBucket.get(bucketStartMs) ?? 0;
    cumulative += delivered;
    const { label, fullLabel } = formatBucketLabels(
      bucketStartMs,
      resolvedGranularity,
      multiDay
    );

    if (delivered > peakDelivered) {
      peakDelivered = delivered;
      peakLabel = fullLabel;
    }

    return {
      bucketStartMs,
      label,
      fullLabel,
      delivered,
      cumulative,
      approvedInBucket,
    };
  });

  const activeHours = Math.max(spanMs / (60 * 60 * 1000), 1);
  const deliveriesPerHour = Number((claimedEntries.length / activeHours).toFixed(1));
  const avgPickupMinutes =
    pickupDiffCount > 0 ? Math.round(pickupDiffSumMs / pickupDiffCount / 60000) : null;

  return {
    points,
    resolvedGranularity,
    totalDelivered: claimedEntries.length,
    deliveriesPerHour,
    peakDelivered,
    peakLabel,
    avgPickupMinutes,
  };
}

export function formatPickupDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hrs} h ${rem} min` : `${hrs} h`;
}
