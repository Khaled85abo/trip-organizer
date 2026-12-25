import { describe, expect, it } from 'vitest';
import { parsePlannerStyle } from './plannerStyle';

describe('planner style', () => {
  it('defaults to the path planner, and keeps the list when chosen', () => {
    expect(parsePlannerStyle(undefined)).toBe('path');
    expect(parsePlannerStyle('path')).toBe('path');
    expect(parsePlannerStyle('list')).toBe('list');
    expect(parsePlannerStyle('grid')).toBe('path');
  });
});
