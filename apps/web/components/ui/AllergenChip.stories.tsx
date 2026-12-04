import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AllergenChip } from './AllergenChip';

const meta = {
  title: 'Info/AllergenChip',
  component: AllergenChip,
  args: { code: 'peanuts', severity: 'severe' },
  parameters: {
    docs: {
      description: {
        component:
          'Safety colours do not change with the theme. Severity is always shown with an icon and words, never colour alone.',
      },
    },
  },
} satisfies Meta<typeof AllergenChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Severe: Story = {};
export const AllSeverities: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <AllergenChip code="peanuts" severity="severe" />
      <AllergenChip code="milk" severity="allergy" />
      <AllergenChip code="cereals_gluten" severity="intolerance" />
      <AllergenChip code="celery" severity="preference" />
    </div>
  ),
};
