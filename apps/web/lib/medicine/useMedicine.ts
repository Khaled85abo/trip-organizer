'use client';

import { useNow } from 'next-intl';
import { useMemo } from 'react';
import type { Timeline } from '@/lib/parse/timeline';
import { readLocal, useLocal, writeLocal } from '@/lib/storage/local';
import { buildPoints } from '@/lib/trip/points';
import { dosesOf, dueDoses, medicineKey, mealSteps, readBox, type MedicineBox } from './schedule';

const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/**
 * The member's medication reminders on this phone, and what is due now. No
 * request is made for any of it: the trip's own days and meals are enough.
 */
export function useMedicine(timeline: Timeline) {
  const now = useNow({ updateInterval: 30_000 });
  const key = medicineKey(timeline.me.userId, timeline.trip.id);
  const raw = useLocal(key);
  const box = useMemo(() => readBox(raw, phoneZone()), [raw]);
  const doses = useMemo(
    () => (box?.items.length ? dosesOf(box, timeline.trip, mealSteps(buildPoints(timeline))) : []),
    [box, timeline],
  );
  const due = useMemo(() => (box ? dueDoses(doses, box.done, now) : []), [box, doses, now]);

  /** Changes what is kept; false when the phone would not keep it (private mode, no space). */
  const change = (edit: (box: MedicineBox) => MedicineBox): boolean => {
    const before = readBox(readLocal(key), phoneZone());
    if (!before) return false;
    const next = JSON.stringify(edit(before));
    writeLocal(key, next);
    return readLocal(key) === next;
  };
  const answer = (doseId: string, as: 'taken' | 'left' | null) =>
    change((b) => {
      const { [doseId]: _before, ...rest } = b.done;
      return { ...b, done: as ? { ...rest, [doseId]: as } : rest };
    });
  return { now, box, doses, due, change, answer, forget: () => writeLocal(key, null) };
}
