import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceStoryItem } from '@/lib/parse/sharedMoments';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import messages from '@/messages/en.json';
import { PlaceStory } from './PlaceStory';

const stories = vi.hoisted(() => ({ current: [] as unknown[] }));
const found = vi.hoisted(() => ({ current: {} as object, asked: [] as string[] }));
const calls = vi.hoisted(() => [] as [string, unknown][]);
vi.mock('@/lib/parse/sharedMoments', () => ({
  storiesKey: () => ['stories'],
  usePlaceStories: () => ({ data: stories.current }),
  usePlaceStoryOptions: (_id: string, _language: string, query: string) => {
    found.asked.push(query);
    return { isPending: false, isFetching: false, error: null, ...found.current };
  },
}));
vi.mock('@/lib/parse/cloud', () => ({
  errorKey: () => 'errors.GENERIC',
  useCloud: (name: string) => ({
    isPending: false,
    error: null,
    mutate: (params: unknown) => calls.push([name, params]),
  }),
}));
vi.mock('@/components/ui/SecureImage', () => ({
  SecureImage: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));

const here = { lat: 59.325, lng: 18.071 };
const story: PlaceStoryItem = {
  id: 's1',
  activityId: 'a1',
  wikidataId: 'Q1',
  article: {
    title: 'Gamla kyrkan',
    text: 'En kyrka i Stockholm.',
    url: 'https://sv.wikipedia.org/wiki/Gamla_kyrkan',
    language: 'sv',
  },
  built: { year: 1230, decade: false },
  note: 'We sing here at noon.',
  hasImage: true,
  credit: {
    author: 'Maja',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    url: 'https://commons.wikimedia.org/wiki/File:X.jpg',
  },
  geo: here,
  incomplete: false,
};

function show(isOrganizer: boolean, geo = here, status = 'active') {
  const timeline = { trip: { id: 't1', status }, me: { isOrganizer } } as unknown as Timeline;
  const activity = { id: 'a1', location: { name: 'Church', geo } } as unknown as TimelineActivity;
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PlaceStory timeline={timeline} activity={activity} />
    </NextIntlClientProvider>,
  );
}

describe('the story of a place', () => {
  beforeEach(() => {
    stories.current = [story];
    calls.length = 0;
    found.asked.length = 0;
    found.current = {
      data: {
        enabled: true,
        options: [
          { wikidataId: 'Q1', title: 'Gamla kyrkan', description: 'church', distance: 12 },
          { wikidataId: 'Q2', title: 'Harbour Tavern', description: null, distance: 40 },
        ],
      },
    };
  });
  afterEach(cleanup);

  it('tells what the place is, in which language, and who made the words and the picture', () => {
    show(false);
    const text = screen.getByText('En kyrka i Stockholm.');
    expect(text.getAttribute('lang')).toBe('sv');
    expect(screen.getByText('Dates from 1230')).toBeTruthy();
    expect(screen.getByText('We sing here at noon.')).toBeTruthy();
    expect(screen.getByText(/another language: Svenska/)).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Picture: Gamla kyrkan' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Photo: Maja/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /CC BY 2.0/ })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is not told somewhere else: a step that moved away hides it from members', () => {
    const away = { lat: 59.5, lng: 18.071 };
    expect(show(false, away).container.textContent).toBe('');
    cleanup();
    show(true, away);
    expect(screen.queryByText('En kyrka i Stockholm.')).toBeNull();
    expect(screen.getByText(/This step has moved/)).toBeTruthy();
  });

  it('shows members nothing where there is no story, and archived trips no way to add one', () => {
    stories.current = [];
    expect(show(false).container.textContent).toBe('');
    cleanup();
    expect(show(true, here, 'archived').container.textContent).toBe('');
  });

  it('publishes only what an organizer picks', () => {
    stories.current = [];
    show(true);
    fireEvent.click(screen.getByRole('button', { name: 'Add the story of this place' }));
    // Nothing is picked beforehand, not even the nearest.
    expect(screen.getByRole('radio', { name: /None of these/ })).toHaveProperty('checked', true);
    const save = screen.getByRole('button', { name: 'Show it to everyone' });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('radio', { name: /Gamla kyrkan/ }));
    fireEvent.click(save);
    expect(calls).toEqual([['savePlaceStory', { activityId: 'a1', wikidataId: 'Q1' }]]);
  });

  it('searches by name only when asked, and keeps what is picked in the list', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    const field = screen.getByRole('textbox', { name: 'Search Wikipedia by name' });
    fireEvent.change(field, { target: { value: 'Citadel' } });
    expect(found.asked).not.toContain('Citadel');
    found.current = { data: { enabled: true, options: [] } };
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(found.asked).toContain('Citadel');
    expect(screen.getByRole('radio', { name: /Gamla kyrkan/ })).toHaveProperty('checked', true);
  });

  it('asks for one’s own words alone when the server has no Wikipedia', () => {
    stories.current = [];
    found.current = { data: { enabled: false, options: [] } };
    show(true);
    fireEvent.click(screen.getByRole('button', { name: 'Add the story of this place' }));
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'In your own words' }), {
      target: { value: 'Our first office.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show it to everyone' }));
    expect(calls).toEqual([
      ['savePlaceStory', { activityId: 'a1', wikidataId: null, note: 'Our first office.' }],
    ]);
  });

  it('lets an organizer fetch what was missing', () => {
    stories.current = [{ ...story, incomplete: true }];
    show(false);
    expect(screen.queryByText(/Wikipedia was busy/)).toBeNull();
    cleanup();
    show(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fetch the rest' }));
    expect(calls[0]![1]).toMatchObject({ wikidataId: 'Q1', refresh: true, note: story.note });
  });
});
