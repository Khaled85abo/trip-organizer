import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Avatar } from './Avatar';

const meta = {
  title: 'Info/Avatar',
  component: Avatar,
  args: { name: 'Layla Haddad' },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar name="Erik Holm" size="sm" />
      <Avatar name="Layla Haddad" />
      <Avatar name="Linnea Sjöberg" size="lg" />
      <Avatar name="ليلى حداد" size="lg" />
    </div>
  ),
};
