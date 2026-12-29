'use client';

import { Camera, Check, LocateFixed } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { pickText, type GeoPoint } from '@trip-organizer/shared';
import { UploadButton } from '@/components/files/UploadButton';
import { TripMap, type MapView } from '@/components/map/TripMap';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Select, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { photosKey } from '@/lib/parse/media';
import { pinsKey } from '@/lib/parse/sharedMoments';
import type { Timeline } from '@/lib/parse/timeline';
import { HeartPin } from './MapPins';

/**
 * Putting a place on the group's map (docs/plans/shared-moments.md, section
 * 3): a tap on the map, where the member is now, or the place of a step (the
 * way in without a pointer). Where the phone is stays on the phone until
 * they save it as the place.
 */
export function PinComposer({
  timeline,
  start,
  onClose,
}: {
  timeline: Timeline;
  start: MapView;
  onClose: () => void;
}) {
  const t = useTranslations('ourMap');
  const tr = useTranslations();
  const locale = useLocale();
  const tripId = timeline.trip.id;
  const save = useCloud('addMapPin', [pinsKey(tripId), photosKey(tripId)]);
  const [geo, setGeo] = useState<GeoPoint | null>(null);
  const [view, setView] = useState<MapView>(start);
  const [text, setText] = useState('');
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [noPosition, setNoPosition] = useState(false);
  const moves = useRef(0);
  const steps = timeline.activities.filter((a) => a.location?.geo);

  const goTo = (at: GeoPoint) => {
    setGeo(at);
    setView({ key: `pick:${++moves.current}`, center: at, zoom: 16 });
  };
  const here = () => {
    setNoPosition(false);
    if (!('geolocation' in navigator)) return setNoPosition(true);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        goTo({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => {
        setLocating(false);
        setNoPosition(true);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('addTitle')}
      description={t('addBody')}
      closeLabel={tr('common.close')}
      footer={
        <Button
          disabled={!geo || !text.trim() || save.isPending}
          onClick={() =>
            geo &&
            save.mutate(
              { tripId, geo, text: text.trim(), ...(uploadId ? { uploadId } : {}) },
              { onSuccess: onClose },
            )
          }
        >
          {t('save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TripMap
          label={t('pickLabel')}
          markers={geo ? [{ id: 'pick', geo, node: <HeartPin label="" selected /> }] : []}
          view={view}
          onPick={setGeo}
          className="h-64 shrink-0 rounded-card ring-1 ring-inset ring-border/60"
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" onClick={here} disabled={locating} aria-busy={locating}>
            <LocateFixed aria-hidden className="size-4" />
            {t('here')}
          </Button>
          {steps.length ? (
            <Select
              aria-label={t('atStep')}
              className="min-w-0 sm:flex-1"
              value=""
              onChange={(e) => {
                const at = steps.find((a) => a.id === e.target.value)?.location?.geo;
                if (at) goTo(at);
              }}
            >
              <option value="">{t('atStep')}</option>
              {steps.map((a) => (
                <option key={a.id} value={a.id}>
                  {pickText(a.title, locale)}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
        {noPosition ? <Notice tone="warning">{t('noPosition')}</Notice> : null}
        <Field label={t('textLabel')}>
          <TextInput
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('textPlaceholder')}
            maxLength={140}
            dir="auto"
          />
        </Field>
        {uploadId ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-text">
            <Check aria-hidden className="size-4 text-success" />
            {t('photoReady')}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <UploadButton
              tripId={tripId}
              purpose="photo"
              label={t('addPhoto')}
              icon={<Camera aria-hidden className="size-4" />}
              onUploaded={(result) => setUploadId(result.uploadId)}
            />
            <p className="text-sm text-text-muted">{t('photoHint')}</p>
          </div>
        )}
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}
