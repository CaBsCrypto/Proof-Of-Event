/** Only auto-enter when there is exactly one active event. QR links always open their own event. */
export function singleActiveEventSlug(
  events: readonly { status: string; slug: string }[],
): string | null {
  const active = events.filter((event) => event.status === 'active');
  return active.length === 1 ? active[0].slug : null;
}
