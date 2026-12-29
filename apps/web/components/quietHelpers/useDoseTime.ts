'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import type { Dose } from '@/lib/medicine/schedule';
import type { Timeline } from '@/lib/parse/timeline';

/** When a dose is due, in the trip's time: "09:00", or "19:30, with Dinner at the harbour". */
export function useDoseTime(timeline: Timeline) {
  const t = useTranslations('medicine');
  const locale = useLocale();
  const format = useFormatter();
  return (dose: Dose) => {
    const time = format.dateTime(dose.at, {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timeline.trip.timeZone,
    });
    const step = timeline.activities.find((a) => a.id === dose.activityId);
    return step ? t('atWithStep', { time, step: pickText(step.title, locale) }) : time;
  };
}
