'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  difficulties,
  enabledTravelWays,
  mealKinds,
  menuModes,
  newLocalId,
  transportModes,
  travelNeedsChoice,
  validateMealChoice,
  type TravelOptions,
  type TravelWay,
  type BriefingConfig,
  type CustomConfig,
  type FreeTimeConfig,
  type GatheringConfig,
  type MealConfig,
  type ModuleType,
  type Place,
  type Slot,
  type Suggestion,
  type TicketedConfig,
  type TransportConfig,
  type TransportMode,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, Select, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  cleanTexts,
  compact,
  fromInstant,
  optionalText,
  TextList,
  toInstant,
  withText,
} from '../helpers';
import { EarlierMenus } from '@/components/earlier/EarlierMenus';
import { cleanMenu, MenuEditor } from '../MenuEditor';
import { PlacePicker } from '@/components/map/PlacePicker';

/**
 * One editor per module (docs/03-activity-modules.md): the organizer's form
 * for the module's own config. Each edits a draft; `cleanConfig` turns the
 * draft into what the shared schema accepts.
 */
export interface EditorContext {
  tripId: string;
  timeZone: string;
  date: string;
}

const defaultTravel: TravelOptions = { group: true, rideshare: false, own: false };

type Props<C> = { config: C; onChange: (config: C) => void; ctx: EditorContext };

export function defaultConfig(type: ModuleType): Record<string, unknown> {
  switch (type) {
    case 'gathering':
      return {};
    case 'transport':
      return { mode: 'bus' };
    case 'meal':
      return {
        mealKind: 'lunch',
        menuMode: 'choose',
        courses: [],
        askDrinks: false,
        kitchenNotes: true,
        keepForLater: false,
      };
    case 'ticketed':
      return { whatToBring: [], slots: [] };
    case 'free_time':
      return { suggestions: [], memberPods: true };
    case 'briefing':
      return { body: { default: '' }, requireAck: true };
    case 'custom':
      return { checklist: [] };
  }
}

const place = (p: Place | undefined) =>
  p?.name.trim()
    ? compact({ name: p.name.trim(), address: p.address?.trim(), geo: p.geo })
    : undefined;

/** Removes blank optional values so the config passes the strict shared schema. */
export function cleanConfig(
  type: ModuleType,
  config: Record<string, unknown>,
): Record<string, unknown> {
  switch (type) {
    case 'gathering': {
      const c = config as GatheringConfig;
      return compact({
        instructions: optionalText(c.instructions),
        organizerPhone: c.organizerPhone?.trim(),
      });
    }
    case 'transport': {
      const c = config as TransportConfig;
      return compact({
        mode: c.mode,
        operator: c.operator?.trim(),
        vehicle: c.vehicle?.trim(),
        bookingRef: c.bookingRef?.trim(),
        from: place(c.from),
        to: place(c.to),
        travel: cleanTravel(c.travel ?? defaultTravel),
      });
    }
    case 'meal': {
      const c = config as MealConfig;
      const courses = cleanMenu(c.courses);
      return compact({
        ...c,
        courses,
        defaultChoice: cleanDefaultChoice({ ...c, courses }),
        restaurant: c.restaurant?.name.trim()
          ? compact({
              name: c.restaurant.name.trim(),
              phone: c.restaurant.phone?.trim(),
              email: c.restaurant.email?.trim(),
            })
          : undefined,
      });
    }
    case 'ticketed': {
      const c = config as TicketedConfig;
      return compact({
        venue: c.venue?.trim(),
        ticketInfo: optionalText(c.ticketInfo),
        groupTicketCode: c.groupTicketCode?.trim(),
        whatToBring: cleanTexts(c.whatToBring),
        slots: c.slots
          .filter((s) => s.startAt)
          .map((s) => compact({ ...s, label: s.label?.trim() })),
      });
    }
    case 'free_time': {
      const c = config as FreeTimeConfig;
      return {
        memberPods: c.memberPods,
        suggestions: c.suggestions
          .filter((s) => s.title.default.trim())
          .map((s) =>
            compact({
              ...s,
              title: { ...s.title, default: s.title.default.trim() },
              description: optionalText(s.description),
              url: s.url?.trim(),
              place: place(s.place),
            }),
          ),
      };
    }
    case 'briefing': {
      const c = config as BriefingConfig;
      return compact({
        body: c.body,
        requireAck: c.requireAck,
        ackLabel: optionalText(c.ackLabel),
      });
    }
    case 'custom': {
      const c = config as CustomConfig;
      return compact({ body: optionalText(c.body), checklist: cleanTexts(c.checklist) });
    }
  }
}

