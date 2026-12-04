import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MapPin } from 'lucide-react';
import { expect, userEvent, within } from 'storybook/test';
import { ExpandableCard } from './ExpandableCard';

const meta = {
  title: 'Motion/ExpandableCard',
  component: ExpandableCard,
  parameters: {
    docs: {
      description: {
        component:
          'Shared-element transition: the card expands into its detail from where it was. Reduced motion turns it into a cross-fade.',
      },
    },
  },
  args: {
    closeLabel: 'Close',
    summary: (
      <div className="flex items-center gap-3">
        <MapPin aria-hidden className="size-5 text-primary" />
        <div>
          <p className="font-display text-lg">Lunch · Sjökrogen</p>
          <p className="text-sm text-text-muted">12:30</p>
        </div>
      </div>
    ),
    detail: (
      <p className="text-text-muted">
        Grilled fish or a vegetable risotto. Choose by Friday 18:00.
      </p>
    ),
  },
} satisfies Meta<typeof ExpandableCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

/** Opens the detail, checks focus moves into the dialog, then closes with Escape. */
export const OpensAndCloses: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: /Lunch/ }));
    const dialog = await canvas.findByRole('dialog');
    await expect(dialog).toHaveFocus();
    await userEvent.keyboard('{Escape}');
  },
};
