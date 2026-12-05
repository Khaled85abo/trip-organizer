'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import {
  facilitiesForNeed,
  facilityGroups,
  facilityStatuses,
  facilityNeeds,
  terrains,
  type ActivityFacilities,
  type FacilityEntry,
  type FacilityKind,
  type FacilityNeed,
  type FacilityStatus,
  type Terrain,
} from '@trip-organizer/shared';
import { Field, Select, TextArea, TextInput } from '@/components/ui/Field';
import { cx } from '@/lib/cx';
import { FacilityIcon } from './meta';

/**
 * Describing facilities (docs/04-features.md#facilities-for-access-and-health):
 * one row per facility with Yes / Partly / No, and where it is or what to
 * know once it is set. Facilities members need (counts from their shared
 * profiles) are marked, so the organizer knows what to find out first.
 */
export type FacilitiesValue = Partial<ActivityFacilities> & { items: FacilityEntry[] };

/** Removes blanks so the value passes the strict shared schema; undefined when empty. */
export function cleanFacilities(value: FacilitiesValue | undefined) {
  if (!value) return undefined;
  const items = value.items.map((e) => ({
    kind: e.kind,
    status: e.status,
    ...(e.note?.trim() ? { note: e.note.trim() } : {}),
    ...(e.distanceMeters !== undefined && Number.isFinite(e.distanceMeters)
      ? { distanceMeters: Math.round(e.distanceMeters) }
      : {}),
  }));
  const note = value.note?.trim();
  const out = {
    items,
    ...(value.terrain ? { terrain: value.terrain } : {}),
    ...(value.walkMeters ? { walkMeters: Math.round(value.walkMeters) } : {}),
    ...(note ? { note } : {}),
  };
  return items.length || out.terrain || out.walkMeters || out.note ? out : undefined;
}

/** How many members need each facility, from the per-need counts. */
export function membersNeeding(needs: Partial<Record<FacilityNeed, number>> | undefined) {
  const count = new Map<FacilityKind, number>();
  for (const need of facilityNeeds) {
    const n = needs?.[need] ?? 0;
    if (!n) continue;
    for (const kind of facilitiesForNeed[need]) count.set(kind, Math.max(count.get(kind) ?? 0, n));
  }
  return count;
}

