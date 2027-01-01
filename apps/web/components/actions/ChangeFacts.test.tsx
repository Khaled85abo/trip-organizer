import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StepFacts } from '@trip-organizer/shared';
import en from '../../messages/en.json';
import { ChangeFacts } from './ChangeFacts';

const show = (was: StepFacts, now: StepFacts) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Stockholm">
      <ChangeFacts was={was} now={now} timeZone="Europe/Stockholm" />
    </NextIntlClientProvider>,
  )
    .replace(/<svg.*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const bus: StepFacts = { startAt: '2027-06-18T06:00:00Z', from: 'Hotel' };

describe('what a change says', () => {
  it('names the time alone on the same day, and the day when it moves', () => {
    expect(show(bus, { ...bus, startAt: '2027-06-18T05:00:00Z' })).toBe(
      'Time: Was: 8:00 AM Now: 7:00 AM',
    );
    expect(show(bus, { ...bus, startAt: '2027-06-19T05:00:00Z' })).toBe(
      'Time: Was: Fri, Jun 18, 8:00 AM Now: Sat, Jun 19, 7:00 AM',
    );
  });

  it('names a pickup that is gone, and a pin that moved under the same name', () => {
    expect(show(bus, { startAt: bus.startAt })).toBe('Pickup: Was: Hotel Now: No place yet');
    const pier = { ...bus, place: 'Pier', geo: { lat: 59.3, lng: 18 } };
    expect(show(pier, { ...pier, geo: { lat: 59.4, lng: 18 } })).toBe(
      'Place: Pier The place on the map has moved.',
    );
  });

  it('says only that it is cancelled', () => {
    expect(show(bus, { ...bus, cancelled: true })).toBe('This is cancelled.');
  });
});
