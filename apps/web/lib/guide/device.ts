/**
 * The phone in the guide's drawn frame (docs/plans/guide-live-screens.md, 2.2):
 * one that never asks the reader for anything. Its place, its time zone, its
 * compass and its permissions are the story's, not the reader's, so a guide
 * page raises no prompt and reads nothing of the device. The app counts as
 * installed.
 *
 * Self-contained: the recorder sends it into the app's page as it is, so the
 * app is recorded on the same phone.
 */
export interface GuideDevice {
  /** Where the phone is; without one, it does not say. */
  place: { lat: number; lng: number } | null;
  /** Which way it faces, in degrees from north. */
  facing: number | null;
}

export function installDevice({ place, facing }: GuideDevice): void {
  const set = (on: object, name: string, value: unknown) =>
    Object.defineProperty(on, name, { configurable: true, value });

  // In Stockholm, as the trip: elsewhere the app adds "your time" to every hour.
  const Format = Intl.DateTimeFormat;
  function InStockholm(locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
    return new Format(locales, {
      ...options,
      timeZone: options?.timeZone ?? 'Europe/Stockholm',
    });
  }
  InStockholm.prototype = Format.prototype;
  InStockholm.supportedLocalesOf = Format.supportedLocalesOf.bind(Format);
  set(Intl, 'DateTimeFormat', InStockholm);

  const position = place && {
    timestamp: Date.now(),
    coords: {
      latitude: place.lat,
      longitude: place.lng,
      accuracy: 12,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
  };
  const locate = (ok: (p: unknown) => void, no?: (e: unknown) => void) => {
    setTimeout(() => {
      if (position) ok(position);
      else no?.({ code: 1, message: '', PERMISSION_DENIED: 1 });
    }, 0);
    return 1;
  };
  set(navigator, 'geolocation', {
    getCurrentPosition: (ok: (p: unknown) => void, no?: (e: unknown) => void) =>
      void locate(ok, no),
    watchPosition: locate,
    clearWatch: () => undefined,
  });
  // Installed, so nothing offers to install the app.
  set(navigator, 'standalone', true);
  set(navigator, 'permissions', undefined);
  set(navigator, 'share', undefined);
  set(navigator, 'vibrate', undefined);
  set(navigator, 'wakeLock', {
    request: () => Promise.resolve({ release: () => Promise.resolve(), addEventListener() {} }),
  });
  // Without a push service the app neither asks for notifications nor subscribes.
  delete (window as { PushManager?: unknown }).PushManager;

  if (facing !== null) {
    set(DeviceOrientationEvent, 'requestPermission', () => Promise.resolve('granted'));
    const listen = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, listener: unknown, options?: boolean) => {
      listen(type, listener as EventListener, options);
      if (!/^deviceorientation/.test(type)) return;
      // The compass eases towards each reading: it needs a few to settle.
      for (let i = 0; i < 40; i++)
        setTimeout(() => {
          const reading = { alpha: 360 - facing, beta: 40, gamma: 0, absolute: true };
          window.dispatchEvent(
            Object.assign(new Event(type), { ...reading, webkitCompassHeading: facing }),
          );
        }, 5 * i);
    }) as typeof window.addEventListener;
  }
}
