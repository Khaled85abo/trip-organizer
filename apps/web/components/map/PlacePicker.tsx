'use client';

import { Check, MapPin, Search, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { GeoPoint } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextInput } from '@/components/ui/Field';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { TripMap } from './TripMap';

interface Found {
  name: string;
  address?: string;
  geo: GeoPoint;
}

/**
 * Puts a place on the trip map: search by name (the server asks the
 * geocoder), or tap the map where it is. Filling the name and address from a
 * search result only fills fields that are still empty.
 */
export function PlacePicker({
  tripId,
  name,
  geo,
  onChange,
}: {
  tripId: string;
  /** The place's name as typed, to start the search with. */
  name: string;
  geo: GeoPoint | undefined;
  onChange: (patch: { geo: GeoPoint | undefined; name?: string; address?: string }) => void;
}) {
  const t = useTranslations('places');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(name);
  const [results, setResults] = useState<Found[] | null>(null);
  const [picked, setPicked] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setQuery(name);
    setResults(null);
    setPicked(geo ? { name, geo } : null);
    setError(null);
    setOpen(true);
  };

  const search = async () => {
    if (query.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await cloud<{ available: boolean; places: Found[] }>(
        'searchPlaces',
        { tripId, query: query.trim(), locale, ...(picked ? { near: picked.geo } : {}) },
        sessionToken,
      );
      if (!res.available) setError(t('searchOff'));
      setResults(res.places);
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
      {geo ? (
        <>
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-success/15 px-3 py-1.5 text-sm font-semibold text-text">
            <Check aria-hidden className="size-4 text-success" />
            {t('onMap')}
          </span>
          <Button variant="ghost" onClick={start}>
            {t('change')}
          </Button>
          <Button variant="ghost" onClick={() => onChange({ geo: undefined })}>
            <X aria-hidden className="size-4" />
            {t('remove')}
          </Button>
        </>
      ) : (
        <Button variant="secondary" onClick={start}>
          <MapPin aria-hidden className="size-4" />
          {t('putOnMap')}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={t('title')}
        description={t('body')}
        closeLabel={tc('close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {tc('cancel')}
            </Button>
            <Button
              disabled={!picked}
              onClick={() => {
                if (!picked) return;
                onChange({ geo: picked.geo, name: picked.name, address: picked.address });
                setOpen(false);
              }}
            >
              <Check aria-hidden className="size-4" />
              {t('use')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <TextInput
              aria-label={t('search')}
              placeholder={t('searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" variant="secondary" disabled={busy || query.trim().length < 2}>
              <Search aria-hidden className="size-4" />
              {t('search')}
            </Button>
          </form>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {results ? (
            results.length ? (
              <ul
                className="flex max-h-48 flex-col gap-1 overflow-y-auto"
                aria-label={t('results')}
              >
                {results.map((r) => (
                  <li key={`${r.geo.lat},${r.geo.lng}`}>
                    <button
                      type="button"
                      aria-pressed={picked?.geo === r.geo}
                      onClick={() => setPicked(r)}
                      className="flex w-full flex-col items-start rounded-card px-3 py-2 text-start hover:bg-surface-sunken aria-pressed:bg-primary-soft"
                    >
                      <span className="font-semibold text-text">{r.name}</span>
                      {r.address ? (
                        <span className="text-sm text-text-muted">{r.address}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">{t('noResults')}</p>
            )
          ) : null}
          <p className="text-sm text-text-muted">{t('tapHint')}</p>
          <TripMap
            label={t('mapLabel')}
            markers={
              picked ? [{ id: 'pick', geo: picked.geo, anchor: 'bottom', node: <PickPin /> }] : []
            }
            view={
              picked
                ? { key: `${picked.geo.lat},${picked.geo.lng}`, center: picked.geo, zoom: 16 }
                : { key: 'start', zoom: 4 }
            }
            onPick={(g) => setPicked({ name: picked?.name || name, geo: g })}
            className="h-72 rounded-card ring-1 ring-inset ring-border/60"
          />
        </div>
      </Dialog>
    </div>
  );
}

/** The chosen place: a glossy pin, as on the trip map. */
function PickPin() {
  return (
    <span aria-hidden className="flex flex-col items-center">
      <span className="grid size-10 place-items-center rounded-pill bg-accent text-on-accent shadow-raised ring-[3px] ring-surface-raised">
        <MapPin className="size-5" strokeWidth={2.4} />
      </span>
      <span className="-mt-1 size-2.5 rotate-45 bg-accent shadow-card" />
    </span>
  );
}
