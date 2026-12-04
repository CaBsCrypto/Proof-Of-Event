import assert from 'node:assert/strict';
import test from 'node:test';
import { isEventRaffleEligible } from '../src/lib/raffleEligibility';
import { landingRotation, sectorAtPointer } from '../src/lib/raffleSimulation';

test('admits only approved waitlist submissions of the selected event', () => {
  const approved = { eventId: 'bnb', status: 'approved', awardTier: 'raffle_pool' } as const;
  assert.equal(isEventRaffleEligible(approved, 'bnb'), true);
  assert.equal(isEventRaffleEligible(approved, 'otro-evento'), false);
  assert.equal(isEventRaffleEligible(approved, ''), false);
  for (const awardTier of ['speed_champion', 'raffle_winner', 'none'] as const) {
    assert.equal(isEventRaffleEligible({ ...approved, awardTier }, 'bnb'), false);
  }
  for (const status of ['pending', 'changes_requested', 'merch_claimed'] as const) {
    assert.equal(isEventRaffleEligible({ ...approved, status }, 'bnb'), false);
  }
});

test('wheel can display a persisted winner without a 30-person demo cutoff', () => {
  for (const size of [1, 2, 10, 31, 100]) {
    for (const chosen of [0, size - 1]) {
      assert.equal(sectorAtPointer(landingRotation(0, chosen, size, 4), size), chosen);
    }
  }
});
