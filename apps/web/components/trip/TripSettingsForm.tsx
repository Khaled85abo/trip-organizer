'use client';

import { Plus, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  doorCounts,
  groupSupportKinds,
  updateTripInputSchema,
  utcToZonedDate,
  type ModePreference,
  type TripContact,
  type TripThemeId,
} from '@trip-organizer/shared';
import { cleanFacilities, FacilitiesEditor } from '@/components/facilities/FacilitiesEditor';
import { DoorsEditor } from '@/components/quietHelpers/DoorsEditor';
import { ArchiveSettings } from '@/components/memories/ArchiveSettings';
import { Button } from '@/components/ui/Button';
import { PageHero } from '@/components/ui/PageHero';
import { Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ThemePicker } from '@/components/wizard/ThemePicker';
import { useRouter } from '@/i18n/navigation';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline, type TripInfo } from '@/lib/parse/timeline';
import { CoverSettings } from './CoverSettings';
import { SettingsSection } from './SettingsSection';
import { WeatherScenesSettings } from './WeatherScenesSettings';

/** An organizer's trip settings: details, theme, emergency information and retention (Q9). */
export function TripSettings({ tripId }: { tripId: string }) {
  const { data } = useTimeline(tripId);
  if (!data) return null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <SettingsHero />
      <CoverSettings trip={data.trip} />
      <WeatherScenesSettings trip={data.trip} />
      <TripSettingsForm trip={data.trip} />
    </div>
  );
}

function SettingsHero() {
  const t = useTranslations('settings');
  return <PageHero art="gear" title={t('heroTitle')} tagline={t('heroTagline')} />;
}

