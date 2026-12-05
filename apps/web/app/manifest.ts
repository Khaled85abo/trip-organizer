import type { MetadataRoute } from 'next';
import { PRODUCT_NAME } from '@trip-organizer/shared';

/**
 * The installed app (docs/06-architecture.md#offline--pwa): it opens full
 * screen on the trip list, in the member's language (the root redirects by
 * the language cookie or the browser's). Icons: `npm run icons:build`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: PRODUCT_NAME,
    short_name: PRODUCT_NAME,
    description: 'One living place for your group trip.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F0F3FB',
    theme_color: '#D7E0FA',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
