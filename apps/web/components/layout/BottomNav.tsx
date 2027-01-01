'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import type { AppIconName } from '@/components/icons/catalog';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { useWeatherScene } from '@/components/weather/WeatherSceneProvider';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useAppPathname } from '@/lib/navigation/place';
import { useTimeline } from '@/lib/parse/timeline';
import { useCanStartTrips } from '@/lib/parse/trips';
import { usePreview } from '@/lib/preview/preview';
import { buildPoints, tripLevelOpen } from '@/lib/trip/points';
import { ProfileCard, SettingsYou } from './SettingsYou';

export type NavContext =
  | { kind: 'home' }
  | {
      kind: 'trip';
      tripId: string;
      organizer: boolean;
      /** Organizers and group guides (helpers): they can run a safety check. */
      guide?: boolean;
      /** The trip is over: the to-dos tab gives way to its photos and videos. */
      memories?: boolean;
    };

/**
 * The floating tab bar of design/: a frosted pill along the bottom edge with
 * Home, My trip, Map, To-dos and Settings (organizers also get Plan). Chat is
 * not here: it sits beside the bell at the top of every trip screen
 * (components/chat/ChatButton). Outside a
 * trip it is Home (upcoming and current trips), Old trips, New trip (for people
 * who may start trips) and Settings. Everything
 * else (organizer tools, the day list, the emergency card, profile,
 * appearance, sign-out) is one tap away in the Settings sheet.
 *
 * Each tab is a feature icon from the library (components/icons): the current
 * tab is active (ring, halo, a little larger) and live; open to-dos show as
 * the To-dos icon's badge, and that icon is live while any are open.
 */
