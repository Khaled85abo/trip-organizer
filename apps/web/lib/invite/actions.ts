'use server';

import { allLocales, isBusinessError } from '@trip-organizer/shared';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { parseFunction } from '@/lib/parse/server';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const LOCALES = new Set<string>(allLocales);

/** Accepts the invitation as the signed-in user and moves on to the consent step. */
export async function acceptInvitationNow(
  token: string,
  locale: string,
): Promise<{ error: string | null; status?: string }> {
  if (!TOKEN.test(token) || !LOCALES.has(locale)) return { error: 'INVITATION_INVALID' };
  const session = await auth();
  if (!session?.parseSessionToken) return { error: 'SESSION_EXPIRED' };
  const res = await parseFunction<{ status: string; tripId: string | null }>(
    'acceptInvitation',
    { token },
    session.parseSessionToken,
  );
  if (!res.ok) return { error: isBusinessError(res.error) ? res.error : 'GENERIC' };
  if (res.result?.status === 'accepted' && res.result.tripId) {
    redirect(`/${locale}/trips/${res.result.tripId}/welcome`);
  }
  return { error: null, status: res.result?.status ?? 'needs_approval' };
}
