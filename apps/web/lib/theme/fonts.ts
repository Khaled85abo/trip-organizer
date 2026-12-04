import {
  DM_Sans,
  DM_Serif_Display,
  IBM_Plex_Sans_Arabic,
  Inter,
  Readex_Pro,
  Space_Grotesk,
} from 'next/font/google';

/**
 * Self-hosted theme fonts (next/font). Each exposes the CSS variable the theme
 * CSS expects (`fontVariableName` in @trip-organizer/shared). A browser only
 * downloads a font file when an element uses it, so a trip downloads the
 * fonts of its own theme. Only Home's font is preloaded.
 */
const inter = Inter({ subsets: ['latin'], variable: '--ff-inter', display: 'swap' });
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--ff-dm-sans',
  display: 'swap',
  preload: false,
});
const dmSerifDisplay = DM_Serif_Display({
  subsets: ['latin'],
  weight: '400',
  variable: '--ff-dm-serif-display',
  display: 'swap',
  preload: false,
});
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--ff-space-grotesk',
  display: 'swap',
  preload: false,
});
const readexPro = Readex_Pro({
  subsets: ['arabic', 'latin'],
  variable: '--ff-readex-pro',
  display: 'swap',
  preload: false,
});
const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--ff-ibm-plex-sans-arabic',
  display: 'swap',
  preload: false,
});

export const fontVariables = [
  inter,
  dmSans,
  dmSerifDisplay,
  spaceGrotesk,
  readexPro,
  ibmPlexSansArabic,
]
  .map((f) => f.variable)
  .join(' ');
