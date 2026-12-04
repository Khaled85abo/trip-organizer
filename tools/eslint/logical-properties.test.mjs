import { RuleTester } from 'eslint';
import { describe, expect, it } from 'vitest';
import rule, { logicalReplacement } from './logical-properties.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

tester.run('logical-properties', rule, {
  valid: [
    { code: '<div className="ms-2 pe-4 start-0 text-start rounded-s-lg border-e" />' },
    { code: "const locale = 'pl-PL';" },
    { code: "const sentence = 'Turn left-handed mode on.';" },
    { code: "const variants = { primary: 'bg-primary text-on-primary' };" },
    { code: "cx('inset-x-0', 'mx-auto', 'px-4')" },
  ],
  invalid: [
    {
      code: '<div className="ml-2" />',
      errors: [{ message: "'ml-2' does not mirror in right-to-left languages. Use 'ms-2'." }],
    },
    { code: "const sizes = { md: 'min-h-11 pr-4 text-sm' };", errors: [{ message: /Use 'pe-4'/ }] },
    { code: 'const c = `md:hover:left-4 ${x}`;', errors: [{ message: /Use 'md:hover:start-4'/ }] },
    { code: "cx('text-right', '-mr-1')", errors: [{ message: /text-end/ }, { message: /-me-1/ }] },
    { code: '<p className="rounded-tl-xl border-l-2 float-left" />', errors: 3 },
  ],
});

describe('logicalReplacement', () => {
  it('keeps variants and the important marker', () => {
    expect(logicalReplacement('rtl:!pl-3')).toBe('rtl:!ps-3');
    expect(logicalReplacement('rounded-br')).toBe('rounded-ee');
    expect(logicalReplacement('scroll-ml-4')).toBe('scroll-ms-4');
  });

  it('leaves logical and axis classes alone', () => {
    for (const ok of [
      'ms-2',
      'px-4',
      'mx-auto',
      'inset-x-0',
      'text-center',
      'rounded-lg',
      'border',
    ]) {
      expect(logicalReplacement(ok)).toBeNull();
    }
  });
});
