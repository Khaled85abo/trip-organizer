import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { VenueRequestRow, VenueView } from '@trip-organizer/shared';
import {
  expectReason,
  lunch,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** Asking several venues (docs/plans/well-prepared.md, section 4). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let tripId: string;
let lunchId: string;
let requestId: string;

const day = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * day).toISOString();
const linkTo = (email: string) => {
  const mail = [...t.mailer.outbox].reverse().find((m) => m.to === email && m.text.includes('/q/'));
  return /\/q\/([A-Za-z0-9_-]{43})/.exec(mail?.text ?? '')?.[1] ?? '';
};
const mailsTo = (email: string) => t.mailer.outbox.filter((m) => m.to === email);
const list = async () =>
  (await t.ok('venueRequests', { tripId }, owner.session)) as VenueRequestRow[];
const view = async (token: string) => (await t.ok('venueView', { token })) as VenueView;
const question = (extra: object = {}) => ({
  tripId,
  title: 'Lunch by the harbour',
  startAt: inDays(20),
  people: 24,
  venues: [{ name: 'Sjökrogen', email: 'Kitchen@Sjokrogen.test', locale: 'sv' }],
  ...extra,
});
const menu = [
  {
    id: 'main',
    title: { default: 'Main course' },
    dishes: [
      { id: 'soup', name: { default: 'Lentil soup' }, allergens: [], diets: ['vegan'] },
      { id: 'cake', name: { default: 'Almond cake' }, allergens: ['tree_nuts'], diets: [] },
    ],
  },
];

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, cleo] = (await Promise.all(
    ['olivia', 'anna', 'ben', 'cleo'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben, cleo]) await t.join(tripId, owner, user);
  lunchId = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: inDays(20), choiceDeadline: inDays(15) }),
      owner.session,
    )
  ).activityId;
  const share = async (user: TestUser, profile: object, partners: boolean) => {
    await t.ok('saveTravelProfile', profile, user.session);
    await t.ok(
      'setConsent',
      { tripId, organizers: true, partners, partnerNames: true },
      user.session,
    );
  };
  await share(anna, { allergies: [{ code: 'tree_nuts', severity: 'severe' }] }, true);
  await share(ben, { dietType: 'vegan', alcohol: 'no' }, true);
  // Cleo's needs stay with the organizers.
  await share(cleo, { allergies: [{ code: 'milk', severity: 'allergy' }] }, false);
});
afterAll(async () => {
  await t?.close();
});

