import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Badge } from './Badge';

const meta = {
  title: 'Info/Badge',
  component: Badge,
  args: { children: 'Organizer' },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge>Member</Badge>
      <Badge tone="primary">Organizer</Badge>
      <Badge tone="accent">2 to do</Badge>
      <Badge tone="success">Done</Badge>
      <Badge tone="warning">Closes soon</Badge>
      <Badge tone="danger">Cancelled</Badge>
    </div>
  ),
};
