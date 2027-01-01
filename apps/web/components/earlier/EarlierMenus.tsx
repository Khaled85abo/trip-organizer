'use client';

import { History } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText, plainName, type Course, type EarlierMenu } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { useEarlierMenus } from '@/lib/parse/earlier';

/**
 * A meal without a menu can start from one of an earlier trip
 * (docs/plans/close-at-hand.md, section 6). It only fills the form: the
 * organizer checks it with the restaurant, then saves.
 */
export function EarlierMenus({
  tripId,
  restaurant,
  empty,
  onPick,
}: {
  tripId: string;
  /** The restaurant of this meal, if it is known: its menu comes first. */
  restaurant: string;
  /** The meal has no courses yet. */
  empty: boolean;
  onPick: (courses: Course[]) => void;
}) {
  const t = useTranslations('earlier');
  const locale = useLocale();
  const format = useFormatter();
  const { data } = useEarlierMenus(tripId, empty);
  const [open, setOpen] = useState(false);
  const [taken, setTaken] = useState<EarlierMenu | null>(null);
  const day = (at: string) => format.dateTime(new Date(at), { dateStyle: 'medium' });

  if (!empty)
    return taken ? (
      <Notice tone="warning">{t('menuTaken', { name: taken.name, date: day(taken.at) })}</Notice>
    ) : null;
  if (!data?.length) return null;
  const mine = (menu: EarlierMenu) =>
    Boolean(restaurant) && plainName(menu.name) === plainName(restaurant);
  const menus = [...data].sort((a, b) => Number(mine(b)) - Number(mine(a)));
  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="secondary"
        className="w-fit"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <History aria-hidden className="size-4" />
        {t('menuButton')}
      </Button>
      {open ? (
        <ul className="flex flex-col gap-2">
          {menus.map((menu) => (
            <li key={menu.activityId}>
              <RowCard
                onClick={() => {
                  setTaken(menu);
                  setOpen(false);
                  onPick(menu.courses);
                }}
                label={t('menuPick', { name: menu.name, date: day(menu.at) })}
                leading={<RowArt art="cloche" className="size-11" />}
                meta={`${day(menu.at)} · ${pickText(menu.trip, locale)}`}
                title={menu.name}
                subtitle={
                  <span className="line-clamp-2">
                    {menu.courses
                      .flatMap((course) => course.dishes.map((dish) => pickText(dish.name, locale)))
                      .join(', ')}
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
