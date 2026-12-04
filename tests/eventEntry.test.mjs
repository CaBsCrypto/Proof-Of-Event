import assert from 'node:assert/strict';
import test from 'node:test';
import { singleActiveEventSlug } from '../src/lib/eventEntry.ts';

const event = (slug, status = 'active') => ({ slug, status });
test('returns the only active event, ignoring closed events', () => {
  assert.equal(singleActiveEventSlug([event('anterior', 'closed'), event('taller')]), 'taller');
});
test('leaves visitors in the portal when events overlap or there are none', () => {
  assert.equal(singleActiveEventSlug([event('taller'), event('demo')]), null);
  assert.equal(singleActiveEventSlug([event('anterior', 'closed')]), null);
  assert.equal(singleActiveEventSlug([]), null);
});
