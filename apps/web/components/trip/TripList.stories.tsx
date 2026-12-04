import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { sampleTrips } from '@/components/theme/ThemeShowcase';
import { TripListView } from './TripList';

const meta = {
  title: 'Trip/TripList',
  component: TripListView,
  args: { trips: [], loading: false, failed: false },
} satisfies Meta<typeof TripListView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The Phase 1 home screen for a new member. */
export const Empty: Story = {};
export const Loading: Story = { args: { trips: undefined, loading: true } };
export const Failed: Story = { args: { trips: undefined, failed: true } };
/** Each card's header is drawn in that trip's own theme. */
export const WithTrips: Story = { args: { trips: sampleTrips } };
