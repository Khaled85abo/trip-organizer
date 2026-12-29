/**
 * How far a phone's clock is from the server's (docs/plans/shared-moments.md,
 * section 6). Each question to the server is a sample: its answer was written
 * somewhere between asking and hearing back, so the shorter that took, the
 * closer the sample is.
 */
export interface ClockSample {
  /** Add this to the phone's clock to get the server's. */
  offset: number;
  roundTrip: number;
}

export function clockSample(askedAt: number, serverNow: string, heardAt: number): ClockSample {
  return {
    offset: Date.parse(serverNow) - (askedAt + heardAt) / 2,
    roundTrip: heardAt - askedAt,
  };
}

/** The offset of the quickest answer. */
export function clockOffset(samples: ClockSample[]): number {
  return samples.reduce((best, s) => (s.roundTrip < best.roundTrip ? s : best)).offset;
}