function cleanTravel(t: TravelOptions): TravelOptions {
  const ways = enabledTravelWays({ travel: t } as TransportConfig);
  return compact({
    group: t.group,
    rideshare: t.rideshare,
    own: t.own,
    ownNote: t.own ? optionalText(t.ownNote) : undefined,
    ownMode: t.own ? t.ownMode : undefined,
    rideshareNote: t.rideshare ? optionalText(t.rideshareNote) : undefined,
    // A default only means something when members choose, and must be offered.
    defaultWay:
      t.defaultWay &&
      ways.includes(t.defaultWay) &&
      travelNeedsChoice({ travel: t } as TransportConfig)
        ? t.defaultWay
        : undefined,
  }) as TravelOptions;
}

/** The meal's default, kept only while it is a complete choice from the current menu. */
function cleanDefaultChoice(c: MealConfig): MealConfig['defaultChoice'] {
  const d = c.defaultChoice;
  if (!d) return undefined;
  const value = {
    dishes: c.menuMode === 'choose' ? d.dishes : {},
    ...(c.askDrinks && d.alcohol ? { alcohol: d.alcohol } : {}),
  };
  return validateMealChoice(c, value) === null ? value : undefined;
}

export function ModuleEditor({
  type,
  config,
  onChange,
  ctx,
}: {
  type: ModuleType;
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  ctx: EditorContext;
}) {
  const props: unknown = { config, onChange, ctx };
  switch (type) {
    case 'gathering':
      return <GatheringEditor {...(props as Props<GatheringConfig>)} />;
    case 'transport':
      return <TransportEditor {...(props as Props<TransportConfig>)} />;
    case 'meal':
      return <MealEditor {...(props as Props<MealConfig>)} />;
    case 'ticketed':
      return <TicketedEditor {...(props as Props<TicketedConfig>)} />;
    case 'free_time':
      return <FreeTimeEditor {...(props as Props<FreeTimeConfig>)} />;
    case 'briefing':
      return <BriefingEditor {...(props as Props<BriefingConfig>)} />;
    case 'custom':
      return <CustomEditor {...(props as Props<CustomConfig>)} />;
  }
}

function GatheringEditor({ config, onChange }: Props<GatheringConfig>) {
  const t = useTranslations('plan.gathering');
  const tc = useTranslations('common');
  return (
    <div className="grid gap-4">
      <Field
        label={t('instructions')}
        hint={t('instructionsHint')}
        optional
        optionalLabel={tc('optional')}
      >
        <TextArea
          value={config.instructions?.default ?? ''}
          onChange={(e) =>
            onChange({ ...config, instructions: withText(config.instructions, e.target.value) })
          }
        />
      </Field>
      <Field label={t('organizerPhone')} optional optionalLabel={tc('optional')}>
        <TextInput
          inputMode="tel"
          value={config.organizerPhone ?? ''}
          onChange={(e) => onChange({ ...config, organizerPhone: e.target.value })}
        />
      </Field>
    </div>
  );
}

function PlaceFields({
  legend,
  value,
  onChange,
  tripId,
}: {
  legend: string;
  value: Place | undefined;
  onChange: (p: Place) => void;
  tripId: string;
}) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <Field label={t('placeName')}>
        <TextInput
          value={value?.name ?? ''}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </Field>
      <Field label={t('address')} optional optionalLabel={tc('optional')}>
        <TextInput
          value={value?.address ?? ''}
          onChange={(e) => onChange({ name: value?.name ?? '', ...value, address: e.target.value })}
        />
      </Field>
      <PlacePicker
        tripId={tripId}
        name={value?.name ?? ''}
        geo={value?.geo}
        onChange={({ geo, name, address }) =>
          onChange({
            ...value,
            name: value?.name?.trim() ? value.name : (name ?? ''),
            address: value?.address?.trim() ? value.address : address,
            geo,
          })
        }
      />
    </fieldset>
  );
}

