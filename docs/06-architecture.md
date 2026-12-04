# 06 · Architecture

[← Index](README.md)

## Overview

- **Web app:** Next.js + React, an installable PWA ([ADR-0001](decisions/0001-nextjs-react.md)).
- **Backend:** self-hosted **Parse Server** for data, Cloud Code, LiveQuery, and files, with **Keycloak** for identity ([ADR-0002](decisions/0002-parse-keycloak.md)). This is the same family as the Huge webportal, so operations and know-how carry over.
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
        KC["Keycloak<br/>identity"]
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
    U -->|OIDC| KC
    U -->|Parse SDK| PS
    U -->|subscriptions| LQ
    W -->|login bridge, SSR| PS
    W -->|code exchange| KC
    PS -->|JWKS| KC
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
| i18n | **next-intl** (ICU messages) | en, sv, ar, plus a pseudo-RTL locale. |
| Auth (web) | **Auth.js** with the Keycloak provider | Confidential client, PKCE, server-side code exchange. |
| PWA | **Serwist** | Service worker, offline caches, Web Push. |
| Maps | **MapLibre GL JS** | Themed styles. Tiles and geocoding are an [open question](10-open-questions.md). |
| Backend | **Parse Server** (Node) | Cloud Code in TypeScript. Defined schema (classes, CLPs, indexes) as code. |
| Realtime | **Parse LiveQuery** | Redis pub/sub when scaled beyond one instance. |
| Database | **MongoDB** (replica set) | |
| Identity | **Keycloak** | Realm `trip-organizer`, passkeys, magic link (proposed), optional social login. |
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

## Authentication: Keycloak → Parse

Members and organizers sign in with Keycloak. Parse sessions are derived from a **verified Keycloak token** through a **custom Parse auth adapter**.

```mermaid
sequenceDiagram
    autonumber
    actor U as Member
    participant W as Next.js server
    participant KC as Keycloak
    participant PS as Parse Server
    U->>W: Open app (not signed in)
    W->>KC: Redirect to authorize (code + PKCE, login_hint)
    U->>KC: Sign in (passkey, magic link or password)
    KC->>W: Redirect back with authorization code
    W->>KC: Exchange code + code_verifier + client secret
    KC-->>W: ID, access and refresh tokens
    W->>PS: Log in with authData.keycloak (id = sub, access_token)
    PS->>PS: Adapter verifies JWT via JWKS (iss, aud, exp, sub)
    PS-->>W: Parse session token (user created on first login)
    W-->>U: httpOnly session cookie + Parse session token for the SDK
    U->>PS: Queries and LiveQuery subscriptions with the session token
```

Key points:
- **The client secret and code exchange stay on the server.** This is the same approach as the Huge webportal's `server/src/services/exchangeToken.js`: PKCE `code_verifier` sent only when present, a finite timeout, and **sanitized errors that never log the secret, code, or verifier**.
- **JWT verification uses JWKS** (issuer, audience/`azp`, expiry, RS256), as in Huge's `server/src/authMiddleware.js`. We use a custom adapter rather than Parse's built-in Keycloak adapter so that verification is local, with no userinfo call per login, and the audience and issuer checks are explicit.
- **Parse session tokens** live in memory and IndexedDB on the client. The SDK and LiveQuery need them. The risk of exposing them to JavaScript is mitigated by a strict nonce-based CSP, a rolling session length (default 24 h), and revocation on logout. A Keycloak back-channel logout deletes the user's Parse sessions.
- **Members sign in with as little friction as possible:** passkeys (Keycloak WebAuthn passwordless), an optional email magic link (Keycloak extension, [open question](10-open-questions.md)), and optional Google, Microsoft, or Apple login through Keycloak identity brokering.
- The user record stores the Keycloak `sub`, email, display name, and locale. Keycloak remains the source of truth for identity.

## Invitation flow

