# 07 · Data model

[← Index](README.md)

Parse Server classes, defined as code in `apps/server/src/schema/` using Parse's *defined schema* (fields, indexes, and Class-Level Permissions under version control, with `lockSchemas` on).

## Design rules

1. **Parse ACLs work per object, not per field.** So **sensitive fields live in separate classes** with stricter ACLs: `TripMember` and `TripMemberPrivate`, `Activity` and `ActivitySecret`. Data that a role must not see is never sent to it, rather than being filtered in the UI.
2. **Every class denies public access** through CLPs. Member-facing classes need authentication *and* an object ACL that grants a trip role.
3. **Per-trip roles:** `trip_<id>_organizers` and `trip_<id>_members`, plus `trip_<id>_group_<gid>_helpers` per helper group. The organizers role is a child of the members role, so organizers inherit member read access. Guardians are granted access per record through ACL entries on their own child's data.
4. **Master-only classes** (`Invitation`, `PartnerLink`, `AuditLog`, `ScheduledReminder`) are accessed only through Cloud functions.
5. **Module config is a validated object.** `Activity.config` and `Choice.value` are validated against the module's zod schema in `beforeSave` (see [03 · Activity modules](03-activity-modules.md#module-architecture)).
6. **Timestamps** are stored as UTC `Date`. Every trip has an IANA `timeZone`.
7. **Translatable text** uses `{ default: string, i18n?: { sv?: string, ar?: string, … } }`.
8. **Clients read, Cloud functions write** (from Phase 2). Members and organizers query classes directly, so ACLs decide what they see and LiveQuery keeps it current. Every create, update and delete goes through a Cloud function that validates with the shared zod schema and checks role, deadline, participation and capacity in one place. CLPs refuse direct writes, so a missed `beforeSave` cannot open a hole.

### Fields added in Phase 2

Beyond the tables below: `Trip.guestCounter` and `TripMember.guestNumber` (stable "Guest 12" references for partners), `Trip.purgedAt` (set by the retention purge), `TripMemberPrivate.trip`, `Activity.liveStatus` (the latest partner or organizer update), `Action.moduleKey`, `closedAt` and `lastNudgedAt`, `ActionResponse.trip` and `onBehalf`, `Choice.trip`, `Pod.trip` and `inCount` (the atomic capacity counter), `PodMember.trip` and `activity`, `Invitation.locale`, `PartnerLink.trip`, `organizerContact` and `createdBy`, `ChangeLog.actorName`, `ScheduledReminder.action`. Phase 2 audiences are `everyone` and `participants`; groups and guardians arrive in Phase 4.

## Entity overview

```mermaid
erDiagram
    User ||--o| TravelProfile : owns
    User ||--o{ Dependent : guards
    User ||--o{ TripMember : "takes part as"
    Trip ||--o{ TripMember : has
    TripMember ||--|| TripMemberPrivate : "sensitive part"
    Trip ||--o{ Activity : contains
    Activity ||--o| ActivitySecret : "surprise details"
    Activity ||--o{ Choice : collects
    TripMember ||--o{ Choice : makes
    Activity ||--o{ Action : "asks for"
    Action ||--o{ ActionResponse : "completed by"
    TripMember ||--o{ ActionResponse : "subject of"
    User ||--o{ Guardianship : "is guardian in"
    Guardianship }o--|| TripMember : "for participant"
    Trip ||--o{ TripGroup : "split into"
    TripGroup }o--o{ TripMember : "helpers and members"
    Activity ||--o{ Pod : hosts
    Pod ||--o{ PodMember : has
    Activity ||--o{ Arrangement : "seats, tables, rooms"
    Arrangement ||--o{ Assignment : assigns
    Activity ||--o{ CheckIn : records
    Trip ||--o{ Invitation : sends
    Trip ||--o{ Partner : "works with"
    Partner ||--o{ PartnerLink : "accesses via"
    PartnerLink }o--o{ Activity : "scoped to"
    Trip ||--o{ Thread : has
    Thread ||--o{ Message : contains
    Trip ||--o{ ChangeLog : records
    Trip ||--o{ AuditLog : records
```

---

## Identity & people

