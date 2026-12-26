import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { GuideModule } from '@/content/guide';
import { readTopic, textOf } from './content';
import { normalize, searchGuide, wordsOf, type GuideEntry } from './search';

const entry = (title: string, more: Partial<GuideEntry> = {}): GuideEntry => ({
  href: `/guide/${title}`,
  role: 'For members',
  title,
  summary: '',
  headings: [],
  words: '',
  ...more,
});
const titles = (entries: GuideEntry[], query: string) =>
  searchGuide(entries, query).map((hit) => hit.entry.title);

describe('searching the guide', () => {
  const chat = entry('Chat with the group', {
    summary: 'Write to everyone, or privately to the organizers.',
    headings: [{ id: 'section-2', text: 'Write only to the organizers' }],
    words: wordsOf('Sent messages can be edited. Messages wait for a connection.'),
  });
  const offline = entry('Without a connection', { summary: 'What works on a boat.' });

  it('puts a title before the other words of a topic', () => {
    expect(titles([chat, offline], 'connection')).toEqual([
      'Without a connection',
      'Chat with the group',
    ]);
  });

  it('wants every word, wherever it stands', () => {
    expect(titles([chat, offline], 'chat edited')).toEqual(['Chat with the group']);
    expect(titles([chat, offline], 'chat boat')).toEqual([]);
    expect(titles([chat, offline], '  ')).toEqual([]);
  });

  it('goes straight to the heading that says it', () => {
    expect(searchGuide([chat], 'only organizers')[0]!.heading?.id).toBe('section-2');
    expect(searchGuide([chat], 'group')[0]!.heading).toBeNull();
  });

  it('is forgiving about accents, case and the forms of a letter', () => {
    expect(normalize('Säkerhetskoll')).toBe('sakerhetskoll');
    expect(normalize('Réglages')).toBe(normalize('REGLAGES'));
    expect(normalize('İhtiyaçlarınız')).toBe('ihtiyaclariniz');
    expect(normalize('Straße')).toBe('strasse');
    // Persian: typed with an Arabic yeh and kaf, and without the joiner.
    expect(normalize('می‌كنيد')).toBe(normalize('میکنید'));
    expect(normalize('الأمان')).toBe(normalize('الامان'));
  });
});

describe('reading a topic', () => {
  const Ui = (_: { k: string }) => null;
  const Note = ({ children }: { children: ReactNode }) => <aside>{children}</aside>;
  const topic = {
    meta: { title: 'T', summary: 'S' },
    default: () => (
      <>
        <p>
          Tap <Ui k="chat.send" />.
        </p>
        <h2>First</h2>
        <Note>Remember</Note>
        <h2>Second</h2>
      </>
    ),
  } as unknown as GuideModule;

  it('gives its headings ids that are the same in every language', () => {
    const { headings } = readTopic(topic, {});
    expect(headings).toEqual([
      { id: 'section-1', text: 'First' },
      { id: 'section-2', text: 'Second' },
    ]);
  });

  it('reads its words, with the labels as the app shows them', () => {
    const { body } = readTopic(topic, {});
    expect(textOf(body, (key) => (key === 'chat.send' ? 'Send' : key))).toMatch(
      /^Tap Send\.\s*First\s*Remember\s*Second/,
    );
  });
});
