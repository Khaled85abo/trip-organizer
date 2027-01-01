import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { followTokenSchema, type FollowView } from '@trip-organizer/shared';
import { Follow } from '@/components/atHome/Follow';
import { FollowShell } from '@/components/atHome/FollowShell';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';

/** Never indexed, and the link's token never leaves in a Referer header. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * A member's journeys for the people at home (docs/plans/people-at-home.md):
 * no account, a link that ends, and nothing else of the trip.
 */
export default async function FollowPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const res = followTokenSchema.safeParse(token).success
    ? await parseFunction<FollowView>('followView', { token })
    : null;
  const view = res?.ok ? (res.result ?? null) : null;
  // A server that is starting is not an ended link: the page asks again itself.
  const ended = res === null || (!res.ok && res.error === 'LINK_INVALID');
  return (
    <FollowShell path={`/follow/${token}`} locale={locale} themeId={view?.themeId} mode={mode}>
      <Follow token={token} initial={view} ended={ended} />
    </FollowShell>
  );
}
