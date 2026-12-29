// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

/**
 * The service worker's phone notifications (docs/plans/web-push.md), run in a
 * sandbox: a push shows the bell's title and line in the member's language,
 * nothing while the app is in front unless urgent, a tap opens the screen on
 * this site only, and sign-out drops the subscription.
 */
const ORIGIN = 'https://app.test';
const worker = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');

interface FakeWindow {
  url: string;
  focused: boolean;
  visibilityState: 'visible' | 'hidden';
  navigated: string[];
  controlled: boolean;
}

function start(windows: FakeWindow[] = [], endpoint = 'https://fcm.googleapis.com/fcm/send/x') {
  const handlers: Record<string, (event: unknown) => void> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const subscriptions = { current: { unsubscribed: false } as { unsubscribed: boolean } | null };
  const subscribed: unknown[] = [];
  const asClient = (w: FakeWindow) => ({
    get url() {
      return w.url;
    },
    focused: w.focused,
    visibilityState: w.visibilityState,
    focus: async () => asClient(w),
    navigate: async (url: string) => {
      if (!w.controlled) throw new TypeError('Not controlled');
      w.navigated.push(url);
      w.url = url;
      return asClient(w);
    },
  });
  const context = vm.createContext({
    self: {
      location: new URL(`${ORIGIN}/sw.js?glyphs=x`),
      addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
      skipWaiting: async () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => windows.map(asClient),
        openWindow: async (url: string) => {
          opened.push(url);
          return null;
        },
      },
      registration: {
        showNotification: async (title: string, options: Record<string, unknown>) => {
          shown.push({ title, options });
        },
        pushManager: {
          getSubscription: async () =>
            subscriptions.current && {
              endpoint,
              unsubscribe: async () => {
                subscriptions.current!.unsubscribed = true;
                return true;
              },
            },
          subscribe: async (options: unknown) => {
            subscribed.push(options);
            return {};
          },
        },
      },
    },
    caches: {
      open: async () => ({ match: async () => undefined, keys: async () => [] }),
      delete: async () => true,
      keys: async () => [],
      match: async () => undefined,
    },
    fetch: async () => new Response(''),
    Response,
    Request,
    Headers,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    console,
  });
  vm.runInContext(worker, context);

  const fire = async (type: string, event: Record<string, unknown>) => {
    const pending: Promise<unknown>[] = [];
    handlers[type]!({ ...event, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  };
  const push = (data: unknown) =>
    fire('push', {
      data:
        data === undefined
          ? null
          : {
              json: () => (typeof data === 'string' ? JSON.parse(data) : data),
            },
    });
  const click = (url: unknown) => {
    let closed = false;
    return fire('notificationclick', {
      notification: { data: { url }, close: () => (closed = true) },
    }).then(() => closed);
  };
  return { fire, push, click, shown, opened, subscriptions, subscribed };
}

const window = (over: Partial<FakeWindow> = {}): FakeWindow => ({
  url: `${ORIGIN}/en/trips`,
  focused: false,
  visibilityState: 'hidden',
  navigated: [],
  controlled: true,
  ...over,
});

const message = {
  title: 'هل أنت بأمان؟',
  body: 'يسأل Olivia: هل أنت بأمان؟ انقر للإجابة.',
  url: '/ar/trips/T1',
  tag: 'safety-C1',
  urgent: true,
  lang: 'ar',
  dir: 'rtl',
};

describe('the worker’s phone notifications', () => {
  it('shows the message in the member’s language and direction, replacing one about the same thing', async () => {
    const w = start();
    await w.push(message);
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0]!.title).toBe(message.title);
    expect(w.shown[0]!.options).toMatchObject({
      body: message.body,
      lang: 'ar',
      dir: 'rtl',
      tag: 'safety-C1',
      renotify: true,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: '/ar/trips/T1' },
    });
  });

  it('shows nothing while the app is in front, unless the news is urgent', async () => {
    const w = start([window({ focused: true, visibilityState: 'visible' })]);
    await w.push({ ...message, urgent: false, tag: 'chat-g-T1' });
    expect(w.shown).toHaveLength(0);
    await w.push(message);
    expect(w.shown).toHaveLength(1);
    // A window in the background does not count.
    const background = start([window()]);
    await background.push({ ...message, urgent: false });
    expect(background.shown).toHaveLength(1);
    // Nor a page without the bell: the guide, a partner's page.
    const guide = start([
      window({ url: `${ORIGIN}/en/guide/member`, focused: true, visibilityState: 'visible' }),
    ]);
    await guide.push({ ...message, urgent: false });
    expect(guide.shown).toHaveLength(1);
    // The test the member asked for shows while they look at the app.
    const test = start([window({ focused: true, visibilityState: 'visible' })]);
    await test.push({ ...message, urgent: false, show: true });
    expect(test.shown).toHaveLength(1);
  });

  it('never shows nothing on Apple’s push service, which would drop the subscription', async () => {
    const w = start(
      [window({ focused: true, visibilityState: 'visible' })],
      'https://web.push.apple.com/QGuv1',
    );
    await w.push({ ...message, urgent: false });
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0]!.options.silent).toBe(true);
  });

  it('still shows something for a message it cannot read', async () => {
    for (const data of [undefined, 'not json', { title: 42, url: 'https://evil.test/x' }]) {
      const w = start();
      await w.push(data);
      expect(w.shown).toHaveLength(1);
      expect(w.shown[0]!.title).toBe('Trip Organizer');
      expect(w.shown[0]!.options.data).toEqual({ url: '/' });
      expect(w.shown[0]!.options.dir).toBe('auto');
    }
  });

  it('opens the screen in the app’s open window, or a new one, and never another site', async () => {
    const open = window();
    const w = start([open]);
    expect(await w.click('/en/trips/T1?focus=A1')).toBe(true);
    expect(open.navigated).toEqual([`${ORIGIN}/en/trips/T1?focus=A1`]);
    expect(w.opened).toEqual([]);

    const none = start();
    await none.click('/sv/trips/T1/chat/group');
    expect(none.opened).toEqual([`${ORIGIN}/sv/trips/T1/chat/group`]);

    for (const bad of [
      'https://evil.test/x',
      '//evil.test/x',
      '/\\evil.test',
      'javascript:alert(1)',
      7,
    ]) {
      const w2 = start();
      await w2.click(bad);
      expect(w2.opened).toEqual([`${ORIGIN}/`]);
    }

    // A window the worker does not control yet: a new one opens.
    const stray = start([window({ controlled: false })]);
    await stray.click('/en/trips');
    expect(stray.opened).toEqual([`${ORIGIN}/en/trips`]);
  });

  it('drops the subscription at sign-out, not on Clear, and renews one the browser replaced', async () => {
    const w = start();
    // *Clear* in Settings gives up kept copies, never the notifications.
    await w.fire('message', { data: { type: 'forget' } });
    expect(w.subscriptions.current?.unsubscribed).toBe(false);
    await w.fire('message', { data: { type: 'forget', signOut: true } });
    expect(w.subscriptions.current?.unsubscribed).toBe(true);

    const key = new Uint8Array([4, 1, 2]);
    await w.fire('pushsubscriptionchange', {
      oldSubscription: { options: { applicationServerKey: key } },
    });
    expect(w.subscribed).toEqual([{ userVisibleOnly: true, applicationServerKey: key }]);
    await w.fire('pushsubscriptionchange', { oldSubscription: null });
    expect(w.subscribed).toHaveLength(1);
  });
});
