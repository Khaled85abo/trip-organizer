'use client';

import {
  Accessibility,
  CalendarDays,
  GlassWater,
  Leaf,
  Mail,
  Phone,
  Plus,
  Send,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState, useTransition, type ReactNode } from 'react';
import {
  countryOfTimeZone,
  currencyOf,
  utcToZonedDate,
  type VenueNeeds,
  type VenueView,
} from '@trip-organizer/shared';
import { CurrencySelect } from '@/components/prepared/CurrencySelect';
import { MenuEditor, cleanMenu } from '@/components/plan/MenuEditor';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { formatMoney, readAmount } from '@/lib/prepared/money';
import { ltr } from '@/lib/text/bidi';
import { answerVenue } from '@/lib/venue/actions';

/** The request, and the venue's answer: yes or no, a price, a menu, a line. */
export function VenueAnswerForm({ token, initial }: { token: string; initial: VenueView }) {
  const t = useTranslations('venueView');
  const te = useTranslations('errors');
  const tc = useTranslations('common');
  const locale = useLocale();
  const format = useFormatter();
  const [view, setView] = useState(initial);
  const given = view.answer;
  const [can, setCan] = useState(given ? (given.can ? 'yes' : 'no') : 'yes');
  const [price, setPrice] = useState(given?.price ? String(given.price.amount) : '');
  const [currency, setCurrency] = useState(
    given?.price?.currency ??
      view.budget?.currency ??
      currencyOf(countryOfTimeZone(view.timeZone)) ??
      'EUR',
  );
  const [until, setUntil] = useState(given?.until ?? '');
  const [message, setMessage] = useState(given?.message ?? '');
  const [courses, setCourses] = useState(given?.courses ?? []);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const date = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: view.timeZone,
    });
  const amount = readAmount(price);
  const badPrice = price.trim() !== '' && !amount;
  const total =
    can === 'yes' && amount ? formatMoney(amount * view.people, currency, locale) : null;

  const send = () =>
    startTransition(async () => {
      setProblem(null);
      setSent(false);
      const yes = can === 'yes';
      const res = await answerVenue(token, {
        can: yes,
        ...(yes && amount ? { price: { amount, currency } } : {}),
        courses: yes ? cleanMenu(courses) : [],
        message: message.trim(),
        ...(yes && until ? { until } : {}),
      });
      if (res.ok) {
        setView(res.view);
        setSent(true);
      } else setProblem(res.reason);
    });

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <p className="text-text-muted">{t('hello', { venue: view.venue })}</p>
        <h1 className="text-3xl font-extrabold leading-tight text-text">
          <bdi>{view.title}</bdi>
        </h1>
        <p className="text-text-muted">{t('asks', { name: view.contact.name ?? t('someone') })}</p>
      </header>

      {view.state === 'closed' ? (
        <Notice>{t('closed')}</Notice>
      ) : view.state === 'chosen' ? (
        <Notice tone="success">{t('chosen', { name: view.contact.name ?? t('someone') })}</Notice>
      ) : null}

      <section aria-labelledby="request" className="card flex flex-col gap-4 p-4 sm:p-5">
        <h2 id="request" className="text-xl font-extrabold text-text">
          {t('request')}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Line icon={CalendarDays} label={t('when')}>
            {date(view.startAt)}
          </Line>
          <Line icon={Users} label={t('people')}>
            {t('peopleCount', { count: view.people })}
          </Line>
          {view.budget ? (
            <Line icon={Wallet} label={t('budget')}>
              {t('budgetEach', {
                amount: formatMoney(view.budget.amount, view.budget.currency, locale),
              })}
            </Line>
          ) : null}
        </dl>
        {view.wishes ? (
          <div>
            <h3 className="text-sm text-text-muted">{t('wishes')}</h3>
            <p dir="auto" className="whitespace-pre-line leading-relaxed text-text">
              {view.wishes}
            </p>
          </div>
        ) : null}
        {view.needs ? <Needs needs={view.needs} /> : null}
        {view.contact.phone || view.contact.email ? (
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            {view.contact.phone ? (
              <a
                href={`tel:${view.contact.phone.replace(/[^+0-9]/g, '')}`}
                className="inline-flex min-h-11 items-center gap-2 font-bold text-primary"
              >
                <Phone aria-hidden className="size-4" />
                {ltr(view.contact.phone)}
              </a>
            ) : null}
            {view.contact.email ? (
              <a
                href={`mailto:${view.contact.email}`}
                className="inline-flex min-h-11 items-center gap-2 font-bold text-primary"
              >
                <Mail aria-hidden className="size-4" />
                {ltr(view.contact.email)}
              </a>
            ) : null}
          </p>
        ) : null}
      </section>

      {view.state === 'open' ? (
        <form
          className="card flex flex-col gap-5 p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div>
            <h2 className="text-xl font-extrabold text-text">{t('yourAnswer')}</h2>
            <p className="text-text-muted">
              {t('until', {
                date: format.dateTime(new Date(view.closesAt), {
                  dateStyle: 'long',
                  timeZone: view.timeZone,
                }),
              })}
            </p>
          </div>
          <SegmentedControl
            label={t('canYou')}
            options={[
              { value: 'yes', label: t('yes') },
              { value: 'no', label: t('no') },
            ]}
            value={can}
            onChange={(v) => setCan(v)}
          />
          {can === 'yes' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t('price')}
                  hint={total ? t('total', { amount: total }) : t('priceHint')}
                  error={badPrice ? t('badPrice') : null}
                  optional
                  optionalLabel={tc('optional')}
                >
                  <TextInput
                    inputMode="decimal"
                    dir="ltr"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </Field>
                <Field label={t('currency')}>
                  <CurrencySelect value={currency} onChange={setCurrency} />
                </Field>
                <Field label={t('offerUntil')} optional optionalLabel={tc('optional')}>
                  <TextInput
                    type="date"
                    value={until}
                    max={utcToZonedDate(new Date(view.closesAt), view.timeZone)}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </Field>
              </div>
              {view.meal ? (
                <div className="flex flex-col gap-3">
                  <div>
                    <h3 className="font-bold text-text">{t('menu')}</h3>
                    <p className="text-sm text-text-muted">{t('menuHint')}</p>
                  </div>
                  {courses.length ? (
                    <MenuEditor courses={courses} onChange={setCourses} />
                  ) : (
                    <Button
                      variant="secondary"
                      className="w-fit"
                      onClick={() =>
                        setCourses([
                          {
                            id: 'c1',
                            title: { default: '' },
                            dishes: [{ id: 'd1', name: { default: '' }, allergens: [], diets: [] }],
                          },
                        ])
                      }
                    >
                      <Plus aria-hidden className="size-4" />
                      {t('addMenu')}
                    </Button>
                  )}
                </div>
              ) : null}
            </>
          ) : null}
          <Field label={t('message')} optional optionalLabel={tc('optional')}>
            <TextArea
              dir="auto"
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          {problem ? (
            <Notice tone="danger">
              {te(
                problem === 'LINK_INVALID' || problem === 'VENUE_REQUEST_CLOSED'
                  ? problem
                  : 'GENERIC',
              )}
            </Notice>
          ) : null}
          {sent ? <Notice tone="success">{t('sent')}</Notice> : null}
          <Button type="submit" size="lg" disabled={pending || badPrice}>
            <Send aria-hidden className="size-5 rtl:-scale-x-100" />
            {t(pending ? 'sending' : given ? 'sendAgain' : 'send')}
          </Button>
          <p className="text-sm text-text-muted">{t('noBooking')}</p>
        </form>
      ) : null}
    </div>
  );
}

