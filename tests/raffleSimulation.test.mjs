import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawSimulatedWinners, parseDemoNames } from '../src/lib/raffleSimulation.ts';

const pool = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('returns one winner per prize without repeating or mutating the list', () => {
  const input = [...pool];
  const winners = drawSimulatedWinners(input, 2, () => 0.999);
  assert.deepEqual(winners.map((person) => person.id), ['c', 'a']);
  assert.deepEqual(input, pool);
  assert.deepEqual(drawSimulatedWinners(input, 3, () => 0), pool);
});

test('caps total prizes at the number of unique participant IDs', () => {
  const result = drawSimulatedWinners([...pool, { id: 'a' }], 12, () => 0);
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map((person) => person.id)).size, 3);
});

test('handles empty input and invalid or fractional prize counts', () => {
  assert.deepEqual(drawSimulatedWinners([], 3), []);
  assert.deepEqual(drawSimulatedWinners(pool, -2), []);
  assert.deepEqual(drawSimulatedWinners(pool, Infinity), []);
  assert.equal(drawSimulatedWinners(pool, 2.5).length, 2);
});

test('custom name list trims, removes duplicates and caps at 30', () => {
  assert.deepEqual(parseDemoNames(' Amy  Demo\r\nAMY Demo\n\nSol '), [
    { id: 'amy demo', name: 'Amy Demo' }, { id: 'sol', name: 'Sol' }
  ]);
  assert.equal(parseDemoNames(Array.from({length: 40}, (_, i) => 'Demo '+i).join('\n')).length, 30);
});
