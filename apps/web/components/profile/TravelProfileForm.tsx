'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bean,
  Check,
  Droplets,
  Egg,
  Fish,
  Flower2,
  GlassWater,
  Leaf,
  Milk,
  Moon,
  Nut,
  Plus,
  Salad,
  Save,
  Shell,
  Shrimp,
  Smile,
  Sprout,
  Star,
  Trash2,
  Utensils,
  Wheat,
  Wine,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  alcoholPreferences,
  dietTypes,
  eu14Allergens,
  travelProfileSchema,
  type AllergenCode,
  type TravelProfile,
} from '@trip-organizer/shared';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { loadParse } from '@/lib/parse/client';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchMyProfile } from '@/lib/parse/timeline';

type AllergyLevel = 'none' | 'allergy' | 'severe';

type IconTint = { Icon: LucideIcon; tint: string };

/** Small tinted icons per row, after design/'s "Dietary Preferences". */
const drinkIcons: Record<TravelProfile['alcohol'], IconTint> = {
  yes: { Icon: Wine, tint: 'bg-[#FCE7F3] text-[#BE185D]' },
  no: { Icon: GlassWater, tint: 'bg-[#E0F0FF] text-[#2563EB]' },
  no_preference: { Icon: Smile, tint: 'bg-[#FFF1DB] text-[#D97706]' },
};

const dietIcons: Record<TravelProfile['dietType'], IconTint> = {
  none: { Icon: Utensils, tint: 'bg-[#FFF1DB] text-[#D97706]' },
  vegetarian: { Icon: Leaf, tint: 'bg-[#E3F6E5] text-[#16A34A]' },
  vegan: { Icon: Sprout, tint: 'bg-[#E3F6E5] text-[#15803D]' },
  pescetarian: { Icon: Fish, tint: 'bg-[#E0F0FF] text-[#2563EB]' },
  halal: { Icon: Moon, tint: 'bg-[#EDE9FE] text-[#7C3AED]' },
  kosher: { Icon: Star, tint: 'bg-[#EDE9FE] text-[#6D28D9]' },
  other: { Icon: Salad, tint: 'bg-[#FCE7F3] text-[#DB2777]' },
};

const allergenIcons: Record<AllergenCode, IconTint> = {
  cereals_gluten: { Icon: Wheat, tint: 'bg-[#FFF1DB] text-[#B45309]' },
  crustaceans: { Icon: Shrimp, tint: 'bg-[#FFE4E1] text-[#E11D48]' },
  eggs: { Icon: Egg, tint: 'bg-[#FEF9C3] text-[#A16207]' },
  fish: { Icon: Fish, tint: 'bg-[#E0F0FF] text-[#2563EB]' },
  peanuts: { Icon: Nut, tint: 'bg-[#FDEBD3] text-[#C2410C]' },
  soybeans: { Icon: Bean, tint: 'bg-[#ECFCCB] text-[#4D7C0F]' },
  milk: { Icon: Milk, tint: 'bg-[#E0F2FE] text-[#0284C7]' },
  tree_nuts: { Icon: Nut, tint: 'bg-[#F5E6D3] text-[#92400E]' },
  celery: { Icon: Leaf, tint: 'bg-[#E3F6E5] text-[#16A34A]' },
  mustard: { Icon: Droplets, tint: 'bg-[#FEF9C3] text-[#CA8A04]' },
  sesame: { Icon: Sprout, tint: 'bg-[#FFF1DB] text-[#B45309]' },
  sulphites: { Icon: Wine, tint: 'bg-[#FCE7F3] text-[#BE185D]' },
  lupin: { Icon: Flower2, tint: 'bg-[#EDE9FE] text-[#7C3AED]' },
  molluscs: { Icon: Shell, tint: 'bg-[#FFE4E1] text-[#DB2777]' },
};

/**
 * A row of design/'s "Dietary Preferences": a tinted icon, the label, and a
 * round check at the end; the chosen row gets a ring. Radio or checkbox.
 */
