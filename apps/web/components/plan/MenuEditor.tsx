'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  dietLabels,
  eu14Allergens,
  newLocalId,
  type Course,
  type Dish,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { ChipToggles, withText } from './helpers';

/**
 * Courses and dishes, each dish with its EU-14 allergen tags and diet labels
 * (docs/03-activity-modules.md#3--meal-lunch-breakfast-fika). Used by
 * organizers in the timeline builder and by restaurants on their partner page.
 */
export function MenuEditor({
  courses,
  onChange,
}: {
  courses: Course[];
  onChange: (courses: Course[]) => void;
}) {
  const t = useTranslations('plan.meal');
  const tc = useTranslations('common');
  const ta = useTranslations('allergens.codes');
  const td = useTranslations('diets');

  const setCourse = (i: number, patch: Partial<Course>) =>
    onChange(courses.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setDish = (ci: number, di: number, patch: Partial<Dish>) =>
    setCourse(ci, {
      dishes: courses[ci]!.dishes.map((d, j) => (j === di ? { ...d, ...patch } : d)),
    });

  return (
    <div className="flex flex-col gap-4">
      {courses.map((course, ci) => (
        <fieldset
          key={course.id}
          className="flex flex-col gap-3 rounded-card border border-border p-4"
        >
          <legend className="sr-only">{course.title.default || t('course', { n: ci + 1 })}</legend>
          <div className="flex items-end gap-2">
            <Field label={t('courseTitle')} className="flex-1">
              <TextInput
                value={course.title.default}
                placeholder={t('coursePlaceholder')}
                onChange={(e) => setCourse(ci, { title: withText(course.title, e.target.value) })}
              />
            </Field>
            <IconButton
              label={t('removeCourse')}
              icon={<Trash2 className="size-5" />}
              onClick={() => onChange(courses.filter((_, j) => j !== ci))}
            />
          </div>
          <ul className="flex flex-col gap-3">
            {course.dishes.map((dish, di) => (
              <li
                key={dish.id}
                className="flex flex-col gap-3 rounded-control bg-surface-sunken p-3"
              >
                <div className="flex items-end gap-2">
                  <Field label={t('dishName')} className="flex-1">
                    <TextInput
                      value={dish.name.default}
                      onChange={(e) =>
                        setDish(ci, di, { name: withText(dish.name, e.target.value) })
                      }
                    />
                  </Field>
                  <IconButton
                    label={t('removeDish')}
                    icon={<Trash2 className="size-5" />}
                    onClick={() =>
                      setCourse(ci, { dishes: course.dishes.filter((_, j) => j !== di) })
                    }
                  />
                </div>
                <Field label={t('dishDescription')} optional optionalLabel={tc('optional')}>
                  <TextInput
                    value={dish.description?.default ?? ''}
                    onChange={(e) =>
                      setDish(ci, di, {
                        description: e.target.value
                          ? withText(dish.description, e.target.value)
                          : undefined,
                      })
                    }
                  />
                </Field>
                <ChipToggles
                  label={t('allergens')}
                  options={eu14Allergens}
                  value={dish.allergens}
                  onChange={(allergens) => setDish(ci, di, { allergens })}
                  render={(code) => ta(code)}
                />
                <ChipToggles
                  label={t('diets')}
                  options={dietLabels}
                  value={dish.diets}
                  onChange={(diets) => setDish(ci, di, { diets })}
                  render={(label) => td(label)}
                />
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            className="w-fit"
            onClick={() =>
              setCourse(ci, {
                dishes: [
                  ...course.dishes,
                  { id: newLocalId(), name: { default: '' }, allergens: [], diets: [] },
                ],
              })
            }
          >
            <Plus aria-hidden className="size-4" />
            {t('addDish')}
          </Button>
        </fieldset>
      ))}
      <Button
        variant="secondary"
        className="w-fit"
        onClick={() =>
          onChange([...courses, { id: newLocalId(), title: { default: '' }, dishes: [] }])
        }
      >
        <Plus aria-hidden className="size-4" />
        {t('addCourse')}
      </Button>
    </div>
  );
}

/** Drops empty courses and dishes before saving. */
export function cleanMenu(courses: Course[]): Course[] {
  return courses
    .map((c) => ({
      ...c,
      title: { ...c.title, default: c.title.default.trim() },
      dishes: c.dishes
        .filter((d) => d.name.default.trim())
        .map((d) => ({
          ...d,
          name: { ...d.name, default: d.name.default.trim() },
          ...(d.description?.default.trim() ? {} : { description: undefined }),
        })),
    }))
    .filter((c) => c.title.default || c.dishes.length)
    .map((c) => (c.title.default ? c : { ...c, title: { default: '—' } }));
}
