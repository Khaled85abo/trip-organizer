'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Accessibility,
  Check,
  CircleCheck,
  Clock,
  Download,
  GlassWater,
  Leaf,
  Phone,
  Printer,
  Send,
  type LucideIcon,
} from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  type AllergenCode,
  type ChangeAsk,
  type EmergencyContact,
  pickText,
  type ProfileSnapshot,
  type Severity,
  toLanguage,
  type TranslatableText,
} from '@trip-organizer/shared';
import { ChangeFacts } from '@/components/actions/ChangeFacts';
import { FactIcon, type FactHue } from '@/components/activity/ActivityFacts';
import { activityArt, activityTone, ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { downloadText } from '@/lib/download';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { MealChecksSection } from '@/components/companions/MealChecksSection';
import { MoodSection } from '@/components/quietHelpers/MoodSection';
import { SittingOutSection } from '@/components/quietHelpers/SittingOutSection';
import { ReadinessMeter } from '@/components/plan/ReadinessMeter';
import { ReceiptsWaiting } from '@/components/receipts/Receipts';
import { ltr } from '@/lib/text/bidi';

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
  const tf = useTranslations('footprint');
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
  const { data: timeline } = useTimeline(tripId);
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isPending) return <Skeleton className="h-96" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={tr(errorKey(error) as 'errors.GENERIC')} />;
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

  /** After a phone call, say: the answer is marked as given for them. */
  const confirmFor = async (actionId: string, memberId: string) => {
    try {
      await cloud('completeAction', { actionId, value: {}, onBehalfOf: memberId }, sessionToken);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (err) {
      setStatus({ tone: 'danger', text: tr(errorKey(err) as 'errors.GENERIC') });
    }
  };

  const exportCsv = async (activityId: string) => {
    const { filename, csv } = await cloud<{ filename: string; csv: string }>(
      'exportActivityCsv',
      { activityId, locale: toLanguage(locale) },
      sessionToken,
    );
    downloadText(filename, csv, 'text/csv');
  };

  const byActivity = new Map<string, Completion['actions']>();
  for (const a of data.actions) {
    const k = a.activityId ?? 'trip';
    byActivity.set(k, [...(byActivity.get(k) ?? []), a]);
  }
  // Changes somebody has not confirmed yet come first: they are about soon.
  const waits = (a: Completion['actions'][number]) =>
    a.moduleKey === 'change' && !a.closedAt && a.missing.length > 0;
  const groups = [...byActivity]
    .map(
      ([id, list]) => [id, [...list].sort((a, b) => Number(waits(b)) - Number(waits(a)))] as const,
    )
    .sort(
      ([, a], [, b]) =>
        Number(b.some(waits)) - Number(a.some(waits)) ||
        (a[0]!.activityStartAt ?? '').localeCompare(b[0]!.activityStartAt ?? ''),
    );
  const changeOf = new Map(
    (timeline?.actions ?? [])
      .filter((a) => a.moduleKey === 'change')
      .map((a) => [a.id, a.config as unknown as ChangeAsk]),
  );

  const activityOf = new Map((timeline?.activities ?? []).map((a) => [a.id, a]));
  const stats: { key: string; art: ArtKind; value: string; label: string }[] = [
    {
      key: 'travelling',
      art: 'people',
      value: `${data.totals.travelling}/${data.totals.members}`,
      label: t('travelling'),
    },
    {
      key: 'consented',
      art: 'shield',
      value: `${data.totals.consented}/${data.totals.members}`,
      label: t('consented'),
    },
    { key: 'needs', art: 'meal', value: String(data.dietary.withNeeds), label: t('withNeeds') },
  ];
  const dietRows: { key: string; Icon: LucideIcon; hue: FactHue; label: string; n: number }[] = [
    ...Object.entries(data.dietary.byDiet).map(([diet, n]) => ({
      key: `diet-${diet}`,
      Icon: Leaf,
      hue: 'teal' as const,
      label: tp(`dietTypes.${diet as 'vegan'}`),
      n,
    })),
    {
      key: 'alcohol',
      Icon: GlassWater,
      hue: 'blue',
      label: tp('alcoholOptions.no'),
      n: data.dietary.alcoholFree,
    },
    ...Object.entries(data.dietary.accessibility).map(([k, n]) => ({
      key: `access-${k}`,
      Icon: Accessibility,
      hue: 'violet' as const,
      label: tp(`accessibilityOptions.${k as 'wheelchair'}`),
      n,
    })),
  ];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHero art="chart" title={t('heroTitle')} tagline={t('heroTagline')} />

      <section aria-label={t('statsLabel')} className="grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="card flex flex-col items-center gap-1.5 px-2 py-4 text-center sm:px-4"
          >
            <RowArt art={stat.art} className="size-12 sm:size-14" />
            <p className="text-2xl font-extrabold tabular-nums text-text sm:text-3xl">
              {stat.value}
            </p>
            <p className="text-xs leading-snug text-text-muted sm:text-sm">{stat.label}</p>
          </div>
        ))}
      </section>

      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}

      {timeline?.trip.receipts ? <ReceiptsWaiting timeline={timeline} /> : null}

      {timeline ? (
        <ReadinessMeter
          timeline={timeline}
          actions={data.actions.map((a) => ({
            id: a.id,
            activityId: a.activityId,
            kind: a.kind,
            deadline: a.deadline,
            closedAt: a.closedAt,
            audience: a.audience,
            done: a.done,
          }))}
        />
      ) : null}

      <section aria-labelledby="answers" className="flex flex-col gap-3">
        <SectionHeading id="answers" as="h2" title={t('actionsTitle')} hint={t('actionsHint')} />
        {groups.length === 0 ? <Notice>{t('noActions')}</Notice> : null}
        {groups.map(([activityId, actions]) => {
          const activity = activityOf.get(activityId);
          return (
            <article key={activityId} className="card flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                {activity ? (
                  <RowArt tone={activityTone(activity)}>
                    <ModuleArt kind={activityArt(activity)} />
                  </RowArt>
                ) : (
                  <RowArt art="calendar" />
                )}
                <div className="min-w-0 flex-1">
                  {actions[0]!.activityStartAt ? (
                    <p className="text-sm text-text-muted">
                      {format.dateTime(new Date(actions[0]!.activityStartAt), {
                        weekday: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        timeZone: timeline?.trip.timeZone,
                      })}
                    </p>
                  ) : null}
                  <h3 className="text-lg font-extrabold leading-snug text-text">
                    {actions[0]!.activityTitle
                      ? pickText(actions[0]!.activityTitle, locale)
                      : t('wholeTrip')}
                  </h3>
                </div>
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
                    className="flex flex-col gap-2.5 rounded-control bg-surface-raised/80 p-3.5 ring-1 ring-inset ring-border/70"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="font-bold text-text">{label}</span>
                      <span className="text-sm font-semibold tabular-nums text-text-muted">
                        {t('progress', { done: a.done, total: a.audience })}
                      </span>
                    </div>
                    <div
                      className="h-2.5 overflow-hidden rounded-pill bg-surface-sunken"
                      role="img"
                      aria-label={t('progress', { done: a.done, total: a.audience })}
                    >
                      <div
                        className="h-full rounded-pill bg-[linear-gradient(90deg,#34C48E,#16996C)] transition-[width] duration-500"
                        style={{ width: `${share * 100}%` }}
                      />
                    </div>
                    {changeOf.has(a.id) ? (
                      <ChangeFacts
                        {...changeOf.get(a.id)!}
                        timeZone={timeline!.trip.timeZone}
                        compact
                      />
                    ) : null}
                    {waits(a) ? (
                      <div className="flex flex-col gap-1.5">
                        <p className="text-sm text-text-muted">{t('confirmForHint')}</p>
                        <ul className="flex flex-wrap gap-1.5">
                          {a.missing.map((id) => (
                            <li key={id}>
                              <Button
                                variant="secondary"
                                aria-label={t('confirmFor', { name: names.get(id) ?? '—' })}
                                onClick={() => void confirmFor(a.id, id)}
                              >
                                <Check aria-hidden className="size-4" />
                                {names.get(id)}
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : a.missing.length ? (
                      <p className="text-sm text-text-muted">
                        {t('missing', {
                          names: a.missing.map((id) => names.get(id)).join(', '),
                        })}
                      </p>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 text-sm font-bold text-success">
                        <CircleCheck aria-hidden className="size-4" />
                        {t('allAnswered')}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {a.deadline ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                          <FactIcon Icon={Clock} hue="teal" className="size-4" />
                          {t('deadline', {
                            when: format.dateTime(new Date(a.deadline), {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            }),
                          })}
                        </span>
                      ) : (
                        <span />
                      )}
                      {a.missing.length ? (
                        !a.closedAt ? (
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
                        )
                      ) : null}
                    </div>
                  </div>
                );
              })}
              {activityId !== 'trip' ? (
                <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3">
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
            </article>
          );
        })}
      </section>

      <section aria-labelledby="dietary" className="flex flex-col gap-3">
        <SectionHeading
          id="dietary"
          as="h2"
          title={t('dietaryTitle')}
          hint={t('dietaryBody', { count: data.dietary.notShared })}
        />
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          {Object.keys(data.dietary.byAllergen).length ? (
            <ul className="flex flex-wrap gap-2">
              {Object.entries(data.dietary.byAllergen).flatMap(([code, counts]) =>
                severities
                  .filter((sev) => counts[sev])
                  .map((sev) => (
                    <li key={`${code}-${sev}`} className="inline-flex items-center gap-1">
                      <AllergenChip code={code as AllergenCode} severity={sev} />
                      <span className="font-bold tabular-nums text-text">× {counts[sev]}</span>
                    </li>
                  )),
              )}
            </ul>
          ) : null}
          <dl className="divide-y divide-border/80">
            {dietRows.map((row) => (
              <div key={row.key} className="flex items-center gap-3 py-2.5">
                <FactIcon Icon={row.Icon} hue={row.hue} className="size-6" />
                <dt className="min-w-0 flex-1 text-text">{row.label}</dt>
                <dd className="text-lg font-extrabold tabular-nums text-text">{row.n}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <SittingOutSection tripId={tripId} timeZone={timeline?.trip.timeZone} />
      {timeline ? <MoodSection trip={timeline.trip} /> : null}
      {timeline ? <MealChecksSection tripId={tripId} timeline={timeline} /> : null}

      <section aria-labelledby="members" className="flex flex-col gap-3">
        <SectionHeading id="members" as="h2" title={t('membersTitle')} />
        <ul className="flex flex-col gap-3">
          {data.members.map((m) => (
            <li key={m.id} className="card flex flex-col gap-3 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-3">
                <Avatar name={m.displayName || '—'} decorative />
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug text-text">{m.displayName || '—'}</p>
                  {m.guestNumber ? (
                    <p className="text-sm text-text-muted">{t('guest', { n: m.guestNumber })}</p>
                  ) : null}
                </div>
                <span className="flex flex-col items-end gap-1">
                  {m.rsvp === 'no' ? <Badge tone="warning">{t('notComing')}</Badge> : null}
                  <Badge tone={m.consent?.organizers ? 'success' : 'neutral'}>
                    {m.consent?.organizers
                      ? t('shares')
                      : m.consent
                        ? t('declined')
                        : t('noConsent')}
                  </Badge>
                </span>
              </div>
              {m.needs &&
              ((m.needs.dietType && m.needs.dietType !== 'none') ||
                m.needs.allergies?.length ||
                m.needs.intolerances?.length) ? (
                <div className="flex flex-wrap gap-1.5 ps-14">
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
                  className="inline-flex min-h-11 w-fit items-center gap-2 ps-14 text-sm font-semibold text-primary"
                >
                  <Phone aria-hidden className="size-4" />
                  {t('emergencyContact', {
                    name: m.emergencyContact.name,
                    phone: ltr(m.emergencyContact.phone),
                  })}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <RowCard
        href={`/trips/${tripId}/footprint`}
        leading={<RowArt art="walk" />}
        title={tf('title')}
        subtitle={tf('link')}
        chevron
      />
    </div>
  );
}
