import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { followTokenSchema, type FollowMailView } from '@trip-organizer/shared';
import { FollowMail } from '@/components/atHome/FollowMail';
import { FollowShell } from '@/components/atHome/FollowShell';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/** Yes to the emails, or no more of them (docs/plans/people-at-home.md, section 5). */
export default async function FollowMailPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('follow');
  const { mode } = await readAppearance();
  const res = followTokenSchema.safeParse(token).success
    ? await parseFunction<FollowMailView>('followMail', { token })
    : null;
  const view = res?.ok ? res.result : undefined;
  return (
    <FollowShell path={`/follow/mail/${token}`} locale={locale} themeId={view?.themeId} mode={mode}>
      {view ? (
        <FollowMail token={token} initial={view} />
      ) : (
        <div className="card flex flex-col items-center gap-2 p-8 text-center">
          <h1 className="text-2xl font-extrabold text-text">{t('goneTitle')}</h1>
          <p className="text-text-muted">{t('goneBody')}</p>
        </div>
      )}
    </FollowShell>
  );
}
