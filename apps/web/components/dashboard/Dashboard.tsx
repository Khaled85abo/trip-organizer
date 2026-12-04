'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Phone, Printer, Send } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  pickText,
  type AllergenCode,
  type EmergencyContact,
  type ProfileSnapshot,
  type Severity,
  type TranslatableText,
} from '@trip-organizer/shared';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

interface Completion {
  members: {
    id: string;
    displayName: string;
    role: string;
    rsvp: string;
    guestNumber: number | null;
    consent: { organizers: boolean; partners: boolean; givenAt: string } | null;
    needs: ProfileSnapshot | null;
    emergencyContact: EmergencyContact | null;
  }[];
  actions: {
    id: string;
    activityId: string | null;
    activityTitle: TranslatableText | null;
    activityStartAt: string | null;
    kind: string;
    moduleKey: string | null;
    title: TranslatableText | null;
    required: boolean;
    deadline: string | null;
    closedAt: string | null;
    lastNudgedAt: string | null;
    audience: number;
    done: number;
    missing: string[];
  }[];
  dietary: {
    byAllergen: Record<string, Partial<Record<Severity, number>>>;
    byDiet: Record<string, number>;
    alcoholFree: number;
    accessibility: Record<string, number>;
    withNeeds: number;
    notShared: number;
  };
  totals: { members: number; travelling: number; consented: number };
}

const severities: Severity[] = ['severe', 'allergy', 'intolerance', 'preference'];

/**
 * The organizer's completion dashboard (docs/04-features.md#completion-dashboard-p2):
 * who has answered what, one-tap nudges, the dietary summary, and exports.
 */
