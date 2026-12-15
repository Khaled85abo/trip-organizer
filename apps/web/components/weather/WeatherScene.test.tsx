import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseWeatherOverride } from '@/lib/weather/override';
import { WeatherGlass, WeatherScene } from './WeatherScene';

const rain = parseWeatherOverride({ weather: 'rain', season: 'autumn', temp: '12' })!;
const night = parseWeatherOverride({ weather: 'clear', light: 'night', season: 'autumn' })!;

const layers = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.weather-layer')].map((l) => ({
    kind: l.dataset.kind,
    weather: l.dataset.weather,
    light: l.dataset.light,
    plate: l.dataset.plate,
    src: l.querySelector('img')?.getAttribute('src') ?? null,
  }));

describe('the weather scene', () => {
  it('shows the plate for the state, with the season’s branch, hidden from assistive tech', () => {
    const { container } = render(<WeatherScene state={rain} plateSrc="/rain.webp" />);
    const scene = container.querySelector('.weather-scene')!;
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(layers(container)).toEqual([
      { kind: 'plate', weather: 'rain', light: 'day', plate: 'rain-day-green', src: '/rain.webp' },
    ]);
    expect(container.querySelector('svg[data-season="autumn"]')).not.toBeNull();
  });

  it('grades the cover photo, or the sky, when the set has no plate', () => {
    const cover = render(<WeatherScene state={night} plateSrc={null} coverSrc="/cover.webp" />);
    expect(layers(cover.container)[0]).toMatchObject({
      kind: 'cover',
      light: 'night',
      src: '/cover.webp',
    });
    const sky = render(<WeatherScene state={night} plateSrc={null} />);
    expect(layers(sky.container)[0]).toMatchObject({ kind: 'sky', src: null });
  });

  it('crossfades to a new state, then lets the old one go', async () => {
    const { container, rerender } = render(<WeatherScene state={rain} plateSrc="/rain.webp" />);
    rerender(<WeatherScene state={night} plateSrc="/night.webp" />);
    await waitFor(() =>
      expect(layers(container).map((l) => l.src)).toEqual(['/rain.webp', '/night.webp']),
    );
    await waitFor(() => expect(layers(container).map((l) => l.src)).toEqual(['/night.webp']), {
      timeout: 2000,
    });
  });

  it('keeps the picture when only the temperature changes', async () => {
    const { container, rerender } = render(<WeatherScene state={rain} plateSrc="/rain.webp" />);
    rerender(<WeatherScene state={{ ...rain, tempC: 14 }} plateSrc="/rain.webp" />);
    await new Promise((r) => setTimeout(r, 50));
    expect(layers(container)).toHaveLength(1);
  });

  it('tints the glass inside it without adding a box', () => {
    const { container } = render(
      <WeatherGlass state={night}>
        <p>Card</p>
      </WeatherGlass>,
    );
    const tint = container.querySelector<HTMLElement>('.weather-tint')!;
    expect(tint.dataset).toMatchObject({ weather: 'clear', light: 'night' });
    expect(tint.closest('.weather-scope')).not.toBeNull();
    expect(
      render(
        <WeatherGlass state={null}>
          <p>Card</p>
        </WeatherGlass>,
      ).container.innerHTML,
    ).toBe('<p>Card</p>');
  });
});
