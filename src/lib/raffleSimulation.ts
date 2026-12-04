/** Free merch demo only. No live raffle or backend concerns belong here. */
export function drawSimulatedWinners<T extends { id: string }>(
  participants: readonly T[],
  requested: number,
  random: () => number = Math.random,
): T[] {
  const pool = [...new Map(participants.map((person) => [person.id, person])).values()];
  const count = Number.isFinite(requested) ? Math.max(0, Math.min(pool.length, Math.trunc(requested))) : 0;
  for (let i = 0; i < count; i += 1) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/** One demo label per line; labels never leave this browser. */
export function parseDemoNames(input: string): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const line of input.split(/\r?\n/)) {
    const name = line.trim().replace(/\s+/gu, ' ').slice(0, 56);
    const id = name.normalize('NFC').toLocaleLowerCase('es');
    if (id && !seen.has(id)) seen.set(id, name);
    if (seen.size >= 30) break;
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}
