'use client';

import * as Popover from '@radix-ui/react-popover';
import { Languages, Moon, Palette, Sun, SunMoon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import type { ModePreference, ThemeId } from '@trip-organizer/shared';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { useAppearance } from '@/lib/appearance/AppearanceProvider';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';
import {
  cookieString,
  PREVIEW_THEME_COOKIE,
  type MotionPreference,
} from '@/lib/appearance/preferences';

/** Language, colour mode and motion in one place. Development adds a theme preview. */
export function PreferencesMenu({
  previewTheme,
  showThemePreview,
}: {
  previewTheme: ThemeId | null;
  showThemePreview: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const { mode, setMode, motion, setMotion } = useAppearance();
  const [triggerRef, portalContainer] = usePortalContainer();

  const setLocale = (next: string) =>
    startTransition(() => router.replace(pathname, { locale: next }));
  const setPreview = (next: string) => {
    document.cookie = cookieString(PREVIEW_THEME_COOKIE, next);
    window.location.reload();
  };

  return (
    <Popover.Root>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={t('appearance.title')}
        title={t('appearance.title')}
        className="inline-flex size-11 items-center justify-center rounded-pill text-text hover:bg-text/8"
      >
        <Palette aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-5 rounded-card border border-border bg-surface-raised p-5 text-text shadow-raised"
        >
          <Field label={t('language.label')} icon={<Languages className="size-4" />}>
            <SegmentedControl
              label={t('language.label')}
              value={locale}
              onChange={setLocale}
              options={routing.locales.map((l) => ({ value: l, label: t(`language.${l}`) }))}
            />
          </Field>
          <Field label={t('appearance.mode.label')}>
            <SegmentedControl<ModePreference>
              label={t('appearance.mode.label')}
              value={mode}
              onChange={setMode}
              options={[
                {
                  value: 'auto',
                  label: t('appearance.mode.auto'),
                  icon: <SunMoon className="size-4" />,
                },
                {
                  value: 'light',
                  label: t('appearance.mode.light'),
                  icon: <Sun className="size-4" />,
                },
                {
                  value: 'dark',
                  label: t('appearance.mode.dark'),
                  icon: <Moon className="size-4" />,
                },
              ]}
            />
          </Field>
          <Field label={t('appearance.motion.label')}>
            <SegmentedControl<MotionPreference>
              label={t('appearance.motion.label')}
              value={motion}
              onChange={setMotion}
              options={[
                { value: 'system', label: t('appearance.motion.system') },
                { value: 'reduce', label: t('appearance.motion.reduce') },
              ]}
            />
          </Field>
          {showThemePreview ? (
            <Field label={t('appearance.previewTheme')}>
              <SegmentedControl
                label={t('appearance.previewTheme')}
                value={previewTheme ?? 'home'}
                onChange={setPreview}
                options={(['home', 'archipelago', 'winter-aurora'] as const).map((id) => ({
                  value: id,
                  label: t(`themes.${id}`),
                }))}
              />
            </Field>
          ) : null}
          <Popover.Arrow className="fill-surface-raised" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
        {icon ? <span aria-hidden>{icon}</span> : null}
        {label}
      </span>
      {children}
    </div>
  );
}
