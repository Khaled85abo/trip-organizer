'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  alcoholPreferences,
  dietTypes,
  eu14Allergens,
  travelProfileSchema,
  type AllergenCode,
  type TravelProfile,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { useRouter } from '@/i18n/navigation';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { loadParse } from '@/lib/parse/client';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchMyProfile } from '@/lib/parse/timeline';

type AllergyLevel = 'none' | 'allergy' | 'severe';

const empty: TravelProfile = travelProfileSchema.parse({});

/**
 * The reusable travel profile (docs/07-data-model.md#travelprofile). It stays
 * the member's own; each trip sees a snapshot only with the member's consent.
 */
export function TravelProfileForm({ returnTo }: { returnTo?: string }) {
  const session = useParseSession();
  const { data, isPending } = useQuery({
    queryKey: ['profile', session.userId],
    queryFn: () => fetchMyProfile(session),
  });
  if (isPending) return <Skeleton className="h-96" />;
  return <ProfileEditor initial={data ?? empty} returnTo={returnTo} />;
}

function ProfileEditor({ initial, returnTo }: { initial: TravelProfile; returnTo?: string }) {
  const t = useTranslations('profile');
  const tc = useTranslations('common');
  const ta = useTranslations('allergens');
  const tr = useTranslations();
  const router = useRouter();
  const session = useParseSession();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<TravelProfile>(initial);
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailOn, setEmailOn] = useState(true);

  useEffect(() => {
    void (async () => {
      const Parse = await loadParse();
      const user = await Parse.User.me(session.sessionToken).catch(() => null);
      const prefs = (user?.get('prefs') ?? {}) as { emailNotifications?: boolean };
      setEmailOn(prefs.emailNotifications !== false);
    })();
  }, [session]);

  const levelOf = (code: AllergenCode): AllergyLevel =>
    profile.allergies.find((a) => a.code === code)?.severity ?? 'none';
  const setLevel = (code: AllergenCode, level: AllergyLevel) =>
    setProfile((p) => ({
      ...p,
      allergies:
        level === 'none'
          ? p.allergies.filter((a) => a.code !== code)
          : p.allergies.some((a) => a.code === code)
            ? p.allergies.map((a) => (a.code === code ? { ...a, severity: level } : a))
            : [...p.allergies, { code, severity: level }],
    }));

  const saveEmailPref = async (on: boolean) => {
    setEmailOn(on);
    const Parse = await loadParse();
    const user = await Parse.User.me(session.sessionToken);
    user.set('prefs', { ...((user.get('prefs') as object) ?? {}), emailNotifications: on });
    await user.save(null, { sessionToken: session.sessionToken }).catch(() => setEmailOn(!on));
  };

  const save = async () => {
    const candidate = {
      ...profile,
      dietNote: profile.dietNote?.trim() || undefined,
      phone: profile.phone?.trim() || undefined,
      emergencyContact:
        profile.emergencyContact?.name.trim() || profile.emergencyContact?.phone.trim()
          ? profile.emergencyContact
          : undefined,
      intolerances: profile.intolerances.filter((i) => i.code || i.label?.trim()),
      accessibility: {
        ...profile.accessibility,
        note: profile.accessibility.note?.trim() || undefined,
      },
    };
    const parsed = travelProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.join('.') ?? '';
      setStatus({
        tone: 'danger',
        text: path.startsWith('emergencyContact')
          ? t('errors.emergency')
          : path === 'phone'
            ? t('errors.phone')
            : `${path}: ${issue?.message}`,
      });
      return;
    }
    setBusy(true);
    try {
      await cloud('saveTravelProfile', parsed.data, session.sessionToken);
      await queryClient.invalidateQueries({ queryKey: ['profile', session.userId] });
      await queryClient.invalidateQueries({ queryKey: ['trip'] });
      if (returnTo) router.push(returnTo);
      else setStatus({ tone: 'success', text: t('saved') });
    } catch (error) {
      setStatus({
        tone: 'danger',
        text: errorDetail(error) ?? tr(errorKey(error) as 'errors.GENERIC'),
      });
    } finally {
      setBusy(false);
    }
  };

  const accessibilityKeys = [
    'wheelchair',
    'reducedMobility',
    'hearing',
    'vision',
    'motionSickness',
  ] as const;
  const contact = profile.emergencyContact ?? { name: '', phone: '' };

  return (
    <div className="flex flex-col gap-8">
      <Notice tone="info">{t('privacyNote')}</Notice>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('diet')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('dietType')}>
            <Select
              value={profile.dietType}
              onChange={(e) =>
                setProfile({ ...profile, dietType: e.target.value as TravelProfile['dietType'] })
              }
            >
              {dietTypes.map((d) => (
                <option key={d} value={d}>
                  {t(`dietTypes.${d}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('dietNote')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={profile.dietNote ?? ''}
              onChange={(e) => setProfile({ ...profile, dietNote: e.target.value })}
              maxLength={200}
            />
          </Field>
        </div>
        <SegmentedControl
          label={t('alcohol')}
          value={profile.alcohol}
          onChange={(alcohol) => setProfile({ ...profile, alcohol })}
          options={alcoholPreferences.map((a) => ({ value: a, label: t(`alcoholOptions.${a}`) }))}
        />
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('allergies')}</h2>
        <p className="text-sm text-text-muted">{t('allergiesBody')}</p>
        <ul className="divide-y divide-border">
          {eu14Allergens.map((code) => {
            const level = levelOf(code);
            const entry = profile.allergies.find((a) => a.code === code);
            return (
              <li
                key={code}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span id={`allergen-${code}`} className="font-medium">
                  {ta(`codes.${code}`)}
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <SegmentedControl
                    label={ta(`codes.${code}`)}
                    value={level}
                    onChange={(next) => setLevel(code, next)}
                    options={[
                      { value: 'none', label: t('levels.none') },
                      { value: 'allergy', label: ta('severity.allergy') },
                      { value: 'severe', label: ta('severity.severe') },
                    ]}
                    className="min-w-72"
                  />
                  {level !== 'none' ? (
                    <Checkbox
                      checked={Boolean(entry?.adrenalinePen)}
                      onChange={(pen) =>
                        setProfile((p) => ({
                          ...p,
                          allergies: p.allergies.map((a) =>
                            a.code === code ? { ...a, adrenalinePen: pen || undefined } : a,
                          ),
                        }))
                      }
                      label={t('adrenalinePen')}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('intolerances')}</h2>
        <p className="text-sm text-text-muted">{t('intolerancesBody')}</p>
        {profile.intolerances.map((item, i) => (
          <div key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Field label={t('intoleranceCode')}>
              <Select
                value={item.code ?? ''}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    intolerances: p.intolerances.map((x, j) =>
                      j === i
                        ? { ...x, code: (e.target.value || undefined) as AllergenCode | undefined }
                        : x,
                    ),
                  }))
                }
              >
                <option value="">{t('intoleranceOther')}</option>
                {eu14Allergens.map((code) => (
                  <option key={code} value={code}>
                    {ta(`codes.${code}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('intoleranceLabel')} optional optionalLabel={tc('optional')}>
              <TextInput
                value={item.label ?? ''}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    intolerances: p.intolerances.map((x, j) =>
                      j === i ? { ...x, label: e.target.value || undefined } : x,
                    ),
                  }))
                }
              />
            </Field>
            <Field label={t('intoleranceSeverity')}>
              <Select
                value={item.severity}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    intolerances: p.intolerances.map((x, j) =>
                      j === i
                        ? { ...x, severity: e.target.value as 'preference' | 'intolerance' }
                        : x,
                    ),
                  }))
                }
              >
                <option value="intolerance">{ta('severity.intolerance')}</option>
                <option value="preference">{ta('severity.preference')}</option>
              </Select>
            </Field>
            <IconButton
              label={tc('remove')}
              icon={<Trash2 className="size-5" />}
              onClick={() =>
                setProfile((p) => ({
                  ...p,
                  intolerances: p.intolerances.filter((_, j) => j !== i),
                }))
              }
            />
          </div>
        ))}
        <Button
          variant="secondary"
          className="w-fit"
          onClick={() =>
            setProfile((p) => ({
              ...p,
              intolerances: [...p.intolerances, { severity: 'intolerance' }],
            }))
          }
        >
          <Plus aria-hidden className="size-4" />
          {t('addIntolerance')}
        </Button>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-display text-2xl">{t('accessibility')}</h2>
        {accessibilityKeys.map((key) => (
          <Checkbox
            key={key}
            checked={Boolean(profile.accessibility[key])}
            onChange={(on) =>
              setProfile((p) => ({
                ...p,
                accessibility: { ...p.accessibility, [key]: on || undefined },
              }))
            }
            label={t(`accessibilityOptions.${key}`)}
          />
        ))}
        <Field label={t('accessibilityNote')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={profile.accessibility.note ?? ''}
            onChange={(e) =>
              setProfile((p) => ({
                ...p,
                accessibility: { ...p.accessibility, note: e.target.value },
              }))
            }
            maxLength={200}
          />
        </Field>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('emergency')}</h2>
        <p className="text-sm text-text-muted">{t('emergencyBody')}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('contactName')}>
            <TextInput
              value={contact.name}
              onChange={(e) =>
                setProfile({ ...profile, emergencyContact: { ...contact, name: e.target.value } })
              }
            />
          </Field>
          <Field label={t('contactPhone')}>
            <TextInput
              inputMode="tel"
              value={contact.phone}
              onChange={(e) =>
                setProfile({ ...profile, emergencyContact: { ...contact, phone: e.target.value } })
              }
            />
          </Field>
          <Field label={t('contactRelation')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={contact.relation ?? ''}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  emergencyContact: { ...contact, relation: e.target.value || undefined },
                })
              }
            />
          </Field>
        </div>
        <Field label={t('phone')} hint={t('phoneHint')} optional optionalLabel={tc('optional')}>
          <TextInput
            inputMode="tel"
            value={profile.phone ?? ''}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            className="max-w-sm"
          />
        </Field>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('notifications')}</h2>
        <Switch
          label={t('emailNotifications')}
          description={t('emailNotificationsHint')}
          checked={emailOn}
          onChange={(on) => void saveEmailPref(on)}
        />
      </section>

      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
      <Button onClick={save} disabled={busy} size="lg" className="w-fit">
        <Save aria-hidden className="size-4" />
        {busy ? tc('saving') : returnTo ? t('saveAndContinue') : tc('save')}
      </Button>
    </div>
  );
}
