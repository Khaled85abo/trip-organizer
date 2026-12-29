/**
 * The guide's topics (content/guide/<locale>/…mdx): the text as a component,
 * and its title and summary as `meta`.
 */
declare module '*.mdx' {
  import type { ComponentType } from 'react';
  import type { MDXComponents } from 'mdx/types';

  export const meta: { title: string; summary: string };
  const MDXContent: ComponentType<{ components?: MDXComponents }>;
  export default MDXContent;
}
