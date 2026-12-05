import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Check } from 'lucide-react';
import { mealConfigSchema, toSnapshot } from '@trip-organizer/shared';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { DishPicker } from './DishPicker';
import { SlideToConfirm } from './SlideToConfirm';
import { Stamp } from './Stamp';

const meta = { title: 'Actions/Inline actions' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const SlideToConfirmStates: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-4">
      <SlideToConfirm
        label="I have read the safety rules"
        hint="Slide to confirm"
        doneLabel="Confirmed"
        onConfirm={() => undefined}
      />
      <SlideToConfirm
        label="I have read the safety rules"
        hint="Slide to confirm"
        doneLabel="Confirmed"
        done
        onConfirm={() => undefined}
      />
      <Stamp>
        <Check aria-hidden className="size-4" strokeWidth={3} />
        Done
      </Stamp>
    </div>
  ),
};

const lunch: TimelineActivity = {
  id: 'lunch',
  type: 'meal',
  title: { default: 'Lunch at Sjökrogen' },
  description: null,
  startAt: '2027-06-18T10:30:00.000Z',
  endAt: null,
  allDay: false,
  location: null,
  participation: 'everyone',
  capacity: null,
  choiceDeadline: null,
  config: mealConfigSchema.parse({
    menuMode: 'choose',
    askDrinks: true,
    courses: [
      {
        id: 'main',
        title: { default: 'Main course' },
        dishes: [
          {
            id: 'chicken',
            name: { default: 'Chicken with walnut pesto' },
            allergens: ['tree_nuts', 'milk'],
          },
          {
            id: 'cod',
            name: { default: 'Baked cod, brown butter' },
            allergens: ['fish', 'milk'],
            diets: ['lactose_free'],
          },
          {
            id: 'roots',
            name: { default: 'Roasted root vegetables' },
            description: { default: 'With tahini' },
            allergens: ['sesame'],
            diets: ['vegan'],
          },
        ],
      },
    ],
  }),
  art: null,
  facilities: null,
  status: 'planned',
  liveStatus: null,
  updatedAt: '2027-06-01T10:00:00.000Z',
};

/** A member with a severe nut allergy and a lactose intolerance: the nut dish is flagged and last. */
export const DishPickerWithConflicts: Story = {
  render: () => (
    <div className="card max-w-lg p-5">
      <DishPicker
        activity={lunch}
        choice={null}
        profile={toSnapshot({
          dietType: 'pescetarian',
          allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }],
          intolerances: [{ code: 'milk', severity: 'intolerance' }],
        })}
        locked={false}
        busy={false}
        onSave={() => undefined}
      />
    </div>
  ),
};
