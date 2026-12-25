'use client';

import {
  BadgeCheck,
  Bean,
  Check,
  CircleDot,
  Clock,
  Egg,
  Fish,
  Info,
  LayoutGrid,
  Leaf,
  MessageSquareText,
  Milk,
  MilkOff,
  Nut,
  OctagonAlert,
  RefreshCw,
  ShieldCheck,
  Shrimp,
  Sprout,
  TriangleAlert,
  Utensils,
  Wheat,
  WheatOff,
  Wine,
  WineOff,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  dietLabels,
  mealConfigSchema,
  pickText,
  sortBySafety,
  type AllergenCode,
  type Conflict,
  type DietLabel,
  type Dish,
  type MealKind,
  type ProfileSnapshot,
} from '@trip-organizer/shared';
import { FactIcon } from '@/components/activity/ActivityFacts';
import { ActivityTime } from '@/components/activity/ActivityParts';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import type { MyChoice, TimelineActivity } from '@/lib/parse/timeline';

/** One line per conflict, in plain words: "Contains tree nuts. You listed a severe allergy." */
export function ConflictLine({ conflict }: { conflict: Conflict }) {
  const t = useTranslations('meal');
  const ta = useTranslations('allergens');
  const tp = useTranslations('profile.dietTypes');
  if (conflict.kind === 'diet') {
    return (
      <p className="flex items-start gap-1.5 text-sm text-allergen-intolerance">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t('dietConflict', { diet: tp(conflict.diet) })}
      </p>
    );
  }
  const severe = conflict.severity === 'severe';
  const Icon = severe ? OctagonAlert : conflict.severity === 'allergy' ? TriangleAlert : Info;
  return (
    <p
      className={cx(
        'flex items-start gap-1.5 rounded-control px-2 py-1 text-sm',
        severe
          ? 'bg-allergen-severe font-bold text-on-allergen-severe'
          : conflict.severity === 'allergy'
            ? 'bg-allergen-allergy-soft font-semibold text-allergen-allergy'
            : 'bg-allergen-intolerance-soft text-allergen-intolerance',
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2.5} />
      {t('allergenConflict', {
        allergen: ta(`codes.${conflict.code}`),
        severity: ta(`severity.${conflict.severity}`),
      })}
    </p>
  );
}

/** Diet labels as design/'s green tags ("Gluten free", "Healthy choice"). */
const dietIcons: Record<DietLabel, LucideIcon> = {
  vegetarian: Leaf,
  vegan: Sprout,
  halal: BadgeCheck,
  kosher: BadgeCheck,
  gluten_free: WheatOff,
  lactose_free: MilkOff,
};

const allergenIcons: Partial<Record<AllergenCode, LucideIcon>> = {
  milk: Milk,
  cereals_gluten: Wheat,
  eggs: Egg,
  fish: Fish,
  crustaceans: Shrimp,
  molluscs: Shrimp,
  peanuts: Nut,
  tree_nuts: Nut,
  soybeans: Bean,
};

/** Words that mark something sweet, in the languages menus are written in. */
const SWEET =
  /dessert|efterr[äa]tt|sweet|cake|kaka|t[åa]rta|sorbet|glass|ice cream|pudding|paj|pie|bulle|bun|cookie|fika|j[äa]lkiruoka|kakku|leivos|j[äa][äa]tel[öo]|piirakka|pulla|keksi|vanukas|دسر|کیک|شیرینی|بستنی|حلويات|كيك|بوظة|مثلجات/i;

/** Dishes have no photos: an illustration that fits what is on the plate. Decorative only. */
function dishArt(dish: Dish, context: { course: string; mealKind: MealKind }): ArtKind {
  if (context.mealKind === 'fika' || SWEET.test(context.course) || SWEET.test(dish.name.default))
    return 'dessert';
  if (dish.allergens.some((a) => a === 'fish' || a === 'crustaceans' || a === 'molluscs'))
    return 'meal';
  if (dish.diets.includes('vegan') || dish.diets.includes('vegetarian')) return 'salad';
  return 'plate';
}

function DishTile({ art, className }: { art: ArtKind; className?: string }) {
  return (
    <Bubble tone={artTone(art)} className={cx('bubble-square', className)}>
      <ModuleArt kind={art} />
    </Bubble>
  );
}

