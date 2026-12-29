import type { LiveScreen, Say, Step, Target } from '@/content/guide-screens/screens';

/**
 * How a live screen gets to what the guide shows (docs/plans/guide-live-screens.md,
 * 2.4): the taps and words of `content/guide-screens/screens.ts`, done in the
 * page itself, then the scroll, then the places of its numbered parts.
 *
 * The recorder does the same in the app with the same functions: `openScene`,
 * `scrollScene` and `measureParts` are sent into its page as they are, so they
 * use nothing from outside themselves.
 */

/** A target with its words in one language. */
export interface Found {
  by: 'text' | 'button' | 'field' | 'css';
  what: string;
  dialog: boolean;
}

export type ActedStep =
  { do: 'tap' | 'see'; at: Found } | { do: 'fill'; at: Found; with: string } | { do: 'offline' };

/** A screen's opening, scroll and parts, in one language: plain data for the page. */
export interface Scene {
  open: ActedStep[];
  scroll: { to: Found; top: number | 'middle' } | null;
  parts: Record<string, Found>;
}

/** Where a numbered part is, in percent of the screen. */
export interface PartBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The app's own words, and the demo trip's, in one language. */
export interface Speech {
  message: (key: string, values?: Record<string, string | number>) => string;
  word: (key: string) => string;
}

export function sceneIn(screen: LiveScreen, { message, word }: Speech): Scene {
  const say = (s: Say): string => {
    if (typeof s === 'string') return message(s);
    if ('plain' in s) return s.plain;
    if ('word' in s) return word(s.word);
    return message(
      s.key,
      Object.fromEntries(
        Object.entries(s.values).map(([k, v]) => [k, typeof v === 'number' ? v : say(v)]),
      ),
    );
  };
  const found = (t: Target): Found => ({
    ...('text' in t
      ? { by: 'text' as const, what: say(t.text) }
      : 'button' in t
        ? { by: 'button' as const, what: say(t.button) }
        : 'field' in t
          ? { by: 'field' as const, what: say(t.field) }
          : { by: 'css' as const, what: t.css }),
    dialog: Boolean(t.dialog),
  });
  const step = (s: Step): ActedStep => {
    if ('tap' in s) return { do: 'tap', at: found(s.tap) };
    if ('fill' in s) return { do: 'fill', at: found(s.fill), with: say(s.with) };
    if ('see' in s) return { do: 'see', at: found(s.see) };
    return { do: 'offline' };
  };
  return {
    open: (screen.open ?? []).map(step),
    scroll: screen.scroll ? { to: found(screen.scroll.to), top: screen.scroll.top } : null,
    parts: Object.fromEntries(Object.entries(screen.parts ?? {}).map(([k, t]) => [k, found(t)])),
  };
}

/** Self-contained: finds a target in the page, `null` when it cannot be seen. */
export function find({ by, what, dialog }: Found): HTMLElement | null {
  const root = dialog ? document.querySelector('[role=dialog]') : document.body;
  if (!root) return null;
  const said = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const seen = (el: Element) => {
    const box = el.getBoundingClientRect();
    return box.width > 2 && box.height > 2 && getComputedStyle(el).visibility !== 'hidden';
  };
  const all = (css: string) => [...root.querySelectorAll<HTMLElement>(css)].filter(seen);
  if (by === 'css') return all(what)[0] ?? null;

  const words = what.replace(/\s+/g, ' ').trim();
  if (by === 'text') {
    const holding = all('*').filter(
      (el) => !/^(SCRIPT|STYLE|OPTION)$/.test(el.tagName) && said(el).includes(words),
    );
    // The innermost one: the words themselves, not what they stand in.
    const inner = holding.filter((el) => !holding.some((o) => o !== el && el.contains(o)));
    return inner.find((el) => said(el) === words) ?? inner[0] ?? null;
  }
  const label = (el: HTMLElement) => {
    const by = el.getAttribute('aria-labelledby');
    return (
      el.getAttribute('aria-label') ??
      (by
        ? by
            .split(' ')
            .map((id) => said(document.getElementById(id)))
            .join(' ')
        : null) ??
      (el as HTMLInputElement).labels?.[0]?.textContent?.replace(/\s+/g, ' ').trim() ??
      said(el)
    );
  };
  const named = all(
    by === 'field'
      ? 'input, textarea, select'
      : 'button, a, [role=button], [role=tab], [role=radio], label',
  ).map((el) => ({ el, name: label(el) }));
  return (
    (
      named.find(({ name }) => name === words) ??
      named.find(({ name }) => name.startsWith(words)) ??
      named.find(({ name }) => name.includes(words))
    )?.el ?? null
  );
}

/** Does the opening steps, each as soon as its target is there; it waits so long for one. */
export async function openScene(
  steps: ActedStep[],
  look: (at: Found) => HTMLElement | null = find,
  patience = 15_000,
): Promise<void> {
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const step of steps) {
    if (step.do === 'offline') {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      window.dispatchEvent(new Event('offline'));
      continue;
    }
    // The clock on the screen stands still; this one counts.
    const since = performance.now();
    let el = look(step.at);
    while (!el) {
      if (performance.now() - since > patience)
        throw new Error(`"${step.at.what}" did not appear (${step.do})`);
      await pause(40);
      el = look(step.at);
    }
    if (step.do === 'tap') el.click();
    if (step.do === 'fill') {
      const field = el as HTMLInputElement;
      // As typing does it: React listens to the event and compares with the last value it set.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field) as object, 'value')?.set?.call(
        field,
        step.with,
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (step.do !== 'see') await pause(80);
  }
}

/** Scrolls what holds the target until it is where the guide wants it. */
export function scrollScene(
  { to, top }: { to: Found; top: number | 'middle' },
  look: (at: Found) => HTMLElement | null = find,
): boolean {
  const el = look(to);
  if (!el) return false;
  let holder = el.parentElement;
  while (
    holder &&
    holder !== document.body &&
    !(
      /auto|scroll/.test(getComputedStyle(holder).overflowY) &&
      holder.scrollHeight > holder.clientHeight + 1
    )
  )
    holder = holder.parentElement;
  const page = !holder || holder === document.body;
  const box = el.getBoundingClientRect();
  const view = page ? { top: 0, height: window.innerHeight } : holder!.getBoundingClientRect();
  const wanted = top === 'middle' ? view.top + (view.height - box.height) / 2 : top;
  const by = { top: box.top - wanted, behavior: 'instant' as const };
  if (page) window.scrollBy(by);
  else holder!.scrollBy(by);
  return true;
}

/** The places of the numbered parts, in percent of the screen; a part out of sight has none. */
export function measureParts(
  parts: Record<string, Found>,
  look: (at: Found) => HTMLElement | null = find,
): Record<string, PartBox> {
  const boxes: Record<string, PartBox> = {};
  const { innerWidth: width, innerHeight: height } = window;
  const share = (n: number, of: number) => Math.round((n / of) * 1000) / 10;
  for (const [name, at] of Object.entries(parts)) {
    const box = look(at)?.getBoundingClientRect();
    if (!box || box.bottom < 0 || box.top > height) continue;
    boxes[name] = {
      x: share(box.left, width),
      y: share(box.top, height),
      w: share(box.width, width),
      h: share(box.height, height),
    };
  }
  return boxes;
}
