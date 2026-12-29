import { randomUUID } from 'node:crypto';
import type { LiveScreenId } from '../../apps/web/content/guide-screens/screens';
import { translatable, words, type Words } from '../../apps/web/content/guide/words';
import {
  api,
  clearNotifications,
  masterRows,
  pointer,
  setCover,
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
async function moveBoatHome(state: GuideState, start: string, end: string) {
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
      from: { name: 'Sandhamn' },
      to: { name: 'Strömkajen' },
    },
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
    ],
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
    ],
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
    name: 'the chat',
    now: true,
    begin: chat,
    screens: ['chat-hub', 'chat-organizer'],
  },
  // Opening the conversation marks it read, which the list above would show.
  { name: 'the conversation', now: true, screens: ['chat-group'] },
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
    name: 'months later, the trip is archived',
    begin: (state) =>
      as(state, 'sara')<void>('setTripArchived', { tripId: state.tripId, archived: true }),
    screens: ['memories-trip', 'photos'],
    end: (state) =>
      as(state, 'sara')<void>('setTripArchived', { tripId: state.tripId, archived: false }),
  },
];
