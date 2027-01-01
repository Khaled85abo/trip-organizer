'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Check, LocateFixed, MapPin, Navigation, Phone, Send, Ticket, X } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  guideRoles,
  shareDurations,
  type HelpKind,
  type SharedLocation,
  type ShareDuration,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { RowArt } from '@/components/ui/RowCard';
import { cx } from '@/lib/cx';
import { useAppPathname } from '@/lib/navigation/place';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import {
  directionsUrl,
  helpKey,
  isSharing,
  useHelpRequests,
  type HelpItem,
} from '@/lib/parse/help';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { ltr } from '@/lib/text/bidi';

/**
 * Help from the group's guides (docs/04-features.md#help-and-location-sharing).
 * A member who is lost shares where they are for a while; a member booking
 * their own ticket asks for a hand. Organizers and group guides are told at
 * once and see the member on the trip map while they share. A shared location
 * keeps updating from this device while the app is open, and stops by itself.
 */
const sharingStore = (tripId: string) => `trip-organizer:sharing:${tripId}`;
const SHARING_EVENT = 'trip-organizer:sharing';

function subscribeSharing(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(SHARING_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(SHARING_EVENT, onChange);
  };
}

/** The help request this device shares a location for, if any. */
export function useSharingHere(tripId: string) {
  return useSyncExternalStore(
    subscribeSharing,
    () => localStorage.getItem(sharingStore(tripId)),
    () => null,
  );
}

function setSharingHere(tripId: string, requestId: string | null) {
  if (requestId) localStorage.setItem(sharingStore(tripId), requestId);
  else localStorage.removeItem(sharingStore(tripId));
  window.dispatchEvent(new Event(SHARING_EVENT));
}

/** The device's position, once. */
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

/** The organizers and group guides a member's request goes to (not the member themself). */
export function useGuides(tripId: string) {
  const { data } = useTimeline(tripId);
  return (data?.roster ?? []).filter(
    (m) => (guideRoles as readonly string[]).includes(m.role) && m.id !== data?.me.memberId,
  );
}

function useHelpCall(tripId: string) {
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const tr = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async <T,>(name: string, params: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const result = await cloud<T>(name, params, sessionToken);
      await queryClient.invalidateQueries({ queryKey: helpKey(tripId) });
      return result;
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, setError };
}

const kindArt = { lost: 'pin', ticket: 'ticket', other: 'people' } as const;

/** Stop sharing, or "I'm fine now": for places that show a member's own request. */
export function useHelpActions(tripId: string) {
  const call = useHelpCall(tripId);
  return {
    busy: call.busy,
    stopSharing: async (requestId: string) => {
      setSharingHere(tripId, null);
      await call.run('stopSharingLocation', { requestId });
    },
    resolve: (requestId: string) => call.run('resolveHelpRequest', { requestId }),
  };
}