function DishTags({ dish }: { dish: Dish }) {
  const t = useTranslations('meal');
  const td = useTranslations('diets');
  const ta = useTranslations('allergens');
  const locale = useLocale();
  if (!dish.diets.length && !dish.allergens.length) return null;
  const AllergenIcon = allergenIcons[dish.allergens[0]!] ?? CircleDot;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {dish.diets.map((d) => {
        const Icon = dietIcons[d];
        return (
          <li key={d} className="inline-flex items-center gap-1 font-semibold text-text">
            <Icon aria-hidden className="size-4 shrink-0 text-[#2E9E5B]" strokeWidth={2.4} />
            {td(d)}
          </li>
        );
      })}
      {dish.allergens.length ? (
        <li className="inline-flex items-center gap-1 text-text-muted">
          <AllergenIcon aria-hidden className="size-4 shrink-0 text-[#E08A00]" strokeWidth={2.4} />
          {t('contains', {
            list: dish.allergens.map((a) => ta(`codes.${a}`).toLocaleLowerCase(locale)).join(', '),
          })}
        </li>
      ) : null}
    </ul>
  );
}

/** Same value, same string: key order does not matter. */
function stableKey(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  );
}

type Filter = 'all' | 'suits' | DietLabel;

/**
 * The menu as a member sees it, after design/'s "Choose your lunch"
 * (docs/03-activity-modules.md#3--meal-lunch-breakfast-fika): every dish
 * checked against their profile, conflicting dishes flagged and sorted last,
 * filters for the diets on the menu, one choice per course, a drink
 * preference and a kitchen note. Once saved, "Your choice is saved!".
 */
