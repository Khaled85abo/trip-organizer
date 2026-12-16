import type { MDXComponents } from 'mdx/types';

/**
 * Required by @next/mdx in the App Router. The guide passes its own components
 * to each chapter (components/guide/mdx.ts), so nothing is added globally.
 */
export function useMDXComponents(): MDXComponents {
  return {};
}
