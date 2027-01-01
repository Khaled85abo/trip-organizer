# 06 · Architecture

[← Index](README.md)

## Overview

- **Web app:** Next.js + React, an installable PWA ([ADR-0001](decisions/0001-nextjs-react.md)).
- **Backend:** self-hosted **Parse Server** for data, Cloud Code, LiveQuery, and files ([ADR-0002](decisions/0002-parse-keycloak.md)). Members sign in with a code sent by email; Keycloak is kept, off by default ([ADR-0007](decisions/0007-email-code-sign-in.md)). This is the same family as the Huge webportal, so operations and know-how carry over.
- **Database:** MongoDB ([ADR-0006](decisions/0006-mongodb-for-parse.md)). **Files:** MinIO (S3-compatible).
- Everything runs in Docker locally and in Kubernetes in production.

```mermaid
flowchart LR
    subgraph Clients
        U["Organizer / Member<br/>PWA on phone or desktop"]
        P["Partner<br/>any browser, no account"]
    end
    subgraph Platform["Self-hosted platform"]
        W["Next.js<br/>apps/web"]
        PS["Parse Server<br/>REST + Cloud Code"]
        LQ["LiveQuery<br/>WebSocket"]
        WK["Worker<br/>reminders, digests, purge"]
        KC["Keycloak<br/>identity (optional, off)"]
        DB[("MongoDB")]
        S3[("MinIO<br/>S3 files")]
    end
    subgraph External
        SMTP["SMTP relay"]
        PUSH["Browser push services"]
        MAP["Map tiles + geocoding"]
        WX["SMHI / Open-Meteo"]
    end
    U -->|pages, login| W
    P -->|partner pages| W
    U -.->|OIDC, if on| KC
    U -->|Parse SDK, sign-in codes| PS
    U -->|subscriptions| LQ
    W -->|login bridge, SSR| PS
    W -.->|code exchange| KC
    PS -.->|JWKS| KC
    PS -->|sign-in codes| SMTP
    PS --> DB
    PS --> S3
    LQ --> DB
    WK --> DB
    WK --> SMTP
    WK --> PUSH
    PS --> SMTP
    PS --> WX
    U --> MAP
```

## Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Web framework | **Next.js** (App Router), **React**, TypeScript (strict) | Latest stable releases at the start of Phase 1. |
| Styling | **Tailwind CSS v4** + CSS custom properties | Theme tokens via `@theme` ([05 · Design system](05-design-system.md#token-architecture)). |
| Components | Radix UI primitives, shadcn/ui as a base, vaul (sheets) | Heavily restyled. |
| Motion | Motion, the View Transitions API, Lottie | Ambient effects use an in-house Canvas 2D engine. |
| Data access | Parse JS SDK + **TanStack Query** | LiveQuery events update the query cache. |
| Forms & validation | Controlled React forms + **zod** | The same zod schemas run in Cloud Code. (React Hook Form was planned; the nested module editors fit plain state better.) |
| i18n | **next-intl** (ICU messages) | en, sv, ar, fi, fa, fr, de, tr, es, ru from one language table, plus a pseudo-RTL locale. |
| Auth (web) | **Auth.js** | Holds the session cookie. `parse-session` provider for email codes; the Keycloak provider with `AUTH_KEYCLOAK=on`. |
| PWA | **Serwist** | Service worker, offline caches, Web Push. |
| Maps | **MapLibre GL JS** | Themed styles. Tiles and geocoding are an [open question](10-open-questions.md). |
| Backend | **Parse Server** (Node) | Cloud Code in TypeScript. Defined schema (classes, CLPs, indexes) as code. |
| Realtime | **Parse LiveQuery** | Redis pub/sub when scaled beyond one instance. |
| Database | **MongoDB** (replica set) | |
| Identity | **Email codes in Parse** ([ADR-0007](decisions/0007-email-code-sign-in.md)) | 6-digit codes; Keycloak (realm `trip-organizer`) kept, off by default. |
| Files | **MinIO** via the Parse S3 adapter | Private bucket and presigned URLs. |
| Email | Nodemailer + themed HTML templates | Inline-styled, built from the trip theme's tokens, en and sv. Mailpit in development. |
| Push | `web-push` (VAPID) | |
| Jobs | MongoDB-backed job queue (Agenda or equivalent) | No extra infrastructure needed. |
| Testing | Vitest, Testing Library, Playwright, axe-core, Storybook, Lighthouse CI | See [Testing](#testing). |

## Repository layout (npm workspaces monorepo)

```
trip-organizer/
├── apps/
│   ├── web/                         # Next.js
│   │   ├── app/[locale]/
│   │   │   ├── (app)/trips/[tripId]/…   # member and organizer screens (theme set here)
│   │   │   ├── invite/[token]/          # public invitation landing (SSR)
│   │   │   └── p/[token]/               # partner pages (SSR, no account)
│   │   ├── modules/<type>/          # Card, Detail, Editor, Partner, Live per module
│   │   ├── components/              # design-system components
│   │   ├── themes/                  # theme packs: ambient effects, Lottie, map styles
│   │   ├── lib/{auth,parse,live-query,offline}/
│   │   └── messages/{en,sv,ar}.json
│   └── server/
│       ├── src/index.ts             # Parse Server + LiveQuery (+ Dashboard in dev)
│       ├── src/auth/keycloakAdapter.ts
│       ├── src/schema/              # defined schema: classes, fields, CLPs, indexes
│       ├── src/cloud/<domain>/      # triggers and functions: trips, invites, partners, …
│       └── src/worker/              # scheduled jobs
├── packages/
│   └── shared/                      # zod schemas, module registry, theme tokens, allergens, types
├── infra/
│   ├── docker-compose.yml
│   ├── keycloak/realm-export.json
│   └── k8s/                         # later
├── e2e/                             # Playwright
└── docs/
```

---

## Authentication

Members sign in with a **6-digit code sent to their email** ([ADR-0007](decisions/0007-email-code-sign-in.md)). Keycloak is kept for later and turned on with `AUTH_KEYCLOAK=on` (see [below](#keycloak-kept-for-later)).

```mermaid
sequenceDiagram
    autonumber
    actor U as Member
    participant B as Browser
    participant W as Next.js server
    participant PS as Parse Server
    participant MAIL as Email
    U->>B: Enter email
    B->>PS: requestSignInCode(email)
    PS->>PS: Limits per address, store HMAC of the code (10 min)
    PS->>MAIL: "123456 is your Trip Organizer code"
    U->>B: Type the code
    B->>PS: signInWithCode(email, code)
    PS->>PS: Count the guess, check, delete the code
    PS->>PS: Find or create the user by email, /loginAs (master key)
    PS-->>B: Parse session token
    B->>W: startSession(token) (server action)
    W->>PS: GET /users/me with the token
    W-->>B: httpOnly Auth.js cookie holding the session token
```

Key points:
- **The browser asks Parse directly**, so Parse's per-network rate limits see the member's own address. The Next.js server then checks the session with Parse before it becomes the app's cookie (the `parse-session` provider), so the cookie grants nothing a valid Parse session does not.
- **Codes:** 6 digits from `crypto.randomInt`, valid 10 minutes, 5 guesses (counted atomically before the check), single use, only the latest works; an address gets at most 5 codes an hour and 10 a day (configurable; development allows more for end-to-end runs). The address and code are stored as HMACs keyed from the master key; MongoDB drops each record a day later (TTL index). Both functions answer the same for every address, so they do not reveal who has an account.
- **New accounts** are created on the first correct code, with the verified address and a random username and password that are never used (the route allow-list refuses password sign-in). The app asks for a name before anything else, because trips copy it onto the membership.
- **Codes, not links:** an installed PWA on iOS does not share cookies with the mail app's browser, so a link would sign the member in to Safari, not the app.
- **Parse session tokens** live in memory on the client; the SDK and LiveQuery need them. The risk of exposing them to JavaScript is mitigated by a strict nonce-based CSP, a rolling session length (default 24 h), and revocation on logout.

### Development sign-in

Added 2026-12-07, while no email service delivers codes. In development the sign-in page shows a **Development sign-in** panel under the address field: one tap signs in as a seeded account (Organizer, Member 1, Member 2), or as any address typed above it, without a code. On the code step (an invitation, say) it offers "Skip the code". The account and session are exactly those `signInWithCode` gives (find or create the user by email, `/loginAs`), and a new account still names itself first, so everything after sign-in behaves as in production.

| Guard | How |
|---|---|
| Development only | The Cloud function `devSignIn` exists only when `DEV_SIGN_IN` allows: on by default with `NODE_ENV=development`, off otherwise; `DEV_SIGN_IN=off` turns it off, `on` turns it on in tests. Production refuses to start with `DEV_SIGN_IN=on`. |
| This machine only | It answers loopback addresses only (`127.0.0.0/8`, `::1`); anyone else on the network gets the same answer as for a function that does not exist. Parse does not trust `X-Forwarded-For` (no `trustProxy`), so the address cannot be forged. A phone on the local network signs in with a real code instead; Mailpit (http://localhost:8025) catches it. |
| Out of production builds | The web app renders the panel only when `process.env.NODE_ENV === 'development'`, which Next.js inlines, so production bundles leave it out. |
| Logged | The server logs a warning at start and on every development sign-in. |

Tests: `apps/server/test/devSignIn.test.ts`, `apps/web/components/auth/DevSignIn.test.tsx`.

### Keycloak, kept for later

With `AUTH_KEYCLOAK=on`, the sign-in page also offers "Sign in with an organization account": Auth.js with Keycloak (confidential client, PKCE and state, the code exchange on the server, as in the Huge webportal's `exchangeToken.js`), and a custom Parse auth adapter that verifies the access token locally against JWKS (issuer, audience/`azp`, expiry). The realm export, the login theme and the adapter stay in the repository. A Keycloak account and an email-code account with the same address are the same user.

## Invitation flow

```mermaid
sequenceDiagram
    autonumber
    actor O as Organizer
    actor M as Invitee
    participant PS as Parse Server
    participant MAIL as Email
    participant W as Next.js
    O->>PS: inviteMembers(tripId, emails)
    PS->>PS: Create Invitation (token hash, role, expiry)
    PS->>MAIL: Themed invitation email with the invite link
    M->>W: Open /invite/token
    W->>PS: getInvitationPreview(token)
    PS-->>W: Trip name, dates, theme, organizer name (no member data)
    W-->>M: Animated invitation card (no login needed)
    M->>W: Tap Join
    W->>PS: requestSignInCode(invited email)
    M->>W: Code from the email (and a name, the first time)
    W->>PS: acceptInvitation(token)
    PS->>PS: Check email, add to trip roles, create TripMember
    PS-->>M: Welcome, consent, travel profile, to-dos
```

- Tokens are 256-bit random values. Only a **SHA-256 hash** is stored, and the plain token appears only in the email.
- If the signed-in email differs from the invited email, the invitation goes to the organizer for approval instead of being accepted silently.
- The invitation preview is SSR-rendered with a **themed Open Graph image**, so a link shared in chat apps looks like an invitation.

## Partner flow

Partners have no account. See [ADR-0004](decisions/0004-partner-scoped-links.md).

```mermaid
sequenceDiagram
    autonumber
    actor O as Organizer
    actor R as Restaurant
    participant PS as Parse Server
    participant W as Next.js server
    O->>PS: createPartnerLink(activityIds, scopes, expiry, optional PIN)
    PS-->>O: Link shown once (stored as a hash)
    O->>R: Link sent by app email or copied
    R->>W: Open /p/token
    W->>PS: partnerView(token, pin)
    PS->>PS: Verify hash, expiry, revocation, PIN, rate limit
    PS->>PS: Build projection per module and scope
    PS->>PS: Write AuditLog entry (view)
    PS-->>W: Plain JSON projection
    W-->>R: Kitchen view (counts, needs, severity flags)
    R->>W: Publish menu or post status
    W->>PS: partnerAction(token, action, payload)
    PS->>PS: Check scope, validate with zod, write, AuditLog
    PS-->>O: Notification that the restaurant published the menu
```

- Partners **never get a Parse session** and never query classes. The Cloud functions `partnerView` and `partnerAction` are the only entry points.
- Projections are built by each module's `partnerProjection` (see [03 · Activity modules](03-activity-modules.md#module-architecture)) and contain **only** fields allowed by the link's scopes. Names are excluded unless `names:read` is granted.
- The Next.js server holds **no master key**. Cloud functions validate the partner token themselves.
- Partner pages refresh by polling (every 60 s and on window focus). The *change banner* compares against the partner's last-viewed snapshot.
- Rate limits apply per token and per IP. PIN attempts are throttled and lock after repeated failures.

---

## Data access & realtime

- **Reads and writes** from members and organizers go through the Parse JS SDK, wrapped in TanStack Query hooks (`useTrip`, `useTimeline`, `useMyChoices`, …).
- **LiveQuery subscriptions** (`useLiveQuery`) for the timeline, chat, pods, seat maps, and headcounts. Create, update, and delete events patch the TanStack cache, so UI and animations react immediately. After a reconnect, the client refetches. If the WebSocket is unavailable, it falls back to polling.
- **Validation and business rules** live in Cloud Code `beforeSave` and `beforeDelete` triggers: zod schema validation, deadlines, capacity and waitlists, role checks, and field-level guards. Anything that crosses objects runs as a Cloud function: accepting an invite, the pairing engine, schedule shift, check-in.
- **Change log:** an `afterSave` trigger on organizer-edited classes writes `ChangeLog` entries. That powers "what's new", affected-user notifications, and partner change banners.

## Background worker

A separate process (same image as the server, different command) runs jobs on a MongoDB-backed queue. Jobs are idempotent and use leases:

| Job | Schedule |
|---|---|
| Send due reminders (`ScheduledReminder`) | Every minute |
| Deadline locks (close choices) | Every minute |
| Trip state transitions (Planning → Live → Wrapped) | Every 5 min |
| Email digests | Daily, per member's time zone |
| Weather refresh for upcoming activities | Hourly |
| Partner link expiry and "final numbers" emails | Hourly |
| **Retention purge** (health data N days after the trip ends) | Daily |

## Notifications

`notify(recipients, event)` in Cloud Code fans out to channels based on each member's preferences:
- **In-app:** a `Notification` object, delivered live via LiveQuery.
- **Email:** Nodemailer over SMTP with HTML templates rendered in the trip's theme and the recipient's language. Members can turn email off; everything still arrives in the app.
- **Web Push** (built 2026-12-26, [plan](plans/web-push.md)): `web-push` encrypts each message for the phone (RFC 8291) and signs it with the server's VAPID key; the server sends it through `deps.fetch`, only over HTTPS to the browsers' own push services (`PUSH_HOSTS` adds others), without redirects, within 5 s. Subscriptions are stored in `PushSubscription` (master only) with the session that turned them on and the phone's time zone; they end with the session (`afterLogout`, *Sign out on all devices*, the 30-day end, and a check before every send), when the push service answers 404 or 410, and 60 days after the app was last opened on the phone. The message is the bell's title and line in the member's language (`push` in the server catalogues); a tap opens the screen the bell would. The service worker shows it unless the app is in front.
- Per-group channels (`notificationGroup` in `packages/shared`: safety, plan, reminders, chat, organizer) and quiet hours by each phone's clock apply. Safety and help, and changes to a step in the next 12 hours (`urgent`), override quiet hours and go with `Urgency: high`. Only kinds worth an interruption go to a phone (`worthAPhone`), within per-member limits read from the last day's notifications (`pushAllowed`: once per thing per 10 min, 2 min apart, 6 ordinary a day; safety none). `Notification.delivery` records `{ email, push, urgent?, tag?, digest?, held? }`.
- **Sending in the background** (D14): `notify()` queues each member's email, digest item and push as a `Delivery`; the worker's delivery loop sends them every 2 seconds, safety first, with retries. Emails that can wait go into digests (D11, `EmailDigest`); what quiet hours held goes as one push when they end (D12). See [plans/web-push.md, section 8](plans/web-push.md#8-next-email-and-sending-d11d14).

## Files

- The Parse S3 adapter points to **MinIO**, in a **private bucket**.
- Files are never public. A Cloud function checks access and returns a **short-lived presigned URL**. This applies to tickets, documents, and photos.
- Uploads are checked for type and size. Images get thumbnails (sharp) and have **EXIF location stripped**.

### Photos and videos for the long term (2026-12-05)
Photos and videos are memories members may come back to in twenty years, so they are kept differently from tickets and avatars:
- **Photos** keep three copies: a 2048 px WebP to show, a 480 px thumbnail, and a **full-resolution JPEG original** for download (turned upright, quality 92, 4:4:4). Every metadata block is dropped; only the capture date is read first (EXIF `DateTimeOriginal` with its offset) and stored as `takenAt`.
- **Videos** (purpose `video`, up to `VIDEO_MAX_MB`, default 2 GB, and `VIDEO_MAX_MINUTES`, default 30) are spooled to disk, checked by what is inside (ffprobe: MP4/MOV/3GP or WebM/Matroska with a video stream), and rewritten stream by stream without metadata, chapters, subtitles or data streams (GoPro GPS tracks), keeping only the first picture and sound streams. A poster frame becomes the thumbnail. Clips every browser plays as filmed (H.264 with AAC in MP4) are served as they are; others (HEVC from iPhones, VP9, MPEG-4 part 2) get a playable H.264 copy from the worker (`processing: transcode`, leased, three attempts). The original is always what downloads.
- Each original's **SHA-256** is stored. The worker checks every stored photo and video every 30 days (oldest check first, 50 a minute): missing or resized files are logged as errors and audited (`media_missing`) for the operators to restore from backup.
- **Download all**: `mediaArchiveLink` signs a path for one member and trip (ten minutes); `GET /exports/trip-media/<trip>` checks the membership again and streams a ZIP64 of every original the member can see, in folders per day and activity, named by time and who added them, with a `captions.txt`. Stored, not compressed, so it streams at disk speed.
- **Voice messages** (purpose `voice`, up to 10 MB and two minutes, [plan](plans/in-good-company.md)): whatever the phone recorded (AAC in MP4, Opus in WebM) is decoded once to measure its length and shape, and kept as a new mono AAC file in MP4, which every phone plays.
- **Receipts for finance:** `receiptsFileLink` signs `GET /exports/receipts/<trip>` for one organizer, checked again when it is fetched: a ZIP with a CSV and the pictures, with the same numbers.
- `fileUrls` hands out `full`, `thumb`, `original` (with a download name whose extension matches the bytes) and `play`. `/media` answers `Range` requests (206, or 416 past the end), which Safari asks for before it plays a sound or a film.
- ffmpeg and ffprobe run in the server and worker images (`FFMPEG_PATH`, `FFPROBE_PATH`); without them, videos and voice messages are refused (`VIDEO_UNAVAILABLE`, `VOICE_UNAVAILABLE`) and photos still work. `WORKER_JOBS=media` runs conversion and the integrity check in a worker of their own.
- Durability is the store's job: versioning, a replica in another place, and backups of the database that records the keys and checksums. See [deployment](deployment.md#media-storage).

## Maps, places & weather

- **MapLibre GL JS** with a style per theme. The tile source is an [open question](10-open-questions.md): self-hosted Protomaps (PMTiles on MinIO) or MapTiler.
- **Geocoding:** Photon or Nominatim (self-hostable, OpenStreetMap-based).
- **Routes on the trip map** (built 2026-12-05): `tripRoutes` asks an OSRM server (`ROUTER_URL`; the public FOSSGIS servers in development) for walks (foot profile, falling back to car) and drives, and follows boats along the ferry lines it reads from the map's own vector tiles (`MAP_TILES_URL`, decoded with `@mapbox/vector-tile`), since no free router takes passenger boats. Only places leave the installation, never a member's position. Answers are simplified, rounded and cached for 60 days in `RouteCache` (master only, TTL).
- **Directions:** deep links to Apple Maps or Google Maps. Walking-time estimates for "leave in N min" come first from straight-line distance, and later from a routing engine.
- **Weather** (built 2026-12-15, [ADR-0009](decisions/0009-weather-open-meteo.md)): `tripWeather` gives the hours of up to a month of a trip's days at each of its places (the destination and the steps the member can see): forecast, recorded or typical, with sunrise and sunset. Open-Meteo behind an adapter (`cloud/dayOf/weather/openMeteo.ts`); only places rounded to about a kilometre, the time zone and dates leave the installation. Cached in `WeatherCache` (forecast an hour, kept 6 h for outages; recorded days and typical summaries a year). The model (conditions, sun, seasons, typical summaries, the scene for a step) lives in `packages/shared/src/weather/`; the web's scene, live layer, badge and tab dressing in `components/weather/` ([plan](plans/weather-scenes.md)). Painted plates come from organizers' scene sets (`SceneSet`).

## Offline & PWA

- **Installable PWA** (built): `app/manifest.ts`, icons drawn from the app mark (`npm run icons:build -w @trip-organizer/web`), Apple web-app tags, and an offer to add the app to the home screen on the trip list and in the Settings sheet: the browser's own prompt where there is one (Chromium), Safari's two Share-sheet steps on iOS. Hidden once the app runs installed.
- **Service worker** (built, `public/sw.js`, production builds only, v6): an offline page when a page cannot load, Next.js's hashed static files cache-first, the guide's pages and [live screens](plans/guide-live-screens.md) (nine topics whole with a trip that is near), and since step 3 of the [offline plan](plans/offline.md) the member's screens of trips in their window (below). Nothing else of the app is stored. Served with `no-cache` and its own CSP.
- **Connection notice** (built 2026-12-25, [offline plan](plans/offline.md) step 1): `lib/pwa/connection.ts` knows whether Parse can be reached (the browser's offline event, and a check of `/health` after a failed request, a closed live socket or a screen Next.js could not fetch). TanStack Query's `onlineManager` follows it, so loading pauses offline and refreshes when back, and screens keep what they loaded. `ConnectionNotice` (in `AppShell`) says so, with the data's age, and folds into an *Offline* pill. `experimental.useOffline` keeps a tab tapped offline waiting on the open screen.
- **Kept data** (built 2026-12-25, plan step 2): `PersistQueryClientProvider` saves to IndexedDB (`trip-organizer-offline`, one entry per account) only what `lib/offline/keep.ts` allows: the member's own view of trips from 2 days before to 1 day after. That means the trip list, timeline, their documents and the group's by time, who's who, the weather for today and the next 2 days, and route lines; never chat, photos, positions or organizer tools. It is trimmed on save and on restore, dropped by a new build or after 30 days, fetched ahead for trips in their window (`KeepAhead`), and wiped at sign-out. About 0.2 MB for a two-week trip.
- **Kept screens** (built 2026-12-25, plan step 3). `KeepAhead` tells the worker which screens to keep (`lib/offline/screens.ts`): the trip list and, for each trip in its window, My trip, list, map, to-dos, emergency, documents, who's who, and its steps from 48 h before to 24 h after. Never organizer tools, chat or photos. The worker (cache `kept-screens`) fetches them ahead with the files they load, including the code chunks loaded on demand that Turbopack names in other chunks. It serves them network first, falling back to the copy after a failure, a server error or 6 s. Without signal, the start address `/` goes to the trip happening now. `OfflineNavigation` opens a kept screen with a page load when offline. The copies contain the session's token (D1); they are dropped when the trip's window closes and wiped at sign-out. About 6.6 MB of screens and files for a two-week trip.
- **Kept files** (built 2026-12-25, plan step 4): `KeepAhead` keeps, in the cache `kept-files`, each trip's cover, the weather plates of its next days' steps, and the files of the documents kept by D3 (or pinned, `lib/offline/pins.ts`), fetched with CORS from signed links under stable names. Only pictures and PDFs, with `nosniff` and a sandbox CSP on pictures. `useFileUrls` falls back to them without a link. The worker answers `/__kept-file/…`. Offline, documents open in the app's viewer, and the screen stays on while a code shows. The bucket needs CORS for `GET` ([deployment](deployment.md#media-storage)).
- *Still to come (Phase 3.6, [offline plan](plans/offline.md), D1–D4 confirmed):* the rest of this section, within the plan's storage rule: only trips close to their dates, only the member's own view, a budget, wiped at sign-out.
- **App shell** is precached. **Trip data** persists from the TanStack Query cache to IndexedDB (built: *Kept data* above).
- **Tickets and documents** for the next 48 h are cached automatically. Members can mark others "available offline" (built: *Kept files* above).
- **Map tiles** for the trip area are cached when viewed.
- **Offline writes** (check-in, choice, "running late") are queued and replayed. The server is authoritative, and changes after a deadline are rejected with a friendly explanation.
- A clear offline indicator is shown, and stale data shows its age ("updated 12 min ago"): built (the connection notice above).

## Internationalization

- Routes are `/{locale}/…` through next-intl. The locale is negotiated from the member's setting, then `Accept-Language`.
- `<html lang dir>` is set per locale (see the [RTL rules](05-design-system.md#internationalization--rtl)).
- The languages come from one table (`packages/shared/src/i18n/locales.ts`). `npm run i18n:check` fails on a missing or empty message, other placeholders or tags than English, or a plural without the language's own forms, in the app's messages, the server's emails and notices (`apps/server/messages`) and the sign-in pages. `npm run i18n:translate` drafts what is missing or stale with Claude ([languages plan](plans/languages.md), 5).
- A language whose CLDR defaults do not suit the app formats with its table locale (Persian: `fa-u-ca-gregory-nu-latn`, so Gregorian dates and Western digits), on the server and in the browser (`apps/web/lib/i18n/intlDefaults.ts`).

## Security headers

- A **nonce-based CSP** with `connect-src` limited to the app, Parse, LiveQuery (wss), Keycloak, and map-tile origins. Tests assert the policy, following the pattern in Huge's `server/test/hardening.test.js`.
- HSTS, `X-Content-Type-Options`, a strict `Referrer-Policy` (which matters because tokens appear in invite and partner URLs), `Permissions-Policy`, and `frame-ancestors 'none'`. Only the guide's [live screens](plans/guide-live-screens.md) may be framed, by the app itself, and they may not connect to Parse.
- More in [08 · Privacy & security](08-privacy-and-security.md).

---

## Local development

```bash
docker compose -f infra/docker-compose.yml up -d   # MongoDB, Keycloak (+Postgres), MinIO, Mailpit, Parse Dashboard
npm install
npm run dev        # Next.js (3000) + Parse Server/LiveQuery (1337) + worker
npm run seed       # Keycloak test users + a demo trip using every module + a partner link
```

| Service | Port |
|---|---|
| Next.js | 3000 |
| Parse Server + LiveQuery | 1337 (`/parse`) |
| Parse Dashboard | 4040 |
| Keycloak | 8080 |
| Mailpit (UI / SMTP) | 8025 / 1025 |
| MinIO (API / console) | 9000 / 9001 |
| MongoDB | 27017 |

The seed prints login links for test users (`organizer@example.test`, `member1…12@example.test`) and the partner link for the demo restaurant. All emails land in Mailpit. To sign in without email, use the sign-in page's [development sign-in](#development-sign-in).

## Testing

| Level | Tooling | Examples |
|---|---|---|
| Unit | Vitest | Pairing engine, zod module schemas, schedule-shift math, theme contrast checks, allergen-conflict logic |
| Cloud Code integration | Vitest + a real Parse Server against an in-memory MongoDB | **Permission tests:** a member cannot read another member's profile. A partner without `dietary:read` gets no dietary fields. Choices are refused after the deadline. |
| Component | Testing Library + Storybook | Every component, in every **theme × light/dark × LTR/RTL × reduced motion** |
| Visual regression | Playwright screenshots of Storybook stories | Theme changes are reviewed as image diffs |
| End-to-end | Playwright against the docker-compose stack | **Golden path:** organizer creates a trip → invites → member accepts, fills profile, picks a lunch dish → partner opens the link and sees the correct count and allergy flag |
| Accessibility | axe-core in Storybook and E2E | No serious or critical violations |
| Performance | Lighthouse CI | Budgets from [05 · Design system](05-design-system.md#performance-budgets) |
| i18n | Custom check | Missing keys in every language, ICU syntax, every plural form of languages with more than one/other (Arabic's six) |

## Deployment

- **Docker images:** `web` (Next.js standalone output, `apps/web/Dockerfile`) and `server` (Parse Server with ffmpeg, `apps/server/Dockerfile`; the worker runs the same image with a different command).
- **Kubernetes:** the Helm chart in `infra/helm/trip-organizer`, driven by the root `Makefile` (built 2026-12-05, [ADR-0008](decisions/0008-hosting-kubernetes-helm.md)). How to run it, the free services for the meantime and media durability: [Deployment](deployment.md).
- MongoDB runs as a replica set with daily encrypted backups. Restores are tested every quarter.
- Configuration comes from environment variables and secrets from Kubernetes Secrets. Nothing sensitive lives in the repository.
- **Observability:** structured JSON logs (pino) with **redaction of tokens and health data**, health and readiness endpoints, and error tracking (self-hosted, such as GlitchTip or Sentry).

---

Next → [07 · Data model](07-data-model.md)
