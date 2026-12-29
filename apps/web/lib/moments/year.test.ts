import { describe, expect, it } from 'vitest';
import { yearLabel } from './year';

describe('the year a place dates from', () => {
  it('is written as people write it, before our era too', () => {
    expect(yearLabel(1230, 'en')).toBe('1230');
    expect(yearLabel(987, 'sv')).toBe('987');
    expect(yearLabel(-800, 'en')).toBe('800 BC');
    expect(yearLabel(-800, 'sv')).toBe('800 f.Kr.');
  });
});
