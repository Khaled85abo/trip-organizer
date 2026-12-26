import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShotFigure } from './ShotFigure';

const props = {
  device: 'phone' as const,
  width: 780,
  height: 1688,
  show: {
    light: '/guide/shots/en/light/consent.webp',
    dark: '/guide/shots/en/dark/consent.webp',
  },
  alt: 'What you share on this trip, with four switches.',
  spotsLabel: 'On this screen',
};

describe('ShotFigure', () => {
  it('shows the capture for each colour mode, with the same words for both', () => {
    const { container } = render(<ShotFigure {...props} spots={[]} />);
    const [light, dark] = [...container.querySelectorAll('img')];
    expect(light!.getAttribute('src')).toBe(props.show.light);
    expect(light!.className).toContain('guide-shot-light');
    expect(dark!.getAttribute('src')).toBe(props.show.dark);
    expect(dark!.className).toContain('guide-shot-dark');
    for (const img of [light!, dark!]) {
      expect(img.getAttribute('alt')).toBe(props.alt);
      expect(img.getAttribute('loading')).toBe('lazy');
      // Sized, so the page does not jump as pictures arrive.
      expect(img.getAttribute('width')).toBe('780');
      expect(img.getAttribute('height')).toBe('1688');
    }
  });

  it('numbers the parts in a list and puts each dot on its box, in logical properties', () => {
    const { container } = render(
      <ShotFigure
        {...props}
        spots={[
          { n: 1, box: { x: 8, y: 40.5, w: 60, h: 3 }, label: 'Share with the organizers' },
          { n: 2, box: null, label: 'Not on this capture' },
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: 'On this screen' });
    expect([...list.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      '1Share with the organizers',
      '2Not on this capture',
    ]);
    const spots = container.querySelectorAll<HTMLElement>('.guide-spot');
    // A part without a box keeps its line but gets no dot.
    expect(spots).toHaveLength(1);
    expect(spots[0]!.style.insetInlineStart).toBe('8%');
    expect(spots[0]!.style.insetBlockStart).toBe('40.5%');
    expect(spots[0]!.style.inlineSize).toBe('60%');
    expect(spots[0]!.style.blockSize).toBe('3%');
    // The dots are decoration: the list carries the words.
    expect(spots[0]!.closest('[aria-hidden]')).not.toBeNull();
  });

  it('lights up a part while its line is pointed at, and dims the others', () => {
    const { container } = render(
      <ShotFigure
        {...props}
        spots={[
          { n: 1, box: { x: 1, y: 1, w: 10, h: 10 }, label: 'One' },
          { n: 2, box: { x: 50, y: 50, w: 10, h: 10 }, label: 'Two' },
        ]}
      />,
    );
    const [one, two] = [...container.querySelectorAll<HTMLElement>('.guide-spot')];
    fireEvent.pointerEnter(screen.getByText('Two').closest('li')!);
    expect(two!.dataset.active).toBeDefined();
    expect(one!.dataset.dim).toBeDefined();
    fireEvent.pointerLeave(screen.getByText('Two').closest('li')!);
    expect(two!.dataset.active).toBeUndefined();
    expect(one!.dataset.dim).toBeUndefined();
  });

  it('draws a browser window around a desktop capture', () => {
    const { container } = render(<ShotFigure {...props} device="desktop" spots={[]} />);
    expect(container.querySelector('.guide-frame-browser')).not.toBeNull();
    expect(container.querySelector('.guide-browser-bar')).not.toBeNull();
  });
});
