# Plan · Notifications on the phone (Web Push) and notification settings

Status: **built** (2026-12-26), steps 1–7 ([section 5](#5-build-order)); D11–D14 confirmed and built ([section 8](#8-next-email-and-sending-d11d14)). The user confirmed decisions D1–D6 and then D7–D10 (not too many on the phone) as recommended (2026-12-26, [section 4](#4-decisions)). What remains is a real push on real phones and browsers ([section 6](#6-checks)): Chrome under automation refuses to register with Google's push service. This is the rest of Phase 3.6 of the [roadmap](../09-roadmap.md) after the [offline plan](offline.md), and the *Notifications* sections of [04 · Features](../04-features.md#notifications-p2--p3) and [06 · Architecture](../06-architecture.md#notifications).

## 1. Goal

Today a member hears about their trip in two places: the bell inside the app, and email. Neither reaches a closed app on the day: a cancelled boat, a safety check, a guide asked for help, a reminder that choices close tonight. The [day companions](day-companions.md) said it twice (the safety check and the evening card reach only an open app), and so did the [feature ideas](../11-feature-ideas.md#platform-enablers).

| Asked by the docs | Where |
|---|---|
| Web Push to the installed app (iOS 16.4+, Android, desktop): day-of updates, delays, reveals | Sections 3.1–3.3 |
| Members control quiet hours and channels per category | Section 3.4 |
| Critical day-of messages come through quiet hours | D3 |
| Subscriptions stored in `PushSubscription`, expired endpoints cleaned up | Section 3.2 |

What already exists: 18 kinds of notification sent by `notify()` (`apps/server/src/cloud/notify.ts`), each saved as a `Notification` the bell shows live, most with an email in the member's language; one switch for email (`_User.prefs.emailNotifications`); the `web-push` library and `VAPID_*` settings; empty `pushSchema` and `registerPush` waiting for this; a service worker in production builds.

## 2. Platforms

- **Android, Windows, macOS, Linux** (Chrome, Edge, Firefox, Safari 16+ on macOS): in the browser and in the installed app.
- **iPhone and iPad** (iOS/iPadOS 16.4+): only in the app added to the Home Screen, and only after a tap. In Safari's tab the app says so and shows the two steps to add it (the existing install offer).
- The service worker runs only in production builds, so phone notifications too. Development shows the screen with a note.

## 3. How it works

### 3.1 What a phone notification says (D1)

The bell's title and line, in the member's language, written on the server: *Plan update · Lunch at Nordic Bites has changed.* The line never carries what a message says, health details, places or positions; these are already absent from the bell's lines. The message is encrypted for the phone (RFC 8291) and signed with the server's key (VAPID, RFC 8292): the push services of Google, Apple, Mozilla and Microsoft carry it without reading it, seeing only its size and time. A tap opens the screen the bell would open.

Messages about the same thing replace each other on the phone (one per conversation, step, safety check or help request), and while the phone is off the push service keeps only the latest of each for up to 12 hours.

### 3.2 Phones (D5)

- A phone turns notifications on from a tap (D4). The browser asks; the app saves the phone's address and keys in `PushSubscription` (master only: no client reads it), with the **session** that turned it on and the phone's **time zone** (for quiet hours by the phone's clock, D3).
- **It ends with the sign-in.** Before each send the server checks that the session still exists, so signing out, *Sign out on all devices* and the 30-day session end all stop it; the record is then deleted. At sign-out the page also unsubscribes the phone itself.
- **One account per phone.** A phone's address belongs to whoever turned it on last; turning it on for another account moves it. A phone that turned it on for one account never starts receiving another's after a new sign-in: the page remembers whose it is and unsubscribes otherwise.
- **Cleanup:** deleted when the push service says the phone is gone (404, 410), when not seen for 60 days (each opening of the app refreshes it), and with the session. At most 10 phones per account (the oldest goes).
- **Only real push services.** The server sends only over HTTPS to the browsers' own push services (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com` and `*.push.apple.com`, `*.notify.windows.com`; `PUSH_HOSTS` adds others), without following redirects, within 5 seconds. A phone's address is something the browser chose, so this keeps the server from being made to call addresses inside its own network.

### 3.3 Sending

`notify()` already saves the in-app notification for each recipient. For each recipient it now also works out the group of the kind (section 3.4), whether the member wants it on the phone and by email, and whether their phone is inside quiet hours, then sends to each of their live phones, a few at a time, after the notifications are saved. A failure is logged and never fails what caused it, as for email. `Notification.delivery` records `{ email, push }`.

- **Urgency:** safety and help, and changes to a step starting within the next 12 hours, go as *high* (the phone wakes for them); the rest as *normal*.
- **When the app is open** (D6) and an app screen with the bell is in front, the phone shows nothing: the bell has it live. On Apple's push service it shows the notification silently instead, because Safari drops a site's subscription after a few pushes that show nothing; the test the member asks for always shows.
- **The key** comes from `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a real `mailto:` or `https:` address in production; Apple refuses others). Without them production sends no push and the screen hides the phone's switch. Development makes a pair once and keeps it in MongoDB (`ServerKey`, master only), so phones keep working across restarts; the worker reads the same pair. Changing the key replaces every phone's subscription: the next time the app opens on a phone that had notifications on, it subscribes again with the new key.

### 3.4 Settings (D2, D3)

A *Notifications* screen (`/profile/notifications`), opened from the Settings sheet's *Notifications* row (it replaces the email switch there, as in design/'s sheet) and from the profile page:

1. **On this phone**: on or off, with what stops it when it cannot be on (blocked in the browser's settings, needs the Home Screen app on iPhone, not available here), and *Send a test*.
2. **Email**: the existing switch, all email on or off.
3. **What you hear about**, five groups, each with *Phone* and *Email*:

| Group | Kinds | Phone | Email |
|---|---|---|---|
| **Safety and help** | safety check, help requested, location shared with you | always (no switch) | with email on |
| **Changes to the plan** | step changed or cancelled, choose again, travel changed, a place opened up, live status from a restaurant, you are in | on | on |
| **Reminders** | a to-do closing soon, an organizer's nudge | on | on |
| **Messages** | a private message, a reply to you | on | on |
| **For organizers** | someone wants to join, consent withdrawn, menu published, a meal was not right, a partner link locked | on | on |

The bell always gets everything. A group's email switch matters only for kinds that send email.

4. **Quiet hours**: on, 22:00 to 07:00 by the phone's clock. During them only *Safety and help* and changes to a step starting within 12 hours come through; the rest waits in the bell.

Stored on the member's own `_User.prefs` (checked by the existing guard): `notify: { plan?: { push?, email? }, reminders?, chat?, organizer? }` and `quietHours: { on, from, to }`; missing means the default above.

### 3.5 Asking (D4)

Only from a tap. Besides the screen, a card on My Trip when a trip starts within 7 days or is under way, this phone can take notifications and has not been asked: *Get trip updates on this phone* · **Turn on** · *Not now* (hidden for 30 days). On an iPhone outside the Home Screen app it says to add the app first. Once the browser has said no, the app does not ask again; the screen explains where to allow it.

### 3.6 Not too many (D7–D10)

The user, on confirming D1–D6 (2026-12-26): *we don't want to overload the users with notifications, otherwise it will be pointless: if they get notification after notification of silly stuff, they will ignore the needed ones.* A phone that buzzes for everything is muted, and then the safety check is missed with the rest.

What the first build sent to a phone was every in-app notification in a switched-on group. On a busy trip that meant: an organizer re-planning next week buzzed every phone once per edit; every private message and every reply buzzed; a restaurant's routine *on time* went to forty phones; organizers got a buzz per join request. So, from 2026-12-26:

**Worth a phone (D7).** The rest comes by email where it did, and always waits in the bell.

| On the phone | Kinds |
|---|---|
| Always | safety check, help requested, location shared with you; a to-do closing soon, an organizer's nudge; a private message, a reply to you; please choose again; a place opened up; a meal that was not right; a partner link locked |
| Only when the step is in the next 12 hours or under way | step changed, step cancelled, travel changed (a lost seat), a restaurant's live news other than *on time* |
| Never (email and the bell) | you are in, someone wants to join, consent withdrawn, menu published, a restaurant's *on time* |

**Limits per member** (`pushAllowed`, read from the last day's notifications with `delivery.push`; what is held back waits in the bell):

- **D8, one about the same thing per 10 minutes:** the same conversation, step, check, request or share, of the same kind. A change and then a cancellation of the same step both ring.
- **D9, at most 6 ordinary ones in 24 hours.**
- **D10, 2 minutes between ordinary ones**, after any phone notification.
- Safety and help have none of these limits; urgent ones (a step in the next 12 hours) only D8.

The Notifications screen says so under *What you hear about*.

**Refined after the review (2026-12-26, [section 7](#7-review-2026-12-26)):**

- **Who hears it:** changes to an opt-in step go only to those who have not said no; a restaurant's live news only to those who said yes.
- **A restaurant's news:** only *delayed* and *ready* reach a phone, in the status's own words (never the partner's free text, D1).
- **Bursts:** changes and cancellations share one tag per trip (`plan-<trip>`), so five of today's steps moved in a row are one push (D8, per kind: a cancellation after a change still rings); a changed restaurant status is new news, not the same thing.
- **Allowances (D9):** what needs the member's answer (please choose again, a lost seat, an organizer writing to them) and organizers' alerts (a meal not right, a locked partner link) have no daily limit and no gap; replies and members' messages to organizers have their own 6 a day, so a lively chat never uses up the reminders'.
- **Kinds:** a lost seat always reaches the phone (it asks for a new choice); a cancellation within 48 hours does, as ordinary news; *location shared* is ordinary (quiet hours, D8–D10) rather than safety, and starting or changing a share is rate-limited; meal reports are grouped per meal and come through quiet hours within 6 hours of the meal.
- **Night (D3, refined):** in quiet hours an urgent change wakes the phone only for a step that starts before the quiet hours end plus an hour; a change to tomorrow's 10:00 step made at 23:00 waits for the morning. Safety checks and help requests always come through.

## 4. Decisions

| # | Decision | Recommended | Alternatives | Status |
|---|---|---|---|---|
| D1 | What a phone notification says | **The bell's title and line** (names, step titles; never message text, health, places or positions) | A neutral line only (*News about your trip*); more detail (the change, the message text) | **confirmed** |
| D2 | Groups and switches | **Five groups**; *Safety and help* cannot be turned off on a phone that has notifications on; the rest on for phone and email | Every kind its own switch; one switch for all | **confirmed** |
| D3 | Quiet hours | **On, 22:00–07:00 by the phone's clock**; safety and help and changes to a step within 12 h come through (refined after the review: at night only a step before the quiet hours end plus an hour); the rest waits in the bell | Off by default; one summary push when they end; the trip's time zone | **confirmed** |
| D4 | When the app asks | **From a tap only**: the screen, and a one-time card on My Trip from 7 days before a trip | The screen only; right after sign-in | **confirmed** |
| D5 | A phone's notifications and the sign-in | **End with the session** (sign-out, everywhere, 30 days), one account per phone | Kept per account across sign-ins until turned off | **confirmed** |
| D6 | When the app is open | **Nothing on the phone** while an app screen is in front; the bell shows it (on Apple's push service: shown silently, see 3.3) | Show it anyway | **confirmed** |
| D7 | What is worth a phone | **The table in section 3.6**: safety, what needs an answer or is about to happen, messages; far-off plan changes and organizers' paperwork by email and the bell | Every switched-on group (as first built); a per-kind switch for members | **confirmed** |
| D8 | The same thing again | **Once per 10 minutes** per conversation, step, check (same kind) | Every time; once until the app is opened | **confirmed** |
| D9 | How many a day | **At most 6 ordinary ones in 24 hours**; safety and urgent changes beyond that | 3; 10; no limit | **confirmed** |
| D10 | Bursts | **2 minutes between ordinary ones** | 5 minutes; none | **confirmed** |
| D11 | Fewer emails | **Gather what can wait** (changes more than 12 h away, reminders, nudges, organizers' news) into digests; urgent news by email at once ([8.1](#81-d11--fewer-emails)) | A daily digest only; as now | **confirmed** |
| D12 | What quiet hours held | **One "While you were away" push** when they end, for what is still unread ([8.2](#82-d12--while-you-were-away)) | Each held one at the end; nothing | **confirmed** |
| D13 | Pickup and drop-off | **Count a transport step's `from` and `to` like its place** ([8.3](#83-d13--pickup-and-drop-off-changes)) | Also operator, vehicle, booking; as now | **confirmed** |
| D14 | Where sending happens | **A delivery queue the worker sends**, every 2 s, safety first ([8.4](#84-d14--sending-in-the-background)) | After the response in-process; inline for small trips | **confirmed** |

## 5. Build order

1. ✅ **Shared** (`packages/shared/src/schemas/notifications.ts`): the kinds, their groups and the screen each opens (one list for the server and the bell), the settings' shape, quiet hours, `touchesNextHours`.
2. ✅ **Server** (`apps/server/src/cloud/push`): `PushSubscription` and `ServerKey`; the key (settings or the development pair); `pushConfig`, `savePushSubscription`, `deletePushSubscription`, `testPush`; sending from `notify()` with groups, quiet hours and urgency; the texts in the ten languages (`push` in the server catalogues, from each language's bell lines); cleanup by session (`afterLogout`, *everywhere*, the 30-day end, before each send), by 404/410 and by MongoDB after 60 days; `PUSH_HOSTS`; rate limits; the Helm chart's `config.push` and `secrets.vapidPrivateKey`.
3. ✅ **Phone:** turning on and off, saving again at each opening, forgetting at sign-out (`lib/pwa/push.ts`, `components/pwa/PushRefresh.tsx`); the service worker's `push`, `notificationclick` and `pushsubscriptionchange` (v10); a one-colour badge (`public/icons/badge-96.png`).
4. ✅ **Screens:** *Notifications* (`/profile/notifications`), the Settings row and the profile link, the card on My Trip; ten languages.
5. ✅ **Docs:** 04, 06, 07, 08, deployment, PROGRESS.
6. ✅ **Not too many** (D7–D10, section 3.6): `worthAPhone`, `pushAllowed` and `PUSH_LIMITS` in shared; `notify()` reads the last day's phone notifications (`recentPushes`) and records `delivery.urgent` and `delivery.tag`; the screen explains the rule.

**Found on the way:** the browser saved fields of the member's own record with the SDK's `user.save()`, which goes to `classes/_User/<id>`, a route the server's allow-list refuses: the old email switch and the language chosen in Settings were never stored. Both now save through `users/<id>` (`lib/parse/account.ts`), the route the server already allowed; the allow-list is unchanged.

## 6. Checks

- Unit (shared): groups and screens for every kind, quiet hours across midnight and time zones, the settings' defaults.
- Server (real Parse Server, push services stubbed through `deps.fetch`): saving, moving and deleting a phone; only allowed push hosts; sent encrypted with VAPID headers to live sessions only; nothing after sign-out or *everywhere*; 404/410 delete; groups and email switches honoured; quiet hours hold back the ordinary and let safety and urgent changes through; the cap of 10; the test push; the cleanup job; the development key kept across restarts.
- Worker sandbox (as `workerTiles.test.ts`): a push shows its notification (title, line, tag, language, direction), nothing while the app is in front unless urgent, a bad payload shows the generic line, a tap focuses or opens the app on a same-site path only.
- Web unit: the screen's states (unsupported, needs the Home Screen, blocked, off, on), saving a group, quiet hours; the card's rules.
- By hand in a production build: Chromium with a real push service; on a real iPhone (Home Screen app) and Android phone.

**Run (2026-12-26; the full suites were not run):** shared 9; server `push.test.ts` 10, plus `notify`, `sessions`, `schema`, `companions`, `partners`, `auth`, `dayOf`, `languages` and `chat` (161); web: the worker's notifications in the sandbox (5), the phone (7), the screen (5), the card (4), saving the own record (1), and the touched modules' tests; typecheck, ESLint, Prettier, `i18n:check`, `helm lint` and `helm template`. In the dev app (390 px): the screen in English and Arabic, a group switched off kept after a reload, the Settings row, the profile link, no console errors. In a production build with Google Chrome: the card on My Trip during the Damascus trip (a crash there on the trip's dates was found and fixed); turning on is refused by Chrome under automation (*Registration failed - permission denied*, headless or not), which now shows *This browser's notification service cannot be used* instead of *Something went wrong*. **Not yet seen:** a message arriving on a real phone or browser.

## 7. Review (2026-12-26)

Three read-only reviewers (server, web and service worker, the overload policy against realistic trips), at the user's go-ahead. Fixed:

- **Server:** queries kept under Parse's 1000-row cap (100 members a query for phones, 10 for recent pushes; on a big trip some members' phones, a safety check's included, were silently skipped); a malformed key pair is refused at start (base64url lengths, the public key derived from the private one) and an unusable one turns push off with one log line, instead of every phone being forgotten as if its keys were wrong; a step deleted this evening reaches phones (its times and audience are kept for the notice); response bodies are released; the restaurant's free text stays out of phone notifications.
- **Web and service worker:** D6 never shows nothing on Apple's push service (silently instead), only app screens count as *in front*, the test always shows; a tap navigates before focusing (one window action per tap); a slow first install says *try again* rather than *unsupported*; `PushRefresh` runs once per sign-in; one settings hook for the whole screen, so every refused save is said, and no refetch between queued saves; focus goes to the reason when the browser says no; times save when the member leaves the field.
- **Policy:** the refinements in section 3.6.

**Left for the user to decide** (not built; planned in [section 8](#8-next-email-and-sending-d11d14) as D11–D14):

- **Email can still flood.** Each important plan change emails everyone it concerns (an organizer re-planning 15 steps a week before: up to 30 emails each); reminders and nudges send one email per to-do; organizers get an email per member's line and join request. Proposal: changes further than 12 hours away gathered into one email per member after 30–60 minutes without edits; one reminder email per member per run listing what closes; an hourly summary for organizers.
- **Held back means not sent later.** What quiet hours or the limits hold back stays in the bell (and email) only. Proposal: one *While you were away* push when quiet hours end, when anything worth a phone waited.
- **Pickup and drop-off changes** (a transport step's `from` and `to`) are not counted as important changes, so they notify nobody; nor is a gathering's meeting point.
- **Large trips:** `notify()` sends inside the request; with a thousand members the organizer may wait for the sending. Proposal: hand delivery to the worker, for email too (as S40 suggested).
- **Known soft spots:** two notifications at the same moment can both pass D8/D10; recent pushes are read through the `{user, readAt}` index (Parse refuses an index on `_created_at`).

## 8. Next: email and sending (D11–D14)

Planned 2026-12-26 from the review (section 7), at the user's request; confirmed as recommended and **built** the same day ([8.5](#85-built)). Each decision says what happens today, the choices, and a recommendation. Same rule as D7–D10: members who get too much stop reading, and then miss what matters (section 3.6).

### 8.1 D11 · Fewer emails

**Today.** Email has none of the phone's limits:

- **Plan changes:** each change to a step's time or place emails everyone the step concerns, at once (`cloud/changes.ts`). An organizer re-planning 15 steps a week before sends each member 15 to 30 emails.
- **Reminders:** one email per required to-do, a day before its deadline (`cloud/reminders.ts`, the worker). An opt-in dinner with a menu sends two in the same minute.
- **Nudges:** one email per to-do nudged, each to-do once an hour (`cloud/dashboard/dashboard.ts`). Nudging eight to-dos sends a member eight emails.
- **Organizers:** an email for each member's private line after 15 quiet minutes, for each join request to approve, each consent withdrawn and each menu published. On a 300-person event day, 30 to 60 emails per organizer.

**Choices.**

| | What | For | Against |
|---|---|---|---|
| **A (recommended)** | **Gather what can wait:** changes to steps more than 12 hours away, sent as one email per member and trip 30 minutes after the last such change (at most one every 3 hours); reminders falling within the same hour in one email (*2 things close tomorrow*); nudges to the same member within 10 minutes in one; for organizers, one summary an hour of join requests, consents, menus and members' lines. Urgent changes (12 hours), cancellations within 48 hours, safety checks and help requests keep their own email at once | Far fewer emails, nothing important later than half an hour | New email kinds in ten languages; a queue |
| B | One daily digest only (docs/04 once planned an opt-in digest) | Fewest emails | A change for tomorrow morning can arrive tomorrow morning |
| C | As now; members switch groups off | Nothing to build | The flood the review found stays |

**How (A).** An `EmailDigest` queue (master only): the member, the trip, the kind (`plan`, `reminders`, `nudges`, `organizer`), the notifications it gathers, `sendAfter`. `notify()` adds to an open digest instead of emailing when the kind can wait; the worker sends due digests, claimed with a lease as reminders are. Each digest lists its items in the member's language, each linking to its screen; the group's email switch still decides. Three email kinds, `changesDigest`, `remindersDigest` and `organizerDigest`, in ten languages.

### 8.2 D12 · While you were away

**Today.** What quiet hours hold back never reaches the phone later; it waits in the bell (and comes by email where it does). A reminder that falls at 06:00, with quiet hours until 07:00, never buzzes.

**Choices.**

| | What | For | Against |
|---|---|---|---|
| **A (recommended)** | **One push when quiet hours end**, if anything worth a phone was held by them and is still unread: *While you were away · 3 updates on Old Damascus days* (or, for one, its own title and line), opening the trip. Only what quiet hours held: what the limits held (D8–D10) stays in the bell, since those limits are there so the phone is not flooded. Within 12 hours; counts as one ordinary push | The morning starts with one calm summary, nothing lost | A job and two texts in ten languages |
| B | Each held notification sent when quiet hours end | Simple | A burst at 07:00: the flood again |
| C | As now | Nothing to build | Morning reminders never reach the phone |

**How (A).** `notify()` records `delivery.held: 'quiet'` and `heldUntil` (the earliest end of quiet hours among the member's phones, `quietHoursEnd`). The worker's minute job gathers each member's due, unread held notifications, sends one push to their phones (no longer quiet), and marks them sent. Texts `push.away.title` and `push.away.body` in the server catalogues.

### 8.3 D13 · Pickup and drop-off changes

**Today.** A change counts as important (a notice, an email, the phone within 12 hours) when it touches the step's start, end or place (`importantFields` in `cloud/changes.ts`). A transport step's pickup and drop-off (`from` and `to`) live in its settings, which the change log records only as "settings changed": moving the bus pickup on the day tells nobody. (A gathering's meeting place is the step's own place, already counted.)

**Choices.**

| | What | For | Against |
|---|---|---|---|
| **A (recommended)** | **A transport step's `from` and `to` count like its place:** those the step concerns hear *Bus to the harbour: new pickup Stureplan*, with the same rules as a moved step (D7, D3, D11) | The change that strands people on the day is told | Two change words (*new pickup*, *new drop-off*) in ten languages |
| B | Also the operator, vehicle and booking reference | Complete | Noise: a new booking reference is not worth a notice |
| C | As now; organizers write in the chat | Nothing to build | Easy to forget |

**How (A).** The snapshot the change log compares gains `route` (`from` and `to` of a transport step), counted as important; the email and the bell describe it (`changes.pickup`, `changes.dropoff`); the Journey's "what's new" glow already covers settings.

### 8.4 D14 · Sending in the background

**Today.** `notify()` sends emails and pushes inside the request that caused them: 10 pushes and 5 emails at a time, each up to 5 seconds. On a 1000-member trip a safety check or a change takes about 30 seconds to answer, and minutes if a push service is slow; the organizer waits, and may see an error for a change that was saved.

**Choices.**

| | What | For | Against |
|---|---|---|---|
| **A (recommended)** | **A delivery queue the worker sends:** `notify()` saves the in-app notifications (the bell is live at once) and queues their delivery; a delivery loop in the worker, every 2 seconds and apart from the minute jobs, claims it with a lease, sends email and pushes, retries a failed send twice, honours a push service's *Retry-After*, safety checks and help requests first. D11's digests and D12's morning push run in the same place | Requests answer at once; phones still hear within seconds; survives restarts | The worker must run (it already must, for reminders); a few seconds' delay |
| B | Send after answering, in the same server process | Quick to build | Lost if the server restarts mid-way; still loads the server |
| C | Inline for small audiences (under 50), queued for larger | No delay on small trips | Two paths to keep right |

**Build order:** D14 first (the queue where D11's digests and D12's morning push run), then D12, D11 and D13. **Checks:** server tests for each (a delivery claimed once by two workers, retried, safety first; a digest gathering 15 changes into one email and an urgent change still sent at once; one morning push for three held notifications and none for read ones; a pickup change noticed, a booking reference not), and the worker's loop in a test with a fake clock.

### 8.5 Built

- **D14** (`apps/server/src/delivery/queue.ts`, class `Delivery`): `notify()` saves the in-app notifications, decides each member's email (now, or for a digest) and phones (now, or held for the morning), and queues it. The worker's delivery loop (every 2 seconds, core workers only) claims due rows in batches with a lease (`claim`, `leaseUntil`; a stopped worker's rows are taken over), safety checks and help requests first, sends what is left of each (an email already sent is not sent again for a failed push), and tries again after 30 s, 60 s or the push service's `Retry-After`, three tries in all. `NOTIFY_DELIVERY=inline` sends through the same code in the request (tests, a single process without the worker). `testPush` stays direct: the member is waiting for it.
- **D12** (`delivery/away.ts`): `delivery.held: 'quiet'` and `heldUntil` (the earliest end of quiet hours among the member's phones) on what quiet hours held; the worker's minute job sends one push per member once they are over, in the notification's own words for one, *While you were away* for several, skipping what was read; recorded once, on the newest, as one ordinary push; older than 12 hours is dropped.
- **D11** (`delivery/digests.ts`, class `EmailDigest`, `emailDigest` and `DIGEST_TIMING` in shared): changes further than 12 hours away (a cancellation further than 48), reminders and nudges, and organizers' news (join requests, consent withdrawn, menus, members' lines) wait in one open digest per member, trip and kind; sent by the worker's minute job as one email listing each item with its own link (`changesDigest`, `todosDigest`, `organizerDigest`); a digest whose member has since turned that email off is dropped.
- **D13** (`cloud/changes.ts`): a transport step's `from` and `to` are tracked as `route` and count as important; the email and the digest say *new pickup …* or *new drop-off …*; the Journey's *What's new* says *new pickup or drop-off*. A booking reference does not count.
- **Checks** (the full suites were not run): `test/delivery.test.ts` (new, 7, run the worker's way: queued not sent; two workers at once send each row once; Retry-After honoured and the email not sent twice; three tries; a stopped worker's row taken over; three far-off changes in one email and an urgent one at once; every 3 hours; dropped when email is off; one morning push, then one *While you were away* for two, a read one skipped; a pickup change told, a booking reference not), shared 15, and the notifying areas' tests (265 in 20 files, plus 45 in 5), four of which now find their email in a digest (a nudge, a reminder, a join request, a member's line to the organizers).
- **Known cost:** with phones on a big trip, `notify()` still reads each member's recent phone notifications in the request (ten members a query) to apply D8–D10.
