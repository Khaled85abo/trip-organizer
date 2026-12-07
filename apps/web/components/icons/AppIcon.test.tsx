import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppIcon } from './AppIcon';

const icon = (container: HTMLElement) => container.querySelector('.app-icon') as HTMLElement;

describe('AppIcon', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is decorative by default: the text beside it names the thing', () => {
    const { container } = render(<AppIcon name="restaurant" />);
    expect(icon(container).getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('img')!.getAttribute('alt')).toBe('');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('has a name when it stands alone', () => {
    render(<AppIcon name="safety" label="Emergency card" />);
    expect(screen.getByRole('img', { name: 'Emergency card' })).toBeTruthy();
  });

  it('serves the small file to small sizes and the large one to sharp screens', () => {
    const { container } = render(<AppIcon name="map" size="lg" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/app-icons/map.webp');
    expect(img.getAttribute('srcset')).toBe('/app-icons/map-96.webp 96w, /app-icons/map.webp 192w');
    // 48 px medallion, drawn 196/148 larger for what pokes out of it.
    expect(img.getAttribute('sizes')).toBe('64px');
    expect(icon(container).style.getPropertyValue('--icon-size')).toBe('48px');
  });

  it('carries its tint, cue and live motion from the catalogue', () => {
    const { container } = render(<AppIcon name="notifications" />);
    expect(icon(container).dataset).toMatchObject({
      icon: 'notifications',
      tint: 'sunshine',
      cue: 'wiggle',
      idle: 'swing',
      state: 'default',
    });
  });

  it('shows completed with a check and attention with a badge, counting to 9+', () => {
    const { container, rerender } = render(<AppIcon name="confirmed" state="completed" />);
    expect(container.querySelector('.app-icon-check svg')).not.toBeNull();
    expect(container.querySelector('.app-icon-badge')).toBeNull();
    rerender(<AppIcon name="notifications" state="attention" count={12} />);
    expect(container.querySelector('.app-icon-check')).toBeNull();
    expect(container.querySelector('.app-icon-badge')!.textContent).toBe('9+');
    rerender(<AppIcon name="notifications" state="attention" />);
    expect(container.querySelector('.app-icon-badge')!.textContent).toBe('');
  });

  it('plays its cue when the state changes, never on arrival', () => {
    const { container, rerender } = render(<AppIcon name="transport" />);
    const art = () => container.querySelector('.app-icon-art')!;
    expect(art().hasAttribute('data-play')).toBe(false);
    rerender(<AppIcon name="transport" state="active" />);
    expect(art().hasAttribute('data-play')).toBe(true);
    const first = art();
    rerender(<AppIcon name="transport" state="default" />);
    expect(art()).not.toBe(first); // remounted, so the animation starts over
    rerender(<AppIcon name="transport" state="default" />);
    expect(art().hasAttribute('data-play')).toBe(true);
  });

  it('is live only while on screen, and never when disabled or switched off', () => {
    const observe = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private callback: IntersectionObserverCallback) {}
        observe(target: Element) {
          observe(target);
          this.callback(
            [{ target, isIntersecting: true } as unknown as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const { container, rerender } = render(<AppIcon name="favorites" />);
    expect(icon(container).dataset.live).toBe('on');
    rerender(<AppIcon name="favorites" state="disabled" />);
    expect(icon(container).dataset.live).toBe('off');
    rerender(<AppIcon name="favorites" live={false} />);
    expect(icon(container).dataset.live).toBeUndefined();
  });

  it('staggers icons so a screen of them takes turns', () => {
    const { container } = render(
      <>
        <AppIcon name="map" />
        <AppIcon name="map" />
      </>,
    );
    const [a, b] = [...container.querySelectorAll<HTMLElement>('.app-icon')];
    expect(a!.style.getPropertyValue('--ai-delay')).not.toBe(
      b!.style.getPropertyValue('--ai-delay'),
    );
  });
});
