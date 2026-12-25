import { installIntlDefaults } from '@/lib/i18n/intlDefaults';

// Runs before React hydrates: dates and numbers follow the language table
// (Persian: Gregorian calendar, Western digits), as they do on the server.
installIntlDefaults();
