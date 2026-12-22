'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * The day, and the step on it, that the member is looking at inside a trip.
 * My Trip and the map share it: swipe to a day on one and the other opens on
 * the same day, at the same step. The trip's layout holds it, so it lasts
 * while the member moves between the trip's screens; a new visit to the trip
 * starts again from what is happening now.
 */
export interface TripFocus {
  /** A calendar date in the trip's time zone (YYYY-MM-DD). */
  day: string;
  /** The step in focus on that day. */
  stop: string | null;
}

interface TripFocusValue {
  focus: TripFocus | null;
  setFocus: (focus: TripFocus) => void;
}

const Context = createContext<TripFocusValue | null>(null);

/** Give it `key={tripId}`: another trip starts without a focus. */
export function TripFocusProvider({ children }: { children: ReactNode }) {
  const [focus, set] = useState<TripFocus | null>(null);
  // The same day and step again changes nothing, so nobody re-renders for it.
  const setFocus = useCallback(
    (next: TripFocus) =>
      set((now) => (now && now.day === next.day && now.stop === next.stop ? now : next)),
    [],
  );
  const value = useMemo(() => ({ focus, setFocus }), [focus, setFocus]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The shared focus; `null` outside a trip's layout (stories, tests), where nothing is shared. */
export function useTripFocus(): TripFocusValue | null {
  return useContext(Context);
}

/** The shared focus if its day is one of `days`, else `null`. */
export function focusAmong(
  shared: TripFocusValue | null,
  days: readonly string[],
): TripFocus | null {
  const focus = shared?.focus;
  return focus && days.includes(focus.day) ? focus : null;
}