function TransportEditor({ config, onChange, ctx }: Props<TransportConfig>) {
  const t = useTranslations('plan.transport');
  const tm = useTranslations('transportModes');
  const tc = useTranslations('common');
  const travel = config.travel ?? defaultTravel;
  const setTravel = (patch: Partial<TravelOptions>) =>
    onChange({ ...config, travel: { ...travel, ...patch } });
  const ways = enabledTravelWays({ ...config, travel });
  const chooses = travelNeedsChoice({ ...config, travel });
  return (
    <div className="grid gap-4">
      <section className="flex flex-col gap-3">
        <h4 className="font-semibold">{t('ways.title')}</h4>
        <p className="text-sm text-text-muted">{t('ways.hint')}</p>
        {(['group', 'rideshare', 'own'] as const).map((way) => (
          <Switch
            key={way}
            label={t(`ways.${way}`)}
            description={t(`ways.${way}Hint`)}
            checked={travel[way]}
            // The last way offered cannot be switched off.
            disabled={travel[way] && ways.length === 1}
            onChange={(on) => setTravel({ [way]: on })}
          />
        ))}
        {travel.rideshare ? (
          <Field
            label={t('ways.rideshareNote')}
            hint={t('ways.rideshareNoteHint')}
            optional
            optionalLabel={tc('optional')}
          >
            <TextArea
              value={travel.rideshareNote?.default ?? ''}
              onChange={(e) =>
                setTravel({ rideshareNote: withText(travel.rideshareNote, e.target.value) })
              }
            />
          </Field>
        ) : null}
        {travel.own ? (
          <Field
            label={t('ways.ownNote')}
            hint={t('ways.ownNoteHint')}
            optional
            optionalLabel={tc('optional')}
          >
            <TextArea
              value={travel.ownNote?.default ?? ''}
              onChange={(e) => setTravel({ ownNote: withText(travel.ownNote, e.target.value) })}
            />
          </Field>
        ) : null}
        {travel.own ? (
          <Field label={t('ways.ownMode')} hint={t('ways.ownModeHint')}>
            <Select
              value={travel.ownMode ?? ''}
              onChange={(e) =>
                setTravel({ ownMode: (e.target.value || undefined) as TransportMode | undefined })
              }
            >
              <option value="">{t('ways.ownModeNone')}</option>
              {transportModes.map((m) => (
                <option key={m} value={m}>
                  {tm(m)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {chooses ? (
          <Field label={t('ways.default')} hint={t('ways.defaultHint')}>
            <Select
              value={travel.defaultWay && ways.includes(travel.defaultWay) ? travel.defaultWay : ''}
              onChange={(e) =>
                setTravel({ defaultWay: (e.target.value || undefined) as TravelWay | undefined })
              }
            >
              <option value="">{t('ways.noDefault')}</option>
              {ways.map((way) => (
                <option key={way} value={way}>
                  {t(`ways.${way}`)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </section>
      <Field label={t('mode')}>
        <Select
          value={config.mode}
          onChange={(e) => onChange({ ...config, mode: e.target.value as TransportConfig['mode'] })}
        >
          {transportModes.map((m) => (
            <option key={m} value={m}>
              {tm(m)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('vehicle')} hint={t('vehicleHint')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={config.vehicle ?? ''}
            onChange={(e) => onChange({ ...config, vehicle: e.target.value })}
          />
        </Field>
        <Field label={t('operator')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={config.operator ?? ''}
            onChange={(e) => onChange({ ...config, operator: e.target.value })}
          />
        </Field>
        <Field label={t('bookingRef')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={config.bookingRef ?? ''}
            onChange={(e) => onChange({ ...config, bookingRef: e.target.value })}
          />
        </Field>
      </div>
      <PlaceFields
        legend={t('from')}
        value={config.from}
        onChange={(from) => onChange({ ...config, from })}
        tripId={ctx.tripId}
      />
      <PlaceFields
        legend={t('to')}
        value={config.to}
        onChange={(to) => onChange({ ...config, to })}
        tripId={ctx.tripId}
      />
    </div>
  );
}

function MealEditor({ config, onChange, ctx }: Props<MealConfig>) {
  const t = useTranslations('plan.meal');
  const tk = useTranslations('mealKinds');
  const tc = useTranslations('common');
  const restaurant = config.restaurant ?? { name: '' };
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('kind')}>
          <Select
            value={config.mealKind}
            onChange={(e) =>
              onChange({ ...config, mealKind: e.target.value as MealConfig['mealKind'] })
            }
          >
            {mealKinds.map((k) => (
              <option key={k} value={k}>
                {tk(k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('restaurant')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={restaurant.name}
            onChange={(e) =>
              onChange({ ...config, restaurant: { ...restaurant, name: e.target.value } })
            }
          />
        </Field>
        <Field label={t('restaurantPhone')} optional optionalLabel={tc('optional')}>
          <TextInput
            inputMode="tel"
            value={restaurant.phone ?? ''}
            onChange={(e) =>
              onChange({ ...config, restaurant: { ...restaurant, phone: e.target.value } })
            }
          />
        </Field>
        <Field label={t('restaurantEmail')} optional optionalLabel={tc('optional')}>
          <TextInput
            type="email"
            value={restaurant.email ?? ''}
            onChange={(e) =>
              onChange({ ...config, restaurant: { ...restaurant, email: e.target.value } })
            }
          />
        </Field>
      </div>
      <SegmentedControl
        label={t('menuMode')}
        value={config.menuMode}
        onChange={(menuMode) => onChange({ ...config, menuMode })}
        options={menuModes.map((m) => ({ value: m, label: t(`menuModes.${m}`) }))}
      />
      <p className="text-sm text-text-muted">{t(`menuModeHints.${config.menuMode}`)}</p>
      <Switch
        label={t('askDrinks')}
        description={t('askDrinksHint')}
        checked={config.askDrinks}
        onChange={(askDrinks) => onChange({ ...config, askDrinks })}
      />
      <Switch
        label={t('kitchenNotes')}
        checked={config.kitchenNotes}
        onChange={(kitchenNotes) => onChange({ ...config, kitchenNotes })}
      />
      <Switch
        label={t('keepForLater')}
        description={t('keepForLaterHint')}
        checked={config.keepForLater ?? false}
        onChange={(keepForLater) => onChange({ ...config, keepForLater })}
      />
      {config.menuMode !== 'buffet' ? (
        <section className="flex flex-col gap-2">
          <h4 className="font-semibold">{t('menu')}</h4>
          <p className="text-sm text-text-muted">{t('menuHint')}</p>
          <EarlierMenus
            tripId={ctx.tripId}
            restaurant={restaurant.name}
            empty={config.courses.length === 0}
            onPick={(courses) => onChange({ ...config, courses })}
          />
          <MenuEditor
            courses={config.courses}
            onChange={(courses) => onChange({ ...config, courses })}
          />
        </section>
      ) : null}
      <MealDefault config={config} onChange={onChange} />
    </div>
  );
}

/**
 * What members get when they have not chosen by the deadline: a dish per
 * course and a drink preference. Members see it next to the menu ("If you
 * don't choose, you'll get …") and the kitchen counts it once choices close.
 */
function MealDefault({ config, onChange }: Omit<Props<MealConfig>, 'ctx'>) {
  const t = useTranslations('plan.meal');
  const courses = config.menuMode === 'choose' ? config.courses.filter((c) => c.dishes.length) : [];
  if (!courses.length && !config.askDrinks) return null;
  const current = config.defaultChoice;
  const on = Boolean(current);
  const filled = {
    dishes: Object.fromEntries(
      courses.map((c) => [c.id, current?.dishes[c.id] ?? c.dishes[0]!.id]),
    ),
    ...(config.askDrinks ? { alcohol: current?.alcohol ?? ('no' as const) } : {}),
  };
  return (
    <section className="flex flex-col gap-3">
      <Switch
        label={t('default')}
        description={t('defaultHint')}
        checked={on}
        onChange={(checked) => onChange({ ...config, defaultChoice: checked ? filled : undefined })}
      />
      {on ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {courses.map((course, i) => (
            <Field key={course.id} label={course.title.default || t('course', { n: i + 1 })}>
              <Select
                value={filled.dishes[course.id]}
                onChange={(e) =>
                  onChange({
                    ...config,
                    defaultChoice: {
                      ...filled,
                      dishes: { ...filled.dishes, [course.id]: e.target.value },
                    },
                  })
                }
              >
                {course.dishes.map((dish) => (
                  <option key={dish.id} value={dish.id}>
                    {dish.name.default || '…'}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
          {config.askDrinks ? (
            <Field label={t('defaultDrinks')}>
              <Select
                value={filled.alcohol}
                onChange={(e) =>
                  onChange({
                    ...config,
                    defaultChoice: { ...filled, alcohol: e.target.value as 'yes' | 'no' },
                  })
                }
              >
                <option value="no">{t('drinksNo')}</option>
                <option value="yes">{t('drinksYes')}</option>
              </Select>
            </Field>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function TicketedEditor({ config, onChange, ctx }: Props<TicketedConfig>) {
  const t = useTranslations('plan.ticketed');
  const tc = useTranslations('common');
  const setSlot = (i: number, patch: Partial<Slot>) =>
    onChange({ ...config, slots: config.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('venue')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={config.venue ?? ''}
            onChange={(e) => onChange({ ...config, venue: e.target.value })}
          />
        </Field>
        <Field
          label={t('groupTicketCode')}
          hint={t('groupTicketCodeHint')}
          optional
          optionalLabel={tc('optional')}
        >
          <TextInput
            value={config.groupTicketCode ?? ''}
            onChange={(e) => onChange({ ...config, groupTicketCode: e.target.value })}
          />
        </Field>
      </div>
      <Field label={t('ticketInfo')} optional optionalLabel={tc('optional')}>
        <TextArea
          value={config.ticketInfo?.default ?? ''}
          onChange={(e) =>
            onChange({ ...config, ticketInfo: withText(config.ticketInfo, e.target.value) })
          }
        />
      </Field>
      <TextList
        label={t('whatToBring')}
        items={config.whatToBring}
        addLabel={t('addItem')}
        onChange={(whatToBring) => onChange({ ...config, whatToBring })}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{t('slots')}</legend>
        <p className="text-sm text-text-muted">{t('slotsHint')}</p>
        {config.slots.map((slot, i) => {
          const at = fromInstant(slot.startAt, ctx.timeZone);
          return (
            <div
              key={slot.id}
              className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_8rem_1fr_auto]"
            >
              <Field label={t('slotDate')}>
                <TextInput
                  type="date"
                  value={at.date || ctx.date}
                  onChange={(e) =>
                    setSlot(i, {
                      startAt: toInstant(e.target.value, at.time || '12:00', ctx.timeZone) ?? '',
                    })
                  }
                />
              </Field>
              <Field label={t('slotTime')}>
                <TextInput
                  type="time"
                  value={at.time}
                  onChange={(e) =>
                    setSlot(i, {
                      startAt: toInstant(at.date || ctx.date, e.target.value, ctx.timeZone) ?? '',
                    })
                  }
                />
              </Field>
              <Field label={t('slotCapacity')}>
                <TextInput
                  type="number"
                  min={1}
                  max={500}
                  value={slot.capacity}
                  onChange={(e) =>
                    setSlot(i, { capacity: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </Field>
              <Field label={t('slotLabel')} optional optionalLabel={tc('optional')}>
                <TextInput
                  value={slot.label ?? ''}
                  onChange={(e) => setSlot(i, { label: e.target.value })}
                />
              </Field>
              <IconButton
                label={tc('remove')}
                icon={<Trash2 className="size-5" />}
                onClick={() =>
                  onChange({ ...config, slots: config.slots.filter((_, j) => j !== i) })
                }
              />
            </div>
          );
        })}
        <Button
          variant="ghost"
          className="w-fit"
          onClick={() =>
            onChange({
              ...config,
              slots: [
                ...config.slots,
                {
                  id: newLocalId(),
                  startAt: toInstant(ctx.date, '14:00', ctx.timeZone) ?? '',
                  capacity: 2,
                },
              ],
            })
          }
        >
          <Plus aria-hidden className="size-4" />
          {t('addSlot')}
        </Button>
      </fieldset>
    </div>
  );
}

function FreeTimeEditor({ config, onChange }: Props<FreeTimeConfig>) {
  const t = useTranslations('plan.freeTime');
  const tc = useTranslations('common');
  const td = useTranslations('difficulties');
  const setSuggestion = (i: number, patch: Partial<Suggestion>) =>
    onChange({
      ...config,
      suggestions: config.suggestions.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    });
  return (
    <div className="grid gap-4">
      <Switch
        label={t('memberPods')}
        description={t('memberPodsHint')}
        checked={config.memberPods}
        onChange={(memberPods) => onChange({ ...config, memberPods })}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{t('suggestions')}</legend>
        {config.suggestions.map((s, i) => (
          <div
            key={s.id}
            className="grid gap-3 rounded-control bg-surface-sunken p-3 sm:grid-cols-2"
          >
            <Field label={t('suggestionTitle')}>
              <TextInput
                value={s.title.default}
                onChange={(e) => setSuggestion(i, { title: withText(s.title, e.target.value) })}
              />
            </Field>
            <Field label={t('place')} optional optionalLabel={tc('optional')}>
              <TextInput
                value={s.place?.name ?? ''}
                onChange={(e) => setSuggestion(i, { place: { ...s.place, name: e.target.value } })}
              />
            </Field>
            <Field
              label={t('description')}
              optional
              optionalLabel={tc('optional')}
              className="sm:col-span-2"
            >
              <TextInput
                value={s.description?.default ?? ''}
                onChange={(e) =>
                  setSuggestion(i, { description: withText(s.description, e.target.value) })
                }
              />
            </Field>
            <Field label={t('duration')} optional optionalLabel={tc('optional')}>
              <TextInput
                type="number"
                min={5}
                value={s.durationMinutes ?? ''}
                onChange={(e) =>
                  setSuggestion(i, {
                    durationMinutes: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
            </Field>
            <Field label={t('difficulty')} optional optionalLabel={tc('optional')}>
              <Select
                value={s.difficulty ?? ''}
                onChange={(e) =>
                  setSuggestion(i, {
                    difficulty: (e.target.value || undefined) as Suggestion['difficulty'],
                  })
                }
              >
                <option value="">—</option>
                {difficulties.map((d) => (
                  <option key={d} value={d}>
                    {td(d)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('url')} optional optionalLabel={tc('optional')}>
              <TextInput
                type="url"
                value={s.url ?? ''}
                onChange={(e) => setSuggestion(i, { url: e.target.value })}
              />
            </Field>
            <div className="flex items-end justify-end">
              <Button
                variant="ghost"
                onClick={() =>
                  onChange({ ...config, suggestions: config.suggestions.filter((_, j) => j !== i) })
                }
              >
                <Trash2 aria-hidden className="size-4" />
                {tc('remove')}
              </Button>
            </div>
          </div>
        ))}
        <Button
          variant="ghost"
          className="w-fit"
          onClick={() =>
            onChange({
              ...config,
              suggestions: [...config.suggestions, { id: newLocalId(), title: { default: '' } }],
            })
          }
        >
          <Plus aria-hidden className="size-4" />
          {t('addSuggestion')}
        </Button>
      </fieldset>
    </div>
  );
}

function BriefingEditor({ config, onChange }: Props<BriefingConfig>) {
  const t = useTranslations('plan.briefing');
  const tc = useTranslations('common');
  return (
    <div className="grid gap-4">
      <Field label={t('body')} hint={t('bodyHint')}>
        <TextArea
          rows={6}
          value={config.body.default}
          onChange={(e) => onChange({ ...config, body: withText(config.body, e.target.value) })}
        />
      </Field>
      <Switch
        label={t('requireAck')}
        description={t('requireAckHint')}
        checked={config.requireAck}
        onChange={(requireAck) => onChange({ ...config, requireAck })}
      />
      {config.requireAck ? (
        <Field
          label={t('ackLabel')}
          hint={t('ackLabelHint')}
          optional
          optionalLabel={tc('optional')}
        >
          <TextInput
            value={config.ackLabel?.default ?? ''}
            onChange={(e) =>
              onChange({ ...config, ackLabel: withText(config.ackLabel, e.target.value) })
            }
          />
        </Field>
      ) : null}
    </div>
  );
}

function CustomEditor({ config, onChange }: Props<CustomConfig>) {
  const t = useTranslations('plan.custom');
  const tc = useTranslations('common');
  return (
    <div className="grid gap-4">
      <Field label={t('body')} optional optionalLabel={tc('optional')}>
        <TextArea
          rows={5}
          value={config.body?.default ?? ''}
          onChange={(e) => onChange({ ...config, body: withText(config.body, e.target.value) })}
        />
      </Field>
      <TextList
        label={t('checklist')}
        items={config.checklist}
        addLabel={t('addItem')}
        onChange={(checklist) => onChange({ ...config, checklist })}
      />
    </div>
  );
}
