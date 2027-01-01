# 08 · Privacy & security

[← Index](README.md)

The app handles information people care about: allergies, health-related needs, phone numbers, emergency contacts, and where someone is right now. Getting this right is part of the product, not an add-on.

> **Note:** This document describes the intended design. Before real trips with external participants, the controller (the organizing organization) should have it reviewed by its data protection officer.

## Data classification

| Class | Examples | Treatment |
|---|---|---|
| **Special category (GDPR Art. 9)** | Allergies, intolerances, accessibility and medical needs, medication and care notes, diet types that reveal religious belief (halal, kosher) | Explicit consent, minimal sharing, per-trip snapshots, purged after the trip, access audit-logged |
| **Personal** | Name, email, phone, photo, emergency contact, fun facts, RSVP, choices, check-ins | Shared within the trip as described in [02 · Roles](02-roles-and-permissions.md), deleted or anonymized when the trip is archived |
| **Location** | Map pins of activities. Optional "running late" ETA. | No continuous location tracking. A member's position is never stored, only an ETA they choose. |
| **Trip content** | Timeline, menus, documents, photos | Visible to trip members. |
| **Journeys, told to people at home** | When a member travels, by what, from where to where; *on board* and *landed*; the email addresses of those who asked to be written to ([plan](plans/people-at-home.md)) | Each member's own choice, for links they make themselves; no organizer sees that they do. The answer is built field by field: first name and journeys, never the trip's name, a booking reference, a hotel's stop, other people or a position. An address gets one question and nothing more until its owner says yes on the page. Organizers turn it off for school or confidential trips. |
| **Messages** | The group chat; a member's private line to the organizers | The group chat is visible to everyone on the trip; a private line only to that member and the organizers. Members may write about their health there, so emails about a message never carry its text. Edits keep the earlier versions visible to the same people. A voice message is heard by those who read its conversation; it is a new file made on our server, without anything else the recording carried, and no machine writes down what it says. |
| **Money** | Receipts members ask the organizers to pay back ([plan](plans/in-good-company.md)) | A receipt and its picture are read by its member and the organizers only: not by group guides, partners or the rest of the group. Off until the organizers turn it on; not kept on the phone; no money moves in the app. |
| **Phone notifications** | A phone's push address and keys; what a notification says ([plan](plans/web-push.md)) | The address and keys are master only and end with the sign-in. A notification says what the bell says (names, step titles), never what a message says, health details, places or positions, since it can show on a lock screen. It is encrypted for the phone: the browsers' push services (Google, Apple, Mozilla, Microsoft) carry it without reading it, seeing only its size and time. The server calls no other host. |
| **Operational** | Logs, audit trail | Tokens and health data are redacted from logs. Audit logs are kept for a fixed period. |

## Roles under GDPR

- **Controller:** the organizing organization or person running the trip.
- **Processor:** the operator of the installation (for example RISE, if self-hosted there), under a data processing agreement.
- **Partners** receive only data that is needed to serve the group, under the controller's instructions. They see it through the app and do not receive exports by default. A printed kitchen sheet is a deliberate organizer or partner action, and that action is logged.

## Consent

- **Lawful basis:** explicit consent (Art. 9(2)(a)) for special-category data. Contract or legitimate interest covers basic participation data, as decided by the controller.
- When a member joins a trip, a **consent step** explains in plain language, per trip:
  1. *Share my dietary and accessibility needs with the organizers.* Required for meal planning, but the member can decline and talk to the organizer directly instead.
  2. *Allow partners (for example the restaurant) to see my needs without my name.*
  3. *Allow my first name to be shown to partners*, if the organizer enabled names for a partner link.
- Consent is **versioned** and timestamped, and can be **withdrawn** at any time from the trip settings. Withdrawal clears the trip snapshot immediately and notifies organizers that the member's needs must be handled manually.
- Guardians consent on behalf of dependents.

## Children & school trips

