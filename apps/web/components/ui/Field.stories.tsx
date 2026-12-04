import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Checkbox, Field, Select, Switch, TextArea, TextInput } from './Field';
import { Notice } from './Notice';

const meta = { title: 'Forms/Fields' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Form() {
  const [on, setOn] = useState(true);
  const [checked, setChecked] = useState(false);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <Field label="Trip name" hint="Shown on invitations.">
        <TextInput defaultValue="Archipelago kick-off" />
      </Field>
      <Field label="Emergency contact phone" error="Use digits, spaces and + ( ) - only.">
        <TextInput defaultValue="call me" />
      </Field>
      <Field label="Meal" optional optionalLabel="optional">
        <Select defaultValue="lunch">
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
        </Select>
      </Field>
      <Field label="Note to the kitchen">
        <TextArea defaultValue="Small portion, please" />
      </Field>
      <Switch
        label="Share my needs with the organizers"
        description="Kept only until shortly after the trip."
        checked={on}
        onChange={setOn}
      />
      <Checkbox checked={checked} onChange={setChecked} label="I carry an adrenaline pen" />
    </div>
  );
}

export const Controls: Story = { render: () => <Form /> };

export const Notices: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-3">
      <Notice tone="info">The kitchen sees your needs.</Notice>
      <Notice tone="success">Saved. Everyone sees the changes right away.</Notice>
      <Notice tone="warning">Without sharing, the organizers do not see your needs.</Notice>
      <Notice tone="danger">The deadline has passed.</Notice>
    </div>
  ),
};
