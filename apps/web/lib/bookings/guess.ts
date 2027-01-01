import type { BookingKind } from './types';

/**
 * What a calendar event is about, from the words of its title in the app's
 * languages. Only a first guess: the organizer sees it and can change it.
 */
const words: [BookingKind, string[], string[]][] = [
  // [kind, whole words, beginnings of words]
  [
    'checkOut',
    ['check-out', 'checkout', 'check out', 'utcheckning', 'çıkış', 'départ de l’hôtel'],
    [],
  ],
  ['checkIn', ['check-in', 'checkin', 'check in', 'incheckning'], []],
  [
    'flight',
    ['flight', 'vol', 'vuelo', 'lento', 'рейс', 'پرواز', 'رحلة جوية'],
    ['flyg', 'flug', 'uçuş', 'uçak', 'авиа', 'طيران'],
  ],
  [
    'train',
    ['train', 'zug', 'tgv', 'tren', 'juna', 'поезд', 'قطار', 'القطار'],
    ['tåg', 'bahnfahrt'],
  ],
  [
    'ferry',
    ['ferry', 'färja', 'färjan', 'fähre', 'lautta', 'vapur', 'feribot', 'паром', 'عبّارة', 'کشتی'],
    ['transbordador'],
  ],
  [
    'bus',
    ['bus', 'coach', 'buss', 'bussen', 'bussi', 'otobüs', 'autobús', 'autocar', 'автобус', 'حافلة'],
    ['flixbus', 'اتوبوس'],
  ],
  ['taxi', ['taxi', 'taksi', 'такси', 'تاكسي', 'تاکسی'], []],
  [
    'checkIn',
    ['hostel', 'airbnb', 'otel', 'отель', 'гостиница', 'فندق', 'هتل'],
    ['hotel', 'hôtel', 'hotell'],
  ],
  [
    'meal',
    [
      'breakfast',
      'lunch',
      'brunch',
      'dinner',
      'restaurant',
      'restaurang',
      'frukost',
      'middag',
      'dîner',
      'déjeuner',
      'cena',
      'almuerzo',
      'desayuno',
      'lounas',
      'illallinen',
      'ужин',
      'обед',
      'завтрак',
      'غداء',
      'عشاء',
      'فطور',
      'ناهار',
      'شام',
      'صبحانه',
    ],
    ['abendessen', 'mittagessen', 'frühstück', 'kahvaltı', 'öğle yemeği', 'akşam yemeği'],
  ],
];
const patterns = words.map(([kind, whole, start]) => {
  const escape = (list: string[]) => list.map((w) => w.replace(/[-’]/g, '.')).join('|');
  return [
    kind,
    new RegExp(
      `(?<!\\p{L})(?:(?:${escape(whole)})(?!\\p{L})${start.length ? `|(?:${escape(start)})` : ''})`,
      'iu',
    ),
  ] as const;
});

export function guessKind(title: string): BookingKind {
  return patterns.find(([, pattern]) => pattern.test(title))?.[0] ?? 'other';
}

/** `SK 1415`, `TK1793`: two characters of an airline, at least one a letter, and a number. */
export function flightNumber(text: string): string | null {
  const m = /(?<![A-Z0-9])([A-Z][A-Z0-9]|[0-9][A-Z])\s?(\d{2,4})(?![\dA-Z])/.exec(text);
  return m ? `${m[1]} ${m[2]}` : null;
}