School trips involve **children's data**, which GDPR treats with extra care (Recital 38). Design rules:
- **The school (or its principal organizer, the municipality or school company) is the controller.** The legal basis for processing students' health and care data on a school trip (for example public task versus guardian consent) **must be confirmed with the school's DPO**. The app supports both through guardian consent records.
- **Guardians act for minors.** They fill in the profile, give consent, sign permission slips, and set photo consent. Sweden sets **13** as the age for a child's own consent to online services (GDPR Art. 8). Whether older students manage parts of their own profile is configurable per trip and decided by the school ([Q14](10-open-questions.md#q14--student-accounts-on-school-trips)).
- **Least access for adults.** Helpers see only their own group. Guardians see only their own child, never other students' data, check-ins, or photos without photo consent.
- **Photos:** visible inside the trip only, never to people at home, and students without photo consent are excluded from shared photos and Trip Wrapped.
- **Chat:** off or teacher-moderated by default. There is no direct messaging between adults and individual students outside visible group channels. *Open (2026-12-21):* the trip chat's private line from a member to the organizers is such a channel; before the school trip pack, decide whether school trips turn it off, or let the student's guardians read it.
- **Medication and care notes** are the most sensitive data in the app. They are shown only to the teacher and the student's helpers, every view is audit-logged, and they are purged with the other health snapshots after the trip.
- **Signed permission slips** (`sign` responses) are kept as long as the school's own rules require, and are exportable as PDF for the school's records.

## Data minimization for partners

