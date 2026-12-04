import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AppMark } from './AppMark';
import { Bubble } from './Bubble';
import { ModuleArt, type ArtKind, type BubbleTone } from './ModuleArt';
import { Scenery } from './Scenery';

const kinds: [ArtKind, BubbleTone][] = [
  ['meal', 'sunset'],
  ['bus', 'sky'],
  ['ferry', 'sky'],
  ['binoculars', 'lavender'],
  ['pin', 'violet'],
  ['ticket', 'rose'],
  ['shield', 'mint'],
  ['sparkles', 'sand'],
];

const meta = {
  title: 'Art/Illustrations',
  component: Bubble,
  args: { tone: 'sky', children: null },
} satisfies Meta<typeof Bubble>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The module illustrations in their bubbles; the first glows as the point in focus. */
export const ModuleBubbles: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-8 p-4">
      <AppMark className="size-14" />
      {kinds.map(([kind, tone], i) => (
        <Bubble
          key={kind}
          tone={tone}
          active={i === 0}
          muted={i === kinds.length - 1}
          className="size-24"
        >
          <ModuleArt kind={kind} />
        </Bubble>
      ))}
    </div>
  ),
};

/** The scenery across the top of a screen. */
export const SceneryBand: Story = {
  render: () => (
    <div className="relative h-56 overflow-hidden rounded-card">
      <div className="app-backdrop !absolute" />
      <Scenery themeId="archipelago" className="absolute inset-0 size-full" />
    </div>
  ),
};
