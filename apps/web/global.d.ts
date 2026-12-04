import type messages from './messages/en.json';

/** Message keys are type-checked against the English catalogue (next-intl AppConfig). */
declare module 'next-intl' {
  interface AppConfig {
    Messages: typeof messages;
  }
}
