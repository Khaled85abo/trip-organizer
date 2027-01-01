import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stepArts } from '@trip-organizer/shared';
import { artKinds, ModuleArt } from './ModuleArt';

/** Every illustration, drawn as the app draws it (docs/05-design-system.md#live-art). */
describe('the art', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  beforeEach(() => error.mockClear());
  afterEach(cleanup);

  it('has every look a step can wear', () => {
    expect(stepArts.filter((art) => !(artKinds as readonly string[]).includes(art))).toEqual([]);
  });

  it.each([...artKinds])('%s is drawn, moves, and keeps React quiet', async (kind) => {
    const { container } = render(<ModuleArt kind={kind} live />);
    const svg = container.querySelector('svg')!;
    // Some are in packs that load when they are first drawn.
    await waitFor(() => expect(svg.childElementCount).toBeGreaterThan(1));
    expect(svg.querySelector('.la')).not.toBeNull();
    // A moving part turns around its own box: its own transform would land elsewhere.
    expect(svg.querySelectorAll('.la[transform]')).toHaveLength(0);
    expect(error.mock.calls.map((c) => c.join(' ').slice(0, 200))).toEqual([]);
  });
});
