import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { isReviewed, messagesLocale, type Locale } from '@trip-organizer/shared';
import { installIntlDefaults } from '@/lib/i18n/intlDefaults';
import { withEnglishSafetyTerms } from '@/lib/i18n/safetyTerms';
import { routing } from './routing';

// Dates and numbers follow the language table (Persian: Gregorian, Western digits).
installIntlDefaults();

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = (
    hasLocale(routing.locales, requested) ? requested : routing.defaultLocale
  ) as Locale;
  const own = (await import(`../messages/${messagesLocale(locale)}.json`)).default;
  // Allergens and diets keep the English beside them until a native speaker reviews the language.
  const english = (await import('../messages/en.json')).default;
  const messages = withEnglishSafetyTerms(own, english, isReviewed(locale));
  return { locale, messages, timeZone: 'Europe/Stockholm' };
});
