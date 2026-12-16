/**
 * The guide's chapters (content/guide/<locale>/…mdx): the text as a component,
 * and its title and tagline as `meta`.
 */
declare module '*.mdx' {
  import type { ComponentType } from 'react';
  import type { MDXComponents } from 'mdx/types';

  export const meta: { title: string; tagline: string };
  const MDXContent: ComponentType<{ components?: MDXComponents }>;
  export default MDXContent;
}
