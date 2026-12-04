import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { messagesLocale, type Locale } from '@trip-organizer/shared';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = (
    hasLocale(routing.locales, requested) ? requested : routing.defaultLocale
  ) as Locale;
  const messages = (await import(`../messages/${messagesLocale(locale)}.json`)).default;
  return { locale, messages, timeZone: 'Europe/Stockholm' };
});
