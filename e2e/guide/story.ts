import { randomUUID } from 'node:crypto';
import type { LiveScreenId } from '../../apps/web/content/guide-screens/screens';
import { translatable, words, type Words } from '../../apps/web/content/guide/words';
import {
  api,
  clearNotifications,
  masterRead,
  masterRows,
  masterWrite,
  parseAs,
  pointer,
  setCover,
  uploadReceipt,
  uploadVoice,
  userIdOf,
  waitForNotifications,
  type CastKey,
  type GuideState,
} from './harness';

/**
 * The demo trip's story, act by act, for the recording of the guide's live
 * screens (record.spec.ts; what each screen shows is in
 * `apps/web/content/guide-screens/screens.ts`). An act first changes the trip,
 * then its screens are recorded side by side, as they only look.
 */
export interface Act {
  name: string;
  /**
   * The server dates what happens in it (a message, a request for help): its
   * screens are recorded with the real clock, and the times move to the
   * story's moment (compose.ts).
   */
  now?: true;
  begin?: (state: GuideState) => Promise<void>;
  screens: LiveScreenId[];
  end?: (state: GuideState) => Promise<void>;
}

const as = (state: GuideState, who: CastKey) => {
  const { email } = state.cast[who]!;
  return <T = unknown>(fn: string, params: unknown) => api<T>(email, fn, params);
};

/** What Ahmed has answered once the trip is near: the boat, lunch, his shirt size, no spa. */
async function ahmedsChoices(state: GuideState) {
  const ahmed = as(state, 'ahmed');
  const { ids } = state;
  await ahmed('saveChoice', { activityId: ids.boat, value: { way: 'group' } });
  await ahmed('saveChoice', {
    activityId: ids.lunch,
    value: { dishes: { main: 'salmon', dessert: 'sorbet' }, alcohol: 'no' },
  });
  await ahmed('completeAction', { actionId: ids.shirt, value: { answers: { size: 'o3' } } });
  await ahmed('completeAction', { actionId: ids.spaRsvp, value: { answer: 'no' } });
  await ahmed('leavePod', { podId: ids.pod }).catch(() => {});
}

/** Stamps are given at the time of the step, which is in 2027: written directly. */
async function ahmedsStamps({ ids, tripId, cast }: GuideState) {
  const user = await userIdOf(cast.ahmed!.email);
  const stamp = (activity: string, art: string, title: Words, at: string, more = {}) => ({
    user: pointer('_User', user),
    trip: pointer('Trip', tripId),
    activity: pointer('Activity', activity),
    art,
    title: translatable(title),
    tripTitle: translatable(words.tripTitle),
    country: 'SE',
    destination: 'Sandhamn',
    source: 'here',
    at: { __type: 'Date', iso: new Date(at).toISOString() },
    ACL: { [user]: { read: true } },
    ...more,
  });
  await masterRows('PassportStamp', { user: pointer('_User', user) }, [
    stamp(ids.gathering!, 'pin', words.gathering, '2027-06-11T08:40:00+02:00', {
      place: 'Strömkajen',
      rare: 'first',
    }),
    stamp(ids.boat!, 'ferry', words.boat, '2027-06-11T09:20:00+02:00', { place: 'Strömkajen' }),
    stamp(ids.lunch!, 'meal', words.lunch, '2027-06-11T12:40:00+02:00', { place: 'Krog Ankaret' }),
    stamp(ids.freeTime!, 'kayak', words.freeTime, '2027-06-11T15:00:00+02:00'),
    stamp(ids.dinner!, 'dinner', words.dinner, '2027-06-11T19:10:00+02:00', {
      place: 'Krog Ankaret',
    }),
  ]);
}

/** Sara moves the boat home: the same step as the seed's, at a new time. */
async function moveBoatHome(state: GuideState, start: string, end: string, askConfirm = false) {
  const at = (time: string) => new Date(`2027-06-12T${time}:00+02:00`).toISOString();
  await as(state, 'sara')('saveActivity', {
    tripId: state.tripId,
    activityId: state.ids.boatHome,
    type: 'transport',
    title: translatable(words.boatHome),
    startAt: at(start),
    endAt: at(end),
    location: { name: 'Sandhamn harbour', geo: { lat: 59.2879, lng: 18.9106 } },
    config: {
      mode: 'ferry',
      operator: 'Kick-off charter',
      from: { name: 'Sandhamn', geo: { lat: 59.2879, lng: 18.9106 } },
      to: { name: 'Strömkajen', geo: { lat: 59.3297, lng: 18.0762 } },
    },
    ...(askConfirm ? { askConfirm } : {}),
  });
}

