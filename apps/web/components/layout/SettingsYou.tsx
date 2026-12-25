'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import type { AppIconName } from '@/components/icons/catalog';
import { InstallRow } from '@/components/pwa/InstallApp';
import { OnThisPhone } from '@/components/pwa/OnThisPhone';
import { Avatar } from '@/components/ui/Avatar';
import { Link, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { forgetKeptData } from '@/lib/offline/store';
import { loadParse } from '@/lib/parse/client';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchMyProfile, useTimeline } from '@/lib/parse/timeline';
import { useMyAccess } from '@/lib/parse/trips';
import {
  LanguageControl,
  ModeControl,
  MotionSwitch,
  ThemePreviewControl,
} from './AppearanceControls';

/**
 * The member's part of the Settings sheet, after design/'s "Settings" (the
 * travel app sheet): a profile card, one list of settings with a live icon
 * from the library each (rows that open a screen show the current value and
 * a chevron; language and appearance show their controls in place), and an
 * outlined Log out at the end.
 */
function Row({
  icon,
  label,
  value,
  children,
}: {
  icon: AppIconName;
  label: string;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <AppIcon name={icon} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">{label}</span>
        {value ? <span className="block truncate text-sm text-text-muted">{value}</span> : null}
      </span>
      {children}
    </>
  );
}

/** A row whose setting is changed in place: its icon and name, the control under them. */
function ControlHeading({ icon, label }: { icon: AppIconName; label: string }) {
  return (
    <span className="flex items-center gap-3">
      <AppIcon name={icon} size="sm" />
      <span className="font-semibold text-text">{label}</span>
    </span>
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

/**
 * Leaving the trip: everything the member has on it is deleted
 * (docs/plans/security-review.md, S7). The owner hands the trip over first.
 */
function LeaveTrip({ tripId, onNavigate }: { tripId: string; onNavigate: () => void }) {
  const t = useTranslations('nav');
  const tr = useTranslations();
  const { sessionToken } = useParseSession();
  const { data } = useTimeline(tripId);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  if (!data || data.me.role === 'owner') return null;
  const leave = async () => {
    if (!window.confirm(t('leaveTripConfirm'))) return;
    try {
      await cloud('leaveTrip', { tripId }, sessionToken);
      onNavigate();
      queryClient.removeQueries({ queryKey: ['trip', tripId] });
      router.replace('/trips');
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    }
  };
  return (
    <li>
      <button
        type="button"
        onClick={() => void leave()}
        className={cx(rowClass, 'w-full text-start')}
      >
        <Row icon="my-trip" label={t('leaveTrip')} value={error ?? t('leaveTripHint')} />
      </button>
    </li>
  );
}

export function SettingsYou({
  tripId,
  tripBase,
  previewTheme,
  showThemePreview,
  signOut,
  onNavigate,
}: {
  /** Inside a trip: its id, for "Leave this trip". */
  tripId: string | null;
  /** Inside a trip: its path, for "Travel support". */
  tripBase: string | null;
  previewTheme: ThemeId | null;
  showThemePreview: boolean;
  signOut: (formData: FormData) => Promise<void>;
  onNavigate: () => void;
}) {
  const t = useTranslations('nav');
  const tp = useTranslations('profile');
  const ta = useTranslations('allergens');
  const tl = useTranslations('language');
  const tap = useTranslations('appearance');
  const session = useParseSession();
  const { data: profile } = useQuery({
    queryKey: ['profile', session.userId],
    queryFn: () => fetchMyProfile(session),
  });
  const [email, setEmail] = useEmailNotifications();
  const access = useMyAccess();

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
            <Row icon="dietary-preferences" label={t('dietary')} value={dietSummary}>
              <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
            </Row>
          </Link>
        </li>
        {/* Language and appearance stay open: the colour mode is one tap from any screen. */}
        <li className="flex flex-col gap-2 px-3 py-3">
          <ControlHeading icon="travel-info" label={tl('label')} />
          <div className="ps-11">
            <LanguageControl />
          </div>
        </li>
        <li className="flex flex-col gap-2 px-3 py-3">
          <ControlHeading icon="weather" label={tap('title')} />
          <div className="flex flex-col gap-4 ps-11">
            <ModeControl />
            <MotionSwitch />
            {showThemePreview ? <ThemePreviewControl previewTheme={previewTheme} /> : null}
          </div>
        </li>
        <li>
          <label className={cx(rowClass, 'cursor-pointer')}>
            <Row
              icon="notifications"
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
              <Row icon="map" label={t('shareLocation')} value={t('shareLocationHint')}>
                <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
              </Row>
            </Link>
          </li>
        ) : null}
        {tripBase ? (
          <li>
            <Link href={`${tripBase}/map?ask=1`} onClick={onNavigate} className={rowClass}>
              <Row icon="support" label={t('travelSupport')} value={t('travelSupportHint')}>
                <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
              </Row>
            </Link>
          </li>
        ) : null}
        {tripId ? <LeaveTrip tripId={tripId} onNavigate={onNavigate} /> : null}
        {access?.isAdmin ? (
          <li>
            <Link href="/admin/organizers" onClick={onNavigate} className={rowClass}>
              <Row icon="profile" label={t('organizers')} value={t('organizersHint')}>
                <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
              </Row>
            </Link>
          </li>
        ) : null}
        {/* The guide (docs/plans/guide.md, 6), where design/'s sheet has "About This App". */}
        <li>
          <Link href="/guide" onClick={onNavigate} className={rowClass}>
            <Row icon="help" label={t('guide')} value={t('guideHint')}>
              <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
            </Row>
          </Link>
        </li>
      </ul>

      <InstallRow />
      <OnThisPhone />

      <form action={signOut} onSubmit={() => void forgetKeptData()}>
        <button
          type="submit"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-surface-raised/80 font-bold text-danger ring-1 ring-inset ring-danger/45 transition-colors hover:bg-danger/8"
        >
          <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('signOut')}
        </button>
      </form>
      {/* Ends every session of the account: a lost phone, a shared computer (S38). */}
      <form action={signOut} onSubmit={() => void forgetKeptData()}>
        <input type="hidden" name="everywhere" value="1" />
        <button
          type="submit"
          className="flex min-h-11 w-full items-center justify-center rounded-pill text-sm font-semibold text-text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
        >
          {t('signOutEverywhere')}
        </button>
      </form>
    </section>
  );
}