function Line({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
      <div>
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className="font-semibold text-text">{children}</dd>
      </div>
    </div>
  );
}

/** The group's needs as numbers. */
function Needs({ needs }: { needs: VenueNeeds }) {
  const t = useTranslations('venueView');
  const tp = useTranslations('profile');
  const format = useFormatter();
  const n = (count: number) => (
    <span className="min-w-8 text-end font-extrabold tabular-nums text-text">
      {format.number(count)}
    </span>
  );
  const rows: { key: string; count: number; body: ReactNode }[] = [
    ...needs.allergies.map((a) => ({
      key: `${a.code}:${a.severe}`,
      count: a.count,
      body: <AllergenChip code={a.code} severity={a.severe ? 'severe' : 'allergy'} />,
    })),
    ...needs.intolerances.map((a) => ({
      key: `i:${a.code}`,
      count: a.count,
      body: <AllergenChip code={a.code} severity="intolerance" />,
    })),
    ...needs.diets.map((d) => ({
      key: d.diet,
      count: d.count,
      body: <Plain icon={Leaf}>{tp(`dietTypes.${d.diet}`)}</Plain>,
    })),
    ...(needs.alcoholFree
      ? [
          {
            key: 'alcohol',
            count: needs.alcoholFree,
            body: <Plain icon={GlassWater}>{tp('alcoholOptions.no')}</Plain>,
          },
        ]
      : []),
    ...needs.access.map((a) => ({
      key: a.need,
      count: a.count,
      body: <Plain icon={Accessibility}>{t(`access.${a.need}`)}</Plain>,
    })),
  ];
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm text-text-muted">{t('needs')}</h3>
      {rows.length ? (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-3">
              {n(row.count)}
              {row.body}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('noNeeds')}</p>
      )}
      {needs.notShared ? (
        <p className="text-sm text-text-muted">{t('notShared', { count: needs.notShared })}</p>
      ) : null}
    </div>
  );
}

function Plain({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-text">
      <Icon aria-hidden className="size-4 text-primary" />
      {children}
    </span>
  );
}
