import type { Persona } from './preview';

/** Screens that belong to one person: in a preview they would show the organizer's own. */
const OWN = new Set([
  'welcome',
  'chat',
  'medicine',
  'passport',
  'postcards',
  'at-home',
  'capsule',
  'receipts',
]);
const ORGANIZERS = new Set([
  'plan',
  'people',
  'dashboard',
  'partners',
  'venues',
  'settings',
  'screens',
  'phones',
  'tags',
  'footprint',
  'report',
  'see-as',
]);
/** Organizers and group guides. */
const GUIDES = new Set(['roll-call', 'safety']);

export type Closed = 'own' | 'organizers' | 'guides';

/** Why a screen of the trip is not part of the preview, or null when it is. */
export function closedInPreview(segment: string | null, kind: Persona['kind']): Closed | null {
  if (!segment) return null;
  if (OWN.has(segment)) return 'own';
  if (ORGANIZERS.has(segment)) return 'organizers';
  return GUIDES.has(segment) && kind !== 'guide' ? 'guides' : null;
}
