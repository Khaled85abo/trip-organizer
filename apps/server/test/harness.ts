import { MongoMemoryServer } from 'mongodb-memory-server';
import sharp from 'sharp';
import { expect } from 'vitest';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWTPayload,
} from 'jose';
import { loadConfig } from '../src/config';
import { memoryMailer } from '../src/email/mailer';
import { startServer } from '../src/server';

export const ISSUER = 'http://keycloak.test/realms/trip-organizer';
export const CLIENT_ID = 'trip-organizer-web';
const MASTER_KEY = 'test-master-key-0123456789abcdef';
const APP_ID = 'trip-organizer-test';

export interface ApiResult<T = any> {
  status: number;
  body: T;
}

export interface TestUser {
  id: string;
  sub: string;
  session: string;
  token: string;
  email: string;
}

/**
 * A Parse Server wired exactly as in production, except that Keycloak's JWKS
 * is replaced by a local key pair, so tests can mint valid and invalid tokens.
 */
export async function startTestServer(
  options: {
    /** Extra environment, e.g. a geocoder URL or VAPID keys. */
    env?: Record<string, string>;
    /** Answers outgoing HTTP to third parties (weather, geocoding, push). */
    fetch?: typeof fetch;
  } = {},
) {
  const mongod = await MongoMemoryServer.create();
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256' };

  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URI: mongod.getUri('trip_organizer_test'),
    KEYCLOAK_ISSUER: ISSUER,
    KEYCLOAK_CLIENT_ID: CLIENT_ID,
    PARSE_MASTER_KEY: MASTER_KEY,
    PARSE_APP_ID: APP_ID,
    LOG_LEVEL: 'silent',
    // The tests sign their users in with Keycloak tokens from a local key pair.
    AUTH_KEYCLOAK: 'on',
    // Notifications are sent by the request itself, through the same queue the
    // worker uses, so a test sees them at once; test/delivery.test.ts runs the worker's way.
    NOTIFY_DELIVERY: 'inline',
    ...options.env,
  });
  const mailer = memoryMailer();
  const outbound: typeof fetch =
    options.fetch ??
    (async (input) => {
      throw new Error(`Unexpected outgoing request in a test: ${String(input)}`);
    });
  const server = await startServer(config, {
    jwks: createLocalJWKSet({ keys: [jwk] }),
    port: 0,
    mailer,
    fetch: outbound,
  });

  async function api<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    options: { session?: string; body?: unknown; master?: boolean } = {},
  ): Promise<ApiResult<T>> {
    const res = await fetch(`${server.serverURL}${path}`, {
      method,
      headers: {
        'X-Parse-Application-Id': APP_ID,
        'Content-Type': 'application/json',
        ...(options.session ? { 'X-Parse-Session-Token': options.session } : {}),
        ...(options.master ? { 'X-Parse-Master-Key': MASTER_KEY } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const body = (await res.json().catch(() => null)) as T;
    return { status: res.status, body };
  }

  async function sign(
    claims: JWTPayload & { sub: string },
    options: {
      issuer?: string;
      audience?: string;
      expiresIn?: string | number;
      key?: CryptoKey;
    } = {},
  ) {
    return new SignJWT({ typ: 'Bearer', azp: CLIENT_ID, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience(options.audience ?? 'account')
      .setSubject(claims.sub)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '5m')
      .sign(options.key ?? privateKey);
  }

  /**
   * Puts an address on the list of organizers who may start trips (an
   * administrator's job in the app, docs/plans/security-review.md S11).
   */
  async function allowOrganizer(email: string) {
    await api('POST', '/classes/Organizer', { master: true, body: { email } });
  }

  /**
   * Signs in like the web app does: Parse login with authData, then
   * syncProfile. Test users may start trips unless `organizer: false`.
   */
  async function signIn(name: string, { organizer = true } = {}): Promise<TestUser> {
    if (organizer) await allowOrganizer(`${name}@example.test`);
    const sub = `kc-${name}`;
    const email = `${name}@example.test`;
    const token = await sign({
      sub,
      email,
      email_verified: true,
      name: `${name[0]!.toUpperCase()}${name.slice(1)}`,
    });
    const login = await api('POST', '/users', {
      body: { authData: { keycloak: { id: sub, access_token: token } } },
    });
    if (!login.body?.sessionToken) throw new Error(`Login failed: ${JSON.stringify(login.body)}`);
    const sync = await api('POST', '/functions/syncProfile', {
      session: login.body.sessionToken,
      body: { accessToken: token },
    });
    if (sync.status !== 200) throw new Error(`syncProfile failed: ${JSON.stringify(sync.body)}`);
    return { id: login.body.objectId, sub, session: login.body.sessionToken, token, email };
  }

  async function close() {
    await server.close();
    await mongod.stop();
  }

  /** Calls a Cloud function; returns the HTTP status, the result and the Parse error, if any. */
  async function call<T = any>(name: string, params: unknown = {}, session?: string) {
    const res = await api('POST', `/functions/${name}`, {
      body: params,
      ...(session ? { session } : {}),
    });
    return {
      status: res.status,
      result: res.body?.result as T,
      code: res.body?.code as number | undefined,
      error: res.body?.error as string | undefined,
    };
  }

  /** Like `call`, but throws unless the function succeeded. */
  async function ok<T = any>(name: string, params: unknown = {}, session?: string): Promise<T> {
    const res = await call<T>(name, params, session);
    if (res.status !== 200) throw new Error(`${name} failed: ${res.code} ${res.error}`);
    return res.result;
  }

  /** The invitation token in the latest email to an address. */
  function inviteTokenFor(email: string): string {
    const message = [...mailer.outbox].reverse().find((m) => m.to === email);
    const token = message?.text.match(/\/invite\/([A-Za-z0-9_-]{43})/)?.[1];
    if (!token) throw new Error(`No invitation for ${email}`);
    return token;
  }

  /** The sign-in code in the latest email to an address. */
  function signInCodeFor(email: string): string {
    const message = [...mailer.outbox].reverse().find((m) => m.to === email);
    const code = message?.subject.match(/\b(\d{6})\b/)?.[1];
    if (!code) throw new Error(`No sign-in code for ${email}`);
    return code;
  }

  /** Adds a user to a trip through the real flow: an invitation email, then accepting it. */
  async function join(tripId: string, organizer: TestUser, user: TestUser, role = 'member') {
    await ok('inviteMembers', { tripId, emails: [user.email], role }, organizer.session);
    const accepted = await ok(
      'acceptInvitation',
      { token: inviteTokenFor(user.email) },
      user.session,
    );
    if (accepted.status !== 'accepted') throw new Error(`Not accepted: ${accepted.status}`);
    const rows = await api(
      'GET',
      `/classes/TripMember?where=${encodeURIComponent(JSON.stringify({ user: { __type: 'Pointer', className: '_User', objectId: user.id } }))}`,
      { session: user.session },
    );
    return (rows.body.results as { objectId: string; trip: { objectId: string } }[]).find(
      (r) => r.trip.objectId === tripId,
    )!.objectId;
  }

  /** What Cloud Code and the worker's jobs get, for calling jobs directly. */
  const deps = {
    logger: server.logger,
    mailer,
    config,
    files: server.files,
    fetch: outbound,
    verify: () => Promise.reject(new Error('Not used in jobs')),
  };

  /** Sends a file to the upload endpoint the way the web app does. */
  async function upload(
    session: string | undefined,
    tripId: string,
    purpose: string,
    bytes?: Buffer,
    options: { type?: string; name?: string } = {},
  ): Promise<{ status: number; body: Record<string, any> }> {
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(bytes ?? (await testImage()))], {
        type: options.type ?? 'image/jpeg',
      }),
      options.name ?? 'photo.jpg',
    );
    const res = await fetch(
      `${new URL(server.serverURL).origin}/uploads?tripId=${tripId}&purpose=${purpose}`,
      {
        method: 'POST',
        headers: {
          'X-Parse-Application-Id': APP_ID,
          ...(session ? { 'X-Parse-Session-Token': session } : {}),
        },
        body: form,
      },
    );
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  }

  /** Uploads and returns the upload id, failing the test if the upload is refused. */
  async function uploaded(session: string, tripId: string, purpose: string, bytes?: Buffer) {
    const res = await upload(
      session,
      tripId,
      purpose,
      bytes,
      bytes && isPdf(bytes) ? { type: 'application/pdf', name: 'ticket.pdf' } : {},
    );
    if (res.status !== 201)
      throw new Error(`Upload failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.uploadId as string;
  }

  return {
    server,
    deps,
    allowOrganizer,
    upload,
    uploaded,
    config,
    api,
    sign,
    signIn,
    call,
    ok,
    join,
    inviteTokenFor,
    signInCodeFor,
    mailer,
    close,
    databaseUri: mongod.getUri('trip_organizer_test'),
    masterKey: MASTER_KEY,
    appId: APP_ID,
  };
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

/** A small JPEG; a GPS position and camera model in its EXIF when asked. */
export async function testImage(options: { gps?: boolean; color?: string } = {}) {
  const image = sharp({
    create: { width: 64, height: 48, channels: 3, background: options.color ?? '#3a7bd5' },
  }).jpeg();
  return (
    options.gps
      ? image.withExif({
          IFD0: { Model: 'Test Camera' },
          IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '59/1 19/1 0/1' },
        })
      : image
  ).toBuffer();
}

export const testPdf = () => Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
const isPdf = (bytes: Buffer) => bytes.subarray(0, 5).toString('latin1') === '%PDF-';

export const sampleTrip = {
  title: { default: 'Archipelago kick-off' },
  startDate: '2027-06-18',
  endDate: '2027-06-20',
  timeZone: 'Europe/Stockholm',
  theme: { id: 'archipelago', mode: 'auto' },
};

/**
 * Parse 9 answers refused operations with a sanitized "Permission denied":
 * code 119 (OPERATION_FORBIDDEN), or 101 (OBJECT_NOT_FOUND) when the caller
 * is anonymous. Assert on the code, which is what the SDK surfaces.
 */
/** A Cloud function refused with one of the stable business reasons. */
export function expectReason(
  res: { status: number; code?: number; error?: string },
  reason: string,
) {
  expect(res.status, JSON.stringify(res)).toBe(400);
  expect(res.code).toBe(142);
  expect(res.error).toBe(reason);
}

export const where = (query: unknown) => `?where=${encodeURIComponent(JSON.stringify(query))}`;
export const ptr = (className: string, objectId: string) => ({
  __type: 'Pointer',
  className,
  objectId,
});

/** A meal with a dish choice, closing an hour before it starts. */
export function lunch(tripId: string, overrides: Record<string, unknown> = {}) {
  return {
    tripId,
    type: 'meal',
    title: { default: 'Lunch at Sjökrogen' },
    startAt: '2027-06-18T10:30:00.000Z',
    choiceDeadline: '2027-06-17T16:00:00.000Z',
    location: { name: 'Sjökrogen', address: 'Bryggan 1' },
    config: {
      mealKind: 'lunch',
      menuMode: 'choose',
      askDrinks: true,
      courses: [
        {
          id: 'main',
          title: { default: 'Main course' },
          dishes: [
            { id: 'cod', name: { default: 'Baked cod' }, allergens: ['fish', 'milk'] },
            { id: 'veg', name: { default: 'Root vegetables' }, diets: ['vegan'] },
            { id: 'nutcake', name: { default: 'Walnut cake' }, allergens: ['tree_nuts'] },
          ],
        },
      ],
    },
    ...overrides,
  };
}

export function expectForbidden(res: ApiResult, label?: string) {
  expect(res.status, label).toBeGreaterThanOrEqual(400);
  expect([101, 119], `${label ?? ''} ${JSON.stringify(res.body)}`).toContain(res.body?.code);
}