/** The sheet a member asks for help from. */
export function HelpSheet({
  tripId,
  open,
  onOpenChange,
  kind: presetKind,
  activityId,
}: {
  tripId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind?: HelpKind;
  activityId?: string;
}) {
  const t = useTranslations('help');
  const tc = useTranslations('common');
  const { data } = useTimeline(tripId);
  const guides = useGuides(tripId);
  const call = useHelpCall(tripId);
  const [kind, setKind] = useState<HelpKind | null>(presetKind ?? null);
  const [share, setShare] = useState(true);
  const [minutes, setMinutes] = useState<ShareDuration>(30);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState(data?.profile?.phone ?? '');
  const [locating, setLocating] = useState(false);
  const [sent, setSent] = useState(false);
  const sharing = kind === 'lost' && share;

  const reset = (next: boolean) => {
    if (!next) {
      setKind(presetKind ?? null);
      setSent(false);
      setMessage('');
      call.setError(null);
    }
    onOpenChange(next);
  };

  const send = async () => {
    if (!kind) return;
    let location: SharedLocation | undefined;
    if (sharing) {
      setLocating(true);
      location = await currentPosition().catch(() => undefined);
      setLocating(false);
      if (!location && !message.trim()) {
        call.setError(t('noLocation'));
        return;
      }
    }
    const result = await call.run<{ requestId: string }>('askForHelp', {
      tripId,
      kind,
      ...(activityId ? { activityId } : {}),
      ...(message.trim() ? { message: message.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(location ? { location, shareMinutes: minutes } : {}),
    });
    if (!result) return;
    if (location) setSharingHere(tripId, result.requestId);
    setSent(true);
  };

  const names = guides.map((g) => g.displayName.split(/\s+/)[0]).filter(Boolean);

  return (
    <Dialog
      open={open}
      onOpenChange={reset}
      title={t('title')}
      description={names.length ? t('goesTo', { names: names.join(', ') }) : t('noGuides')}
      closeLabel={tc('close')}
      footer={
        sent ? (
          <Button onClick={() => reset(false)}>{tc('close')}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => reset(false)}>
              {tc('cancel')}
            </Button>
            <Button
              onClick={() => void send()}
              disabled={!kind || call.busy || locating || !names.length}
            >
              {sharing ? (
                <LocateFixed aria-hidden className="size-4" />
              ) : (
                <Send aria-hidden className="size-4" />
              )}
              {locating ? t('locating') : sharing ? t('sendShare') : t('send')}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <Notice tone="success">
          <p className="font-semibold">{t('sent')}</p>
          <p>{sharing ? t('sentSharing') : t('sentBody')}</p>
        </Notice>
      ) : (
        <div className="flex flex-col gap-4">
          {!presetKind ? (
            <fieldset className="grid gap-2 sm:grid-cols-3">
              <legend className="mb-1 font-semibold">{t('what')}</legend>
              {(['lost', 'ticket', 'other'] as const).map((k) => (
                <label
                  key={k}
                  className={cx(
                    'flex cursor-pointer items-center gap-3 rounded-card p-3 ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus sm:flex-col sm:items-start',
                    kind === k ? 'bg-primary-soft ring-primary' : 'bg-surface-raised ring-border',
                  )}
                >
                  <input
                    type="radio"
                    name="help-kind"
                    checked={kind === k}
                    onChange={() => setKind(k)}
                    className="sr-only"
                  />
                  <RowArt art={kindArt[k]} className="size-10" />
                  <span className="font-bold text-text">{t(`kinds.${k}`)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {kind === 'lost' ? (
            <div className="flex flex-col gap-3">
              <Switch
                label={t('shareLocation')}
                description={t('shareLocationHint')}
                checked={share}
                onChange={setShare}
              />
              {share ? (
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="mb-1 text-sm font-semibold">{t('shareFor')}</legend>
                  {shareDurations.map((d) => (
                    <label
                      key={d}
                      className={cx(
                        'cursor-pointer rounded-pill px-3.5 py-1.5 text-sm font-semibold ring-1 ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
                        minutes === d
                          ? 'bg-primary text-on-primary ring-primary'
                          : 'bg-surface-raised text-text ring-border',
                      )}
                    >
                      <input
                        type="radio"
                        name="share-minutes"
                        checked={minutes === d}
                        onChange={() => setMinutes(d)}
                        className="sr-only"
                      />
                      {t('minutes', { n: d })}
                    </label>
                  ))}
                </fieldset>
              ) : null}
            </div>
          ) : null}
          {kind ? (
            <>
              <Field
                label={kind === 'lost' ? t('whereLabel') : t('messageLabel')}
                optional
                optionalLabel={tc('optional')}
              >
                <TextArea
                  value={message}
                  maxLength={500}
                  placeholder={t(`placeholders.${kind}`)}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </Field>
              <Field
                label={t('phone')}
                hint={t('phoneHint')}
                optional
                optionalLabel={tc('optional')}
              >
                <TextInput
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
            </>
          ) : null}
          {call.error ? <Notice tone="danger">{call.error}</Notice> : null}
        </div>
      )}
    </Dialog>
  );
}

/**
 * Keeps a shared location current from the device that started sharing,
 * on every trip page, until the time is up or the member stops. A slim bar
 * says it is on, with Stop beside it.
 */
export function SharingKeeper({ tripId }: { tripId: string }) {
  const t = useTranslations('help');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const { data: timeline } = useTimeline(tripId, { asMyself: true });
  const { data: requests = [] } = useHelpRequests(tripId, { asMyself: true });
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const stored = useSharingHere(tripId);
  const pathname = useAppPathname();
  const lastSent = useRef(0);

  const mine = requests.find(
    (r) =>
      r.id === stored &&
      r.memberId === timeline?.me.memberId &&
      r.status === 'open' &&
      r.sharingUntil &&
      Date.parse(r.sharingUntil) > now.getTime(),
  );

  useEffect(() => {
    if (!mine || !('geolocation' in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - lastSent.current < 20_000) return;
        lastSent.current = Date.now();
        void cloud(
          'updateHelpLocation',
          {
            requestId: mine.id,
            location: {
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: Math.round(p.coords.accuracy),
            },
          },
          sessionToken,
        ).catch(() => {
          // Sharing ended elsewhere (stopped, resolved, time up): stop here too.
          setSharingHere(tripId, null);
        });
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [mine, sessionToken, tripId]);

  // The Map tab shows the same state in its own floating pill.
  if (!mine?.sharingUntil || pathname.endsWith('/map')) return null;
  const stop = async () => {
    setSharingHere(tripId, null);
    await cloud('stopSharingLocation', { requestId: mine.id }, sessionToken).catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: helpKey(tripId) });
  };

  return (
    <div
      role="status"
      className="no-print glass fixed inset-x-3 bottom-24 z-30 mx-auto flex max-w-md items-center gap-3 rounded-pill py-2 ps-4 pe-2 shadow-raised"
    >
      <span aria-hidden className="relative grid size-3 place-items-center">
        <span className="absolute size-3 animate-ping rounded-pill bg-accent/60 motion-reduce:animate-none" />
        <span className="size-2.5 rounded-pill bg-accent" />
      </span>
      <p className="min-w-0 flex-1 text-sm font-semibold text-text">
        {t('sharingUntil', {
          when: format.dateTime(new Date(mine.sharingUntil), {
            hour: 'numeric',
            minute: '2-digit',
          }),
        })}
      </p>
      <Button variant="secondary" onClick={() => void stop()}>
        <X aria-hidden className="size-4" />
        {t('stop')}
      </Button>
    </div>
  );
}

function Ago({ at }: { at: string }) {
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  return <>{format.relativeTime(new Date(at), now)}</>;
}

/** A member's own open requests: what the guides were told, and "I'm fine now". */
export function MyHelp({ tripId }: { tripId: string }) {
  const t = useTranslations('help');
  const { data: timeline } = useTimeline(tripId);
  const { data: requests = [] } = useHelpRequests(tripId);
  const call = useHelpCall(tripId);
  const mine = requests.filter((r) => r.status === 'open' && r.memberId === timeline?.me.memberId);
  if (!mine.length) return null;
  return (
    <ul className="flex flex-col gap-2">
      {mine.map((r) => (
        <li key={r.id} className="card flex flex-wrap items-center gap-3 p-3">
          <RowArt art={kindArt[r.kind]} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-text">{t(`asked.${r.kind}`)}</p>
            <p className="text-sm text-text-muted">
              <Ago at={r.createdAt} />
              {isSharing(r) ? ` · ${t('locationShared')}` : ''}
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={call.busy}
            onClick={() => void call.run('resolveHelpRequest', { requestId: r.id })}
          >
            <Check aria-hidden className="size-4" />
            {t('fineNow')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** For organizers and group guides: who needs help, where they are, and "Sorted". */
export function GuideHelpList({
  tripId,
  requests,
  activityTitle,
  onShow,
  highlight,
  hideHeading = false,
}: {
  tripId: string;
  requests: HelpItem[];
  activityTitle: (id: string) => string | null;
  onShow: (request: HelpItem) => void;
  highlight?: string | null;
  /** In a dialog that already says it. */
  hideHeading?: boolean;
}) {
  const t = useTranslations('help');
  const call = useHelpCall(tripId);
  const open = requests.filter((r) => r.status === 'open');
  if (!open.length) return null;
  return (
    <section aria-labelledby="help-requests" className="flex flex-col gap-2">
      <h2
        id="help-requests"
        className={cx('text-lg font-extrabold text-text', hideHeading && 'sr-only')}
      >
        {t('requests', { count: open.length })}
      </h2>
      <ul className="flex flex-col gap-2">
        {open.map((r) => {
          const live = isSharing(r);
          const leg = r.activityId ? activityTitle(r.activityId) : null;
          return (
            <li
              key={r.id}
              className={cx(
                'card flex flex-col gap-2 p-3',
                highlight === r.id && 'ring-2 ring-accent',
              )}
            >
              <div className="flex items-center gap-3">
                <RowArt art={kindArt[r.kind]} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-text">
                    {t(`needs.${r.kind}`, { name: r.name })}
                    {leg ? <span className="font-normal text-text-muted"> · {leg}</span> : null}
                  </p>
                  <p className="text-sm text-text-muted">
                    <Ago at={r.createdAt} />
                    {r.location ? (
                      <>
                        {' · '}
                        {live ? t('liveSeen') : t('lastSeen')} <Ago at={r.location.at} />
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
              {r.message ? (
                <p dir="auto" className="text-sm text-text">
                  {r.message}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {r.location ? (
                  <>
                    <Button variant="secondary" onClick={() => onShow(r)}>
                      <MapPin aria-hidden className="size-4" />
                      {t('showOnMap')}
                    </Button>
                    <Button variant="ghost" asChild>
                      <a href={directionsUrl(r.location)} target="_blank" rel="noreferrer">
                        <Navigation aria-hidden className="size-4" />
                        {t('directions')}
                      </a>
                    </Button>
                  </>
                ) : null}
                {r.phone ? (
                  <Button variant="ghost" asChild>
                    <a href={`tel:${r.phone.replace(/[^+0-9]/g, '')}`}>
                      <Phone aria-hidden className="size-4" />
                      {t('call', { phone: ltr(r.phone) })}
                    </a>
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  disabled={call.busy}
                  onClick={() => void call.run('resolveHelpRequest', { requestId: r.id })}
                >
                  <Check aria-hidden className="size-4" />
                  {t('sorted')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {call.error ? <Notice tone="danger">{call.error}</Notice> : null}
    </section>
  );
}

/** "Ask a guide for help" as a button, opening the sheet (a leg's own-ticket help passes its kind). */
export function AskForHelpButton({
  tripId,
  kind,
  activityId,
  label,
  variant = 'secondary',
}: {
  tripId: string;
  kind?: HelpKind;
  activityId?: string;
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost';
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {kind === 'ticket' ? (
          <Ticket aria-hidden className="size-4" />
        ) : (
          <LocateFixed aria-hidden className="size-4" />
        )}
        {label}
      </Button>
      <HelpSheet
        tripId={tripId}
        open={open}
        onOpenChange={setOpen}
        {...(kind ? { kind } : {})}
        {...(activityId ? { activityId } : {})}
      />
    </>
  );
}
