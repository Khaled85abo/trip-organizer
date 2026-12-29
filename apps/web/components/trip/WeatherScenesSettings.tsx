'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Paintbrush, Pencil, Repeat, Trash2, X } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  SCENE_PLATE_SIZE,
  scenePlates,
  type ScenePlate,
  type SceneSetSummary,
} from '@trip-organizer/shared';
import { UploadButton } from '@/components/files/UploadButton';
import { GuideLink } from '@/components/guide/GuideLink';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { useFileUrls, type FileUrl } from '@/lib/files/urls';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, type TripInfo } from '@/lib/parse/timeline';
import { SettingsSection } from './SettingsSection';

/**
 * Weather scenes in trip settings (docs/plans/weather-scenes.md#5-art): the
 * twelve paintings of the city that My Trip shows behind the Journey, one per
 * kind of weather. An organizer uses a set already painted for a place near
 * the destination, or starts a new one and paints (uploads) its twelve plates.
 * Only the organizer who started a set changes it; everyone else uses it as is.
 */
interface SceneSetList {
  current: string | null;
  sets: SceneSetSummary[];
}

const setsKey = (tripId: string) => ['sceneSets', tripId] as const;

/** The painted plates of a set, by place. */
function usePlateUrls(setId: string): Map<string, FileUrl> {
  const { data } = useFileUrls('SceneSet', setId, 'thumb');
  const map = new Map<string, FileUrl>();
  for (const file of data ?? []) if (file.slot) map.set(file.slot, file);
  return map;
}

