/**
 * The guide's demo trip (docs/plans/guide.md, 5.1): the cast of the guide's
 * story on fixed dates, so every recording of the guide's screens reads the same
 * (docs/plans/guide-live-screens.md).
 *
 *   npm run infra:up && npm run dev   # in one terminal
 *   npm run guide:seed                # in another
 *
 * Everyone in it is fiction: the personas of docs/01-vision.md with `.test`
 * addresses, invented businesses (the demo seed's restaurant and hotel are
 * real places on Sandhamn), phone numbers from the ranges PTS keeps for
 * fiction, and paintings instead of photos. The trip runs Friday 11 and
 * Saturday 12 June 2027; Nora is invited and never joins, for the invitation
 * page. The recording sets the browser's clock to the moment each topic shows.
 *
 * Each run starts over: it deletes the personas' accounts and every object of
 * their trips with the master key, then builds the trip again. Development
 * only: it signs in with `devSignIn` and uses the development master key.
 * What the recording needs (ids, the partner link, a pending invitation) goes
 * to `e2e/guide/.state.json`.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonedDateTimeToUtc } from '@trip-organizer/shared';
import { seedScenes } from './seed-scenes';
import { demoWifi, translatable, words } from '../apps/web/content/guide/words';
import { assertLocalServer } from './local-only';

const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const MASTER_KEY = process.env.PARSE_MASTER_KEY ?? 'dev-master-key-not-for-production';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const TZ = 'Europe/Stockholm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLATES = join(ROOT, 'apps/web/public/weather/temporary');
export const GUIDE_STATE = join(ROOT, 'e2e/guide/.state.json');

assertLocalServer(PARSE);

/** The cast. Ahmed is the story's hero; Nora is invited and never joins (the invitation page). */
export const cast = {
  sara: { email: 'sara@kickoff.test', name: 'Sara Berg' },
  ahmed: { email: 'ahmed@kickoff.test', name: 'Ahmed Haddad' },
  jonas: { email: 'jonas@kickoff.test', name: 'Jonas Ek' },
  maja: { email: 'maja@kickoff.test', name: 'Maja Holm' },
  erik: { email: 'erik@kickoff.test', name: 'Erik Sund' },
  lina: { email: 'lina@kickoff.test', name: 'Lina Nyberg' },
  omar: { email: 'omar@kickoff.test', name: 'Omar Saleh' },
  elin: { email: 'elin@kickoff.test', name: 'Elin Strand' },
  johan: { email: 'johan@kickoff.test', name: 'Johan Lund' },
  nora: { email: 'nora@kickoff.test', name: 'Nora Åberg' },
} as const;
type CastKey = keyof typeof cast;
/** Invited and never joining: their invitation is the one the guide shows. */
const invitee: CastKey = 'nora';

/** Fiction-only numbers (PTS: 070-174 06 05–99 and 08-46 50 04 00–99). */
const phones = {
  sara: '+46 70 174 06 10',
  jonas: '+46 70 174 06 11',
  ahmed: '+46 70 174 06 12',
  leila: '+46 70 174 06 13',
  restaurant: '+46 8 46 50 04 10',
  clinic: '+46 8 46 50 04 20',
};

/** Places, with positions for the map and the weather. */
const places = {
  stromkajen: {
    name: 'Strömkajen',
    address: 'Strömkajen, Stockholm',
    geo: { lat: 59.3297, lng: 18.0762 },
  },
  harbour: { name: 'Sandhamn harbour', geo: { lat: 59.2879, lng: 18.9106 } },
  restaurant: {
    name: 'Krog Ankaret',
    address: 'Hamnen 4, Sandhamn',
    geo: { lat: 59.2887, lng: 18.9093 },
  },
  hotel: {
    name: 'Hotell Fyrvaktaren',
    address: 'Fyrstigen 2, Sandhamn',
    geo: { lat: 59.2868, lng: 18.9142 },
  },
  kayak: { name: 'Kayak rental at the harbour', geo: { lat: 59.2874, lng: 18.9121 } },
};
const SANDHAMN = { lat: 59.2878, lng: 18.9118 };

