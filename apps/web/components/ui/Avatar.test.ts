import { describe, expect, it } from 'vitest';
import { initials } from './Avatar';

describe('initials', () => {
  it('takes the first letters of the first and last name', () => {
    expect(initials('Olivia Organizer')).toBe('OO');
    expect(initials('Linnea Sjöberg')).toBe('LS');
    expect(initials('Cher')).toBe('C');
    expect(initials('  ')).toBe('?');
  });

  it('handles Arabic names', () => {
    expect(initials('ليلى حداد')).toBe('لح');
  });
});
