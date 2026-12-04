'use server';

import { createHash } from 'node:crypto';
import { isBusinessError, type Course } from '@trip-organizer/shared';
import { cookies } from 'next/headers';
import { parseFunction } from '@/lib/parse/server';
import type { PartnerView } from './types';

/**
 * Server actions for the partner page (ADR-0004). The partner has no account:
 * the link token (and, when set, a PIN kept in an httpOnly cookie for this
 * link only) is checked by Parse on every call. Next.js holds no master key.
 */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const pinCookie = (token: string) =>
  `to_pp_${createHash('sha256').update(token).digest('hex').slice(0, 16)}`;

async function storedPin(token: string) {
  return (await cookies()).get(pinCookie(token))?.value;
}

export type ViewOutcome = { ok: true; view: PartnerView } | { ok: false; reason: string };

function reason(error?: string, code?: number) {
  if (isBusinessError(error)) return error;
  return code === 141 || code === 155 ? 'RATE_LIMITED' : 'GENERIC';
}

export async function loadPartnerView(token: string, refresh = false): Promise<ViewOutcome> {
  if (!TOKEN.test(token)) return { ok: false, reason: 'LINK_INVALID' };
  const pin = await storedPin(token);
  const res = await parseFunction<PartnerView>('partnerView', {
    token,
    refresh,
    ...(pin ? { pin } : {}),
  });
  return res.ok && res.result
    ? { ok: true, view: res.result }
    : { ok: false, reason: reason(res.error, res.code) };
}

export async function submitPin(token: string, pin: string): Promise<ViewOutcome> {
  if (!TOKEN.test(token) || !/^[0-9]{4,8}$/.test(pin)) return { ok: false, reason: 'PIN_INVALID' };
  const res = await parseFunction<PartnerView>('partnerView', { token, pin });
  if (!res.ok || !res.result) return { ok: false, reason: reason(res.error, res.code) };
  (await cookies()).set(pinCookie(token), pin, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 3600,
  });
  return { ok: true, view: res.result };
}

async function act(
  token: string,
  params: Record<string, unknown>,
): Promise<{ ok: boolean; reason?: string }> {
  if (!TOKEN.test(token)) return { ok: false, reason: 'LINK_INVALID' };
  const pin = await storedPin(token);
  const res = await parseFunction('partnerAction', { token, ...(pin ? { pin } : {}), ...params });
  return res.ok ? { ok: true } : { ok: false, reason: reason(res.error, res.code) };
}

export async function markSeen(token: string) {
  return act(token, { action: 'seen' });
}

export async function publishMenu(token: string, activityId: string, courses: Course[]) {
  return act(token, { action: 'menu.publish', activityId, courses });
}

export async function postStatus(
  token: string,
  activityId: string,
  kind: 'ready' | 'on_time' | 'delayed' | 'arrived' | 'info',
  text?: string,
  delayMinutes?: number,
) {
  return act(token, {
    action: 'status.post',
    activityId,
    kind,
    ...(text ? { text } : {}),
    ...(delayMinutes ? { delayMinutes } : {}),
  });
}
