import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { find, measureParts, openScene, sceneIn, type Found } from './scene';

/** jsdom lays nothing out: everything has a size here, except what is marked hidden. */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return (
      this.closest('[data-hidden]') ? new DOMRect() : new DOMRect(39, 84.4, 195, 42.2)
    ) as DOMRect;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const at = (by: Found['by'], what: string, dialog = false): Found => ({ by, what, dialog });

describe('a screen’s steps and parts', () => {
  it('are said in the reader’s language', () => {
    const scene = sceneIn(
      {
        view: 'activity',
        for: 'member/meals',
        at: '',
        path: '',
        open: [
          { tap: { button: 'meal.change' } },
          { fill: { field: 'x.title', dialog: true }, with: { word: 'tripTitle' } },
          { fill: { field: 'x.day' }, with: { plain: '2027-06-11' } },
          { offline: true },
        ],
        scroll: { to: { css: '#answers' }, top: 'middle' },
        parts: {
          conflict: {
            text: { key: 'meal.conflict', values: { allergen: 'codes.gluten', n: 2 } },
          },
        },
      },
      {
        message: (key, values) => `sv:${key}${values ? JSON.stringify(values) : ''}`,
        word: (key) => `ord:${key}`,
      },
    );
    expect(scene).toEqual({
      open: [
        { do: 'tap', at: at('button', 'sv:meal.change') },
        { do: 'fill', at: at('field', 'sv:x.title', true), with: 'ord:tripTitle' },
        { do: 'fill', at: at('field', 'sv:x.day'), with: '2027-06-11' },
        { do: 'offline' },
      ],
      scroll: { to: at('css', '#answers'), top: 'middle' },
      parts: { conflict: at('text', 'sv:meal.conflict{"allergen":"sv:codes.gluten","n":2}') },
    });
  });

  it('are found by what they say: the words themselves, in sight, the exact ones first', () => {
    document.body.innerHTML = `
      <p data-hidden>Pods</p>
      <section><h2>Pods for everyone</h2><h3 id="exact">Pods</h3></section>
      <div role="dialog"><b id="inside">Pods</b></div>
      <button aria-label="Notifications, 2 new" id="bell"></button>
      <a id="join">Join   the
        trip</a>
      <label for="mail">Your email <i>(optional)</i></label><input id="mail">`;
    expect(find(at('text', 'Pods'))?.id).toBe('exact');
    expect(find(at('text', 'Pods', true))?.id).toBe('inside');
    expect(find(at('button', 'Notifications'))?.id).toBe('bell');
    expect(find(at('button', 'Join the trip'))?.id).toBe('join');
    expect(find(at('field', 'Your email'))?.id).toBe('mail');
    expect(find(at('css', '#nothing'))).toBeNull();
  });

  it('are done in order, waiting for what comes later', async () => {
    document.body.innerHTML = '<button>Open</button>';
    const typed: string[] = [];
    document.querySelector('button')!.addEventListener('click', () =>
      setTimeout(() => {
        document.body.insertAdjacentHTML('beforeend', '<label>Name <input></label>');
        document.querySelector('input')!.addEventListener('input', (e) => {
          typed.push((e.target as HTMLInputElement).value);
        });
      }, 60),
    );
    await openScene([
      { do: 'tap', at: at('button', 'Open') },
      { do: 'fill', at: at('field', 'Name'), with: 'Sandhamn' },
    ]);
    expect(typed).toEqual(['Sandhamn']);
  });

  it('say what they missed', async () => {
    await expect(
      openScene([{ do: 'see', at: at('text', 'Never') }], undefined, 60),
    ).rejects.toThrow(/"Never" did not appear/);
  });

  it('are measured in percent of the screen; one out of sight has no place', () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 844);
    document.body.innerHTML = '<p>Here</p><p data-hidden>Gone</p>';
    expect(measureParts({ here: at('text', 'Here'), gone: at('text', 'Gone') })).toEqual({
      here: { x: 10, y: 10, w: 50, h: 5 },
    });
    vi.unstubAllGlobals();
  });
});
