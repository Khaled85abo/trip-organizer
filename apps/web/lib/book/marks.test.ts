import { describe, expect, it } from 'vitest';
import { mergeMarks, numbers } from './marks';

it('writes neighbouring numbers as a run, each once', () => {
  expect(numbers([1, 1, 2, 3, 5])).toBe('1–3 · 5');
  expect(numbers([4])).toBe('4');
});

describe('marks on a map picture', () => {
  const size = { width: 400, height: 200 };

  it('stand where the stops are, whatever the size it is shown at', () => {
    expect(mergeMarks([{ n: 1, x: 100, y: 50 }], size)).toEqual([{ label: '1', x: 25, y: 25 }]);
  });

  it('become one where stops share a place', () => {
    const marks = mergeMarks(
      [
        { n: 1, x: 100, y: 50 },
        { n: 2, x: 300, y: 100 },
        { n: 3, x: 104, y: 52 },
      ],
      size,
    );
    expect(marks.map((m) => m.label)).toEqual(['1 · 3', '2']);
  });
});
