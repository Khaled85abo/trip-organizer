import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { isThemeId, type ModePreference } from '@trip-organizer/shared';
import { LanguageLinks } from '@/components/ui/LanguageLinks';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/** The frame of the pages for people at home: one column, in the trip's colours, in any language. */
export function FollowShell({
  path,
  locale,
  themeId,
  mode,
  children,
}: {
  path: string;
  locale: string;
  themeId: string | undefined;
  mode: ModePreference;
  children: ReactNode;
}) {
  const t = useTranslations('follow');
  return (
    <ThemeScope
      themeId={themeId && isThemeId(themeId) ? themeId : 'home'}
      mode={mode}
      className="min-h-dvh"
    >
      <main id="main" className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 px-4 py-8">
        {children}
        <LanguageLinks
          path={path}
          locale={locale}
          label={t('language')}
          className="mt-auto justify-center pt-4"
        />
      </main>
    </ThemeScope>
  );
}
