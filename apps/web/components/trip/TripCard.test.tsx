import { fireEvent, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '@/messages/en.json';
import type { FileUrl } from '@/lib/files/urls';
import type { TripSummary } from '@/lib/parse/trips';

/** The signed files the card can ask for, by class and object id. */
const files: Record<string, Record<string, FileUrl[]>> = {
  Trip: {
    withCover: [{ url: 'https://files.test/cover.webp', contentType: 'image/webp', size: 1 }],
  },
  SceneSet: {
    damascus: [
      { url: 'https://files.test/rain.webp', slot: 'rain-day-green', contentType: '', size: 1 },
      { url: 'https://files.test/summer.webp', slot: 'clear-day-summer', contentType: '', size: 1 },
    ],
    nightOnly: [
      { url: 'https://files.test/night.webp', slot: 'clear-night-green', contentType: '', size: 1 },
    ],
  },
};
const asked: string[] = [];
vi.mock('@/lib/files/urls', () => ({
  useFileUrls: (className: string, id: string | null | undefined) => {
    if (id) asked.push(`${className}:${id}`);
    return { data: id ? (files[className]?.[id] ?? []) : undefined };
  },
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));

const { TripCard, cardPlate } = await import('./TripCard');

const trip = (extra: Partial<TripSummary>): TripSummary => ({
  id: 'trip1',
  title: { default: 'Old Damascus days' },
  startDate: '2026-12-16T21:00:00.000Z',
  endDate: '2026-12-29T21:00:00.000Z',
  timeZone: 'Asia/Damascus',
  themeId: 'archipelago',
  mode: 'auto',
  status: 'live',
  role: 'member',
  ...extra,
});

const picture = (summary: TripSummary) => {
  const { container } = render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Damascus">
      <TripCard trip={summary} />
    </NextIntlClientProvider>,
  );
  return { img: container.querySelector('img'), container };
};

describe('TripCard picture', () => {
  it('keeps the theme scenery, asking for nothing, when the trip has no picture', () => {
    asked.length = 0;
    expect(picture(trip({})).img).toBeNull();
    expect(asked).toEqual([]);
  });

  it('shows the city’s fine-day plate, framed on its skyline, faded in once loaded', () => {
    const img = picture(trip({ sceneSetId: 'damascus' })).img!;
    expect(img.getAttribute('src')).toBe('https://files.test/summer.webp');
    expect(img.style.objectPosition).toBe('50% 16%');
    expect(img.className).toContain('opacity-0');
    fireEvent.load(img);
    expect(img.className).toContain('opacity-100');
  });

  it('prefers the organizer’s cover photo, framed on its middle', () => {
    const img = picture(trip({ id: 'withCover', cover: true, sceneSetId: 'damascus' })).img!;
    expect(img.getAttribute('src')).toBe('https://files.test/cover.webp');
    expect(img.style.objectPosition).toBe('');
  });

  it('falls back to the plate when the cover fails, and to the scenery when that fails too', () => {
    const { img, container } = picture(
      trip({ id: 'withCover', cover: true, sceneSetId: 'damascus' }),
    );
    fireEvent.error(img!);
    const plate = container.querySelector('img')!;
    expect(plate.getAttribute('src')).toBe('https://files.test/summer.webp');
    fireEvent.error(plate);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('cardPlate', () => {
  it('takes a fine day in the order summer, spring, autumn, winter', () => {
    const plate = (slot: string) => ({ url: slot, slot, contentType: '', size: 1 });
    expect(cardPlate([plate('clear-day-winter'), plate('bright-day-spring')])?.slot).toBe(
      'bright-day-spring',
    );
    expect(cardPlate([plate('clear-day-winter')])?.slot).toBe('clear-day-winter');
  });

  it('takes any plate a set has when it has no fine day, and none from an empty set', () => {
    expect(cardPlate(files.SceneSet!.nightOnly)?.slot).toBe('clear-night-green');
    expect(cardPlate([])).toBeUndefined();
    expect(cardPlate(undefined)).toBeUndefined();
  });
});