export function FacilitiesEditor({
  value,
  onChange,
  kinds,
  needs,
  withWalk = true,
  defaultOpen,
  title,
  hint,
}: {
  value: FacilitiesValue | undefined;
  onChange: (value: FacilitiesValue) => void;
  /** Only these facilities (the group's own support offers fewer). */
  kinds?: readonly FacilityKind[];
  needs?: Partial<Record<FacilityNeed, number>>;
  withWalk?: boolean;
  defaultOpen?: boolean;
  title?: string;
  hint?: string;
}) {
  const t = useTranslations('facilities');
  const id = useId();
  const current: FacilitiesValue = value ?? { items: [] };
  const needed = membersNeeding(needs);
  const [open, setOpen] = useState(
    defaultOpen ?? (current.items.length > 0 || needed.size > 0 || Boolean(current.terrain)),
  );

  const entry = (kind: FacilityKind) => current.items.find((e) => e.kind === kind);
  const setEntry = (kind: FacilityKind, patch: Partial<FacilityEntry> | null) => {
    const others = current.items.filter((e) => e.kind !== kind);
    const before = entry(kind);
    const items =
      patch === null
        ? others
        : [...others, { ...(before ?? { kind, status: 'yes' as FacilityStatus }), ...patch, kind }];
    onChange({ ...current, items });
  };

  const groups = (Object.keys(facilityGroups) as (keyof typeof facilityGroups)[])
    .map((group) => ({
      group,
      kinds: (facilityGroups[group] as readonly FacilityKind[]).filter(
        (k) => !kinds || kinds.includes(k),
      ),
    }))
    .filter((g) => g.kinds.length);

  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-between gap-3 rounded-card text-start"
      >
        <span>
          <span className="block font-semibold text-text">{title ?? t('editor.title')}</span>
          <span className="block text-sm text-text-muted">
            {t('editor.summary', { count: current.items.length })}
            {needed.size ? ` · ${t('editor.neededSummary', { count: needed.size })}` : ''}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cx(
            'size-5 shrink-0 text-text-muted transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <div id={`${id}-body`} className="flex flex-col gap-5">
          <p className="text-sm text-text-muted">{hint ?? t('editor.hint')}</p>
          {groups.map(({ group, kinds: groupKinds }) => (
            <fieldset key={group} className="flex min-w-0 flex-col gap-1">
              <legend className="mb-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
                {t(`groups.${group}`)}
              </legend>
              <ul className="flex flex-col divide-y divide-border/60">
                {groupKinds.map((kind) => {
                  const e = entry(kind);
                  const count = needed.get(kind);
                  return (
                    <li key={kind} className="flex flex-col gap-2 py-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <FacilityIcon kind={kind} className="size-9" />
                        <span className="min-w-[9rem] flex-1">
                          <span className="block font-bold leading-tight text-text">
                            {t(`kinds.${kind}`)}
                          </span>
                          {count ? (
                            <span className="block text-xs font-bold text-primary">
                              {t('editor.needed', { count })}
                            </span>
                          ) : null}
                        </span>
                        <StatusChoice
                          className="w-full sm:w-auto"
                          label={t(`kinds.${kind}`)}
                          value={e?.status ?? null}
                          onChange={(status) => setEntry(kind, status === null ? null : { status })}
                        />
                      </div>
                      {e ? (
                        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 sm:ps-12">
                          <TextInput
                            aria-label={t('editor.noteFor', { facility: t(`kinds.${kind}`) })}
                            placeholder={t('editor.notePlaceholder')}
                            value={e.note ?? ''}
                            maxLength={160}
                            onChange={(ev) => setEntry(kind, { note: ev.target.value })}
                          />
                          <TextInput
                            type="number"
                            min={0}
                            max={20000}
                            inputMode="numeric"
                            aria-label={t('editor.distanceFor', { facility: t(`kinds.${kind}`) })}
                            placeholder={t('editor.distancePlaceholder')}
                            value={e.distanceMeters ?? ''}
                            onChange={(ev) =>
                              setEntry(kind, {
                                distanceMeters:
                                  ev.target.value === '' ? undefined : Number(ev.target.value),
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}

          {withWalk ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('editor.terrain')} optional optionalLabel={t('editor.optional')}>
                <Select
                  value={current.terrain ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...current,
                      terrain: (e.target.value || undefined) as Terrain | undefined,
                    })
                  }
                >
                  <option value="">{t('editor.terrainUnset')}</option>
                  {terrains.map((terrain) => (
                    <option key={terrain} value={terrain}>
                      {t(`terrains.${terrain}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('editor.walk')} optional optionalLabel={t('editor.optional')}>
                <TextInput
                  type="number"
                  min={0}
                  max={50000}
                  inputMode="numeric"
                  value={current.walkMeters ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...current,
                      walkMeters: e.target.value === '' ? undefined : Number(e.target.value),
                    })
                  }
                />
              </Field>
              <Field
                label={t('editor.note')}
                optional
                optionalLabel={t('editor.optional')}
                className="sm:col-span-2"
              >
                <TextArea
                  value={current.note ?? ''}
                  maxLength={300}
                  onChange={(e) => onChange({ ...current, note: e.target.value })}
                />
              </Field>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Not set / Yes / Partly / No, as a small radio group. */
function StatusChoice({
  label,
  value,
  onChange,
  className,
}: {
  className?: string;
  label: string;
  value: FacilityStatus | null;
  onChange: (value: FacilityStatus | null) => void;
}) {
  const t = useTranslations('facilities.choice');
  const options: (FacilityStatus | null)[] = [null, ...facilityStatuses];
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('flex shrink-0 rounded-pill bg-surface-sunken p-0.5', className)}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <button
            key={option ?? 'unset'}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option)}
            className={cx(
              'min-w-11 flex-1 rounded-pill px-2.5 py-1.5 text-xs font-bold transition-colors sm:flex-none',
              selected
                ? option === 'yes'
                  ? 'bg-success text-on-success shadow-card'
                  : option === 'limited'
                    ? 'bg-warning text-on-warning shadow-card'
                    : option === 'no'
                      ? 'bg-text text-surface-raised shadow-card'
                      : 'bg-surface-raised text-text shadow-card'
                : 'text-text-muted hover:text-text',
            )}
          >
            {t(option ?? 'unset')}
          </button>
        );
      })}
    </div>
  );
}
