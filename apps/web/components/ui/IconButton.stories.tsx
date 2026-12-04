import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ArrowLeft, Bell } from 'lucide-react';
import { IconButton } from './IconButton';

const meta = {
  title: 'Input/IconButton',
  component: IconButton,
  args: { label: 'Notifications', icon: <Bell className="size-5" /> },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** Directional icons mirror in RTL; switch the Direction toolbar to see it. */
export const MirroredInRtl: Story = {
  args: { label: 'Back', icon: <ArrowLeft className="size-5" />, mirrorInRtl: true },
};
