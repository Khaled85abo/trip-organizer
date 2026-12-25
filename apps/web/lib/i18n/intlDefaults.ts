import { formattingLocale } from '@trip-organizer/shared';

/**
 * Persian, in this app, means Gregorian dates and Western digits
 * (docs/plans/languages.md, 3). CLDR's defaults for `fa` are the Persian solar
 * calendar and Persian digits, so 11 June 2027 would read "۲۱ خرداد ۱۴۰۶", which
 * matches no ticket or timetable. next-intl formats every date, number and
 * message with the route's locale and has no setting for default options, so
 * the `Intl` formatters map a bare language code to the language table's
 * `intl` locale when that carries Unicode extensions (`fa` becomes
 * `fa-u-ca-gregory-nu-latn`). Every other locale passes through unchanged.
 *
 * Installed once per runtime: by i18n/request.ts on the server and by
 * instrumentation-client.ts in the browser, before React renders.
 */
const INSTALLED = Symbol.for('trip-organizer.intl-defaults');

const formatters = ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat'] as const;

export function mapLocales(locales: unknown): unknown {
  if (typeof locales === 'string') return formattingLocale(locales);
  if (Array.isArray(locales))
    return locales.map((l: unknown) => (typeof l === 'string' ? formattingLocale(l) : l));
  return locales;
}

export function installIntlDefaults(): void {
  for (const name of formatters) {
    const original = Intl[name] as unknown as ((...args: unknown[]) => object) & {
      [INSTALLED]?: true;
    };
    if (original[INSTALLED]) continue;
    const mapped = new Proxy(original, {
      construct: (target, [locales, ...rest]: unknown[], newTarget) =>
        Reflect.construct(target, [mapLocales(locales), ...rest], newTarget) as object,
      apply: (target, self, [locales, ...rest]: unknown[]) =>
        Reflect.apply(target, self, [mapLocales(locales), ...rest]) as unknown,
      get: (target, key, receiver) =>
        key === INSTALLED ? true : (Reflect.get(target, key, receiver) as unknown),
    });
    Object.defineProperty(Intl, name, { value: mapped, writable: true, configurable: true });
  }
}
