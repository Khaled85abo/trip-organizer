import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemberCard } from '@/lib/parse/media';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import en from '@/messages/en.json';
import { InCommonLine, TalkCard, TalkLine } from './Talk';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const directory = vi.fn();
vi.mock('@/lib/parse/media', () => ({
  useDirectory: () => {
    directory();
    return { data: cards };
  },
}));

const card = (id: string, displayName: string, over: Partial<MemberCard> = {}) =>
  ({ id, displayName, funFacts: {}, interests: [], ...over }) as MemberCard;
let cards: MemberCard[] = [];
const timeline = {
  trip: { id: 'trip1' },
  me: { memberId: 'me' },
  roster: ['me', 'lukas', 'mei'].map((id) => ({ id, rsvp: 'yes' })),
} as unknown as Timeline;
const dinner = {
  joined: true,
  pod: null,
  activity: {
    id: 'dinner',
    type: 'meal',
    status: 'published',
    participation: 'required',
    startAt: '2026-12-29T18:00:00.000Z',
    endAt: '2026-12-29T20:00:00.000Z',
  },
} as unknown as Point;

const show = (ui: ReactNode, now = '2026-12-29T18:30:00.000Z') =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC" now={new Date(now)}>
      {ui}
    </NextIntlClientProvider>,
  );
/** Without the marks that keep a name in its own direction. */
const text = () => document.body.textContent!.replace(/[\u2066-\u2069]/g, '');

beforeEach(() => {
  directory.mockClear();
  vi.useFakeTimers({ now: new Date('2026-12-29T18:30:00.000Z'), toFake: ['Date'] });
  cards = [
    card('me', 'Anna', { interests: ['climbing', 'baking'], funFacts: { hometown: 'Umeå' } }),
    card('lukas', 'Lukas', { interests: ['baking', 'climbing', 'yoga'] }),
    card('mei', 'Mei', { funFacts: { askMeAbout: 'beekeeping' } }),
  ];
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('something to talk about', () => {
  it('says what the reader shares with somebody there, then what others offered', () => {
    show(<TalkCard point={dinner} timeline={timeline} />);
    expect(text()).toContain('You and Lukas have this in common: Climbing, Baking');
    expect(text()).not.toContain('Choose what you like');
    fireEvent.click(screen.getByRole('button', { name: 'Another' }));
    expect(text()).toContain('Ask Mei about this: beekeeping');
    fireEvent.click(screen.getByRole('button', { name: 'Another' }));
    expect(text()).toContain('You and Lukas');
  });

  it('invites somebody who chose nothing, and never pairs two others', () => {
    cards[0] = card('me', 'Anna');
    cards[2] = card('mei', 'Mei', { interests: ['yoga'], funFacts: { askMeAbout: 'bees' } });
    show(<TalkCard point={dinner} timeline={timeline} />);
    expect(text()).toContain('Ask Mei about this: bees');
    expect(text()).not.toContain('Lukas');
    expect(screen.getByRole('link', { name: 'Choose what you like' }).getAttribute('href')).toBe(
      '/trips/trip1/directory',
    );
  });

  it('is quiet outside its time, and reads no cards then', () => {
    vi.setSystemTime(new Date('2026-12-29T12:00:00.000Z'));
    show(<TalkCard point={dinner} timeline={timeline} />, '2026-12-29T12:00:00.000Z');
    expect(text()).toBe('');
    expect(directory).not.toHaveBeenCalled();
  });

  it('leaves the facts their room on My Trip when there is nothing to say', () => {
    cards = [card('me', 'Anna'), card('lukas', 'Lukas')];
    show(
      <TalkLine point={dinner} timeline={timeline}>
        {(said) => (said ? 'two facts' : 'four facts')}
      </TalkLine>,
    );
    expect(text()).toBe('four facts');
  });
});

describe('on somebody’s card', () => {
  it('names what is shared, and nothing where nothing is', () => {
    const [me, lukas, mei] = cards as [MemberCard, MemberCard, MemberCard];
    show(<InCommonLine me={me} card={{ ...lukas, funFacts: { hometown: ' umeå ' } }} />);
    expect(text()).toBe('In common: Climbing, Baking, umeå');
    cleanup();
    show(<InCommonLine me={me} card={mei} />);
    expect(text()).toBe('');
  });
});
