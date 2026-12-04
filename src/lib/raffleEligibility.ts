import type { Submission } from '../types';

type Candidate = Pick<Submission, 'eventId' | 'status' | 'awardTier'>;

export function isEventRaffleEligible(submission: Candidate, eventId: string): boolean {
  return Boolean(eventId) && submission.eventId === eventId &&
    submission.status === 'approved' && submission.awardTier === 'raffle_pool';
}
