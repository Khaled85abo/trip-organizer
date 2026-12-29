import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScreenFigure } from './ScreenFigure';

const props = {
  device: 'phone' as const,
  width: 390,
  height: 844,
  src: '/en/guide-screen/welcome/consent',
  alt: 'What you share on this trip, with four switches.',
  partsLabel: 'On this screen',
};

describe('ScreenFigure', () => {
  beforeEach(() => {
    for (const name of ['ResizeObserver', 'IntersectionObserver'])
      vi.stubGlobal(
        name,
        class {
          observe() {}
          disconnect() {}
        },
      );
  });
  afterEach(() => vi.unstubAllGlobals());

  /** The page in the frame says that it is ready, and where its parts are. */
  const ready = (container: HTMLElement, parts: Record<string, object>) =>
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { guideScreen: 'ready', parts },
          source: container.querySelector('iframe')!.contentWindow,
          origin: window.location.origin,
        }),
      );
    });

  it('numbers the parts in a list, and puts each dot where the screen says the part is', () => {
    const { container } = render(
      <ScreenFigure
        {...props}
        parts={[
          { n: 1, at: 'organizers', label: 'Share with the organizers' },
          { n: 2, at: 'partners', label: 'Out of sight' },
          { n: 3, at: null, label: 'Nowhere in particular' },
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: 'On this screen' });
    expect([...list.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      '1Share with the organizers',
      '2Out of sight',
      '3Nowhere in particular',
    ]);
    expect(container.querySelectorAll('.guide-spot')).toHaveLength(0);

    ready(container, { organizers: { x: 8, y: 40.5, w: 60, h: 3 } });
    const spots = container.querySelectorAll<HTMLElement>('.guide-spot');
    // A part that is not in sight keeps its line but gets no dot.
    expect(spots).toHaveLength(1);
    expect(spots[0]!.style.getPropertyValue('--x')).toBe('8');
    expect(spots[0]!.style.getPropertyValue('--y')).toBe('40.5');
    expect(spots[0]!.style.inlineSize).toBe('60%');
    expect(spots[0]!.style.blockSize).toBe('3%');
    // Measured from the left, whatever the direction of the guide's text.
    expect(spots[0]!.closest('[dir=ltr]')).not.toBeNull();
    // The dots are decoration: the list carries the words.
    expect(spots[0]!.closest('[aria-hidden]')).not.toBeNull();
  });

  it('lights up a part while its line is pointed at, and dims the others', () => {
    const { container } = render(
      <ScreenFigure
        {...props}
        parts={[
          { n: 1, at: 'one', label: 'One' },
          { n: 2, at: 'two', label: 'Two' },
        ]}
      />,
    );
    ready(container, { one: { x: 1, y: 1, w: 10, h: 10 }, two: { x: 50, y: 50, w: 10, h: 10 } });
    const [one, two] = [...container.querySelectorAll<HTMLElement>('.guide-spot')];
    fireEvent.pointerEnter(screen.getByText('Two').closest('li')!);
    expect(two!.dataset.active).toBeDefined();
    expect(one!.dataset.dim).toBeDefined();
    fireEvent.pointerLeave(screen.getByText('Two').closest('li')!);
    expect(two!.dataset.active).toBeUndefined();
    expect(one!.dataset.dim).toBeUndefined();
  });

  it('draws a browser window around a computer’s screen', () => {
    const { container } = render(<ScreenFigure {...props} device="desktop" parts={[]} />);
    expect(container.querySelector('.guide-frame-browser')).not.toBeNull();
    expect(container.querySelector('.guide-browser-bar')).not.toBeNull();
  });
});
