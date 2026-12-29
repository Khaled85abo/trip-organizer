import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripDoorView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline, TripInfo } from '@/lib/parse/timeline';
import { AdventCalendar } from './AdventCalendar';
import { DoorsEditor } from './DoorsEditor';

const server = vi.hoisted(() => ({ doors: [] as unknown[], save: vi.fn() }));
vi.mock('@/lib/parse/quietHelpers', () => ({
  useTripDoors: () => ({ data: server.doors, isPending: false, error: null }),
  doorsKey: () => ['doors'],
}));
vi.mock('@/lib/parse/cloud', () => ({
  errorKey: () => 'errors.GENERIC',
  useCloud: () => ({ mutate: server.save, error: null, isPending: false }),
}));
vi.mock('@/lib/parse/media', () => ({ useDirectory: () => ({ data: [] }) }));
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({ data: { roster: [{ id: 'bo', displayName: 'Bo' }] } }),
}));
vi.mock('@/components/weather/WeatherSceneProvider', () => ({
  useTripWeather: () => ({ data: undefined }),
}));
vi.mock('@/components/actions/ActionPanel', () => ({ useActionTitle: () => () => 'Dinner' }));
vi.mock('@/components/chat/parts', () => ({ MemberAvatar: () => <span /> }));
vi.mock('@/components/ui/SecureImage', () => ({ SecureImage: () => <span /> }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const trip = (doors: number, over: object = {}) =>
  ({
    id: 't1',
    startDate: '2027-06-17T22:00:00Z', // 18 June in Stockholm
    timeZone: 'Europe/Stockholm',
    status: 'active',
    cover: { width: 1 },
    destinationGeo: null,
    settings: { doors },
    ...over,
  }) as unknown as TripInfo;
const timeline = (info: TripInfo) =>
  ({
    trip: info,
    me: { userId: 'u1', memberId: 'm1' },
    activities: [
      {
        id: 'boat',
        type: 'transport',
        title: { default: 'The boat out' },
        startAt: '2027-06-18T05:30:00Z',
        endAt: null,
        allDay: false,
        participation: 'everyone',
        config: {},
        location: { name: 'Quay 5' },
        status: 'planned',
        art: null,
      },
    ],
    actions: [],
    responses: [],
    choices: [],
    pods: [],
    changes: [],
    skips: [],
  }) as unknown as Timeline;
const show = (what: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {what}
    </NextIntlClientProvider>,
  );
const door = (daysLeft: number, text: string): TripDoorView => ({
  daysLeft,
  kind: 'note',
  text,
  member: null,
});

describe('The advent calendar', () => {
  beforeEach(() => {
    localStorage.clear();
    server.save.mockClear();
    server.doors = [];
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('opens the doors whose day has come, remembers them and folds the next time', () => {
    vi.useFakeTimers({ now: new Date('2027-06-13T08:00:00Z') });
    server.doors = [door(5, 'Bring swimwear!')];
    show(<AdventCalendar timeline={timeline(trip(7))} />);
    expect(screen.getByRole('heading', { name: '5 days to go' })).toBeTruthy();
    const doors = within(screen.getByRole('list')).getAllByRole('button');
    expect(doors).toHaveLength(8);
    expect(doors.map((d) => (d as HTMLButtonElement).disabled)).toEqual([
      ...[false, false, false],
      ...[true, true, true, true, true],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Open the door of Sunday, June 13' }));
    expect(screen.getByRole('dialog').textContent).toContain('Bring swimwear!');
    expect(JSON.parse(localStorage.getItem('to_doors:u1:t1')!)).toEqual([5]);
    cleanup();
    show(<AdventCalendar timeline={timeline(trip(7))} />);
    expect(screen.queryByRole('list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show the calendar' }));
    expect(screen.getByRole('list')).toBeTruthy();
  });

  it('says on the day of departure where to be, whatever the organizers wrote', () => {
    vi.useFakeTimers({ now: new Date('2027-06-18T04:00:00Z') });
    server.doors = [door(0, 'Off we go!')];
    show(<AdventCalendar timeline={timeline(trip(7))} />);
    fireEvent.click(screen.getByRole('button', { name: /^Open the door of Friday, June 18/ }));
    const dialog = screen.getByRole('dialog').textContent;
    expect(dialog).toContain('Off we go!');
    expect(dialog).toMatch(/See you at 7:30.AM/);
    expect(dialog).toContain('Quay 5');
  });

  it('is not there when off, too early, under way or archived', () => {
    vi.useFakeTimers({ now: new Date('2027-06-13T08:00:00Z') });
    const none = (info: TripInfo) => {
      const { container } = show(<AdventCalendar timeline={timeline(info)} />);
      expect(container.textContent).toBe('');
      cleanup();
    };
    none(trip(0));
    none(trip(7, { status: 'archived' }));
    none(trip(7, { startDate: '2027-06-24T22:00:00Z' }));
    none(trip(7, { startDate: '2027-06-10T22:00:00Z' }));
  });

  it('lets organizers write, choose a face or leave a door to the trip', async () => {
    server.doors = [door(7, 'Hello')];
    show(<DoorsEditor trip={trip(7)} />);
    expect(screen.getByText('Hello')).toBeTruthy();
    expect(screen.getAllByText('Filled from the trip')).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'The door of Sat, Jun 12' }));
    fireEvent.click(screen.getByRole('radio', { name: 'A person' }));
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bo' } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(server.save.mock.calls[0]![0]).toEqual({
        tripId: 't1',
        daysLeft: 6,
        content: { kind: 'member', memberId: 'bo' },
      }),
    );
  });
});
