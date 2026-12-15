import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { WeatherHour } from '@trip-organizer/shared';
import en from '@/messages/en.json';
import sv from '@/messages/sv.json';
import { parseWeatherOverride } from '@/lib/weather/override';
import type { StepWeather } from '@/lib/weather/stepWeather';
import { WeatherBadge, WeatherPill } from './WeatherBadge';

const tz = 'Europe/Stockholm';
const hour = (at: string, over: Partial<WeatherHour> = {}): WeatherHour => ({
  at,
  tempC: -2.4,
  condition: 'snow',
  intensity: 'moderate',
  isDay: true,
  windMs: 4,
  gustMs: 7,
  precipMm: 0.4,
  precipChance: 60,
  source: 'forecast',
  ...over,
});

function weatherFor(over: Partial<WeatherHour> = {}): StepWeather {
  const hours = ['10', '11', '12'].map((h) => hour(`2027-01-20T${h}:00:00.000Z`, over));
  return {
    state: {
      ...parseWeatherOverride({ weather: 'snow', season: 'winter' })!,
      tempC: hours[1]!.tempC,
      source: hours[1]!.source,
    },
    hour: hours[1]!,
    day: {
      date: '2027-01-20',
      sunrise: '2027-01-20T07:30:00.000Z',
      sunset: '2027-01-20T14:40:00.000Z',
      hours,
    },
    at: new Date('2027-01-20T11:30:00.000Z'),
    place: { lat: 59.33, lng: 18.05 },
  };
}

const inLocale = (locale: 'en' | 'sv', ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : sv} timeZone={tz}>
      {ui}
    </NextIntlClientProvider>,
  );

const badgeFor = (w: StepWeather) => (
  <WeatherBadge state={w.state} weather={w} step={null} placeName="Skansen" timeZone={tz} />
);

describe('the weather badge', () => {
  it('names the whole state, and opens the day hour by hour', () => {
    inLocale('en', badgeFor(weatherFor()));
    fireEvent.click(
      screen.getByRole('button', {
        name: "Weather at Skansen at 12:30 PM: Snowy, -2°C. Show the day's forecast",
      }),
    );
    const dialog = screen.getByRole('dialog').textContent;
    expect(dialog).toContain('Skansen, Wednesday, January 20');
    expect(dialog).toContain('Sunrise 8:30 AM');
    expect(dialog).toContain('Weather data by Open-Meteo.com');
    const current = screen
      .getAllByRole('row')
      .find((r) => r.getAttribute('aria-current') === 'time');
    expect(current?.textContent).toContain('12:00 PM');
  });

  it('writes a true minus sign and the space Swedish puts before °C', () => {
    inLocale('sv', badgeFor(weatherFor()));
    const badge = screen.getByRole('button');
    expect(badge.textContent).toContain('−2 °C');
    expect(badge.getAttribute('aria-label')).toBe(
      'Vädret vid Skansen klockan 12:30: Snö, −2 °C. Visa dagens prognos',
    );
  });

  it('marks typical weather with ≈ and says it is typical', () => {
    inLocale('en', badgeFor(weatherFor({ source: 'typical', tempC: 3.6 })));
    const badge = screen.getByRole('button');
    expect(badge.textContent).toContain('≈4°C');
    expect(badge.getAttribute('aria-label')).toMatch(/^Typical weather at Skansen/);
    fireEvent.click(badge);
    expect(screen.getByRole('dialog').textContent).toContain(
      'Typical for January 20 here, from ten years of records',
    );
  });

  it('shows −0.3 °C as 0 °C, and waits quietly while the weather loads', () => {
    const w = weatherFor({ tempC: -0.3 });
    inLocale('en', <WeatherPill weather={{ ...w, state: { ...w.state, tempC: -0.3 } }} />);
    expect(screen.getByText('0°C')).toBeTruthy();
    inLocale(
      'en',
      <WeatherBadge state={null} weather={null} step={null} placeName="" timeZone={tz} />,
    );
    expect(screen.getByRole('status', { name: 'Loading the weather' })).toBeTruthy();
  });
});
