/**
 * Seeds a demo trip that uses every Phase 2 module (docs/06-architecture.md#local-development):
 *
 *   npm run infra:up && npm run dev   # in one terminal
 *   npm run seed                      # in another
 *
 * Test users sign in through Keycloak's real login form (the authorization
 * code flow with PKCE, as the web app does), so Parse users are created and
 * linked exactly as in production. Invitations are accepted with the links
 * from the emails in Mailpit. Development only: it uses the development
 * client secret and test passwords from infra/keycloak/realm-export.json.
 */
import { createHash, randomBytes } from 'node:crypto';
import { zonedDateTimeToUtc } from '@trip-organizer/shared';
import { seedScenes } from './seed-scenes';

const KEYCLOAK = process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/trip-organizer';
const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const CLIENT_ID = 'trip-organizer-web';
const CLIENT_SECRET =
  process.env.KEYCLOAK_CLIENT_SECRET ?? 'dev-web-client-secret-not-for-production';
const REDIRECT = `${WEB}/api/auth/callback/keycloak`;
const TZ = 'Europe/Stockholm';

if (process.env.NODE_ENV === 'production') throw new Error('The seed is for development only.');

export interface Session {
  email: string;
  session: string;
  userId: string;
}

/** Signs in through the Keycloak login page and exchanges the code, then logs in to Parse. */
export async function signIn(email: string, password: string): Promise<Session> {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const jar = new Map<string, string>();
  const keep = (res: Response) => {
    for (const cookie of res.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const [name, ...value] = pair!.split('=');
      jar.set(name!.trim(), value.join('='));
    }
  };
  const cookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');

  const auth = new URL(`${KEYCLOAK}/protocol/openid-connect/auth`);
  auth.search = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    scope: 'openid email profile',
    redirect_uri: REDIRECT,
    state: randomBytes(8).toString('hex'),
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  const page = await fetch(auth, { redirect: 'manual' });
  keep(page);
  const html = await page.text();
  const action = html.match(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/)?.[1];
  if (!action) throw new Error(`No Keycloak login form for ${email}. Is Keycloak running?`);

  const login = await fetch(action.replaceAll('&amp;', '&'), {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookies() },
    body: new URLSearchParams({ username: email, password, credentialId: '' }),
  });
  const location = login.headers.get('location') ?? '';
  const code = new URL(location, WEB).searchParams.get('code');
  if (!code) throw new Error(`Keycloak did not sign in ${email} (status ${login.status}).`);

  const token = await fetch(`${KEYCLOAK}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code_verifier: verifier,
    }),
  }).then((r) => r.json() as Promise<{ access_token?: string }>);
  if (!token.access_token) throw new Error(`No access token for ${email}.`);
  const claims = JSON.parse(
    Buffer.from(token.access_token.split('.')[1]!, 'base64url').toString(),
  ) as {
    sub: string;
  };

  const parse = await rest<{ sessionToken: string; objectId: string }>('/users', {
    authData: { keycloak: { id: claims.sub, access_token: token.access_token } },
  });
  await rest('/functions/syncProfile', { accessToken: token.access_token }, parse.sessionToken);
  return { email, session: parse.sessionToken, userId: parse.objectId };
}

export async function rest<T = unknown>(path: string, body: unknown, session?: string): Promise<T> {
  const res = await fetch(`${PARSE}${path}`, {
    method: 'POST',
    headers: {
      'X-Parse-Application-Id': APP_ID,
      'Content-Type': 'application/json',
      ...(session ? { 'X-Parse-Session-Token': session } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { error?: string; result?: T } & T;
  if (!res.ok) throw new Error(`${path}: ${json.error ?? res.status}`);
  return (json.result ?? json) as T;
}

export const call = <T = unknown>(fn: string, params: unknown, who: Session) =>
  rest<T>(`/functions/${fn}`, params, who.session);

/** The invitation link from the latest email to an address, through Mailpit's API. */
async function invitationToken(email: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const search = (await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`,
    ).then((r) => r.json())) as { messages?: { ID: string; Subject: string }[] };
    for (const message of search.messages ?? []) {
      const full = (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`).then((r) =>
        r.json(),
      )) as {
        Text?: string;
      };
      const token = full.Text?.match(/\/invite\/([A-Za-z0-9_-]{43})/)?.[1];
      if (token) return token;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No invitation email for ${email} in Mailpit.`);
}

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 24 * 3600_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
};
const at = (date: string, time: string) => zonedDateTimeToUtc(date, time, TZ).toISOString();

