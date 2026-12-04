'use client';

import {
  CalendarRange,
  ChartPie,
  ChevronRight,
  Camera,
  FolderOpen,
  Handshake,
  House,
  ListChecks,
  LogOut,
  Luggage,
  Rows3,
  Settings,
  SlidersHorizontal,
  Siren,
  SquarePen,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Link, usePathname } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTimeline } from '@/lib/parse/timeline';
import { buildPoints, tripLevelOpen } from '@/lib/trip/points';
import { AppearanceControls } from './AppearanceControls';

export type NavContext = { kind: 'home' } | { kind: 'trip'; tripId: string; organizer: boolean };

/**
 * The floating tab bar of design/: a frosted pill along the bottom edge with
 * Home, My trip, To-dos and Settings (organizers also get Plan). Everything
 * else (organizer tools, the day list, the emergency card, profile,
 * appearance, sign-out) is one tap away in the Settings sheet.
 */
export function BottomNav({
  nav,
  signOut,
  previewTheme,
  showThemePreview,
}: {
  nav: NavContext;
  /** The sign-out server action, bound to the locale. */
  signOut: () => Promise<void>;
  previewTheme: ThemeId | null;
  showThemePreview: boolean;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const base = nav.kind === 'trip' ? `/trips/${nav.tripId}` : null;

  const sheetPaths = base
    ? [
        'people',
        'dashboard',
        'partners',
        'settings',
        'emergency',
        'report',
        'photos',
        'documents',
        'directory',
      ].map((p) => `${base}/${p}`)
    : ['/profile'];
  const inSheet = sheetPaths.some((p) => pathname.startsWith(p));

  const tabs: {
    href: string;
    label: string;
    Icon: LucideIcon;
    active: boolean;
    badge?: ReactNode;
  }[] = [{ href: '/trips', label: t('nav.home'), Icon: House, active: pathname === '/trips' }];
  if (base) {
    tabs.push({
      href: base,
      label: t('nav.myTrip'),
      Icon: Luggage,
      active:
        pathname === base ||
        pathname.startsWith(`${base}/list`) ||
        pathname.startsWith(`${base}/activity`) ||
        pathname.startsWith(`${base}/welcome`),
    });
    if (nav.kind === 'trip' && nav.organizer)
      tabs.push({
        href: `${base}/plan`,
        label: t('tripNav.plan'),
        Icon: SquarePen,
        active: pathname.startsWith(`${base}/plan`),
      });
    tabs.push({
      href: `${base}/todo`,
      label: t('tripNav.todo'),
      Icon: ListChecks,
      active: pathname.startsWith(`${base}/todo`),
      badge: nav.kind === 'trip' ? <OpenCount tripId={nav.tripId} /> : null,
    });
  } else {
    tabs.push({
      href: '/trips/new',
      label: t('nav.newTrip'),
      Icon: CalendarRange,
      active: pathname === '/trips/new',
    });
  }

  return (
    <>
      <nav
        aria-label={t('nav.main')}
        className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <ul className="glass pointer-events-auto mx-auto flex max-w-lg items-stretch justify-around rounded-[1.75rem] px-1.5 py-1.5 shadow-raised">
          {tabs.map(({ href, label, Icon, active, badge }) => (
            <li key={href} className="flex flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-1 text-xs font-semibold transition-colors',
                  active ? 'text-primary' : 'text-text-muted hover:text-text',
                )}
              >
                <span className="relative">
                  <Icon
                    aria-hidden
                    className="size-6"
                    strokeWidth={2.1}
                    fill="currentColor"
                    fillOpacity={active ? 0.22 : 0.12}
                  />
                  {badge}
                </span>
                {label}
                {active ? (
                  <span
                    aria-hidden
                    className="absolute -bottom-1.5 h-1 w-10 rounded-pill bg-primary"
                  />
                ) : null}
              </Link>
            </li>
          ))}
          <li className="flex flex-1">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className={cx(
                'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-1 text-xs font-semibold transition-colors',
                inSheet ? 'text-primary' : 'text-text-muted hover:text-text',
              )}
            >
              <Settings
                aria-hidden
                className="size-6"
                strokeWidth={2.1}
                fill="currentColor"
                fillOpacity={inSheet ? 0.22 : 0.12}
              />
              {t('nav.settings')}
              {inSheet ? (
                <span
                  aria-hidden
                  className="absolute -bottom-1.5 h-1 w-10 rounded-pill bg-primary"
                />
              ) : null}
            </button>
          </li>
        </ul>
      </nav>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('nav.settings')}
        closeLabel={t('nav.close')}
      >
        <div className="flex flex-col gap-6">
          {nav.kind === 'trip' && nav.organizer ? (
            <SheetSection title={t('nav.organize')}>
              <SheetLink
                href={`${base}/people`}
                Icon={Users}
                tone="bg-[#E4ECFF] text-[#2F4BD0]"
                onNavigate={() => setOpen(false)}
              >
                {t('tripNav.people')}
              </SheetLink>
              <SheetLink
                href={`${base}/dashboard`}
                Icon={ChartPie}
                tone="bg-[#E3F7EE] text-[#0E7A5A]"
                onNavigate={() => setOpen(false)}
              >
                {t('tripNav.dashboard')}
              </SheetLink>
              <SheetLink
                href={`${base}/partners`}
                Icon={Handshake}
                tone="bg-[#FFF0DC] text-[#9A4A00]"
                onNavigate={() => setOpen(false)}
              >
                {t('tripNav.partners')}
              </SheetLink>
              <SheetLink
                href={`${base}/settings`}
                Icon={SlidersHorizontal}
                tone="bg-[#F1E9FF] text-[#6B3FC4]"
                onNavigate={() => setOpen(false)}
              >
                {t('nav.tripSettings')}
              </SheetLink>
            </SheetSection>
          ) : null}
          {base ? (
            <SheetSection title={t('nav.thisTrip')}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(
                  [
                    ['list', Rows3, 'bg-[#E4F1FF] text-[#1764C0]', t('tripNav.list')],
                    ['photos', Camera, 'bg-[#FFE4EE] text-[#B4235A]', t('tripNav.photos')],
                    [
                      'documents',
                      FolderOpen,
                      'bg-[#E4EEFF] text-[#1F5FD6]',
                      t('tripNav.documents'),
                    ],
                    [
                      'directory',
                      UsersRound,
                      'bg-[#FFF0DC] text-[#9A4A00]',
                      t('tripNav.directory'),
                    ],
                    ['emergency', Siren, 'bg-[#FFE4E4] text-[#B3261E]', t('trip.emergency')],
                  ] as const
                ).map(([path, Icon, tone, label]) => (
                  <Link
                    key={path}
                    href={`${base}/${path}`}
                    onClick={() => setOpen(false)}
                    className="card flex min-h-24 flex-col items-start justify-between gap-2 p-3 font-semibold transition-transform active:scale-[0.98]"
                  >
                    <span
                      aria-hidden
                      className={cx('grid size-10 place-items-center rounded-control', tone)}
                    >
                      <Icon className="size-5" strokeWidth={2.2} />
                    </span>
                    {label}
                  </Link>
                ))}
              </div>
            </SheetSection>
          ) : null}
          <SheetSection title={t('nav.you')}>
            <SheetLink
              href="/profile"
              Icon={UserRound}
              tone="bg-[#E9ECF8] text-[#3A4570]"
              onNavigate={() => setOpen(false)}
            >
              {t('nav.profile')}
            </SheetLink>
          </SheetSection>
          <SheetSection title={t('appearance.title')}>
            <div className="card p-4">
              <AppearanceControls previewTheme={previewTheme} showThemePreview={showThemePreview} />
            </div>
          </SheetSection>
          <form action={signOut}>
            <Button type="submit" variant="secondary" className="w-full">
              <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
              {t('nav.signOut')}
            </Button>
          </form>
        </div>
      </Dialog>
    </>
  );
}

