import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it } from 'vitest';
import { wifiSchema, type Wifi } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { WifiCard } from './WifiCard';
import { cleanWifi, wifiDraft } from './WifiEditor';

const show = (wifi: Wifi | null | undefined, { isOrganizer = false, status = 'planned' } = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <WifiCard
        timeline={
          {
            trip: { themeId: 'home', title: { default: 'Kick-off' } },
            me: { isOrganizer },
          } as Timeline
        }
        activity={{ title: { default: 'Hotel' }, status, wifi } as TimelineActivity}
      />
    </NextIntlClientProvider>,
  );
afterEach(cleanup);

describe('a step’s Wi-Fi (docs/plans/close-at-hand.md, section 4)', () => {
  it('gives members the password and the code, and only organizers the page to print', () => {
    show({ name: 'Fyren', password: 'havsbris', note: 'Ask at the desk' });
    for (const text of ['Fyren', 'havsbris', 'Ask at the desk', 'Copy password', 'Show code'])
      expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('Print for the door')).toBeNull();
    cleanup();
    show({ name: 'Fyren', password: 'havsbris' }, { isOrganizer: true });
    expect(screen.getByText('Print for the door')).toBeTruthy();
  });

  it('says that a network without a password is open', () => {
    show({ name: 'Guest' });
    expect(screen.getByText('No password: the network is open.')).toBeTruthy();
    expect(screen.queryByText('Copy password')).toBeNull();
  });

  it('is not there without a network, in an old kept copy, or on a cancelled step', () => {
    for (const { container } of [
      show(null),
      show(undefined),
      show({ name: 'Fyren' }, { status: 'cancelled' }),
    ])
      expect(container.innerHTML).toBe('');
  });

  it('is saved as typed, and an empty form is no network', () => {
    expect(cleanWifi(null)).toBeUndefined();
    expect(cleanWifi({ name: ' ', password: '', note: '' })).toBeUndefined();
    expect(cleanWifi({ name: ' Fyren ', password: ' two words ', note: '' })).toEqual({
      name: 'Fyren',
      password: ' two words ',
    });
    // A password without a name is a mistake to point out, not nothing.
    expect(
      wifiSchema.safeParse(cleanWifi({ name: '', password: 'havsbris', note: '' })).success,
    ).toBe(false);
    expect(wifiDraft({ name: 'Fyren' })).toEqual({ name: 'Fyren', password: '', note: '' });
  });
});
