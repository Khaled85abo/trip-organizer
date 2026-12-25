'use client';

import { CalendarPlus, Copy, Pencil, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { RowMenuItem } from '@/components/ui/RowMenu';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { draftFrom, inputFrom } from './ActivityEditor';

/**
 * What both planners do to a step besides editing it: duplicate it, copy it
 * to another day, delete it (after a confirmation that says what members
 * lose). The list and the path show the same menu.
 */
export function useStepTools({
  tripId,
  timeZone,
  tripDays,
  onChanged,
}: {
  tripId: string;
  timeZone: string;
  /** The trip's days (`YYYY-MM-DD`), first to last, for "Copy to day N". */
  tripDays: string[];
  /** After a copy (with its new id) or a delete. */
  onChanged: (activityId?: string) => void | Promise<void>;
}) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const [deleting, setDeleting] = useState<TimelineActivity | null>(null);

  const duplicate = async (activity: TimelineActivity, date?: string) => {
    const draft = draftFrom(activity, timeZone);
    const input = inputFrom(
      { ...draft, activityId: undefined, date: date ?? draft.date },
      tripId,
      timeZone,
    );
    const saved = await cloud<{ activityId?: string }>('saveActivity', input, sessionToken);
    await onChanged(saved?.activityId);
  };

  const remove = async () => {
    if (!deleting) return;
    await cloud('deleteActivity', { activityId: deleting.id }, sessionToken);
    setDeleting(null);
    await onChanged();
  };

  const menuItems = (activity: TimelineActivity, onEdit: () => void): RowMenuItem[] => [
    {
      key: 'edit',
      label: tc('edit'),
      icon: <Pencil className="size-4" />,
      onSelect: onEdit,
    },
    {
      key: 'duplicate',
      label: t('duplicate'),
      icon: <Copy className="size-4" />,
      onSelect: () => void duplicate(activity),
    },
    ...(tripDays.length > 1
      ? tripDays.map((date, i) => ({
          key: `copy-${date}`,
          label: t('copyToDay', { n: i + 1 }),
          icon: <CalendarPlus className="size-4" />,
          onSelect: () => void duplicate(activity, date),
        }))
      : []),
    {
      key: 'delete',
      label: tc('delete'),
      icon: <Trash2 className="size-4" />,
      tone: 'danger' as const,
      onSelect: () => setDeleting(activity),
    },
  ];

  const deleteDialog = (
    <Dialog
      open={Boolean(deleting)}
      onOpenChange={(open) => !open && setDeleting(null)}
      title={t('deleteTitle')}
      description={
        deleting ? t('deleteBody', { title: pickText(deleting.title, locale) }) : undefined
      }
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            {tc('cancel')}
          </Button>
          <Button variant="danger" onClick={() => void remove()}>
            <Trash2 aria-hidden className="size-4" />
            {tc('delete')}
          </Button>
        </>
      }
    >
      <p className="text-sm text-text-muted">{t('deleteHint')}</p>
    </Dialog>
  );

  return { menuItems, deleteDialog };
}
