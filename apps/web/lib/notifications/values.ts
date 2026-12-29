/**
 * What a notification's line may name (`notifications.kinds.*`), from its
 * payload. Every name the lines use has a value here, so an older or shorter
 * payload still reads as a sentence.
 */
export function notificationValues(payload: Record<string, string | number>) {
  const p = Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, String(v)]));
  return {
    name: p.name ?? '',
    trip: p.trip ?? '',
    activity: p.activity ?? '',
    action: p.action ?? '',
    organizer: p.organizer ?? '',
    partner: p.partner ?? '',
    pod: p.pod ?? '',
    driver: p.driver ?? '',
    helpKind: p.helpKind ?? 'other',
    side: p.side ?? 'member',
    // Sitting out: one step, the rest of the day, or back again.
    scope: p.scope ?? 'step',
    // An anniversary: whether anybody wrote in the time capsule.
    notes: p.notes ?? 'no',
    // A venue's answer, and what it was asked for.
    venue: p.venue ?? '',
    what: p.what ?? '',
    // What was decided about a receipt, and how many others of theirs with it.
    status: p.status ?? 'other',
    more: Number(payload.more ?? 0),
  };
}
