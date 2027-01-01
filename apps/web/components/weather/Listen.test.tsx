import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneState } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/ModuleArt';
import { useSoundscape } from '@/lib/soundscape/useSoundscape';
import en from '@/messages/en.json';
import { Listen, StopListening } from './Listen';

vi.mock('@/i18n/navigation', () => ({}));
const sound = vi.hoisted(() => ({
  start: vi.fn(),
  set: vi.fn(),
  stop: vi.fn(async () => undefined),
}));
vi.mock('@/lib/soundscape/engine', () => ({
  startSoundscape: (_: unknown, mix: unknown) => {
    sound.start(mix);
    return { set: sound.set, stop: sound.stop };
  },
}));
const close = vi.fn(async () => undefined);

const summer = {
  condition: 'clear',
  light: 'day',
  glow: false,
  season: 'summer',
  intensity: null,
  windMs: 3,
  tempC: 20,
} as SceneState;
function Header({ state = summer, art = 'ferry' }: { state?: SceneState; art?: ArtKind }) {
  const control = useSoundscape(state, art);
  return (
    <>
      <StopListening sound={control} />
      <Listen sound={control} />
    </>
  );
}
const ui = (props: Parameters<typeof Header>[0] = {}) => (
  <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    <Header {...props} />
  </NextIntlClientProvider>
);
const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'AudioContext',
    class {
      resume = async () => undefined;
      close = close;
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('listening to the place', () => {
  it('is silent until it is tapped, and says in words what is heard', () => {
    render(ui());
    expect(screen.getByText('Waves, Gulls')).toBeTruthy();
    expect(sound.start).not.toHaveBeenCalled();
    expect(button('Stop the sound of the place')).toBeNull();
    fireEvent.click(button('Play')!);
    expect(Object.keys(sound.start.mock.calls[0]![0] as object)).toEqual(['waves', 'gulls']);
    fireEvent.click(button('Stop the sound of the place')!);
    expect(sound.stop).toHaveBeenCalledTimes(1);
    expect(button('Play')).toBeTruthy();
  });

  it('follows the step and its weather, or a place chosen instead', () => {
    const { rerender } = render(ui());
    fireEvent.click(button('Play')!);
    sound.set.mockClear();
    rerender(ui({ state: { ...summer, condition: 'rain', intensity: 'heavy' } }));
    expect(sound.set).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Rain, Waves')).toBeTruthy();
    rerender(ui({ art: 'hiking' }));
    expect(screen.getByText('Birds, Leaves')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Town' }));
    expect(screen.getByText('A town’s murmur')).toBeTruthy();
    // It plays on: nothing starts over.
    expect(sound.start).toHaveBeenCalledTimes(1);
  });

  it('ends when My trip is left, when the app is no longer in front, and by itself', () => {
    const { unmount } = render(ui());
    fireEvent.click(button('Play')!);
    unmount();
    expect(sound.stop).toHaveBeenCalledTimes(1);

    render(ui());
    fireEvent.click(button('Play')!);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(sound.stop).toHaveBeenCalledTimes(2);
    hidden.mockRestore();

    fireEvent.click(button('Play')!);
    act(() => void vi.advanceTimersByTime(20 * 60_000));
    expect(sound.stop).toHaveBeenCalledTimes(3);
    expect(button('Play')).toBeTruthy();
  });

  it('is not offered by a phone that cannot make sounds', () => {
    vi.unstubAllGlobals();
    render(ui());
    expect(button('Play')).toBeNull();
  });
});
