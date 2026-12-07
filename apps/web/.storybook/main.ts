import { resolve } from 'node:path';
import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  stories: ['../components/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y'],
  // public/ (the feature icons in public/app-icons, among others), served as the app serves it.
  staticDirs: ['../public'],
  framework: { name: '@storybook/nextjs-vite', options: {} },
  core: { disableTelemetry: true },
  viteFinal: async (vite) => {
    vite.resolve ??= {};
    vite.resolve.alias = { ...(vite.resolve.alias ?? {}), '@': resolve(import.meta.dirname, '..') };
    return vite;
  },
};

export default config;
