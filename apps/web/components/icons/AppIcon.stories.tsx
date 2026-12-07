import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon, appIconSizes, type AppIconSize, type AppIconState } from './AppIcon';
import { appIconGroups, appIcons, type AppIconName } from './catalog';

/**
 * The feature icon library (docs/05-design-system.md#icon-library): the
 * catalogue of the visual direction guide, live, in every theme and mode.
 */
const meta = {
  title: 'Design system/Icon library',
  component: AppIcon,
  args: { name: 'my-trip' },
} satisfies Meta<typeof AppIcon>;
export default meta;
type Story = StoryObj<typeof meta>;

const groupTitles = {
  navigation: 'Core navigation',
  account: 'Personal & account',
  dining: 'Restaurant & dietary',
  utilities: 'Travel utilities',
} as const;

export const Library: Story = {
  render: () => (
    <div className="flex max-w-4xl flex-col gap-8">
      {appIconGroups.map((group) => (
        <section key={group} className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold">{groupTitles[group]}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3">
            {appIcons
              .filter((icon) => icon.group === group)
              .map((icon) => (
                <li
                  key={icon.name}
                  className="card flex flex-col items-center gap-2 px-2 py-4 text-center"
                >
                  <AppIcon name={icon.name} size="xl" />
                  <span className="text-sm font-bold">{icon.title}</span>
                  <code className="text-xs text-text-muted">{icon.name}</code>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  ),
};

const states: AppIconState[] = ['default', 'active', 'completed', 'attention', 'disabled'];

export const States: Story = {
  render: () => (
    <table className="border-separate border-spacing-x-6 border-spacing-y-3 text-start">
      <thead>
        <tr>
          <th />
          {states.map((state) => (
            <th key={state} className="text-sm font-bold capitalize text-text-muted">
              {state}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(['restaurant', 'notifications', 'transport', 'favorites', 'confirmed'] as const).map(
          (name) => (
            <tr key={name}>
              <th className="text-sm font-bold">{name}</th>
              {states.map((state) => (
                <td key={state}>
                  <AppIcon
                    name={name}
                    size="lg"
                    state={state}
                    count={name === 'notifications' ? 3 : undefined}
                  />
                </td>
              ))}
            </tr>
          ),
        )}
      </tbody>
    </table>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-6">
      {(Object.keys(appIconSizes) as AppIconSize[]).map((size) => (
        <div key={size} className="flex flex-col items-center gap-2">
          <AppIcon name="map" size={size} />
          <span className="text-xs text-text-muted">
            {size} · {appIconSizes[size]} px
          </span>
        </div>
      ))}
    </div>
  ),
};

/** The guide's one-shot cues: change a state and watch the icon answer. */
function CuesDemo() {
  const [state, setState] = useState<Record<AppIconName, AppIconState>>(
    {} as Record<AppIconName, AppIconState>,
  );
  const [alerts, setAlerts] = useState(0);
  const toggle = (name: AppIconName, on: AppIconState) =>
    setState((s) => ({ ...s, [name]: s[name] === on ? 'default' : on }));
  const rows: [AppIconName, AppIconState, string][] = [
    ['map', 'active', 'Highlight the destination'],
    ['restaurant', 'active', 'The lunch step becomes active'],
    ['transport', 'active', 'Choose this travel option'],
    ['favorites', 'active', 'Save as a favourite'],
    ['confirmed', 'completed', 'Confirm'],
  ];
  return (
    <ul className="flex max-w-md flex-col gap-3">
      {rows.map(([name, on, label]) => (
        <li key={name} className="card flex items-center gap-4 px-4 py-3">
          <AppIcon name={name} size="lg" state={state[name] ?? 'default'} />
          <Button variant="secondary" className="flex-1" onClick={() => toggle(name, on)}>
            {label}
          </Button>
        </li>
      ))}
      <li className="card flex items-center gap-4 px-4 py-3">
        <AppIcon
          name="notifications"
          size="lg"
          state={alerts ? 'attention' : 'default'}
          count={alerts}
        />
        <Button variant="secondary" className="flex-1" onClick={() => setAlerts((n) => n + 1)}>
          A new alert arrives
        </Button>
      </li>
    </ul>
  );
}

export const Cues: Story = { render: () => <CuesDemo /> };