export function BottomNav({
  nav: ownNav,
  user,
  signOut,
  previewTheme,
  showThemePreview,
}: {
  nav: NavContext;
  user: { name: string; email: string | null };
  /** The sign-out server action, bound to the locale (`everywhere` in the form: every device). */
  signOut: (formData: FormData) => Promise<void>;
  previewTheme: ThemeId | null;
  showThemePreview: boolean;
}) {
  const t = useTranslations();
  const pathname = useAppPathname();
  const [open, setOpen] = useState(false);
  const scene = useWeatherScene();
  const weather = scene?.active ? scene.state : null;
  // In a preview (lib/preview) the tabs and tools are those the others have.
  const persona = usePreview(ownNav.kind === 'trip' ? ownNav.tripId : null);
  const nav: NavContext =
    persona && ownNav.kind === 'trip'
      ? { ...ownNav, organizer: false, guide: persona.kind === 'guide' }
      : ownNav;
  const base = nav.kind === 'trip' ? `/trips/${nav.tripId}` : null;
  // Only organizers (and new accounts) start trips: members never see the tab.
  const canStartTrips = useCanStartTrips(!base);

  const sheetPaths = base
    ? [
        'people',
        'dashboard',
        'partners',
        'venues',
        'settings',
        'emergency',
        'report',
        'photos',
        'documents',
        'directory',
        'name-game',
        'facilities',
        'allergy-card',
        'today',
        'find',
        'packing',
        'safety',
        'passport',
        'postcards',
        'at-home',
        'questions',
        'medicine',
        'our-map',
        'prayer',
        'good-to-know',
        'soundtrack',
        'wishes',
        'receipts',
        'screens',
        'phones',
        'capsule',
        'book',
        'roll-call',
        'tags',
        'see-as',
      ].map((p) => `${base}/${p}`)
    : ['/profile'];
  const inSheet = sheetPaths.some((p) => pathname.startsWith(p));

  const tabs: {
    href: string;
    label: string;
    icon: AppIconName;
    active: boolean;
    /** Instead of a plain icon: one that counts something (the open to-dos). */
    render?: (active: boolean) => ReactNode;
  }[] = [
    { href: '/trips', label: t('nav.home'), icon: 'travel-info', active: pathname === '/trips' },
  ];
  if (base) {
    tabs.push({
      href: base,
      label: t('nav.myTrip'),
      icon: 'my-trip',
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
        icon: 'schedule',
        active: pathname.startsWith(`${base}/plan`),
      });
    tabs.push({
      href: `${base}/map`,
      label: t('tripNav.map'),
      icon: 'map',
      active: pathname.startsWith(`${base}/map`),
    });
    if (nav.kind === 'trip' && nav.memories)
      tabs.push({
        href: `${base}/photos`,
        label: t('tripNav.memories'),
        icon: 'photos',
        active: pathname.startsWith(`${base}/photos`),
      });
    else
      tabs.push({
        href: `${base}/todo`,
        label: t('tripNav.todo'),
        icon: 'confirmed',
        active: pathname.startsWith(`${base}/todo`),
        render:
          nav.kind === 'trip'
            ? (active) => <TodoIcon tripId={nav.tripId} active={active} />
            : undefined,
      });
  } else {
    // Outside trips, Home lists the upcoming and current trips and Old trips the rest.
    tabs.push({
      href: '/trips/past',
      label: t('nav.oldTrips'),
      icon: 'old-trips',
      active: pathname === '/trips/past',
    });
    if (canStartTrips)
      tabs.push({
        href: '/trips/new',
        label: t('nav.newTrip'),
        icon: 'trip-route',
        active: pathname === '/trips/new',
      });
  }

  return (
    <>
      <nav
        aria-label={t('nav.main')}
        className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <ul
          className="tabbar glass pointer-events-auto mx-auto flex max-w-lg items-stretch justify-around rounded-card px-1.5 py-1.5 shadow-raised"
          // My Trip dresses the tab bar for the weather (weather.css): snow caps, drops, moonlight…
          data-weather={weather?.condition}
          data-light={weather?.light}
          data-season={weather?.season}
        >
          {tabs.map(({ href, label, icon, active, render }) => (
            <li key={href} className="flex flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'weather-tab relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius-card)-0.375rem)] px-1 text-center text-xs leading-tight font-semibold transition-colors',
                  active ? 'text-primary' : 'text-text-muted hover:text-text',
                )}
              >
                {render ? render(active) : <TabIcon name={icon} active={active} />}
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
                'weather-tab relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius-card)-0.375rem)] px-1 text-center text-xs leading-tight font-semibold transition-colors',
                inSheet ? 'text-primary' : 'text-text-muted hover:text-text',
              )}
            >
              <TabIcon name="settings" active={inSheet} />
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
          {/* A preview shows what the others have, and their settings are their own. */}
          {persona ? null : <ProfileCard user={user} onNavigate={() => setOpen(false)} />}
          {nav.kind === 'trip' && nav.organizer ? (
            <SheetSection title={t('nav.organize')}>
              <SheetLink href={`${base}/people`} icon="profile" onNavigate={() => setOpen(false)}>
                {t('tripNav.people')}
              </SheetLink>
              <SheetLink
                href={`${base}/dashboard`}
                icon="explore"
                onNavigate={() => setOpen(false)}
              >
                {t('tripNav.dashboard')}
              </SheetLink>
              <SheetLink
                href={`${base}/partners`}
                icon="restaurant"
                onNavigate={() => setOpen(false)}
              >
                {t('tripNav.partners')}
              </SheetLink>
              <SheetLink href={`${base}/screens`} icon="photos" onNavigate={() => setOpen(false)}>
                {t('screens.title')}
              </SheetLink>
              <SheetLink
                href={`${base}/phones`}
                icon="achievements"
                onNavigate={() => setOpen(false)}
              >
                {t('inSync.title')}
              </SheetLink>
              <SheetLink href={`${base}/see-as`} icon="my-trip" onNavigate={() => setOpen(false)}>
                {t('preview.title')}
              </SheetLink>
              <SheetLink
                href={`${base}/settings`}
                icon="settings"
                onNavigate={() => setOpen(false)}
              >
                {t('nav.tripSettings')}
              </SheetLink>
              <SheetLink
                href={`${base}/roll-call`}
                icon="confirmed"
                onNavigate={() => setOpen(false)}
              >
                {t('rollCall.title')}
              </SheetLink>
              <SheetLink
                href={`${base}/tags`}
                icon="boarding-pass"
                onNavigate={() => setOpen(false)}
              >
                {t('tags.title')}
              </SheetLink>
              <SheetLink href={`${base}/receipts`} icon="payment" onNavigate={() => setOpen(false)}>
                {t('receipts.title')}
              </SheetLink>
              <SheetLink href={`${base}/safety`} icon="safety" onNavigate={() => setOpen(false)}>
                {t('safety.title')}
              </SheetLink>
            </SheetSection>
          ) : null}
          {base && nav.kind === 'trip' ? (
            <SheetSection title={t('nav.thisTrip')}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(
                  [
                    ['list', 'schedule', t('tripNav.list')],
                    ['photos', 'photos', t('tripNav.photos')],
                    ['book', 'old-trips', t('book.title')],
                    ['documents', 'boarding-pass', t('tripNav.documents')],
                    ['directory', 'profile', t('tripNav.directory')],
                    ['facilities', 'help', t('tripNav.facilities')],
                    ['our-map', 'favorites', t('ourMap.title')],
                    ['good-to-know', 'explore', t('goodToKnow.title')],
                    ['wishes', 'activities', t('wishes.title')],
                    ['soundtrack', 'rewards', t('soundtrack.title')],
                    ['questions', 'travel-info', t('questions.title')],
                    ['emergency', 'safety', t('trip.emergency')],
                    ['allergy-card', 'allergies', t('allergyCard.title')],
                    ['today', 'battery', t('todayPicture.tile')],
                    ['find', 'directions', t('find.title')],
                    ['packing', 'baggage', t('packing.title')],
                    ['medicine', 'notifications', t('medicine.title')],
                    ['prayer', 'schedule', t('prayer.title')],
                    ['passport', 'achievements', t('passport.title')],
                    ['postcards', 'photos', t('postcards.mine')],
                    ['at-home', 'travel-info', t('atHome.title')],
                    ['capsule', 'old-trips', t('capsule.title')],
                    // Group guides who are not organizers reach their tools here.
                    ...(nav.guide && !nav.organizer
                      ? ([
                          ['roll-call', 'confirmed', t('rollCall.title')],
                          ['safety', 'safety', t('safety.title')],
                        ] as const)
                      : []),
                  ] as const
                ).map(([path, icon, label]) => (
                  <SheetTile
                    key={path}
                    href={`${base}/${path}`}
                    icon={icon}
                    onNavigate={() => setOpen(false)}
                  >
                    {label}
                  </SheetTile>
                ))}
                {/* Organizers have it among their tools. */}
                {nav.organizer ? null : (
                  <ReceiptsTile tripId={nav.tripId} onNavigate={() => setOpen(false)} />
                )}
              </div>
            </SheetSection>
          ) : null}
          {persona ? (
            <Notice>{t('preview.ownSettings')}</Notice>
          ) : (
            <SettingsYou
              tripId={nav.kind === 'trip' ? nav.tripId : null}
              tripBase={base}
              previewTheme={previewTheme}
              showThemePreview={showThemePreview}
              signOut={signOut}
              onNavigate={() => setOpen(false)}
            />
          )}
        </div>
      </Dialog>
    </>
  );
}

