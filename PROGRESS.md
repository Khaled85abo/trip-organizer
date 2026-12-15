# Implementation progress

Living tracker for the [roadmap](docs/09-roadmap.md). Updated as work lands.

**Current phase:** Phase 3 · Delight & day-of: in progress (see below). The whole app was redesigned after the mock-ups in [`design/`](design/) on 2026-12-04 (see "Redesign"); members sign in with an emailed code since 2026-12-05 (see "Fourth review"). Phase 2 is built and verified locally; its remaining items are the first CI run on GitHub, a pilot trip, and the deferred items listed under Phase 2.
**Legend:** ✅ done · 🟡 in progress or waiting · ⬜ not started · ⏸ deferred (reason given)

---

## Phase 0 · Docs & decisions

| Item | Status | Notes |
|---|---|---|
| `docs/` written | ✅ | |
| Open questions answered or deferred | 🟡 | Phase 1 runs on the documented recommendations below. They still need confirming. Q15 (object storage) added. |
| ADR-0004 (partner links), ADR-0006 (MongoDB) accepted | ⬜ | Both still *Proposed*. Phase 1 builds on MongoDB. |

### Assumptions Phase 1 is built on (to confirm)

| Question | Assumed for now | Cost of changing later |
|---|---|---|
| Q3 MongoDB or Postgres | **MongoDB 8** (single-node replica set locally) | Low in Phase 1: only `DATABASE_URI` and the compose service. |
| Q4 Keycloak | **Decided 2026-12-05: members sign in with a code sent by email** ([ADR-0007](docs/decisions/0007-email-code-sign-in.md)). Keycloak (dedicated realm `trip-organizer`, local 26.8) is kept, off unless `AUTH_KEYCLOAK=on`. | Low: the realm export is the only artefact. |
| Q6 CI platform | **GitHub Actions** | Low: one workflow file of plain npm scripts. |
| Q10 Assets | **Lucide icons + code-drawn ambient effects**, and since 2026-12-07 the visual direction guide's 32 feature icons (cut from the PDF, see "Design system and icon library"). No commissioned art yet. | None: assets slot in per theme; separately exported icons replace the cut-outs file for file. |
| Q15 Object storage | **`pgsty/minio`** locally (official MinIO images are discontinued) | None for code: only the S3 endpoint changes. |
| First two themes | **Archipelago** (light-first) + **Winter Aurora** (dark-first) | None. |

---

## Phase 1 · Foundations

Definition of done: a developer runs `docker compose up && npm run dev`, signs in with a seeded Keycloak user, sees an empty trip list in both themes and both languages and in pseudo-RTL, and CI is green.

| # | Item | Status | What exists |
|---|---|---|---|
| 1.1 | npm workspaces monorepo | ✅ | `apps/web`, `apps/server`, `packages/shared`, plus `tools/`, `scripts/`, `e2e/`, `infra/`. |
| 1.2 | `infra/docker-compose.yml` | ✅ | MongoDB 8 (replica set), Keycloak 26.8 + Postgres 17 with realm import, MinIO, Mailpit, Parse Dashboard. All with health checks; `npm run infra:up` waits for them. |
| 1.3 | Parse Server schema, CLPs, per-trip roles | ✅ | Defined schema with `lockSchemas` for `_User`, `_Role`, `Trip`, `TripMember`, `TripMemberPrivate`. Every class denies public access. Partial unique indexes. `createTrip` creates the trip, both roles (organizers ⊂ members) and the owner's membership. Field-level `beforeSave` guards. `routeAllowList` blocks every REST route the app does not use. |
| 1.4 | Keycloak → Parse login | ✅ | Auth.js v5 (Keycloak provider, PKCE + state, confidential client). Custom Parse auth adapter verifies the access token locally against JWKS (issuer, audience/`azp`, expiry, token type) and stores only the Keycloak `sub`. `syncProfile` copies the verified email and name. 24 h rolling Parse sessions. Sign-out revokes the Parse session and ends the Keycloak session. Keycloak tokens never reach the browser. |
| 1.5 | i18n, `dir`, logical-properties lint | ✅ | next-intl with `en`, `sv` and pseudo-RTL `en-XB`. `<html lang dir>` per locale. Custom ESLint rule bans physical Tailwind classes; a CSS check covers hand-written CSS; `npm run i18n:check` validates key parity, ICU syntax and (once Arabic exists) all six plural forms. |
| 1.6 | Theme engine + two themes with ambient effects | ✅ | Typed token contract, CSS variable generation, Tailwind v4 `@theme` mapping (default palette removed). Archipelago (waves and glints) and Winter Aurora (aurora curtains, stars, snow) in light and dark, plus the neutral Home theme. Safety tokens with fixed hues. In-house Canvas 2D ambient engine: lazy-loaded per theme, paused when hidden, adaptive quality within a 2 ms frame budget, off under reduced motion. Overlays portal into the active theme. |
| 1.7 | Motion primitives | ✅ | Spring presets per theme personality via `MotionProvider`; shared-element card → detail (`ExpandableCard`); reduced-motion switch (device setting, live, or in-app preference); direction-aware horizontal motion. |
| 1.8 | Core components in Storybook | ✅ | Storybook 11 with theme / mode / direction / motion / language toolbars. 25 stories: Button, IconButton, Badge, Avatar, AllergenChip, EmptyState, Skeleton, SegmentedControl, TripList, ExpandableCard, theme showcase. |
| 1.9 | CI | 🟡 | `.github/workflows/ci.yml`: lint, format, typecheck, unit tests (incl. contrast gate), build, permission tests, Storybook visual + axe, end-to-end against the Docker stack. Every job's commands pass locally. **Not yet run on GitHub**: the folder is not a git repository yet. |
| 1.10 | Definition of done verified | 🟡 | Verified locally from a cold start: `npm run infra:up && npm run dev`, then Playwright signs in through the real Keycloak page and checks the empty trip list in English, Swedish, pseudo-RTL, Archipelago and Winter Aurora, with axe. Remaining: a green first run on GitHub Actions, then commit the Linux visual baselines it produces. |

### Beyond the Phase 1 list

Built because the foundations needed them, or because they were nearly free:
- Trip page in its own theme (whole screen, header included), and a trip list with theme-coloured cards.
- LiveQuery wired into TanStack Query: a trip created elsewhere appears without a reload (end-to-end tested).
- Nonce-based CSP and security headers on every page; the policy is unit-tested.
- Development theme gallery at `/en/dev/themes` and a theme preview in the preferences menu.

### Test status (last full run 2026-12-04)

| Suite | Command | Result |
|---|---|---|
| Unit tests: theme contrast gate, colour maths, schemas, time zones, CSP, ambient budget, fonts, messages, components, lint rule | `npm test` | 73 passing |
| Cloud Code permission tests (real Parse Server, in-memory MongoDB) | `npm run test:permissions` | 54 passing |
| Storybook visual regression + axe (25 stories × 3 themes × light/dark × LTR/RTL) | `npm run test:visual` | 300 passing |
| End to end against the Docker stack | `npm run test:e2e` | 9 passing |
| Lint, format, typecheck, production build | `npm run lint`, `format:check`, `typecheck`, `build` | passing |

### Findings during Phase 1

- **MinIO images discontinued.** The official `minio/minio` image is gone from Docker Hub and Quay. Local development uses `pgsty/minio`. Production object storage is open question Q15.
- **`router` 2.3.0 breaks Parse Server 9.11.** It changed `Layer.match()`, so every internal Cloud Code query failed. Pinned to 2.2.0 with an npm `overrides` entry; remove it once Parse Server supports 2.3.
- **Parse SDK LiveQuery race.** The SDK's default LiveQuery client is created after an `await`, so two subscribers (React Strict Mode) opened two sockets and an unsubscribe cancelled the wrong subscription. The app now owns one `LiveQueryClient`.
- **Version choices.** TypeScript 6.0 and ESLint 9: typescript-eslint and the React/a11y lint plugins do not support TypeScript 7 or ESLint 10 yet. Auth.js v5 is still a beta (`5.0.0-beta.32`), pinned exactly. Stylelint was dropped because `stylelint-use-logical` 3.0.0 has a broken peer range; `tools/eslint/check-logical-css.mjs` does the job.
- **Parse error statuses.** Parse 9 answers refused operations with HTTP 400 and a sanitized "Permission denied" (code 119), not 403. Tests assert on the code.
- **Dependency advisories.** `ws`, `follow-redirects` and `@fastify/busboy` (inside Parse Server) are overridden to patched versions in the same major. Still open: `@graphql-tools/*` (prototype pollution in `mergeDeep`). The fix is a major version Parse Server pins exactly; the GraphQL API is not mounted (`mountGraphQL` is off). Revisit with the next Parse Server release.
- **Visual baselines are per platform.** Linux baselines from CI are the ones to commit; local macOS ones are gitignored.

### Not done in Phase 1 (by design)

- Background worker (reminders, deadline locks, purge): done in Phase 2.
- Email sending and themed templates: done in Phase 2.
- Uploads are disabled until a slice needs them (still off after Phase 2, see below).
- Lighthouse budgets in CI: Phase 3 per the roadmap. The ambient engine already enforces its frame budget.

