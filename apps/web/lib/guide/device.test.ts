import { afterEach, describe, expect, it, vi } from 'vitest';
import { installDevice } from './device';

describe('the phone in the guide’s frame', () => {
  const { DateTimeFormat } = Intl;
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Object.defineProperty(Intl, 'DateTimeFormat', { value: DateTimeFormat });
  });

  it('is where the story is, and never asks the reader', async () => {
    installDevice({ place: { lat: 59.28, lng: 18.9 }, facing: null });
    const here = await new Promise<GeolocationPosition>((ok, no) =>
      navigator.geolocation.getCurrentPosition(ok, no),
    );
    expect(here.coords.latitude).toBe(59.28);
    // Nothing to install, no push service to subscribe with, nothing to share to.
    expect((navigator as Navigator & { standalone?: boolean }).standalone).toBe(true);
    expect('PushManager' in window).toBe(false);
    expect(navigator.share).toBeUndefined();
  });

  it('does not say where it is when the story does not', async () => {
    installDevice({ place: null, facing: null });
    const no = await new Promise<GeolocationPositionError>((resolve) =>
      navigator.geolocation.watchPosition(() => undefined, resolve),
    );
    expect(no.code).toBe(no.PERMISSION_DENIED);
  });

  it('keeps Stockholm’s time, unless another is asked for', () => {
    installDevice({ place: null, facing: null });
    const zone = (options?: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('en', options).resolvedOptions().timeZone;
    expect(zone()).toBe('Europe/Stockholm');
    expect(zone({ hour: 'numeric' })).toBe('Europe/Stockholm');
    expect(zone({ timeZone: 'Asia/Tehran' })).toBe('Asia/Tehran');
  });

  it('faces the way the story says, in every browser’s own terms', () => {
    // The readings go on for a moment: with the real clock, some would come after the test's window has gone.
    vi.useFakeTimers();
    vi.stubGlobal('DeviceOrientationEvent', class {});
    installDevice({ place: null, facing: 45 });
    const heard = vi.fn();
    window.addEventListener('deviceorientation', heard);
    vi.runAllTimers();
    expect(heard.mock.lastCall![0]).toMatchObject({
      alpha: 315,
      webkitCompassHeading: 45,
      absolute: true,
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