/** The group's few messages (Sara's welcome pinned) and Johan's private line to the organizers. */
async function chat(state: GuideState) {
  const trip = { trip: pointer('Trip', state.tripId) };
  for (const className of ['Message', 'ChatRead', 'Thread']) await masterRows(className, trip, []);
  const send = (who: CastKey, w: Words, kind: 'trip' | 'organizers', more = {}) =>
    as(state, who)<{ messageId: string }>('sendChatMessage', {
      tripId: state.tripId,
      to: { kind },
      text: w.en,
      clientId: randomUUID(),
      ...more,
    });
  const welcome = await send('sara', words.chatWelcome, 'trip');
  await as(state, 'sara')('pinChatMessage', { messageId: welcome.messageId, pinned: true });
  const question = await send('maja', words.chatQuestion, 'trip');
  const answer = await send('sara', words.chatAnswer, 'trip', { replyToId: question.messageId });
  for (const who of ['maja', 'erik'] as const)
    await as(state, who)('reactToChatMessage', {
      messageId: answer.messageId,
      reaction: 'thanks',
      on: true,
    });
  await send('johan', words.chatPrivate, 'organizers');
}

/** Ahmed's parents follow him: a link, and his own flight up the evening before. */
async function homeLink(state: GuideState) {
  await noHomeLink(state);
  const ahmed = as(state, 'ahmed');
  const { tripId } = state;
  await ahmed('saveHomeLink', { tripId, name: words.homeParents.en, locale: 'en' });
  await ahmed('saveOwnJourney', {
    tripId,
    mode: 'flight',
    number: 'SK 120',
    from: 'Malmö',
    to: 'Stockholm Arlanda',
    startAt: '2027-06-10T18:05:00+02:00',
    endAt: '2027-06-10T19:15:00+02:00',
  });
}

/** Ahmed has landed. Nobody can say so before June 2027, so it is written directly. */
async function homeLanded(state: GuideState) {
  const trip = { trip: pointer('Trip', state.tripId) };
  const [row] = await masterRead<{ objectId: string; own: { id: string }[] }>('HomeJourney', trip);
  await masterWrite('HomeJourney', row!.objectId, {
    said: {
      [`own:${row!.own[0]!.id}`]: {
        onboardAt: '2027-06-10T15:52:00.000Z',
        arrivedAt: '2027-06-10T17:21:00.000Z',
      },
    },
  });
}

async function noHomeLink({ tripId }: GuideState) {
  for (const className of ['HomeEmail', 'HomeLink', 'HomeJourney'])
    await masterRows(className, { trip: pointer('Trip', tripId) }, []);
}

/** What members paid for the trip, and what Sara has said to it so far. */
export async function receipts(state: GuideState) {
  const { cast, tripId } = state;
  const sara = as(state, 'sara');
  await sara('saveReceiptRules', {
    tripId,
    rules: { currency: 'SEK', note: words.receiptRules.en },
  });
  const sent: [CastKey, Words, string, [string, string][], number, 'approve' | 'pay' | null][] = [
    ['ahmed', words.receiptBatteries, 'KIOSK 8', [['AA 4-P', '59,90']], 59.9, 'pay'],
    ['ahmed', words.receiptBus, 'BUSS 4', [['2 x 43,00', '86,00']], 86, 'approve'],
    ['erik', words.receiptPetrol, 'MACK 21', [['95 E10 17,4 L', '312,50']], 312.5, 'approve'],
    ['maja', words.receiptPens, 'PENNAN', [['3 x 45,00', '135,00']], 135, null],
    [
      'ahmed',
      words.receiptBuns,
      'BAGERIET',
      [
        ['10 x BULLE', '220,00'],
        ['KAFFE', '25,00'],
      ],
      245,
      null,
    ],
  ];
  for (const [who, what, shop, lines, amount, decision] of sent) {
    const total = amount.toFixed(2).replace('.', ',');
    const { receiptId } = await as(state, who)<{ receiptId: string }>('saveReceipt', {
      tripId,
      uploadId: await uploadReceipt(cast[who]!.email, tripId, shop, lines, total),
      amount,
      currency: 'SEK',
      what: what.en,
      day: '2027-06-11',
    });
    for (const step of decision === 'pay' ? ['approve', 'pay'] : decision ? [decision] : [])
      await sara('decideReceipts', { tripId, receiptIds: [receiptId], decision: step });
  }
  // The bell's badge is not what these screens are about.
  for (const who of ['ahmed', 'erik'] as const) await clearNotifications(cast[who]!.email);
}