---

## Phase 2 · Core loop MVP

Definition of done: a real small trip (10–20 people) can be planned end to end. The organizer sends no logistics email outside the app. The restaurant receives correct counts and allergy flags through its link. Permission tests cover every sensitive class.

### Assumptions Phase 2 is built on (to confirm)

As in Phase 1, the open questions the roadmap lists for Phase 2 use the documented recommendations, chosen so a later answer is cheap to apply.

| Question | Assumed for now | Cost of changing later |
|---|---|---|
| Q1 Product name | **"Trip Organizer"** stays the working name. It lives in one place per app (`app.name` in the web messages, `PRODUCT_NAME` for emails). | Low: two constants and the message files. |
| Q7 Map tiles | **No map in Phase 2.** Locations are a name, an address and directions deep links (Apple Maps, Google Maps). The trip map is Phase 3. | None now. |
| Q8 Partner-link PIN | **Off by default; on automatically when `names:read` is granted.** | Low: one rule in `createPartnerLink`. |
| Q9 Retention | **Health snapshots purged 30 days after the trip ends** (organizer can set 0–90). | Low: a trip setting and the purge job. |
| Q13 Journey view | **Vertical path, horizontal focus line**, as proposed in the docs. | Medium: the path and gestures, not the data. |
| Q15 Object storage | Unchanged (`pgsty/minio` locally). Uploads stay off until a slice needs them. | None for code. |

### Plan

| # | Item | Status | What exists |
|---|---|---|---|
| 2.1 | Shared domain: module registry, activity, action, profile, invitation and partner schemas, allergen conflicts | ✅ | `packages/shared`: seven module config schemas (gathering, transport, meal, ticketed, free time, briefing, custom) with choice schemas and the actions each module adds; `saveActivity` input as a discriminated union on `type`; actions with answer forms and fallbacks; travel profile, snapshot and consent rules; partner scopes, presets and the Q8 PIN rule; email list parsing; dish-conflict checks (allergens, intolerances, diets, lactose-free); open-action and deadline-urgency logic shared by web, server and worker. |
| 2.2 | Server: classes, CLPs and Cloud functions for activities, actions, choices, profile and consent | ✅ | 14 new classes, all deny public access; clients only read them (ACLs decide what), and every write goes through a Cloud function. `saveActivity` keeps module actions in step and asks members to choose again when their dish or slot disappears. `saveChoice` and `completeAction` enforce deadlines, participation and capacity (checked after the write). Organizers may act for a member: flagged and audit-logged. The profile is owner-only; per-trip snapshots exist only while consent is active and follow profile edits. |
| 2.3 | Server: invitations (email, preview, accept, approval) | ✅ | Themed emails (en, sv) via nodemailer to Mailpit. Tokens are 256-bit and stored as SHA-256. The preview shows no member data. A different signed-in email waits for organizer approval. Resend, revoke, rate limits. |
| 2.4 | Server: partners (links, scopes, projections, `menu:write`, `status:write`, audit) | ✅ | Projections per scope: headcount, dish counts, per-guest needs by guest number; names only with `names:read` and the guest's consent. PINs hashed with Node's built-in argon2id, locked after 5 failures. A change digest for the "since you last looked" banner. Every view and write in `AuditLog`. |
| 2.5 | Server: pods, change log, notifications, worker (reminders, deadline fallbacks, trip states, retention purge) | ✅ | Pods with an atomic counter, waitlist and promotion. `ChangeLog` on every timeline edit; time, place and cancellation changes notify members. In-app `Notification` plus email, with an opt-out. Worker (`npm run worker`, part of `npm run dev`): reminders a day before deadlines, claimed atomically with a lease; fallbacks at the deadline; Planning → Live → Wrapped → Archived; the Q9 purge. |
| 2.6 | Web: creation wizard, trip settings, timeline builder with module editors | ✅ | Wizard: name, dates, time zone, destination, theme picker with live previews in each theme (winter dates suggest Winter Aurora), invitations by paste or CSV, review. Settings: details, theme and mode, emergency information, trip contacts, retention days, member pods. Builder: days in the trip's time zone, a module picker, one editor per module (menu editor with EU-14 allergen tags and diet labels, slots, suggestions, briefing), organizer questions with deadlines and fallbacks, duplicate, copy to another day, cancel, delete, and gentle validation hints. |
| 2.7 | Web: invitations, landing page, accept, consent step, travel profile | ✅ | `/invite/[token]`: the trip in its own theme before sign-in; Join signs in with the invited address prefilled and accepts on return. Consent step in plain language (organizers, partners without names, first names, emergency contact), changeable any time. Travel profile: diet, the EU-14 allergens with severity and adrenaline pen, intolerances, alcohol, accessibility, emergency contact, email opt-out. People page: invite, resend, revoke, approve, roster. |
| 2.8 | Web: Journey view, list view, activity detail, inline actions | ✅ | The vertical path with a focus line at 40 %, snap scrolling, the focused point's card with "Your part", inline actions, place and directions; badges (action, deadline, done, cancelled), day markers, "N things need you", "Jump to now", gentle auto-advance when idle, "What's new" from the change log. Themed path: a rope with a buoy for Archipelago, a glowing constellation for Winter Aurora; depth by distance with scroll-driven animations; all of it off under reduced motion. The DOM is a chronological list; arrow keys move between points. Inline actions: dish picker with allergen and diet conflicts sorted last, slots with places left, slide-to-confirm (also a button), yes/no, short forms, and the stamp. Day-by-day list and a full activity page with the pod board. |
| 2.9 | Web: actions hub, completion dashboard, nudges, exports, emergency card, notifications | ✅ | To-dos with a progress ring, consent status, trip-wide questions inline, deadlines colour-graded, and the theme's celebration at 100 %. Dashboard: completion per action with names and one-tap nudges, dietary summary, members' consented needs and emergency contacts, CSV export (formula-safe) and a print-styled report for PDF. Emergency card: 112, trip contacts, nearest hospital, the member's own critical needs. Notification bell with a live list. |
| 2.10 | Web: partner management and the kitchen view | ✅ | Partners with scope presets per type, links shown once, PIN when names are on, email to the partner, last viewed, revoke and regenerate. `/p/[token]`: headcount, counts per dish, alcohol-free count, per-guest needs by number with severity flags and the adrenaline pen, the change banner, menu publishing (`menu:write`), status updates (`status:write`), a printable kitchen sheet, Swedish or English. Polls every minute and on focus. |
| 2.11 | Seeded demo trip and golden-path E2E | ✅ | `npm run seed`: test users sign in through Keycloak's real login form, invitations are accepted from the Mailpit emails, and a three-day trip uses every Phase 2 module with eight onboarded members, pods and a restaurant link. Golden path E2E: organizer creates a trip and a lunch with a menu, invites; the member accepts, sets a severe nut allergy, sees the conflict and picks a dish; the restaurant sees 2 guests, the dish count and the allergy flag, and no name. axe on both pages. |

| 2.12 | Definition of done verified | 🟡 | Verified locally: the golden path and the seeded trip run end to end, and the server-side permission tests cover every new class. Remaining: a pilot with a real small trip, and CI on GitHub. |

### Test status (last full run 2026-12-04)

| Suite | Command | Result |
|---|---|---|
| Unit tests: Phase 1 suites plus module configs, menu validation, allergen and diet conflicts, open actions, deadlines, email lists, partner links, zoned times, Journey points | `npm test` | 110 passing |
| Cloud Code permission tests: Phase 1 classes, timeline, choices and deadlines, opt-in and slots, invitations, profile and consent, notifications, partner projections and PINs, pods, dashboard, CSV, worker jobs | `npm run test:permissions` | 112 passing |
| Storybook visual regression + axe (30 stories × 3 themes × light/dark × LTR/RTL) | `npm run test:visual` | 360 passing |
| End to end against the Docker stack, including the golden path | `npm run test:e2e` | 10 passing |
| Lint (with i18n: 817 keys in en and sv), format, typecheck, production build | `npm run lint`, `format:check`, `typecheck`, `build` | passing |

### Where Phase 2 differs from the docs

- **Clients read, Cloud functions write.** The docs had members writing choices directly with `beforeSave` checks. Every write now goes through a Cloud function and CLPs refuse direct writes; recorded as rule 8 in [07 · Data model](docs/07-data-model.md).
- **Email templates** are inline-styled HTML built from the theme tokens, not React Email: no React in the server, and mail clients render them as is. [06 · Architecture](docs/06-architecture.md) updated.
- **Forms** use controlled React state with the shared zod schemas, not React Hook Form. The nested module editors (courses, dishes, slots) fit plain state better. Docs updated.
- **PDF export** is the print-styled report page and the browser's "Save as PDF", not a PDF library.
- **Timeline builder:** no drag and drop yet. Activities are placed by their date and time, with duplicate and "copy to another day". No live member preview in the editor.

### Findings during Phase 2

