import type { Decorator, Preview } from '@storybook/nextjs-vite';
import { NextIntlClientProvider } from 'next-intl';
import { useEffect } from 'react';
import {
  languages,
  localeDirection,
  messagesLocale,
  productionLocales,
  type Language,
  type Mode,
  type ThemeId,
} from '@trip-organizer/shared';
import { AppearanceProvider } from '../lib/appearance/AppearanceProvider';
import { installIntlDefaults } from '../lib/i18n/intlDefaults';
import { MotionProvider } from '../lib/motion/MotionProvider';
import { fontVariables } from '../lib/theme/fonts';
import { ThemeProvider } from '../lib/theme/ThemeContext';
import ar from '../messages/ar.json';
import de from '../messages/de.json';
import en from '../messages/en.json';
import es from '../messages/es.json';
import fa from '../messages/fa.json';
import fi from '../messages/fi.json';
import fr from '../messages/fr.json';
import ru from '../messages/ru.json';
import sv from '../messages/sv.json';
import tr from '../messages/tr.json';
import '../styles/globals.css';

// Persian formats with Gregorian dates and Western digits, as in the app.
installIntlDefaults();

/**
 * Every story renders in any theme × light/dark × LTR/RTL × motion, from the
 * toolbar or the URL (`&globals=theme:archipelago;mode:dark;direction:rtl`).
 * Visual regression and axe run across these combinations.
 */
interface Globals {
  theme: ThemeId;
  mode: Mode;
  direction: 'ltr' | 'rtl';
  motion: 'full' | 'reduce';
  locale: Language;
}

/** Applies the toolbar globals to the document, so portals and fonts follow them too. */
function DocumentGlobals({ globals, locale }: { globals: Globals; locale: string }) {
  const { theme, mode, direction, motion } = globals;
  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = localeDirection(locale) === 'rtl' ? 'rtl' : direction;
    html.dataset.theme = theme;
    html.dataset.mode = mode;
    html.dataset.motion = motion === 'reduce' ? 'reduce' : 'system';
    html.className = fontVariables;
  }, [theme, mode, direction, motion, locale]);
  return null;
}

const withTheme: Decorator = (Story, context) => {
  const globals = context.globals as Globals;
  const { theme, mode, direction, motion, locale } = globals;
  // Arabic and Persian are right to left on their own; RTL with a left-to-right language
  // renders the pseudo-RTL locale: English text, right-to-left layout.
  const effectiveLocale =
    localeDirection(locale) === 'rtl' ? locale : direction === 'rtl' ? 'en-XB' : locale;
  const messages = { en, sv, ar, fi, fa, fr, de, tr, es, ru }[messagesLocale(effectiveLocale)];

  return (
    <NextIntlClientProvider
      locale={effectiveLocale}
      messages={messages}
      timeZone="Europe/Stockholm"
    >
      <DocumentGlobals globals={globals} locale={effectiveLocale} />
      <AppearanceProvider
        initialMode={mode}
        initialMotion={motion === 'reduce' ? 'reduce' : 'system'}
      >
        <ThemeProvider themeId={theme}>
          <MotionProvider>
            <div
              data-theme={theme}
              data-mode={mode}
              dir={direction}
              className="min-h-dvh bg-background p-6 text-text"
            >
              <Story />
            </div>
          </MotionProvider>
        </ThemeProvider>
      </AppearanceProvider>
    </NextIntlClientProvider>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
    a11y: { test: 'error' },
    controls: { expanded: true },
  },
  initialGlobals: {
    theme: 'archipelago',
    mode: 'light',
    direction: 'ltr',
    motion: 'full',
    locale: 'en',
  },
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        items: [
          { value: 'home', title: 'Home' },
          { value: 'archipelago', title: '⛵ Archipelago' },
          { value: 'winter-aurora', title: '🌌 Winter Aurora' },
        ],
        dynamicTitle: true,
      },
    },
    mode: {
      description: 'Light or dark',
      toolbar: {
        title: 'Mode',
        icon: 'contrast',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
    direction: {
      description: 'Text direction',
      toolbar: {
        title: 'Direction',
        icon: 'transfer',
        items: [
          { value: 'ltr', title: 'LTR' },
          { value: 'rtl', title: 'RTL (pseudo)' },
        ],
        dynamicTitle: true,
      },
    },
    motion: {
      description: 'Motion',
      toolbar: {
        title: 'Motion',
        icon: 'lightning',
        items: [
          { value: 'full', title: 'Full motion' },
          { value: 'reduce', title: 'Reduced motion' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: 'Language',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: productionLocales.map((l) => ({ value: l, title: languages[l].name })),
        dynamicTitle: true,
      },
    },
  },
};

export default preview;
