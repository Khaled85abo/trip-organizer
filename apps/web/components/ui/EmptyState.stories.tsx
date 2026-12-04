import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Compass } from 'lucide-react';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

const meta = {
  title: 'Info/EmptyState',
  component: EmptyState,
  args: {
    illustration: <Compass className="floaty size-11" strokeWidth={1.5} />,
    title: 'No trips yet',
    body: 'When someone invites you to a trip, it appears here.',
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = { args: { children: <Button>Create a trip</Button> } };
