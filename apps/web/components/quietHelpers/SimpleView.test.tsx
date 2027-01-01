import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import arabic from '@/messages/ar.json';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { route } from '@/lib/text/bidi';
import { SimpleView } from './SimpleView';

vi.mock('@/components/help/Help', () => ({
  HelpSheet: ({ open, kind }: { open: boolean; kind: string }) =>
    open ? <div role="dialog">{kind}</div> : null,
}));
vi.mock('./MoodCard', () => ({ MoodCard: () => null }));
vi.mock('./MedicineCard', () => ({ MedicineCard: () => null }));
vi.mock('@/components/atHome/HomeCard', () => ({ HomeCard: () => null }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const step = (id: string, title: string, startAt: string, endAt: string, geo: object) => ({
  id,
  type: 'custom',
  title: { default: title },
  startAt,
  endAt,
  allDay: false,
  participation: 'everyone',
  config: {},
  location: { name: `${title} place`, geo },
  status: 'planned',
  liveStatus: null,
});
const timeline = (contacts: object[] = [{ name: 'Olivia', phone: '+46 70 123' }]) =>
  ({
    trip: { id: 't1', timeZone: 'Europe/Stockholm', settings: { contacts } },
    me: { memberId: 'm1', isOrganizer: false },
    activities: [
      step('a', 'Lunch', '2027-06-02T10:00:00Z', '2027-06-02T11:00:00Z', {
        lat: 59.3275,
        lng: 18.0675,
      }),
      step('b', 'The museum', '2027-06-02T12:00:00Z', '2027-06-02T14:00:00Z', {
        lat: 59.328,
        lng: 18.0914,
      }),
      step('c', 'Farewell', '2027-06-03T12:00:00Z', '2027-06-03T14:00:00Z', {
        lat: 59.328,
        lng: 18.0914,
      }),
    ],
    actions: [],
    responses: [],
    choices: [],
    pods: [],
    changes: [],
    skips: [],
  }) as unknown as Timeline;

const show = (props: { requested?: string; contacts?: object[] } = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <SimpleView timeline={timeline(props.contacts)} requested={props.requested} />
    </NextIntlClientProvider>,
  );
const block = (name: string) => within(screen.getByRole('region', { name }));

const spoken: string[] = [];
const speech = (voices: object[]) => {
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => voices,
    addEventListener: () => {},
    removeEventListener: () => {},
    cancel: vi.fn(),
    speak: (u: { text: string }) => spoken.push(u.text),
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
};

describe('The simple view', () => {
  beforeEach(() => {
    spoken.length = 0;
    localStorage.setItem('to_simple', '1');
    vi.useFakeTimers({ now: new Date('2027-06-02T10:30:00Z') });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('says now, next with when to leave, and whom to call', () => {
    show();
    expect(block('Now').getByText('Lunch')).toBeTruthy();
    expect(block('Now').getByText(/Until 1:00.PM/)).toBeTruthy();
    expect(block('Next').getByText('The museum')).toBeTruthy();
    expect(block('Next').getByText(/^2:00.PM$/)).toBeTruthy();
    expect(
      block('Next').getByText(/^Leave at 1:\d\d.PM\. It is about \d+ minutes on foot\.$/),
    ).toBeTruthy();
    expect(screen.queryByText('Farewell')).toBeNull();
    expect(screen.getByRole('link', { name: /Call Olivia/ }).getAttribute('href')).toBe(
      'tel:+4670123',
    );
    fireEvent.click(screen.getByRole('button', { name: 'I’m lost' }));
    expect(screen.getByRole('dialog').textContent).toBe('lost');
  });

  const onTheWay = () => {
    const boat = timeline();
    Object.assign(boat.activities[0]!, {
      type: 'transport',
      config: { mode: 'ferry', from: { name: 'The quay' }, to: { name: 'The island' } },
    });
    return boat;
  };

  it('on the way, says from where to where and does not point back', () => {
    const boat = onTheWay();
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <SimpleView timeline={boat} />
      </NextIntlClientProvider>,
    );
    expect(block('Now').getByText(/The quay.*The island/)).toBeTruthy();
    expect(block('Now').queryByRole('link', { name: 'Show me the way' })).toBeNull();
    expect(block('Next').getByRole('link', { name: 'Show me the way' })).toBeTruthy();
  });

  it('writes the way in the direction the page reads', () => {
    render(
      <NextIntlClientProvider locale="ar" messages={arabic} timeZone="UTC">
        <SimpleView timeline={onTheWay()} />
      </NextIntlClientProvider>,
    );
    const line = block('الآن').getByText(/The quay.*The island/);
    // Inside a <bdi> the whole line would turn, and the journey go the other way.
    expect(line.tagName).toBe('P');
    expect(line.textContent).toBe(route(['The quay', 'The island'], 'ar'));
  });

  it('opens what a notification asked for, and leaves with one tap', () => {
    show({ requested: 'c', contacts: [] });
    expect(screen.getByRole('link', { name: /Farewell/ }).getAttribute('href')).toBe(
      '/trips/t1/activity/c',
    );
    expect(screen.getByRole('link', { name: 'Write to the organizers' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    expect(localStorage.getItem('to_simple')).toBeNull();
  });

  it('reads aloud with a voice on the phone, and offers it only then', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Read it to me' })).toBeNull();
    cleanup();
    speech([{ voiceURI: 'v', lang: 'en-GB', localService: true, default: true }]);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Read it to me' }));
    expect(spoken[0]).toBe('Now: Lunch.');
    expect(spoken).toContain('Next: The museum.');
    expect(spoken).toContain('The museum place');
    expect(screen.getByRole('button', { name: 'Stop reading' })).toBeTruthy();
  });
});
