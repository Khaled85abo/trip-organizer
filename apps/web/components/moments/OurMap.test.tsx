import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapPinItem } from '@/lib/parse/sharedMoments';
import type { Timeline } from '@/lib/parse/timeline';
import messages from '@/messages/en.json';
import { OurMap, startView } from './OurMap';

const state = vi.hoisted(() => ({ timeline: {} as unknown, pins: [] as unknown[] }));
const calls = vi.hoisted(() => [] as [string, unknown][]);
vi.mock('@/lib/parse/timeline', () => ({ useTimeline: () => ({ data: state.timeline }) }));
vi.mock('@/lib/parse/sharedMoments', () => ({
  pinsKey: () => ['pins'],
  useMapPins: () => ({ data: state.pins, isPending: false }),
}));
vi.mock('@/lib/parse/media', () => ({ photosKey: () => ['photos'] }));
vi.mock('@/lib/parse/cloud', () => ({
  errorKey: () => 'errors.GENERIC',
  useCloud: (name: string) => ({
    isPending: false,
    error: null,
    mutate: (params: unknown) => calls.push([name, params]),
  }),
}));
vi.mock('@/components/ui/SecureImage', () => ({ SecureImage: () => <span /> }));
vi.mock('@/components/files/UploadButton', () => ({ UploadButton: () => <span /> }));
vi.mock('@/components/map/TripMap', () => ({
  TripMap: ({
    label,
    markers,
    onPick,
  }: {
    label: string;
    markers: { id: string; node: React.ReactNode }[];
    onPick?: (geo: object) => void;
  }) => (
    <div role="region" aria-label={label}>
      {markers.map((m) => (
        <div key={m.id}>{m.node}</div>
      ))}
      {onPick ? (
        <button type="button" onClick={() => onPick({ lat: 59.33, lng: 18.07 })}>
          tap
        </button>
      ) : null}
    </div>
  ),
}));

const timeline = (extra: { status?: string; ourMap?: boolean; isOrganizer?: boolean } = {}) =>
  ({
    trip: {
      id: 't1',
      status: extra.status ?? 'active',
      timeZone: 'Europe/Stockholm',
      destinationGeo: { lat: 59, lng: 18 },
      settings: { ourMap: extra.ourMap ?? true },
    },
    me: { memberId: 'anna', isOrganizer: extra.isOrganizer ?? false },
    roster: [
      { id: 'anna', displayName: 'Anna' },
      { id: 'ben', displayName: 'Ben' },
    ],
    activities: [
      {
        id: 'a1',
        title: { default: 'Old town walk' },
        startAt: '2027-06-18T08:00:00Z',
        location: { name: 'Square', geo: { lat: 59.3251, lng: 18.0711 } },
      },
    ],
  }) as unknown as Timeline;

const pin = (id: string, memberId: string, text: string): MapPinItem => ({
  id,
  memberId,
  text,
  geo: { lat: 59.32, lng: 18.06 },
  photoId: null,
  createdAt: '2027-06-18T10:00:00Z',
});

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <OurMap tripId="t1" />
    </NextIntlClientProvider>,
  );

describe('our map', () => {
  beforeEach(() => {
    state.timeline = timeline();
    state.pins = [pin('p1', 'ben', 'Fine view'), pin('p2', 'anna', 'Best cardamom bun')];
    calls.length = 0;
  });
  afterEach(cleanup);

  it('shows the same places on the map and in a list, with who says so', () => {
    show();
    const list = screen.getByRole('list', { name: /The group’s places/ });
    expect(within(list).getByRole('button', { name: /Fine view\s*Ben/ })).toBeTruthy();
    const map = screen.getByRole('region', { name: 'Map with the group’s places' });
    expect(within(map).getAllByRole('button')).toHaveLength(2);
  });

  it('lets members remove their own places, and organizers any', () => {
    show();
    const list = () => screen.getByRole('list', { name: /The group’s places/ });
    fireEvent.click(within(list()).getByRole('button', { name: /Fine view/ }));
    expect(screen.getByRole('link', { name: 'Show me the way' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove this place' })).toBeNull();
    cleanup();
    state.timeline = timeline({ isOrganizer: true });
    show();
    fireEvent.click(within(list()).getByRole('button', { name: /Fine view/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove this place' }));
    expect(calls).toEqual([['deleteMapPin', { pinId: 'p1' }]]);
  });

  it('adds a place with a tap on the map, or at a step without one', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Add a place' }));
    const save = screen.getByRole('button', { name: 'Put it on the map' });
    fireEvent.change(screen.getByRole('textbox', { name: 'What is good here?' }), {
      target: { value: ' Warm soup ' },
    });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'tap' }));
    fireEvent.click(save);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'a1' } });
    fireEvent.click(save);
    expect(calls).toEqual([
      ['addMapPin', { tripId: 't1', geo: { lat: 59.33, lng: 18.07 }, text: 'Warm soup' }],
      ['addMapPin', { tripId: 't1', geo: { lat: 59.3251, lng: 18.0711 }, text: 'Warm soup' }],
    ]);
  });

  it('keeps what is there when new places are off or the trip is archived', () => {
    for (const t of [timeline({ ourMap: false }), timeline({ status: 'archived' })]) {
      state.timeline = t;
      show();
      expect(screen.queryByRole('button', { name: 'Add a place' })).toBeNull();
      expect(screen.getByRole('list', { name: /The group’s places/ })).toBeTruthy();
      cleanup();
    }
  });

  it('opens where the day is', () => {
    const day = new Date('2027-06-18T09:00:00Z');
    expect(startView(timeline(), day)).toMatchObject({ fit: [{ lat: 59.3251, lng: 18.0711 }] });
    const nowhere = { ...timeline(), activities: [] } as Timeline;
    expect(startView(nowhere, day)).toMatchObject({ center: { lat: 59, lng: 18 } });
  });
});
