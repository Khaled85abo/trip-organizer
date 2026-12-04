import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ProgressRing } from './ProgressRing';

const meta = { title: 'Info/Progress ring', component: ProgressRing } satisfies Meta<
  typeof ProgressRing
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Steps: Story = {
  args: { done: 3, total: 5, label: '3 of 5 done' },
  render: () => (
    <div className="flex gap-6">
      <ProgressRing done={0} total={4} label="0 of 4 done" />
      <ProgressRing done={3} total={5} label="3 of 5 done" />
      <ProgressRing done={5} total={5} label="5 of 5 done" />
    </div>
  ),
};