### `_User` (Parse built-in)
| Field | Type | Notes |
|---|---|---|
| `authData.keycloak` | object | `id` = Keycloak `sub`. Set by the custom auth adapter. |
| `email` | string | From Keycloak. Lower-cased and unique. |
| `displayName` | string | |
| `locale` | string | One of the ten languages (`packages/shared` language table) |
| `digits` | string | `latn` or `arab` (for Arabic UI) |
| `timeZone` | string | IANA zone |
| `prefs` | object | Light/dark mode, reduced motion, and notifications: `emailNotifications` (all email off when false), `notify` `{ plan, reminders, chat, organizer: { push?, email? } }` (missing is on), `quietHours` `{ on, from, to }` (`HH:MM`; default on, 22:00–07:00). Checked by the `_User` guard. |
**ACL:** the user only.

### `TravelProfile`
A member's reusable profile across trips. **Organizers never read it directly.** They see a per-trip snapshot in `TripMemberPrivate`, and only while consent is active.

| Field | Type | Notes |
|---|---|---|
| `owner` | Pointer `_User` | Set when the profile belongs to a member. |
| `dependent` | Pointer `Dependent` | Set when the profile belongs to a dependent. Exactly one of `owner` / `dependent` is set. |
| `dietType` | string | `none`, `vegetarian`, `vegan`, `pescetarian`, `halal`, `kosher`, `other` |
| `dietNote` | string | |
| `allergies` | array | `[{ code: EU14 code, severity: 'allergy' \| 'severe', adrenalinePen?: boolean, note? }]` |
| `intolerances` | array | `[{ code?: EU14 code, label?: string, severity: 'preference' \| 'intolerance' }]` |
| `alcohol` | string | `yes`, `no`, `no_preference` |
| `accessibility` | object | `{ wheelchair, reducedMobility, hearing, vision, motionSickness, restrooms, restBreaks, coldMedication, medicalDevice, note }` (the last four since 2026-12-05, for facilities) |
| `emergencyContact` | object | `{ name, phone, relation }` |
| `care` | object | `{ medications: [{ name, dose, schedule }], carePlan, notes }`. Mainly for school trips. Shared only with organizers and the participant's helpers. |
| `photoConsent` | boolean | For minors, set by the guardian. Defaults to `false` on school trips. |
| `phone` | string | |
| `funFacts` | object | Answers to fun questions (used by icebreakers and the quiz) |
**ACL:** the owner, or the guardians for dependents and minors.

### `Dependent`
| Field | Type | Notes |
|---|---|---|
| `guardian` | Pointer `_User` | |
| `displayName` | string | |
| `avatar` | File | |
| `birthYear` | number | Optional. Helps with kids' menus. |
| `claimedBy` | Pointer `_User` | Set when the dependent becomes a full member. |
**ACL:** the guardian.

---

## Trips & membership

