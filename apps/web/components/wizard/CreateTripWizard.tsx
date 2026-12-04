'use client';

import { ArrowLeft, ArrowRight, Check, Upload } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, type ChangeEvent } from 'react';
import {
  createTripInputSchema,
  parseEmailList,
  type ModePreference,
  type TripThemeId,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, Select, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useRouter } from '@/i18n/navigation';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { suggestTheme, ThemePicker } from './ThemePicker';

const steps = ['basics', 'theme', 'people', 'review'] as const;
type Step = (typeof steps)[number];

function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Stockholm';
  } catch {
    return 'Europe/Stockholm';
  }
}

/**
 * The trip creation wizard (docs/04-features.md#trip-creation-wizard-p2):
 * name and dates, a theme with a live preview, the people to invite, and a
 * review. Cover photos arrive with uploads; templates in Phase 4.
 */
export function CreateTripWizard() {
  const t = useTranslations('wizard');
  const tc = useTranslations('common');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const { sessionToken } = useParseSession();

  const [step, setStep] = useState<Step>('basics');
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [timeZone, setTimeZone] = useState(browserTimeZone);
  const [themeId, setThemeId] = useState<TripThemeId | null>(null);
  const [mode, setMode] = useState<ModePreference>('auto');
  const [emailText, setEmailText] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return ['Europe/Stockholm', 'Europe/London', 'UTC'];
    }
  }, []);
  const suggested = startDate ? suggestTheme(startDate) : 'archipelago';
  const theme = themeId ?? suggested;
  const emails = useMemo(() => parseEmailList(emailText), [emailText]);
  const index = steps.indexOf(step);

  const input = {
    title: { default: title.trim() },
    startDate,
    endDate,
    timeZone,
    theme: { id: theme, mode },
    ...(emoji.trim() ? { emoji: emoji.trim() } : {}),
    ...(destination.trim() ? { destination: { name: destination.trim() } } : {}),
  };

  const validateBasics = () => {
    const parsed = createTripInputSchema.safeParse(input);
    if (parsed.success) {
      setErrors({});
      return true;
    }
    const next: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      next[key] ??= key === 'endDate' ? t('errors.endBeforeStart') : t('errors.required');
    }
    setErrors(next);
    return false;
  };

  const next = () => {
    if (step === 'basics' && !validateBasics()) return;
    setStep(steps[Math.min(index + 1, steps.length - 1)]!);
  };

  const readCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || file.size > 1_000_000) return;
    const text = await file.text();
    setEmailText((current) => [current, text].filter(Boolean).join('\n'));
  };

  const create = async () => {
    if (!validateBasics()) {
      setStep('basics');
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const { tripId } = await cloud<{ tripId: string }>('createTrip', input, sessionToken);
      if (emails.valid.length) {
        await cloud(
          'inviteMembers',
          { tripId, emails: emails.valid, locale: locale === 'sv' ? 'sv' : 'en' },
          sessionToken,
        ).catch(() => undefined);
      }
      router.push(`/trips/${tripId}/plan`);
    } catch (error) {
      setFailure(errorDetail(error) ?? te(errorKey(error) as 'errors.GENERIC'));
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex gap-2" aria-label={t('progress')}>
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={s === step ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-pill ${i <= index ? 'bg-primary' : 'bg-surface-sunken'}`}
          >
            <span className="sr-only">
              {t(`steps.${s}`)}
              {i < index ? ` (${tc('done')})` : ''}
            </span>
          </li>
        ))}
      </ol>
      <h2 className="font-display text-2xl">{t(`steps.${step}`)}</h2>

      {step === 'basics' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('fields.title')} error={errors.title ?? null} className="sm:col-span-2">
            <TextInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('fields.titlePlaceholder')}
              maxLength={120}
              autoFocus
            />
          </Field>
          <Field label={t('fields.startDate')} error={errors.startDate ?? null}>
            <TextInput
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field label={t('fields.endDate')} error={errors.endDate ?? null}>
            <TextInput
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
          <Field label={t('fields.destination')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={t('fields.destinationPlaceholder')}
              maxLength={120}
            />
          </Field>
          <Field
            label={t('fields.emoji')}
            optional
            optionalLabel={tc('optional')}
            hint={t('fields.emojiHint')}
          >
            <TextInput value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} />
          </Field>
          <Field
            label={t('fields.timeZone')}
            hint={t('fields.timeZoneHint')}
            className="sm:col-span-2"
          >
            <Select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : null}

      {step === 'theme' ? (
        <div className="flex flex-col gap-4">
          <p className="text-text-muted">{t('theme.body')}</p>
          <SegmentedControl
            label={te('appearance.mode.label')}
            value={mode}
            onChange={setMode}
            options={(['auto', 'light', 'dark'] as const).map((m) => ({
              value: m,
              label: te(`appearance.mode.${m}`),
            }))}
            className="max-w-sm"
          />
          <ThemePicker value={theme} onChange={setThemeId} mode={mode} suggested={suggested} />
        </div>
      ) : null}

      {step === 'people' ? (
        <div className="flex flex-col gap-4">
          <p className="text-text-muted">{t('people.body')}</p>
          <Field label={t('people.emails')} hint={t('people.emailsHint')}>
            <TextArea
              value={emailText}
              onChange={(e) => setEmailText(e.target.value)}
              rows={6}
              placeholder="maria@example.se, ahmed@example.se"
            />
          </Field>
          <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-control bg-primary-soft px-4 text-sm font-medium text-on-primary-soft">
            <Upload aria-hidden className="size-4" />
            {t('people.csv')}
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={readCsv}
              className="sr-only"
            />
          </label>
          <p aria-live="polite" className="text-sm">
            {t('people.count', { count: emails.valid.length })}
            {emails.invalid.length
              ? ` · ${t('people.invalid', { list: emails.invalid.slice(0, 5).join(', ') })}`
              : ''}
          </p>
        </div>
      ) : null}

      {step === 'review' ? (
        <dl className="card grid gap-3 p-5 sm:grid-cols-[auto_1fr]">
          <dt className="font-medium">{t('fields.title')}</dt>
          <dd>
            {emoji ? `${emoji} ` : ''}
            {title}
          </dd>
          <dt className="font-medium">{t('review.dates')}</dt>
          <dd>
            {startDate && endDate
              ? format.dateTimeRange(
                  new Date(`${startDate}T12:00:00Z`),
                  new Date(`${endDate}T12:00:00Z`),
                  {
                    dateStyle: 'long',
                    timeZone: 'UTC',
                  },
                )
              : '—'}{' '}
            · {timeZone.replaceAll('_', ' ')}
          </dd>
          {destination ? (
            <>
              <dt className="font-medium">{t('fields.destination')}</dt>
              <dd>{destination}</dd>
            </>
          ) : null}
          <dt className="font-medium">{t('review.theme')}</dt>
          <dd>{te(`themes.${theme}`)}</dd>
          <dt className="font-medium">{t('review.invites')}</dt>
          <dd>{t('people.count', { count: emails.valid.length })}</dd>
        </dl>
      ) : null}

      {failure ? <Notice tone="danger">{failure}</Notice> : null}

      <div className="flex justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => setStep(steps[Math.max(index - 1, 0)]!)}
          disabled={index === 0 || busy}
        >
          <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {tc('back')}
        </Button>
        {step === 'review' ? (
          <Button onClick={create} disabled={busy} size="lg">
            <Check aria-hidden className="size-4" />
            {busy ? t('creating') : t('create')}
          </Button>
        ) : (
          <Button onClick={next}>
            {step === 'people' && !emails.valid.length ? t('people.skip') : tc('next')}
            <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
          </Button>
        )}
      </div>
    </div>
  );
}
