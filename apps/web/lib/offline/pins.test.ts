import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { forgetPins, readPins, setPinned, usePins } from './pins';

describe('pins', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetPins();
  });

  it('keeps an account’s pins on the phone, apart from other accounts’', () => {
    setPinned('u1', 'd1', true);
    setPinned('u1', 'd2', true);
    setPinned('u2', 'd9', true);
    setPinned('u1', 'd2', false);
    expect([...readPins('u1')]).toEqual(['d1']);
    expect([...readPins('u2')]).toEqual(['d9']);
    expect(JSON.parse(localStorage.getItem('trip-organizer:pins:u1')!)).toEqual(['d1']);
  });

  it('tells components when a pin changes', () => {
    const { result } = renderHook(() => usePins('u1'));
    expect(result.current.size).toBe(0);
    act(() => setPinned('u1', 'd1', true));
    expect(result.current.has('d1')).toBe(true);
  });

  it('forgets every account’s pins, and keeps other storage', () => {
    setPinned('u1', 'd1', true);
    setPinned('u2', 'd2', true);
    localStorage.setItem('trip-organizer:install-dismissed', '1');
    forgetPins();
    expect(readPins('u1').size).toBe(0);
    expect(readPins('u2').size).toBe(0);
    expect(localStorage.getItem('trip-organizer:install-dismissed')).toBe('1');
  });

  it('ignores a damaged entry', () => {
    localStorage.setItem('trip-organizer:pins:u3', '{not json');
    expect(readPins('u3').size).toBe(0);
  });
});
