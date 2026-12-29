import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveScreen } from './LiveScreen';

const props = {
  src: '/en/guide-screen/packing/packing',
  width: 390,
  height: 844,
  alt: 'The packing list, each item with a circle to tick.',
};

const frameOf = (container: HTMLElement) => container.querySelector('iframe')!;
const state = () => screen.getByRole('img').dataset.state;

describe('LiveScreen', () => {
  let resize: (width: number) => void;
  let comesNear: (() => void) | undefined;
  beforeEach(() => {
    comesNear = undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          comesNear ??= () => callback([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
          resize = (width) => callback([{ contentRect: { width } }]);
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is one image for a screen reader, with nothing to focus', () => {
    const { container } = render(<LiveScreen {...props} />);
    expect(screen.getByRole('img', { name: props.alt })).toBeTruthy();
    const frame = frameOf(container);
    expect(frame.getAttribute('tabindex')).toBe('-1');
    expect(frame.getAttribute('loading')).toBe('lazy');
    expect(frame.title).toBe(props.alt);
    expect(frame.closest('[inert]')).toBeTruthy();
  });

  it('loads when the reader comes near; the first of the page is in its HTML', () => {
    const { container, unmount } = render(<LiveScreen {...props} />);
    expect(frameOf(container).getAttribute('src')).toBeNull();
    act(() => comesNear!());
    expect(frameOf(container).getAttribute('src')).toBe(props.src);
    expect(frameOf(container).getAttribute('loading')).toBe('eager');
    unmount();
    const first = render(<LiveScreen {...props} first />);
    expect(frameOf(first.container).getAttribute('src')).toBe(props.src);
    expect(frameOf(first.container).getAttribute('loading')).toBe('lazy');
  });

  it('scales the screen to the drawn frame', () => {
    const { container } = render(<LiveScreen {...props} />);
    act(() => resize(195));
    expect(frameOf(container).style.transform).toBe('scale(0.5)');
  });

  it('shows the screen once it says that it is ready, and believes nobody else', () => {
    const { container } = render(<LiveScreen {...props} />);
    expect(state()).toBe('loading');
    const say = (source: Window | null, origin: string) =>
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', { data: { guideScreen: 'ready' }, source, origin }),
        );
      });
    const { contentWindow } = frameOf(container);
    say(window, window.location.origin);
    say(contentWindow, 'https://elsewhere.example');
    expect(state()).toBe('loading');
    say(contentWindow, window.location.origin);
    expect(state()).toBe('ready');
  });

  it('notices a frame that failed before the guide’s code started', () => {
    const none = vi
      .spyOn(HTMLIFrameElement.prototype, 'contentDocument', 'get')
      .mockReturnValue(null);
    render(<LiveScreen {...props} />);
    expect(state()).toBe('failed');
    none.mockRestore();
  });

  it('says in words what it would show when it cannot load, and tries again once online', () => {
    const { container } = render(<LiveScreen {...props} />);
    const frame = frameOf(container);
    // The browser's own error page belongs to nobody the guide may read.
    Object.defineProperty(frame, 'contentDocument', { value: null });
    fireEvent.load(frame);
    expect(state()).toBe('failed');
    expect(container.querySelector('.guide-live-words')!.className).not.toContain('invisible');
    act(() => void window.dispatchEvent(new Event('online')));
    expect(state()).toBe('loading');
    expect(frameOf(container)).not.toBe(frame);
  });
});
