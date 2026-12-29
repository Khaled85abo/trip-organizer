'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Check, MapPinned, Search, X } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  guideRoles,
  locationShareMinutes,
  type LocationAudience,
  type LocationShareMinutes,
  type SharedLocation,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Switch } from '@/components/ui/Field';
import { useSharingHere } from '@/components/help/Help';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import { useAppPathname } from '@/lib/navigation/place';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import {
  isLive,
  locationSharesKey,
  useLocationShares,
  type LocationShareItem,
} from '@/lib/parse/locationShares';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline, type RosterMember } from '@/lib/parse/timeline';

/**
 * Sharing a location with guides or members (docs/04-features.md#sharing-a-location).
 * The member picks who sees where they are (their guides, everyone on the
 * trip, or people they choose) and for how long. The position follows the
 * phone while the app is open on the device that started sharing.
 */
const deviceKey = (tripId: string) => `trip-organizer:location-share:${tripId}`;
const DEVICE_EVENT = 'trip-organizer:location-share';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(DEVICE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(DEVICE_EVENT, onChange);
  };
}

/** The share this device keeps up to date, if any. */
function useSharedFromHere(tripId: string) {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(deviceKey(tripId)),
    () => null,
  );
}

function setSharedFromHere(tripId: string, shareId: string | null) {
  if (shareId) localStorage.setItem(deviceKey(tripId), shareId);
  else localStorage.removeItem(deviceKey(tripId));
  window.dispatchEvent(new Event(DEVICE_EVENT));
}

function currentPosition(): Promise<SharedLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: Math.round(p.coords.accuracy),
        }),
      reject,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
}

/** The member's own live share, if any. */
export function useMyShare(tripId: string, options: { asMyself?: boolean } = {}) {
  const { data: timeline } = useTimeline(tripId, options);
  const { data: shares = [] } = useLocationShares(tripId, options);
  const now = useNow({ updateInterval: 30_000 });
  return shares.find((s) => s.memberId === timeline?.me.memberId && isLive(s, now)) ?? null;
}

/** "your guides", "everyone on the trip", "Mika and Sara", "your guides and Mika". */
export function useAudienceText(tripId: string) {
  const t = useTranslations('location');
  const { data: timeline } = useTimeline(tripId);
  const format = useFormatter();
  return (audience: LocationAudience) => {
    if (audience.everyone) return t('audience.everyone');
    const names = audience.members
      .map((id) => timeline?.roster.find((m) => m.id === id)?.displayName.split(/\s+/)[0])
      .filter((n): n is string => Boolean(n));
    const parts = [...(audience.guides ? [t('audience.guides')] : []), ...names];
    return format.list(parts, { type: 'conjunction' });
  };
}

export function useEndShare(tripId: string) {
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  return async (share: LocationShareItem) => {
    setSharedFromHere(tripId, null);
    await cloud('endLocationShare', { shareId: share.id }, sessionToken).catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: locationSharesKey(tripId) });
  };
}

