import type { Recording } from './recording';

/**
 * The guide's live screens (docs/plans/guide-live-screens.md): the app's own
 * screens, shown from a recording instead of a picture per language. Each has
 * its recording in `content/guide-screens` and its page in
 * `app/[locale]/guide-screen/<id>`.
 */
const live = {
  packing: { device: 'phone', recording: () => import('@/content/guide-screens/packing.json') },
} as const satisfies Record<
  string,
  { device: Recording['device']; recording: () => Promise<{ default: unknown }> }
>;

export type LiveScreenId = keyof typeof live;

export const liveScreenIds = Object.keys(live) as LiveScreenId[];

/** The size each device's screens are recorded and shown at, before they are scaled into the frame. */
export const liveSizes = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1024, height: 768 },
} as const satisfies Record<Recording['device'], { width: number; height: number }>;

export const isLiveScreen = (id: string): id is LiveScreenId => Object.hasOwn(live, id);

export const liveDevice = (id: LiveScreenId): Recording['device'] => live[id].device;

export const liveScreenPath = (id: LiveScreenId, locale: string) => `/${locale}/guide-screen/${id}`;

export async function loadRecording(id: LiveScreenId): Promise<Recording> {
  // The file has references where the app has texts; `inLanguage` fills them in.
  return (await live[id].recording()).default as unknown as Recording;
}
