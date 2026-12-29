'use client';

import { useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import { SectionHeading } from '@/components/ui/PageHero';
import { useMealCheckReport } from '@/lib/parse/companions';
import type { Timeline } from '@/lib/parse/timeline';

/**
 * The meal checks on the dashboard (docs/plans/day-companions.md, section 2):
 * per meal, how many said it was right and who said something was wrong,
 * with their line. Organizers only; nothing shows until someone answers.
 */
export function MealChecksSection({ tripId, timeline }: { tripId: string; timeline: Timeline }) {
  const t = useTranslations('mealCheck');
  const locale = useLocale();
  const { data } = useMealCheckReport(tripId);
  if (!data?.length) return null;
  const names = new Map(timeline.roster.map((m) => [m.id, m.displayName || '—']));
  const meals = timeline.activities.filter((a) => data.some((c) => c.activityId === a.id));

  return (
    <section aria-labelledby="meal-checks" className="flex flex-col gap-3">
      <SectionHeading
        id="meal-checks"
        as="h2"
        title={t('dashboardTitle')}
        hint={t('dashboardHint')}
      />
      <ul className="flex flex-col gap-3">
        {meals.map((meal) => {
          const rows = data.filter((c) => c.activityId === meal.id);
          const wrong = rows.filter((c) => !c.ok);
          return (
            <li key={meal.id} className="card flex flex-col gap-2 p-4 sm:p-5">
              <p className="font-bold text-text">{pickText(meal.title, locale)}</p>
              <p className="text-sm text-text-muted">
                {t('dashboardCounts', { ok: rows.length - wrong.length, wrong: wrong.length })}
              </p>
              {wrong.length ? (
                <ul className="flex flex-col gap-1.5">
                  {wrong.map((c) => (
                    <li key={c.id} className="rounded-control bg-surface-sunken px-3 py-2 text-sm">
                      <span className="font-semibold">{names.get(c.memberId) ?? '—'}</span>
                      {c.note ? (
                        <span dir="auto" className="block italic">
                          “{c.note}”
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
