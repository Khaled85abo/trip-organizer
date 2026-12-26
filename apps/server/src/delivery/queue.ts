import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { DigestKind, PushMessage } from '@trip-organizer/shared';
import { mapLimit, master, type ParseObject, type ParseUser } from '../cloud/context';
import { deliverPush, phonesByIds } from '../cloud/push/deliver';
import type { CloudDeps, ParseSdk } from '../cloud/types';
import { renderEmail, type EmailKind, type EmailLocale } from '../email/templates';
import { addToDigest } from './digests';

/**
 * Sending notifications in the background (docs/plans/web-push.md, D14).
 * `notify()` saves the in-app notifications (the bell is live at once) and
 * queues what each still has to send: an email now, an item for a digest
 * (D11), a push. The worker claims due rows every 2 seconds, safety first,
 * with a lease so several workers never send one twice, and tries a failed
 * send twice more, later. With NOTIFY_DELIVERY=inline the request sends its
 * own rows through the same code.
 */

export interface QueuedEmail {
  to: string;
  kind: EmailKind;
  locale: EmailLocale;
  themeId?: string;
  link: string;
  params: Record<string, string>;
}

export interface QueuedDigestItem {
  kind: DigestKind;
  locale: EmailLocale;
  to: string;
  text: string;
  detail?: string;
  link: string;
}

export interface DeliverySpec {
  user: ParseUser;
  trip?: ParseObject;
  notification: ParseObject;
  /** 0 safety and help, 1 urgent, 2 the rest. */
  priority: 0 | 1 | 2;
  email?: QueuedEmail;
  digest?: QueuedDigestItem;
  push?: { message: PushMessage; phones: string[] };
}

export interface DeliveryContext {
  Parse: ParseSdk;
  deps: CloudDeps;
  db: Db;
}

const LEASE_MS = 60_000;
const MAX_ATTEMPTS = 3;
const RETRY_MS = 30_000;
const BATCH = 25;
const AT_ONCE = 10;
const KEPT_MS = 7 * 86_400_000;

export async function enqueueDeliveries(
  Parse: ParseSdk,
  deps: CloudDeps,
  specs: DeliverySpec[],
): Promise<void> {
  if (!specs.length) return;
  const inline = deps.config.NOTIFY_DELIVERY === 'inline';
  const now = new Date();
  const rows = specs.map((spec) => {
    const row = new Parse.Object('Delivery');
    row.set({
      user: spec.user,
      notification: spec.notification,
      priority: spec.priority,
      ...(spec.trip ? { trip: spec.trip } : {}),
      ...(spec.email ? { email: spec.email } : {}),
      ...(spec.digest ? { digest: spec.digest } : {}),
      ...(spec.push ? { push: spec.push } : {}),
      // Inline rows are this request's own: a worker takes them only if the lease runs out.
      status: inline ? 'sending' : 'pending',
      attempts: inline ? 1 : 0,
      sendAfter: now,
      ...(inline ? { leaseUntil: new Date(now.getTime() + LEASE_MS) } : {}),
      purgeAt: new Date(now.getTime() + KEPT_MS),
    });
    row.setACL(new Parse.ACL());
    return row;
  });
  await Parse.Object.saveAll(rows, { ...master, batchSize: 50 });
  if (inline) await deliverRows(Parse, deps, rows, now);
}

/** Sends claimed rows, a few at a time. */
export async function deliverRows(
  Parse: ParseSdk,
  deps: CloudDeps,
  rows: ParseObject[],
  now: Date = new Date(),
) {
  await mapLimit(rows, AT_ONCE, (row) =>
    deliverOne(Parse, deps, row, now).catch((err: unknown) => {
      deps.logger.warn({ err: (err as Error).message }, 'Delivery failed');
    }),
  );
}

/**
 * One row: each part that succeeds is removed, so a retry sends only what is
 * left (an email already sent is never sent twice for a failed push).
 */
async function deliverOne(Parse: ParseSdk, deps: CloudDeps, row: ParseObject, now: Date) {
  let unfinished = false;
  let wait: number | undefined;

  const email = row.get('email') as QueuedEmail | undefined;
  if (email) {
    try {
      await deps.mailer.send(renderEmail(email));
      row.unset('email');
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message, kind: email.kind }, 'Notification failed');
      unfinished = true;
    }
  }

  const digest = row.get('digest') as QueuedDigestItem | undefined;
  const trip = row.get('trip') as ParseObject | undefined;
  if (digest && trip) {
    try {
      await addToDigest(Parse, { user: row.get('user') as ParseUser, trip, ...digest }, now);
      row.unset('digest');
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Digest item not kept');
      unfinished = true;
    }
  } else if (digest) row.unset('digest');

  const push = row.get('push') as { message: PushMessage; phones: string[] } | undefined;
  if (push) {
    const phones = await phonesByIds(Parse, push.phones, now);
    const report = await deliverPush(Parse, deps, [{ phones, message: push.message }]);
    if (report.failed.length) {
      row.set('push', { ...push, phones: report.failed });
      unfinished = true;
      wait = report.retryAfterMs;
    } else row.unset('push');
  }

  const attempts = (row.get('attempts') as number | undefined) ?? 1;
  if (!unfinished) row.set('status', 'sent');
  else if (attempts >= MAX_ATTEMPTS) row.set('status', 'failed');
  else
    row.set({
      status: 'pending',
      sendAfter: new Date(Math.max(now.getTime(), Date.now()) + (wait ?? RETRY_MS * attempts)),
    });
  row.unset('leaseUntil');
  row.unset('claim');
  await row.save(null, master);
}

/**
 * The worker's delivery loop: claims due rows (safety first, then the oldest)
 * in batches and sends them, until none are due. A row whose lease ran out
 * (a worker stopped mid-way) is claimed again.
 */
export async function runDeliveries(ctx: DeliveryContext, now: Date = new Date()) {
  let sent = 0;
  for (let round = 0; round < 40; round++) {
    const rows = await claimDeliveries(ctx, now);
    if (!rows.length) break;
    await deliverRows(ctx.Parse, ctx.deps, rows, now);
    sent += rows.length;
  }
  return sent;
}

async function claimDeliveries({ Parse, db }: DeliveryContext, now: Date) {
  const at = new Date(Math.max(now.getTime(), Date.now()));
  const due = {
    $or: [
      { status: 'pending', sendAfter: { $lte: now } },
      { status: 'sending', leaseUntil: { $lt: at } },
    ],
  };
  const collection = db.collection<{ _id: string }>('Delivery');
  const ids = (
    await collection
      .find(due)
      .sort({ priority: 1, sendAfter: 1 })
      .limit(BATCH)
      .project<{ _id: string }>({ _id: 1 })
      .toArray()
  ).map((d) => d._id);
  if (!ids.length) return [];
  const claim = randomUUID();
  // Only rows still due when the update runs: another worker's claim in between wins.
  await collection.updateMany(
    { _id: { $in: ids }, ...due },
    {
      $set: {
        status: 'sending',
        claim,
        leaseUntil: new Date(at.getTime() + LEASE_MS),
        _updated_at: at,
      },
      $inc: { attempts: 1 },
    },
  );
  return (await new Parse.Query('Delivery')
    .equalTo('claim', claim)
    .limit(BATCH)
    .find(master)) as ParseObject[];
}
