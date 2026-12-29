import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { capsuleTimes, type CapsuleView } from '@trip-organizer/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { threeOf } from '@/lib/moments/lookBack';
import type { TripInfo } from '@/lib/parse/timeline';
import messages from '@/messages/en.json';
import { Anniversaries } from './Anniversaries';
import { CapsuleScreen } from './Capsule';
import { CapsuleCard, capsuleDismissedKey } from './CapsuleCard';

const trip = {
  id: 't1',
  title: { default: 'Sandhamn' },
  startDate: '2027-06-10T22:00:00.000Z',
  endDate: '2027-06-12T22:00:00.000Z',
  timeZone: 'Europe/Stockholm',
} as unknown as TripInfo;
const times = capsuleTimes({
  startDate: new Date(trip.startDate),
  endDate: new Date(trip.endDate),
  timeZone: trip.timeZone,
});

let capsule: Partial<CapsuleView>;
const asked = vi.fn();
const mutate = vi.fn();
vi.mock('@/lib/parse/sharedMoments', () => ({
  capsuleKey: (id: string) => ['trip', id, 'capsule'],
  useCapsule: (id: string) => {
    asked(id);
    return {
      isPending: false,
      data: {
        from: times.from.toISOString(),
        sealedAt: times.sealedAt.toISOString(),
        until: times.until.toISOString(),
        opensAt: times.opensAt.toISOString(),
        mine: [],
        group: [],
        ...capsule,
      },
    };
  },
  useThreePhotos: () => ({ data: [] }),
}));
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({ data: { trip, me: { isOrganizer: false } } }),
}));
vi.mock('@/lib/parse/trips', () => ({ useMyTrips: () => ({ data: [trip] }) }));
vi.mock('@/lib/parse/cloud', () => ({
  useCloud: (name: string) => ({
    mutate: (params: object) => mutate(name, params),
    isPending: false,
    error: null,
  }),
  errorKey: () => 'errors.GENERIC',
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const show = (ui: ReactElement, now: string) => {
  vi.setSystemTime(new Date(now));
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC" now={new Date(now)}>
      {ui}
    </NextIntlClientProvider>,
  );
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  asked.mockClear();
  mutate.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the time capsule', () => {
  it('takes a note, and says when it can be read', () => {
    capsule = { phase: 'writing' };
    show(<CapsuleScreen tripId="t1" />, '2027-06-11T19:00:00Z');
    expect(screen.getByText(/Nobody can read it before June 13, 2028/)).toBeTruthy();
    expect(screen.getByText('You can change your notes until June 13, 2027.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'To the group' }), {
      target: { value: '  I bet Jonas falls in the lake ' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Put it in' })[1]!);
    expect(mutate).toHaveBeenCalledWith('saveCapsuleNote', {
      tripId: 't1',
      audience: 'group',
      text: 'I bet Jonas falls in the lake',
    });
  });

  it('follows its own times on a page that stays open, but opens only with the server', () => {
    // The answer came at noon; it is evening now.
    capsule = { phase: 'early' };
    show(<CapsuleScreen tripId="t1" />, '2027-06-11T17:00:00Z');
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    cleanup();
    capsule = { phase: 'sealed' };
    show(<CapsuleScreen tripId="t1" />, '2028-06-14T10:00:00Z');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText('The time capsule is open')).toBeNull();
  });

  it('keeps what is in it sealed after the trip, and still takes a first note', () => {
    capsule = { phase: 'writing', mine: [{ id: 'n1', audience: 'me', text: null, open: false }] };
    show(<CapsuleScreen tripId="t1" />, '2027-06-15T10:00:00Z');
    expect(screen.getByText('Sealed. Not even you can read it now.')).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByText(/New notes go in until June 20, 2027/)).toBeTruthy();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Take it back' }));
    expect(mutate).toHaveBeenCalledWith('deleteCapsuleNote', { noteId: 'n1' });
  });

  it('is offered on My Trip from the first evening, until something is in it or Not now', () => {
    capsule = { phase: 'writing' };
    show(<CapsuleCard trip={trip} />, '2027-06-11T12:00:00Z');
    expect(screen.queryByRole('heading')).toBeNull();
    // Not a question to the server before then.
    expect(asked).not.toHaveBeenCalled();
    cleanup();
    show(<CapsuleCard trip={trip} />, '2027-06-11T17:00:00Z');
    expect(screen.getByRole('heading', { name: 'Write to the future' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(localStorage.getItem(capsuleDismissedKey('t1'))).toBeTruthy();
    localStorage.clear();
    cleanup();
    capsule = { phase: 'writing', mine: [{ id: 'n1', audience: 'me', text: 'Sail', open: true }] };
    show(<CapsuleCard trip={trip} />, '2027-06-11T17:00:00Z');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('comes back in Old trips for a month, with a few of the notes', () => {
    capsule = {
      phase: 'open',
      mine: [{ id: 'n0', audience: 'me', text: 'Learn to sail', open: false }],
      group: ['Anna', 'Ben', 'Omar'].map((name) => ({
        id: name,
        memberId: name,
        name,
        text: `From ${name}`,
      })),
    };
    show(<Anniversaries />, '2028-06-12T10:00:00Z');
    expect(screen.queryByRole('heading')).toBeNull();
    cleanup();
    show(<Anniversaries />, '2028-06-13T10:00:00Z');
    expect(screen.getByRole('heading', { name: 'Sandhamn' })).toBeTruthy();
    expect(screen.getByText('Learn to sail')).toBeTruthy();
    expect(screen.getByText('From Ben')).toBeTruthy();
    expect(screen.queryByText('From Omar')).toBeNull();
    expect(screen.getByRole('link', { name: 'Read 1 more note' })).toBeTruthy();
    cleanup();
    show(<Anniversaries />, '2028-07-14T10:00:00Z');
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('three photos to look back at', () => {
  it('come from the beginning, the middle and the end', () => {
    expect(threeOf([1, 2])).toEqual([1, 2]);
    expect(threeOf(Array.from({ length: 60 }, (_, i) => i))).toEqual([10, 30, 50]);
    expect(new Set(threeOf([1, 2, 3, 4])).size).toBe(3);
  });
});
