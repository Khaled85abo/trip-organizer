import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { MDXComponents } from 'mdx/types';
import type { GuideModule } from '@/content/guide';

/** A heading of a topic, with the id its link goes to: the same in every language. */
export interface GuideHeading {
  id: string;
  text: string;
}

type Props = { children?: ReactNode; k?: string; alt?: string };

/**
 * Runs a topic's MDX and gives its headings ids (`#section-2`), so "On this
 * page" and the search can link to them. The words are read from the same
 * tree, so nothing has to be written twice.
 */
export function readTopic(module: GuideModule, components: MDXComponents) {
  // Compiled MDX is a plain function that returns its elements.
  const run = module.default as (props: { components?: MDXComponents }) => ReactElement<Props>;
  const tree = run({ components });
  const headings: GuideHeading[] = [];
  const body = Children.map(tree.props.children, (child) => {
    if (!isValidElement<Props & { id?: string }>(child) || child.type !== 'h2') return child;
    const heading = { id: `section-${headings.length + 1}`, text: textOf(child) };
    headings.push(heading);
    return cloneElement(child, { id: heading.id });
  });
  return { headings, body };
}

/** The words of an element; a label (`<Ui k>`) through `label`, without it left out. */
export function textOf(node: ReactNode, label?: (key: string) => string): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map((child) => textOf(child, label)).join('');
  if (!isValidElement<Props>(node)) return '';
  if (node.props.k) return label?.(node.props.k) ?? '';
  // Blocks end a word: "…on the ferry" + "Open…" are two.
  return `${textOf(node.props.children, label)}${typeof node.type === 'string' ? '' : ' '}`;
}