export function ShareLocationSheet({
  tripId,
  open,
  onOpenChange,
}: {
  tripId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('location');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const { data: timeline } = useTimeline(tripId);
  const mine = useMyShare(tripId);
  const audienceText = useAudienceText(tripId);
  const endShare = useEndShare(tripId);

  const [guides, setGuides] = useState(mine?.audience.guides ?? true);
  const [everyone, setEveryone] = useState(mine?.audience.everyone ?? false);
  const [members, setMembers] = useState<string[]>(mine?.audience.members ?? []);
  const [minutes, setMinutes] = useState<LocationShareMinutes>(60);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = useMemo(
    () =>
      (timeline?.roster ?? [])
        .filter((m) => m.id !== timeline?.me.memberId && m.rsvp !== 'no')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [timeline],
  );
  const shown = others.filter((m) =>
    m.displayName.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const nobody = !guides && !everyone && members.length === 0;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const location = await currentPosition().catch(() => {
        throw new Error('LOCATION');
      });
      const result = await cloud<{ shareId: string }>(
        'shareLocation',
        { tripId, audience: { guides, everyone, members }, minutes, location },
        sessionToken,
      );
      setSharedFromHere(tripId, result.shareId);
      await queryClient.invalidateQueries({ queryKey: locationSharesKey(tripId) });
      onOpenChange(false);
    } catch (err) {
      setError(
        (err as Error).message === 'LOCATION'
          ? t('noLocation')
          : (errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC')),
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = (member: RosterMember) =>
    setMembers((list) =>
      list.includes(member.id) ? list.filter((id) => id !== member.id) : [...list, member.id],
    );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('body')}
      closeLabel={tc('close')}
      footer={
        <>
          {mine ? (
            <Button
              variant="ghost"
              onClick={() => void endShare(mine).then(() => onOpenChange(false))}
            >
              <X aria-hidden className="size-4" />
              {t('stop')}
            </Button>
          ) : null}
          <Button onClick={() => void start()} disabled={busy || nobody}>
            <MapPinned aria-hidden className="size-4" />
            {busy ? t('starting') : mine ? t('update') : t('start')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {mine ? (
          <Notice tone="info">
            {t('sharingNow', {
              who: audienceText(mine.audience),
              until: format.dateTime(new Date(mine.sharingUntil), {
                hour: 'numeric',
                minute: '2-digit',
              }),
            })}
          </Notice>
        ) : null}

        <section className="flex flex-col gap-3">
          <h3 className="font-semibold">{t('whoTitle')}</h3>
          <Switch
            label={t('guides')}
            description={t('guidesHint')}
            checked={guides}
            onChange={setGuides}
          />
          <Switch
            label={t('everyone')}
            description={t('everyoneHint')}
            checked={everyone}
            onChange={setEveryone}
          />
        </section>

        {!everyone && others.length ? (
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">{t('chooseTitle')}</h3>
            {others.length > 8 ? (
              <label className="relative">
                <span className="sr-only">{t('search')}</span>
                <Search
                  aria-hidden
                  className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('search')}
                  className="h-11 w-full rounded-pill bg-surface ps-10 pe-4 text-text ring-1 ring-inset ring-border/70"
                />
              </label>
            ) : null}
            <ul className="flex max-h-64 flex-col overflow-y-auto rounded-card ring-1 ring-inset ring-border/60">
              {shown.map((member) => {
                const on = members.includes(member.id);
                return (
                  <li key={member.id} className="border-b border-border/50 last:border-b-0">
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        onChange={() => toggle(member)}
                      />
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center rounded-pill bg-primary-soft text-sm font-extrabold text-on-primary-soft"
                      >
                        {initials(member.displayName)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-text">
                          {member.displayName}
                        </span>
                        {(guideRoles as readonly string[]).includes(member.role) ? (
                          <span className="block text-xs text-text-muted">{t('guideLabel')}</span>
                        ) : null}
                      </span>
                      <span
                        aria-hidden
                        className={cx(
                          'grid size-6 shrink-0 place-items-center rounded-pill ring-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-focus',
                          on ? 'bg-primary text-on-primary ring-primary' : 'ring-border-strong/50',
                        )}
                      >
                        {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('howLong')}</h3>
          <div role="radiogroup" aria-label={t('howLong')} className="flex flex-wrap gap-2">
            {locationShareMinutes.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={minutes === m}
                onClick={() => setMinutes(m)}
                className={cx(
                  'rounded-pill px-4 py-2 text-sm font-bold transition-colors',
                  minutes === m
                    ? 'bg-primary text-on-primary shadow-card'
                    : 'bg-surface text-text ring-1 ring-inset ring-border/70',
                )}
              >
                {m < 60 ? t('minutes', { count: m }) : t('hours', { count: m / 60 })}
              </button>
            ))}
          </div>
        </section>

        <p className="text-sm text-text-muted">{t('privacy')}</p>
        {nobody ? <Notice tone="warning">{t('nobody')}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * Keeps the member's shared location current from the device that started
 * it, on every trip page, and shows a slim bar with Stop (the Map tab shows
 * its own pill).
 */
export function LocationShareKeeper({ tripId }: { tripId: string }) {
  const t = useTranslations('location');
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const mine = useMyShare(tripId, { asMyself: true });
  const fromHere = useSharedFromHere(tripId);
  const pathname = useAppPathname();
  const audienceText = useAudienceText(tripId);
  const endShare = useEndShare(tripId);
  const lastSent = useRef(0);
  const following = mine && mine.id === fromHere ? mine.id : null;
  // The help bar sits in the same place; this one rises above it when both are on.
  const helpBar = Boolean(useSharingHere(tripId));

  useEffect(() => {
    if (!following || !('geolocation' in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - lastSent.current < 20_000) return;
        lastSent.current = Date.now();
        void cloud(
          'updateLocationShare',
          {
            shareId: following,
            location: {
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: Math.round(p.coords.accuracy),
            },
          },
          sessionToken,
        ).catch(() => setSharedFromHere(tripId, null));
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [following, sessionToken, tripId]);

  if (!mine || pathname.endsWith('/map')) return null;
  return (
    <div
      role="status"
      className={cx(
        'no-print glass fixed inset-x-3 z-30 mx-auto flex max-w-md items-center gap-3 rounded-pill py-2 ps-4 pe-2 shadow-raised',
        helpBar ? 'bottom-[8.5rem]' : 'bottom-24',
      )}
    >
      <span aria-hidden className="relative grid size-3 place-items-center">
        <span className="absolute size-3 animate-ping rounded-pill bg-primary/50 motion-reduce:animate-none" />
        <span className="size-2.5 rounded-pill bg-primary" />
      </span>
      <p className="min-w-0 flex-1 text-sm font-semibold text-text">
        {t('sharingBar', {
          who: audienceText(mine.audience),
          until: format.dateTime(new Date(mine.sharingUntil), {
            hour: 'numeric',
            minute: '2-digit',
          }),
        })}
      </p>
      <Button variant="secondary" onClick={() => void endShare(mine)}>
        <X aria-hidden className="size-4" />
        {t('stop')}
      </Button>
    </div>
  );
}