- Partners get **projections** built on the server, never raw records (see [06 · Architecture](06-architecture.md#partner-flow)).
- By default a partner sees **no names**, only references ("Table 3 · Guest 12") and needs.
- Each scope adds the smallest useful slice. A restaurant without `choices:read` sees allergies but not who chose the fish.
- Partner links **expire** by default 7 days after the last linked activity, are revocable, and every view and write is in the `AuditLog`.

## Retention

| Data | Retention |
|---|---|
| Per-trip health snapshots (`TripMemberPrivate.profileSnapshot`) | Purged **N days after the trip ends** (default 30, configurable from 0 to 90 per trip) |
| Emergency contacts and care notes (per trip) | Same as the health snapshots |
| Signed permission slips | As required by the school's or controller's own record-keeping rules, then deleted |
| Partner links | Expire as configured (7 days after the last linked activity by default); archived trips take no new links |
| The trip itself: plan, who took part, choices, pods | **Kept as long as the trip exists, for its members to look back on** (decided 2026-12-05: trips are archived 14 days after they end, never deleted automatically). Health snapshots are purged separately (above). |
| Questions to venues, and their answers | Until 30 days after the trip ends, with the health snapshots; an organizer can delete one earlier. A venue sees how many people have each need, never who, and only while the question is open; the numbers are counted when it looks and stored nowhere. |
| Wi-Fi passwords of the trip's steps | Until the trip is archived. The group reads them on the step; partners and big screens never get them. |
| Organizers' notes for next time | Kept with the trip, and deleted with their step. Only that trip's organizers read them, also while planning another trip; who wrote one is not kept, and the app asks to write about the place, not about people. |
| Badges, wristbands, luggage tags and roll calls | Tags work until a week after the trip, or until an organizer ends one. A roll call says who was there and when, never where; only the last one of each day is kept, for organizers and group guides. Both are purged with the health snapshots, and with a member who leaves. |
| Photos and videos | **Kept as long as the trip exists**, with full-quality originals for download. Members can delete their own at any time; organizers can hide any. |
| Lines in the trip book, hearts on photos | Kept with the trip. Until the last evening only their writer sees a line; after that the group does, without a name unless the writer signed it. The writer can take a line back at any time, from an archived trip too. Anyone on the trip can keep a photo out of the book: organizers see that somebody asked, not who, and cannot put it back. All of it goes with a member who leaves. |
| Chat messages, voice messages too | **Kept as long as the trip exists**, like the plan. Authors delete their own at any time (the text, its earlier versions and the recording go; a "deleted" marker stays); organizers remove anyone's, which is logged. A removed or departing member's messages and private line are deleted. |
| Help requests, shared locations | Deleted two days after a help request last changed; a shared location as soon as sharing stops (at the latest ten minutes after its time is up). Only the latest position is ever stored. |
| Notes in the time capsule | Kept with the trip. Nobody can read them until a year after its last day, not even their author; the author can take one back at any time, and organizers can remove one to the group once it is open. A removed or departing member's notes are deleted. |
| Whose meal the kitchen was asked to keep, big-screen links | Purged with the health snapshots. The kitchen and the organizers only ever see a number; a big screen stops a day after the trip. |
| Places members put on the group's map, stories of places | Kept with the trip; the author or an organizer removes a place, and a removed or departing member's places are deleted. |
| Songs for the soundtrack, interests on one's card | Kept with the trip; whoever added a song, or an organizer, removes it. Both go with a member who leaves, their hearts too. |
| Hearts on the wish cards | Kept with the trip, as counts for the group and never with a name; a member can take a heart back until the trip ends, and all of theirs go when they leave. Cards a member passed on stay on their phone. No card is about faith or alcohol. |
| Receipts, with their pictures | Until 90 days after the trip is archived; the page says so to both sides, and the organizers download a file for finance before that. A removed or departing member's receipts are deleted at once. |
| What phones do in sync | An hour. |
| People at home: links, a member's own journeys, what they tapped, email addresses | Until three days after the trip, or after the member's last journey if that is later; at once when a link is removed (with its addresses), when somebody stops their emails, or when the member leaves. An address that was never confirmed goes after two days. |
| Reusable `TravelProfile` | Kept for the user until they delete it or their account |
| A phone's push subscription | Until its sign-in ends (sign-out, *Sign out on all devices*, the 30-day session end), its push service says it is gone, or 60 days after the app was last opened on it |
| Audit logs | 24 months |
| Backups | Rolling 35 days. Purges reach backups through expiry. |

The worker's **retention purge** job runs daily and records each purge in the audit log.

## Data subject rights

- **Access and export** (planned, not built yet): "Download my data" in the profile settings produces a JSON and PDF export of everything linked to the user across trips.
- **Rectification:** members edit their profile and choices directly.
- **Erasure:** per trip today: a member leaves a trip, or an organizer removes them, and everything that is theirs on it is deleted (membership, needs and contacts, answers, choices, pod places, photos, personal documents, help requests, shared locations, chat and voice messages, reactions and their private line to the organizers, songs, receipts). "Delete my account" (planned, not built yet) removes the profile and the account across trips; the Keycloak account, if any, is deleted through its admin API.
- **Withdrawal of consent:** per trip, at any time (see above).

## Safety disclaimer

The app **supports** communicating dietary needs. It does **not replace** confirming severe allergies directly with staff. The kitchen view and the member's meal view show this clearly. Severe allergies are marked with a distinct icon, text, and colour that no theme can override (see [05 · Design system](05-design-system.md#token-architecture)).

---

### Weather
Weather is asked for places, never people ([ADR-0009](decisions/0009-weather-open-meteo.md)): the server sends Open-Meteo a place rounded to two decimals (about a kilometre), the trip's time zone and dates. No member, trip name or shared location leaves the installation, and the browser never calls the provider. Organizers' painted scene sets are art, readable by anyone signed in; nobody's name is attached to them in what members see.

## Security

### Authentication & sessions
- Members sign in with a **6-digit code sent by email** ([ADR-0007](decisions/0007-email-code-sign-in.md)). A code works for 10 minutes and for 5 guesses, once; only the latest code for an address works. An address receives at most 5 codes an hour and 10 a day, and Parse limits each network as well. Guesses are counted atomically before they are checked. Addresses and codes are stored only as HMACs, and the records expire after a day. Requesting a code and a wrong code answer the same whether or not an account exists.
- An account is its email inbox: whoever can read a member's email can sign in as them, as with any password reset by email.
- Parse sessions are minted only by Cloud Code after a correct code (`/loginAs`, master key) or, with `AUTH_KEYCLOAK=on`, from verified Keycloak JWTs (JWKS, issuer, audience, expiry). Sessions roll at 24 h, end after `SESSION_MAX_DAYS` (30) however much they are used, and are revoked on logout; *Sign out on all devices* ends every session of the account. The Next.js server checks a session with Parse before keeping it in its cookie.
- Keycloak (kept, off by default): OIDC with PKCE, the client secret only on the server, sanitized code-exchange errors (the lesson from Huge's `exchangeToken.js`). Passkeys or MFA for organizers would come back with it.

### Tokens in links (invitations, partners)
- 256-bit random tokens. Only **SHA-256 hashes** are stored. A plain token is shown or sent once. The one exception is the code on a badge or tag (`TripTag`, master only): it is kept as it is so that the same tag can be printed again, and all it leads to is a phone number the organizer chose to print.
- Partner PINs are hashed with argon2; new ones have 6 to 8 digits. Each try is counted atomically before it is checked, so a link locks after 5 wrong PINs even when guesses arrive at once, and the partner page's own polling never wipes earlier failures; regenerating the link starts the count again. The organizer is notified.
- `Referrer-Policy: no-referrer` on token pages, so tokens never leak to third-party origins.
- Tokens, codes, PINs and health data are never logged: Parse's own logging of call inputs and results is off, and failed calls are logged with the function, the user and the error code only. The ingress's access logs still record paths, which for `/invite/*`, `/p/*`, `/q/*`, `/t/*` and `/postcard/*` contain tokens: configure the ingress not to log those paths (open item).

### Authorization
- Enforced on the **server only**: CLPs, ACLs, per-trip roles, `beforeSave` guards, and Cloud functions for cross-object operations.
- Only the organizers an administrator lists (`ADMIN_EMAILS` names the administrators) start trips. Organizers remove members and change roles; removal deletes the member's data on the trip and takes them out of every role and ACL of it.
- **Permission tests** in CI for every role and every sensitive class (see [06 · Architecture](06-architecture.md#testing)). A failing permission test blocks merging.
- The master key is used only inside Parse Server and the worker, never in Next.js or the browser. The server refuses it on any request that came through a proxy, and `masterKeyIps` sees each visitor's own address (`TRUST_PROXY`).

### Web hardening
- A nonce-based **Content Security Policy** with an explicit `connect-src` (Parse, LiveQuery wss, Keycloak, tiles), tested in CI as in Huge's `hardening.test.js`.
- HSTS, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'` (`'self'` for the guide's [live screens](plans/guide-live-screens.md) only, which hold invented data and no session), and a strict `Permissions-Policy`. Geolocation, the camera and the microphone are allowed only on our origin, on demand; the camera reads codes in a roll call, and its pictures never leave the page; the microphone records a voice message while its bar is on the screen, and nothing is sent before *Send*.
- All input is validated with zod on the client **and** the server. Rich text is sanitized on the server.
- Uploads: allow-listed file types and size limits. Image re-encoding strips EXIF (including GPS). Videos are read only as the container their first bytes announce, from local files only, with time limits. Files are private: the bytes come only through short-lived signed URLs from `fileUrls`, Parse's own file route is closed, and storage keys never reach clients (protected fields).
- **Rate limiting** on auth endpoints, invitation sending, partner endpoints, and uploads: per visitor address behind the ingress (`TRUST_PROXY`) and per account for signed-in calls; in Redis when several server replicas run.

### Infrastructure
- Data is hosted in the **EU**, self-hosted.
- TLS everywhere, encryption at rest (disk; backups are encrypted by rclone crypt before they leave the cluster, `backup.target.encrypt`), and MongoDB auth with least-privilege users (the bundled replica set: an application user with `readWrite` and `dbAdmin` on the app's database only, and optionally a read-only user for the dump). Every pod of the release is closed by default: the ingress controller reaches web and server, the app's pods and the backups reach MongoDB, SeaweedFS (its S3 port only) and Redis (with a password), and egress is open only to DNS, the release's own services and the outside, never the cloud metadata service ([security review 2](plans/security-review-2.md) S36).
- Secrets live in Kubernetes Secrets or a vault, never in the repository. CI fails on high or critical advisories in production dependencies (`npm run audit:prod`, with accepted ones and why in `scripts/audit-allowlist.json`), on fixable high or critical vulnerabilities in either image (Trivy), and on secrets in the code or its history (gitleaks).
- Structured logs (pino) with a redaction list: `authorization`, `cookie`, `token`, `pin`, `profileSnapshot`, `allergies`, `emergencyContact`, `phone`. Parse Server's own log lines carry no call inputs (see above).
- A security review or penetration test before the first external launch (Phase 5).

### Incident response
- An audit log for sensitive access, alerting on unusual partner access patterns, and a written breach procedure aligned with the GDPR 72-hour notification rule.

---

Next → [09 · Roadmap](09-roadmap.md)