/** Off again, as the other screens were recorded. */
async function noReceipts({ cast, tripId }: GuideState) {
  await api(cast.sara!.email, 'saveReceiptRules', { tripId, rules: null });
  await masterRows('Receipt', { trip: pointer('Trip', tripId) }, []);
}

/** Two places members recommend, for the group's map. */
async function placesWeLike(state: GuideState) {
  await masterRows('MapPin', { trip: pointer('Trip', state.tripId) }, []);
  for (const [who, w, geo] of [
    ['erik', words.pinView, { lat: 59.2846, lng: 18.9155 }],
    ['maja', words.pinBun, { lat: 59.2872, lng: 18.9121 }],
  ] as const)
    await as(state, who)('addMapPin', { tripId: state.tripId, geo, text: w.en });
}

/** A TV in the lobby that is on: it was last seen in the story's time, so it is written directly. */
async function lobbyScreen({ cast, tripId }: GuideState) {
  const sara = await userIdOf(cast.sara!.email);
  await masterRows('BigScreen', { trip: pointer('Trip', tripId) }, [
    {
      trip: pointer('Trip', tripId),
      name: words.screenLobby.en,
      mode: 'day',
      lastSeenAt: { __type: 'Date', iso: '2027-06-11T08:39:30.000Z' },
      ACL: { [sara]: { read: true } },
    },
  ]);
}

/** What Sara writes down about the dinner's place; she can only once it has begun, which is in 2027. */
const noteForNextTime = ({ ids, tripId }: GuideState) =>
  masterRows('StepNote', { trip: pointer('Trip', tripId) }, [
    {
      trip: pointer('Trip', tripId),
      activity: pointer('Activity', ids.dinner!),
      text: words.stepNote.en,
    },
  ]);

/** Money is worth what it was in the story's week, not today. */
const rates = {
  key: 'ecb',
  data: { date: '2027-06-02', perEuro: { EUR: 1, SEK: 11, NOK: 11.4, DKK: 7.46, USD: 1.15 } },
};

/** What the evenings left in the trip book: lines of days that are in 2027, written directly. */
async function bookLines(state: GuideState) {
  const { cast, ids, tripId } = state;
  const { results: photos } = await parseAs<{ results: { objectId: string; caption: string }[] }>(
    cast.sara!.email,
    `/classes/Photo?where=${encodeURIComponent(JSON.stringify({ trip: pointer('Trip', tripId), activity: pointer('Activity', ids.dinner!) }))}`,
  );
  for (const who of ['ahmed', 'maja', 'lina'] as const)
    for (const { objectId } of photos)
      await as(state, who)('heartPhoto', { photoId: objectId, on: true });
  const { results: members } = await parseAs<{
    results: { objectId: string; user: { objectId: string } }[];
  }>(
    cast.sara!.email,
    `/classes/TripMember?where=${encodeURIComponent(JSON.stringify({ trip: pointer('Trip', tripId) }))}`,
  );
  const line = async (who: CastKey, w: Words, named: boolean) => {
    const user = await userIdOf(cast[who]!.email);
    return {
      trip: pointer('Trip', tripId),
      tripMember: pointer('TripMember', members.find((m) => m.user.objectId === user)!.objectId),
      day: '2027-06-11',
      question: 'best',
      text: w.en,
      named,
    };
  };
  await masterRows('DayLine', { trip: pointer('Trip', tripId) }, [
    await line('maja', words.lineCity, true),
    await line('erik', words.lineJetty, false),
  ]);
}

