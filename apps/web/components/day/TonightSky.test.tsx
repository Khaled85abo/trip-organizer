import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { AuroraTonight } from '@trip-organizer/shared';
import en from '../../messages/en.json';
import { TonightSky } from './TonightSky';

const sky: AuroraTonight = {
  chance: 'good',
  from: '2026-12-29T19:00:00.000Z',
  to: '2026-12-30T00:30:00.000Z',
  but: null,
  kp: 2.67,
  pole: 'north',
};
const show = (over: Partial<AuroraTonight>) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <TonightSky sky={{ ...sky, ...over }} timeZone="Europe/Oslo" />
    </NextIntlClientProvider>,
  );

describe('tonight’s sky', () => {
  it('says the chance and the hours, and what to do a tap away', () => {
    show({});
    const line = screen.getByRole('button');
    expect(line.textContent).toBe('Good chance of northern lights tonight8:00 PM to 1:30 AM');
    fireEvent.click(line);
    expect(screen.getByText(/Look to the north/)).toBeTruthy();
    expect(screen.getByText(/K index 2\.7/)).toBeTruthy();
  });
  it('says what stands in the way, and names the southern ones', () => {
    show({ chance: 'some', but: 'low', pole: 'south' });
    expect(screen.getByRole('button').textContent).toContain('Some chance of southern lights');
    expect(screen.getByRole('button').textContent).toContain('to the south');
  });
});