async function main() {
  console.log('Signing in the test users through Keycloak…');
  const organizer = await signIn('organizer@example.test', 'organizer');
  const members: Session[] = [];
  for (let i = 1; i <= 8; i++) members.push(await signIn(`member${i}@example.test`, 'member'));

  const d1 = day(3);
  const d2 = day(4);
  const d3 = day(5);
  const deadline = at(day(2), '18:00');

  console.log('Creating the demo trip…');
  const { tripId } = await call<{ tripId: string }>(
    'createTrip',
    {
      title: {
        default: 'Archipelago kick-off (demo)',
        i18n: { sv: 'Kickoff i skärgården (demo)' },
      },
      startDate: d1,
      endDate: d3,
      timeZone: TZ,
      theme: { id: 'archipelago', mode: 'auto' },
      emoji: '⛵',
      destination: { name: 'Sandhamn' },
    },
    organizer,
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
        contacts: [{ name: 'Olivia Organizer', phone: '+46 70 123 45 67', role: 'Organizer' }],
        emergency: {
          number: '112',
          hospital: {
            name: 'Vårdcentralen Sandhamn',
            address: 'Sandhamn 1, 130 39 Sandhamn',
            phone: '+46 8 571 530 00',
          },
        },
      },
    },
    organizer,
  );

  const save = (activity: Record<string, unknown>) =>
    call<{ activityId: string }>('saveActivity', { tripId, ...activity }, organizer).then(
      (r) => r.activityId,
    );

  await save({
    type: 'gathering',
    title: { default: 'We meet at Strömkajen', i18n: { sv: 'Samling vid Strömkajen' } },
    startAt: at(d1, '08:30'),
    location: {
      name: 'Strömkajen',
      address: 'Strömkajen, Stockholm',
      directionsNote: 'By the blue ticket booth',
    },
    config: {
      instructions: { default: 'Look for the ⛵ flag by the blue ticket booth.' },
      organizerPhone: '+46 70 123 45 67',
    },
  });
  await save({
    type: 'transport',
    title: { default: 'Boat to Sandhamn', i18n: { sv: 'Båt till Sandhamn' } },
    startAt: at(d1, '09:00'),
    endAt: at(d1, '11:00'),
    location: { name: 'Strömkajen', address: 'Strömkajen, Stockholm' },
    config: {
      mode: 'ferry',
      vehicle: '742',
      operator: 'Waxholmsbolaget',
      from: { name: 'Strömkajen' },
      to: { name: 'Sandhamn' },
    },
  });
  const briefingId = await save({
    type: 'briefing',
    title: { default: 'Safety on the water', i18n: { sv: 'Säkerhet på sjön' } },
    startAt: at(d1, '11:15'),
    choiceDeadline: at(d1, '11:00'),
    config: {
      body: {
        default:
          'Life jackets stay on in kayaks and boats. Swim only at the marked beach. Tell your pod leader before you leave the group.',
      },
      requireAck: true,
      ackLabel: { default: 'I have read the safety rules' },
    },
  });
  const lunchId = await save({
    type: 'meal',
    title: { default: 'Lunch at Sjökrogen', i18n: { sv: 'Lunch på Sjökrogen' } },
    startAt: at(d1, '12:30'),
    endAt: at(d1, '14:00'),
    choiceDeadline: deadline,
    location: { name: 'Sjökrogen', address: 'Sandhamnsvägen 2, Sandhamn' },
    config: {
      mealKind: 'lunch',
      menuMode: 'choose',
      askDrinks: true,
      kitchenNotes: true,
      restaurant: { name: 'Sjökrogen', phone: '+46 8 571 000 00', email: 'kitchen@sjokrogen.test' },
      courses: [
        {
          id: 'main',
          title: { default: 'Main course', i18n: { sv: 'Huvudrätt' } },
          dishes: [
            {
              id: 'cod',
              name: { default: 'Baked cod, brown butter', i18n: { sv: 'Bakad torsk, brynt smör' } },
              allergens: ['fish', 'milk'],
              diets: [],
            },
            {
              id: 'roots',
              name: { default: 'Roasted root vegetables', i18n: { sv: 'Rostade rotfrukter' } },
              allergens: ['sesame'],
              diets: ['vegan', 'gluten_free'],
            },
            {
              id: 'chicken',
              name: {
                default: 'Chicken with walnut pesto',
                i18n: { sv: 'Kyckling med valnötspesto' },
              },
              allergens: ['tree_nuts', 'milk'],
              diets: ['halal'],
            },
          ],
        },
        {
          id: 'dessert',
          title: { default: 'Dessert', i18n: { sv: 'Efterrätt' } },
          dishes: [
            {
              id: 'cake',
              name: { default: 'Almond cake', i18n: { sv: 'Mandelkaka' } },
              allergens: ['tree_nuts', 'eggs', 'cereals_gluten', 'milk'],
              diets: ['vegetarian'],
            },
            {
              id: 'sorbet',
              name: { default: 'Lingonberry sorbet', i18n: { sv: 'Lingonsorbet' } },
              allergens: [],
              diets: ['vegan', 'gluten_free', 'lactose_free'],
            },
          ],
        },
      ],
    },
  });
  const freeTimeId = await save({
    type: 'free_time',
    title: { default: 'Free afternoon', i18n: { sv: 'Fri eftermiddag' } },
    startAt: at(d1, '14:30'),
    endAt: at(d1, '17:30'),
    config: {
      memberPods: true,
      suggestions: [
        {
          id: 'kayak',
          title: { default: 'Kayak to the lighthouse' },
          durationMinutes: 120,
          difficulty: 'moderate',
          place: { name: 'Kayak rental at the harbour' },
        },
        {
          id: 'sauna',
          title: { default: 'Sea sauna' },
          durationMinutes: 60,
          difficulty: 'easy',
          place: { name: 'Seglarhotellet spa' },
        },
        {
          id: 'hike',
          title: { default: 'Trollskogen nature trail' },
          durationMinutes: 90,
          difficulty: 'easy',
          url: 'https://www.sandhamn.com',
        },
      ],
    },
  });
  const spaId = await save({
    type: 'ticketed',
    title: { default: 'Massage at the spa', i18n: { sv: 'Massage på spat' } },
    startAt: at(d1, '15:00'),
    endAt: at(d1, '17:00'),
    participation: 'opt_in',
    capacity: 6,
    choiceDeadline: deadline,
    location: { name: 'Seglarhotellet spa' },
    config: {
      venue: 'Seglarhotellet spa',
      groupTicketCode: 'SANDHAMN-KICKOFF-2027',
      whatToBring: [{ default: 'Swimsuit' }, { default: 'Flip-flops' }],
      slots: [
        { id: 's1500', startAt: at(d1, '15:00'), capacity: 2 },
        { id: 's1530', startAt: at(d1, '15:30'), capacity: 2 },
        { id: 's1600', startAt: at(d1, '16:00'), capacity: 2 },
      ],
    },
  });
  const dinnerId = await save({
    type: 'meal',
    title: { default: 'Dinner on the jetty', i18n: { sv: 'Middag på bryggan' } },
    startAt: at(d1, '19:00'),
    location: { name: 'Sjökrogen', address: 'Sandhamnsvägen 2, Sandhamn' },
    config: {
      mealKind: 'dinner',
      menuMode: 'set',
      askDrinks: false,
      kitchenNotes: true,
      courses: [],
    },
  });
  await save({
    type: 'meal',
    title: { default: 'Breakfast', i18n: { sv: 'Frukost' } },
    startAt: at(d2, '07:30'),
    endAt: at(d2, '09:00'),
    location: { name: 'Seglarhotellet' },
    config: { mealKind: 'breakfast', menuMode: 'buffet', courses: [] },
  });
  const workshopId = await save({
    type: 'custom',
    title: { default: 'Strategy workshop', i18n: { sv: 'Strategiworkshop' } },
    startAt: at(d2, '09:30'),
    endAt: at(d2, '12:00'),
    location: { name: 'Seglarhotellet, room Kobben' },
    config: {
      body: { default: 'Bring your laptop. We work in four groups.' },
      checklist: [{ default: 'Laptop' }, { default: 'Charger' }],
    },
  });
  await save({
    type: 'transport',
    title: { default: 'Boat home', i18n: { sv: 'Båt hem' } },
    startAt: at(d3, '15:00'),
    endAt: at(d3, '17:00'),
    location: { name: 'Sandhamn harbour' },
    config: {
      mode: 'ferry',
      vehicle: '742',
      operator: 'Waxholmsbolaget',
      from: { name: 'Sandhamn' },
      to: { name: 'Strömkajen' },
    },
  });
  const { actionId: shirtId } = await call<{ actionId: string }>(
    'saveAction',
    {
      tripId,
      kind: 'answer',
      title: {
        default: 'T-shirt size for the team shirt',
        i18n: { sv: 'T-shirtstorlek till lagtröjan' },
      },
      deadline,
      config: {
        fields: [
          {
            id: 'size',
            label: { default: 'Size' },
            type: 'single',
            options: ['S', 'M', 'L', 'XL'].map((s, i) => ({
              id: `o${i + 1}`,
              label: { default: s },
            })),
          },
        ],
      },
    },
    organizer,
  );
  void workshopId;
  void dinnerId;

  console.log('Inviting and onboarding eight members…');
  await call(
    'inviteMembers',
    { tripId, emails: members.map((m) => m.email), locale: 'en' },
    organizer,
  );
  const profiles = [
    { allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }] },
    { dietType: 'vegan', alcohol: 'no' },
    {
      allergies: [{ code: 'fish', severity: 'allergy' }],
      intolerances: [{ code: 'milk', severity: 'intolerance' }],
    },
    { dietType: 'halal', alcohol: 'no' },
    { dietType: 'vegetarian', accessibility: { reducedMobility: true } },
    {},
    {
      intolerances: [{ code: 'cereals_gluten', severity: 'intolerance' }],
      accessibility: { motionSickness: true },
    },
    { alcohol: 'no' },
  ];
  const lunch = [
    { main: 'cod', dessert: 'sorbet', alcohol: 'yes' },
    { main: 'roots', dessert: 'sorbet', alcohol: 'no' },
    { main: 'roots', dessert: 'cake', alcohol: 'yes' },
    { main: 'chicken', dessert: 'sorbet', alcohol: 'no' },
    null,
    { main: 'cod', dessert: 'cake', alcohol: 'yes' },
    null,
    { main: 'roots', dessert: 'sorbet', alcohol: 'no', note: 'Small portion, please' },
  ];
  const actions = (await fetch(
    `${PARSE}/classes/Action?where=${encodeURIComponent(JSON.stringify({ trip: { __type: 'Pointer', className: 'Trip', objectId: tripId } }))}`,
    { headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': organizer.session } },
  ).then((r) => r.json())) as {
    results: { objectId: string; moduleKey?: string; activity?: { objectId: string } }[];
  };
  const actionFor = (activityId: string, key: string) =>
    actions.results.find((a) => a.activity?.objectId === activityId && a.moduleKey === key)!
      .objectId;

  for (const [i, member] of members.entries()) {
    await call('acceptInvitation', { token: await invitationToken(member.email) }, member);
    await call('saveTravelProfile', profiles[i], member);
    await call(
      'setConsent',
      {
        tripId,
        organizers: i !== 5,
        partners: i !== 5 && i !== 6,
        partnerNames: i === 0,
        shareEmergencyContact: true,
      },
      member,
    );
    const choice = lunch[i];
    if (choice) {
      await call(
        'saveChoice',
        {
          activityId: lunchId,
          value: {
            dishes: { main: choice.main, dessert: choice.dessert },
            alcohol: choice.alcohol,
          },
          ...(choice.note ? { note: choice.note } : {}),
        },
        member,
      );
    }
    if (i < 5)
      await call('completeAction', { actionId: actionFor(briefingId, 'ack'), value: {} }, member);
    if (i < 4) {
      await call(
        'completeAction',
        { actionId: actionFor(spaId, 'rsvp'), value: { answer: 'yes' } },
        member,
      );
      await call(
        'saveChoice',
        { activityId: spaId, value: { slotId: ['s1500', 's1500', 's1530', 's1600'][i] } },
        member,
      );
    }
    if (i % 2 === 0)
      await call(
        'completeAction',
        { actionId: shirtId, value: { answers: { size: `o${(i % 4) + 1}` } } },
        member,
      );
  }

  console.log('Forming pods…');
  const { podId } = await call<{ podId: string }>(
    'savePod',
    {
      activityId: freeTimeId,
      title: 'Kayak to the lighthouse',
      emoji: '🛶',
      capacity: 4,
      meetingPoint: 'Kayak rental at the harbour',
      fromSuggestion: 'kayak',
      startAt: at(d1, '14:45'),
    },
    members[1]!,
  );
  for (const m of members.slice(2, 5)) await call('joinPod', { podId }, m);
  await call(
    'savePod',
    { activityId: freeTimeId, title: 'Sea sauna', emoji: '🧖', meetingPoint: 'Seglarhotellet spa' },
    members[5]!,
  );

  console.log('Creating the restaurant’s partner link…');
  const { partnerId } = await call<{ partnerId: string }>(
    'savePartner',
    {
      tripId,
      name: 'Sjökrogen',
      type: 'restaurant',
      contact: { name: 'Kitchen', email: 'kitchen@sjokrogen.test' },
      locale: 'sv',
    },
    organizer,
  );
  const link = await call<{ url: string }>(
    'createPartnerLink',
    {
      partnerId,
      activityIds: [lunchId, dinnerId],
      scopes: [
        'activity:read',
        'headcount:read',
        'dietary:read',
        'choices:read',
        'menu:write',
        'status:write',
      ],
    },
    organizer,
  );

  console.log('Painting the weather scenes (temporary Stockholm plates)…');
  await seedScenes(organizer.session, tripId).catch((err: Error) =>
    console.warn(
      `  Skipped: ${err.message} (npm run weather:plates -w @trip-organizer/web, then npm run seed:scenes)`,
    ),
  );

  console.log(`
Demo trip ready.
  Trip:            ${WEB}/en/trips/${tripId}
  Organizer:       organizer@example.test / organizer
  Members:         member1…member8@example.test / member
  Restaurant link: ${link.url}
  Emails:          ${MAILPIT}
`);
}

// Run directly (npm run seed), not when another seed borrows the sign-in above.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
