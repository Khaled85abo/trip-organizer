import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { bigScreenTokenSchema, isThemeId, type BigScreenView } from '@trip-organizer/shared';
import { BigScreen } from '@/components/bigScreen/BigScreen';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/** Never indexed, and the link's token never leaves in a Referer header. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * A TV or a projector that shows a trip (docs/plans/shared-moments.md,
 * section 5): no account, a link that ends, and no one's name on it.
 */
export default async function BigScreenPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const res = bigScreenTokenSchema.safeParse(token).success
    ? await parseFunction<BigScreenView>('bigScreenView', { token })
    : null;
  const view = res?.ok ? (res.result ?? null) : null;
  // A server that is starting is not an ended link: the screen asks again itself.
  const ended = res === null || (!res.ok && res.error === 'LINK_INVALID');
  const themeId = view && isThemeId(view.trip.themeId) ? view.trip.themeId : 'home';
  return (
    <ThemeScope themeId={themeId} mode={mode} className="min-h-dvh">
      <BigScreen token={token} initial={view} ended={ended} />
    </ThemeScope>
  );
}