export function WeatherScenesSettings({ trip }: { trip: TripInfo }) {
  const t = useTranslations('settings.scenes');
  const tr = useTranslations();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const { data, isPending, isError } = useQuery({
    queryKey: setsKey(trip.id),
    queryFn: () => cloud<SceneSetList>('sceneSets', { tripId: trip.id }, sessionToken),
  });
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Runs a Cloud function and refreshes the sets, their paintings and the trip. Null when it failed. */
  const run = async <T,>(name: string, params: Record<string, unknown>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      const result = await cloud<T>(name, params, sessionToken);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: setsKey(trip.id) }),
        queryClient.invalidateQueries({ queryKey: ['file', 'SceneSet'] }),
        queryClient.invalidateQueries({ queryKey: timelineKey(trip.id) }),
      ]);
      return result;
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const current = data?.sets.find((s) => s.id === data.current) ?? null;

  return (
    <SettingsSection
      id="scenes-heading"
      title={t('title')}
      hint={t('body')}
      action={<GuideLink href="/guide/organizer/look" />}
    >
      {isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : isError || !data ? (
        <Notice tone="danger">{tr('errors.GENERIC')}</Notice>
      ) : current && !choosing ? (
        <CurrentSet
          key={current.id}
          trip={trip}
          set={current}
          busy={busy}
          onChoose={() => setChoosing(true)}
          onStop={() => void run('setTripSceneSet', { tripId: trip.id, setId: null })}
          onRename={(name) =>
            run('saveSceneSet', { tripId: trip.id, setId: current.id, name }).then(Boolean)
          }
          onPlate={(plate, uploadId) =>
            run<{ plates: ScenePlate[] }>('setScenePlate', {
              tripId: trip.id,
              setId: current.id,
              plate,
              uploadId,
            })
          }
        />
      ) : (
        <SetLibrary
          trip={trip}
          sets={data.sets}
          current={current}
          busy={busy}
          onUse={async (setId) => {
            if (await run('setTripSceneSet', { tripId: trip.id, setId })) setChoosing(false);
          }}
          onStart={async (name) => {
            if (await run('saveSceneSet', { tripId: trip.id, name })) setChoosing(false);
          }}
          onDelete={(set) => {
            if (window.confirm(t('confirmDelete', { name: set.name }))) {
              void run('deleteSceneSet', { setId: set.id });
            }
          }}
          onCancel={current ? () => setChoosing(false) : undefined}
        />
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </SettingsSection>
  );
}

/** The trip's set: its twelve places, the one in hand, and what can be done with it. */
function CurrentSet({
  trip,
  set,
  busy,
  onChoose,
  onStop,
  onRename,
  onPlate,
}: {
  trip: TripInfo;
  set: SceneSetSummary;
  busy: boolean;
  onChoose: () => void;
  onStop: () => void;
  onRename: (name: string) => Promise<boolean>;
  onPlate: (plate: ScenePlate, uploadId: string | null) => Promise<{ plates: ScenePlate[] } | null>;
}) {
  const t = useTranslations('settings.scenes');
  const tp = useTranslations('weather.plates');
  const urls = usePlateUrls(set.id);
  const painted = new Set(set.plates);
  // Start on the first place still to paint: that is where an organizer carries on.
  const [selected, setSelected] = useState<ScenePlate>(
    () => scenePlates.find((p) => !painted.has(p)) ?? scenePlates[0],
  );
  const [renaming, setRenaming] = useState(false);
  const missing = scenePlates.length - set.plates.length;

  const placePlate = async (plate: ScenePlate, uploadId: string | null) => {
    const result = await onPlate(plate, uploadId);
    if (!result || !uploadId) return;
    // Carry on with the next place still empty, in the order they are shown.
    const done = new Set(result.plates);
    const from = scenePlates.indexOf(plate);
    const next = [...scenePlates.slice(from + 1), ...scenePlates.slice(0, from)].find(
      (p) => !done.has(p),
    );
    if (next) setSelected(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold leading-snug text-text">{set.name}</span>
          <span className="text-sm text-text-muted">
            {t('count', { count: set.plates.length })} · {set.mine ? t('byYou') : t('shared')}
          </span>
        </div>
        <RowMenu
          label={t('more', { name: set.name })}
          items={[
            set.mine && {
              key: 'rename',
              label: t('rename'),
              icon: <Pencil aria-hidden className="size-4" />,
              onSelect: () => setRenaming(true),
            },
            {
              key: 'change',
              label: t('change'),
              icon: <Repeat aria-hidden className="size-4" />,
              onSelect: onChoose,
            },
            {
              key: 'stop',
              label: t('stopUsing'),
              icon: <X aria-hidden className="size-4" />,
              onSelect: onStop,
            },
          ]}
        />
      </div>

      {renaming ? (
        <NameForm
          initial={set.name}
          busy={busy}
          submitLabel={t('saveName')}
          onSubmit={async (name) => {
            if (await onRename(name)) setRenaming(false);
          }}
          onCancel={() => setRenaming(false)}
        />
      ) : null}

      <p className="text-sm text-text">
        {missing ? t('missing', { count: missing }) : t('complete')}
        {set.mine ? null : ` ${t('notYours')}`}
      </p>

      <ul className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6" aria-label={t('plates')}>
        {scenePlates.map((plate) => {
          const file = urls.get(plate);
          const isSelected = plate === selected;
          return (
            <li key={plate}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelected(plate)}
                className="group flex w-full flex-col items-center gap-1 rounded-control text-center outline-offset-2"
              >
                <span
                  className={cx(
                    'relative block aspect-[9/16] w-full overflow-hidden rounded-control bg-surface-sunken transition-shadow duration-150',
                    isSelected
                      ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface'
                      : 'ring-1 ring-inset ring-border/70 group-hover:ring-border-strong',
                  )}
                  style={file?.dominant ? { backgroundColor: file.dominant } : undefined}
                >
                  {file ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
                    <img
                      src={file.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover object-top"
                    />
                  ) : painted.has(plate) ? (
                    <Skeleton className="absolute inset-0 rounded-none" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-text-muted">
                      <ImagePlus aria-hidden className="size-4" />
                    </span>
                  )}
                </span>
                <span
                  className={cx(
                    'w-full truncate text-xs leading-tight',
                    isSelected ? 'font-bold text-text' : 'font-semibold text-text-muted',
                  )}
                >
                  {tp(`${plate}.title`)}
                </span>
                <span className="sr-only">
                  {painted.has(plate) ? t('painted') : t('notPainted')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <PlateDetail
        trip={trip}
        plate={selected}
        file={urls.get(selected)}
        painted={painted.has(selected)}
        mine={set.mine}
        busy={busy}
        onPlate={placePlate}
      />
    </div>
  );
}

/** One place of the set: what to paint there, when My Trip shows it, and its painting. */
function PlateDetail({
  trip,
  plate,
  file,
  painted,
  mine,
  busy,
  onPlate,
}: {
  trip: TripInfo;
  plate: ScenePlate;
  file: FileUrl | undefined;
  painted: boolean;
  mine: boolean;
  busy: boolean;
  onPlate: (plate: ScenePlate, uploadId: string | null) => Promise<void>;
}) {
  const t = useTranslations('settings.scenes');
  const tp = useTranslations('weather.plates');
  const title = tp(`${plate}.title`);
  const soft = file?.width && file.width < 1000;
  const wide = file?.width && file.height && file.width / file.height > 0.6;

  return (
    <section
      aria-label={title}
      className="flex gap-3 rounded-card bg-surface-sunken/60 p-3 ring-1 ring-inset ring-border/60 sm:gap-4 sm:p-4"
    >
      <span
        className="relative block aspect-[1290/2796] w-20 shrink-0 overflow-hidden rounded-control bg-surface-sunken sm:w-24"
        style={file?.dominant ? { backgroundColor: file.dominant } : undefined}
      >
        {file ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
          <img
            src={file.url}
            alt={t('preview', { title })}
            className="size-full object-cover object-top"
          />
        ) : painted ? (
          <Skeleton className="absolute inset-0 rounded-none" />
        ) : (
          <span className="absolute inset-0 grid place-items-center border border-dashed border-border-strong/60 text-text-muted rounded-control">
            <Paintbrush aria-hidden className="size-5" />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="font-bold leading-snug text-text">{title}</span>
        <span className="text-sm text-text">{tp(`${plate}.scene`)}</span>
        <span className="text-sm text-text-muted">
          {t('shownOn', { when: tp(`${plate}.when`) })}
        </span>
        {soft ? (
          <span className="text-sm text-text-muted">{t('soft', { width: file.width! })}</span>
        ) : null}
        {wide ? <span className="text-sm text-text-muted">{t('wide')}</span> : null}
        {mine ? (
          <>
            <div className="flex flex-wrap items-start gap-2 pt-1">
              <UploadButton
                tripId={trip.id}
                purpose="scene"
                label={painted ? t('replace') : t('add')}
                icon={<ImagePlus aria-hidden className="size-4" />}
                disabled={busy}
                onUploaded={({ uploadId }) => onPlate(plate, uploadId)}
              />
              {painted ? (
                <Button variant="ghost" disabled={busy} onClick={() => void onPlate(plate, null)}>
                  <Trash2 aria-hidden className="size-4" />
                  {t('remove')}
                </Button>
              ) : null}
            </div>
            {!painted ? (
              <span className="text-xs text-text-muted">{t('tips', SCENE_PLATE_SIZE)}</span>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

/** Sets to choose from: painted near the destination first, a new one, then other places. */
function SetLibrary({
  trip,
  sets,
  current,
  busy,
  onUse,
  onStart,
  onDelete,
  onCancel,
}: {
  trip: TripInfo;
  sets: SceneSetSummary[];
  current: SceneSetSummary | null;
  busy: boolean;
  onUse: (setId: string) => Promise<void>;
  onStart: (name: string) => Promise<void>;
  onDelete: (set: SceneSetSummary) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations('settings.scenes');
  const [starting, setStarting] = useState(false);
  const near = sets.filter((s) => s.near);
  const others = sets.filter((s) => !s.near);
  const row = (set: SceneSetSummary) => (
    <li key={set.id}>
      <SetRow
        set={set}
        inUse={set.id === current?.id}
        busy={busy}
        onUse={() => void onUse(set.id)}
        onDelete={() => onDelete(set)}
      />
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {!current ? <p className="text-sm text-text">{t('none')}</p> : null}

      {near.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-text">
            {trip.destination ? t('nearTitle', { place: trip.destination }) : t('nearNoPlace')}
          </h3>
          <ul className="flex flex-col gap-2">{near.map(row)}</ul>
        </div>
      ) : null}

      {starting ? (
        <NameForm
          initial={trip.destination ?? ''}
          busy={busy}
          label={t('name')}
          hint={t('nameHint')}
          submitLabel={t('create')}
          onSubmit={onStart}
          onCancel={() => setStarting(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={near.length ? 'secondary' : 'primary'}
            disabled={busy}
            onClick={() => setStarting(true)}
          >
            <Paintbrush aria-hidden className="size-4" />
            {t('start')}
          </Button>
          {onCancel && current ? (
            <Button variant="ghost" onClick={onCancel}>
              {t('keep', { name: current.name })}
            </Button>
          ) : null}
        </div>
      )}

      {others.length ? (
        <details className="group flex flex-col">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-primary">
            {t('others', { count: others.length })}
          </summary>
          <ul className="mt-1 flex flex-col gap-2">{others.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}

function SetRow({
  set,
  inUse,
  busy,
  onUse,
  onDelete,
}: {
  set: SceneSetSummary;
  inUse: boolean;
  busy: boolean;
  onUse: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations('settings.scenes');
  const format = useFormatter();
  const urls = usePlateUrls(set.id);
  const strip = set.plates.slice(0, 3);
  const where = set.near
    ? set.distanceKm !== null && set.distanceKm >= 1
      ? t('distance', { km: format.number(set.distanceKm, { maximumFractionDigits: 0 }) })
      : t('here')
    : set.place
      ? t('paintedFor', { place: set.place })
      : null;
  const details = [
    t('count', { count: set.plates.length }),
    where,
    set.trips === null ? null : t('usedOn', { count: set.trips }),
  ]
    .filter(Boolean)
    .join(' · ');

  // Phones show one painting and put Use under the text, so the details keep their width.
  return (
    <div className="flex items-start gap-3 rounded-card bg-surface-sunken/60 p-2.5 ring-1 ring-inset ring-border/60">
      <span aria-hidden className="flex shrink-0 gap-0.5">
        {(strip.length ? strip : [null]).map((plate, i) => {
          const file = plate ? urls.get(plate) : undefined;
          return (
            <span
              key={plate ?? i}
              className={cx(
                'relative block aspect-[9/16] w-9 overflow-hidden rounded-[0.5rem] bg-surface-sunken sm:w-7',
                i > 0 && 'hidden sm:block',
              )}
              style={file?.dominant ? { backgroundColor: file.dominant } : undefined}
            >
              {file ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
                <img src={file.url} alt="" className="size-full object-cover object-top" />
              ) : null}
            </span>
          );
        })}
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <span className="flex flex-col">
          <span className="font-bold leading-snug text-text">{set.name}</span>
          <span className="text-sm text-text-muted">{details}</span>
        </span>
        {inUse ? (
          <Badge tone="primary">{t('inUse')}</Badge>
        ) : (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={onUse}
            aria-label={t('useNamed', { name: set.name })}
          >
            {t('use')}
          </Button>
        )}
      </span>
      {set.mine && !inUse ? (
        <RowMenu
          label={t('more', { name: set.name })}
          items={[
            {
              key: 'delete',
              label: t('delete'),
              icon: <Trash2 aria-hidden className="size-4" />,
              tone: 'danger',
              onSelect: onDelete,
            },
          ]}
        />
      ) : null}
    </div>
  );
}

/** Names a new set, or renames one. */
function NameForm({
  initial,
  busy,
  label,
  hint,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: string;
  busy: boolean;
  label?: string;
  hint?: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations('settings.scenes');
  const tc = useTranslations('common');
  const [name, setName] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void onSubmit(name.trim());
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label={label ?? t('name')} hint={hint}>
        <TextInput
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          required
          autoFocus
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {tc('cancel')}
        </Button>
      </div>
    </form>
  );
}
