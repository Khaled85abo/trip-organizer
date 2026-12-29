import {
  afterDecision,
  canChangeReceipt,
  canTakeBackReceipt,
  decideReceiptsInputSchema,
  MAX_RECEIPTS_PER_MEMBER,
  objectIdSchema,
  receiptIdInputSchema,
  RECEIPTS_KEPT_DAYS,
  saveReceiptInputSchema,
  saveReceiptRulesInputSchema,
  type ReceiptRules,
  type ReceiptStatus,
  type StoredFile,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { exportPath } from '../../files/exportLink';
import { mediaSigningSecret } from '../../files/store';
import {
  assertWritable,
  audit,
  findAll,
  keyedLock,
  master,
  memberPrivateAcl,
  objectAccess,
  organizerAccess,
  organizerUsers,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { claimUpload, deleteStoredFiles, registerFileClass, storedFilesOf } from '../files/files';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Receipts the organizers pay back (docs/plans/in-good-company.md, section 7).
 * Off until they turn it on. A receipt is read by its member and the
 * organizers; the organizers decide, and its member hears of it in the bell.
 * No money moves here. Ninety days after the trip is archived the worker
 * deletes them with their pictures, so deciding stays possible on an archived
 * trip, and sending does not.
 */
const DUPLICATE_VALUE = 137;
const idOf = (row: ParseObject, field: string) => (row.get(field) as ParseObject).id!;

export function registerReceipts(Parse: ParseSdk, deps: CloudDeps) {
  registerFileClass('Receipt', 'file');
  const lock = keyedLock();

  Parse.Cloud.define('saveReceiptRules', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, rules } = parseInput(saveReceiptRulesInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    if (rules) {
      const kept: ReceiptRules = {
        currency: rules.currency,
        ...(rules.note ? { note: rules.note } : {}),
      };
      trip.set('receipts', kept);
    } else trip.unset('receipts');
    await trip.save(null, master);
    return { on: Boolean(rules) };
  });

  Parse.Cloud.define('saveReceipt', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveReceiptInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, input.tripId, user);
    assertWritable(trip);
    // Numbers are given one at a time, and a decision does not cross a change.
    const release = await lock(input.tripId);
    try {
      let receipt: ParseObject;
      if (input.receiptId) {
        receipt = await ofTrip(input.receiptId, trip);
        if (idOf(receipt, 'tripMember') !== member.id)
          throw forbidden('Only its member can change a receipt.');
        if (!canChangeReceipt(receipt.get('status') as ReceiptStatus))
          throw invalid('RECEIPT_DECIDED');
      } else {
        if (!trip.get('receipts')) throw invalid('RECEIPTS_OFF');
        const mine = await new Parse.Query('Receipt')
          .equalTo('trip', trip)
          .equalTo('tripMember', member)
          .count(master);
        if (mine >= MAX_RECEIPTS_PER_MEMBER) throw invalid('TOO_MANY_RECEIPTS');
        const last = await new Parse.Query('Receipt')
          .equalTo('trip', trip)
          .descending('number')
          .first(master);
        receipt = new Parse.Object('Receipt');
        receipt.set({
          trip,
          tripMember: member,
          status: 'sent' satisfies ReceiptStatus,
          number: ((last?.get('number') as number | undefined) ?? 0) + 1,
        });
        receipt.setACL(memberPrivateAcl(Parse, input.tripId, user));
      }

      const before = receipt.get('file') as StoredFile | undefined;
      if (input.uploadId)
        receipt.set(
          'file',
          await claimUpload(Parse, {
            uploadId: input.uploadId,
            user,
            tripId: input.tripId,
            purposes: ['document'],
            claimedBy: { className: 'Receipt' },
          }),
        );
      receipt.set({
        amount: input.amount,
        currency: input.currency,
        what: input.what,
        day: input.day,
      });
      if (input.note) receipt.set('note', input.note);
      else receipt.unset('note');
      await saveNumbered(receipt);
      if (input.uploadId && before) await deleteStoredFiles(deps, [before]);
      return { receiptId: receipt.id!, number: receipt.get('number') as number };
    } finally {
      release();
    }
  });

  /** Taken back by its member, also on an archived trip: what is not decided stays theirs. */
  Parse.Cloud.define('deleteReceipt', async (request) => {
    const user = requireUser(Parse, request.user);
    const { receiptId } = parseInput(receiptIdInputSchema, request.params);
    const { object, member, trip } = await objectAccess(Parse, 'Receipt', receiptId, user);
    if (idOf(object, 'tripMember') !== member.id)
      throw forbidden('Only its member can take a receipt back.');
    const release = await lock(trip.id!);
    try {
      const receipt = await ofTrip(receiptId, trip);
      if (!canTakeBackReceipt(receipt.get('status') as ReceiptStatus))
        throw invalid('RECEIPT_DECIDED');
      await receipt.destroy(master);
      await deleteStoredFiles(deps, storedFilesOf(receipt, 'file'));
      return { deleted: true };
    } finally {
      release();
    }
  });

  /** One decision for one receipt, or for several at once (everything approved is paid back). */
  Parse.Cloud.define('decideReceipts', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(decideReceiptsInputSchema, request.params);
    const { trip, member } = await organizerAccess(Parse, input.tripId, user);
    const release = await lock(input.tripId);
    try {
      const ids = [...new Set(input.receiptIds)];
      const receipts = await new Parse.Query('Receipt')
        .equalTo('trip', trip)
        .containedIn('objectId', ids)
        .include('tripMember.user')
        .limit(100)
        .find(master);
      if (receipts.length !== ids.length) throw notFound();
      // An organizer's own receipt is for another organizer, where there is one (D11).
      if (
        receipts.some((r) => idOf(r, 'tripMember') === member.id) &&
        (await organizerUsers(Parse, trip)).some((other) => other.id !== user.id)
      )
        throw invalid('OWN_RECEIPT');

      const now = new Date();
      for (const receipt of receipts) {
        const status = afterDecision(receipt.get('status') as ReceiptStatus, input.decision);
        // Decided by somebody else in the meantime: nothing is changed, for any of them.
        if (!status) throw invalid('RECEIPT_DECIDED');
        receipt.set({ status, decidedBy: member, decidedAt: now });
        if (input.decision === 'decline') receipt.set('reason', input.reason!);
        else receipt.unset('reason');
      }
      await Parse.Object.saveAll(receipts, master);
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: `receipts.${input.decision}`,
        target: receipts.map((r) => r.get('number') as number).join(','),
      });

      // One line in the bell per member, however many of theirs were decided.
      if (input.decision !== 'undo') {
        const byMember = Map.groupBy(receipts, (r) => idOf(r, 'tripMember'));
        byMember.delete(member.id!);
        for (const own of byMember.values()) {
          await notify(Parse, deps, {
            users: [
              (own[0]!.get('tripMember') as ParseObject).get('user') as ParseUser | undefined,
            ],
            trip,
            kind: 'receipt_decided',
            payload: {
              tripId: trip.id,
              status: own[0]!.get('status') as ReceiptStatus,
              what: own[0]!.get('what') as string,
              /** How many others of theirs were decided with it. */
              more: own.length - 1,
            },
          });
        }
      }
      return { decided: receipts.length };
    } finally {
      release();
    }
  });

  /** One file for finance: the list and the pictures of what was approved or paid back. */
  Parse.Cloud.define('receiptsFileLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.strictObject({ tripId: objectIdSchema }), request.params);
    await organizerAccess(Parse, tripId, user);
    return { path: exportPath(mediaSigningSecret(deps.config), 'receipts', tripId, user.id!) };
  });

  /** Another server may have given the number away a moment ago: then the next one. */
  async function saveNumbered(receipt: ParseObject) {
    for (let tries = 0; ; tries++) {
      try {
        await receipt.save(null, master);
        return;
      } catch (err) {
        if ((err as { code?: number }).code !== DUPLICATE_VALUE || !receipt.isNew() || tries > 5)
          throw err;
        receipt.increment('number');
      }
    }
  }
  const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Receipt not found.');
  /** Read again behind the lock: it may have been decided a moment ago. */
  async function ofTrip(receiptId: string, trip: ParseObject) {
    const receipt = await new Parse.Query('Receipt').get(receiptId, master).catch(() => null);
    if (!receipt || idOf(receipt, 'trip') !== trip.id) throw notFound();
    return receipt;
  }
}

/** Receipts of trips archived 90 days ago are deleted with their pictures (D12; worker job). */
export async function purgeReceipts(
  Parse: ParseSdk,
  deps: CloudDeps,
  now = new Date(),
): Promise<number> {
  const old = await findAll(
    new Parse.Query('Receipt').matchesQuery(
      'trip',
      new Parse.Query('Trip')
        .equalTo('status', 'archived')
        .lessThanOrEqualTo(
          'archivedAt',
          new Date(now.getTime() - RECEIPTS_KEPT_DAYS * 24 * 3600_000),
        ),
    ),
  );
  if (!old.length) return 0;
  await deleteStoredFiles(
    deps,
    old.flatMap((row) => storedFilesOf(row, 'file')),
  );
  await Parse.Object.destroyAll(old, master);
  for (const [tripId, rows] of Map.groupBy(old, (row) => idOf(row, 'trip'))) {
    await audit(Parse, {
      trip: Parse.Object.extend('Trip').createWithoutData(tripId) as ParseObject,
      actorType: 'system',
      action: 'purge',
      target: `${rows.length} receipts`,
    });
  }
  return old.length;
}
