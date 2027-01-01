'use client';

import {
  BellRing,
  Check,
  Clock,
  Mail,
  Phone,
  Printer,
  RefreshCw,
  Send,
  UtensilsCrossed,
  WineOff,
} from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { pickText, type Course } from '@trip-organizer/shared';
import { MenuEditor, cleanMenu } from '@/components/plan/MenuEditor';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { loadPartnerView, markSeen, postStatus, publishMenu } from '@/lib/partner/actions';
import type { ChangeItem, PartnerActivity, PartnerView } from '@/lib/partner/types';
import { ltr } from '@/lib/text/bidi';

const REFRESH_MS = 60_000;

/**
 * The partner page (docs/03-activity-modules.md#3--meal-lunch-breakfast-fika):
 * a purpose-built view of what the link's scopes allow, refreshed every minute
 * and on focus, with a banner for changes since the partner last looked.
 */
export function KitchenView(
  props: { initial: PartnerView } & (
    | { token: string; preview?: false }
    /** An organizer looks at it (components/preview/PartnerPreview): it stands still and sends nothing. */
    | { preview: true }
  ),
) {
  const { initial } = props;
  const token = props.preview ? null : props.token;
  const t = useTranslations('partnerView');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const [view, setView] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(
    () =>
      startTransition(async () => {
        if (!token) return;
        const res = await loadPartnerView(token, true);
        if (res.ok) {
          setView(res.view);
          setProblem(null);
        } else setProblem(res.reason);
      }),
    [token],
  );

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(refresh, REFRESH_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh, token]);

  const has = (scope: string) => view.scopes.includes(scope);
  const titleOf = new Map(view.activities.map((a) => [a.id, pickText(a.title, locale)]));

  return (
    <div className="flex flex-col gap-5">
      <header className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-text-muted">{t('for', { partner: view.partner.name })}</p>
          <h1 className="font-display text-3xl">
            {view.trip.emoji ? <span aria-hidden>{view.trip.emoji} </span> : null}
            {pickText(view.trip.title, locale)}
          </h1>
          {/* The guide's partner chapter, in a new tab so this page stays open (docs/plans/guide.md, 6). */}
          <Link
            href="/guide/partner"
            target="_blank"
            rel="noopener"
            className="text-sm font-bold text-primary underline"
          >
            {t('howItWorks')}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {token ? (
            <Button variant="ghost" onClick={refresh} disabled={pending}>
              <RefreshCw aria-hidden className={cx('size-4', pending && 'animate-spin')} />
              {t('updated', { when: format.relativeTime(new Date(view.generatedAt), now) })}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            {t('print')}
          </Button>
        </div>
      </header>

      {problem ? (
        <Notice tone="danger">
          {t(
            `problems.${problem === 'RATE_LIMITED' ? 'RATE_LIMITED' : problem === 'LINK_INVALID' ? 'LINK_INVALID' : 'GENERIC'}`,
          )}
        </Notice>
      ) : null}

      {view.changes.length ? (
        <ChangeBanner
          changes={view.changes}
          titleOf={titleOf}
          view={view}
          onSeen={
            token
              ? async () => {
                  const res = await markSeen(token);
                  if (res.ok) setView((v) => ({ ...v, changes: [] }));
                }
              : null
          }
        />
      ) : null}

      <section className="no-print card flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
        <span className="font-semibold">{t('contact')}</span>
        {view.organizerContact.name ? <span>{view.organizerContact.name}</span> : null}
        {view.organizerContact.phone ? (
          <a
            href={`tel:${view.organizerContact.phone.replace(/[^+0-9]/g, '')}`}
            className="inline-flex min-h-11 items-center gap-1 text-primary"
          >
            <Phone aria-hidden className="size-4" />
            {ltr(view.organizerContact.phone)}
          </a>
        ) : null}
        {view.organizerContact.email ? (
          <a
            href={`mailto:${view.organizerContact.email}`}
            className="inline-flex min-h-11 items-center gap-1 text-primary"
          >
            <Mail aria-hidden className="size-4" />
            {view.organizerContact.email}
          </a>
        ) : null}
        <span className="ms-auto text-text-muted">
          {t('expires', {
            date: format.dateTime(new Date(view.expiresAt), { dateStyle: 'medium' }),
          })}
        </span>
      </section>

      {view.activities.map((activity) => (
        <ActivitySheet
          key={activity.id}
          token={token}
          activity={activity}
          timeZone={view.trip.timeZone}
          canMenu={has('menu:write') && activity.type === 'meal'}
          canStatus={has('status:write')}
          onChanged={refresh}
        />
      ))}

      <Notice tone="warning">{t('safety')}</Notice>
    </div>
  );
}

function ChangeBanner({
  changes,
  titleOf,
  view,
  onSeen,
}: {
  changes: ChangeItem[];
  titleOf: Map<string, string>;
  view: PartnerView;
  /** Null in a preview: only the partner says they have seen it. */
  onSeen: (() => Promise<void>) | null;
}) {
  const t = useTranslations('partnerView');
  const locale = useLocale();
  const dishName = (activityId: string, key: string) => {
    const [courseId, dishId] = key.split('/');
    const course = view.activities
      .find((a) => a.id === activityId)
      ?.menu?.courses.find((c) => c.id === courseId);
    const dish = course?.dishes.find((d) => d.id === dishId);
    return dish ? pickText(dish.name, locale) : t('removedDish');
  };
  const line = (c: ChangeItem) => {
    const activity = titleOf.get(c.activityId) ?? '';
    switch (c.kind) {
      case 'headcount':
        return t('change.headcount', { activity, from: c.from, to: c.to });
      case 'kept':
        return t('change.kept', { activity, from: c.from, to: c.to });
      case 'dish':
        return t('change.dish', {
          activity,
          dish: dishName(c.activityId, c.dish),
          from: c.from,
          to: c.to,
        });
      case 'guest_added':
      case 'guest_changed':
      case 'guest_removed':
        return t(`change.${c.kind}`, { activity, guest: c.guest });
      default:
        return t(`change.${c.kind}`, { activity });
    }
  };
  return (
    <section
      role="status"
      className="no-print flex flex-col gap-2 rounded-card border-2 border-accent bg-accent/10 p-4"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <BellRing aria-hidden className="size-5 text-accent" />
        {t('changesTitle', { count: changes.length })}
      </h2>
      <ul className="list-inside list-disc text-sm">
        {changes.slice(0, 20).map((c, i) => (
          <li key={i}>{line(c)}</li>
        ))}
      </ul>
      <Button
        variant="secondary"
        className="w-fit"
        disabled={!onSeen}
        onClick={() => void onSeen?.()}
      >
        <Check aria-hidden className="size-4" />
        {t('seen')}
      </Button>
    </section>
  );
}

function ActivitySheet({
  token,
  activity,
  timeZone,
  canMenu,
  canStatus,
  onChanged,
}: {
  token: string | null;
  activity: PartnerActivity;
  timeZone: string;
  canMenu: boolean;
  canStatus: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('partnerView');
  const tp = useTranslations('profile');
  const ts = useTranslations('notifications.statusKinds');
  const locale = useLocale();
  const format = useFormatter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [courses, setCourses] = useState<Course[]>(activity.menu?.courses ?? []);
  const [statusText, setStatusText] = useState('');
  const [delay, setDelay] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const dishes = new Map(
    (activity.menu?.courses ?? []).flatMap((c) =>
      c.dishes.map(
        (d) =>
          [
            `${c.id}/${d.id}`,
            { course: pickText(c.title, locale), name: pickText(d.name, locale) },
          ] as const,
      ),
    ),
  );

  const send = async (kind: 'ready' | 'on_time' | 'delayed' | 'arrived' | 'info') => {
    if (!token) return;
    const res = await postStatus(
      token,
      activity.id,
      kind,
      statusText.trim() || undefined,
      kind === 'delayed' && delay ? Number(delay) : undefined,
    );
    setMessage(
      res.ok
        ? { tone: 'success', text: t('statusSent') }
        : { tone: 'danger', text: t('problems.GENERIC') },
    );
    if (res.ok) {
      setStatusText('');
      onChanged();
    }
  };

  return (
    <article className="card flex flex-col gap-4 p-5 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl print:text-3xl">
            {pickText(activity.title, locale)}
          </h2>
          <p className="text-text-muted">
            {format.dateTime(new Date(activity.startAt), {
              dateStyle: 'full',
              timeStyle: 'short',
              timeZone,
            })}
            {activity.location ? ` · ${activity.location.name}` : ''}
          </p>
          {activity.transport ? (
            <p className="text-sm">
              {[activity.transport.vehicle, activity.transport.from, activity.transport.to]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
        </div>
        {activity.status === 'cancelled' ? <Badge tone="danger">{t('cancelled')}</Badge> : null}
        {activity.headcount !== undefined ? (
          <div className="rounded-card bg-primary px-5 py-3 text-center text-on-primary">
            <p className="font-display text-4xl tabular-nums">{activity.headcount}</p>
            <p className="text-xs uppercase tracking-wide">{t('guests')}</p>
          </div>
        ) : null}
      </header>

      {activity.liveStatus ? (
        <p className="rounded-control bg-accent/15 px-3 py-2 text-sm">
          {t('lastStatus', {
            status: activity.liveStatus.text ?? ts(activity.liveStatus.kind as 'info'),
          })}
        </p>
      ) : null}

      {activity.keptForLater ? (
        <p className="flex w-fit items-center gap-2 rounded-control bg-surface-sunken px-4 py-3 text-lg font-semibold print:text-xl">
          <Clock aria-hidden className="size-5" />
          {t('keptForLater', { count: activity.keptForLater })}
        </p>
      ) : null}

      {activity.dishCounts ? (
        <section className="flex flex-col gap-2">
          {activity.dishCounts.length ? (
            <h3 className="flex items-center gap-2 font-semibold">
              <UtensilsCrossed aria-hidden className="size-4" />
              {t('dishCounts')}
            </h3>
          ) : null}
          <ul className="grid gap-2 sm:grid-cols-2">
            {activity.dishCounts
              .sort((a, b) => b.count - a.count)
              .map((d) => {
                const dish = dishes.get(`${d.courseId}/${d.dishId}`);
                return (
                  <li
                    key={`${d.courseId}/${d.dishId}`}
                    className="flex items-center justify-between gap-3 rounded-control bg-surface-sunken px-4 py-3 text-lg print:text-xl"
                  >
                    <span>
                      <span className="block font-medium">{dish?.name ?? t('removedDish')}</span>
                      {dish ? (
                        <span className="block text-xs text-text-muted">{dish.course}</span>
                      ) : null}
                    </span>
                    <span className="font-display text-2xl tabular-nums">× {d.count}</span>
                  </li>
                );
              })}
          </ul>
          <p className="flex flex-wrap gap-x-6 text-sm">
            {activity.notChosen ? (
              <span>{t('notChosen', { count: activity.notChosen })}</span>
            ) : null}
            {activity.alcoholFree !== undefined ? (
              <span className="inline-flex items-center gap-1">
                <WineOff aria-hidden className="size-4" />
                {t('alcoholFree', { count: activity.alcoholFree })}
              </span>
            ) : null}
          </p>
        </section>
      ) : null}

      {activity.slots && activity.slots.some((s) => s.booked !== undefined) ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('slots')}</h3>
          <ul className="grid gap-2 sm:grid-cols-3">
            {activity.slots.map((s) => (
              <li key={s.id} className="rounded-control bg-surface-sunken px-4 py-2">
                {format.dateTime(new Date(s.startAt), {
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone,
                })}{' '}
                · {s.booked}/{s.capacity}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {activity.guests ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('needsTitle')}</h3>
          {activity.guests.length === 0 ? (
            <p className="text-sm text-text-muted">{t('noNeeds')}</p>
          ) : null}
          <ul className="flex flex-col gap-2">
            {activity.guests.map((g) => {
              const severe = g.allergies?.some((a) => a.severity === 'severe');
              return (
                <li
                  key={g.guestNumber}
                  className={cx(
                    'flex flex-col gap-2 rounded-control border-2 p-3',
                    severe ? 'border-allergen-severe' : 'border-border',
                  )}
                >
                  <p className="font-semibold">
                    {t('guest', { n: g.guestNumber })}
                    {g.firstName ? ` · ${g.firstName}` : ''}
                    {g.choice?.dishes
                      ? ` · ${Object.entries(g.choice.dishes)
                          .map(([c, d]) => dishes.get(`${c}/${d}`)?.name ?? '?')
                          .join(', ')}`
                      : ''}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.allergies?.map((a) => (
                      <AllergenChip key={a.code} code={a.code} severity={a.severity} />
                    ))}
                    {g.intolerances?.map((i, n) =>
                      i.code ? (
                        <AllergenChip key={n} code={i.code} severity={i.severity} />
                      ) : (
                        <Badge key={n}>{i.label}</Badge>
                      ),
                    )}
                    {g.dietType && g.dietType !== 'none' ? (
                      <Badge tone="primary">{tp(`dietTypes.${g.dietType as 'vegan'}`)}</Badge>
                    ) : null}
                    {g.alcohol === 'no' || g.choice?.alcohol === 'no' ? (
                      <Badge>{t('noAlcohol')}</Badge>
                    ) : null}
                  </div>
                  {g.allergies?.some((a) => a.adrenalinePen) ? (
                    <p className="font-bold text-allergen-allergy">{t('pen')}</p>
                  ) : null}
                  {g.dietNote ? <p className="text-sm">{g.dietNote}</p> : null}
                  {g.accessibility
                    ? Object.entries(g.accessibility)
                        .filter(([k, v]) => v === true && k !== 'note')
                        .map(([k]) => (
                          <p key={k} className="text-sm">
                            {tp(`accessibilityOptions.${k as 'wheelchair'}`)}
                          </p>
                        ))
                    : null}
                  {g.note ? <p className="text-sm italic">“{g.note}”</p> : null}
                </li>
              );
            })}
          </ul>
          {activity.needsNotShared ? (
            <p className="text-sm text-text-muted">
              {t('notShared', { count: activity.needsNotShared })}
            </p>
          ) : null}
          {activity.mealIssues ? (
            <p className="rounded-control bg-surface-sunken px-3 py-2 text-sm font-semibold">
              {t('mealIssues', { count: activity.mealIssues })}
            </p>
          ) : null}
        </section>
      ) : null}

      {canMenu || canStatus ? (
        <fieldset
          disabled={!token}
          className="no-print flex min-w-0 flex-col gap-3 border-t border-border pt-4 disabled:opacity-70"
        >
          {canMenu ? (
            <Button variant="secondary" className="w-fit" onClick={() => setMenuOpen(true)}>
              <UtensilsCrossed aria-hidden className="size-4" />
              {activity.menu?.courses.length ? t('editMenu') : t('publishMenu')}
            </Button>
          ) : null}
          {canStatus ? (
            <div className="flex flex-col gap-2">
              <p className="font-semibold">{t('statusTitle')}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void send('ready')}>
                  <Check aria-hidden className="size-4" />
                  {ts('ready')}
                </Button>
                <Button variant="secondary" onClick={() => void send('on_time')}>
                  {ts('on_time')}
                </Button>
                <div className="flex items-center gap-2">
                  <TextInput
                    aria-label={t('delayMinutes')}
                    type="number"
                    min={1}
                    max={600}
                    value={delay}
                    onChange={(e) => setDelay(e.target.value)}
                    className="w-24"
                    placeholder="10"
                  />
                  <Button
                    variant="secondary"
                    disabled={!delay}
                    onClick={() => void send('delayed')}
                  >
                    {t('late')}
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <TextInput
                  aria-label={t('message')}
                  placeholder={t('messagePlaceholder')}
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  maxLength={160}
                  className="max-w-md"
                />
                <Button
                  variant="ghost"
                  disabled={!statusText.trim()}
                  onClick={() => void send('info')}
                >
                  <Send aria-hidden className="size-4" />
                  {t('send')}
                </Button>
              </div>
            </div>
          ) : null}
          {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        </fieldset>
      ) : null}

      {canMenu && token ? (
        <Dialog
          open={menuOpen}
          onOpenChange={setMenuOpen}
          size="lg"
          title={t('menuTitle')}
          description={t('menuBody')}
          closeLabel={t('close')}
          footer={
            <Button
              onClick={async () => {
                const res = await publishMenu(token, activity.id, cleanMenu(courses));
                setMessage(
                  res.ok
                    ? { tone: 'success', text: t('menuPublished') }
                    : { tone: 'danger', text: t('problems.GENERIC') },
                );
                if (res.ok) {
                  setMenuOpen(false);
                  onChanged();
                }
              }}
            >
              <Send aria-hidden className="size-4" />
              {t('publish')}
            </Button>
          }
        >
          <MenuEditor courses={courses} onChange={setCourses} />
        </Dialog>
      ) : null}
    </article>
  );
}
