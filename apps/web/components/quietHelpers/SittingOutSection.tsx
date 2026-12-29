'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import { SectionHeading } from '@/components/ui/PageHero';
import { useSittingOut } from '@/lib/parse/quietHelpers';

/**
 * Who sits out what is still to come, on the dashboard
 * (docs/plans/quiet-helpers.md, section 2). Nothing shows while everyone is in.
 */
export function SittingOutSection({ tripId, timeZone }: { tripId: string; timeZone?: string }) {
  const t = useTranslations('sitOut');
  const locale = useLocale();
  const format = useFormatter();
  const { data } = useSittingOut(tripId);
  if (!data?.length) return null;
  const steps = [...new Map(data.map((r) => [r.activityId, r])).values()];

  return (
    <section aria-labelledby="sitting-out" className="flex flex-col gap-3">
      <SectionHeading
        id="sitting-out"
        as="h2"
        title={t('dashboardTitle')}
        hint={t('dashboardHint')}
      />
      <ul className="flex flex-col gap-3">
        {steps.map((step) => (
          <li key={step.activityId} className="card flex flex-col gap-2 p-4 sm:p-5">
            <p className="font-bold text-text">
              {pickText(step.title, locale)}
              <span className="ms-2 text-sm font-medium text-text-muted">
                {format.dateTime(new Date(step.startAt), {
                  weekday: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone,
                })}
              </span>
            </p>
            <ul className="flex flex-col gap-1.5">
              {data
                .filter((r) => r.activityId === step.activityId)
                .map((r) => (
                  <li key={r.id} className="rounded-control bg-surface-sunken px-3 py-2 text-sm">
                    <span className="font-semibold">{r.name || '—'}</span>
                    {r.reason ? (
                      <span dir="auto" className="block italic">
                        “{r.reason}”
                      </span>
                    ) : null}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
