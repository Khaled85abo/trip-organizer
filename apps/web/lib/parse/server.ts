import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';
import { publicEnv } from '@/lib/env';
import { happeningTrip } from '@/lib/trip/happening';

/**
 * Server-side Parse REST reads with the member's own session token. The
 * Next.js server never holds the master key; ACLs apply exactly as in the
 * browser.
 */
export async function parseGet<T>(
  path: string,
  sessionToken: string,
): Promise<{ status: number; body: T | null }> {
  const base = process.env.PARSE_SERVER_URL ?? publicEnv.parseServerUrl;
  try {
    const res = await fetch(`${base}${path}`, {
      headers: {
        'X-Parse-Application-Id': publicEnv.parseAppId,
        'X-Parse-Session-Token': sessionToken,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    return { status: res.status, body: (await res.json().catch(() => null)) as T | null };
  } catch {
    return { status: 503, body: null };
  }
}

export interface TripRecord {
  objectId: string;
  title: { default: string; i18n?: Record<string, string> };
  startDate: { iso: string };
  endDate: { iso: string };
  timeZone: string;
  theme: { id: string; mode?: 'auto' | 'light' | 'dark'; accent?: string };
  /** The cover photo (without its storage keys); its bytes come through `fileUrls`. */
  coverInfo?: { width?: number; height?: number; dominant?: string };
  emoji?: string;
  status: string;
  destination?: { name?: string };
  settings?: Record<string, unknown>;
}

/** Cached per request, so the trip layout and page share one fetch. */
export const getTrip = cache(
  async (tripId: string, sessionToken: string): Promise<TripRecord | null> => {
    if (!/^[A-Za-z0-9]{1,32}$/.test(tripId)) return null;
    const { status, body } = await parseGet<TripRecord>(`/classes/Trip/${tripId}`, sessionToken);
    return status === 200 ? body : null;
  },
);

export interface MembershipRecord {
  objectId: string;
  role: 'owner' | 'co_organizer' | 'helper' | 'member';
}

/** The signed-in user's membership of a trip, if any. Cached per request. */
export const getMyMembership = cache(
  async (
    tripId: string,
    userId: string,
    sessionToken: string,
  ): Promise<MembershipRecord | null> => {
    if (!/^[A-Za-z0-9]{1,32}$/.test(tripId) || !/^[A-Za-z0-9]{1,32}$/.test(userId)) return null;
    const where = encodeURIComponent(
      JSON.stringify({
        trip: { __type: 'Pointer', className: 'Trip', objectId: tripId },
        user: { __type: 'Pointer', className: '_User', objectId: userId },
      }),
    );
    const { status, body } = await parseGet<{ results: MembershipRecord[] }>(
      `/classes/TripMember?where=${where}&limit=1&keys=role`,
      sessionToken,
    );
    return status === 200 ? (body?.results[0] ?? null) : null;
  },
);

/** The trip the user is on today, for opening the app on it. Its id, or null. */
export async function getHappeningTripId(
  userId: string,
  sessionToken: string,
): Promise<string | null> {
  if (!/^[A-Za-z0-9]{1,32}$/.test(userId)) return null;
  const where = encodeURIComponent(
    JSON.stringify({ user: { __type: 'Pointer', className: '_User', objectId: userId } }),
  );
  const { status, body } = await parseGet<{ results: { trip?: TripRecord }[] }>(
    `/classes/TripMember?where=${where}&include=trip&limit=200&keys=trip.startDate,trip.endDate,trip.timeZone,trip.status`,
    sessionToken,
  );
  if (status !== 200 || !body) return null;
  const trips = body.results.flatMap((r) =>
    r.trip?.startDate && r.trip.endDate
      ? [
          {
            id: r.trip.objectId,
            startDate: r.trip.startDate.iso,
            endDate: r.trip.endDate.iso,
            timeZone: r.trip.timeZone,
            status: r.trip.status,
          },
        ]
      : [],
  );
  return happeningTrip(trips)?.id ?? null;
}

export interface FunctionResult<T> {
  ok: boolean;
  result?: T;
  code?: number;
  error?: string;
}

/**
 * The address of the visitor this request is for, as the nearest proxy (the
 * ingress) recorded it: the last `X-Forwarded-For` entry. Undefined outside a
 * request or without a proxy.
 */
export async function visitorAddress(): Promise<string | undefined> {
  try {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for')?.split(',').pop()?.trim();
    const address = forwarded || h.get('x-real-ip')?.trim();
    return address && /^[0-9a-fA-F:.]{2,45}$/.test(address) ? address : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Calls a Cloud function from the Next.js server: with the member's session,
 * or without one for the public invitation and partner pages. The server holds
 * no master key; the function checks everything itself. The visitor's address
 * goes along, so Parse's per-address limits and audit entries see the visitor
 * rather than this server (docs/plans/security-review.md, S3); Parse believes
 * it only from proxies its `TRUST_PROXY` names.
 */
export async function parseFunction<T>(
  name: string,
  params: Record<string, unknown>,
  sessionToken?: string,
): Promise<FunctionResult<T>> {
  const base = process.env.PARSE_SERVER_URL ?? publicEnv.parseServerUrl;
  const visitor = await visitorAddress();
  try {
    const res = await fetch(`${base}/functions/${name}`, {
      method: 'POST',
      headers: {
        'X-Parse-Application-Id': publicEnv.parseAppId,
        'Content-Type': 'application/json',
        ...(sessionToken ? { 'X-Parse-Session-Token': sessionToken } : {}),
        ...(visitor ? { 'X-Forwarded-For': visitor } : {}),
      },
      body: JSON.stringify(params),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as {
      result?: T;
      code?: number;
      error?: string;
    } | null;
    if (!res.ok)
      return { ok: false, code: body?.code ?? res.status, error: body?.error ?? 'error' };
    return { ok: true, result: body?.result as T };
  } catch {
    return { ok: false, code: 100, error: 'network' };
  }
}
