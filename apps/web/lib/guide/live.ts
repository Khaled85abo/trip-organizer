import { isLiveScreen, screens, type LiveScreenId } from '@/content/guide-screens/screens';
import { inLanguage, type RecordedAnswer, type RecordedScreen, type Recording } from './recording';

export { isLiveScreen, type LiveScreenId };

/**
 * The guide's live screens (docs/plans/guide-live-screens.md): the app's own
 * screens, shown from a recording instead of a picture per language.
 */

/** The size each device's screens are recorded and shown at, before they are scaled into the frame. */
export const liveSizes = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1024, height: 768 },
} as const;

export const liveDevice = (id: LiveScreenId): keyof typeof liveSizes =>
  screens[id].device ?? 'phone';

export const liveScreenPath = (id: LiveScreenId, locale: string) =>
  `/${locale}/guide-screen/${screens[id].view}/${id}`;

/** One screen's recording, with the demo trip's texts in the reader's language. */
export async function loadRecording(
  id: LiveScreenId,
  locale: string,
): Promise<Omit<RecordedScreen, 'answers'> & { answers: RecordedAnswer[] }> {
  // The file has references where the app has texts; `inLanguage` fills them in.
  const recording = (await import('@/content/guide-screens/recording.json'))
    .default as unknown as Recording;
  const screen = recording.screens[id];
  if (!screen) throw new Error(`"${id}" was not recorded (npm run guide:record)`);
  return inLanguage(
    { ...screen, answers: screen.answers.map((name) => recording.answers[name]!) },
    locale,
  );
}