describe('asking several venues', () => {
  it('writes to each venue in its language, with a link of its own', async () => {
    const asked = await t.ok(
      'askVenues',
      question({
        activityId: lunchId,
        budget: { amount: 250, currency: 'SEK' },
        wishes: 'A table outside if it is warm',
        withNeeds: true,
        contact: { phone: '+46 70 123 45 67' },
        venues: [
          { name: 'Sjökrogen', email: 'Kitchen@Sjokrogen.test', locale: 'sv' },
          { name: 'Chez Nous', email: 'bonjour@cheznous.test', locale: 'fr' },
          { name: 'Hafen', email: 'hallo@hafen.test', locale: 'de' },
        ],
      }),
      owner.session,
    );
    requestId = asked.requestId;
    const mail = mailsTo('bonjour@cheznous.test')[0]!;
    expect(mail.subject).toBe('Lunch by the harbour : avez-vous de la place pour nous ?');
    expect(mail.text).toContain('/fr/q/');
    // The trip's name and its members are not the venue's business.
    expect(mail.text).not.toContain(sampleTrip.title.default);
    expect(new Set(['kitchen@sjokrogen.test', 'bonjour@cheznous.test'].map(linkTo)).size).toBe(2);
    expect((await list())[0]!.asks.map((a) => [a.name, a.emailed, a.openedAt])).toEqual([
      ['Sjökrogen', true, null],
      ['Chez Nous', true, null],
      ['Hafen', true, null],
    ]);
  });

  it('is for organizers, and the rows for nobody', async () => {
    expect((await t.call('askVenues', question(), anna.session)).code).toBe(119);
    expect((await t.call('venueRequests', { tripId }, anna.session)).code).toBe(119);
    for (const className of ['VenueRequest', 'VenueAsk'])
      for (const session of [owner.session, anna.session])
        expect((await t.api('GET', `/classes/${className}`, { session })).status).not.toBe(200);
  });

  it('shows the venue the needs as numbers, from those who agreed', async () => {
    const seen = await view(linkTo('kitchen@sjokrogen.test'));
    expect(seen).toMatchObject({
      venue: 'Sjökrogen',
      title: 'Lunch by the harbour',
      people: 24,
      budget: { amount: 250, currency: 'SEK' },
      meal: true,
      state: 'open',
      answer: null,
      contact: { phone: '+46 70 123 45 67' },
    });
    expect(seen.needs).toEqual({
      diets: [{ diet: 'vegan', count: 1 }],
      allergies: [{ code: 'tree_nuts', severe: true, count: 1 }],
      intolerances: [],
      alcoholFree: 1,
      access: [],
      // Cleo, and the organizer, who has said nothing.
      notShared: 2,
    });
    const text = JSON.stringify(seen).toLowerCase();
    for (const secret of ['anna', 'ben', 'cleo', 'milk', tripId.toLowerCase()])
      expect(text).not.toContain(secret);
    expect((await list())[0]!.asks[0]!.openedAt).not.toBeNull();
  });

  it('takes answers, and changed ones, and tells the organizers once', async () => {
    const krogen = linkTo('kitchen@sjokrogen.test');
    const answer = {
      can: true,
      price: { amount: 235, currency: 'SEK' },
      courses: menu,
      message: 'The terrace is yours',
      until: inDays(5).slice(0, 10),
    };
    await t.ok('answerVenue', { token: krogen, answer });
    await t.ok('answerVenue', {
      token: krogen,
      answer: { ...answer, price: { amount: 230, currency: 'SEK' } },
    });
    await t.ok('answerVenue', {
      token: linkTo('hallo@hafen.test'),
      answer: { can: false, message: 'Leider voll' },
    });
    const [row] = await list();
    // Anna, Ben and Cleo have needs; the lentil soup suits all three.
    expect(row!.withNeedsCount).toBe(3);
    expect(row!.asks[0]).toMatchObject({
      suits: 3,
      answer: { can: true, price: { amount: 230 }, message: 'The terrace is yours' },
    });
    expect(row!.asks[1]).toMatchObject({ suits: null, answer: null });
    expect(row!.asks[2]).toMatchObject({ suits: null, answer: { can: false } });
    const bell = await t.api('GET', '/classes/Notification', { session: owner.session });
    const rung = (bell.body.results as { kind: string; payload: { venue: string } }[]).filter(
      (n) => n.kind === 'venue_answer',
    );
    expect(rung.map((n) => n.payload.venue).sort()).toEqual(['Hafen', 'Sjökrogen']);
  });

  it('gives a venue a new link, and the old one stops', async () => {
    const [row] = await list();
    const old = linkTo('bonjour@cheznous.test');
    const before = mailsTo('bonjour@cheznous.test').length;
    const { url } = await t.ok(
      'venueLink',
      { askId: row!.asks[1]!.id, sendEmail: false },
      owner.session,
    );
    expect(mailsTo('bonjour@cheznous.test')).toHaveLength(before);
    expectReason(await t.call('venueView', { token: old }), 'LINK_INVALID');
    expect((await view(url.split('/').pop())).venue).toBe('Chez Nous');
  });

  it('asks more venues while it is open, each once and eight at most', async () => {
    const more = (names: string[]) =>
      t.call(
        'addVenues',
        {
          requestId,
          venues: names.map((n) => ({ name: n, email: `${n}@venue.test`, locale: 'en' })),
        },
        owner.session,
      );
    expect((await more(['a', 'b'])).result).toEqual({ added: 2 });
    expect((await more(['a'])).result).toEqual({ added: 0 });
    expect((await more(['c', 'd', 'e', 'f'])).code).toBe(142);
    expect((await list())[0]!.asks).toHaveLength(5);
  });

  it('makes the chosen one a partner, moves its menu, and thanks the others', async () => {
    const [row] = await list();
    const [krogen, , hafen] = row!.asks;
    expect((await t.call('chooseVenue', { askId: hafen!.id }, owner.session)).code).toBe(142);
    const token = linkTo('kitchen@sjokrogen.test');
    const frenchMails = mailsTo('bonjour@cheznous.test').length;
    const germanMails = mailsTo('hallo@hafen.test').length;
    expect(await t.ok('chooseVenue', { askId: krogen!.id }, owner.session)).toMatchObject({
      menuMoved: true,
    });

    const partners = await t.api('GET', '/classes/Partner', { session: owner.session });
    expect(partners.body.results).toHaveLength(1);
    expect(partners.body.results[0]).toMatchObject({
      name: 'Sjökrogen',
      type: 'restaurant',
      contact: { email: 'kitchen@sjokrogen.test' },
      locale: 'sv',
    });
    const step = await t.api('GET', `/classes/Activity/${lunchId}`, { session: owner.session });
    expect(step.body.config.courses[0].dishes.map((d: { id: string }) => d.id)).toEqual([
      'soup',
      'cake',
    ]);
    expect(step.body.config.restaurant).toEqual({
      name: 'Sjökrogen',
      email: 'kitchen@sjokrogen.test',
    });

    expect(mailsTo('kitchen@sjokrogen.test').at(-1)!.text).toContain('Inget är bokat');
    expect(mailsTo('bonjour@cheznous.test')).toHaveLength(frenchMails + 1);
    // Hafen said no already: nothing more to tell them.
    expect(mailsTo('hallo@hafen.test')).toHaveLength(germanMails);

    expect((await view(token)).state).toBe('chosen');
    const other = await view(linkTo('a@venue.test'));
    // Not chosen: the page says so, without the group's needs and wishes.
    expect(other).toMatchObject({ state: 'closed', needs: null, wishes: '' });
    expectReason(
      await t.call('answerVenue', { token, answer: { can: false } }),
      'VENUE_REQUEST_CLOSED',
    );
    expectReason(
      await t.call('chooseVenue', { askId: row!.asks[1]!.id }, owner.session),
      'VENUE_REQUEST_CLOSED',
    );
  });

  it('keeps to five open requests, and lets one be called off and deleted', async () => {
    const open: string[] = [];
    for (let i = 0; i < 5; i++)
      open.push(
        (
          await t.ok(
            'askVenues',
            question({ venues: [{ name: `V${i}`, email: `v${i}@venue.test`, locale: 'en' }] }),
            owner.session,
          )
        ).requestId,
      );
    expectReason(await t.call('askVenues', question(), owner.session), 'TOO_MANY_VENUE_REQUESTS');
    expect((await t.call('deleteVenueRequest', { requestId: open[0] }, owner.session)).code).toBe(
      142,
    );
    await t.ok('closeVenueRequest', { requestId: open[0] }, owner.session);
    expect(mailsTo('v0@venue.test')).toHaveLength(2);
    expect((await view(linkTo('v1@venue.test'))).needs).toBeNull();
    await t.ok('deleteVenueRequest', { requestId: open[0] }, owner.session);
    expect((await list()).map((r) => r.id)).not.toContain(open[0]);
  });
});