- **Parse rate-limit paths** go through path-to-regexp 8, which has no `(a|b)` alternation: Parse refuses to start. One entry per function path.
- **Node has argon2 built in** (`crypto.argon2`, Node 24.7+), so partner PINs need no native dependency.
- **React compiler lint rules** (react-hooks 6) flag `setState` in effects, refs read during render and impure calls during render. Fixed with remounting by `key`, child components initialized from loaded data, and `useNow`.
- **Dialogs portal into the trip's theme**, never into `<html data-theme="home">`, which a naive `querySelector('[data-theme]')` would return.
- **`Parse.Query(Parse.User).get()` is a find** on `_User`, which the CLP refuses by design; `Parse.User.me(sessionToken)` reads the member's own record without storing a current user.
- **Message keys are type-checked** (next-intl `AppConfig`), so a missing English key fails the typecheck.
- **Swedish strings** for Phase 2 were written without a native-speaker review. Worth a read-through, especially the allergy, consent and safety wording.
- ⚠️ **Parse log files hold request inputs and are committed.** Parse writes every failed Cloud function call and trigger to `apps/server/logs/` with its full input: sign-in addresses and codes, and allergies from a failed profile save. The folder is not in `.gitignore`; its four files (test data only, no remote yet) went into git. Ignore and untrack it before the first push, and decide Parse's `logLevels` for production. Found while documenting the Parse Dashboard (2026-12-05).
- ⚠️ **The Parse Dashboard reads health data without an audit entry**, while docs 02 promises that platform-admin access to trip data is logged. Fine for development; it must not be the operators' route to real data. See [docs/tools/parse-dashboard.md](docs/tools/parse-dashboard.md#privacy-and-security).

### Not done in Phase 2 (deferred, with reason)

- ⏸ **Cover photo in the wizard, and per-person tickets with QR codes.** Uploads stay off: files need access-checked, short-lived URLs (and Q15 decides the store). Ticketed activities show a group ticket code for now.
- ⏸ **Waitlist for opt-in activities with a capacity.** A full activity refuses the RSVP; pods already have a waitlist.
- ⏸ **Quiet hours and per-category notification settings.** Members can turn email off; everything still arrives in the app.
- ⏸ **Partner emails for "final numbers ready" and important changes.** Partners see changes in the banner when they open the link.
- ⏸ **Removing members and promoting co-organizers after they joined.** Co-organizers can be invited as such.
- ⚠️ **Rate limits by client address.** Invitation and partner pages call Parse from the Next.js server, so Parse sees one address. Production needs the client address forwarded (`X-Forwarded-For`) and Parse's `trustProxy` set. A per-token budget in the partner functions covers the gap for now.
- ⚠️ **Audit of organizer reads.** The dashboard, report and CSV export log every read of health data; an organizer querying `TripMemberPrivate` directly is not logged per read. Consider moving organizer reads behind a Cloud function before external use.


---

## Redesign after `design/` (2026-12-04)

The first look (flat cards, serif headings, emoji as imagery) fell short of the bar. The two mock-ups in [`design/`](design/) are now the ground for the design; [05 · Design system](docs/05-design-system.md#visual-language) describes the visual language.

| Area | What changed |
|---|---|
| Tokens | Theme contract gains `gradients.cta` and `on-cta` (contrast-gated on every stop, like the hero). Home and Archipelago: sky-to-peach pastel, navy text, glass cards, Plus Jakarta Sans. Winter Aurora: lavender-mint light mode, aurora call to action. Dark modes are dusk versions. DM Serif Display and DM Sans dropped. |
| Art | `components/art/`: glossy illustrations per module and transport mode (plate, bus, train, ferry, sailboat, plane, car, binoculars, pin, ticket, shield, sparkles), bubbles with tones and a warm "now" glow, the travel-case app mark, and scenery per theme (waterfront town, fells under the aurora, hills). Development gallery at `/en/dev/art`. |
| Shell | Fixed sky backdrop, scenery (or the cover photo) across the top, a floating frosted tab bar (Home, My trip, Plan for organizers, To-dos with a count, Settings). The Settings sheet holds organizer tools, the day list, the emergency card, profile, appearance and sign-out. The old top bar and trip tabs are gone. |
| Journey | Bubbles on a centred line; the point in focus moves aside, grows and glows with "Now"/"in 2 days", its fact card beside it; actions open in a sheet; a date pill jumps between days. Focus is the middle of the view (was a 40 % line). |
| Activity page | Bubble, title and tagline ("Enjoy your meal!"), a fact table with coloured icons, "Your choices", details. |
| Other | Trip cards show their theme's scenery; landing and sign-in redesigned; pill buttons with the orange call to action; white inputs; emails use the hero and call-to-action gradients with solid fallbacks. |

Accessibility held: the mock-ups' white-on-orange text cannot pass, so the call to action uses dark ink on orange. axe passes on every story in every theme, mode and direction, and on the end-to-end pages.

### Design follow-up (2026-12-04, after review)

Feedback: the member view is right; the sign-in page and the organizer screens looked like another product; the Journey's bubbles jumped when scrolling. Two more mock-ups arrived (`Choose Your Lunch in Stockholm.png`, `Saved Lunch at Nordic Bites.png`).

| Area | Status | What changed |
|---|---|---|
| Journey scrolling | ✅ | Everything about the point in focus (moving aside, growing, its card, the caption giving way to "Now") follows one value: how close the point is to the middle of the view. No layout swap, no CSS size transition fighting a layout animation. Scroll snap replaced by a soft spring that settles on the nearest point when the member lets go; jumps (day picker, "4 things need you") glide on the same spring. Reduced motion: instant. |
| Keycloak login theme | ✅ | `infra/keycloak/themes/trip-organizer`: extends Keycloak's unstyled `base` theme with the app's layout (sky, scenery, masthead, frosted card, white inputs, orange pill, language pills) for every Keycloak page. Tokens, scenery and mark are generated from the app (`npm run keycloak:theme`); Plus Jakarta Sans bundled (OFL). Mounted in Docker, `loginTheme` set in the realm export. English and Swedish wording in the app's voice; Arabic keeps Keycloak's own strings. axe clean on sign-in, error, register, forgot password, Arabic, light and dark. Existing realms need `loginTheme` set once (done locally with `kcadm`), or `npm run infra:reset`. |
| Organizer screens | ✅ | Shared pieces: `PageHero` (bubble, title, tagline), `SectionHeading`, `RowCard`/`RowArt`, `RowMenu` (overflow actions), `FactDot`; `Notice` restyled to the mock-ups' soft box with a round icon. New art: calendar, chart, store, gear, cloche, check. Plan: hero, day headings, illustrated activity rows (tap to edit, the rest in the ⋯ menu), illustrated module picker, readable trip-wide questions. Dashboard: illustrated stat tiles, answers per activity with its art, gradient progress, dietary rows with icons, member rows with avatars. People, partners, trip settings and the new-trip wizard: the same hero and "heading, then card" rhythm; partner links show their scopes as checks. The Settings sheet and the activity editor use the same art. axe clean on every screen at 390 px. |
| Dish choice after the new mock-ups | ✅ | "Choose your lunch": diet filter chips (All, "Suits me" when the member has needs, the diet labels on the menu), dish cards with an illustration chosen from the dish (salad, fish plate, plate, dessert), green diet tags, "Contains …", a round check and a blue ring when chosen; conflicts unchanged in the safety colours. Radios are named by the dish and described by its details and conflicts; the card is the hit area. "Your choice is saved!": green check with warm rays (springs; still under reduced motion), "Enjoy your lunch!", the chosen dishes, drinks, restaurant and time as fact rows, "You can change your choice until …", Change my choice and, in the Journey sheet, Back to my trip. |

**Checks after the follow-up (2026-12-04):** lint (i18n: 1001 keys in en and sv, logical CSS now also over the Keycloak theme), format, typecheck, production build, unit 137, end to end 11 (golden path through the themed Keycloak page and the new dish choice), Storybook visual + axe 384 (Notices and Dish Picker baselines updated on purpose) all pass. Permission tests not rerun: the server was not changed. The Journey's depth effect moved from a CSS view timeline to the same scroll-linked value as the rest; view-timeline animations never "finish", which made the end-to-end axe helper wait forever.

### Main view, third review (2026-12-04)

Feedback on the Journey screen against `Pastel Stockholm Trip Planner UI.png`: the drawn buildings took about a fifth of the screen where the mock-up weaves a real city photo into the background; the icons were too big; the red alarm button did not belong in the header; multi-day trips should be split by day and swiped.

| Area | What changed |
|---|---|
| Cover photo | Inside a trip, the top of the screen is the organizer's cover photo, woven in: full strength behind the header, melting into the sky by about half its height, with a veil of the page colour behind the trip's name and a soft halo on the text. Its height follows the screen width (18–32 rem), so wide screens show the photo, not a sliver of sky. Trips without a cover show only the theme's sky: no drawn scenery and no reserved band under the header. The trip list and sign-in keep their drawn scenery. Fixed on the way: the photo never filled its box (`SecureImage`'s wrapper is always `relative`, which beat the `absolute` passed to it), so wide screens showed only the top of the photo. |
| Header and icons | No emergency button in the header (the card stays in the Settings sheet). Smaller travel case, no emoji badge, title one step smaller, lighter 40 px bell. Journey bubbles 112 px in focus (128 px on wide screens), down from 128/160; rows 13 rem, down from 15. |
| Days | One page per day, side by side: swipe left and right (mirrored in RTL), the arrows beside the date pill, the pill's list, or Arrow Left/Right on a point. Each day keeps its own point in focus. A day opens on what is now or next, else its first point, or for a past day, its last. Off-screen days are `inert`. "N things need you" and "Jump to now" slide to the right day with the point already in place. Day numbers count from the trip's first day. |

