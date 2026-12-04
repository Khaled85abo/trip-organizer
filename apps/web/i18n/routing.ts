import { defineRouting } from 'next-intl/routing';
import { defaultLocale, productionLocales, pseudoLocales } from '@trip-organizer/shared';
import { pseudoLocalesEnabled } from '@/lib/env';

export const locales = pseudoLocalesEnabled
  ? [...productionLocales, ...pseudoLocales]
  : [...productionLocales];

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
});