function ChoiceRow({
  type,
  name,
  checked,
  onChange,
  icon,
  tint,
  label,
  badge,
}: {
  type: 'radio' | 'checkbox';
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon: ReactNode;
  tint: string;
  label: string;
  /** Shown after the label when chosen: the allergy's level. */
  badge?: ReactNode;
}) {
  // The row is named by its label alone; the level is its description, so
  // the name stays "Peanuts" while the level changes.
  const id = useId();
  return (
    <label
      className={cx(
        'relative flex min-h-14 cursor-pointer items-center gap-3 rounded-[1.25rem] px-2.5 py-2 ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
        checked ? 'bg-primary-soft/50 ring-primary' : 'ring-transparent hover:bg-surface-sunken/60',
      )}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="absolute inset-0 z-10 size-full cursor-pointer appearance-none opacity-0"
        aria-labelledby={`${id}-label`}
        aria-describedby={badge ? `${id}-badge` : undefined}
      />
      <span
        aria-hidden
        className={cx('grid size-10 shrink-0 place-items-center rounded-pill', tint)}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span id={`${id}-label`} className="font-semibold text-text">
          {label}
        </span>
        {badge ? <span id={`${id}-badge`}>{badge}</span> : null}
      </span>
      <span
        aria-hidden
        className={cx(
          'grid size-6 shrink-0 place-items-center rounded-pill ring-2 ring-inset transition-colors',
          checked ? 'bg-primary text-on-primary ring-primary' : 'ring-border-strong/50',
        )}
      >
        {checked ? <Check className="size-4" strokeWidth={3} /> : null}
      </span>
    </label>
  );
}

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
    'restrooms',
    'restBreaks',
    'coldMedication',
    'medicalDevice',
  ] as const;
  const contact = profile.emergencyContact ?? { name: '', phone: '' };

  return (
    <div className="flex flex-col gap-8">
      <Notice tone="info">{t('privacyNote')}</Notice>

      <section aria-labelledby="diet-heading" className="flex flex-col gap-3">
        <div className="px-1">
          <h2 id="diet-heading" className="text-2xl font-extrabold text-text">
            {t('diet')}
          </h2>
          <p className="text-sm text-text-muted">{t('dietBody')}</p>
        </div>
        <fieldset className="card flex flex-col gap-1.5 p-2">
          <legend className="sr-only">{t('dietType')}</legend>
          {dietTypes.map((d) => {
            const { Icon, tint } = dietIcons[d];
            return (
              <ChoiceRow
                key={d}
                type="radio"
                name="diet"
                checked={profile.dietType === d}
                onChange={() => setProfile({ ...profile, dietType: d })}
                icon={<Icon className="size-5" strokeWidth={2.2} />}
                tint={tint}
                label={t(`dietTypes.${d}`)}
              />
            );
          })}
        </fieldset>
        {profile.dietType === 'other' || profile.dietNote ? (
          <Field label={t('dietNote')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={profile.dietNote ?? ''}
              onChange={(e) => setProfile({ ...profile, dietNote: e.target.value })}
              maxLength={200}
            />
          </Field>
        ) : null}
        {/* Alcohol, asked as a question of its own: what the answer is for is said under it. */}
        <div className="flex flex-col gap-2 pt-3">
          <div className="px-1">
            <h3 id="drinks-heading" className="text-lg font-extrabold text-text">
              {t('drinks')}
            </h3>
            <p id="drinks-hint" className="text-sm text-text-muted">
              {t('drinksBody')}
            </p>
          </div>
          <fieldset aria-describedby="drinks-hint" className="card flex flex-col gap-1.5 p-2">
            <legend className="sr-only">{t('drinks')}</legend>
            {alcoholPreferences.map((a) => {
              const { Icon, tint } = drinkIcons[a];
              return (
                <ChoiceRow
                  key={a}
                  type="radio"
                  name="alcohol"
                  checked={profile.alcohol === a}
                  onChange={() => setProfile({ ...profile, alcohol: a })}
                  icon={<Icon className="size-5" strokeWidth={2.2} />}
                  tint={tint}
                  label={t(`alcoholOptions.${a}`)}
                />
              );
            })}
          </fieldset>
        </div>
      </section>

      <section aria-labelledby="allergies-heading" className="flex flex-col gap-3">
        <div className="px-1">
          <h2 id="allergies-heading" className="text-2xl font-extrabold text-text">
            {t('allergies')}
          </h2>
          <p className="text-sm text-text-muted">{t('allergiesBody')}</p>
        </div>
        <ul className="card flex flex-col gap-1.5 p-2">
          {eu14Allergens.map((code) => {
            const level = levelOf(code);
            const entry = profile.allergies.find((a) => a.code === code);
            const { Icon, tint } = allergenIcons[code];
            const name = ta(`codes.${code}`);
            return (
              <li key={code} className="flex flex-col">
                <ChoiceRow
                  type="checkbox"
                  checked={level !== 'none'}
                  onChange={(on) => setLevel(code, on ? 'allergy' : 'none')}
                  icon={<Icon className="size-5" strokeWidth={2.2} />}
                  tint={tint}
                  label={name}
                  badge={
                    level !== 'none' ? <AllergenChip code={code} severity={level} compact /> : null
                  }
                />
                {level !== 'none' ? (
                  <div className="mx-2 mb-1.5 mt-1 flex flex-col gap-3 rounded-[1.25rem] bg-surface-sunken/60 p-3">
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-sm font-semibold text-text">
                        {t('howSerious', { allergen: name })}
                      </legend>
                      <div className="grid grid-cols-2 gap-2">
                        {(['allergy', 'severe'] as const).map((l) => (
                          <label
                            key={l}
                            className={cx(
                              'relative flex cursor-pointer flex-col rounded-[1rem] px-3 py-2 ring-1 ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
                              level === l
                                ? l === 'severe'
                                  ? 'bg-allergen-severe text-on-allergen-severe ring-allergen-severe'
                                  : 'bg-primary text-on-primary ring-primary'
                                : 'bg-surface-raised text-text ring-border',
                            )}
                          >
                            <input
                              type="radio"
                              name={`level-${code}`}
                              checked={level === l}
                              onChange={() => setLevel(code, l)}
                              className="absolute inset-0 z-10 size-full cursor-pointer appearance-none opacity-0"
                            />
                            <span className="text-sm font-bold">{ta(`severity.${l}`)}</span>
                            <span className="text-xs opacity-90">{t(`levelHints.${l}`)}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <Switch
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
                  </div>
                ) : null}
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
