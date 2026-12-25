'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone, UserRound } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';
import { isGuideRole, type EmergencyContact } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cloud, errorKey, useCloud } from '@/lib/parse/cloud';
import { safetyKey, useSafety } from '@/lib/parse/companions';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { ltr } from '@/lib/text/bidi';

interface Person {
  memberId: string;
  name: string;
  at?: string;
  requestId?: string | null;
  phone?: string | null;
  emergencyContact?: EmergencyContact | null;
}

interface Status {
  status: 'open' | 'closed';
  safe: Person[];
  help: Person[];
  noAnswer: Person[];
}

const tel = (phone: string) => `tel:${phone.replace(/[^+0-9]/g, '')}`;

/**
 * The safety check for organizers and guides (docs/plans/day-companions.md,
 * section 6): start one, watch the list fill live (needs help, no answer yet,
 * safe), call who has not answered, close it.
 */
export function SafetyCheckScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('safety');
  const tr = useTranslations();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const { data: timeline } = useTimeline(tripId);
  const { data, isPending } = useSafety(tripId);
  const check = data?.open ?? null;
  const answersSeen = data?.answers.length ?? 0;
  const { data: status } = useQuery({
    queryKey: [...safetyKey(tripId), 'status', check?.id, answersSeen],
    enabled: Boolean(check),
    refetchInterval: 15_000,
    queryFn: () => cloud<Status>('safetyCheckStatus', { checkId: check!.id }, sessionToken),
  });
  const start = useCloud('startSafetyCheck', [safetyKey(tripId)]);
  const close = useCloud('closeSafetyCheck', [safetyKey(tripId)]);
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);

  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!isGuideRole(timeline.me.role)) return <EmptyState title={t('guidesOnly')} />;
  const error = start.error ?? close.error;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!confirming) return setConfirming(true);
    start.mutate(
      { tripId, ...(message.trim() ? { message: message.trim() } : {}) },
      { onSuccess: () => (setConfirming(false), setMessage('')) },
    );
  };
  const time = (iso?: string) =>
    iso ? format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit' }) : '';

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero art="shield" title={t('title')} tagline={t('tagline')} />
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      {!check ? (
        <form onSubmit={submit} className="card flex flex-col gap-3 p-4 sm:p-5">
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('messageLabel')}</span>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={200}
              dir="auto"
              placeholder={t('messagePlaceholder')}
              className="min-h-11 rounded-control bg-surface-sunken px-4"
            />
          </label>
          {confirming ? <Notice tone="warning">{t('confirm')}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={confirming ? 'danger' : 'primary'}
              disabled={start.isPending}
            >
              {confirming ? t('confirmStart') : t('start')}
            </Button>
            {confirming ? (
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
                {t('cancel')}
              </Button>
            ) : null}
          </div>
          <p className="text-sm text-text-muted">{t('startHint')}</p>
        </form>
      ) : (
        <>
          <Notice tone="info">
            {t('openSince', { time: time(check.createdAt), name: check.startedByName })}
            {check.message ? (
              <span dir="auto" className="block font-semibold">
                {check.message}
              </span>
            ) : null}
          </Notice>
          {status ? (
            <>
              <Group title={t('needsHelp', { count: status.help.length })} tone="danger">
                {status.help.map((p) => (
                  <Row key={p.memberId} name={p.name} meta={time(p.at)}>
                    <Button asChild variant="danger">
                      <Link
                        href={`/trips/${tripId}/map${p.requestId ? `?help=${p.requestId}` : ''}`}
                      >
                        {t('seeOnMap')}
                      </Link>
                    </Button>
                  </Row>
                ))}
              </Group>
              <Group title={t('noAnswer', { count: status.noAnswer.length })}>
                {status.noAnswer.map((p) => (
                  <Row key={p.memberId} name={p.name}>
                    {p.phone ? (
                      <Button asChild variant="secondary">
                        <a href={tel(p.phone)} aria-label={t('call', { name: p.name })}>
                          <Phone aria-hidden className="size-4" />
                          {ltr(p.phone)}
                        </a>
                      </Button>
                    ) : null}
                    {p.emergencyContact ? (
                      <Button asChild variant="ghost">
                        <a
                          href={tel(p.emergencyContact.phone)}
                          aria-label={t('callContact', { name: p.emergencyContact.name })}
                        >
                          <UserRound aria-hidden className="size-4" />
                          {p.emergencyContact.name}
                        </a>
                      </Button>
                    ) : null}
                  </Row>
                ))}
              </Group>
              <Group title={t('safeCount', { count: status.safe.length })} tone="success">
                {status.safe.map((p) => (
                  <Row key={p.memberId} name={p.name} meta={time(p.at)} />
                ))}
              </Group>
            </>
          ) : (
            <Skeleton className="h-48 rounded-card" />
          )}
          <Button
            variant="secondary"
            className="w-fit"
            disabled={close.isPending}
            onClick={() => close.mutate({ checkId: check.id })}
          >
            {t('closeCheck')}
          </Button>
        </>
      )}
    </div>
  );
}

function Group({
  title,
  tone,
  children,
}: {
  title: string;
  tone?: 'danger' | 'success';
  children: ReactNode[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <SectionHeading
        title={
          <span
            className={
              tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : undefined
            }
          >
            {title}
          </span>
        }
      />
      {children.length ? (
        <ul className="card flex flex-col divide-y divide-border/70 px-4">{children}</ul>
      ) : null}
    </section>
  );
}

function Row({ name, meta, children }: { name: string; meta?: string; children?: ReactNode }) {
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-2 py-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold text-text">{name}</span>
        {meta ? <span className="text-sm text-text-muted">{meta}</span> : null}
      </span>
      {children}
    </li>
  );
}