export function DishPicker({
  activity,
  choice,
  profile,
  locked,
  busy,
  deadline,
  timeZone,
  onSave,
  onDone,
  defaulted = false,
}: {
  activity: TimelineActivity;
  choice: MyChoice | null;
  profile: ProfileSnapshot | null;
  locked: boolean;
  busy: boolean;
  /** The member did not choose in time and got the organizer's default. */
  defaulted?: boolean;
  /** When choices close, for "You can change your choice until …". */
  deadline?: string | null;
  timeZone?: string;
  onSave: (
    value: { dishes: Record<string, string>; alcohol?: 'yes' | 'no' },
    note?: string,
  ) => void;
  /** Where "Back to my trip" leads, when the picker sits in a sheet over the trip. */
  onDone?: () => void;
}) {
  const t = useTranslations('meal');
  const td = useTranslations('diets');
  const locale = useLocale();
  const format = useFormatter();
  const config = mealConfigSchema.parse(activity.config);
  const current = (choice?.value ?? {}) as {
    dishes?: Record<string, string>;
    alcohol?: 'yes' | 'no';
  };
  const [dishes, setDishes] = useState<Record<string, string>>(current.dishes ?? {});
  const [alcohol, setAlcohol] = useState<'yes' | 'no' | undefined>(current.alcohol);
  const [note, setNote] = useState(choice?.note ?? '');
  const [editing, setEditing] = useState(!choice);
  const [filter, setFilter] = useState<Filter>('all');
  // What was sent, and what the saved choice looked like before: the saved
  // view (with its little celebration) shows once the new choice is back.
  const [submitted, setSubmitted] = useState<{ sent: string; before: string | null } | null>(null);
  const choosing = config.menuMode === 'choose';
  const courses = config.courses.filter((c) => c.dishes.length);
  const savedKey = choice ? stableKey({ value: choice.value, note: choice.note ?? '' }) : null;
  const justSaved = Boolean(
    submitted && savedKey && (savedKey === submitted.sent || savedKey !== submitted.before),
  );

  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone,
    });
  // What members get if they do not choose: named, so nobody is surprised at the table.
  const fallback = config.defaultChoice
    ? [
        ...config.courses.flatMap((c) => {
          const dish = c.dishes.find((d) => d.id === config.defaultChoice?.dishes[c.id]);
          return dish ? [pickText(dish.name, locale)] : [];
        }),
        ...(config.askDrinks && config.defaultChoice.alcohol
          ? [config.defaultChoice.alcohol === 'no' ? t('noAlcohol') : t('withAlcohol')]
          : []),
      ].join(', ')
    : null;
  const changeLine = locked
    ? defaulted
      ? t('closedDefaulted')
      : deadline
        ? t('closedAt', { when: when(deadline) })
        : t('closed')
    : deadline
      ? t('changeUntil', {
          when: format.dateTime(new Date(deadline), {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
            timeZone,
          }),
        })
      : t('changeAnytime');

  if (choice && (!editing || justSaved)) {
    const chosen = courses.flatMap((course) => {
      const dish = course.dishes.find((d) => d.id === current.dishes?.[course.id]);
      return dish ? [{ course, dish }] : [];
    });
    const place = config.restaurant?.name ?? activity.location?.name;
    return (
      <div className="flex flex-col gap-4">
        {justSaved ? <SavedMoment kind={config.mealKind} /> : null}
        <div className="flex flex-col gap-3 rounded-card bg-surface-raised p-3 shadow-card ring-1 ring-inset ring-border/60 sm:p-4">
          {!justSaved ? (
            <p className="px-1 text-xs font-bold uppercase tracking-wider text-text-muted">
              {t('yourTicket')}
            </p>
          ) : null}
          {chosen.length ? (
            <ul className="flex flex-col gap-3">
              {chosen.map(({ course, dish }) => (
                <li key={dish.id} className="flex items-center gap-3">
                  <DishTile
                    art={dishArt(dish, { course: course.title.default, mealKind: config.mealKind })}
                    className="size-20 sm:size-24"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="text-lg font-extrabold leading-snug text-text">
                      {pickText(dish.name, locale)}
                    </p>
                    {dish.description ? (
                      <p dir="auto" className="text-sm text-text-muted">
                        {pickText(dish.description, locale)}
                      </p>
                    ) : null}
                    <DishTags dish={dish} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 text-lg font-extrabold text-text">{t('noted')}</p>
          )}
          <div aria-hidden className="h-px bg-border" />
          <dl className="flex flex-col gap-2 px-1 text-sm">
            {current.alcohol ? (
              <div className="flex items-center gap-2.5">
                {current.alcohol === 'no' ? (
                  <WineOff
                    aria-hidden
                    className="size-5 shrink-0 text-[#EC4899]"
                    strokeWidth={2.4}
                  />
                ) : (
                  <Wine aria-hidden className="size-5 shrink-0 text-[#EC4899]" strokeWidth={2.4} />
                )}
                <dt className="text-text-muted">{t('drinks')}</dt>
                <dd className="ms-auto font-semibold text-text">
                  {current.alcohol === 'no' ? t('noAlcohol') : t('withAlcohol')}
                </dd>
              </div>
            ) : null}
            {place ? (
              <div className="flex items-center gap-2.5">
                <Utensils
                  aria-hidden
                  className="size-5 shrink-0 text-[#F59E0B]"
                  strokeWidth={2.4}
                />
                <dt className="text-text-muted">{t('restaurant')}</dt>
                <dd className="ms-auto text-end font-semibold text-text">{place}</dd>
              </div>
            ) : null}
            {timeZone ? (
              <div className="flex items-center gap-2.5">
                <FactIcon Icon={Clock} hue="teal" className="size-5" />
                <dt className="text-text-muted">{t('time')}</dt>
                <dd className="ms-auto text-end font-semibold text-text">
                  <ActivityTime activity={activity} timeZone={timeZone} />
                </dd>
              </div>
            ) : null}
            {choice.note ? (
              <div className="flex items-start gap-2.5">
                <FactIcon Icon={MessageSquareText} hue="blue" className="size-5" />
                <dd className="text-text">{t('noteToKitchen', { note: choice.note })}</dd>
              </div>
            ) : null}
          </dl>
        </div>
        <Notice>{changeLine}</Notice>
        {!locked || onDone ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            {!locked ? (
              <Button
                variant="secondary"
                size="lg"
                className="sm:flex-1"
                onClick={() => {
                  setDishes(current.dishes ?? {});
                  setAlcohol(current.alcohol);
                  setNote(choice.note ?? '');
                  setSubmitted(null);
                  setEditing(true);
                }}
              >
                <RefreshCw aria-hidden className="size-4" />
                {t('change')}
              </Button>
            ) : null}
            {onDone ? (
              <Button size="lg" className="sm:flex-1" onClick={onDone}>
                <Check aria-hidden className="size-4" strokeWidth={3} />
                {t('backToTrip')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (choosing && courses.length === 0 && !config.askDrinks) {
    return <Notice>{t('menuComing')}</Notice>;
  }

  const complete =
    (!choosing || courses.every((c) => dishes[c.id])) && (!config.askDrinks || alcohol);
  const allDishes = courses.flatMap((c) => c.dishes);
  const labels = dietLabels.filter((l) => allDishes.some((d) => d.diets.includes(l)));
  const hasNeeds = Boolean(
    profile &&
    (profile.allergies?.length ||
      profile.intolerances?.length ||
      (profile.dietType && profile.dietType !== 'none')),
  );
  const showFilters = choosing && allDishes.length > 3 && (labels.length > 0 || hasNeeds);
  const filters: { value: Filter; label: string; Icon: LucideIcon }[] = [
    { value: 'all', label: t('filterAll'), Icon: LayoutGrid },
    ...(hasNeeds ? [{ value: 'suits' as const, label: t('filterSuits'), Icon: ShieldCheck }] : []),
    ...labels.map((l) => ({ value: l, label: td(l), Icon: dietIcons[l] })),
  ];

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!complete) return;
        const value = {
          dishes: choosing ? dishes : {},
          ...(config.askDrinks && alcohol ? { alcohol } : {}),
        };
        setSubmitted({ sent: stableKey({ value, note: note.trim() }), before: savedKey });
        onSave(value, note.trim() || undefined);
      }}
    >
      {showFilters ? (
        <div
          role="group"
          aria-label={t('filterLabel')}
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
        >
          {filters.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cx(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill px-4 text-sm font-bold transition-colors',
                filter === value
                  ? 'bg-primary text-on-primary shadow-[inset_0_1px_0_#ffffff4d,0_8px_18px_-10px_var(--color-primary)]'
                  : 'glass text-text hover:bg-surface-raised',
              )}
            >
              <Icon aria-hidden className="size-4" strokeWidth={2.4} />
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {choosing
        ? courses.map((course) => {
            const sorted = sortBySafety(course.dishes, profile).filter(
              ({ dish, conflicts }) =>
                filter === 'all' ||
                dishes[course.id] === dish.id ||
                (filter === 'suits' ? conflicts.length === 0 : dish.diets.includes(filter)),
            );
            return (
              <fieldset key={course.id} className="flex flex-col gap-3">
                <legend
                  className={cx(
                    'mb-1 px-1 font-extrabold text-text',
                    courses.length > 1 ? 'text-lg' : 'sr-only',
                  )}
                >
                  {pickText(course.title, locale)}
                </legend>
                {sorted.length === 0 ? (
                  <p className="px-1 text-sm text-text-muted">{t('noMatch')}</p>
                ) : null}
                {sorted.map(({ dish, conflicts }) => {
                  const selected = dishes[course.id] === dish.id;
                  const idBase = `dish-${course.id}-${dish.id}`;
                  return (
                    <label
                      key={dish.id}
                      className={cx(
                        'relative flex cursor-pointer flex-col gap-2 rounded-card bg-surface-raised p-2.5 pe-3 ring-inset transition-[box-shadow] duration-200 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus',
                        selected
                          ? 'shadow-[0_0_0_5px_color-mix(in_srgb,var(--color-primary)_16%,transparent),var(--shadow-raised)] ring-2 ring-primary'
                          : 'shadow-card ring-1 ring-border/70 hover:shadow-raised',
                        locked && 'cursor-default',
                      )}
                    >
                      <input
                        type="radio"
                        name={`course-${course.id}`}
                        checked={selected}
                        disabled={locked}
                        onChange={() => setDishes((d) => ({ ...d, [course.id]: dish.id }))}
                        // Named by the dish; its details and any clash with the
                        // member's needs are read out as the description.
                        aria-labelledby={`${idBase}-name`}
                        aria-describedby={`${idBase}-about ${idBase}-conflicts`}
                        // Invisible, over the whole card: the card is the radio's hit area.
                        className="absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-card opacity-0 disabled:cursor-default"
                      />
                      <span className="flex items-center gap-3">
                        <DishTile
                          art={dishArt(dish, {
                            course: course.title.default,
                            mealKind: config.mealKind,
                          })}
                          className="size-20 sm:size-24"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span
                            id={`${idBase}-name`}
                            className="text-lg font-extrabold leading-snug text-text"
                          >
                            {pickText(dish.name, locale)}
                          </span>
                          <span id={`${idBase}-about`} className="flex flex-col gap-1">
                            {dish.description ? (
                              <span dir="auto" className="text-sm text-text-muted">
                                {pickText(dish.description, locale)}
                              </span>
                            ) : null}
                            <DishTags dish={dish} />
                          </span>
                        </span>
                        <span
                          aria-hidden
                          className={cx(
                            'mt-1 grid size-7 shrink-0 place-items-center self-start rounded-pill transition-colors',
                            selected
                              ? 'bg-primary text-on-primary shadow-[inset_0_1px_0_#ffffff59,0_4px_10px_-4px_var(--color-primary)]'
                              : 'ring-2 ring-inset ring-border-strong/45',
                          )}
                        >
                          {selected ? <Check className="size-4" strokeWidth={3} /> : null}
                        </span>
                      </span>
                      <span id={`${idBase}-conflicts`} className="flex flex-col gap-2 empty:hidden">
                        {conflicts.map((c, i) => (
                          <ConflictLine key={i} conflict={c} />
                        ))}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            );
          })
        : null}
      {config.askDrinks ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 px-1 text-lg font-extrabold text-text">{t('drinks')}</legend>
          <div className="flex flex-wrap gap-2">
            {(['no', 'yes'] as const).map((value) => (
              <label
                key={value}
                className={cx(
                  'relative flex min-h-11 cursor-pointer items-center gap-2 rounded-pill px-4 text-sm font-bold transition-colors has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus',
                  alcohol === value
                    ? 'bg-primary text-on-primary'
                    : 'glass text-text hover:bg-surface-raised',
                )}
              >
                <input
                  type="radio"
                  name="alcohol"
                  checked={alcohol === value}
                  disabled={locked}
                  onChange={() => setAlcohol(value)}
                  className="absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-pill opacity-0"
                />
                {value === 'no' ? (
                  <WineOff aria-hidden className="size-4" />
                ) : (
                  <Wine aria-hidden className="size-4" />
                )}
                {value === 'no' ? t('noAlcohol') : t('withAlcohol')}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {config.kitchenNotes ? (
        <Field label={t('kitchenNote')} optional optionalLabel={t('optional')}>
          <TextArea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={2}
            disabled={locked}
          />
        </Field>
      ) : null}
      <Notice>
        {changeLine} {t('safety')}
      </Notice>
      {fallback && !choice && !locked ? (
        <p className="px-1 text-sm text-text-muted">
          {deadline
            ? t('defaultBy', { when: when(deadline), dishes: fallback })
            : t('defaultAnyway', { dishes: fallback })}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        {choice ? (
          <Button
            variant="secondary"
            size="lg"
            className="sm:flex-1"
            onClick={() => setEditing(false)}
          >
            {t('keep')}
          </Button>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="sm:flex-1"
          disabled={!complete || busy || locked}
        >
          <Check aria-hidden className="size-4" strokeWidth={3} />
          {busy ? t('saving') : t('confirm')}
        </Button>
      </div>
    </form>
  );
}

/**
 * design/'s "Your choice is saved!": a green check that pops in with a few
 * warm rays, and a wish for the meal. Movement only; under reduced motion
 * everything simply appears.
 */
function SavedMoment({ kind }: { kind: MealKind }) {
  const t = useTranslations('meal');
  const reduced = useReducedMotionPreference();
  const ref = useRef<HTMLDivElement>(null);
  const rays = [-160, -130, -100, -80, -50, -20];
  // The form was long: bring the good news into view.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it appears
  }, []);
  return (
    <div
      ref={ref}
      role="status"
      className="flex scroll-mt-4 flex-col items-center gap-1 pt-1 text-center"
    >
      <div className="relative grid size-36 place-items-center">
        {rays.map((angle, i) => (
          <span
            key={angle}
            aria-hidden
            className="absolute inset-0 grid place-items-center"
            style={{ transform: `rotate(${angle + 90}deg)` }}
          >
            <motion.span
              initial={{ opacity: 0, y: -40, scaleY: 0.4 }}
              animate={{ opacity: 1, y: -64, scaleY: 1 }}
              transition={{ delay: 0.18 + i * 0.04, type: 'spring', stiffness: 260, damping: 18 }}
              className="block h-4 w-1.5 rounded-pill bg-[linear-gradient(180deg,#FFC36B,#FF8A1F)]"
            />
          </span>
        ))}
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 16 }}
        >
          <Bubble tone="mint" className="size-24">
            <ModuleArt kind="check" />
          </Bubble>
        </motion.span>
      </div>
      <p className="text-2xl font-extrabold text-text">{t('savedTitle')}</p>
      <p className="text-text-muted">{t('enjoy', { kind })}</p>
    </div>
  );
}