/** Open required to-dos for the member, as a small count on the To-dos tab. */
function OpenCount({ tripId }: { tripId: string }) {
  const t = useTranslations('nav');
  const { data } = useTimeline(tripId);
  const count = useMemo(
    () =>
      data
        ? buildPoints(data).reduce((n, p) => n + p.open.length, 0) + tripLevelOpen(data).length
        : 0,
    [data],
  );
  if (!count) return null;
  return (
    <>
      <span
        aria-hidden
        className="bg-cta absolute -end-2.5 -top-1.5 grid min-w-5 place-items-center rounded-pill px-1 text-[0.7rem] font-extrabold leading-5 text-on-cta"
      >
        {count > 9 ? '9+' : count}
      </span>
      <span className="sr-only">{t('openCount', { count })}</span>
    </>
  );
}

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-text-muted">{title}</h3>
      {children}
    </section>
  );
}

function SheetLink({
  href,
  Icon,
  tone,
  onNavigate,
  children,
}: {
  href: string;
  Icon: LucideIcon;
  /** Tile colours: fixed, like the icons in design/. */
  tone: string;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="card flex min-h-14 items-center gap-3 px-3 py-2 font-semibold transition-transform active:scale-[0.99]"
    >
      <span aria-hidden className={cx('grid size-10 place-items-center rounded-control', tone)}>
        <Icon className="size-5" strokeWidth={2.2} />
      </span>
      <span className="flex-1">{children}</span>
      <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
    </Link>
  );
}