**Checks (only what changed):** typecheck, lint (with the logical-CSS check and i18n, 1003 keys), format, the golden-path end-to-end test, and axe on the three-day demo trip (phone, desktop, pseudo-RTL) all pass. The day pager was driven in a real browser: the arrows, a trackpad swipe, a touch swipe, a half swipe released, and the keyboard, in LTR and RTL, with no console errors. The full suites were not rerun.

### Fourth review (2026-12-05)

Feedback: the icons were better, but the point in focus and its card were still oversized; signing in through Keycloak was too much for members, who should be in quickly, with an emailed code and an installable app instead (Keycloak kept for later); the path's line suggested something before the first point and after the last; the day arrows said little.

| Area | What changed |
|---|---|
| Point in focus | 92 px on phones, 104 px wide (was 112/128); the others stay about 69/78 px. Softer, smaller warm halo. Compact focus card: 15–16 px title, 13 px facts kept to two lines, at most four facts (two when an answer is needed), 16 px icons, smaller "in 2 days" pill. |
| Path line | Runs from the day's first bubble to its last, measured with the points (offsets, so the motion's transforms do not move it), solid with no fades. No line for a one-point day. |
| Day tabs | "Day 1 · Mon 7", "Day 2 · Tue 8", … replace the arrows and the date pill. The pager publishes its position in days as it scrolls; the highlight travels between tabs and each tab grows (0.8 → 1) and takes the highlight's colours by how much of its day is on screen, so a swipe or a tap moves them continuously. Many days: the row scrolls and keeps the day in view. "Jump to now" floats at the end of the tab row, so it no longer pushes the path down when it appears. |
| Sign-in with an emailed code | [ADR-0007](docs/decisions/0007-email-code-sign-in.md). Server: `requestSignInCode` and `signInWithCode`; `SignInCode` class (master only, HMACs of address and code, TTL index); 10-minute codes, 5 guesses counted atomically before the check, single use, latest code only, 5 codes an hour and 10 a day per address (configurable; development 100/1000), per-network limits 20 and 60 a minute; sessions from Parse's `/loginAs`; new accounts get the verified address. The code email shows the code large and in the subject. Web: sign-in card (email → code → name for a new account), auto-submit on six digits, resend after 30 s, `parse-session` Auth.js provider that checks the token with Parse. Invitations: Join sends the code to the invited address and joins once the code (and name) is in. Keycloak: provider, adapter, realm and theme kept; on with `AUTH_KEYCLOAK=on`. |
| Installable app | `app/manifest.ts`, icons from the app mark on the Home sky (`npm run icons:build -w @trip-organizer/web`), Apple web-app tags, theme colour. "Keep your trip one tap away" card on the trip list (the browser's prompt on Chromium, Safari's Share steps on iOS; Not now hides it for 30 days) and an "Add to home screen" row in the Settings sheet; both hidden once installed. `public/sw.js` (production builds only): an offline page and cache-first hashed static files, no pages or trip data; served with `no-cache` and its own CSP. |

**Checks (only what changed):** server tests for sign-in codes (new, 19), schema and auth (63 with them); web unit tests that load the messages (8); typecheck, lint, logical CSS, i18n (1026 keys) on the changed files; end to end: foundations (now signing in with a code, axe on both sign-in steps) and the golden path (Join with a code from Mailpit, name step), 9 passing; Storybook visual + axe for the bubble story (12). In a real browser: sign-in as a new and an existing user, the Journey at 390 px and 1280 px and in pseudo-RTL, a tab tap mid-glide, the install card on an iPhone profile (axe clean, Not now survives a reload), the manifest and icons, and the service worker serving the offline page. The full suites were not rerun.

**Open:**
- Sessions still end after 24 h without use (Parse and the cookie). An installed app will ask for a new code after a quiet day; a longer rolling session (say 14 days) is a one-line change in each, but a security decision.
- `npm run seed` still signs its test users in through Keycloak's form, so it needs the Keycloak container; the app itself does not.
- The service worker only registers in production builds; development always serves fresh code.

---

## Phase 3 · Delight & day-of

Definition of done: members use the app as their only source of truth on the trip day, even with poor signal. Post-trip rating ≥ 4.5. The weekly-active target from the vision is met on a pilot trip.

### Open questions for Phase 3

| Question | State | Effect |
|---|---|---|
| Q7 Map tiles, geocoding, weather | **Provisionally answered 2026-12-05:** OpenFreeMap tiles and Photon place search, both behind settings (see "Requests from the trip admin"). Still to decide for production. The docs recommend MapTiler first, then self-hosted Protomaps; MapTiler needs an API key, Protomaps needs a downloaded map extract. Photon (geocoding) and Open-Meteo or SMHI (weather) are third-party services. | The trip map and place search are built on it; weather is not started. `NEXT_PUBLIC_MAP_STYLE_URL` and `GEOCODER_URL` choose the providers. |
| Q15 Object storage | Unchanged: `pgsty/minio` locally, production store still open. | Uploads work against any S3-compatible store, or MongoDB GridFS when no S3 endpoint is set. |
| Q2 Pilot audience | Unchanged: the recommendation (company events first) is assumed. | The School trip pack stays in Phase 4. |

### Plan

Built one area at a time in the main session (parallel agents were tried and stopped; none left changes).

| # | Item | Status | What exists |
|---|---|---|---|
| 3.1 | Uploads and private files | ✅ | `POST /uploads` checks the bytes and re-encodes images to WebP (EXIF and GPS dropped), stores to S3 or GridFS, records a pending `Upload`; Cloud functions claim it. `fileUrls` signs short-lived URLs only for objects the caller's own session can read. Browser: `uploadFile` with progress, batched `useFileUrls`, `SecureImage`, `UploadButton`. In use by the cover, photos, documents and who's-who photos. |
| 3.2 | Photos, documents vault, cover photo with accent, who's who | ✅ | Server: `addPhoto`, `updatePhoto`, `setPhotoHidden`, `deletePhoto`, `saveDocument`, `deleteDocument`, `setTripCover`, `saveMyCard`, with permission tests. Web (Settings sheet → This trip): **Photos**: masonry wall, filter by activity, lightbox with caption, hide (organizers) and delete. **Documents**: yours, for everyone and (organizers) members' documents; files open through signed links; codes show as a large QR code drawn as SVG on white. **Who's who**: everyone's card with photo, about, fun facts and contact only when shared; your own card editor. **Cover photo** in trip settings replaces the scenery, with the title on frosted glass; its colour can become the trip accent. Offline documents arrive with the PWA (3.6). |
| 3.3 | Launch themes (Midsommar, Autumn, Fjäll, Desert), suggestions, theme switch reveal | ⬜ | |
| 3.4 | Calendar feed (ICS) and the full Journey view (day scrubber, leave in N min, past memories) | ⬜ | |
| 3.5 | Chat, polls, feedback | ⬜ | |
| 3.6 | PWA: install, offline data and files, offline writes, Web Push, notification settings | 🟡 | Installable app done (manifest, icons, install offer, service worker with an offline page; see the fourth review). Offline data and files, offline writes, Web Push and notification settings remain. |
| 3.7 | Signature moments: animated invitation, countdown, dish ticket, pull to refresh, pod pop-in | ⬜ | |
| 3.8 | Trip map, place search, weather | 🟡 | Map tab and place search built on a provisional Q7 answer (see "Requests from the trip admin"). Weather: planned 2026-12-11 after `design/My Trip_ Stockholm Weather Themes.png` (9 conditions × day/night, seasons, Open-Meteo, painted scenes on My Trip), see [plans/weather-scenes.md](docs/plans/weather-scenes.md). Scene sets built 2026-12-15 (organizers paint the twelve plates per city and reuse them, see "Weather scene sets"); the forecast, the scene on My Trip and the badge are not started. |
| 3.9 | Accessibility audit (WCAG 2.2 AA) and Lighthouse budgets in CI | ⬜ | |

### Requests from the trip admin (2026-12-05)

Six user stories: a lost member shares their location with the group guide; the admin sets when meal choices close, clearly for members; a Map tab with the trip's stops; travel options (own ticket with help from a guide, ride sharing, each member's ticket in its event, several ways to travel to choose from); choices members clearly see, with a default for those who do not choose; and the app opening on the current step.

