import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AmbientLayer } from '@/lib/theme/ambient/AmbientLayer';
import { ThemeShowcase } from './ThemeShowcase';

const meta = {
  title: 'Theme/Showcase',
  component: ThemeShowcase,
  parameters: {
    docs: {
      description: {
        component:
          'Everything built so far in the selected theme. Use the toolbar to switch theme, mode, direction and motion.',
      },
    },
  },
} satisfies Meta<typeof ThemeShowcase>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Everything: Story = {};

/** The ambient layer as members see it. Off under reduced motion. */
export const WithAmbientLayer: Story = {
  render: () => (
    <div className="relative isolate min-h-[80dvh]">
      <AmbientLayer position="absolute" />
      <ThemeShowcase />
    </div>
  ),
};
