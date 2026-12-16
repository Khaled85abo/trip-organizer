import type { MDXComponents } from 'mdx/types';
import { Diagram } from './Diagrams';
import { Clip, GoodToKnow, Screen, Spot, Ui, YourTurn } from './GuideBlocks';

/** The components a guide chapter can use (content/guide/<locale>/…mdx). */
export const guideComponents: MDXComponents = {
  Screen,
  Spot,
  Clip,
  YourTurn,
  GoodToKnow,
  Ui,
  Diagram,
} as unknown as MDXComponents;
