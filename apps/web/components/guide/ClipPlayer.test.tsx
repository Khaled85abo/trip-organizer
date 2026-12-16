import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClipPlayer } from './ClipPlayer';

const props = {
  mp4: '/guide/clips/en/swipe-days.mp4',
  webm: '/guide/clips/en/swipe-days.webm',
  poster: '/guide/clips/en/swipe-days-poster.webp',
  width: 780,
  height: 1688,
  label: 'A finger swipes from Friday to Saturday.',
  playLabel: 'Play the clip',
  pauseLabel: 'Pause the clip',
};

let reduced = false;
let onScreen: ((entries: { isIntersecting: boolean }[]) => void) | null = null;
const play = vi.fn(function (this: HTMLVideoElement) {
  Object.defineProperty(this, 'paused', { value: false, configurable: true });
  this.dispatchEvent(new Event('play'));
  return Promise.resolve();
});
const pause = vi.fn(function (this: HTMLVideoElement) {
  Object.defineProperty(this, 'paused', { value: true, configurable: true });
  this.dispatchEvent(new Event('pause'));
});

beforeEach(() => {
  reduced = false;
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: query.includes('reduce') && reduced,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        onScreen = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  play.mockClear();
  pause.mockClear();
});

describe('ClipPlayer', () => {
  it('is a muted, looping clip with its poster, both formats and a name', () => {
    const { container } = render(<ClipPlayer {...props} />);
    const video = container.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.getAttribute('poster')).toBe(props.poster);
    expect(video.getAttribute('aria-label')).toBe(props.label);
    expect([...video.querySelectorAll('source')].map((s) => s.getAttribute('type'))).toEqual([
      'video/webm',
      'video/mp4',
    ]);
  });

  it('plays only while it is on screen', () => {
    render(<ClipPlayer {...props} />);
    expect(play).not.toHaveBeenCalled();
    act(() => onScreen!([{ isIntersecting: true }]));
    expect(play).toHaveBeenCalledTimes(1);
    act(() => onScreen!([{ isIntersecting: false }]));
    expect(pause).toHaveBeenCalled();
  });

  it('can be paused, and stays paused when it comes back on screen', () => {
    render(<ClipPlayer {...props} />);
    act(() => onScreen!([{ isIntersecting: true }]));
    fireEvent.click(screen.getByRole('button', { name: 'Pause the clip' }));
    expect(screen.getByRole('button', { name: 'Play the clip' })).toBeTruthy();
    play.mockClear();
    act(() => onScreen!([{ isIntersecting: false }]));
    act(() => onScreen!([{ isIntersecting: true }]));
    expect(play).not.toHaveBeenCalled();
  });

  it('waits for a tap under reduced motion', () => {
    reduced = true;
    render(<ClipPlayer {...props} />);
    act(() => onScreen!([{ isIntersecting: true }]));
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Play the clip' }));
    expect(play).toHaveBeenCalledTimes(1);
  });
});
