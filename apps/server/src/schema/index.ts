import { authenticated, clp } from './clp';
import { pointer, readOnly } from './fields';
import { schemaModules, type ClassDefinition, type TtlIndex, type UniqueIndex } from './modules';

/**
 * Parse's defined schema: classes, fields, indexes and CLPs under version
 * control, with `lockSchemas` on (docs/07-data-model.md).
 *
 * Pointer fields Parse stores as `_p_<field>`. Unique compound indexes are
 * created after migration in `ensureIndexes`, because Parse's schema API
 * cannot express them.
 *
 * Phase 2 rule of thumb: clients *read* trip data through queries (ACLs decide
 * what comes back, and LiveQuery keeps it current) and *write* through Cloud
 * functions, which validate with the shared zod schemas and check deadlines,
 * capacity and roles in one place. Most classes therefore allow find and get
 * only; every create, update and delete is master-only.
 */
/** Phase 1 and 2 classes. Phase 3 areas add theirs in their own files (see ./modules.ts). */
const coreDefinitions: ClassDefinition[] = [
  {
    className: '_User',
    fields: {
      displayName: { type: 'String' },
      locale: { type: 'String' },
      digits: { type: 'String' },
      timeZone: { type: 'String' },
      prefs: { type: 'Object' },
    },
    classLevelPermissions: clp({
      // Sign-up and log-in with authData are a create on `_User`. A beforeSave
      // guard refuses anything that is not a verified Keycloak sign-in.
      create: { '*': true },
      // Read and update are further limited to the user by the private ACL.
      get: authenticated,
      update: authenticated,
      protectedFields: { '*': ['email', 'authData'] },
    }),
  },
  {
    // Roles are managed only by Cloud Code. Parse resolves role membership
    // for ACL checks with the master key, so clients never need to read them.
    className: '_Role',
    classLevelPermissions: clp({}),
  },
  {
    className: 'Trip',
    fields: {
      title: { type: 'Object', required: true },
      description: { type: 'Object' },
      startDate: { type: 'Date', required: true },
      endDate: { type: 'Date', required: true },
      timeZone: { type: 'String', required: true },
      destination: { type: 'Object' },
      theme: { type: 'Object', required: true },
      /** The uploaded cover image (`StoredFile`, see cloud/files). Protected: it holds storage keys. */
      coverImage: { type: 'Object' },
      /** The cover without its storage keys: what clients read. */
      coverInfo: { type: 'Object' },
      emoji: { type: 'String' },
      status: { type: 'String', required: true, defaultValue: 'draft' },
      owner: pointer('_User', true),
      organizersRole: pointer('_Role'),
      membersRole: pointer('_Role'),
      settings: { type: 'Object' },
      /** Hands out stable guest numbers ("Guest 12") for partner views. */
      guestCounter: { type: 'Number', defaultValue: 0 },
      purgedAt: { type: 'Date' },
      /** When the trip was archived (docs/04-features.md#archive-and-memories). */
      archivedAt: { type: 'Date' },
      /** An organizer reopened an archived trip: it is archived again 14 days later. */
      reopenedAt: { type: 'Date' },
      /** When its members were told of its first anniversary (docs/plans/shared-moments.md). */
      rememberedAt: { type: 'Date' },
      /** The painted weather scenes My Trip shows (`SceneSet`); set only by `setTripSceneSet`. */
      sceneSet: pointer('SceneSet'),
      /** Plan checker findings an organizer marked "That's fine" (`dismissPlanCheck`). */
      planChecksDismissed: { type: 'Array' },
      /** The organizers' own words on *Good to know* (`saveGoodToKnow`). */
      goodToKnow: { type: 'String' },
      /** The link to the trip's shared playlist, on a known music service (`savePlaylist`). */
      playlist: { type: 'String' },
      /** Receipts are paid back, and how: `ReceiptRules` (`saveReceiptRules`). Unset: they are off. */
      receipts: { type: 'Object' },
      /** Who to call when a badge, a wristband or a luggage tag is found (`saveTagPhone`). */
      tagPhone: { type: 'String' },
    },
    indexes: {
      owner_1: { _p_owner: 1 },
      startDate_1: { startDate: 1 },
      sceneSet_1: { _p_sceneSet: 1 },
    },
    // Created only by the `createTrip` Cloud function; the ACL limits reads to
    // the trip's members and writes to its organizers.
    classLevelPermissions: clp({
      find: authenticated,
      count: authenticated,
      get: authenticated,
      update: authenticated,
      protectedFields: { '*': ['coverImage', 'tagPhone'] },
    }),
  },
  {
    className: 'TripMember',
    fields: {
      trip: pointer('Trip', true),
      user: pointer('_User'),
      role: { type: 'String', required: true },
      displayName: { type: 'String' },
      /** An uploaded profile photo (`StoredFile`). Protected: it holds storage keys. */
      avatarImage: { type: 'Object' },
      /** The photo without its storage keys: what clients read. */
      avatarInfo: { type: 'Object' },
      /** Phase 3 who's who: a short "about me". */
      about: { type: 'String' },
      /** Phase 3 who's who: phone and email, present only while the member shares them. */
      contact: { type: 'Object' },
      rsvp: { type: 'String', defaultValue: 'pending' },
      funFacts: { type: 'Object' },
      /** What the member likes, picked from a list on their card (docs/plans/in-good-company.md). */
      interests: { type: 'Array' },
      buddy: pointer('TripMember'),
      badges: { type: 'Array' },
      lastSeenAt: { type: 'Date' },
      guestNumber: { type: 'Number' },
    },
    indexes: { user_1: { _p_user: 1 } },
    classLevelPermissions: clp({
      find: authenticated,
      count: authenticated,
      get: authenticated,
      update: authenticated,
      protectedFields: { '*': ['avatarImage'] },
    }),
  },
  {
    className: 'TripMemberPrivate',
    fields: {
      tripMember: pointer('TripMember', true),
      trip: pointer('Trip'),
      consent: { type: 'Object' },
      profileSnapshot: { type: 'Object' },
      emergencyContact: { type: 'Object' },
      contactShared: { type: 'Boolean', defaultValue: false },
    },
    indexes: { trip_1: { _p_trip: 1 } },
    // Master only: health data and contacts are read through Cloud functions,
    // which audit every organizer read (getCompletion, getActivityReport,
    // exportActivityCsv); a member reads their own consent with myTripConsent
    // (docs/plans/security-review.md, S9). The ACL still names the member and
    // the organizers, as a second line.
    classLevelPermissions: clp({}),
  },
  {
    // A member's reusable profile. ACL: the owner only. Organizers never read
    // it; they see the per-trip snapshot while consent is active.
    className: 'TravelProfile',
    fields: {
      owner: pointer('_User', true),
      dietType: { type: 'String' },
      dietNote: { type: 'String' },
      allergies: { type: 'Array' },
      intolerances: { type: 'Array' },
      alcohol: { type: 'String' },
      accessibility: { type: 'Object' },
      emergencyContact: { type: 'Object' },
      phone: { type: 'String' },
    },
    classLevelPermissions: clp({ find: authenticated, get: authenticated }),
  },
  {
    className: 'Activity',
    fields: {
      trip: pointer('Trip', true),
      type: { type: 'String', required: true },
      moduleVersion: { type: 'Number', required: true },
      title: { type: 'Object', required: true },
      description: { type: 'Object' },
      /** The same in short sentences, for whoever reads with difficulty or in a new language. */
      easyText: { type: 'Object' },
      startAt: { type: 'Date', required: true },
      endAt: { type: 'Date' },
      allDay: { type: 'Boolean', defaultValue: false },
      location: { type: 'Object' },
      participation: { type: 'String', defaultValue: 'everyone' },
      capacity: { type: 'Number' },
      choiceDeadline: { type: 'Date' },
      cost: { type: 'Object' },
      config: { type: 'Object', required: true },
      /** The step's look from the step gallery (`stepArts`); the module's own art when empty. */
      art: { type: 'String' },
      /** Access and health facilities at this step (`activityFacilitiesSchema`). */
      facilities: { type: 'Object' },
      /** The network there (`wifiSchema`): the group's alone, and gone when the trip is archived. */
      wifi: { type: 'Object' },
      status: { type: 'String', defaultValue: 'planned' },
      order: { type: 'Number', defaultValue: 0 },
      /** The latest partner or organizer status ("Table ready", "Bus 10 min late"). */
      liveStatus: { type: 'Object' },
      visibleToFollowers: { type: 'Boolean', defaultValue: false },
      createdBy: pointer('_User'),
      updatedBy: pointer('_User'),
    },
    indexes: { trip_startAt: { _p_trip: 1, startAt: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'Action',
    fields: {
      trip: pointer('Trip', true),
      activity: pointer('Activity'),
      kind: { type: 'String', required: true },
      title: { type: 'Object' },
      body: { type: 'Object' },
      config: { type: 'Object' },
      required: { type: 'Boolean', defaultValue: true },
      deadline: { type: 'Date' },
      audience: { type: 'Object', required: true },
      completableBy: { type: 'Array' },
      fallback: { type: 'Object' },
      source: { type: 'String', required: true },
      /** For module actions: which one (`menu`, `slot`, `ack`, `rsvp`); `change`: a change to confirm. */
      moduleKey: { type: 'String' },
      /** Set when the deadline passed and the fallback was applied. */
      closedAt: { type: 'Date' },
      lastNudgedAt: { type: 'Date' },
    },
    indexes: {
      trip_deadline: { _p_trip: 1, deadline: 1 },
      activity_1: { _p_activity: 1 },
      deadline_closed: { deadline: 1, closedAt: 1 },
    },
    classLevelPermissions: readOnly,
  },
  {
    className: 'ActionResponse',
    fields: {
      action: pointer('Action', true),
      trip: pointer('Trip', true),
      subject: pointer('TripMember', true),
      respondedBy: pointer('_User'),
      onBehalf: { type: 'Boolean', defaultValue: false },
      status: { type: 'String', required: true },
      value: { type: 'Object' },
      at: { type: 'Date', required: true },
    },
    indexes: { subject_status: { _p_subject: 1, status: 1 }, trip_1: { _p_trip: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'Choice',
    fields: {
      activity: pointer('Activity', true),
      trip: pointer('Trip', true),
      tripMember: pointer('TripMember', true),
      kind: { type: 'String', required: true },
      value: { type: 'Object', required: true },
      note: { type: 'String' },
      lockedAt: { type: 'Date' },
    },
    indexes: { trip_1: { _p_trip: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    // Master only: accessed through Cloud functions.
    className: 'Invitation',
    fields: {
      trip: pointer('Trip', true),
      email: { type: 'String', required: true },
      role: { type: 'String', required: true },
      tokenHash: { type: 'String', required: true },
      expiresAt: { type: 'Date', required: true },
      status: { type: 'String', required: true },
      invitedBy: pointer('_User'),
      acceptedBy: pointer('_User'),
      locale: { type: 'String' },
      sentCount: { type: 'Number', defaultValue: 0 },
      lastSentAt: { type: 'Date' },
    },
    indexes: { trip_email: { _p_trip: 1, email: 1 } },
    classLevelPermissions: clp({}),
  },
  {
    className: 'Partner',
    fields: {
      trip: pointer('Trip', true),
      name: { type: 'String', required: true },
      type: { type: 'String', required: true },
      contact: { type: 'Object' },
      locale: { type: 'String' },
    },
    classLevelPermissions: readOnly,
  },
  {
    // Master only: the token hash and PIN hash never leave the server.
    className: 'PartnerLink',
    fields: {
      trip: pointer('Trip', true),
      partner: pointer('Partner', true),
      activities: { type: 'Array', required: true },
      scopes: { type: 'Array', required: true },
      tokenHash: { type: 'String', required: true },
      pinHash: { type: 'String' },
      expiresAt: { type: 'Date', required: true },
      revokedAt: { type: 'Date' },
      lastViewedAt: { type: 'Date' },
      lastViewedDigest: { type: 'Object' },
      viewCount: { type: 'Number', defaultValue: 0 },
      failedPinAttempts: { type: 'Number', defaultValue: 0 },
      organizerContact: { type: 'Object' },
      createdBy: pointer('_User'),
    },
    classLevelPermissions: clp({}),
  },
  {
    className: 'Pod',
    fields: {
      trip: pointer('Trip', true),
      activity: pointer('Activity', true),
      title: { type: 'String', required: true },
      emoji: { type: 'String' },
      description: { type: 'String' },
      startAt: { type: 'Date' },
      meetingPoint: { type: 'Object' },
      capacity: { type: 'Number' },
      inCount: { type: 'Number', defaultValue: 0 },
      leader: pointer('TripMember'),
      createdBy: pointer('TripMember', true),
      fromSuggestion: { type: 'String' },
    },
    indexes: { activity_1: { _p_activity: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'PodMember',
    fields: {
      pod: pointer('Pod', true),
      trip: pointer('Trip', true),
      activity: pointer('Activity', true),
      tripMember: pointer('TripMember', true),
      status: { type: 'String', required: true },
      position: { type: 'Number' },
    },
    indexes: { activity_member: { _p_activity: 1, _p_tripMember: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'ChangeLog',
    fields: {
      trip: pointer('Trip', true),
      activity: pointer('Activity'),
      actor: pointer('_User'),
      actorName: { type: 'String' },
      kind: { type: 'String', required: true },
      diff: { type: 'Object' },
      affects: { type: 'Object' },
      at: { type: 'Date', required: true },
    },
    indexes: { trip_at: { _p_trip: 1, at: -1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'AuditLog',
    fields: {
      trip: pointer('Trip'),
      actorType: { type: 'String', required: true },
      actor: { type: 'String' },
      action: { type: 'String', required: true },
      target: { type: 'String' },
      ipHash: { type: 'String' },
      at: { type: 'Date', required: true },
    },
    indexes: { trip_at: { _p_trip: 1, at: -1 } },
    classLevelPermissions: clp({}),
  },
  {
    className: 'Notification',
    fields: {
      user: pointer('_User', true),
      trip: pointer('Trip'),
      kind: { type: 'String', required: true },
      payload: { type: 'Object' },
      readAt: { type: 'Date' },
      delivery: { type: 'Object' },
    },
    indexes: { user_readAt: { _p_user: 1, readAt: 1 } },
    classLevelPermissions: readOnly,
  },
  {
    className: 'ScheduledReminder',
    fields: {
      trip: pointer('Trip', true),
      activity: pointer('Activity'),
      action: pointer('Action'),
      kind: { type: 'String', required: true },
      sendAt: { type: 'Date', required: true },
      audience: { type: 'Object' },
      status: { type: 'String', required: true },
      leaseUntil: { type: 'Date' },
      attempts: { type: 'Number', defaultValue: 0 },
    },
    indexes: { status_sendAt: { status: 1, sendAt: 1 } },
    classLevelPermissions: clp({}),
  },
];

/** Unique indexes from docs/07-data-model.md#key-indexes that the schema API cannot express. */
const coreUniqueIndexes: UniqueIndex[] = [
  {
    collection: 'TripMember',
    keys: { _p_trip: 1, _p_user: 1 },
    name: 'unique_trip_user',
    partialOn: '_p_user',
  },
  { collection: 'TripMemberPrivate', keys: { _p_tripMember: 1 }, name: 'unique_tripMember' },
  { collection: 'TravelProfile', keys: { _p_owner: 1 }, name: 'unique_owner' },
  {
    collection: 'Choice',
    keys: { _p_activity: 1, _p_tripMember: 1, kind: 1 },
    name: 'unique_activity_member_kind',
  },
  {
    collection: 'ActionResponse',
    keys: { _p_action: 1, _p_subject: 1 },
    name: 'unique_action_subject',
  },
  {
    collection: 'Action',
    keys: { _p_activity: 1, moduleKey: 1 },
    name: 'unique_activity_moduleKey',
    partialOn: 'moduleKey',
  },
  { collection: 'Invitation', keys: { tokenHash: 1 }, name: 'unique_tokenHash' },
  { collection: 'PartnerLink', keys: { tokenHash: 1 }, name: 'unique_tokenHash' },
  { collection: 'PodMember', keys: { _p_pod: 1, _p_tripMember: 1 }, name: 'unique_pod_member' },
  // One pod per block for each member, kept by the database: two joins at once
  // used to put someone in two pods (docs/plans/security-review-2.md, S41).
  {
    collection: 'PodMember',
    keys: { _p_activity: 1, _p_tripMember: 1 },
    name: 'unique_activity_member',
  },
];

export const schemaDefinitions: ClassDefinition[] = [
  ...coreDefinitions,
  ...schemaModules.flatMap((m) => m.definitions),
];

export const uniqueIndexes: UniqueIndex[] = [
  ...coreUniqueIndexes,
  ...schemaModules.flatMap((m) => m.unique ?? []),
];

export const ttlIndexes: TtlIndex[] = schemaModules.flatMap((m) => m.ttl ?? []);

/** Classes clients may query (REST route allow-list). Writes are refused by CLPs; Cloud functions write. */
export const readableClasses = [
  'Trip',
  'TripMember',
  'TravelProfile',
  'Activity',
  'Action',
  'ActionResponse',
  'Choice',
  'Partner',
  'Pod',
  'PodMember',
  'ChangeLog',
  'Notification',
  ...schemaModules.flatMap((m) => m.readable ?? []),
];

/** Classes LiveQuery serves. */
export const liveQueryClasses = [
  'Trip',
  'TripMember',
  'Activity',
  'Action',
  'ActionResponse',
  'Choice',
  'Pod',
  'PodMember',
  'ChangeLog',
  'Notification',
  ...schemaModules.flatMap((m) => m.live ?? []),
];
