import { act, render, renderHook } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { focusAmong, TripFocusProvider, useTripFocus, type TripFocus } from './focus';

describe('trip focus', () => {
  it('is shared: what one screen sets, another reads', () => {
    let seen: TripFocus | null = null;
    const Journey = () => {
      const shared = useTripFocus();
      useEffect(() => shared?.setFocus({ day: '2026-12-25', stop: 'looms' }), [shared]);
      return null;
    };
    const MapReader = () => {
      seen = useTripFocus()?.focus ?? null;
      return null;
    };
    render(
      <TripFocusProvider>
        <Journey />
        <MapReader />
      </TripFocusProvider>,
    );
    expect(seen).toEqual({ day: '2026-12-25', stop: 'looms' });
  });

  it('keeps the same focus when told the same day and step again', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <TripFocusProvider>{children}</TripFocusProvider>
    );
    const { result } = renderHook(() => useTripFocus()!, { wrapper });
    act(() => result.current.setFocus({ day: '2026-12-22', stop: 'museum' }));
    const first = result.current.focus;
    act(() => result.current.setFocus({ day: '2026-12-22', stop: 'museum' }));
    expect(result.current.focus).toBe(first);
    act(() => result.current.setFocus({ day: '2026-12-22', stop: 'qasioun' }));
    expect(result.current.focus).toEqual({ day: '2026-12-22', stop: 'qasioun' });
  });

  it('is absent outside a trip, and ignored for a day the screen does not show', () => {
    expect(renderHook(() => useTripFocus()).result.current).toBeNull();
    const shared = { focus: { day: '2026-12-25', stop: null }, setFocus: () => {} };
    expect(focusAmong(shared, ['2026-12-24', '2026-12-25'])).toEqual(shared.focus);
    expect(focusAmong(shared, ['2026-12-24'])).toBeNull();
    expect(focusAmong(null, ['2026-12-25'])).toBeNull();
  });
});
