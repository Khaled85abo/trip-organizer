import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { forgetLocal, readLocal, useLocal, writeLocal } from './local';

describe('values kept on the phone', () => {
  it('are read live and wiped at sign-out, leaving other keys', () => {
    localStorage.setItem('someone_else', 'keep');
    const { result } = renderHook(() => useLocal('to_packing:u1:t1'));
    expect(result.current).toBeNull();
    act(() => writeLocal('to_packing:u1:t1', '["adrenalinePens"]'));
    expect(result.current).toBe('["adrenalinePens"]');
    act(() => writeLocal('to_daycard:t1:morning:2027-06-18', '1'));
    act(() => forgetLocal());
    expect(result.current).toBeNull();
    expect(readLocal('to_daycard:t1:morning:2027-06-18')).toBeNull();
    expect(readLocal('someone_else')).toBe('keep');
  });
});