/** Sara asks three places for a lunch: one offers a menu, one declines, one has only looked. */
async function lunchForAll(state: GuideState) {
  const sara = as(state, 'sara');
  await masterRows('VenueRequest', { trip: pointer('Trip', state.tripId) }, []);
  await sara('askVenues', {
    tripId: state.tripId,
    title: words.venueLunch.en,
    startAt: new Date('2027-06-12T12:00:00+02:00').toISOString(),
    people: 9,
    budget: { amount: 250, currency: 'SEK' },
    wishes: words.venueWishes.en,
    withNeeds: true,
    contact: { name: 'Sara Berg', email: state.cast.sara!.email },
    venues: ['Sjökrogen', 'Bryggan', 'Hamnkällaren'].map((name, i) => ({
      name,
      email: `venue${i + 1}@kickoff.test`,
      locale: 'en',
    })),
  });
  const [request] = await sara<{ asks: { id: string; name: string }[] }[]>('venueRequests', {
    tripId: state.tripId,
  });
  const tokenOf = async (name: string) => {
    const { id } = request!.asks.find((a) => a.name === name)!;
    const { url } = await sara<{ url: string }>('venueLink', { askId: id, sendEmail: false });
    return url.split('/').pop()!;
  };
  const answer = async (name: string, given: object) =>
    sara('answerVenue', { token: await tokenOf(name), answer: given });
  const dish = (id: string, w: Words, allergens: string[], diets: string[]) => ({
    ...{ id, name: translatable(w), allergens, diets },
  });
  await answer('Sjökrogen', {
    can: true,
    price: { amount: 225, currency: 'SEK' },
    message: words.venueYes.en,
    courses: [
      {
        id: 'main',
        title: translatable(words.mainCourse),
        dishes: [
          dish('salmon', words.salmon, ['fish', 'milk'], []),
          dish('roots', words.roots, [], ['vegan', 'vegetarian', 'halal']),
        ],
      },
    ],
  });
  await answer('Bryggan', { can: false, message: words.venueNo.en });
  venueToken = await tokenOf('Hamnkällaren');
  await sara('venueView', { token: venueToken });
}

/** The code of the page the third venue has opened, for the recorder. */
export let venueToken = '';

let helpRequestId: string;
let safetyCheckId: string;

