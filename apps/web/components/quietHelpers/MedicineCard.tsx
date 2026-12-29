'use client';

import { Check, Pill } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { useMedicine } from '@/lib/medicine/useMedicine';
import type { Timeline } from '@/lib/parse/timeline';
import { useDoseTime } from './useDoseTime';

/**
 * What is due now, on My Trip (docs/plans/quiet-helpers.md, section 5): from
 * 15 minutes before until the member answers. Nothing at all otherwise.
 */
export function MedicineCard({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('medicine');
  const { due, answer } = useMedicine(timeline);
  const doseTime = useDoseTime(timeline);
  if (!due.length) return null;
  return (
    <section
      aria-labelledby="medicine-due"
      className="card bg-surface-raised/92 flex flex-col gap-3 p-4 sm:p-5"
    >
      <h2 id="medicine-due" role="status" className="flex items-center gap-2 font-bold text-text">
        <Pill aria-hidden className="size-5 text-primary" />
        <Link href={`/trips/${timeline.trip.id}/medicine`} className="hover:underline">
          {t('due')}
        </Link>
      </h2>
      <ul className="flex flex-col divide-y divide-border/70">
        {due.map((dose) => (
          <li key={dose.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
            <span className="min-w-40 flex-1">
              <span className="block text-lg font-extrabold text-text">
                <bdi>{dose.medicine.name}</bdi>
              </span>
              <span className="text-sm text-text-muted">{doseTime(dose)}</span>
            </span>
            <span className="flex gap-2">
              <Button
                aria-label={t('takenLabel', { name: dose.medicine.name })}
                onClick={() => answer(dose.id, 'taken')}
              >
                <Check aria-hidden className="size-4" />
                {t('taken')}
              </Button>
              <Button
                variant="ghost"
                aria-label={t('leaveLabel', { name: dose.medicine.name })}
                onClick={() => answer(dose.id, 'left')}
              >
                {t('leave')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