export function Dashboard({ tripId }: { tripId: string }) {
  const t = useTranslations('dashboard');
  const ta = useTranslations('actions');
  const tp = useTranslations('profile');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const key = ['trip', tripId, 'completion'];
  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => cloud<Completion>('getCompletion', { tripId }, sessionToken),
  });
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isPending) return <Skeleton className="h-96" />;
  if (error || !data) return <EmptyState title={tr(errorKey(error) as 'errors.GENERIC')} />;
  const names = new Map(data.members.map((m) => [m.id, m.displayName || '—']));

  const nudge = async (actionId: string) => {
    try {
      const { nudged } = await cloud<{ nudged: number }>('nudge', { actionId }, sessionToken);
      setStatus({ tone: 'success', text: t('nudged', { count: nudged }) });
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (err) {
      setStatus({ tone: 'danger', text: tr(errorKey(err) as 'errors.GENERIC') });
    }
  };

  const exportCsv = async (activityId: string) => {
    const { filename, csv } = await cloud<{ filename: string; csv: string }>(
      'exportActivityCsv',
      { activityId, locale: locale === 'sv' ? 'sv' : 'en' },
      sessionToken,
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    a.click();
    URL.revokeObjectURL(url);
  };

  const byActivity = new Map<string, Completion['actions']>();
  for (const a of data.actions) {
    const k = a.activityId ?? 'trip';
    byActivity.set(k, [...(byActivity.get(k) ?? []), a]);
  }
  const groups = [...byActivity].sort(([, a], [, b]) =>
    (a[0]!.activityStartAt ?? '').localeCompare(b[0]!.activityStartAt ?? ''),
  );

  return (
    <div className="flex flex-col gap-8">
      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          [t('travelling'), `${data.totals.travelling}/${data.totals.members}`],
          [t('consented'), `${data.totals.consented}/${data.totals.members}`],
          [t('withNeeds'), String(data.dietary.withNeeds)],
        ].map(([label, value]) => (
          <div key={label} className="card flex flex-col-reverse justify-end p-3 sm:p-4">
            <p className="text-xs text-text-muted sm:text-sm">{label}</p>
            <p className="font-display text-2xl tabular-nums sm:text-3xl">{value}</p>
          </div>
        ))}
      </section>

      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">{t('actionsTitle')}</h2>
        {groups.length === 0 ? <p className="text-text-muted">{t('noActions')}</p> : null}
        {groups.map(([activityId, actions]) => (
          <article key={activityId} className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {actions[0]!.activityTitle
                  ? pickText(actions[0]!.activityTitle, locale)
                  : t('wholeTrip')}
              </h3>
              {activityId !== 'trip' ? (
                <div className="flex gap-1">
                  <Button variant="ghost" onClick={() => void exportCsv(activityId)}>
                    <Download aria-hidden className="size-4" />
                    {t('csv')}
                  </Button>
                  <Button asChild variant="ghost">
                    <Link href={`/trips/${tripId}/report/${activityId}`}>
                      <Printer aria-hidden className="size-4" />
                      {t('print')}
                    </Link>
                  </Button>
                </div>
              ) : null}
            </div>
            {actions.map((a) => {
              const label = a.title
                ? pickText(a.title, locale)
                : ta(`module.${(a.moduleKey ?? 'menu') as 'menu'}`, { activity: '' });
              const share = a.audience ? a.done / a.audience : 1;
              const recentlyNudged =
                a.lastNudgedAt && Date.now() - Date.parse(a.lastNudgedAt) < 3600_000;
              return (
                <div
                  key={a.id}
                  className="flex flex-col gap-2 rounded-control bg-surface-sunken p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{label}</span>
                    <span className="text-sm tabular-nums">
                      {t('progress', { done: a.done, total: a.audience })}
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-pill bg-surface"
                    role="img"
                    aria-label={t('progress', { done: a.done, total: a.audience })}
                  >
                    <div
                      className="h-full rounded-pill bg-success transition-[width]"
                      style={{ width: `${share * 100}%` }}
                    />
                  </div>
                  {a.missing.length ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-text-muted">
                        {t('missing', { names: a.missing.map((id) => names.get(id)).join(', ') })}
                      </p>
                      {!a.closedAt ? (
                        <Button
                          variant="secondary"
                          disabled={Boolean(recentlyNudged)}
                          onClick={() => void nudge(a.id)}
                        >
                          <Send aria-hidden className="size-4" />
                          {recentlyNudged
                            ? t('nudgedRecently')
                            : t('nudge', { count: a.missing.length })}
                        </Button>
                      ) : (
                        <Badge>{t('closed')}</Badge>
                      )}
                    </div>
                  ) : (
                    <Badge tone="success" className="w-fit">
                      {t('allAnswered')}
                    </Badge>
                  )}
                  {a.deadline ? (
                    <p className="text-xs text-text-muted">
                      {t('deadline', {
                        when: format.dateTime(new Date(a.deadline), {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }),
                      })}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </article>
        ))}
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('dietaryTitle')}</h2>
        <p className="text-sm text-text-muted">
          {t('dietaryBody', { count: data.dietary.notShared })}
        </p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(data.dietary.byAllergen).flatMap(([code, counts]) =>
            severities
              .filter((s) => counts[s])
              .map((s) => (
                <span key={`${code}-${s}`} className="inline-flex items-center gap-1">
                  <AllergenChip code={code as AllergenCode} severity={s} />
                  <span className="font-semibold tabular-nums">× {counts[s]}</span>
                </span>
              )),
          )}
        </div>
        <dl className="grid gap-2 sm:grid-cols-3">
          {Object.entries(data.dietary.byDiet).map(([diet, n]) => (
            <div key={diet} className="rounded-control bg-surface-sunken px-3 py-2">
              <dt className="text-sm text-text-muted">{tp(`dietTypes.${diet as 'vegan'}`)}</dt>
              <dd className="font-semibold">{n}</dd>
            </div>
          ))}
          <div className="rounded-control bg-surface-sunken px-3 py-2">
            <dt className="text-sm text-text-muted">{tp('alcoholOptions.no')}</dt>
            <dd className="font-semibold">{data.dietary.alcoholFree}</dd>
          </div>
          {Object.entries(data.dietary.accessibility).map(([k, n]) => (
            <div key={k} className="rounded-control bg-surface-sunken px-3 py-2">
              <dt className="text-sm text-text-muted">
                {tp(`accessibilityOptions.${k as 'wheelchair'}`)}
              </dt>
              <dd className="font-semibold">{n}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">{t('membersTitle')}</h2>
        <ul className="flex flex-col gap-2">
          {data.members.map((m) => (
            <li key={m.id} className="card flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{m.displayName || '—'}</span>
                {m.guestNumber ? (
                  <span className="text-xs text-text-muted">
                    {t('guest', { n: m.guestNumber })}
                  </span>
                ) : null}
                <span className="ms-auto flex gap-1">
                  {m.rsvp === 'no' ? <Badge tone="warning">{t('notComing')}</Badge> : null}
                  <Badge tone={m.consent?.organizers ? 'success' : 'warning'}>
                    {m.consent?.organizers
                      ? t('shares')
                      : m.consent
                        ? t('declined')
                        : t('noConsent')}
                  </Badge>
                </span>
              </div>
              {m.needs ? (
                <div className="flex flex-wrap gap-1.5">
                  {m.needs.dietType && m.needs.dietType !== 'none' ? (
                    <Badge tone="primary">{tp(`dietTypes.${m.needs.dietType}`)}</Badge>
                  ) : null}
                  {m.needs.allergies?.map((a) => (
                    <AllergenChip key={a.code} code={a.code} severity={a.severity} />
                  ))}
                  {m.needs.intolerances?.map((i, n) =>
                    i.code ? (
                      <AllergenChip key={`${i.code}-${n}`} code={i.code} severity={i.severity} />
                    ) : (
                      <Badge key={n}>{i.label}</Badge>
                    ),
                  )}
                  {m.needs.allergies?.some((a) => a.adrenalinePen) ? (
                    <Badge tone="danger">{t('pen')}</Badge>
                  ) : null}
                </div>
              ) : null}
              {m.emergencyContact ? (
                <a
                  href={`tel:${m.emergencyContact.phone.replace(/[^+0-9]/g, '')}`}
                  className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-primary"
                >
                  <Phone aria-hidden className="size-4" />
                  {t('emergencyContact', {
                    name: m.emergencyContact.name,
                    phone: m.emergencyContact.phone,
                  })}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
