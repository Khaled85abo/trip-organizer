'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, X } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { parseEmailList } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

interface OrganizerList {
  admins: string[];
  organizers: { email: string; addedAt: string; addedBy: string | null }[];
}

/**
 * The organizers an administrator lets start trips (docs/plans/security-review.md,
 * S11). Taking someone off the list stops new trips only: the trips they
 * started stay theirs.
 */
export function OrganizersAdmin() {
  const t = useTranslations('admin');
  const tr = useTranslations();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const key = ['admin', 'organizers'];
  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => cloud<OrganizerList>('listOrganizers', {}, sessionToken),
    retry: false,
  });
  const [text, setText] = useState('');
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const emails = useMemo(() => parseEmailList(text), [text]);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      setStatus({ tone: 'success', text: await work() });
      await queryClient.invalidateQueries({ queryKey: key });
      await queryClient.invalidateQueries({ queryKey: ['access'] });
    } catch (err) {
      setStatus({ tone: 'danger', text: tr(errorKey(err) as 'errors.GENERIC') });
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(async () => {
      const result = await cloud<{ added: string[]; already: string[] }>(
        'addOrganizers',
        { emails: emails.valid },
        sessionToken,
      );
      setText('');
      return t('added', { added: result.added.length, already: result.already.length });
    });

  const remove = (email: string) => {
    if (!window.confirm(t('removeConfirm', { email }))) return;
    void run(async () => {
      await cloud('removeOrganizer', { email }, sessionToken);
      return t('removed', { email });
    });
  };

  if (error) return <Notice tone="danger">{t('adminsOnly')}</Notice>;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="add-organizers" className="flex flex-col gap-3">
        <SectionHeading id="add-organizers" as="h2" title={t('addTitle')} />
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          <Field label={t('emails')} hint={t('emailsHint')}>
            <TextArea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="maria@example.se"
            />
          </Field>
          {emails.invalid.length ? (
            <p className="text-sm font-semibold text-danger">
              {t('invalid', { list: emails.invalid.slice(0, 5).join(', ') })}
            </p>
          ) : null}
          {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
          <Button
            size="lg"
            className="w-full sm:w-fit"
            onClick={() => void add()}
            disabled={busy || !emails.valid.length}
          >
            <Send aria-hidden className="size-4" />
            {t('add', { count: emails.valid.length })}
          </Button>
        </div>
      </section>

      <section aria-labelledby="organizers" className="flex flex-col gap-3">
        <SectionHeading
          id="organizers"
          as="h2"
          title={t('listTitle', { count: data?.organizers.length ?? 0 })}
        />
        {isPending ? (
          <Skeleton className="h-24" />
        ) : !data?.organizers.length ? (
          <Notice>{t('none')}</Notice>
        ) : (
          <ul className="card divide-y divide-border/80 px-4 py-1 sm:px-5">
            {data.organizers.map((o) => (
              <li key={o.email} className="flex min-h-16 items-center gap-3 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold text-text">{o.email}</span>
                  <span className="text-xs text-text-muted">
                    {t('addedOn', {
                      date: format.dateTime(new Date(o.addedAt), { dateStyle: 'medium' }),
                    })}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  onClick={() => remove(o.email)}
                  disabled={busy}
                  aria-label={t('removeFor', { email: o.email })}
                >
                  <X aria-hidden className="size-4" />
                  {t('remove')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {data?.admins.length ? (
          <p className="text-sm text-text-muted">{t('admins', { list: data.admins.join(', ') })}</p>
        ) : null}
      </section>
    </div>
  );
}
