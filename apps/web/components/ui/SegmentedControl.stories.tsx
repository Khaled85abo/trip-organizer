import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Moon, Sun, SunMoon } from 'lucide-react';
import { useState } from 'react';
import { SegmentedControl } from './SegmentedControl';

const meta = {
  title: 'Input/SegmentedControl',
  component: SegmentedControl,
  parameters: {
    docs: {
      description: {
        component:
          'Arrow keys follow the reading direction; the pill slides with the theme spring.',
      },
    },
  },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

function ColourMode() {
  const [value, setValue] = useState<'auto' | 'light' | 'dark'>('auto');
  return (
    <div className="max-w-sm">
      <SegmentedControl
        label="Colour mode"
        value={value}
        onChange={setValue}
        options={[
          { value: 'auto', label: 'Auto', icon: <SunMoon className="size-4" /> },
          { value: 'light', label: 'Light', icon: <Sun className="size-4" /> },
          { value: 'dark', label: 'Dark', icon: <Moon className="size-4" /> },
        ]}
      />
    </div>
  );
}

export const Default: Story = {
  args: { label: 'Colour mode', value: 'auto', onChange: () => undefined, options: [] },
  render: () => <ColourMode />,
};
