import {
  IBM_Plex_Sans_Arabic,
  Inter,
  Manrope,
  Plus_Jakarta_Sans,
  Readex_Pro,
  Space_Grotesk,
} from 'next/font/google';

/**
 * Self-hosted theme fonts (next/font). Each exposes the CSS variable the theme
 * CSS expects (`fontVariableName` in @trip-organizer/shared). A browser only
 * downloads a font file when an element uses it, so a trip downloads the
 * fonts of its own theme. Only Home's font is preloaded.
 */
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--ff-plus-jakarta-sans',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  variable: '--ff-inter',
  display: 'swap',
  preload: false,
});
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin', 'latin-ext'],
  variable: '--ff-space-grotesk',
  display: 'swap',
  preload: false,
});
// The Cyrillic pair of the themes whose Latin font lacks those letters (Russian).
const manrope = Manrope({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  variable: '--ff-manrope',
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
  plusJakartaSans,
  inter,
  spaceGrotesk,
  manrope,
  readexPro,
  ibmPlexSansArabic,
]
  .map((f) => f.variable)
  .join(' ');