function TripSettingsForm({ trip }: { trip: TripInfo }) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const tw = useTranslations('wizard');
  const ta = useTranslations('appearance');
  const tr = useTranslations();
  const router = useRouter();
  const { sessionToken } = useParseSession();

  const [title, setTitle] = useState(trip.title.default);
  const [emoji, setEmoji] = useState(trip.emoji ?? '');
  const [destination, setDestination] = useState(trip.destination ?? '');
  const [startDate, setStartDate] = useState(
    utcToZonedDate(new Date(trip.startDate), trip.timeZone),
  );
  const [endDate, setEndDate] = useState(utcToZonedDate(new Date(trip.endDate), trip.timeZone));
  const [timeZone, setTimeZone] = useState(trip.timeZone);
  const [themeId, setThemeId] = useState<TripThemeId>(
    trip.themeId === 'winter-aurora' ? 'winter-aurora' : 'archipelago',
  );
  const [mode, setMode] = useState<ModePreference>(trip.mode);
  const tf = useTranslations('facilities');
  const td = useTranslations('doors');
  const [settings, setSettings] = useState(trip.settings);
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return [trip.timeZone];
    }
  }, [trip.timeZone]);

  const setContact = (i: number, patch: Partial<TripContact>) =>
    setSettings((s) => ({
      ...s,
      contacts: s.contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)),
    }));

  const save = async () => {
    const input = {
      tripId: trip.id,
      title: { ...trip.title, default: title.trim() },
      startDate,
      endDate,
      timeZone,
      theme: { id: themeId, mode },
      emoji: emoji.trim() || null,
      destination: destination.trim() ? { name: destination.trim() } : null,
      settings: {
        ...settings,
        contacts: settings.contacts.filter((c) => c.name.trim() || c.phone.trim()),
        groupSupport: cleanFacilities({ items: settings.groupSupport ?? [] })?.items ?? [],
        emergency: {
          ...settings.emergency,
          hospital: settings.emergency.hospital?.name.trim()
            ? settings.emergency.hospital
            : undefined,
        },
      },
    };
    const parsed = updateTripInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setStatus({ tone: 'danger', text: `${issue?.path.join('.')}: ${issue?.message}` });
      return;
    }
    setBusy(true);
    try {
      await cloud('updateTrip', parsed.data, sessionToken);
      setStatus({ tone: 'success', text: t('saved') });
      router.refresh();
    } catch (error) {
      setStatus({
        tone: 'danger',
        text: errorDetail(error) ?? tr(errorKey(error) as 'errors.GENERIC'),
      });
    } finally {
      setBusy(false);
    }
  };

  const hospital = settings.emergency.hospital ?? { name: '' };

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection id="settings-details" title={t('details')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tw('fields.title')} className="sm:col-span-2">
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </Field>
          <Field label={tw('fields.startDate')}>
            <TextInput
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field label={tw('fields.endDate')}>
            <TextInput
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
          <Field label={tw('fields.destination')} optional optionalLabel={tc('optional')}>
            <TextInput value={destination} onChange={(e) => setDestination(e.target.value)} />
          </Field>
          <Field label={tw('fields.emoji')} optional optionalLabel={tc('optional')}>
            <TextInput value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} />
          </Field>
          <Field label={tw('fields.timeZone')} className="sm:col-span-2">
            <Select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </SettingsSection>

      <SettingsSection id="settings-theme" title={t('theme')}>
        <SegmentedControl
          label={ta('mode.label')}
          value={mode}
          onChange={setMode}
          options={(['auto', 'light', 'dark'] as const).map((m) => ({
            value: m,
            label: ta(`mode.${m}`),
          }))}
          className="max-w-sm"
        />
        <ThemePicker value={themeId} onChange={setThemeId} mode={mode} />
      </SettingsSection>

      <SettingsSection id="settings-emergency" title={t('emergency')} hint={t('emergencyBody')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('emergencyNumber')}>
            <TextInput
              value={settings.emergency.number}
              inputMode="tel"
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: { ...s.emergency, number: e.target.value },
                }))
              }
            />
          </Field>
          <Field label={t('hospitalName')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={hospital.name}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: { ...s.emergency, hospital: { ...hospital, name: e.target.value } },
                }))
              }
            />
          </Field>
          <Field label={t('hospitalAddress')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={hospital.address ?? ''}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: { ...s.emergency, hospital: { ...hospital, address: e.target.value } },
                }))
              }
            />
          </Field>
          <Field label={t('hospitalPhone')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={hospital.phone ?? ''}
              inputMode="tel"
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: {
                    ...s.emergency,
                    hospital: { ...hospital, phone: e.target.value || undefined },
                  },
                }))
              }
            />
          </Field>
        </div>
        <h3 className="mt-2 text-lg font-extrabold text-text">{t('contacts')}</h3>
        <p className="text-sm text-text-muted">{t('contactsBody')}</p>
        <ul className="flex flex-col gap-3">
          {settings.contacts.map((contact, i) => (
            <li key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <Field label={t('contactName')}>
                <TextInput
                  value={contact.name}
                  onChange={(e) => setContact(i, { name: e.target.value })}
                />
              </Field>
              <Field label={t('contactPhone')}>
                <TextInput
                  value={contact.phone}
                  inputMode="tel"
                  onChange={(e) => setContact(i, { phone: e.target.value })}
                />
              </Field>
              <Field label={t('contactRole')} optional optionalLabel={tc('optional')}>
                <TextInput
                  value={contact.role ?? ''}
                  onChange={(e) => setContact(i, { role: e.target.value || undefined })}
                />
              </Field>
              <IconButton
                label={tc('remove')}
                icon={<Trash2 className="size-5" />}
                onClick={() =>
                  setSettings((s) => ({ ...s, contacts: s.contacts.filter((_, j) => j !== i) }))
                }
              />
            </li>
          ))}
        </ul>
        {settings.contacts.length < 5 ? (
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() =>
              setSettings((s) => ({ ...s, contacts: [...s.contacts, { name: '', phone: '' }] }))
            }
          >
            <Plus aria-hidden className="size-4" />
            {t('addContact')}
          </Button>
        ) : null}
      </SettingsSection>

      <SettingsSection
        id="settings-support"
        title={tf('overview.groupTitle')}
        hint={tf('settingsHint')}
      >
        <FacilitiesEditor
          value={{ items: settings.groupSupport ?? [] }}
          onChange={(value) => setSettings((s) => ({ ...s, groupSupport: value.items }))}
          kinds={groupSupportKinds}
          withWalk={false}
          defaultOpen
          title={tf('settingsEditorTitle')}
          hint={tf('settingsEditorHint')}
        />
      </SettingsSection>

      <SettingsSection id="settings-doors" title={td('title')} hint={td('hint')}>
        <Field
          label={td('howMany')}
          hint={settings.doors === trip.settings.doors ? undefined : td('saveFirst')}
        >
          <Select
            value={settings.doors}
            onChange={(e) => {
              const doors = doorCounts.find((n) => n === Number(e.target.value)) ?? 0;
              setSettings((s) => ({ ...s, doors }));
            }}
            className="max-w-xs"
          >
            <option value={0}>{td('off')}</option>
            {doorCounts.map((n) => (
              <option key={n} value={n}>
                {td('days', { count: n })}
              </option>
            ))}
          </Select>
        </Field>
        {trip.settings.doors ? <DoorsEditor trip={trip} /> : null}
      </SettingsSection>

      <SettingsSection id="settings-privacy" title={t('privacy')}>
        <Field label={t('retention')} hint={t('retentionHint')}>
          <TextInput
            type="number"
            min={0}
            max={90}
            value={settings.retentionDays}
            onChange={(e) =>
              setSettings((s) => ({
                ...s,
                retentionDays: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
              }))
            }
            className="max-w-32"
          />
        </Field>
        <Switch
          label={t('memberPods')}
          description={t('memberPodsHint')}
          checked={settings.memberPods}
          onChange={(memberPods) => setSettings((s) => ({ ...s, memberPods }))}
        />
        <Switch
          label={t('passport')}
          description={t('passportHint')}
          checked={settings.passport}
          onChange={(passport) => setSettings((s) => ({ ...s, passport }))}
        />
        <Switch
          label={t('postcards')}
          description={t('postcardsHint')}
          checked={settings.postcards}
          onChange={(postcards) => setSettings((s) => ({ ...s, postcards }))}
        />
        <Switch
          label={t('atHome')}
          description={t('atHomeHint')}
          checked={settings.atHome}
          onChange={(atHome) => setSettings((s) => ({ ...s, atHome }))}
        />
        <Switch
          label={t('ourMap')}
          description={t('ourMapHint')}
          checked={settings.ourMap}
          onChange={(ourMap) => setSettings((s) => ({ ...s, ourMap }))}
        />
        <Switch
          label={t('nameGame')}
          description={t('nameGameHint')}
          checked={settings.nameGame}
          onChange={(nameGame) => setSettings((s) => ({ ...s, nameGame }))}
        />
      </SettingsSection>

      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
      <Button onClick={save} disabled={busy} size="lg" className="w-full sm:w-fit">
        <Save aria-hidden className="size-4" />
        {busy ? tc('saving') : tc('save')}
      </Button>

      <ArchiveSettings trip={trip} />
    </div>
  );
}
