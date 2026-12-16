'use client';

import { List, Route } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { cookieString } from '@/lib/appearance/preferences';
import { PLANNER_COOKIE, type PlannerStyle } from '@/lib/plan/plannerStyle';
import { PathPlanner } from './PathPlanner';
import { TimelineBuilder } from './TimelineBuilder';

/**
 * The Plan tab: the path planner or the list planner, as the organizer
 * prefers. The choice is a switch on both, remembered on this device.
 */
export function PlanScreen({
  tripId,
  initialStyle,
}: {
  tripId: string;
  initialStyle: PlannerStyle;
}) {
  const t = useTranslations('plan.style');
  const [style, setStyle] = useState(initialStyle);

  const choose = (next: PlannerStyle) => {
    setStyle(next);
    document.cookie = cookieString(PLANNER_COOKIE, next);
  };

  const switcher = (
    <SegmentedControl
      label={t('label')}
      value={style}
      onChange={choose}
      className="w-fit"
      options={[
        { value: 'path', label: t('path'), icon: <Route className="size-4" /> },
        { value: 'list', label: t('list'), icon: <List className="size-4" /> },
      ]}
    />
  );

  return style === 'path' ? (
    <PathPlanner tripId={tripId} switcher={switcher} />
  ) : (
    <TimelineBuilder tripId={tripId} switcher={switcher} />
  );
}
