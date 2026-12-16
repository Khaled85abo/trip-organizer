import { CalendarDays, MapPin, MailOpen } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { isThemeId, pickText, type ThemeId, type TranslatableText } from '@trip-organizer/shared';
import { auth } from '@/auth';
import { JoinButton } from '@/components/invite/JoinButton';
import { Link } from '@/i18n/navigation';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

interface Preview {
  status: 'sent' | 'accepted' | 'needs_approval' | 'revoked' | 'expired' | 'invalid';
  email?: string;
  emailHint?: string;
  organizerName?: string | null;
  trip?: {
    title: TranslatableText;
    startDate: string;
    endDate: string;
    timeZone: string;
    theme: { id: string };
    emoji: string | null;
    destination: string | null;
  };
}

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The invitation landing page (docs/06-architecture.md#invitation-flow): the
 * trip in its own theme before any login, so the first impression is the
 * trip. Public, no member data; the token is the only key.
 */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('invite');
  const format = await getFormatter();
  const { mode } = await readAppearance();
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const preview = valid
    ? ((await parseFunction<Preview>('getInvitationPreview', { token })).result ?? {
        status: 'invalid' as const,
      })
    : ({ status: 'invalid' } as Preview);
  const session = await auth();
  const trip = preview.trip;
  const themeId: ThemeId = trip && isThemeId(trip.theme.id) ? trip.theme.id : 'home';
  const usable = preview.status === 'sent' || preview.status === 'needs_approval';

  return (
    <ThemeScope
      themeId={themeId}
      mode={mode}
      className="grid min-h-dvh place-items-center px-4 py-10"
    >
      <main id="main" className="w-full max-w-lg">
        <article className="card overflow-hidden bg-surface-raised p-0 shadow-raised motion-safe:animate-[sheet-in_500ms_ease-out]">
          <header className="bg-hero px-6 pb-8 pt-6 text-on-hero">
            <p className="flex items-center gap-2 text-sm opacity-90">
              <MailOpen aria-hidden className="size-4" />
              {trip && preview.organizerName
                ? t('from', { name: preview.organizerName })
                : t('label')}
            </p>
            <h1 className="mt-4 font-display text-4xl leading-tight">
              {trip ? (
                <>
                  {trip.emoji ? <span aria-hidden>{trip.emoji} </span> : null}
                  {pickText(trip.title, locale)}
                </>
              ) : (
                t('invalidTitle')
              )}
            </h1>
          </header>
          <div className="flex flex-col gap-5 px-6 py-6">
            {trip ? (
              <ul className="flex flex-col gap-2 text-text">
                <li className="flex items-center gap-2">
                  <CalendarDays aria-hidden className="size-5 text-primary" />
                  {format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
                    dateStyle: 'long',
                    timeZone: trip.timeZone,
                  })}
                </li>
                {trip.destination ? (
                  <li className="flex items-center gap-2">
                    <MapPin aria-hidden className="size-5 text-primary" />
                    {trip.destination}
                  </li>
                ) : null}
              </ul>
            ) : null}
            {usable ? (
              <>
                <p className="text-text-muted">{t('body', { email: preview.emailHint ?? '' })}</p>
                <JoinButton
                  token={token}
                  locale={locale}
                  email={preview.email ?? ''}
                  signedIn={Boolean(session?.parseSessionToken)}
                />
                <p className="text-sm text-text-muted">{t('privacy')}</p>
              </>
            ) : (
              <p className="text-text-muted">
                {t(
                  preview.status === 'accepted'
                    ? 'used'
                    : preview.status === 'expired'
                      ? 'expired'
                      : preview.status === 'revoked'
                        ? 'revoked'
                        : 'invalid',
                )}
              </p>
            )}
          </div>
        </article>
        {usable ? (
          // The guide's story, for people who have never used the app (docs/plans/guide.md, 6).
          <p className="mt-4 text-center text-sm text-text-muted">
            {t('newHere')}{' '}
            <Link href="/guide/story" className="font-bold text-primary underline">
              {t('seeHow')}
            </Link>
          </p>
        ) : null}
      </main>
    </ThemeScope>
  );
}
