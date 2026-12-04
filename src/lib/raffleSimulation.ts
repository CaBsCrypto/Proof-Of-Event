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

const normalizeRotation = (angle: number) => ((angle % 360) + 360) % 360;

/** The first sector is centered at twelve o'clock, where the pointer stays. */
export function sectorAtPointer(rotation: number, sectors: number): number {
  if (sectors < 1) return -1;
  const width = 360 / sectors;
  return Math.floor(normalizeRotation(-rotation + width / 2) / width);
}

export function landingRotation(start: number, index: number, sectors: number, turns: number): number {
  const target = normalizeRotation((-index * 360) / sectors);
  return start + turns * 360 + normalizeRotation(target - normalizeRotation(start));
}

/** Smooth acceleration, then a long, increasingly slow coast to the target. */
export function wheelProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - (1 - t) ** 4 * (1 + 4 * t);
}
