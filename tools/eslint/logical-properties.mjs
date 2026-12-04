/**
 * ESLint rule: Tailwind classes must use logical properties, so layouts mirror
 * correctly in right-to-left languages (ADR-0005, docs/05-design-system.md).
 *
 * Checks every string that looks like a class list (lowercase class tokens
 * only), wherever it appears: className attributes, cx() calls, and variant
 * maps alike. Locale codes such as "pl-PL" and sentences are not class lists.
 */

/** [pattern, replacement] applied to the class with its variants removed. */
const RULES = [
  [/^(-?)m([lr])-/, (m, neg, side) => `${neg}m${side === 'l' ? 's' : 'e'}-`],
  [/^p([lr])-/, (m, side) => `p${side === 'l' ? 's' : 'e'}-`],
  [/^scroll-([mp])([lr])-/, (m, kind, side) => `scroll-${kind}${side === 'l' ? 's' : 'e'}-`],
  [/^(-?)(left|right)-/, (m, neg, side) => `${neg}${side === 'left' ? 'start' : 'end'}-`],
  [/^text-(left|right)$/, (m, side) => `text-${side === 'left' ? 'start' : 'end'}`],
  [/^float-(left|right)$/, (m, side) => `float-${side === 'left' ? 'start' : 'end'}`],
  [/^clear-(left|right)$/, (m, side) => `clear-${side === 'left' ? 'start' : 'end'}`],
  [/^rounded-([lr])(?=-|$)/, (m, side) => `rounded-${side === 'l' ? 's' : 'e'}`],
  [
    /^rounded-([tb])([lr])(?=-|$)/,
    (m, v, h) => `rounded-${v === 't' ? 's' : 'e'}${h === 'l' ? 's' : 'e'}`,
  ],
  [/^border-([lr])(?=-|$)/, (m, side) => `border-${side === 'l' ? 's' : 'e'}`],
];

const CLASS_LIST = /^[!\-a-z0-9:[\]/.%()#_,=&>*@+ \t\n]+$/;

/** Returns the logical replacement for a physical class, or null. */
export function logicalReplacement(token) {
  const cut = token.lastIndexOf(':');
  const variants = cut >= 0 ? token.slice(0, cut + 1) : '';
  let base = cut >= 0 ? token.slice(cut + 1) : token;
  const important = base.startsWith('!') ? '!' : '';
  base = base.replace(/^!/, '');
  for (const [pattern, replace] of RULES) {
    if (pattern.test(base)) return `${variants}${important}${base.replace(pattern, replace)}`;
  }
  return null;
}

function check(context, node, text) {
  if (!text || !CLASS_LIST.test(text) || !/[a-z]-/.test(text)) return;
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const fix = logicalReplacement(token);
    if (fix) context.report({ node, messageId: 'physical', data: { token, fix } });
  }
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Use logical Tailwind classes (ms/me, ps/pe, start/end) so layouts mirror in RTL.',
    },
    schema: [],
    messages: {
      physical: "'{{token}}' does not mirror in right-to-left languages. Use '{{fix}}'.",
    },
  },
  create(context) {
    return {
      Literal(node) {
        if (typeof node.value === 'string') check(context, node, node.value);
      },
      TemplateElement(node) {
        check(context, node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};
