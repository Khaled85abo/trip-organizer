import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { advanceTripStatuses, type JobContext } from '../src/worker/jobs';
import {
  expectReason,
  lunch,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** Archived trips: kept for their members, closed to planning (docs/04-features.md#archive-and-memories). */
let t: TestServer;
let mongo: MongoClient;
let jobs: JobContext;
let owner: TestUser;
let anna: TestUser;
let tripId: string;

const status = async () =>
  (await t.api('GET', `/classes/Trip/${tripId}`, { session: anna.session })).body.status;

beforeAll(async () => {
  t = await startTestServer();
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  jobs = { Parse: t.server.parse, db: mongo.db(), deps: t.deps };
  [owner, anna] = await Promise.all([t.signIn('olivia'), t.signIn('anna')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  // Sent before the trip is archived, accepted after (security-review-2.md, S37).
  await t.ok('inviteMembers', { tripId, emails: ['late@example.test'] }, owner.session);
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

describe('archiving', () => {
  it('happens 14 days after the last day, not before', async () => {
    // The trip runs 18–20 June 2027.
    await advanceTripStatuses(jobs, new Date('2027-06-18T08:00:00Z'));
    await advanceTripStatuses(jobs, new Date('2027-06-22T08:00:00Z'));
    expect(await status()).toBe('wrapped');
    await advanceTripStatuses(jobs, new Date('2027-07-02T08:00:00Z'));
    expect(await status()).toBe('wrapped');
    await advanceTripStatuses(jobs, new Date('2027-07-06T08:00:00Z'));
    expect(await status()).toBe('archived');
    // Still there, for its members, a year on.
    await advanceTripStatuses(jobs, new Date('2028-07-06T08:00:00Z'));
    expect(await status()).toBe('archived');
  });

  it('closes plans, answers, invitations, help and shared locations', async () => {
    expectReason(await t.call('saveActivity', lunch(tripId), owner.session), 'TRIP_ARCHIVED');
    expectReason(
      await t.call('inviteMembers', { tripId, emails: ['new@example.test'] }, owner.session),
      'TRIP_ARCHIVED',
    );
    expectReason(
      await t.call('askForHelp', { tripId, kind: 'other', message: 'Hello?' }, anna.session),
      'TRIP_ARCHIVED',
    );
    expectReason(
      await t.call(
        'shareLocation',
        {
          tripId,
          audience: { guides: true, everyone: false, members: [] },
          minutes: 30,
          location: { lat: 59.3, lng: 18 },
        },
        anna.session,
      ),
      'TRIP_ARCHIVED',
    );
    // Nor through the functions that save with the master key (S37).
    expectReason(
      await t.call('updateTrip', { tripId, title: { default: 'Renamed later' } }, owner.session),
      'TRIP_ARCHIVED',
    );
    expectReason(
      await t.call('setTripCover', { tripId, uploadId: null }, owner.session),
      'TRIP_ARCHIVED',
    );
    expectReason(
      await t.call('setTripSceneSet', { tripId, setId: null }, owner.session),
      'TRIP_ARCHIVED',
    );
    const late = await t.signIn('late', { organizer: false });
    expectReason(
      await t.call('acceptInvitation', { token: t.inviteTokenFor(late.email) }, late.session),
      'TRIP_ARCHIVED',
    );
    // Not through REST either.
    const edit = await t.api('PUT', `/classes/Trip/${tripId}`, {
      session: owner.session,
      body: { title: { default: 'Renamed later' } },
    });
    expect(edit.body.error).toBe('TRIP_ARCHIVED');
  });

  it('keeps taking photos, for the memories', async () => {
    const uploadId = await t.uploaded(anna.session, tripId, 'photo');
    const { photoId } = await t.ok(
      'addPhoto',
      { tripId, uploadId, caption: 'A year later' },
      anna.session,
    );
    expect(photoId).toBeTruthy();
  });

  it('can be reopened by an organizer for 14 more days, and archived again by hand', async () => {
    // A trip that ended in January: the worker archives it on its next run.
    const past = (
      await t.ok(
        'createTrip',
        { ...sampleTrip, startDate: '2026-01-10', endDate: '2026-01-12' },
        owner.session,
      )
    ).tripId;
    await t.join(past, owner, anna);
    const statusOf = async () =>
      (await t.api('GET', `/classes/Trip/${past}`, { session: anna.session })).body.status;
    const now = Date.now();
    await advanceTripStatuses(jobs, new Date(now));
    expect(await statusOf()).toBe('archived');

    expect(
      (await t.call('setTripArchived', { tripId: past, archived: false }, anna.session)).code,
    ).toBe(119);
    const reopened = await t.ok(
      'setTripArchived',
      { tripId: past, archived: false },
      owner.session,
    );
    expect(reopened.status).toBe('wrapped');
    await t.ok(
      'saveActivity',
      lunch(past, { startAt: '2026-01-11T10:30:00.000Z', choiceDeadline: undefined }),
      owner.session,
    );

    await advanceTripStatuses(jobs, new Date(now + 3 * 24 * 3600_000));
    expect(await statusOf()).toBe('wrapped');
    await advanceTripStatuses(jobs, new Date(now + 15 * 24 * 3600_000));
    expect(await statusOf()).toBe('archived');

    await t.ok('setTripArchived', { tripId: past, archived: false }, owner.session);
    await t.ok('setTripArchived', { tripId: past, archived: true }, owner.session);
    expect(await statusOf()).toBe('archived');
  });
});
