'use client';

import { Moon, Sun, SunMoon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import {
  isLanguage,
  isReviewed,
  messagesLocale,
  type Locale,
  type ModePreference,
  type ThemeId,
} from '@trip-organizer/shared';
import { Select, Switch } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { useAppearance } from '@/lib/appearance/AppearanceProvider';
import { cookieString, PREVIEW_THEME_COOKIE } from '@/lib/appearance/preferences';
import { saveMyAccount } from '@/lib/parse/account';
import { loadParse } from '@/lib/parse/client';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

/**
 * The member's language, colour mode and motion, each shown in the Settings
 * sheet as it is (never folded away), so the switch between light and dark
 * is one tap from any screen. Development adds a theme preview.
 */
export function LanguageControl() {
  const t = useTranslations('language');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const session = useParseSession();
  const [, startTransition] = useTransition();
  const change = (next: string) => {
    startTransition(() => router.replace(pathname, { locale: next }));
    // Emails and other messages sent later follow the language chosen here.
    if (isLanguage(next)) {
      void (async () => {
        const Parse = await loadParse();
        const user = await Parse.User.me(session.sessionToken);
        if (user.get('locale') === next) return;
        await saveMyAccount(session, { locale: next });
      })().catch(() => undefined);
    }
  };
  // A list, not segments: it has room for as many languages as the app speaks.
  return (
    <div className="flex flex-col gap-1.5">
      <Select
        aria-label={t('label')}
        value={locale}
        onChange={(event) => change(event.target.value)}
      >
        {routing.locales.map((l) => (
          <option key={l} value={l} lang={messagesLocale(l as Locale)}>
            {t(l)}
          </option>
        ))}
      </Select>
      {isReviewed(locale) ? null : (
        <p className="text-xs text-text-muted">{t('machineTranslated')}</p>
      )}
    </div>
  );
}

/** Auto (the device's setting), Light or Dark: applied at once, kept in a cookie. */
export function ModeControl() {
  const t = useTranslations('appearance.mode');
  const { mode, setMode } = useAppearance();
  return (
    <SegmentedControl<ModePreference>
      label={t('label')}
      value={mode}
      onChange={setMode}
      options={[
        { value: 'auto', label: t('auto'), icon: <SunMoon className="size-4" /> },
        { value: 'light', label: t('light'), icon: <Sun className="size-4" /> },
        { value: 'dark', label: t('dark'), icon: <Moon className="size-4" /> },
      ]}
    />
  );
}

/** Off follows the device's setting; on calms every animation in the app. */
export function MotionSwitch() {
  const t = useTranslations('appearance');
  const { motion, setMotion } = useAppearance();
  return (
    <Switch
      checked={motion === 'reduce'}
      onChange={(on) => setMotion(on ? 'reduce' : 'system')}
      label={t('reduceMotion')}
      description={t('reduceMotionHint')}
    />
  );
}

/** Development only: the app shell in a trip theme. */
export function ThemePreviewControl({ previewTheme }: { previewTheme: ThemeId | null }) {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {t('appearance.previewTheme')}
      </span>
      <SegmentedControl
        label={t('appearance.previewTheme')}
        value={previewTheme ?? 'home'}
        onChange={(next) => {
          document.cookie = cookieString(PREVIEW_THEME_COOKIE, next);
          window.location.reload();
        }}
        options={(['home', 'archipelago', 'winter-aurora'] as const).map((id) => ({
          value: id,
          label: t(`themes.${id}`),
        }))}
        className="overflow-x-auto [scrollbar-width:none]"
      />
    </div>
  );
}