### `Trip`
| Field | Type | Notes |
|---|---|---|
| `title` | translatable | |
| `description` | translatable | |
| `startDate`, `endDate` | Date | |
| `timeZone` | string | |
| `destination` | object | `{ name, geo: GeoPoint, kind: 'coast' \| 'mountain' \| 'city' \| … }` |
| `theme` | object | `{ id, accent?, mode: 'auto' \| 'light' \| 'dark' }` |
| `coverImage` | object | The uploaded cover (`StoredFile`). **Protected field**: it holds storage keys, so only the server reads it. |
| `coverInfo` | object | The cover without its storage keys (`FileInfo`): what clients read. Kept in step by the `beforeSave`. |
| `emoji` | string | |
| `status` | string | `draft`, `planning`, `live`, `wrapped`, `archived` |
| `owner` | Pointer `_User` | |
| `organizersRole`, `membersRole` | Pointer `_Role` | |
| `settings` | object | `{ gamification, memberPods, postcards, atHome (on unless turned off, [plan](plans/people-at-home.md)), retentionDays (default 30), currency, … }` |
| `fromTemplate` | Pointer `Template` | |
| `goodToKnow` | object | What the organizers changed or added on *Good to know*, over the facts for the country. Written only by `saveGoodToKnow`. |
| `tagPhone` | string | Whom to call when a tag is found. **Protected field**. |
| `playlist` | string | The link to the group's shared playlist, at a known music service ([plan](plans/in-good-company.md)). Written only by `savePlaylist`. |
| `receipts` | object | `{ currency, note? }` while the organizers pay back receipts, and what they pay back. Written only by `saveReceiptRules`. |
| `sceneSet` | Pointer `SceneSet` | The painted weather scenes My Trip shows ([plan](plans/weather-scenes.md#5-art-the-organizers-part)). Set only by `setTripSceneSet` (or `saveSceneSet` when starting one). |
**ACL:** read for `trip_<id>_members`, write for `trip_<id>_organizers` (fields guarded in `beforeSave`; none while the trip is archived).

### `TripMember`: what other members may see
| Field | Type | Notes |
|---|---|---|
| `trip` | Pointer `Trip` | |
| `user` | Pointer `_User` | Empty for dependents. |
| `dependent` | Pointer `Dependent` | |
| `role` | string | `owner`, `co_organizer`, `helper`, `member` |
| `group` | Pointer `TripGroup` | Optional: the helper group this participant belongs to |
| `displayName` | string | Copied for fast roster reads. |
| `avatarImage`, `avatarInfo` | object | The profile photo: the `StoredFile` (protected, server only) and its key-free `FileInfo` (what clients read). |
| `rsvp` | string | `pending`, `yes`, `no`, `maybe` |
| `funFacts` | object | Only the answers the member chose to share |
| `interests` | array | Up to eight of the app's list (`interests` in `packages/shared`), for what two have in common ([plan](plans/in-good-company.md)) |
| `buddy` | Pointer `TripMember` | |
| `badges` | array | |
| `lastSeenAt` | Date | Drives "what's new since you last looked". |
**Indexes:** unique `(trip, user)`, `(trip, dependent)`. **ACL:** read for members, write for the member themself (limited fields, guarded in `beforeSave`) and organizers.

### `TripMemberPrivate`: sensitive per-trip data
| Field | Type | Notes |
|---|---|---|
| `tripMember` | Pointer `TripMember` | Unique |
| `consent` | object | `{ organizers: boolean, partners: boolean, version, givenAt, withdrawnAt? }` |
| `profileSnapshot` | object | Copy of `TravelProfile` fields, kept **only while consent is active** |
| `emergencyContact` | object | Copy, under the same consent rule |
| `contactShared` | boolean | Whether phone and email are visible to other members |
**CLP: master only** (2026-12-16, [security review](plans/security-review.md) S9): organizers see snapshots and contacts only through Cloud functions that audit every read (`getCompletion`, `getActivityReport`, `exportActivityCsv`), and a member reads their own consent through `myTripConsent`. The ACL still names the member (or guardians), `trip_<id>_organizers`, and the participant's group helpers role, as a second line. Writes go through Cloud functions only.

### `Guardianship`
Links a guardian to a participant on a trip.

| Field | Type | Notes |
|---|---|---|
| `trip` | Pointer `Trip` | |
| `guardian` | Pointer `_User` | May or may not be a travelling member |
| `participant` | Pointer `TripMember` | A dependent or a minor member |
| `relation` | string | `parent`, `legal_guardian`, `other` |
| `status` | string | `invited`, `active`, `revoked` |
| `invitation` | Pointer `Invitation` | |
**Unique:** `(guardian, participant)`. **ACL:** read for the guardian and organizers. A participant can have several guardians. Any active guardian can act for the participant, and **one** signature is enough for a `sign` action unless the slip requires all guardians.

### `TripGroup`
Helper groups (school classes split into small groups, or teams on large events): `trip`, `name`, `color`, `helpers` (Array of `TripMember`), `role` (Pointer `_Role`, `trip_<id>_group_<gid>_helpers`). Members point to their group through `TripMember.group`. **ACL:** read for members, write for organizers.

**Sync:** an `afterSave` on `TravelProfile` updates every `TripMemberPrivate` with active consent on trips that are not archived. Withdrawing consent clears the snapshot immediately. The retention purge clears it N days after the trip (see [08 · Privacy](08-privacy-and-security.md)). Snapshots limit organizer access **per trip** and can be purged without touching the member's reusable profile.

### `Invitation` (master only)
`trip`, `email` (lower-cased), `role`, `tokenHash` (SHA-256, unique), `expiresAt`, `status` (`sent`, `accepted`, `needs_approval`, `revoked`, `expired`), `invitedBy`, `acceptedBy`, `sentCount`, `lastSentAt`.

---

## Timeline

### `Activity`
| Field | Type | Notes |
|---|---|---|
| `trip` | Pointer `Trip` | |
| `type` | string | Module type: `gathering`, `transport`, `meal`, `ticketed`, `mingle`, `free_time`, `accommodation`, `workshop`, … |
| `moduleVersion` | number | For config migrations |
| `title`, `description` | translatable | A teaser while in surprise mode |
| `easyText` | translatable | The organizers' easier version of the description ([plan](plans/in-good-company.md)) |
| `startAt`, `endAt` | Date | |
| `allDay` | boolean | |
| `location` | object | `{ name, address, geo: GeoPoint, photo?: File, directionsNote? }` |
| `participation` | string | `everyone`, `opt_in`, `assigned` |
| `capacity` | number | Optional |
| `choiceDeadline` | Date | Optional |
| `cost` | object | `{ amount, currency, included }` |
| `config` | object | Validated by the module's `configSchema` |
| `art` | string | The step's look from the step gallery (`stepArts`); the module's art when empty |
| `wifi` | object | `{ name, password?, note? }` ([plan](plans/close-at-hand.md)): for the group, never for partners or big screens; removed when the trip is archived |
| `facilities` | object | `{ items: [{ kind, status: yes/limited/no, note?, distanceMeters? }], terrain?, walkMeters?, note? }` ([facilities](04-features.md#facilities-for-access-and-health)) |
| `planB` | object | `{ active, title?, description?, location?, startAt?, endAt? }` |
| `surprise` | object | `{ enabled, revealAt?, revealed }` |
| `status` | string | `planned`, `cancelled` (`upcoming`, `now`, and `done` are derived from time) |
| `order` | number | Ordering within a day when times are equal |
| `visibleToFollowers` | boolean | Not used: people at home see a member's journeys, never steps ([plan](plans/people-at-home.md)) |
**Indexes:** `(trip, startAt)`. **ACL:** read for members, write for organizers.

### `ActivitySecret`
The real details of a surprise activity: `activity` and `details` (the same shape as the hidden `Activity` fields). **ACL:** organizers only. When the surprise is revealed, a Cloud function copies the details into `Activity`, sets `surprise.revealed = true`, and deletes the secret. Members never receive the details before the reveal, including through LiveQuery.

### `ActivityRsvp`
For `opt_in` activities: `activity`, `tripMember`, `status` (`going`, `waitlist`, `declined`), `position` (waitlist order). Unique `(activity, tripMember)`.

### `Choice`
| Field | Type | Notes |
|---|---|---|
| `activity` | Pointer `Activity` | |
| `tripMember` | Pointer `TripMember` | |
| `kind` | string | `dish`, `drink`, `slot`, `seat`, … (per module) |
| `value` | object | Validated by the module's `choiceSchema`, for example `{ courseId, dishId }` |
| `note` | string | For example a note to the kitchen |
| `lockedAt` | Date | Set when the deadline passes |
**Unique:** `(activity, tripMember, kind)`. **ACL:** read for the member (or guardian) and organizers. The member writes until the deadline (`beforeSave`).

### `Action`
What a point asks of members (see [03 · Actions](03-activity-modules.md#actions-what-a-point-asks-of-you)).

| Field | Type | Notes |
|---|---|---|
| `activity` | Pointer `Activity` | Empty for trip-level actions such as "complete your profile" |
| `trip` | Pointer `Trip` | |
| `kind` | string | `choose`, `acknowledge`, `rsvp`, `answer`, `upload`, `sign` |
| `title`, `body` | translatable | For example the text to acknowledge, or the permission-slip text |
| `config` | object | Per kind: form fields for `answer`, file rules for `upload`, document version and "all guardians required" for `sign`, the choice kind for `choose` |
| `required` | boolean | |
| `deadline` | Date | |
| `audience` | object | `{ type: 'everyone' \| 'participants' \| 'members' \| 'groups' \| 'guardians', ids? }` |
| `completableBy` | array | `member`, `guardian`, `organizer` |
| `fallback` | object | `{ type: 'keep_open' \| 'default' \| 'decline', defaultValue? }` |
| `source` | string | `module` (added automatically by the module) or `organizer` |
**ACL:** read for members, write for organizers.

### `ActionResponse`
| Field | Type | Notes |
|---|---|---|
| `action` | Pointer `Action` | |
| `subject` | Pointer `TripMember` | The participant the response is for |
| `respondedBy` | Pointer `_User` | The member, a guardian, or an organizer (on-behalf responses are flagged and logged) |
| `status` | string | `done`, `declined`, `defaulted` |
| `value` | object | Answer, file, or RSVP. For `choose`, a pointer to the `Choice`. |
| `signature` | object | For `sign`: `{ typedName, confirmed: true, documentHash, signedAt, ipHash }` |
| `at` | Date | |
**Unique:** `(action, subject)`. **ACL:** read for the subject, their guardians, organizers, and the subject's helpers. Writes go through a Cloud function, which checks `completableBy`, the deadline, and the audience. A saved `Choice` writes the matching `choose` response automatically. Open required actions per member are what drive the Journey view badges, the actions hub, and the dashboard.

### `Pod` and `PodMember`
`Pod`: `activity`, `title`, `emoji`, `description`, `startAt`, `meetingPoint` `{ text, geo }`, `capacity`, `leader` (TripMember), `createdBy`, `fromSuggestion`.
`PodMember`: `pod`, `tripMember`, `status` (`in`, `waitlist`), `position`.
**ACL:** read for members. The creator and organizers edit the pod. A member joins or leaves through a Cloud function, which enforces capacity atomically.

### `Arrangement`, `Assignment`, `PairRequest` (the pairing engine)
Shared by seat maps, table plans, and rooming.
- `Arrangement`: `activity`, `kind` (`seat`, `table`, `room`), `layout` (seat grid, tables, or rooms with capacities and tags such as `front`, `accessible`), `rules` (`keepPairs`, `mixBy`, …), `status` (`draft`, `published`), `publishedAt`.
- `Assignment`: `arrangement`, `tripMember`, `slot` (`"14B"`, `"table-4/seat-3"`, `"room-212"`), `locked` (pinned by an organizer).
- `PairRequest`: `arrangement`, `from`, `to` (TripMember), `mutual` (computed).
**ACL:** draft assignments are organizers-only. Published assignments are readable by members. Pair requests are readable by the sender, the receiver, and organizers.

### `CheckIn`
`activity`, `tripMember`, `status` (`here`, `late`, `missing`), `eta`, `at`, `by` (`self`, `organizer`, `buddy`). Read for organizers and the member. The aggregated headcount is broadcast to members.

### Module-specific classes (later phases)
Added by their modules: `Team`, `ScoreEntry` (team challenge), `HuntClue`, `HuntSubmission` (scavenger hunt), `QuizQuestion`, `QuizAnswer` (quiz), `SongRequest` (party), `SessionQuestion` (workshop Q&A). Briefing acknowledgements use `Action` and `ActionResponse`, not a class of their own.

---

## Partners

### `Partner`
`trip`, `name`, `type` (`restaurant`, `transport`, `spa`, `hotel`, `guide`, `other`), `contact` `{ name, email, phone }`, `locale`. **ACL:** organizers.

### `PartnerLink` (master only)
| Field | Type | Notes |
|---|---|---|
| `partner` | Pointer `Partner` | |
| `activities` | Array of pointers to `Activity` | |
| `scopes` | array | See [02 · Partner scopes](02-roles-and-permissions.md#partner-scopes) |
| `tokenHash` | string | SHA-256, unique |
| `pinHash` | string | Optional, argon2 |
| `expiresAt`, `revokedAt` | Date | |
| `lastViewedAt` | Date | |
| `lastViewedDigest` | object | Snapshot used for the "changes since you last looked" banner |
| `viewCount`, `failedPinAttempts` | number | |

### `VenueRequest` and `VenueAsk` (master only, 2026-12-29)
One question to several venues ([plan](plans/well-prepared.md)). `VenueRequest`: `trip`, `activity?`, `title`, `startAt`, `people`, `budget?` `{ amount, currency }`, `wishes`, `withNeeds`, `contact`, `state` (`open`, `chosen`, `closed`), `chosenAsk?`, `createdBy`. `VenueAsk`, one for each venue: `trip`, `request`, `name`, `email`, `locale`, `order`, `tokenHash` (unique), `emailed`, `openedAt`, `answer?` `{ can, price?, courses, message, until? }`, `answeredAt`. The group's needs are counted when a venue looks and are never stored. Organizers read both through `venueRequests`; a venue reads its own through `venueView`.

### `StepNote` (master only, 2026-12-29)
What the organizers want to remember about a step the next time ([plan](plans/close-at-hand.md)): `trip`, `activity` (one a step, unique), `text` (≤ 500 characters). Who wrote it is not kept. Organizers of that trip read it through `notesFromBefore`, also while they plan another trip; it is deleted with its step. Partners and menus of earlier trips have no class of their own: `partnersFromBefore` and `menusFromBefore` work them out from the trips one organizes.

### `TripTag` and `RollCall` (master only, 2026-12-29)
- `TripTag`: a badge, wristband or luggage tag ([plan](plans/well-prepared.md)): `trip`, `tripMember`, `kind` (`badge`, `wristband`, `luggage`), `token` (unique; one tag of each kind for a member at a time). Organizers read them through `tripTags`; whoever scans one gets `foundTag`, which answers with the trip's `tagPhone` and whether it is worn, and nothing else.
- `RollCall`: one count of the group: `trip`, `activity?`, `day` (the trip's own date), `startedByName`, `endedAt?`, `openTrip` (the trip's id while it runs, unique: one at a time), `ticks` `{ <TripMember id>: { here, at, by } }`, where the later word about a member stands, and `expected`, kept as it ends. While it runs, who is expected is worked out when it is read.

---

## Communication

- `Thread` (master only; built 2026-12-21 for `trip` and `organizers`): `trip`, `kind` (`trip` = the group chat, `organizers` = one member's private line to the organizers; later `announcements`, `activity`, `pod`, `partner`), `key` (`trip` or `organizers:<TripMember id>`, unique per trip), `member` (for a line), `lastMessageAt`, `lastMessage` `{ id, authorId, text (140 chars) | deleted, at }` for the inbox. Its ACL is its audience: the members role for the group chat; the organizers role and the member for a line. Made on its first message; the app learns about threads from `chatInbox`. Later kinds add `ref` (Activity, Pod, or PartnerLink) and `readOnly`.
- `Message` (readable, LiveQuery): `trip`, `thread`, `authorMember` (later `authorPartnerLink`), `text` (≤ 2000 characters; unset when deleted), `replyTo`, `reactions` `{ like | love | laugh | wow | party | thanks: [tripMemberId] }` (updated atomically per reaction), `pinned`, `pinnedAt`, `pinnedBy`, `editedAt`, `history` (the earlier versions of an edited message, `[{ text, at }]`, readable by everyone in the thread, cleared on delete), `deletedAt`, `moderated` (removed by an organizer), `clientId` (the app's id, unique per thread and author, so a retry never posts twice). Same ACL as its thread. `voice` and `voiceInfo`: a voice message's sound (a `StoredFile`, protected) and what the app reads of it, with its length and 40 values of its shape ([plan](plans/in-good-company.md)); `text` is then what it says in words, and may be missing. Written only through `sendChatMessage`, `editChatMessage`, `deleteChatMessage`, `reactToChatMessage`, `pinChatMessage`. Later: `attachments`.
- `ChatRead` (master only): `trip`, `thread`, `tripMember`, `lastReadAt`; unique per thread and member. Set by `markChatRead`, read by `chatInbox` for unread counts.
- `Poll`: `trip`, `activity?`, `question` (translatable), `options` `[{ id, text }]`, `multi`, `anonymous`, `closesAt`, `createdBy`.
- `PollVote`: `poll`, `tripMember`, `optionIds`. For anonymous polls, the ACL is master-only and results come from a Cloud function.
- `Notification`: `user`, `trip`, `kind`, `payload`, `readAt`, `delivery` `{ email, push, urgent?, tag? }` (the last two when it went to a phone: the limits on phone notifications read them, [plan](plans/web-push.md#36-not-too-many-d7d10)).
- `PushSubscription` (master only; built 2026-12-26, [plan](plans/web-push.md)): `user`, `session` (the `_Session`'s id: it ends with it), `endpoint` (unique: one account per phone), `p256dh`, `auth`, `timeZone` (the phone's, for quiet hours), `lastSeenAt`, `purgeAt` (60 days after last seen; MongoDB TTL). No user agent is kept.
- `ServerKey` (master only): the VAPID key pair development makes once when none is configured (`name` unique).
- `Delivery` (master only, D14): what one notification still has to send: `email` (to send now), `digest` (an item for a digest), `push` (`{ message, phones }`); `priority` (0 safety, 1 urgent, 2 the rest), `status` (`pending`, `sending`, `sent`, `failed`), `attempts`, `sendAfter`, `leaseUntil`, `claim`; deleted a week on.
- `EmailDigest` (master only, D11): `user`, `trip`, `kind` (`changes`, `todos`, `organizer`), `items` (`[{ text, detail?, link, at }]`), `status` (`open`, `sending`, `sent`, `dropped`, `failed`), `openKey` (unique while open), `firstAt`, `sendAfter`, `sentAt`; deleted after 30 days.

## Content, money & memories

- `Document`: `trip`, `activity?`, `tripMember?` (empty means a group document), `kind` (`ticket`, `menu`, `voucher`, `insurance`, `other`), `title`, `file`, `fileInfo`, `qrPayload`, `offline` (boolean).
- `Photo`: `trip`, `activity?`, `uploader`, `file`, `fileInfo`, `caption`, `shareWithFollowers` (not used), `hidden`, `hearts` `[tripMemberId]` (one each; set by `heartPhoto`), and for the [trip book](plans/well-prepared.md#7-the-trip-book-i29) `outOfBook` (the organizers' choice) and `outOfBookFor` `[tripMemberId]` (members who asked for it). The last two are protected fields.
- `DayLine` (master only, 2026-12-29): a member's line about one day, for the trip book: `trip`, `tripMember`, `day` (the trip's own date; one a day, unique), `question` (`best`, `laugh`, `surprise`, `taste`, `thanks`), `text` (≤ 160 characters), `named`, `out`. Members read their own through `myDayLines` and everyone's through `tripBook` from the last evening on; an unsigned one never says whose it is, to organizers neither.
- `Song` (2026-12-29, [plan](plans/in-good-company.md)): a song somebody wants on the trip's soundtrack: `trip`, `tripMember`, `title`, `artist?`, `note?`, `hearts` `[tripMemberId]`. Read by the group; written only through `addSong`, `heartSong` and `removeSong`.
- `Wish` (2026-12-31, [plan](plans/playful-planning.md#5-wish-cards)): the activities a member put a heart on: `trip`, `tripMember` (one row each, unique), `kinds` (ids of step kinds). **Nobody can read a row,** organizers included: no class permission and an empty ACL. Written through `saveWish`; `tripWishes` answers with counts by kind, one's own hearts and how many members gave any.
- `HomeJourney` (master only; 2027-01-01, [plan](plans/people-at-home.md)): one row a member with what the people at home see: `trip`, `tripMember` (unique), `shown` (`{ [leg]: boolean }`, only where the member said otherwise), `own` (their journeys that are not in the plan: `[{ id, mode, from, to, number?, startAt, endAt? }]`), `said` (`{ [leg]: { onboardAt?, arrivedAt? } }`, the time of the tap). Written through `showHomeLeg`, `saveOwnJourney` and `reportHomeLeg`; read by the member through `myHome`, and field by field by `followView`.
- `HomeLink` (master only): a link for somebody at home: `trip`, `tripMember`, `name` (only the member sees it), `locale`, `seed`, `tokenHash` (unique). The token is worked out from the seed and the server's secret, so the row alone opens nothing. At most ten a member.
- `HomeEmail` (master only): an address that asked for emails on such a page: `trip`, `tripMember`, `link`, `email`, `locale`, `timeZone`, `seed`, `tokenHash`, `status` (`asked`, `on`), `confirmedAt`, `told` (what was sent about each journey, claimed before it is sent). An address that never says yes is deleted after two days. All three go with the member, and three days after the trip.
- `Receipt` (2026-12-29, [plan](plans/in-good-company.md)): something a member paid for the trip: `trip`, `tripMember`, `number` (unique per trip, the same in the file for finance), `file`, `fileInfo`, `amount`, `currency`, `what`, `day`, `note?`, `status` (`sent`, `approved`, `declined`, `paid`), `reason?`, `decidedBy?`, `decidedAt?`. **ACL:** its member and the organizers, read only; written through `saveReceipt`, `deleteReceipt` and `decideReceipts`. `receiptsFileLink` signs the file for finance (`GET /exports/receipts/<trip>`, a ZIP). Deleted with their pictures 90 days after the trip is archived.
- **Stored files** (`Photo.file`, `Document.file`, `Trip.coverImage`, `TripMember.avatarImage`, `Message.voice`, `Receipt.file`) are `StoredFile`s with the storage keys. They are **protected fields**: REST, includes and LiveQuery leave them out, and clients read the key-free copy beside each (`fileInfo`, `coverInfo`, `avatarInfo`), which a `beforeSave` keeps in step. The bytes come only through `fileUrls`' short-lived signed URLs; Parse's own file route is closed ([security review](plans/security-review.md) S1).
- `Expense`: `trip`, `activity?`, `title`, `amountPerPerson` or `total`, `currency`, `payTo` `{ swishNumber?, bankDetails? }`, `dueAt`.
- `Payment`: `expense`, `tripMember`, `status` (`owed`, `paid`, `waived`), `paidAt`, `markedBy`.
- `Feedback`: `trip`, `activity?`, `tripMember`, `rating` (1–5), `comment`.
- `Template`: `title`, `description`, `owner`, `visibility` (`private`, `org`, `gallery`), `themeId`, `structure` (activities and module config **without** personal data).
- `SceneSet` (built 2026-12-15): the twelve painted weather plates of one place, shared between trips. `name`, `place` `{ name, geo? }` (the destination of the trip it was started on), `plates` (array of `StoredFile` with `slot` = the plate, files under `scenes/`), `createdBy`. Art, not personal data: ACL public read with a CLP that requires a session, so anyone signed in can see a set's plates through `fileUrls`; `createdBy` is a protected field; not on the REST allow-list. Written only by Cloud functions; only `createdBy` changes or deletes it, and not while a trip uses it.

## System

- `ChangeLog`: `trip`, `activity?`, `actor`, `kind` (`created`, `updated`, `deleted`, `shifted`, `plan_b`, `revealed`), `diff` `{ field: [old, new] }`, `affects` (`all`, or lists of TripMember and PartnerLink ids), `at`.
- `AuditLog` (master only): `trip`, `actorType` (`user`, `partner`, `system`, `admin`), `actor`, `action` (`partner.view`, `partner.action`, `private.read`, `export`, `purge`, `member.removed`, `member.left`, `member.role.*`, `trip.owner_changed`, `organizer.added`, `organizer.removed`, …), `target`, `ipHash`, `at`.
- `Organizer` (master only, 2026-12-16): `email` (lower case, unique), `addedBy`. Who may start trips, besides the administrators named in `ADMIN_EMAILS`; changed only through `addOrganizers` and `removeOrganizer` ([02 · Roles](02-roles-and-permissions.md)).
- `WeatherCache` (master only, built 2026-12-15): `key` (`forecast:<zone>:<place>`, `recorded:<zone>:<place>:<date>`, `typical:<zone>:<place>`, places rounded to two decimals), `kind`, `data` (the provider's hours, or a typical summary), `fetchedAt`, `purgeAt` (TTL: 6 h for forecasts, a year otherwise).
- `RateCache` (master only, 2026-12-29): answers of other services that are the same for everyone, one row each, `{ key, data, fetchedAt }`: the European Central Bank's rates (`ecb`) and NOAA's forecast of the K index for the northern lights (`kp`). Replaced when they are too old, no personal data.
- `ScheduledReminder` (master only): `trip`, `activity?`, `kind`, `sendAt`, `audience`, `status`, `leaseUntil`, `attempts`.

## Key indexes

| Class | Index |
|---|---|
| `TripMember` | unique `(trip, user)`, `(user)` |
| `Activity` | `(trip, startAt)` |
| `Choice` | unique `(activity, tripMember, kind)` |
| `Action` | `(trip, deadline)`, `(activity)` |
| `ActionResponse` | unique `(action, subject)`, `(subject, status)` |
| `Guardianship` | unique `(guardian, participant)`, `(trip, guardian)` |
| `Invitation` | unique `tokenHash`, `(trip, email)` |
| `PartnerLink` | unique `tokenHash` |
| `Notification` | `(user, readAt)` |
| `ScheduledReminder` | `(status, sendAt)` |
| `ChangeLog` | `(trip, at)` |
| `AuditLog` | `(trip, at)` |
| `Trip` | `(sceneSet)` |
| `WeatherCache` | unique `key`, TTL on `purgeAt` |
| `SceneSet` | `(createdBy)` |
| `Thread` | unique `(trip, key)`, `(member)` |
| `Message` | unique `(thread, authorMember, clientId)`, `(trip)`, `(authorMember)` |
| `ChatRead` | unique `(thread, tripMember)`, `(trip)`, `(tripMember)` |
| `Song` | `(trip)` |
| `Wish` | unique `(tripMember)` · `(trip)` |
| `Receipt` | unique `(trip, number)`, `(trip)` |

---

Next → [08 · Privacy & security](08-privacy-and-security.md)
