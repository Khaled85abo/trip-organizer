import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * This phone's notifications (docs/plans/web-push.md): what the screen shows,
 * turning on from a tap, one account per phone, and forgetting at sign-out.
 */
const calls: { name: string; params: Record<string, unknown> }[] = [];
let serverKey: string | null;
vi.mock('@/lib/parse/cloud', () => ({
  cloud: async (name: string, params: Record<string, unknown>) => {
    calls.push({ name, params });
    if (name === 'pushConfig') return { publicKey: serverKey };
    if (name === 'testPush') return { sent: true };
    return {};
  },
}));

const { forgetPush, keyBytes, readPushState, refreshPush, turnOffPush, turnOnPush } =
  await import('./push');

const KEY =
  'BOn6_0fQdD3RrCKJ0zqhcW0Wn41Q1DpBu5-q6p_5Pc-0Ni-XUKtIsb3MYTQnSdS0c6Gg2rKxoQYV4lhJxDqZKdI';
const OTHER_KEY =
  'BAAA_0fQdD3RrCKJ0zqhcW0Wn41Q1DpBu5-q6p_5Pc-0Ni-XUKtIsb3MYTQnSdS0c6Gg2rKxoQYV4lhJxDqZKdI';
const anna = { userId: 'anna', sessionToken: 'r:anna' };
const ben = { userId: 'ben', sessionToken: 'r:ben' };

class FakeSubscription {
  unsubscribed = false;
  constructor(
    readonly endpoint: string,
    readonly key: Uint8Array,
  ) {}
  get options() {
    return { applicationServerKey: this.key.buffer };
  }
  toJSON() {
    return { endpoint: this.endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };
  }
  async unsubscribe() {
    this.unsubscribed = true;
    phone.subscription = null;
    return true;
  }
}

const phone = {
  permission: 'default' as NotificationPermission,
  answer: 'granted' as NotificationPermission,
  subscription: null as FakeSubscription | null,
  subscribed: 0,
};

beforeEach(() => {
  calls.length = 0;
  serverKey = KEY;
  Object.assign(phone, {
    permission: 'default',
    answer: 'granted',
    subscription: null,
    subscribed: 0,
  });
  localStorage.clear();
  vi.stubEnv('NODE_ENV', 'production');
  const pushManager = {
    getSubscription: async () => phone.subscription,
    subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
      phone.subscribed += 1;
      phone.subscription = new FakeSubscription(
        `https://push.test/${phone.subscribed}`,
        applicationServerKey,
      );
      return phone.subscription;
    },
  };
  const registration = { pushManager };
  vi.stubGlobal('PushManager', function PushManager() {});
  const FakeNotification = Object.defineProperties(function Notification() {}, {
    permission: { get: () => phone.permission },
    requestPermission: { value: async () => (phone.permission = phone.answer) },
  });
  vi.stubGlobal('Notification', FakeNotification);
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
    },
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const browser = { installed: false, ios: false };

describe('this phone’s notifications', () => {
  it('say what stops them: development, Safari’s tab on iPhone, a browser without push, a no', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(await readPushState('anna', browser)).toBe('production-only');
    vi.stubEnv('NODE_ENV', 'production');
    expect(await readPushState('anna', { installed: false, ios: true })).toBe('install-first');
    phone.permission = 'denied';
    expect(await readPushState('anna', { installed: true, ios: true })).toBe('blocked');
    vi.stubGlobal('PushManager', undefined);
    // @ts-expect-error: a browser without Web Push
    delete window.PushManager;
    expect(await readPushState('anna', browser)).toBe('unsupported');
  });

  it('turn on from a tap: the browser asks first, then the phone is saved for this session', async () => {
    expect(await readPushState('anna', browser)).toBe('off');
    expect(await turnOnPush(anna)).toBe('on');
    expect(calls.map((c) => c.name)).toEqual(['pushConfig', 'savePushSubscription']);
    expect(calls[1]!.params).toMatchObject({
      endpoint: 'https://push.test/1',
      keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
    });
    expect(typeof calls[1]!.params.timeZone).toBe('string');
    expect(await readPushState('anna', browser)).toBe('on');
    // Someone else signed in on this phone sees them off.
    expect(await readPushState('ben', browser)).toBe('off');
  });

  it('stay off when the browser says no, and say so when the server has no key', async () => {
    phone.answer = 'denied';
    expect(await turnOnPush(anna)).toBe('blocked');
    expect(calls).toEqual([]);
    phone.permission = 'default';
    phone.answer = 'default';
    expect(await turnOnPush(anna)).toBe('off');
    phone.answer = 'granted';
    serverKey = null;
    await expect(turnOnPush(anna)).rejects.toMatchObject({ message: 'PUSH_OFF', code: 142 });
  });

  it('say the browser’s push service cannot be used when it refuses to register', async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    reg!.pushManager.subscribe = async () => {
      throw new DOMException('Registration failed - permission denied', 'AbortError');
    };
    await expect(turnOnPush(anna)).rejects.toMatchObject({ message: 'PUSH_SERVICE', code: 142 });
    expect(calls.map((c) => c.name)).toEqual(['pushConfig']);
  });

  it('reuse a subscription made with the same key and replace one made with another', async () => {
    phone.permission = 'granted';
    phone.subscription = new FakeSubscription('https://push.test/same', keyBytes(KEY));
    await turnOnPush(anna);
    expect(phone.subscribed).toBe(0);
    expect(calls.at(-1)!.params.endpoint).toBe('https://push.test/same');

    const stale = new FakeSubscription('https://push.test/stale', keyBytes(OTHER_KEY));
    phone.subscription = stale;
    await turnOnPush(anna);
    expect(stale.unsubscribed).toBe(true);
    expect(calls.at(-1)!.params.endpoint).toBe('https://push.test/1');
  });

  it('are saved again when the app opens, but never handed to another account', async () => {
    await turnOnPush(anna);
    calls.length = 0;
    await refreshPush(anna);
    expect(calls.map((c) => c.name)).toEqual(['pushConfig', 'savePushSubscription']);

    calls.length = 0;
    const left = phone.subscription!;
    await refreshPush(ben);
    expect(calls).toEqual([]);
    expect(left.unsubscribed).toBe(true);
    expect(await readPushState('anna', browser)).toBe('off');
  });

  it('turn off, and are forgotten at sign-out', async () => {
    await turnOnPush(anna);
    await turnOffPush(anna);
    expect(calls.at(-1)).toEqual({
      name: 'deletePushSubscription',
      params: { endpoint: 'https://push.test/1' },
    });
    expect(phone.subscription).toBeNull();

    await turnOnPush(anna);
    calls.length = 0;
    await forgetPush();
    expect(phone.subscription).toBeNull();
    expect(localStorage.getItem('to_push_owner')).toBeNull();
    expect(calls).toEqual([]);
  });
});
