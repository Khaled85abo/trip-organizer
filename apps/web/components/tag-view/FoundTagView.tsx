import { HeartHandshake, Luggage, Phone } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { FoundTag, ModePreference } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { LanguageLinks } from '@/components/ui/LanguageLinks';
import { ltr } from '@/lib/text/bidi';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/**
 * What a stranger sees who scans a tag: whom to call. No name, no trip and no
 * place, and no word that says a child is alone.
 */
export async function FoundTagView({
  locale,
  token,
  found,
  ended,
  mode,
}: {
  locale: string;
  token: string;
  found: FoundTag | null;
  ended: boolean;
  mode: ModePreference;
}) {
  const t = await getTranslations('foundTag');
  const tp = await getTranslations('partnerView');
  const Icon = found && !found.worn ? Luggage : HeartHandshake;
  return (
    <ThemeScope themeId="home" mode={mode} ambient={false} className="min-h-dvh">
      <main
        id="main"
        className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8"
      >
        <section className="card flex flex-col items-center gap-4 p-6 text-center sm:p-8">
          <span className="grid size-20 place-items-center rounded-full bg-primary-soft text-primary">
            <Icon aria-hidden className="size-10" />
          </span>
          <h1 className="text-2xl font-extrabold leading-tight text-text">
            {found ? t(found.worn ? 'person' : 'thing') : t(ended ? 'ended' : 'noAnswer')}
          </h1>
          <p className="text-text-muted">
            {found
              ? t(found.worn ? 'personHelp' : 'thingHelp')
              : t(ended ? 'endedHelp' : 'noAnswerHelp')}
          </p>
          {found ? (
            <>
              <Button asChild size="lg">
                <a href={`tel:${found.phone.replace(/[^+0-9]/g, '')}`}>
                  <Phone aria-hidden className="size-5" />
                  {t('call', { phone: ltr(found.phone) })}
                </a>
              </Button>
              <p className="text-sm text-text-muted">{t('private')}</p>
            </>
          ) : null}
        </section>
        <LanguageLinks
          path={`/t/${token}`}
          locale={locale}
          label={tp('language')}
          className="justify-center"
        />
      </main>
    </ThemeScope>
  );
}