export const acts: Act[] = [
  {
    name: 'the kitchen opens its link',
    now: true,
    screens: ['kitchen', 'kitchen-guests', 'partner-updates'],
  },
  {
    name: 'the week before',
    begin: async (state) => {
      const sara = as(state, 'sara');
      await sara('saveTagPhone', { tripId: state.tripId, phone: '+46 70 174 06 10' });
      await sara('saveGoodToKnow', { tripId: state.tripId, notes: words.goodNote.en });
      await masterRows('RateCache', { key: rates.key }, [
        { ...rates, fetchedAt: { __type: 'Date', iso: new Date().toISOString() } },
      ]);
    },
    screens: [
      'invite-email',
      'sign-in-code',
      'trip-list',
      'consent',
      'profile-allergy',
      'todo',
      'journey-week-before',
      'dish-picker',
      'travel-options',
      'packing',
      'wish-cards',
      'settings-sheet',
      'notification-settings',
      'wizard-basics',
      'wizard-theme',
      'plan-path',
      'plan',
      'step-gallery',
      'editor-meal',
      'editor-transport',
      'people',
      'partners',
      'dashboard',
      'readiness',
      'facilities',
      'good-to-know',
      'footprint',
      'tags',
      'see-as',
    ],
    // The server then asks the bank again.
    end: () => masterRows('RateCache', { key: rates.key }, []),
  },
  {
    name: 'a lunch for all',
    now: true,
    begin: lunchForAll,
    screens: ['venues', 'venue-request'],
    end: ({ tripId }) => masterRows('VenueRequest', { trip: pointer('Trip', tripId) }, []),
  },
  {
    name: 'the trip, with Ahmed’s answers in',
    begin: async (state) => {
      await ahmedsChoices(state);
      await ahmedsStamps(state);
    },
    screens: [
      'dish-conflict',
      'day-card',
      'journey-morning',
      'day-line',
      'weather-hours',
      'today-picture',
      'sit-out',
      'simple-view',
      'prayer',
      'capsule',
      'map-morning',
      'find-compass',
      'beacon',
      'offline-notice',
      'allergy-card',
      'meal-check',
      'pods',
      'help-sheet',
      'emergency',
      'passport',
      'postcard',
      'wifi',
      'talk',
      'easy-read',
      'soundtrack',
    ],
  },
  {
    name: 'Ahmed’s parents follow him',
    begin: homeLink,
    screens: ['at-home', 'home-landed'],
  },
  {
    name: 'Ahmed has landed',
    begin: homeLanded,
    screens: ['follow'],
    end: noHomeLink,
  },
  {
    name: 'a TV in the lobby',
    begin: lobbyScreen,
    screens: ['big-screens'],
    end: ({ tripId }) => masterRows('BigScreen', { trip: pointer('Trip', tripId) }, []),
  },
  {
    name: 'the trip gets a cover',
    begin: ({ cast, tripId }) => setCover(cast.sara!.email, tripId, true).then(() => undefined),
    screens: ['trip-settings'],
    end: ({ cast, tripId }) => setCover(cast.sara!.email, tripId, false).then(() => undefined),
  },
  {
    name: 'the boat home moves',
    now: true,
    begin: async (state) => {
      const { email } = state.cast.ahmed!;
      await moveBoatHome(state, '15:00', '17:00');
      await clearNotifications(email);
      await moveBoatHome(state, '15:20', '17:20');
      await waitForNotifications(email, 1);
    },
    screens: ['notifications'],
  },
  {
    name: 'and moves again, which everyone is to confirm',
    now: true,
    begin: (state) => moveBoatHome(state, '16:00', '18:00', true),
    screens: ['change-confirm'],
    end: async (state) => {
      await masterRows(
        'Action',
        { activity: pointer('Activity', state.ids.boatHome!), moduleKey: 'change' },
        [],
      );
      await moveBoatHome(state, '15:20', '17:20');
    },
  },
  {
    name: 'the chat',
    now: true,
    begin: chat,
    screens: ['chat-hub', 'chat-organizer'],
  },
  // Opening the conversation marks it read, which the list above would show.
  { name: 'the conversation', now: true, screens: ['chat-group'] },
  {
    name: 'Maja says something',
    now: true,
    begin: async (state) => {
      const { tripId, cast } = state;
      await as(state, 'maja')('sendChatMessage', {
        tripId,
        to: { kind: 'trip' },
        text: words.voiceText.en,
        voiceId: await uploadVoice(cast.maja!.email, tripId, 8),
        clientId: randomUUID(),
      });
    },
    screens: ['chat-voice'],
  },
  {
    name: 'Jonas counts the group at the boat',
    now: true,
    begin: async (state) => {
      const { ids, tripId, cast } = state;
      const jonas = as(state, 'jonas');
      const { rollCallId } = await jonas<{ rollCallId: string }>('startRollCall', {
        tripId,
        activityId: ids.boat,
      });
      const { current } = await jonas<{
        current: { expected: { memberId: string; name: string }[] };
      }>('rollCall', { tripId });
      for (const who of ['sara', 'maja', 'erik', 'lina', 'elin'] as const) {
        const { memberId } = current.expected.find((p) => p.name === cast[who]!.name)!;
        await jonas('rollCallTick', {
          rollCallId,
          memberId,
          here: true,
          at: new Date().toISOString(),
        });
      }
    },
    screens: ['roll-call'],
    end: ({ tripId }) => masterRows('RollCall', { trip: pointer('Trip', tripId) }, []),
  },
  {
    name: 'Ahmed is lost',
    now: true,
    begin: async (state) => {
      const { requestId } = await as(state, 'ahmed')<{ requestId: string }>('askForHelp', {
        tripId: state.tripId,
        kind: 'lost',
        message: words.lostMessage.en,
        location: { lat: 59.2836, lng: 18.9047, accuracy: 12 },
        shareMinutes: 30,
      });
      helpRequestId = requestId;
    },
    screens: ['help-sharing', 'guide-map-help'],
    end: async (state) => {
      await as(state, 'ahmed')('stopSharingLocation', { requestId: helpRequestId });
      await as(state, 'jonas')('resolveHelpRequest', { requestId: helpRequestId });
    },
  },
  {
    name: 'the storm',
    now: true,
    begin: async (state) => {
      const { checkId } = await as(state, 'sara')<{ checkId: string }>('startSafetyCheck', {
        tripId: state.tripId,
        message: words.safetyMessage.en,
      });
      safetyCheckId = checkId;
      for (const who of ['maja', 'erik', 'lina', 'omar', 'jonas'] as const)
        await as(state, who)('answerSafetyCheck', { checkId, answer: 'safe' });
    },
    screens: ['safety-question', 'safety-list'],
    end: (state) => as(state, 'sara')<void>('closeSafetyCheck', { checkId: safetyCheckId }),
  },
  {
    name: 'places members like',
    now: true,
    begin: placesWeLike,
    screens: ['our-map'],
    end: ({ tripId }) => masterRows('MapPin', { trip: pointer('Trip', tripId) }, []),
  },
  {
    name: 'what members paid for',
    begin: receipts,
    screens: ['receipts', 'receipts-organizer'],
    end: noReceipts,
  },
  {
    name: 'months later, the trip is archived',
    begin: async (state) => {
      await bookLines(state);
      await noteForNextTime(state);
      await as(state, 'sara')('setTripArchived', { tripId: state.tripId, archived: true });
    },
    screens: ['memories-trip', 'photos', 'trip-book', 'next-time'],
    end: (state) =>
      as(state, 'sara')<void>('setTripArchived', { tripId: state.tripId, archived: false }),
  },
];
