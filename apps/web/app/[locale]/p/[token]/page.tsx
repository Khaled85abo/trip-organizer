import { Languages } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isThemeId, languages, productionLocales, type ThemeId } from '@trip-organizer/shared';
import { KitchenView } from '@/components/partner-view/KitchenView';
import { PinForm } from '@/components/partner-view/PinForm';
import { Link } from '@/i18n/navigation';
import { readAppearance } from '@/lib/appearance/server';
import { loadPartnerView } from '@/lib/partner/actions';
import { ThemeScope } from '@/lib/theme/ThemeScope';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * A partner's page (ADR-0004): no account, a scoped and expiring link, and
 * only the projection the link's scopes allow. Partners pick their language.
 */
export default async function PartnerPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('partnerView');
  const te = await getTranslations('errors');
  const { mode } = await readAppearance();
  const outcome = await loadPartnerView(token);
  const themeId: ThemeId =
    outcome.ok && isThemeId(outcome.view.trip.theme.id) ? outcome.view.trip.theme.id : 'home';

  return (
    <ThemeScope themeId={themeId} mode={mode} ambient={false} className="min-h-dvh">
      <main id="main" className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
        <nav
          aria-label={t('language')}
          className="no-print flex flex-wrap justify-end gap-1 text-sm"
        >
          <Languages aria-hidden className="size-4 self-center text-text-muted" />
          {productionLocales.map((l) => (
            <Link
              key={l}
              href={`/p/${token}`}
              locale={l}
              lang={l}
              aria-current={l === locale ? 'true' : undefined}
              className="inline-flex min-h-11 items-center rounded-pill px-3 aria-[current=true]:bg-primary-soft aria-[current=true]:font-semibold"
            >
              {languages[l].name}
            </Link>
          ))}
        </nav>
        {outcome.ok ? (
          <KitchenView token={token} initial={outcome.view} />
        ) : outcome.reason === 'PIN_REQUIRED' || outcome.reason === 'PIN_INVALID' ? (
          <PinForm token={token} initialError={outcome.reason} />
        ) : (
          <section className="card mx-auto max-w-md p-6 text-center">
            <h1 className="font-display text-2xl">{t('unavailable')}</h1>
            <p className="mt-2 text-text-muted">
              {te(
                outcome.reason === 'LINK_LOCKED'
                  ? 'LINK_LOCKED'
                  : outcome.reason === 'LINK_INVALID'
                    ? 'LINK_INVALID'
                    : 'GENERIC',
              )}
            </p>
          </section>
        )}
      </main>
    </ThemeScope>
  );
}