interface Session {
  key: CastKey;
  email: string;
  session: string;
  userId: string;
}

async function rest<T = unknown>(
  path: string,
  body: unknown,
  {
    session,
    method = 'POST',
    masterKey = false,
  }: { session?: string; method?: string; masterKey?: boolean } = {},
): Promise<T> {
  const res = await fetch(`${PARSE}${path}`, {
    method,
    headers: {
      'X-Parse-Application-Id': APP_ID,
      'Content-Type': 'application/json',
      ...(session ? { 'X-Parse-Session-Token': session } : {}),
      ...(masterKey ? { 'X-Parse-Master-Key': MASTER_KEY } : {}),
    },
    ...(method === 'GET' || method === 'DELETE' ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json()) as { error?: string; result?: T } & T;
  if (!res.ok) throw new Error(`${method} ${path}: ${json.error ?? res.status}`);
  return (json.result ?? json) as T;
}

const call = <T = unknown>(fn: string, params: unknown, who: Session) =>
  rest<T>(`/functions/${fn}`, params, { session: who.session });

const master = <T = unknown>(path: string, method = 'GET', body?: unknown) =>
  rest<T>(path, body, { method, masterKey: true });

/** Deletes the personas and everything of the trips they belong to (development only). */
async function resetGuideData() {
  const emails = Object.values(cast).map((c) => c.email);
  const where = (q: unknown) => `where=${encodeURIComponent(JSON.stringify(q))}`;
  const { results: users } = await master<{ results: { objectId: string }[] }>(
    `/users?${where({ email: { $in: emails } })}&limit=100`,
  );
  if (!users.length) return;
  const userPointers = users.map((u) => ({
    __type: 'Pointer',
    className: '_User',
    objectId: u.objectId,
  }));
  const { results: memberships } = await master<{ results: { trip: { objectId: string } }[] }>(
    `/classes/TripMember?${where({ user: { $in: userPointers } })}&limit=1000&keys=trip`,
  );
  const tripIds = [...new Set(memberships.map((m) => m.trip.objectId))];
  if (tripIds.length) {
    const tripPointers = tripIds.map((id) => ({
      __type: 'Pointer',
      className: 'Trip',
      objectId: id,
    }));
    const { results: schemas } = await master<{
      results: {
        className: string;
        fields: Record<string, { type: string; targetClass?: string }>;
      }[];
    }>('/schemas');
    for (const schema of schemas) {
      if (schema.fields.trip?.type !== 'Pointer' || schema.fields.trip.targetClass !== 'Trip')
        continue;
      for (;;) {
        const { results } = await master<{ results: { objectId: string }[] }>(
          `/classes/${schema.className}?${where({ trip: { $in: tripPointers } })}&limit=500&keys=objectId`,
        );
        if (!results.length) break;
        await master('/batch', 'POST', {
          requests: results.map((r) => ({
            method: 'DELETE',
            path: `/parse/classes/${schema.className}/${r.objectId}`,
          })),
        });
      }
    }
    for (const id of tripIds) {
      const { results: roles } = await master<{ results: { objectId: string }[] }>(
        `/roles?${where({ name: { $regex: `^trip_${id}_` } })}&limit=100`,
      );
      for (const role of roles) await master(`/roles/${role.objectId}`, 'DELETE');
      await master(`/classes/Trip/${id}`, 'DELETE');
    }
  }
  const owned = where({ owner: { $in: userPointers } });
  for (const className of ['TravelProfile', 'Notification']) {
    const { results } = await master<{ results: { objectId: string }[] }>(
      `/classes/${className}?${owned}&limit=500&keys=objectId`,
    ).catch(() => ({ results: [] as { objectId: string }[] }));
    for (const r of results) await master(`/classes/${className}/${r.objectId}`, 'DELETE');
  }
  for (const user of users) await master(`/users/${user.objectId}`, 'DELETE');
  console.log(`  Removed ${users.length} personas and ${tripIds.length} trips from the last run.`);
}

/** A persona's session through the development sign-in, with their name on the account. */
async function signIn(key: CastKey): Promise<Session> {
  const { email, name } = cast[key];
  const { sessionToken, userId } = await rest<{ sessionToken: string; userId: string }>(
    '/functions/devSignIn',
    { email, locale: 'en' },
  );
  await rest(`/users/${userId}`, { displayName: name }, { session: sessionToken, method: 'PUT' });
  return { key, email, session: sessionToken, userId };
}

async function newestMail(email: string): Promise<string | null> {
  const search = (await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`,
  ).then((r) => r.json())) as { messages?: { ID: string }[] };
  return search.messages?.[0]?.ID ?? null;
}

/** The invitation token in the first email to an address after `mark`. */
async function invitationToken(email: string, mark: string | null): Promise<{ token: string }> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = (await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`,
    ).then((r) => r.json())) as { messages?: { ID: string }[] };
    for (const message of search.messages ?? []) {
      if (message.ID === mark) break;
      const full = (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`).then((r) =>
        r.json(),
      )) as {
        Text?: string;
      };
      const token = full.Text?.match(/\/invite\/([A-Za-z0-9_-]{43})/)?.[1];
      if (token) return { token };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No new invitation email for ${email} in Mailpit.`);
}

async function upload(who: Session, tripId: string, file: string, purpose: 'cover' | 'photo') {
  const form = new FormData();
  form.append(
    'file',
    new Blob([new Uint8Array(await readFile(file))], { type: 'image/webp' }),
    'painting.webp',
  );
  const res = await fetch(`${new URL(PARSE).origin}/uploads?tripId=${tripId}&purpose=${purpose}`, {
    method: 'POST',
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': who.session },
    body: form,
  });
  const json = (await res.json()) as { uploadId?: string; error?: string };
  if (!json.uploadId) throw new Error(`Upload failed: ${json.error ?? res.status}`);
  return json.uploadId;
}

const at = (date: string, time: string) => zonedDateTimeToUtc(date, time, TZ).toISOString();
const t = translatable;
/** Facilities a step has (docs/04-features.md, access and health). */
const offers = (kinds: string[]) => kinds.map((kind) => ({ kind, status: 'yes' }));

const DAY1 = '2027-06-11';
const DAY2 = '2027-06-12';

async function main() {
  console.log('Starting over…');
  await resetGuideData();

  console.log('Signing in the cast…');
  const s = {} as Record<CastKey, Session>;
  for (const key of Object.keys(cast) as CastKey[]) if (key !== invitee) s[key] = await signIn(key);
  const { sara } = s;

  console.log('Sara creates the trip…');
  const { tripId } = await call<{ tripId: string }>(
    'createTrip',
    {
      title: t(words.tripTitle),
      startDate: DAY1,
      endDate: DAY2,
      timeZone: TZ,
      theme: { id: 'archipelago', mode: 'auto' },
      emoji: '⛵',
      destination: { name: 'Sandhamn', kind: 'coast', geo: SANDHAMN },
    },
    sara,
  );
  await call(
    'updateTrip',
    {
      tripId,
      settings: {
        gamification: false,
        memberPods: true,
        retentionDays: 30,
        currency: 'SEK',
        groupSupport: [
          { kind: 'firstAid', status: 'yes' },
          { kind: 'water', status: 'yes' },
        ],
        contacts: [
          { name: 'Sara Berg', phone: phones.sara, role: 'Organizer' },
          { name: 'Jonas Ek', phone: phones.jonas, role: 'Group guide' },
        ],
        emergency: {
          number: '112',
          hospital: {
            name: 'Skärgårdens hälsocentral',
            address: 'Fyrstigen 9, Sandhamn',
            phone: phones.clinic,
          },
        },
      },
    },
    sara,
  );

  const save = (activity: Record<string, unknown>) =>
    call<{ activityId: string }>('saveActivity', { tripId, ...activity }, sara).then(
      (r) => r.activityId,
    );

  const ids: Record<string, string> = {};
  ids.gathering = await save({
    type: 'gathering',
    title: t(words.gathering),
    facilities: {
      items: offers(['stepFree', 'toilet', 'seating', 'parking']),
      terrain: 'flat',
      walkMeters: 200,
    },
    startAt: at(DAY1, '08:30'),
    location: { ...places.stromkajen, directionsNote: 'By the blue ticket booth' },
    config: {
      instructions: t(words.gatheringInstructions),
      organizerPhone: phones.sara,
    },
  });
  ids.boat = await save({
    type: 'transport',
    title: t(words.boat),
    facilities: { items: offers(['toilet', 'seating', 'shelter', 'firstAid']), terrain: 'flat' },
    startAt: at(DAY1, '09:00'),
    endAt: at(DAY1, '11:00'),
    choiceDeadline: at('2027-06-09', '18:00'),
    location: places.stromkajen,
    config: {
      mode: 'ferry',
      operator: 'Kick-off charter',
      from: { name: 'Strömkajen', geo: places.stromkajen.geo },
      to: { name: 'Sandhamn', geo: places.harbour.geo },
      travel: {
        group: true,
        rideshare: true,
        own: true,
        defaultWay: 'group',
        rideshareNote: t(words.rideshareNote),
        ownNote: t(words.ownNote),
        ownMode: 'ferry',
      },
    },
  });
  ids.briefing = await save({
    type: 'briefing',
    title: t(words.briefing),
    startAt: at(DAY1, '11:15'),
    choiceDeadline: at(DAY1, '11:00'),
    location: places.harbour,
    art: 'shield',
    config: {
      body: t(words.briefingBody),
      requireAck: true,
      ackLabel: t(words.briefingAck),
    },
  });
  ids.lunch = await save({
    type: 'meal',
    title: t(words.lunch),
    facilities: {
      items: offers(['stepFree', 'toilet', 'accessibleToilet', 'seating', 'water']),
      terrain: 'flat',
    },
    startAt: at(DAY1, '12:30'),
    endAt: at(DAY1, '14:00'),
    choiceDeadline: at('2027-06-10', '18:00'),
    location: places.restaurant,
    config: {
      mealKind: 'lunch',
      menuMode: 'choose',
      askDrinks: true,
      kitchenNotes: true,
      restaurant: { name: 'Krog Ankaret', phone: phones.restaurant, email: 'kitchen@ankaret.test' },
      defaultChoice: { dishes: { main: 'roots', dessert: 'sorbet' }, alcohol: 'no' },
      courses: [
        {
          id: 'main',
          title: t(words.mainCourse),
          dishes: [
            {
              id: 'salmon',
              name: t(words.salmon),
              allergens: ['fish'],
              diets: ['gluten_free', 'lactose_free'],
            },
            {
              id: 'soup',
              name: t(words.soup),
              allergens: ['fish', 'crustaceans', 'cereals_gluten', 'milk'],
              diets: [],
            },
            {
              id: 'roots',
              name: t(words.roots),
              allergens: ['sesame'],
              diets: ['vegan', 'gluten_free', 'lactose_free'],
            },
            {
              id: 'chicken',
              name: t(words.chicken),
              allergens: ['tree_nuts', 'milk'],
              diets: ['halal'],
            },
          ],
        },
        {
          id: 'dessert',
          title: t(words.dessert),
          dishes: [
            {
              id: 'cake',
              name: t(words.cake),
              allergens: ['tree_nuts', 'eggs', 'cereals_gluten', 'milk'],
              diets: ['vegetarian'],
            },
            {
              id: 'sorbet',
              name: t(words.sorbet),
              allergens: [],
              diets: ['vegan', 'gluten_free', 'lactose_free'],
            },
          ],
        },
      ],
    },
  });
  ids.freeTime = await save({
    type: 'free_time',
    title: t(words.freeTime),
    facilities: { items: offers(['toilet', 'water']), terrain: 'steep' },
    startAt: at(DAY1, '14:30'),
    endAt: at(DAY1, '17:30'),
    art: 'kayak',
    config: {
      memberPods: true,
      suggestions: [
        {
          id: 'kayak',
          title: t(words.kayak),
          durationMinutes: 120,
          difficulty: 'moderate',
          place: { name: places.kayak.name },
        },
        {
          id: 'sauna',
          title: t(words.sauna),
          durationMinutes: 60,
          difficulty: 'easy',
          place: { name: 'Hotell Fyrvaktaren' },
        },
        {
          id: 'hike',
          title: t(words.hike),
          durationMinutes: 90,
          difficulty: 'easy',
        },
      ],
    },
  });
  ids.spa = await save({
    type: 'ticketed',
    title: t(words.spa),
    facilities: {
      items: offers(['stepFree', 'elevator', 'toilet', 'accessibleToilet', 'seating']),
      terrain: 'flat',
    },
    startAt: at(DAY1, '15:00'),
    endAt: at(DAY1, '17:00'),
    participation: 'opt_in',
    capacity: 6,
    choiceDeadline: at('2027-06-10', '18:00'),
    location: { name: 'Hotell Fyrvaktaren spa', geo: places.hotel.geo },
    art: 'spa',
    config: {
      venue: 'Hotell Fyrvaktaren spa',
      groupTicketCode: 'KICKOFF-SANDHAMN-27',
      whatToBring: [t(words.swimsuit), t(words.flipFlops)],
      slots: [
        { id: 's1500', startAt: at(DAY1, '15:00'), capacity: 2 },
        { id: 's1530', startAt: at(DAY1, '15:30'), capacity: 2 },
        { id: 's1600', startAt: at(DAY1, '16:00'), capacity: 2 },
      ],
    },
  });
  ids.dinner = await save({
    type: 'meal',
    title: t(words.dinner),
    description: t(words.dinnerText),
    easyText: t(words.dinnerEasy),
    facilities: { items: offers(['stepFree', 'toilet', 'seating', 'shelter']), terrain: 'flat' },
    startAt: at(DAY1, '19:00'),
    location: places.restaurant,
    art: 'dinner',
    config: {
      mealKind: 'dinner',
      menuMode: 'set',
      askDrinks: false,
      kitchenNotes: true,
      courses: [],
    },
  });
  ids.breakfast = await save({
    type: 'meal',
    title: t(words.breakfast),
    startAt: at(DAY2, '07:30'),
    endAt: at(DAY2, '09:00'),
    location: places.hotel,
    art: 'coffee',
    config: { mealKind: 'breakfast', menuMode: 'buffet', courses: [] },
  });
  ids.workshop = await save({
    type: 'custom',
    title: t(words.workshop),
    startAt: at(DAY2, '09:30'),
    endAt: at(DAY2, '12:00'),
    location: { ...places.hotel, name: 'Hotell Fyrvaktaren, room Kobben' },
    art: 'workshop',
    wifi: demoWifi,
    config: {
      body: t(words.workshopBody),
      checklist: [t(words.laptop), t(words.charger)],
    },
  });
  ids.boatHome = await save({
    type: 'transport',
    title: t(words.boatHome),
    startAt: at(DAY2, '15:00'),
    endAt: at(DAY2, '17:00'),
    location: places.harbour,
    config: {
      mode: 'ferry',
      operator: 'Kick-off charter',
      from: { name: 'Sandhamn', geo: places.harbour.geo },
      to: { name: 'Strömkajen', geo: places.stromkajen.geo },
    },
  });
  const { actionId: shirtId } = await call<{ actionId: string }>(
    'saveAction',
    {
      tripId,
      kind: 'answer',
      title: t(words.shirt),
      deadline: at('2027-06-07', '18:00'),
      config: {
        fields: [
          {
            id: 'size',
            label: t(words.size),
            type: 'single',
            options: ['S', 'M', 'L', 'XL'].map((size, i) => ({
              id: `o${i + 1}`,
              label: { default: size },
            })),
          },
        ],
      },
    },
    sara,
  );

  console.log('Weather scenes…');
  // No cover photo: the pages keep the theme's calm background, and the recording sets one
  // only for the trip's settings (e2e/guide/story.ts).
  await seedScenes(sara.session, tripId).catch((err: Error) =>
    console.warn(
      `  Scenes skipped: ${err.message} (npm run weather:plates -w @trip-organizer/web)`,
    ),
  );

  console.log('Invitations…');
  const crew: CastKey[] = ['ahmed', 'maja', 'erik', 'lina', 'omar', 'elin', 'johan'];
  const marks = new Map<string, string | null>();
  for (const key of [...crew, 'jonas', invitee] as CastKey[])
    marks.set(key, await newestMail(cast[key].email));
  await call(
    'inviteMembers',
    { tripId, emails: crew.map((k) => cast[k].email), locale: 'en' },
    sara,
  );
  await call(
    'inviteMembers',
    { tripId, emails: [cast.jonas.email], role: 'helper', locale: 'en' },
    sara,
  );
  await call('inviteMembers', { tripId, emails: [cast[invitee].email], locale: 'en' }, sara);
  for (const key of [...crew, 'jonas'] as CastKey[]) {
    const { token } = await invitationToken(cast[key].email, marks.get(key) ?? null);
    await call('acceptInvitation', { token }, s[key]);
  }
  const invitation = await invitationToken(cast[invitee].email, marks.get(invitee) ?? null);

  console.log('Profiles, consent and choices…');
  const profiles: Partial<Record<CastKey, Record<string, unknown>>> = {
    ahmed: {
      allergies: [{ code: 'cereals_gluten', severity: 'severe' }],
      alcohol: 'no',
      accessibility: { restrooms: true },
      emergencyContact: { name: 'Leila Haddad', phone: phones.leila, relation: 'Sister' },
      phone: phones.ahmed,
    },
    jonas: { alcohol: 'no_preference' },
    maja: { dietType: 'vegetarian' },
    erik: { allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }] },
    lina: { dietType: 'vegan', alcohol: 'no' },
    omar: { dietType: 'halal', alcohol: 'no' },
    elin: { intolerances: [{ code: 'milk', severity: 'intolerance' }] },
    johan: { accessibility: { reducedMobility: true } },
  };
  const actions = await rest<{
    results: { objectId: string; moduleKey?: string; activity?: { objectId: string } }[];
  }>(
    `/classes/Action?where=${encodeURIComponent(JSON.stringify({ trip: { __type: 'Pointer', className: 'Trip', objectId: tripId } }))}`,
    undefined,
    { method: 'GET', session: sara.session },
  );
  const actionFor = (activityId: string, key: string) =>
    actions.results.find((a) => a.activity?.objectId === activityId && a.moduleKey === key)
      ?.objectId;

  const lunch: Partial<Record<CastKey, { main: string; dessert: string; alcohol: 'yes' | 'no' }>> =
    {
      jonas: { main: 'salmon', dessert: 'cake', alcohol: 'yes' },
      maja: { main: 'roots', dessert: 'cake', alcohol: 'yes' },
      erik: { main: 'salmon', dessert: 'sorbet', alcohol: 'yes' },
      lina: { main: 'roots', dessert: 'sorbet', alcohol: 'no' },
      omar: { main: 'chicken', dessert: 'sorbet', alcohol: 'no' },
      elin: { main: 'soup', dessert: 'sorbet', alcohol: 'yes' },
    };
  for (const key of ['jonas', ...crew] as CastKey[]) {
    const who = s[key];
    await call('saveTravelProfile', profiles[key] ?? {}, who);
    await call(
      'setConsent',
      {
        tripId,
        organizers: true,
        partners: true,
        partnerNames: false,
        shareEmergencyContact: true,
      },
      who,
    );
    if (key === 'ahmed') continue; // Ahmed's choices are made in the story, by the capture.
    const choice = lunch[key];
    if (choice)
      await call(
        'saveChoice',
        {
          activityId: ids.lunch,
          value: {
            dishes: { main: choice.main, dessert: choice.dessert },
            alcohol: choice.alcohol,
          },
        },
        who,
      );
    await call(
      'saveChoice',
      {
        activityId: ids.boat,
        value:
          key === 'erik'
            ? { way: 'rideshare', drive: { seats: 3, from: 'Solna' } }
            : key === 'johan'
              ? { way: 'own' }
              : { way: 'group' },
      },
      who,
    ).catch((err: Error) => console.warn(`  Travel choice for ${key}: ${err.message}`));
    const ack = actionFor(ids.briefing, 'ack');
    if (ack && key !== 'johan') await call('completeAction', { actionId: ack, value: {} }, who);
    await call(
      'completeAction',
      {
        actionId: shirtId,
        value: { answers: { size: ['o2', 'o3', 'o1', 'o4'][crew.indexOf(key) % 4] ?? 'o2' } },
      },
      who,
    );
  }
  const rsvp = actionFor(ids.spa, 'rsvp');
  for (const [key, slotId] of [
    ['maja', 's1500'],
    ['lina', 's1500'],
    ['elin', 's1530'],
  ] as const) {
    if (rsvp) await call('completeAction', { actionId: rsvp, value: { answer: 'yes' } }, s[key]);
    await call('saveChoice', { activityId: ids.spa, value: { slotId } }, s[key]);
  }

  console.log('Pods, who’s who and photos…');
  const { podId } = await call<{ podId: string }>(
    'savePod',
    {
      activityId: ids.freeTime,
      title: 'Kayak to the lighthouse',
      emoji: '🛶',
      capacity: 4,
      meetingPoint: places.kayak.name,
      fromSuggestion: 'kayak',
      startAt: at(DAY1, '14:45'),
    },
    s.maja,
  );
  for (const key of ['erik', 'omar'] as const) await call('joinPod', { podId }, s[key]);
  await call(
    'savePod',
    {
      activityId: ids.freeTime,
      title: 'Sea sauna',
      emoji: '🧖',
      meetingPoint: 'Hotell Fyrvaktaren',
    },
    s.lina,
  );
  await call(
    'saveMyCard',
    {
      tripId,
      about: 'Engineer on the payments team. Happiest on the water.',
      funFacts: { hometown: 'Uppsala', askMeAbout: 'Kayaking in the archipelago' },
      interests: ['sailing', 'coffee', 'boardGames', 'hiking'],
      shareContact: false,
    },
    s.ahmed,
  );
  await call(
    'saveMyCard',
    {
      tripId,
      about: 'Your group guide for the weekend. Ask me anything.',
      // Nothing in common with Ahmed, so that the talk card always begins with Maja.
      funFacts: { askMeAbout: 'The stars over the archipelago' },
      interests: ['running', 'stars'],
      shareContact: true,
    },
    s.jonas,
  );
  await call(
    'saveMyCard',
    { tripId, interests: ['baking', 'singing', 'sailing', 'boardGames'] },
    s.maja,
  );
  // Wish cards: what the group would love to do, and one of them in the plan (the kayaks).
  const wishes: [CastKey, string[]][] = [
    ['ahmed', ['campfire', 'kayaking']],
    ['maja', ['kayaking', 'balloonRide', 'pizzaNight']],
    ['lina', ['kayaking', 'campfire', 'treasureHunt']],
    ['omar', ['pizzaNight', 'campfire']],
    ['erik', ['kayaking', 'sauna', 'stargazing']],
  ];
  for (const [key, kinds] of wishes)
    for (const kind of kinds) await call('saveWish', { tripId, kind, on: true }, s[key]);
  // The soundtrack: a playlist, songs, and hearts for each other's.
  await call('savePlaylist', { tripId, url: 'https://open.spotify.com/playlist/sandhamn' }, s.sara);
  const songs: [CastKey, string, string, CastKey[], string?][] = [
    ['maja', 'Dancing Queen', 'ABBA', ['lina', 'erik', 'omar', 'jonas'], words.songNote.en],
    ['erik', 'Here Comes the Sun', 'The Beatles', ['maja', 'jonas']],
    ['lina', 'Sailing', 'Rod Stewart', ['omar']],
  ];
  for (const [key, title, artist, lovers, note] of songs) {
    const { songId } = await call(
      'addSong',
      { tripId, title, artist, ...(note ? { note } : {}) },
      s[key],
    );
    for (const lover of lovers) await call('heartSong', { songId, on: true }, s[lover]);
  }
  const photos: [CastKey, string, string, string?][] = [
    ['maja', 'clear-day-summer', 'Leaving Strömkajen', ids.boat],
    ['erik', 'bright-day-spring', 'Almost there', ids.boat],
    ['lina', 'overcast-day-green', 'Lunch with a view', ids.lunch],
    ['omar', 'rain-day-green', 'A rainy hour on the jetty', ids.freeTime],
    ['elin', 'fog-day', 'Fog over the sound', ids.freeTime],
    ['jonas', 'clear-night-green', 'The last evening', ids.dinner],
  ];
  for (const [key, plate, caption, activityId] of photos) {
    const uploadId = await upload(s[key], tripId, join(PLATES, `${plate}.webp`), 'photo');
    await call(
      'addPhoto',
      { tripId, uploadId, caption, ...(activityId ? { activityId } : {}) },
      s[key],
    );
  }

  console.log('The restaurant’s link…');
  const { partnerId } = await call<{ partnerId: string }>(
    'savePartner',
    {
      tripId,
      name: 'Krog Ankaret',
      type: 'restaurant',
      contact: { name: 'Lena', email: 'kitchen@ankaret.test' },
      locale: 'en',
    },
    sara,
  );
  const link = await call<{ url: string }>(
    'createPartnerLink',
    {
      partnerId,
      activityIds: [ids.lunch, ids.dinner],
      scopes: [
        'activity:read',
        'headcount:read',
        'dietary:read',
        'choices:read',
        'menu:write',
        'status:write',
      ],
    },
    sara,
  );

  const state = {
    createdAt: new Date().toISOString(),
    tripId,
    ids: {
      ...ids,
      shirt: shirtId,
      pod: podId,
      partner: partnerId,
      spaRsvp: rsvp ?? '',
      briefingAck: actionFor(ids.briefing, 'ack') ?? '',
    },
    partnerUrl: link.url,
    invitation,
    cast,
  };
  await mkdir(dirname(GUIDE_STATE), { recursive: true });
  await writeFile(GUIDE_STATE, `${JSON.stringify(state, null, 2)}\n`);
  console.log(`
The guide's trip is ready.
  Trip:        http://localhost:3000/en/trips/${tripId}
  Sign in as:  ${Object.values(cast)
    .slice(0, 3)
    .map((c) => c.email)
    .join(', ')} (development sign-in)
  Restaurant:  ${link.url}
  State:       ${GUIDE_STATE}
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
