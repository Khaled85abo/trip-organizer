import type { Db } from 'mongodb';
import {
  DIGEST_MAX_ITEMS,
  DIGEST_TIMING,
  pickText,
  wantsChannel,
  type DigestKind,
  type NotificationGroup,
  type NotificationPrefs,
  type TranslatableText,
} from '@trip-organizer/shared';
import { master, type ParseObject, type ParseUser } from '../cloud/context';
import type { CloudDeps, ParseSdk } from '../cloud/types';
import { emailLocale, renderEmail, type EmailKind } from '../email/templates';

/**
 * Emails that can wait (docs/plans/web-push.md, D11): gathered per member,
 * trip and kind, then sent as one email listing each item with its link.
 * Changes go 30 minutes after the last one (at most 2 hours after the first,
 * every 3 hours at most); reminders and nudges close together go as one;
 * organizers get one summary an hour.
 */

const MINUTE = 60_000;
const KEPT_MS = 30 * 86_400_000;
const LEASE_MS = 5 * MINUTE;
const MAX_ATTEMPTS = 3;

const emailKind: Record<DigestKind, EmailKind> = {
  changes: 'changesDigest',
  todos: 'todosDigest',
  organizer: 'organizerDigest',
};
const group: Record<DigestKind, NotificationGroup> = {
  changes: 'plan',
  todos: 'reminders',
  organizer: 'organizer',
};
const screen: Record<DigestKind, string> = {
  changes: '',
  todos: '/todo',
  organizer: '/dashboard',
};

export interface DigestItemInput {
  user: ParseUser;
  trip: ParseObject;
  kind: DigestKind;
  locale: string;
  to: string;
  text: string;
  detail?: string;
  link: string;
}

/** Adds an item to the member's open digest of that kind for the trip, opening one if needed. */
export async function addToDigest(Parse: ParseSdk, input: DigestItemInput, now: Date = new Date()) {
  const { user, trip, kind } = input;
  const timing = DIGEST_TIMING[kind];
  const openKey = `${user.id}:${trip.id}:${kind}`;
  const item = {
    text: input.text,
    ...(input.detail ? { detail: input.detail } : {}),
    link: input.link,
    at: now.toISOString(),
  };
  const find = () => new Parse.Query('EmailDigest').equalTo('openKey', openKey).first(master);

  let digest = await find();
  if (!digest) {
    let sendAfter = now.getTime() + timing.quietMinutes * MINUTE;
    // Not sooner than the gap after the last one sent (changes: every 3 hours at most).
    if (timing.everyMinutes) {
      const last = await new Parse.Query('EmailDigest')
        .equalTo('user', user)
        .equalTo('trip', trip)
        .equalTo('kind', kind)
        .equalTo('status', 'sent')
        .descending('sentAt')
        .first(master);
      const sentAt = last?.get('sentAt') as Date | undefined;
      if (sentAt) sendAfter = Math.max(sendAfter, sentAt.getTime() + timing.everyMinutes * MINUTE);
    }
    const fresh = new Parse.Object('EmailDigest');
    fresh.set({
      user,
      trip,
      kind,
      locale: input.locale,
      to: input.to,
      items: [item],
      status: 'open',
      openKey,
      firstAt: now,
      sendAfter: new Date(sendAfter),
      attempts: 0,
      purgeAt: new Date(now.getTime() + KEPT_MS),
    });
    fresh.setACL(new Parse.ACL());
    try {
      await fresh.save(null, master);
      return;
    } catch (err) {
      // Another item opened it at the same moment: add to theirs.
      if ((err as { code?: number }).code !== Parse.Error.DUPLICATE_VALUE) throw err;
      digest = await find();
      if (!digest) throw err;
    }
  }

  if (((digest.get('items') as unknown[] | undefined)?.length ?? 0) < DIGEST_MAX_ITEMS)
    digest.add('items', item);
  // Each item moves the send a little later (an editing session ends), never past the maximum.
  const first = (digest.get('firstAt') as Date).getTime();
  const current = (digest.get('sendAfter') as Date).getTime();
  const debounced = Math.min(
    now.getTime() + timing.quietMinutes * MINUTE,
    first + timing.maxMinutes * MINUTE,
  );
  digest.set({
    sendAfter: new Date(Math.max(current, debounced)),
    locale: input.locale,
    to: input.to,
  });
  await digest.save(null, master);
}

/**
 * The worker's job: sends due digests, each claimed with a lease (its open
 * key goes at once, so an item arriving meanwhile opens the next one). One
 * whose member has since turned that email off is dropped.
 */
export async function sendDueDigests(
  { Parse, deps, db }: { Parse: ParseSdk; deps: CloudDeps; db: Db },
  now: Date = new Date(),
) {
  let sent = 0;
  for (let i = 0; i < 100; i++) {
    const at = new Date(Math.max(now.getTime(), Date.now()));
    const claimed = await db.collection<{ _id: string }>('EmailDigest').findOneAndUpdate(
      {
        $or: [
          { status: 'open', sendAfter: { $lte: now } },
          { status: 'sending', leaseUntil: { $lt: at } },
        ],
      },
      {
        $set: { status: 'sending', leaseUntil: new Date(at.getTime() + LEASE_MS), _updated_at: at },
        $unset: { openKey: '' },
        $inc: { attempts: 1 },
      },
      { sort: { sendAfter: 1 }, returnDocument: 'after' },
    );
    if (!claimed) break;
    const digest = await new Parse.Query('EmailDigest')
      .include('trip')
      .include('user')
      .get(claimed._id, master);
    try {
      // A digest no longer wanted is dropped: it does not count for the 3-hour rule.
      const delivered = await deliverDigest(deps, digest);
      if (delivered) sent += 1;
      digest.set({ status: delivered ? 'sent' : 'dropped', sentAt: at });
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Digest failed');
      const attempts = (digest.get('attempts') as number | undefined) ?? MAX_ATTEMPTS;
      digest.set(
        attempts >= MAX_ATTEMPTS
          ? { status: 'failed' }
          : { status: 'open', sendAfter: new Date(at.getTime() + LEASE_MS) },
      );
    }
    digest.unset('leaseUntil');
    await digest.save(null, master);
  }
  return sent;
}

/** Sends one digest; false when it is no longer wanted. */
async function deliverDigest(deps: CloudDeps, digest: ParseObject): Promise<boolean> {
  const kind = digest.get('kind') as DigestKind;
  const user = digest.get('user') as ParseUser | undefined;
  const trip = digest.get('trip') as ParseObject | undefined;
  const items = (digest.get('items') as { text: string; detail?: string; link: string }[]) ?? [];
  if (!user || !trip || !items.length) return false;
  const prefs = (user.get('prefs') ?? {}) as NotificationPrefs;
  if (!wantsChannel(prefs, group[kind], 'email') || !user.get('email')) return false;
  const locale = emailLocale(user.get('locale') ?? digest.get('locale'));
  await deps.mailer.send(
    renderEmail({
      kind: emailKind[kind],
      to: user.get('email') as string,
      locale,
      themeId: (trip.get('theme') as { id?: string } | undefined)?.id,
      link: `${deps.config.WEB_URL}/${locale}/trips/${trip.id}${screen[kind]}`,
      params: { trip: pickText(trip.get('title') as TranslatableText, locale) },
      items: items.map(({ text, detail, link }) => ({ text, ...(detail ? { detail } : {}), link })),
    }),
  );
  return true;
}