```mermaid
sequenceDiagram
    autonumber
    actor O as Organizer
    actor M as Invitee
    participant PS as Parse Server
    participant MAIL as Email
    participant W as Next.js
    participant KC as Keycloak
    O->>PS: inviteMembers(tripId, emails)
    PS->>PS: Create Invitation (token hash, role, expiry)
    PS->>MAIL: Themed invitation email with the invite link
    M->>W: Open /invite/token
    W->>PS: getInvitationPreview(token)
    PS-->>W: Trip name, dates, theme, organizer name (no member data)
    W-->>M: Animated invitation card (no login needed)
    M->>W: Tap Join
    W->>KC: Sign in or register (login_hint = invited email)
    KC-->>W: Signed in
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
- **Web Push:** `web-push` with VAPID. Subscriptions are stored in `PushSubscription`. Expired endpoints are cleaned up.
- Quiet hours and per-category settings apply. Critical day-of messages override quiet hours.

## Files

- The Parse S3 adapter points to **MinIO**, in a **private bucket**.
- Files are never public. A Cloud function checks access and returns a **short-lived presigned URL**. This applies to tickets, documents, and photos.
- Uploads are checked for type and size. Images get thumbnails (sharp) and have **EXIF location stripped**.

## Maps, places & weather

- **MapLibre GL JS** with a style per theme. The tile source is an [open question](10-open-questions.md): self-hosted Protomaps (PMTiles on MinIO) or MapTiler.
- **Geocoding:** Photon or Nominatim (self-hostable, OpenStreetMap-based).
- **Directions:** deep links to Apple Maps or Google Maps. Walking-time estimates for "leave in N min" come first from straight-line distance, and later from a routing engine.
- **Weather:** SMHI open data for Sweden and Open-Meteo globally, cached on the server per location and hour.

## Offline & PWA

- **Installable PWA** with a custom install prompt shown at a good moment, such as after the RSVP.
- **App shell** is precached. **Trip data** persists from the TanStack Query cache to IndexedDB.
- **Tickets and documents** for the next 48 h are cached automatically. Members can mark others "available offline".
- **Map tiles** for the trip area are cached when viewed.
- **Offline writes** (check-in, choice, "running late") are queued and replayed. The server is authoritative, and changes after a deadline are rejected with a friendly explanation.
- A clear offline indicator is shown, and stale data shows its age ("updated 12 min ago").

## Internationalization

- Routes are `/{locale}/…` through next-intl. The locale is negotiated from the member's setting, then `Accept-Language`.
- `<html lang dir>` is set per locale (see the [RTL rules](05-design-system.md#internationalization--rtl)).
- CI fails on missing keys in `en` and `sv`. `ar` is checked from Phase 5, but its plural forms are validated whenever keys exist.

## Security headers

- A **nonce-based CSP** with `connect-src` limited to the app, Parse, LiveQuery (wss), Keycloak, and map-tile origins. Tests assert the policy, following the pattern in Huge's `server/test/hardening.test.js`.
- HSTS, `X-Content-Type-Options`, a strict `Referrer-Policy` (which matters because tokens appear in invite and partner URLs), `Permissions-Policy`, and `frame-ancestors 'none'`.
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

The seed prints login links for test users (`organizer@example.test`, `member1…12@example.test`) and the partner link for the demo restaurant. All emails land in Mailpit.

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
| i18n | Custom check | Missing keys, unused keys, Arabic plural coverage |

## Deployment

- **Docker images:** `web` (Next.js standalone output) and `server` (Parse Server; the worker runs the same image with a different command).
- **Kubernetes** manifests or Helm chart in `infra/k8s/` (later), aligned with RISE's existing cluster setup if that is the target ([open question](10-open-questions.md)).
- MongoDB runs as a replica set with daily encrypted backups. Restores are tested every quarter.
- Configuration comes from environment variables and secrets from Kubernetes Secrets. Nothing sensitive lives in the repository.
- **Observability:** structured JSON logs (pino) with **redaction of tokens and health data**, health and readiness endpoints, and error tracking (self-hosted, such as GlitchTip or Sentry).

---

Next → [07 · Data model](07-data-model.md)
