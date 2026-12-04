import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ArrowRight } from 'lucide-react';
import { Button } from './Button';

const meta = {
  title: 'Input/Button',
  component: Button,
  args: { children: 'Continue' },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: 'secondary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
export const Danger: Story = { args: { variant: 'danger', children: 'Leave trip' } };
export const Large: Story = { args: { size: 'lg' } };
export const Disabled: Story = { args: { disabled: true } };
export const WithDirectionalIcon: Story = {
  args: {
    children: (
      <>
        Next
        <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </>
    ),
  },
};
