import { getTranslations } from 'next-intl/server';
import type { ModePreference } from '@trip-organizer/shared';
import { LanguageLinks } from '@/components/ui/LanguageLinks';
import { ThemeScope } from '@/lib/theme/ThemeScope';
import type { VenueOutcome } from '@/lib/venue/actions';
import { VenueAnswerForm } from './VenueAnswerForm';

/**
 * A venue's page: what the organizer asks, and the answer, in the language the
 * venue picks. It reads nothing itself, so the guide can show it too.
 */
export async function VenuePageView({
  locale,
  token,
  outcome,
  mode,
}: {
  locale: string;
  token: string;
  outcome: VenueOutcome;
  mode: ModePreference;
}) {
  const t = await getTranslations('venueView');
  const tp = await getTranslations('partnerView');
  const te = await getTranslations('errors');
  return (
    <ThemeScope themeId="home" mode={mode} ambient={false} className="min-h-dvh">
      <main id="main" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <LanguageLinks
          path={`/q/${token}`}
          locale={locale}
          label={tp('language')}
          className="justify-end"
        />
        {outcome.ok ? (
          <VenueAnswerForm token={token} initial={outcome.view} />
        ) : (
          <section className="card mx-auto max-w-md p-6 text-center">
            <h1 className="font-display text-2xl">{t('unavailable')}</h1>
            <p className="mt-2 text-text-muted">
              {te(outcome.reason === 'LINK_INVALID' ? 'LINK_INVALID' : 'GENERIC')}
            </p>
          </section>
        )}
      </main>
    </ThemeScope>
  );
}
