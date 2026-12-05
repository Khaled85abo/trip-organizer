'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  ChevronRight,
  Globe,
  LifeBuoy,
  MapPinned,
  LogOut,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { InstallRow } from '@/components/pwa/InstallApp';
import { Avatar } from '@/components/ui/Avatar';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { loadParse } from '@/lib/parse/client';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchMyProfile } from '@/lib/parse/timeline';
import { AppearanceControls } from './AppearanceControls';

/**
 * The member's part of the Settings sheet, after design/'s "Settings" (the
 * travel app sheet): a profile card, one list of settings with a tinted icon,
 * the current value and a chevron each, and an outlined Log out at the end.
 */
function Row({
  Icon,
  tint,
  label,
  value,
  children,
}: {
  Icon: LucideIcon;
  tint: string;
  label: string;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <span
        aria-hidden
        className={cx('grid size-9 shrink-0 place-items-center rounded-pill', tint)}
      >
        <Icon className="size-[1.125rem]" strokeWidth={2.3} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">{label}</span>
        {value ? <span className="block truncate text-sm text-text-muted">{value}</span> : null}
      </span>
      {children}
    </>
  );
}

const rowClass =
  'flex min-h-16 w-full items-center gap-3 px-3 py-2 text-start transition-colors hover:bg-surface-sunken/50';

/** Email notifications on or off, kept on the user's own record. */
function useEmailNotifications() {
  const session = useParseSession();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    void (async () => {
      const Parse = await loadParse();
      const user = await Parse.User.me(session.sessionToken).catch(() => null);
      const prefs = (user?.get('prefs') ?? {}) as { emailNotifications?: boolean };
      setOn(prefs.emailNotifications !== false);
    })();
  }, [session]);
  const save = async (next: boolean) => {
    setOn(next);
    const Parse = await loadParse();
    const user = await Parse.User.me(session.sessionToken);
    user.set('prefs', { ...((user.get('prefs') as object) ?? {}), emailNotifications: next });
    await user.save(null, { sessionToken: session.sessionToken }).catch(() => setOn(!next));
  };
  return [on, save] as const;
}

/** The top of the Settings sheet: who is signed in, leading to their profile. */
export function ProfileCard({
  user,
  onNavigate,
}: {
  user: { name: string; email: string | null };
  onNavigate: () => void;
}) {
  return (
    <Link
      href="/profile"
      onClick={onNavigate}
      className="card flex items-center gap-3 p-3 transition-transform active:scale-[0.99]"
    >
      <Avatar name={user.name} size="lg" decorative />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-extrabold text-text">{user.name}</span>
        {user.email ? (
          <span className="block truncate text-sm text-text-muted">{user.email}</span>
        ) : null}
      </span>
      <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
    </Link>
  );
}

export function SettingsYou({
  tripBase,
  previewTheme,
  showThemePreview,
  signOut,
  onNavigate,
}: {
  /** Inside a trip: its path, for "Travel support". */
  tripBase: string | null;
  previewTheme: ThemeId | null;
  showThemePreview: boolean;
  signOut: () => Promise<void>;
  onNavigate: () => void;
}) {
  const t = useTranslations('nav');
  const tp = useTranslations('profile');
  const ta = useTranslations('allergens');
  const tl = useTranslations('language');
  const locale = useLocale();
  const session = useParseSession();
  const { data: profile } = useQuery({
    queryKey: ['profile', session.userId],
    queryFn: () => fetchMyProfile(session),
  });
  const [email, setEmail] = useEmailNotifications();
  const [lookOpen, setLookOpen] = useState(false);

  // "Peanuts (severe allergy), Milk": the needs that matter most first.
  const needs = profile
    ? [...profile.allergies]
        .sort((a, b) => Number(b.severity === 'severe') - Number(a.severity === 'severe'))
        .map((a) =>
          a.severity === 'severe'
            ? `${ta(`codes.${a.code}`)} (${ta('severity.severe').toLowerCase()})`
            : ta(`codes.${a.code}`),
        )
    : [];
  const dietSummary = needs.length
    ? needs.slice(0, 2).join(', ') + (needs.length > 2 ? ` +${needs.length - 2}` : '')
    : profile && profile.dietType !== 'none'
      ? tp(`dietTypes.${profile.dietType}`)
      : t('notSet');

  return (
    <section aria-label={t('you')} className="flex flex-col gap-3">
      <ul className="card divide-y divide-border/70 overflow-hidden p-0">
        <li>
          <Link href="/profile" onClick={onNavigate} className={rowClass}>
            <Row
              Icon={Utensils}
              tint="bg-[#FFF1DB] text-[#D97706]"
              label={t('dietary')}
              value={dietSummary}
            >
              <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
            </Row>
          </Link>
        </li>
        <li>
          <button
            type="button"
            aria-expanded={lookOpen}
            onClick={() => setLookOpen((o) => !o)}
            className={rowClass}
          >
            <Row
              Icon={Globe}
              tint="bg-[#E0F0FF] text-[#2563EB]"
              label={t('languageLook')}
              value={tl(locale as 'en')}
            >
              <ChevronRight
                aria-hidden
                className={cx(
                  'size-5 text-text-muted transition-transform rtl:-scale-x-100',
                  lookOpen && 'rotate-90 rtl:-rotate-90',
                )}
              />
            </Row>
          </button>
          {lookOpen ? (
            <div className="px-3 pb-4 pt-1">
              <AppearanceControls previewTheme={previewTheme} showThemePreview={showThemePreview} />
            </div>
          ) : null}
        </li>
        <li>
          <label className={cx(rowClass, 'cursor-pointer')}>
            <Row
              Icon={Bell}
              tint="bg-[#FEF3C7] text-[#D97706]"
              label={t('emailNotifications')}
              value={t('emailNotificationsHint')}
            >
              <input
                type="checkbox"
                role="switch"
                checked={email ?? true}
                disabled={email === null}
                onChange={(e) => void setEmail(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={cx(
                  'relative h-7 w-12 shrink-0 rounded-pill transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-focus',
                  email !== false ? 'bg-primary' : 'bg-border-strong/50',
                )}
              >
                <span
                  className={cx(
                    'absolute top-1 size-5 rounded-pill bg-surface-raised shadow-card transition-[inset-inline-start]',
                    email !== false ? 'start-6' : 'start-1',
                  )}
                />
              </span>
            </Row>
          </label>
        </li>
        {tripBase ? (
          <li>
            <Link href={`${tripBase}/map?share=1`} onClick={onNavigate} className={rowClass}>
              <Row
                Icon={MapPinned}
                tint="bg-[#E0F0FF] text-[#2563EB]"
                label={t('shareLocation')}
                value={t('shareLocationHint')}
              >
                <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
              </Row>
            </Link>
          </li>
        ) : null}
        {tripBase ? (
          <li>
            <Link href={`${tripBase}/map?ask=1`} onClick={onNavigate} className={rowClass}>
              <Row
                Icon={LifeBuoy}
                tint="bg-[#FFE4E1] text-[#E11D48]"
                label={t('travelSupport')}
                value={t('travelSupportHint')}
              >
                <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
              </Row>
            </Link>
          </li>
        ) : null}
      </ul>

      <InstallRow />

      <form action={signOut}>
        <button
          type="submit"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-surface-raised/80 font-bold text-danger ring-1 ring-inset ring-danger/45 transition-colors hover:bg-danger/8"
        >
          <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('signOut')}
        </button>
      </form>
    </section>
  );
}
