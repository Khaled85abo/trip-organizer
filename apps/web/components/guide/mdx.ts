import type { MDXComponents } from 'mdx/types';
import { Diagram } from './Diagrams';
import { Clip, GoodToKnow, Important, Screen, Spot, Ui } from './GuideBlocks';

/** The components a guide topic can use (content/guide/<locale>/…mdx). */
export const guideComponents: MDXComponents = {
  Screen,
  Spot,
  Clip,
  GoodToKnow,
  Important,
  Ui,
  Diagram,
} as unknown as MDXComponents;
