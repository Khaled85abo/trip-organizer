'use client';

import { CloudUpload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useDismissOutbox, useOutbox } from '@/lib/offline/outbox';
import { outboxStateFor, type OutboxFunction } from '@/lib/offline/outboxRules';
import { errorKey } from '@/lib/parse/cloud';
import { isConnectionError } from '@/lib/pwa/connection';

/**
 * A row's outbox state (docs/plans/offline.md, step 6): *Waiting to send*
 * while its write waits for the connection, or the server's refusal once it
 * went out (a passed deadline, a full slot), until the member puts it away.
 */
export function OutboxNote({
  tripId,
  target,
  fn,
}: {
  tripId: string;
  target: string;
  /** Only this kind of write: a step can have a choice, a stamp and a meal check. */
  fn: OutboxFunction;
}) {
  const t = useTranslations('outbox');
  const tr = useTranslations();
  const entries = useOutbox(tripId).filter((e) => e.write.fn === fn);
  const dismiss = useDismissOutbox();
  const { waiting, refused } = outboxStateFor(entries, target, isConnectionError);
  if (waiting)
    return (
      <p
        role="status"
        className="inline-flex w-fit items-center gap-1.5 rounded-pill bg-surface-sunken px-3 py-1 text-sm font-semibold text-text"
      >
        <CloudUpload aria-hidden className="size-4 text-primary" />
        {t('waiting')}
      </p>
    );
  if (refused)
    return (
      <Notice
        tone="danger"
        action={
          <Button variant="ghost" onClick={() => dismiss(refused.id)}>
            {t('dismiss')}
          </Button>
        }
      >
        {t('refused', { reason: tr(errorKey(refused.error) as 'errors.GENERIC') })}
      </Notice>
    );
  return null;
}
