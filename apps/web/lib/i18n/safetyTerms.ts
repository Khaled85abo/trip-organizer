/**
 * The words a wrong translation could make dangerous: the allergens, how severe
 * a reaction is, and the diets a dish suits. Until a native speaker has
 * reviewed a language (`reviewed` in the language table), these words carry
 * the English beside them, "بادام‌زمینی (Peanuts)", so a member who reads both
 * can check what they choose and a guide can point at the English
 * (docs/plans/languages.md, 6.1).
 *
 * The English is isolated (FSI … PDI), so the brackets mirror correctly in
 * right-to-left text.
 */
export const safetyNamespaces = [['allergens', 'codes'], ['allergens', 'severity'], ['diets']];

type Tree = { [key: string]: string | Tree };

const isTree = (node: unknown): node is Tree => !!node && typeof node === 'object';

/** `tree` with the subtree at `path` replaced, copying only the nodes on the way. */
function replaceAt(
  tree: Tree,
  path: string[],
  fn: (node: Tree, english: Tree) => Tree,
  english: Tree,
): Tree {
  const [head, ...rest] = path;
  const node = tree[head!];
  const source = english[head!];
  if (!isTree(node) || !isTree(source)) return tree;
  return { ...tree, [head!]: rest.length ? replaceAt(node, rest, fn, source) : fn(node, source) };
}

function withEnglish(node: Tree, english: Tree): Tree {
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      const term = english[key];
      return typeof value === 'string' && typeof term === 'string' && value !== term
        ? [key, `${value} (\u2068${term}\u2069)`]
        : [key, value];
    }),
  );
}

/** `reviewed`: whether the language's safety wording has been reviewed (`isReviewed` in the shared package). */
export function withEnglishSafetyTerms<T>(messages: T, english: unknown, reviewed: boolean): T {
  if (reviewed || !isTree(messages) || !isTree(english)) return messages;
  let tree: Tree = messages;
  for (const path of safetyNamespaces) tree = replaceAt(tree, path, withEnglish, english);
  return tree as T;
}
