'use client';

import { Copy, Mail, Send, Share2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  plateFor,
  productionLocales,
  seasonAt,
  toLanguage,
  utcToZonedDate,
  type Language,
  type ScenePlate,
} from '@trip-organizer/shared';
import { useTripWeather } from '@/components/weather/WeatherSceneProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useFileUrls } from '@/lib/files/urls';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { postcardsKey } from '@/lib/parse/companions';
import { usePhotos } from '@/lib/parse/media';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { stepWeather } from '@/lib/weather/stepWeather';
import { activityArt } from '@/components/art/kinds';
import { PostcardCard } from './PostcardCard';

/**
 * *Send a postcard* from a step (docs/plans/day-companions.md, section 9).
 * The card shows the plate My Trip paints for the step's weather (or a fine
 * day of its season), the member's message and, if they pick one, their own
 * photo from the wall. It goes as a link to share or by email; the address is
 * never kept.
 */
export function SendPostcard({
  timeline,
  activity,
}: {
  timeline: Timeline;
  activity: TimelineActivity;
}) {
  const t = useTranslations('postcards');
  const [open, setOpen] = useState(false);
  if (!timeline.trip.settings.postcards || activity.status === 'cancelled') return null;
  return (
    <>
      <Button variant="secondary" className="w-fit" onClick={() => setOpen(true)}>
        <Mail aria-hidden className="size-4" />
        {t('send')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('send')}
        closeLabel={t('close')}
        size="lg"
      >
        <Composer timeline={timeline} activity={activity} />
      </Dialog>
    </>
  );
}

function Composer({ timeline, activity }: { timeline: Timeline; activity: TimelineActivity }) {
  const t = useTranslations('postcards');
  const tr = useTranslations();
  const locale = useLocale();
  const tz = timeline.trip.timeZone;
  const { data: weather } = useTripWeather(timeline.trip.id);
  const plates = useFileUrls('SceneSet', timeline.trip.sceneSetId, 'full');
  const { data: photos } = usePhotos(timeline.trip.id);
  const mine = (photos ?? []).filter(
    (p) => p.uploaderId === timeline.me.memberId && p.mediaType === 'photo' && !p.hidden,
  );
  const plate: ScenePlate | null = useMemo(() => {
    if (!timeline.trip.sceneSetId) return null;
    const w = stepWeather(
      weather,
      {
        startAt: activity.startAt,
        endAt: activity.endAt,
        allDay: activity.allDay,
        geo: activity.location?.geo ?? null,
      },
      timeline.trip.destinationGeo,
      tz,
      new Date(),
    );
    if (w) return plateFor(w.state);
    const lat = activity.location?.geo?.lat ?? timeline.trip.destinationGeo?.lat ?? 0;
    return plateFor({
      condition: 'clear',
      light: 'day',
      season: seasonAt(new Date(activity.startAt), tz, lat),
    });
  }, [weather, activity, timeline.trip.sceneSetId, timeline.trip.destinationGeo, tz]);
  const plateUrl = plates.data?.find((f) => f.slot === plate)?.url ?? null;

  const [message, setMessage] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [lang, setLang] = useState<Language>(toLanguage(locale));
  const create = useCloud<Record<string, unknown>, { url: string; emailed: boolean }>(
    'createPostcard',
    [postcardsKey],
  );
  const [copied, setCopied] = useState(false);
  const sent = create.data;

  const submit = (withEmail: boolean) =>
    create.mutate({
      tripId: timeline.trip.id,
      activityId: activity.id,
      message: message.trim(),
      locale: lang,
      ...(plate && plateUrl ? { plate } : {}),
      ...(photoId ? { photoId } : {}),
      ...(withEmail && email.trim() ? { email: email.trim() } : {}),
    });
  const share = async () => {
    if (!sent) return;
    if (navigator.share)
      await navigator.share({ url: sent.url, title: t('shareTitle') }).catch(() => undefined);
    else {
      await navigator.clipboard?.writeText(sent.url);
      setCopied(true);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PostcardCard
        id={activity.id}
        plate={plateUrl}
        photo={
          photoId ? (
            <SecureImage
              objectClass="Photo"
              objectId={photoId}
              alt=""
              className="aspect-square w-full object-cover"
            />
          ) : null
        }
        message={message.trim() || t('placeholder')}
        senderName={timeline.me.displayName.split(/\s+/)[0] || '—'}
        city={timeline.trip.destination ?? activity.location?.name ?? ''}
        place={activity.location?.name ?? null}
        date={utcToZonedDate(new Date(), tz)}
        art={activityArt(activity)}
      />
      {sent ? (
        <div className="flex flex-col gap-3">
          <Notice tone="success">{sent.emailed ? t('emailed') : t('ready')}</Notice>
          <p dir="ltr" className="break-all rounded-control bg-surface-sunken px-3 py-2 text-sm">
            {sent.url}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void share()}>
              {typeof navigator !== 'undefined' && 'share' in navigator ? (
                <Share2 aria-hidden className="size-4" />
              ) : (
                <Copy aria-hidden className="size-4" />
              )}
              {copied ? t('copied') : t('shareLink')}
            </Button>
            <Button asChild variant="ghost">
              <Link href={`/trips/${timeline.trip.id}/postcards`}>{t('mine')}</Link>
            </Button>
          </div>
          <p className="text-sm text-text-muted">{t('expires')}</p>
        </div>
      ) : (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('messageLabel')}</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={280}
              rows={3}
              dir="auto"
              className="rounded-control bg-surface-sunken p-3 text-base"
            />
            <span className="text-end text-xs text-text-muted">{message.length}/280</span>
          </label>
          {mine.length ? (
            <div role="group" aria-label={t('photoLabel')} className="flex flex-col gap-1.5">
              <span className="font-semibold">{t('photoLabel')}</span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {mine.slice(0, 20).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={photoId === p.id}
                    onClick={() => setPhotoId(photoId === p.id ? null : p.id)}
                    className={cx(
                      'size-16 shrink-0 overflow-hidden rounded-control ring-2',
                      photoId === p.id ? 'ring-primary' : 'ring-transparent',
                    )}
                  >
                    <SecureImage
                      objectClass="Photo"
                      objectId={p.id}
                      alt={p.caption ?? t('photoAlt')}
                      className="size-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('languageLabel')}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Language)}
              className="min-h-11 rounded-control bg-surface-sunken px-3"
            >
              {productionLocales.map((l) => (
                <option key={l} value={l} lang={l}>
                  {new Intl.DisplayNames([l], { type: 'language' }).of(l)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('emailLabel')}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={200}
              dir="ltr"
              autoComplete="off"
              className="min-h-11 rounded-control bg-surface-sunken px-4"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!message.trim() || create.isPending} onClick={() => submit(true)}>
              <Send aria-hidden className="size-4" />
              {email.trim() ? t('sendEmail') : t('makeLink')}
            </Button>
          </div>
          <p className="text-sm text-text-muted">{t('privacy')}</p>
          {create.error ? (
            <Notice tone="danger">{tr(errorKey(create.error) as 'errors.GENERIC')}</Notice>
          ) : null}
        </>
      )}
    </div>
  );
}