/** A tab's icon: active (and live) when it is the current tab. */
function TabIcon({ name, active }: { name: AppIconName; active: boolean }) {
  return <AppIcon name={name} size="md" state={active ? 'active' : 'default'} live={active} />;
}

/** The To-dos tab: open required to-dos as the icon's badge, live while any are open. */
function TodoIcon({ tripId, active }: { tripId: string; active: boolean }) {
  const t = useTranslations('nav');
  const { data } = useTimeline(tripId);
  const count = useMemo(
    () =>
      data
        ? buildPoints(data).reduce((n, p) => n + p.open.length, 0) + tripLevelOpen(data).length
        : 0,
    [data],
  );
  if (!count) return <TabIcon name="confirmed" active={active} />;
  return (
    <>
      <AppIcon name="confirmed" size="md" state="attention" count={count} />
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

function SheetTile({
  href,
  icon,
  onNavigate,
  children,
}: {
  href: string;
  icon: AppIconName;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="card flex min-h-28 flex-col items-start justify-between gap-2 p-3 font-bold transition-transform active:scale-[0.98]"
    >
      <AppIcon name={icon} size="lg" />
      {children}
    </Link>
  );
}

/** *Receipts*, only where the organizers pay them back (docs/plans/in-good-company.md, section 7). */
function ReceiptsTile({ tripId, onNavigate }: { tripId: string; onNavigate: () => void }) {
  const t = useTranslations('receipts');
  const { data } = useTimeline(tripId);
  if (!data?.trip.receipts) return null;
  return (
    <SheetTile href={`/trips/${tripId}/receipts`} icon="payment" onNavigate={onNavigate}>
      {t('title')}
    </SheetTile>
  );
}

function SheetLink({
  href,
  icon,
  onNavigate,
  children,
}: {
  href: string;
  /** The feature icon of the screen it opens. */
  icon: AppIconName;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="card flex min-h-16 items-center gap-3 px-3 py-2 font-bold transition-transform active:scale-[0.99]"
    >
      <AppIcon name={icon} size="md" />
      <span className="flex-1">{children}</span>
      <ChevronRight aria-hidden className="size-5 text-text-muted rtl:-scale-x-100" />
    </Link>
  );
}