| Area | Status | What exists |
|---|---|---|
| Shared rules | ✅ | `helper` is invitable and shown as **Group guide**; `isGuideRole` (organizers + guides). Places take a `geo`. Transport legs offer `travel` ways (`group`, `rideshare`, `own`) with notes and a `defaultWay`; `travel` choices (`way`, `drive.seats`, `rideWith`); a leg asks members to choose when it has several ways or shared rides. Meals take a `defaultChoice`. Module `choose` actions get a `default` fallback when a valid default exists. Deadline presets (30 min, 1 h, 3 h before, the evening before at 18:00). Help-request inputs. |
| Server | ✅ | `HelpRequest` (ACL: the member, organizers role, each guide; LiveQuery; TTL two days after the last change; location removed when sharing stops or the request closes). `askForHelp` (tells guides in the app and by email), `updateHelpLocation` (member only, at most every 15 s, until `sharingUntil`), `stopSharingLocation`, `resolveHelpRequest` (member or guide). `searchPlaces` (organizers; Photon through the server; the public Photon in development). Ride sharing in `saveChoice` (seats checked after the write; fewer seats or no longer driving releases the latest passengers and tells them), `rideBoard` (riders' names only to their car and guides). Dropped travel ways ask members to choose again. At the deadline, members without a choice get the default as a real `Choice` (the kitchen counts it) with a `defaulted` response. Rate limits for the new functions. |
| Choices and deadlines (web) | ✅ | Editor: "When choices close" with presets and a plain sentence ("Members can choose and change until Mon 7 Dec, 08:00"), what happens after (default or none), a warning without a deadline; new meals start at "the evening before". Meal: "Choose for those who do not" (a dish per course and drinks). Members: a chip per open choice at the top of the Journey ("How will you travel? · Boat to Sandhamn · by Mon 08:00"); the dish picker and travel picker say until when they can change, what they get if they do not choose, and, after the deadline, that choices closed (and that they got the default). Plan hint for legs with a choice and no deadline. |
| Travel (web) | ✅ | Transport editor: ways to travel (switches; the last one cannot be turned off), notes for drivers and own-ticket travellers, the default way. Travel picker: group transport, shared ride (offer seats with "leaving from", or join a car with seats left, or "I'm looking for a seat"; your passengers and who is still looking), own ticket (the note, "Ask a guide for help"). A leg members travel only on their own shows the same on its page. |
| Tickets in events (web) | ✅ | Activity pages show **Tickets**: the member's own and the group's, QR one tap away, "Add my ticket". Organizers: "Tickets · 3 of 12" opens each member's status with Add (file or code) and "Add one for everyone". Built on the documents vault (documents already carried an activity). |
| Help and location (web) | ✅ | Help sheet (I'm lost / ticket / something else; share for 15–120 min; message; phone, prefilled from the profile; who it goes to). A bar while sharing ("Sharing your location with your guides until 07:28 · Stop") on every trip page; the location follows the phone while the app is open. "I'm fine now". Guides: "1 person needs help" with message, last seen, Show on map, Directions, Call, Sorted; notifications open the map at the request. People: invite as Group guide. |
| Map tab (web) | ✅ | Bottom bar: Home, My trip, (Plan), **Map**, To-dos, Settings. **Redesigned after review (2026-12-05)** to the Map screen of `design/Pastel Stockholm Travel App Mockup.png`: full-screen map in the app's own pastel style (`components/map/mapStyle.ts`: cream land, sky water, mint parks, white streets; dusk palette in dark mode) over OpenMapTiles vector tiles; stops are the activities' glossy bubbles (React rendered into MapLibre markers through portals) with a step number, the one in focus larger, glowing, with its time and name; a solid route in the theme's colour and dotted transfers; it opens zoomed on the next step (the Journey's rule). Frosted stop cards along the bottom (step, kind, time, walk time and distance after "Show where I am", Get directions, details) that the map follows as they are swiped. Floating day tabs, round "Show where I am" and "Ask a guide" buttons, a status pill for a member's own request (Stop, I'm fine now) and, for guides, "N people need help" with the member's bubble and name on the map. Place picker in the activity editor (activity place, and a leg's departure and arrival): search or tap. MapLibre loads only on map pages; its worker is copied from the installed package to `public/vendor` before `dev` and `build` (gitignored). CSP allows the style's origin. |
| Opening on the current step | ✅ | The Journey opens on what runs now, the one that started last, unless it began on an earlier day and something is still to come today (a day-one meeting or a long conference no longer hides today's lunch); cancelled points are passed over. `/`, where the installed app starts, goes straight to the trip happening today in its own time zone (the one that started last), else the trip list. Signing in still lands on the trip list. |

**Q7, provisionally answered:** the trip map uses **MapLibre with OpenFreeMap's vector tiles** (OpenStreetMap data, no key, no account) drawn in the app's own style, and **Photon** for place search, through the server. Both are settings (`NEXT_PUBLIC_MAP_TILES_URL` and `NEXT_PUBLIC_MAP_GLYPHS_URL`, `GEOCODER_URL`), so MapTiler or a self-hosted Protomaps or Photon is a configuration change. Privacy: OpenFreeMap sees members' IP addresses and which map tiles they load; place-search queries leave from the server only. Production should run its own tiles and geocoder before external use.

**Checks (only what changed; the full suites were not run):**
- Shared: `src/modules/choices.test.ts` (new, 12) with `modules.test.ts`: 23 passing.
- Server: `test/dayOf.test.ts` (new, 20: help requests and who reads them, the guide role, place search with a stubbed geocoder, ride sharing, default choices at the deadline), plus `schema`, `timeline` and `operations` (54), whose code changed.
- Web: `lib/trip/points.test.ts` (4 new cases for day 2), `lib/trip/happening.test.ts` (new, 3), `lib/security/headers.test.ts` (map style origin), `messages/messages.test.ts`: 25 passing.
- Typecheck (shared, server, web), ESLint and Prettier on the touched files, logical CSS, i18n (1202 keys, en and sv).
- In a real browser at 390 px against the dev stack: the transport editor (ways, deadline presets, place search with Photon), pins on three stops, the meal default, the member's choice chip, the travel picker (offering seats), the tickets manager, the help sheet with a shared (mocked) location, the sharing bar, and the guide's map with the member's pin and the dashed transfer. No console errors. This changed the local demo trip (the boat offers all three ways, three stops have pins, the lunch has a default, member1 drives).

**Open:**
- Sharing a location needs the app open: browsers give no position to a closed web app. Web Push (3.6) would at least wake the guide's phone; the email goes out now.
- Group guides see every help request on the trip; the docs' "helper sees only their group" waits for groups.
- The Journey's sheet and the list view do not show event tickets yet; the activity page does.
- Swedish strings for these features have not had a native speaker's read-through.

**Map review (2026-12-05):** "very pale and disappointing": it used a grey stock style, numbered dots and a list under a framed map. Rebuilt as above. Checks: typecheck, ESLint, Prettier, logical CSS, i18n (1211 keys), the web tests touching the CSP and messages (25), and the map driven in a browser at 390 px (opening on the next step, a bubble tapped, cards swiped, Day 2, "Show where I am", asking for help, the guide's pill and the member on the map) and at 1280 px in dark mode, with no console errors.

### Design sheet review (2026-12-05)

Feedback: the map drew straight lines between stops where the mock-up's lines follow the way people travel; the other screens of `design/Pastel Stockholm Travel App Mockup.png` should be used too, keeping what matters (the dietary screen must show the allergy level).

| Area | What changed |
|---|---|
| Routes along real paths | `tripRoutes` (server): walks via OSRM foot (car when there is no footpath or over 15 km), bus and car transfers via OSRM car, boats along the ferry lines read from the map's vector tiles (Dijkstra over the ferry graph, gaps up to 500 m at piers and tile edges joined at a cost), trains and flights as a gentle curve. Simplified, rounded, cached 60 days in `RouteCache` (master only, TTL, unique key); 60 calls a minute. The map draws walks solid and transfers dotted, nothing until the routes are in. Strömkajen → Sandhamn now follows the waterway through the archipelago. New server dependencies: `@mapbox/vector-tile`, `pbf` (already in the lockfile through MapLibre). |
| Dietary preferences | After the mock-up's rows: diets as radio rows and the 14 allergens as check rows, each with a tinted icon and a round check. A ticked allergen opens "How serious is your … allergy?" (Allergy: "I react, but it is not dangerous" / Severe allergy: "A trace can be dangerous", in the safety colour) and the adrenaline pen, and its level shows on the row as a badge, announced as the checkbox's description (its name stays the allergen). |
| Settings | Profile card at the top (initials, name, email). One grouped list: Dietary preferences with a summary ("Tree nuts (severe allergy), Peanuts"), Language and look (opens the appearance controls), Email notifications (switch), Travel support (ask a guide); Install; an outlined red Sign out. |
| Travel options | Radio circles and a "Confirm choice" button, as on the mock-up (no more saving on tap); "Saved" marks the stored way. |
| Notifications | Each one has a coloured round icon by kind (green done, blue info, orange warning, violet new, red help), a bold title, the message and the time; "Mark all as read". |
| Trip overview (day by day) | A card with the trip and its dates; each day a list of glossy steps with time, kind and place, a green check when done or a ring with "N to do"; "Have a great trip! Next up: …". |
| Free time | Suggestions as cards with glossy art, duration, difficulty and place icons. |

**Checks (only what changed; the full suites were not run):** server `test/routing.test.ts` (new, 8: simplify, the water path across gaps and when lines do not connect, OSRM answers, tile ranges, leg modes, curves) and `test/dayOf.test.ts` (4 new: streets for a walk and roads without a footpath, the cache, no routing for trains, flights or next-door places, members only; 24 in the file), plus `test/schema.test.ts`. Typecheck, ESLint and Prettier on the touched files, logical CSS, i18n (1241 keys). End to end: the golden path (its profile and deadline steps updated to the new controls) and foundations (sign-out through the new Settings), both passing. In a browser at 390 px: the routes on the map (Day 1 whole), dietary rows with a severe allergy, Settings, notifications, the trip overview, travel options and free-time suggestions, with no console errors. Found and fixed on the way: a find-and-replace had turned the hidden "Diet" legend into an invisible layer over the page; hidden inputs now cover their rows so taps and tests reach them.

### Requests from the trip admin, part 2 (2026-12-05)

Six requests: share a location with guides or other members; facilities for senior members and members with medical conditions; finished trips archived, never deleted, kept for members to revisit; photos and videos kept for decades and downloadable; a step gallery with live, animated icons (top priority); and deployment with Kubernetes, Helm and Make (free services such as Vercel and Supabase for now, self-hosted later, media storage first).

Built one area at a time, in this order.

| # | Area | Status | What exists |
|---|---|---|---|
| A | Live art and the step gallery | ✅ | **Live art** (`styles/live-art.css`, `components/art/parts.tsx`, `components/art/live/`): 22 new illustrations (coffee, candlelit dinner, grill, zoo with a nodding giraffe and an elephant flapping its ear, aquarium, Ferris wheel, museum, concert, spa, sauna, bird watching, hike, beach, kayak, campfire, northern lights, trail, megaphone, workshop, party, hotel, shopping) and the transport, pin, ticket, shield, sparkles, camera, binoculars and meal art animated in place. CSS keyframes on transforms and opacity; only on screen (shared `IntersectionObserver`); reduced motion shows the drawn pose. `kinds.ts` holds names and tones for server components. **Step gallery** (`components/plan/StepGallery.tsx`): 36 step kinds in six groups (`packages/shared/src/modules/steps.ts`), search (accents ignored), group chips with art, the trip's own steps first to reuse, "N in trip" counts; opens by itself after the wizard (`/plan?add=1`). **Look picker** in the editor; activities store `art` (validated against `stepArts`). Live where it helps: gallery, plan rows, the editor's chosen look, the Journey's point in focus, the selected map stop. Meals take their art from their kind (coffee, candles). Docs: 03 "Step gallery", 05 "Live art". |
| B | Facilities (access and medical) | ✅ | Shared `schemas/facilities.ts`: 19 facilities in four groups (getting around, comfort, health, help) with Yes / Partly / No, a note and a distance; ground and walking distance per step; the group's own support (`settings.groupSupport`); four new profile needs (toilet close by, rest breaks, medicine kept cold, a device that needs power); needs → facilities matching, gaps and coverage. Server: `Activity.facilities`; `facilityNeeds` (organizers, counts per need from profiles shared with organizers, never who). Web: facilities section in the step editor ("N members need this"), **Always with the group** in trip settings, **Access & health** on step pages ("Matters to you" first), an "Access" line on the Journey card when a step lacks or only partly has what the member needs, the **Access & health** page (Settings → This trip: the group's support, coverage per facility, day by day), plan hints for steps that do not describe what members need, new `care` art. Docs: 04 "Facilities for access and health", 07. |
| C | Location sharing with guides or members | ✅ | Shared `schemas/location.ts` (audience: guides, everyone, chosen members; 30 min to 8 h). Server: `LocationShare` (one per member and trip, unique index; ACL is exactly the audience; latest position only; TTL ten minutes after it ends; LiveQuery), `shareLocation` (members checked to be on the trip; chosen members told once in the app; refused on archived trips with `TRIP_ARCHIVED`), `updateLocationShare` (owner, 15 s), `endLocationShare` (deletes). Web: **Share my location** sheet (switches for guides and everyone, a member list with search, durations), a keeper that follows the phone and shows a bar with Stop on trip pages (above the help bar when both are on), the Map tab's round button, own pill, blue member bubbles, "N people sharing with you" with seen-ago, Show and Directions, `?share=1` and `?person=` links, a Settings row and the `location_shared` notification. |
| D | Archive and memories | ✅ | Trips are archived **14 days after their last day** (was a year), never deleted; organizers can archive now or reopen (14 more days) from Trip settings → Archive (`setTripArchived`, audited; `archivedAt`, `reopenedAt`). Archived trips refuse planning writes with `TRIP_ARCHIVED` (`assertWritable` in saveActivity, deleteActivity, saveAction, deleteAction, completeAction, saveChoice, pods, inviteMembers, createPartnerLink, regeneratePartnerLink, partnerAction, askForHelp, shareLocation) but keep photos, captions, the cover, consent withdrawal and link revoking open; open questions show as closed. Web: **Memories** section in the trip list (newest first, "Archived" / "Just ended"), the To-dos tab becomes **Memories** for finished trips, a keepsake card on the Journey, a read-only plan with a reopen link, no help or sharing buttons on an archived map. Docs: 04 "Archive and memories", lifecycle, 08 retention (trips and media kept), 10 Q9. |
| E | Photos and videos, originals, downloads | ✅ | **Videos** (purpose `video`, 2 GB / 30 min by default): spooled to disk, checked with ffprobe, rewritten without metadata or data streams (`-c copy`), a poster frame, the filming date kept; non-H.264 clips get a playable copy from the worker (`transcodeVideos`, leased, three attempts). **Photo originals**: full-resolution JPEG without metadata, capture date from EXIF (`files/exif.ts`), SHA-256. `fileUrls` variants `original` and `play` with honest download names; deleting removes every copy. **Download all**: `mediaArchiveLink` + `GET /exports/trip-media/<trip>` streams a ZIP64 (`files/zip.ts`, stored, UTF-8 names) of every original the member may see, per day and activity, with `captions.txt`, audited. **Integrity**: `verifyMedia` checks each file every 30 days and audits `media_missing`. `WORKER_JOBS` (all, core, media) lets conversion run in its own worker. Web: **Photos & videos** wall (photos and videos in one picker, "Preparing…" after sending, video tiles with length, a player, Download original, Download all, ordered by when it happened), CSP `media-src`. Docs: 04 "Photos and videos", 06 "Photos and videos for the long term". |
| F | Deployment: Dockerfiles, Helm chart, Makefile, hosting ADR | ✅ | `apps/server/Dockerfile` (Parse Server, LiveQuery and worker with ffmpeg, non-root, 730 MB) and `apps/web/Dockerfile` (Next.js standalone, built per environment for its `NEXT_PUBLIC_*`, 311 MB). **Helm chart** `infra/helm/trip-organizer`: web, server, worker and media worker; optional single-node MongoDB replica set, SeaweedFS (self-hosted S3 for media), Redis (LiveQuery with several server replicas), Mailpit; ingress for web, API and media hosts with upload and websocket settings; nightly database and media backups to another S3 (media history kept by date); network policies; non-root, read-only containers. `values-local.yaml` (laptop cluster) and `values-production.example.yaml`. **Makefile**: development, `images`/`push`, `helm-lint`, `k8s-load` (Docker Desktop, kind, k3d), `k8s-up` (refuses non-laptop contexts without `CONFIRM`), `k8s-forward`, `k8s-logs`, `k8s-down`, `k8s-purge`. App changes for it: `/api/health`, `LIVEQUERY_REDIS_URL`, `MASTER_KEY_IPS`, no Parse log files in production, `upgrade-insecure-requests` only over https. CI job "Helm chart and images"; ffmpeg in the server tests job. [ADR-0008](docs/decisions/0008-hosting-kubernetes-helm.md) (Proposed) and [docs/deployment.md](docs/deployment.md): free services for now (web on Vercel, media on Supabase Storage or R2, database on MongoDB Atlas rather than Supabase Postgres, API on a container host), media durability, moving to self-hosted media first. |

**Checks for B (only what changed; the full suites were not run):** shared `schemas/facilities.test.ts` (new, 5); server `test/facilities.test.ts` (new, 4: saved and read by members, the group's support in settings, counts only from shared profiles, organizers only); web `messages.test.ts` and `points.test.ts` (12); typecheck, ESLint, Prettier, logical CSS, i18n (1457 keys). In a browser at 390 px: the organizer described the meeting point (toilets 60 m away, step-free access partly, an accessible toilet no, flat ground) and the group's defibrillator and first-aid kit; member1 ticked a wheelchair and a toilet close by, then saw "Matters to you" on the step, the Access & health page and the Access line on the Journey card. Found and fixed: a `<fieldset>`'s default `min-width` let the look picker widen the editor sideways; hidden labels in a scrolling chip row widened the page (now contained). This changed the local demo trip (the meeting point's facilities, the group's support, member1's needs).

**Checks for C (only what changed; the full suites were not run):** server `test/locationShare.test.ts` (new, 5: who reads each audience, one share per member, chosen members told once, nobody and outsiders refused, the 15 s throttle, only the member moves or ends it); typecheck, ESLint, Prettier, i18n (1491 keys). In two browsers with a mocked position: member1 shared with Sara Lind by name for 30 minutes from the Map tab; her map showed the bubble, the pill and the list, and a notification; Stop removed it. No console errors.

**Checks for D (only what changed; the full suites were not run):** server `test/archive.test.ts` (new, 4: archived 14 days after the end and still there a year on, planning closed, photos still accepted, reopen gives 14 more days and archive by hand); typecheck, ESLint, Prettier, i18n (1507 keys). In a browser: a golden-path test trip archived from its settings showed the keepsake card, no open prompts, the Memories tab, a plan without add buttons, and the Memories section of the trip list; then reopened again.

**Checks for E (only what changed; the full suites were not run):** server `test/memories.test.ts` (new, 8: EXIF dates, photo originals at full size without EXIF and with a matching checksum, a video stripped of its location with a poster and its filming date, an MPEG-4 clip converted by the worker to H.264, a fake and a too-long video refused, the ZIP checked with `unzip -t` and without another member's hidden photo, a changed or foreign link refused, a missing original found and audited), plus `files.test.ts` and `media.test.ts` (34) because uploads, `fileUrls` and `addPhoto` changed; web `headers.test.ts` (updated for `media-src`) and `messages.test.ts`; typecheck, ESLint, Prettier, i18n (1515 keys). In a browser: two videos uploaded on the demo trip, the H.264 clip played in the lightbox, Download original linked, Download all saved a ZIP that `unzip -t` passed; the dev worker converted the MPEG-4 clip within a minute. This added two test videos to the local demo trip.

**Checks for F (only what changed; the full suites were not run):** `make helm-lint` (local and production example values), both images built, ffmpeg and sharp checked in the server image; `headers.test.ts` (11, new case: no https upgrade over plain http). Deployed with `make k8s-load k8s-up` to Docker Desktop's cluster: every pod ready; through `make k8s-forward` a new account signed up with a code from the cluster's Mailpit, created a trip (the step gallery opened), and uploaded a video that the server pod stripped with ffmpeg, stored in SeaweedFS and played from a presigned link; no console errors. Found and fixed on the way: Docker Desktop's cluster cannot see local images (`k8s-load`), Mailpit needs a writable `/tmp`, the worker's master-key calls were refused from another pod (`MASTER_KEY_IPS`), the production CSP upgraded a plain-http cluster to https, and the Parse SDK needs a secure context (`crypto.randomUUID`), so the local cluster uses 127.0.0.1 and production must use https. The test release and its namespace were removed afterwards.

**Open after part 2:**
- Swedish strings for all six areas have not had a native speaker's read-through (gallery names, facilities, location sharing, archive, photos and videos).
- ADR-0008 is Proposed: the hosting target, domain and object storage (Q5, Q15) still need a decision; free-tier limits and terms need checking before any pilot with real people.
- Older photos (before 2026-12-05) have no full-quality original: their download is the 2048 px copy.
- Bundled MongoDB runs without authentication inside the cluster (network policies available); production should use an operator or a managed service.
- `apps/server/logs/` is still tracked in git (Phase 2 finding); production no longer writes it.

**Checks for A (only what changed; the full suites were not run):** shared `modules/steps.test.ts` (new, 5: kinds are valid, every kind's config passes its module, looks validated); server `test/steps.test.ts` (new, 2: the look is stored, read by members, cleared, an unknown one refused); web typecheck, ESLint and Prettier on the touched files, logical CSS, i18n (1371 keys); end to end: the golden path (its lunch now comes from the gallery the wizard opens). In a browser: all 46 illustrations frame-diffed live (every step look moves) and under reduced motion (none moves), no hydration warnings; the gallery at 390 px and 1280 px, search, a zoo visit saved from it with its look and shown live in the plan, then deleted again.

### Design system, icon library and development sign-in (2026-12-07)

The visual direction guide (`design/travel_app_visual_direction_and_icon_design_guide.pdf`) and its icon sheets (`design/icons/`) became the design system and the icon library; the user asked for the icons to be **live**. A development sign-in replaces email while no email service runs.

| Area | Status | What exists |
|---|---|---|
| Foundations | ✅ | `packages/shared/src/themes/brand.ts`: the guide's palette (ocean `#168BEE`, orange `#FF9E25`, green `#43C9A0`, lavender `#8064E9`, sunshine `#FFCA50`, cream `#F5F0E9`), radii (cards 24 px in every theme, was 28; controls 16; pills), 8 px spacing, motion durations (150/250/350/600 ms) and easings (`ease-standard`, `ease-settle` utilities), emitted on `:root` as `--brand-*`, `--motion-*`, `--ease-*`. The **Home theme** now derives from it: primary ocean `#006EC3` (contrast-corrected), focus and path the guide's ocean, success from fresh green, the guide's orange at the heart of the CTA; dark mode likewise. Keycloak login tokens regenerated. Five hard-coded 28 px radii now use `rounded-card`. Docs: 05 "Foundations". |
| Icon library | ✅ | 32 feature icons cut from the PDF's embedded catalogue by `npm run icons:library -w @trip-organizer/web` (medallion centre found, solid disc, overflow kept with the page colour un-mixed, label and glow dropped): `public/app-icons/<name>.webp` 192 px and `-96.webp`, 5–15 kB each, clean on light and dark. `components/icons/catalog.ts` (names, the guide's four groups, halo tint, cue, idle motion), `AppIcon` (sizes 24–64 px; states default, active, completed, attention with a count, disabled; decorative unless labelled). **Live**: each icon has its own idle motion (the bell swings, the heart beats, the bus drives, the gear turns, the camera flashes, the QR code is scanned, …): about a second of motion, then rest, staggered, only on screen, replayed on hover or focus, still under reduced motion; plus the guide's one-shot cues on a state change. `styles/app-icons.css`. Storybook *Design system / Icon library* (Library, States, Sizes, Cues; Storybook now serves `public/`). Used in the tab bar (Home `travel-info`, My trip, Plan `schedule`, Map, To-dos `confirmed` with the open count as its badge, Memories `photos`, New trip `trip-route`, Settings; the current tab active and live), the header's bell (attention with the unread count, swinging), the Settings sheet (organizer links, the This trip tiles and the settings list), the notification rows (subject icon + state; unread rows live) and the fact tables of the activity page and the trip wizard. The Journey's step bubbles, screen headers and empty states keep the drawn illustrations. Docs: 05 "Icon library". |
| Development sign-in | ✅ | `devSignIn` Cloud function: find or create the account by email and return a session, as `signInWithCode` does, without a code. Exists only when `DEV_SIGN_IN` allows (on by default in development; production refuses to start with it on) and answers loopback addresses only. The sign-in form shows a **Development sign-in** panel in development only (Next.js inlines `NODE_ENV`): one tap for Organizer, Member 1, Member 2, or the typed address; "Skip the code" on the code step (invitations). `.env.example`, README, docs 06 "Development sign-in". |

**Checks (only what changed; the full suites were not run):** server `test/devSignIn.test.ts` (new, 8: new and existing accounts, no email sent, one account per address, bad input refused, not registered unless allowed, on by default in development only, production refuses it, loopback only) and `test/signInWithCode.test.ts` (12, its helpers are now shared); shared `themes/brand.test.ts` (new, 5), `themes/themes.test.ts` (the contrast gate, with the new Home colours), `accent.test.ts`, `schemas.test.ts`; web `components/icons/catalog.test.ts` (new, 7: the guide's groups, names, cells, tints, a motion and CSS for each, both files of every icon at the right size with transparent corners and a solid centre), `components/icons/AppIcon.test.tsx` (new, 8), `components/auth/DevSignIn.test.tsx` (new, 5), `messages.test.ts`, `TripList.test.tsx`. Typecheck (web, server, shared), ESLint and Prettier on the touched files, logical CSS, i18n (1523 keys). In a browser at 390 px against the running dev stack: the sign-in page with the panel, one tap on Organizer landed on the trip list, the Settings sheet's icons live (frames differ over 3 s, each with its own motion), the notification list with library icons (on-screen unread live, off-screen resting), no console errors. This signed the local organizer in once more (a new session in the dev database).

**Open:**
- Storybook visual baselines need regenerating: the Home palette, the 24 px card radius and the new *Icon library* stories change or add screenshots (not run here).
- The icons are cut from a 1536 px sheet, so they stay sharp up to 64 px; bigger uses (screen headers) keep the drawn illustrations. Separately exported or animated assets (the guide's handoff: PNG/SVG, Lottie or Rive) would replace the cut-outs file for file.
- The live idle loops go beyond the guide's "avoid continuous looping animation", as the user asked; worth a look on a real phone with a full notification list.

### Weather scene sets (2026-12-15)

The user asked that organizers add the twelve painted scenes themselves, and that a new trip to a city already painted can reuse them. This replaces the plan's single Stockholm pack with **scene sets**: the twelve plates of one place, shared between trips ([plan](docs/plans/weather-scenes.md), sections 1, 2.5, 4 and 5).

| Area | Status | What exists |
|---|---|---|
| Shared | ✅ | `weather/scenes.ts`: the 9 conditions, day and night, the 4 seasons, the 12 plates (tiers 1 and 2), `plateFor` (plan 5.3 with sets of 12: grey autumn and winter days and clear autumn and winter nights use the fallbacks), `SCENE_SET_NEAR_METERS` (60 km), inputs for the five functions. Upload purpose `scene` (images up to 30 MB, kept up to 2880 px, organizers only); `StoredFile.slot`; business reason `SCENE_SET_IN_USE`. |
| Server | ✅ | Class `SceneSet` (`name`, `place`, `plates`, `createdBy`) and `Trip.sceneSet`. `sceneSets`, `saveSceneSet` (starts a set for the trip's destination and uses it, or renames), `setScenePlate`, `setTripSceneSet`, `deleteSceneSet`. Scene uploads are stored under `scenes/`, not under a trip; `fileUrls` takes classes with a shared prefix and returns each file's `slot`. Anyone signed in can see a set's plates (art, not personal data); only the organizer who started it changes or deletes it, and not while a trip uses it. |
| Web | ✅ | Trip settings → **Weather scenes**, under the cover photo: sets painted near the destination with **Use**, **Paint a new set**, sets for other places; the trip's set as a grid of its 12 places, the one in hand with what to paint, when My Trip shows it, a hint for small or wide paintings, and Add, Replace and Remove for its maker; the next empty place is taken up after each upload; Rename, Choose another set, Stop using, Delete (unused sets you started). `TripInfo.sceneSetId` for the scene on My Trip later. English and Swedish. |

**Checks (only what changed; the full suites were not run):** shared `weather/scenes.test.ts` (new, 7: all 72 state × season combinations map to the 12 and each plate is used, season and rough-weather rules, inputs); server `test/scenes.test.ts` (new, 13: organizers only, stored under `scenes/`, three plates arriving at once all kept, replace and remove delete the old painting, only the caller's own `scene` uploads and only once, signed URLs with slots for anyone signed in and none without a session, no REST reads or writes of `SceneSet` or `Trip.sceneSet`, near sets first by distance, reuse by another organizer without changing it, rename, delete only when no trip uses it), plus `schema.test.ts`, `files.test.ts` and `media.test.ts` (61) because the schema, uploads and `fileUrls` changed; web `messages.test.ts` and `points.test.ts` (12). Typecheck (shared, server, web), ESLint and Prettier on the touched files, logical CSS, i18n (1604 keys). In a browser against the running dev stack, with paintings cut from the weather mock-up: on the demo trip (Sandhamn, no position) a new set prefilled "Sandhamn", six paintings uploaded, a small wide picture showing both hints and then removed; the library from the set's menu; the other demo trip offered the set as "Painted here" and used it as it is; both stopped using it and it was deleted with its paintings. 390 px, 1280 px and pseudo-RTL, axe clean on the set and the library, no console errors. Fixed on the way: set rows squeezed their text to five lines at 390 px (now one painting and Use under the text on phones). The local database is as before (no sets, no trip using one, no pending uploads).

**Open:**
- The scene itself on My Trip (plan steps 1–5) is not built: until then the chosen set is stored and managed but not yet shown behind the Journey.
- Scene sets are visible to every organizer of the installation. Fine for one organization per installation; installations shared by unrelated organizations may want sets per organization.
- Plates are stored as WebP at full size; AVIF and a 780 px copy for 2× phones are still to do (plan 5.1).
- The temporary Stockholm set for development (plan 5.5) is not in the seed yet.

### Test status (last full run 2026-12-04)

| Suite | Command | Result |
|---|---|---|
| Unit tests | `npm test` | 137 passing |
| Cloud Code permission tests, Phase 3 media and files included | `npm run test:permissions` | 168 passing |
| Storybook visual regression + axe (32 stories × 3 themes × light/dark × LTR/RTL) | `npm run test:visual` | 384 passing |
| End to end, including photos, a document's QR code and a who's-who card | `npm run test:e2e` | 11 passing |
| Lint (i18n: 966 keys in en and sv), format, typecheck, production build | `npm run lint`, `format:check`, `typecheck`, `build` | passing |

### Groundwork done

- Schema split per area: `apps/server/src/schema/{files,media,communication,dayOf,push}.ts`, merged in `schema/index.ts` (definitions, readable classes, LiveQuery classes, unique indexes).
- Cloud Code registration for each area (`cloud/{files,media,directory,chat,polls,feedback,dayOf,push}`).
- `CloudDeps` carries the full config, the file store and an injectable `fetch`; the test harness takes `startTestServer({ env, fetch })` and exposes `t.deps` for jobs.
- Shared: `GeoPoint`, `destinationKinds`, `distanceMeters`; activity `location.geo`; trip `destination.kind` and `destination.geo`; upload rules per purpose.
- CSP takes an optional files origin (S3 presigned URLs) and map tile origin.

---

## Log

| Date | What changed |
|---|---|
| 2026-12-04 | Tracker created. Phase 1 started. |
| 2026-12-04 | Monorepo, `shared` package (theme engine core, contrast gate, schemas), Parse Server with schema, CLPs, roles, Keycloak adapter and permission tests, Docker stack with Keycloak realm. |
| 2026-12-04 | Web app: Auth.js sign-in, Parse session bridge, next-intl with pseudo-RTL, theme engine with ambient effects, motion primitives, core components, trip list and trip page, LiveQuery. Storybook with visual + axe tests, lint rules, i18n check, CI workflow. Phase 1 definition of done verified locally. |
| 2026-12-04 | Phase 2 started on the documented recommendations for Q1, Q7, Q8, Q9, Q13 and Q15. Shared domain, then the server: 14 classes, Cloud functions, themed emails, partner projections, pods, change log, notifications and the worker, with 57 new permission tests. |
| 2026-12-04 | Phase 2 web app: wizard, settings, timeline builder, invitations and consent, travel profile, Journey view, list, activity pages, to-dos, dashboard and exports, emergency card, notifications, partner management and the kitchen view, in English and Swedish. Demo seed and golden-path E2E; every suite green locally. |
| 2026-12-04 | Phase 3 started. Q7 waits for a decision (map, place search and weather on hold). Groundwork: schema split per area, file store (S3 or GridFS), uploads with re-encoding, signed file URLs. |
| 2026-12-04 | Redesign after `design/`: pastel tokens with a contrast-gated call-to-action gradient, illustrated module art and theme scenery, floating tab bar and Settings sheet, new Journey and activity pages, trip cards, landing and sign-in. Unit 137, permissions 168, visual + axe 384, end to end 10, all passing. |
| 2026-12-04 | Design follow-up after review: Keycloak login theme, organizer screens in the member screens' language, smooth Journey scrolling, dish choice and "choice saved" after the two new mock-ups. |
| 2026-12-04 | 3.1 and 3.2 done: photo wall, documents vault with QR codes, who's who, cover photo. Media end-to-end test; axe checks now wait for entrance animations. Fixed a flaky dashboard test (sorting an array with a matcher in it) and a lint error left in `photos.ts`. |
| 2026-12-04 | Main view after the third review: the cover photo woven into the top of the trip (no drawn scenery inside trips), smaller header and bubbles, no alarm button, and the Journey split into days you swipe between. |
| 2026-12-05 | Fourth review: smaller point in focus and card; the path line from the first point to the last; day tabs that follow the swipe; sign-in with a code sent by email (ADR-0007, Keycloak kept behind `AUTH_KEYCLOAK=on`); installable app with an install offer and an offline page. |
| 2026-12-05 | Parse Dashboard documented: [reference](docs/tools/parse-dashboard.md) and [handbook](docs/tools/parse-dashboard-handbook.md), linked from both READMEs. Not restyled: it is a third-party development tool. Two findings recorded under Phase 2 (log files with inputs in git; no audit of dashboard reads). |
| 2026-12-05 | Requests from the trip admin: help from a group guide with a shared location, deadline presets and default choices, choice chips on the Journey, ways to travel with ride sharing and own tickets, tickets in each event, a Map tab with place search (Q7 provisional), and the app opening on today's step. |
| 2026-12-05 | Design sheet review: trip map routes along streets, roads and ferry lines (`tripRoutes`); dietary preferences, Settings, travel options, notifications, trip overview and free-time suggestions after the travel app mock-up, keeping allergy levels. |
| 2026-12-05 | Requests from the trip admin, part 2: live art and the step gallery; facilities for access and health; sharing a location with guides or members; archive and memories (archived 14 days after the end, never deleted); photos and videos kept for decades (originals, video, Download all, integrity check); deployment with Docker, Helm and Make (ADR-0008, verified on a local cluster). |
| 2026-12-07 | Design system and icon library from the visual direction guide: brand foundations (palette, 24 px cards, 8 px spacing, motion tokens), the Home theme derived from them, 32 live feature icons cut from the guide with five states and one-shot cues, used in Settings and notifications; development sign-in without email (`devSignIn`, development and this machine only). |
| 2026-12-15 | Weather scene sets: organizers paint the twelve weather scenes of a city in Trip settings, and any trip to the same place can reuse them (`SceneSet`, `scene` uploads under `scenes/`, five Cloud functions, the Weather scenes section). Plan, 04 and 07 updated. |
