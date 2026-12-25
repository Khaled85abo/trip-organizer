# Plan · Security review and hardening

Status: **fixes implemented** (2026-12-16), S1–S21, from the most severe down; S18 and S19 accepted with reasons. Not yet committed or deployed. [Section 9](#9-what-was-done) says what changed for each finding and what is left for you; sections 2–5 are the review as written before the fixes (S1 was confirmed live against MinIO first: an anonymous request for a photo's key answered 200). [Section 7](#7-still-to-review-resume-here) lists what the review has not covered yet.

## 1. Scope and method

- A read-only review of the server (Parse options, Cloud Code, HTTP routes, files, auth), the web app (Auth.js, proxy and CSP, server actions, the invitation and partner pages, the service worker), the infrastructure (Helm chart, docker-compose, Dockerfiles, Keycloak realm, CI), the committed files, the git history, and `npm audit --omit=dev`.
- Where a finding depends on a library's behaviour, it was traced in `node_modules` (parse-server 9.11.0, @parse/s3-files-adapter).
- No exploit was run. Every finding was traced through the code; S1 should still be confirmed against MinIO before it is fixed (step 0 in section 6).

Severity: **Critical**: anyone can read private data. **High**: a likely path to private data, sessions, or a whole-service outage. **Medium**: needs another failure or an insider, or a promised control is missing. **Low**: defence in depth, development only, or small leaks.

## 2. Findings at a glance

| ID | Severity | Area | Finding |
|---|---|---|---|
| [S1](#s1--parses-file-route-serves-every-stored-file-without-sign-in) | Critical | Files | Parse's `/parse/files` route serves every stored file without sign-in (S3 storage) |
| [S2](#s2--failed-cloud-function-inputs-are-logged-in-clear) | High | Logging | Failed Cloud function inputs (tokens, PINs, codes, health data) are logged in clear; development logs are committed |
| [S3](#s3--every-client-looks-like-the-same-ip) | High | Rate limits | Every client looks like the same IP: limits are global (easy sign-in outage), audit IP hashes are useless |
| [S4](#s4--mongodb-runs-without-authentication) | High | Infra | MongoDB runs without authentication, NetworkPolicy is off by default, SeaweedFS's internal ports are open |
| [S5](#s5--the-partner-pin-lockout-can-be-raced) | High | Partners | The partner PIN lockout can be raced with parallel guesses |
| [S6](#s6--the-master-key-works-from-the-internet) | Medium | Infra | `masterKeyIps` admits the ingress, so a leaked master key works from the internet |
| [S7](#s7--members-cannot-be-removed) | Medium | Members | No way to remove a member, change a role or leave a trip |
| [S8](#s8--ffprobe-and-ffmpeg-trust-the-upload) | Medium | Video | ffprobe/ffmpeg autodetect the format, with no protocol whitelist and no timeout (SSRF, hangs) |
| [S9](#s9--direct-reads-of-health-snapshots-are-not-audited) | Medium | Privacy | Direct REST reads of health snapshots are not audit-logged |
| [S10](#s10--vulnerable-dependencies) | Medium | Dependencies | Parse bundles a vulnerable MongoDB driver; nodemailer and others flagged |
| [S11](#s11--the-app-can-be-used-to-send-spam) | Medium | Abuse | Anyone can sign up and email 200 invitations per call with their own text |
| [S12](#s12--low-findings) | Low | Auth | `devSignIn` trusts a loopback IP (tunnels, local proxies) |
| [S13](#s12--low-findings) | Low | Infra (dev) | docker-compose publishes every service on all interfaces with default passwords |
| [S14](#s12--low-findings) | Low | Files | `fileUrls` checks only the main key's prefix, not the variant keys |
| [S15](#s12--low-findings) | Low | Files | Unused Parse `File` fields are client-writable |
| [S16](#s12--low-findings) | Low | Auth | The Keycloak auth adapter is always on in the server |
| [S17](#s12--low-findings) | Low | Invitations | The invitation preview returns the full address before sign-in |
| [S18](#s12--low-findings) | Low | Auth | An address's sign-in codes can be used up by someone else (locked out for a day) |
| [S19](#s12--low-findings) | Low | Files | PDFs are served inline without a sandbox (GridFS mode) |
| [S20](#s12--low-findings) | Low | Integrity | Archived trips can still be edited through REST |
| [S21](#s12--low-findings) | Low | CI | No dependency, image or secret scanning; image tag `latest` |
| [S22](#s22--note-the-parse-session-token-reaches-browser-javascript) | Note | Sessions | The Parse session token reaches browser JavaScript (by design) |

## 3. Findings

### S1 · Parse's file route serves every stored file without sign-in

**Where.** [parseOptions.ts:100-118](../../apps/server/src/parseOptions.ts) gives Parse an `@parse/s3-files-adapter` on the **same bucket** as the app's own file store ([store.ts](../../apps/server/src/files/store.ts)), with `directAccess: false`. Parse mounts its `FilesRouter` *before* `enforceRouteAllowList` (`node_modules/parse-server/lib/ParseServer.js:320` vs `:333`), and `fileDownload.enableForPublic` defaults to `true`; the app does not set `fileDownload`.

**What happens.** `GET https://<api>/parse/files/trip-organizer/trips/<tripId>/document/<random>.pdf` streams the object from S3 with no session: Parse joins the path segments into the key and calls `GetObject` on it. `…/metadata/<key>` confirms that a file exists and gives its size. Parse's rate limits are added after this router, so nothing limits it either.

Keys carry 128 random bits, but clients can read them. `Photo.file`, `Document.file`, `Trip.coverImage`, `TripMember.avatarImage` and `SceneSet.plates` all hold `key`, `thumbKey`, `originalKey` and `playKey`, and no `protectedFields` hide them. Anyone who once saw a key keeps permanent, anonymous access to the file: a removed member, someone who saw a photo before it was hidden, anyone who copies a key from devtools or a log. Removing a member, hiding a photo and member-private documents (tickets) revoke nothing. The upload route's promise that "storage keys stay on the server" ([uploads.ts:319](../../apps/server/src/http/uploads.ts)) is undone as soon as the upload is claimed.

Only S3 storage is affected: production, where the Helm default is `storage.mode: seaweedfs`. In GridFS mode Parse uses its own `fs` bucket, not the app's `uploads`. That is why the tests, which all run on GridFS, never see it.

**Fix.**
1. Remove the Parse files adapter. Parse uploads are off and the app never stores Parse Files. If Parse requires an adapter, give it a separate, empty bucket.
2. Set `fileDownload: { enableForPublic: false, enableForAnonymousUser: false, enableForAuthenticatedUser: false }`.
3. In [server.ts](../../apps/server/src/server.ts), refuse `/parse/files/*` before mounting Parse, so a future Parse default cannot reopen it.
4. Stop sending storage keys to clients. Move the keys out of the client-readable `file` objects into a field hidden with `protectedFields: { '*': [...] }` on Photo, Document, Trip, TripMember and SceneSet, keeping only display data (size, width, dominant colour, name) where clients read it. First confirm LiveQuery honours `protectedFields` (section 7). Existing rows need a migration.
5. If production has run on S3: search the ingress logs for `/parse/files/` since the first deploy.

**Test.** A server test against MinIO (or an S3 stub): store a photo, then `GET /parse/files/...` with and without a session → refused. REST and LiveQuery reads of Photo and Document carry no storage key.

### S2 · Failed Cloud function inputs are logged in clear

**Where.** Parse's `FunctionsRouter` logs every failed call as `Failed running cloud function … Input: <params>` at `logLevels.cloudFunctionError` (default `error`). Only Buffers are redacted. [parseOptions.ts:234-238](../../apps/server/src/parseOptions.ts) sets Parse's level to `warn` and drops log *files* in production, but the console transport stays, so the inputs reach stdout and the cluster's log store. The pino redaction list in [logger.ts](../../apps/server/src/logger.ts) covers only the app's own logger.

**Evidence.** `apps/server/logs/` (12 files, 4 MB) is **committed to git** and missing from `.gitignore`. It holds partner link tokens with the PINs tried (`{"token":"-vLV…","pin":"1234"}`), email and sign-in code pairs, Keycloak access tokens (`syncProfile`), and allergy lists from `saveTravelProfile` validation failures. All of it is test data (`example.test`), but it shows exactly what production would log. A wrong PIN is often one digit off, and a correct but expired code is logged as well.

If anyone raises Parse's level to `info`, `cloudFunctionSuccess` also logs *results*: `signInWithCode` returns a session token and `createPartnerLink` the plain link token.

**Fix.** Set Parse's `logLevels` (`cloudFunctionError`, `cloudFunctionSuccess`, `triggerBeforeError`, `triggerBeforeSuccess`, `triggerAfter`) to `'silent'`, then log failures through pino with the function name, user id and error code only (or a `loggerAdapter` on pino with the redaction list). Remove `apps/server/logs/` from git, add it to `.gitignore`, and stop Parse writing log files in development too. Rewriting history is optional, since the files hold test data only.

**Test.** Call `signInWithCode` with a wrong code and `partnerView` with a wrong PIN while capturing log output. Neither the code, the PIN nor the token appears.

### S3 · Every client looks like the same IP

**Where.** Neither Parse's `trustProxy` nor Express's `trust proxy` is set ([server.ts](../../apps/server/src/server.ts), [parseOptions.ts](../../apps/server/src/parseOptions.ts)). Parse keys every rate limit on `req.ip` (`middlewares.js`, `keyGenerator` → `request.config.ip`), in process memory (no `redisUrl`). Behind ingress-nginx, every request carries the ingress pod's IP. The partner and invitation pages call Parse from the Next.js server ([lib/parse/server.ts](../../apps/web/lib/parse/server.ts) `parseFunction`), so those calls carry the web pod's IP even with a trusted proxy.

**What happens.**
- Each limit becomes one shared limit for the whole installation. A script making 20 `requestSignInCode` calls a minute stops **everyone** from signing in. On a busy day, the 120 partner calls a minute are shared by every restaurant and bus company, and they start getting "rate limited".
- The limits slow down no individual attacker.
- `hashIp` in `AuditLog` is the same value for everyone, so "alerting on unusual partner access patterns" (doc 08) cannot work.
- With more than one server replica, each replica counts separately.
- It also undermines `masterKeyIps` (S6) and `devSignIn` (S12).

**Fix.** Set `trustProxy` to the ingress controller's hop (a CIDR or hop count, never `true`), and the same on the Express app. Next.js server actions forward the visitor's IP in `X-Forwarded-For`, with the web pods trusted as a hop. Signed-in functions use `zone: 'user'`. Use a Redis store for the limits when there are several replicas (`LIVEQUERY_REDIS_URL` already exists). The per-address and per-token bounds inside the functions stay: they are the real limit.

**Test.** Through a trusted proxy, two forwarded IPs are counted separately; a spoofed `X-Forwarded-For` from an untrusted source is ignored.

### S4 · MongoDB runs without authentication

**Where.** [mongodb.yaml:31](../../infra/helm/trip-organizer/templates/mongodb.yaml) starts `mongod --replSet rs0 --bind_ip_all` with no root user and no keyFile. [_helpers.tpl:37](../../infra/helm/trip-organizer/templates/_helpers.tpl) builds `DATABASE_URI` without credentials. `networkPolicy.enabled: false` in [values.yaml](../../infra/helm/trip-organizer/values.yaml).

**What happens.** Any pod in the cluster, in any namespace, can read and write the whole database. That includes `_Session`, where Parse keeps session tokens in clear (so anyone can be impersonated), health snapshots, travel profiles, and live locations. It can also make itself owner of any trip.

SeaweedFS runs as `server -s3` ([seaweedfs.yaml](../../infra/helm/trip-organizer/templates/seaweedfs.yaml)), so its master, volume and filer also listen on `0.0.0.0` in the pod. The filer's HTTP API has no authentication. The Service exposes only 8333, but without a NetworkPolicy any pod can reach the others by pod IP and read, write or delete every file.

Doc 08 promises "MongoDB auth with least-privilege users".

**Fix.** Turn on MongoDB auth: a root user from the Secret, an app user (`readWrite` on `trip-organizer`), a backup user (`read`) and a replica-set keyFile, with the credentials in `DATABASE_URI`. Turn NetworkPolicy on by default and extend it to server, web and worker (ingress only from the ingress controller, egress where possible). Keep SeaweedFS's non-S3 ports pod-local. State all of this in `values-production.example.yaml`.

**Test.** Rendering the chart (`make helm-lint`) shows NetworkPolicies by default and an authenticated `DATABASE_URI`.

### S5 · The partner PIN lockout can be raced

**Where.** In [partners.ts:310-341](../../apps/server/src/cloud/partners/partners.ts), `openLink` reads `failedPinAttempts`, verifies the PIN with argon2 (tens of milliseconds), and only then increments.

**What happens.** Parallel requests all read a count below 5, so a burst of N guesses gets N tries. PINs may be 4 digits. Partner requests go through Next.js server actions and share one IP (S3). The per-token budget is 60 a minute **per replica**, in memory, and `budget.clear()` empties it once it holds 10 000 entries, which anyone can trigger with random tokens. A 4-digit PIN falls in hours. Links with `names:read` show guests' names next to their allergies.

Sign-in codes already do this right: they increment first, then check ([signInCode.ts:109-114](../../apps/server/src/cloud/users/signInCode.ts)).

**Fix.** Increment atomically before verifying, refuse when the returned count exceeds 5, and reset on success with a conditional update. Require at least 6 digits when `names:read` is granted. Keep the per-token budget in MongoDB or Redis and drop the `clear()`.

**Test.** 20 parallel wrong PINs → at most 5 verifications, the link locks, and organizers are told once.

### S6 · The master key works from the internet

**Where.** [values.yaml](../../infra/helm/trip-organizer/values.yaml) sets `config.masterKeyIps` to every private range (`10/8, 172.16/12, 192.168/16`). Without `trustProxy` (S3), outside requests arrive from the ingress pod's private IP, so they pass.

**What happens.** The IP check adds nothing. A leaked master key (logs, a laptop `.env`, a CI secret) is enough on its own from anywhere.

**Fix.** Strip `X-Parse-Master-Key` and `X-Parse-Maintenance-Key` at the ingress for the public hosts. Limit `masterKeyIps` to the worker's pods, which works once the real client IP is visible (S3).

### S7 · Members cannot be removed

**Where.** No Cloud function removes a member, changes a role, transfers ownership or leaves a trip. A search for `removeMember`, `setMemberRole`, `transferOwnership` and `leaveTrip` finds nothing. [02 · Roles](../02-roles-and-permissions.md) says organizers remove members and promote co-organizers.

**What happens.** Access, once granted, can never be taken back: from someone approved by mistake, an abusive member, a guardian dispute, or a co-organizer who left the company. They keep members' names, shared contact cards, photos and locations shared with "everyone".

**Fix.** Add `removeMember` (organizers; a co-organizer cannot remove the owner), `leaveTrip`, `setMemberRole` and `transferOwnership`. Removal takes the user out of the trip's roles, deletes or anonymizes TripMember and TripMemberPrivate (decision Q5), and ends their LocationShare, HelpRequest and pending uploads. Add a permission test per role. File access ends only once S1 is fixed.

### S8 · ffprobe and ffmpeg trust the upload

**Where.** [video.ts:74-170](../../apps/server/src/files/video.ts): `ffprobe` and `ffmpeg` autodetect the input format and run with no `-protocol_whitelist` and no timeout. The container is checked only *after* probing (`format_name`).

**What happens.** A text HLS playlist uploaded as a "video" makes ffprobe fetch the URLs inside it while probing: blind SSRF from the server pod to cluster services or a cloud metadata address, plus local file access by the demuxer. A crafted file can hang ffmpeg, holding a worker slot and temporary disk space. ffmpeg's own CVEs matter too, so the Alpine package must stay current.

**Fix.** Check the container's magic bytes (the `ftyp` box, or the EBML header) before probing. Run both tools with `-protocol_whitelist file`, an explicit `-f` for the container, and `-nostdin`. Kill them after a timeout (probe: 30 s; convert: in proportion to the duration). Add an egress NetworkPolicy for the media worker.

**Test.** An `.mp4` that is really an HLS playlist pointing at a local stub server is refused, and the stub is never contacted.

### S9 · Direct reads of health snapshots are not audited

**Where.** `TripMemberPrivate` allows `find` and `get` to signed-in users ([schema/index.ts](../../apps/server/src/schema/index.ts)), and the ACL lets organizers read `profileSnapshot` and `emergencyContact` straight over REST. Only the report and the CSV export write audit entries ([dashboard.ts:167, 307](../../apps/server/src/cloud/dashboard/dashboard.ts)).

**What happens.** Doc 08 promises that access to special-category data is audit-logged. An organizer, or a script with their session, can read every snapshot of a trip without leaving a trace.

**Fix (decision Q2).** Either make `TripMemberPrivate` master-only and serve both the member's own row (read today in [timeline.ts:297](../../apps/web/lib/parse/timeline.ts)) and organizer views through Cloud functions that audit, or accept the gap and correct doc 08.

### S10 · Vulnerable dependencies

`npm audit --omit=dev`: 2 critical, 6 high, 11 moderate, 1 low.

| Package | Why it matters |
|---|---|
| `mongodb@7.1.0`, bundled by parse-server 9.11.0 (critical) | The driver Parse uses for every query. The advisories include "timeout can expose other users' database replies", which means cross-user data in a multi-user app. The direct dependency (`7.10.0`) is already fixed. |
| `nodemailer@8.0.11` (high) | File read and SSRF through the message-level `raw` option. Not reachable today: no call passes `raw` or attachments from users. Upgrade anyway. |
| `@graphql-tools/*` via parse-server (high/critical) | Prototype pollution. Not reachable: Parse's GraphQL is not mounted. Record why it is accepted. |
| `next-auth@5.0.0-beta.32` (high, via nodemailer) | A beta; follow its releases. |

**Fix.** An npm `overrides` entry for `mongodb` under parse-server (≥ 7.10, then run the permission suite), upgrade nodemailer to ≥ 10.1.4 after reading its breaking changes, and add a CI step `npm audit --omit=dev --audit-level=high` with an allowlist that records why each entry is accepted.

### S11 · The app can be used to send spam

**What happens.** Anyone with an inbox can sign up, create a trip ([createTrip.ts](../../apps/server/src/cloud/trips/createTrip.ts) lets any new account start one), and send up to 200 invitations per call, 20 calls a minute. The trip title and the organizer's name go into the subject and body, so the installation's mail domain becomes a phishing relay and its reputation suffers. `requestSignInCode` can also flood any number of addresses, up to 10 emails a day each.

**Fix (decision Q3).** Daily invitation quotas per user and per trip, lower quotas for new accounts, bounce and complaint monitoring at the mail provider, and possibly an allow-list of who may create trips.

### S12 · Low findings

| ID | Finding | Fix |
|---|---|---|
| S12 | `devSignIn` ([devSignIn.ts:24](../../apps/server/src/cloud/users/devSignIn.ts)) trusts a loopback `request.ip`. It is never on in production, but a development server exposed through a tunnel (ngrok, cloudflared), a local HTTPS proxy for phones, or a sidecar makes every request look like 127.0.0.1, and then anyone can sign in as anyone. | Also require a secret (`DEV_SIGN_IN_SECRET`), or refuse any request with `X-Forwarded-For` / `Forwarded`. |
| S13 | [docker-compose.yml](../../infra/docker-compose.yml) publishes every port on all interfaces: MongoDB (no auth), MinIO (`minioadmin`), Parse Dashboard (`admin`/`admin` with the master key, plain HTTP), Keycloak (`admin`/`admin`), and Mailpit, which shows every sign-in code and invitation link. Anyone on the same office or café network can reach them. | Bind every port to `127.0.0.1:`. |
| S14 | `fileUrls` ([files.ts:182-184](../../apps/server/src/cloud/files/files.ts)) checks `file.key` against the trip prefix but signs the variant key (`thumbKey`, `originalKey`, `playKey`) unchecked. Not exploitable today, because only server code writes stored files, but the check exists for exactly that defence. | Check the variant key as well. |
| S15 | `_User.avatar`, `Trip.cover`, `Trip.logo` and `TripMember.avatar` are unused Parse `File` fields. Users and organizers can set them over REST to any file name (`allowedFileUrlDomains: []` blocks URLs only), and with S1 Parse turns them into download URLs. | Remove `avatar` from `userEditableFields` and `cover`/`logo` from `organizerEditableTripFields` ([users/guards.ts](../../apps/server/src/cloud/users/guards.ts), [trips/guards.ts](../../apps/server/src/cloud/trips/guards.ts)), and drop the fields from the schema after checking that nothing reads them. |
| S16 | The Keycloak auth adapter is always registered ([parseOptions.ts:130](../../apps/server/src/parseOptions.ts)), although the web app and doc 08 gate Keycloak behind `AUTH_KEYCLOAK=on`. With a reachable realm that allows self-registration (the dev realm does), it is a second sign-up path that skips the sign-in code limits. | Register it only when `AUTH_KEYCLOAK=on` (a new server config value). |
| S17 | `getInvitationPreview` ([invitations.ts:235-238](../../apps/server/src/cloud/invitations/invitations.ts)) returns the full `email` next to `emailHint` before sign-in, so a forwarded link reveals the address. The invite page uses it to prefill sign-in ([invite/[token]/page.tsx:106](../../apps/web/app/[locale]/invite/[token]/page.tsx)). | Return only the hint and let the invitee type the address, or keep it and record the decision (Q4). |
| S18 | Someone else can request an address's codes until it reaches 10 a day, which locks the owner out for a day, and each request retires their current code. | Inherent to email codes. Once S3 is fixed, add a per-IP component, or accept the risk. |
| S19 | `/media` (GridFS mode, [uploads.ts](../../apps/server/src/http/uploads.ts)) serves PDFs inline from the API origin without the `sandbox` CSP. PDFs are checked only for the `%PDF-` signature. | Serve PDFs as attachments (`Content-Disposition`, and `ResponseContentDisposition` for S3 URLs) unless viewing them inline is needed. |
| S20 | The `Trip` beforeSave guard does not call `assertWritable`, so organizers can still edit an archived trip over REST. `acceptInvitation` does not check for archived trips either. | Refuse non-master writes to archived trips; decide whether archived trips take new members. |
| S21 | CI ([ci.yml](../../.github/workflows/ci.yml)) runs no `npm audit`, no image scan and no secret scan, although doc 08 says it does. The Helm images default to the `latest` tag. | Add `npm audit` (S10), Trivy for both images and gitleaks; default the image tag to the chart's `appVersion`. |

### S22 · Note: the Parse session token reaches browser JavaScript

The Auth.js cookie is httpOnly, but [auth.ts](../../apps/web/auth.ts) hands the Parse session token to the browser, which needs it to call Parse directly. Cross-site scripting would therefore mean token theft. The CSP is the control, and it is strong today: a nonce, `strict-dynamic`, and no inline scripts. Parse sessions extend on every use (`extendSessionOnUse`), so a stolen token lasts until logout. To consider: an absolute session lifetime, and a "sign out everywhere" that deletes all of the user's `_Session` rows (`signOutEverywhere` ends only the current one).

## 4. What doc 08 promises, and what the code does today

Corrected in [08 · Privacy & security](../08-privacy-and-security.md) with the fixes (2026-12-16): it now says what the code does, and marks "Download my data", "Delete my account" and ingress log redaction as not built yet.

| Doc 08 says | Today |
|---|---|
| Tokens are never logged; the redaction list covers tokens, PINs and allergies | Parse logs function inputs (S2); the redaction list covers only the app's own logger |
| Files are private, reached through presigned URLs | The open `/parse/files` route (S1) |
| Rate limiting on auth, invitations, partners and uploads | Present, but global behind the proxy (S3) |
| MongoDB auth with least-privilege users | No auth in the chart (S4) |
| Partner PINs lock after 5 failures | Raceable (S5) |
| Access to special-category data is audit-logged | Reports and CSV yes, direct REST reads no (S9) |
| Organizers remove members | Not built (S7) |
| Keycloak only with `AUTH_KEYCLOAK=on` | True in the web app; the server adapter is always on (S16) |
| Dependency and container image scanning in CI | Neither runs (S21) |
| "Download my data" and "Delete my account" | Not built |
| Alerting on unusual partner access patterns | Not built; every IP hash is the same (S3) |
| Log redaction covers `/invite/*` and `/p/*` paths | Nothing redacts the ingress access logs |

## 5. What looked sound

- **Sign-in codes:** stored as HMACs, only the latest code works, attempts counted atomically before checking, per-address limits, the same answer for every address.
- **Authorization:** every one of the 66 Cloud functions checks its caller. Answers on someone else's behalf stay inside the trip. `tripAccess` gives outsiders the same answer as for a missing trip.
- **Schema:** CLPs default to master-only, behind a REST route allow-list. `_User` is private, with `email` and `authData` protected. Sign-up works only with verified Keycloak `authData`. Field guards on Trip, TripMember and `_User`.
- **Links:** 256-bit tokens, stored as SHA-256 hashes; PINs hashed with argon2id; an invitation accepted from another address waits for an organizer.
- **Uploads:** type read from the bytes; images re-encoded (WebP, JPEG originals) without metadata; a 60-megapixel cap; size limits; a per-user budget. `/media` and export links are HMAC-signed and expire, and the export checks membership again.
- **Output:** the CSV export defuses formulas; emails escape user text; outbound URLs are built with `URL`/`searchParams` and have timeouts.
- **Web:** a nonce-based CSP with `strict-dynamic`, `frame-ancestors 'none'`, `no-referrer`, HSTS over https. Redirects are restricted (sign-in, profile). Dev pages answer 404 in production. No `dangerouslySetInnerHTML`. The service worker never caches trip data. The PIN cookie is httpOnly and `SameSite=Strict`.
- **Containers:** pods run non-root with a read-only root filesystem, all capabilities dropped, seccomp, and no service account token. The images run as `node` and install with `npm ci --ignore-scripts`.
- **Retention:** re-syncing a profile skips purged and archived trips.
- **Git history:** a pattern scan found no real secrets (cloud keys, private keys, credentialed URLs).

## 6. Order of work

0. **Confirm S1** locally: run the server with `S3_ENDPOINT` set to MinIO, upload a photo, then `GET /parse/files/trip-organizer/<key>` without a session.
1. **S1 and S2**, before any real data. Urgent if production already holds real data (Q1).
2. **S4, S6, S3** together, since proxy trust changes what `masterKeyIps` sees.
3. **S5, S7, S8, S10.**
4. **S9, S11 and the low findings**, then bring doc 08 in line with section 4.

Each step runs only the tests for what it changes.

## 7. Still to review (resume here)

- **Server in depth:** `saveActivity` and each module's config validation (organizer-written content shown to members and partners); pods (capacity races); the directory (contact sharing); scenes (every signed-in user reads every set; deleting a set in use); the weather and route caches; reminder and notification payloads (what goes into emails and push); leasing in the worker jobs.
- **LiveQuery:** confirm that ACLs, CLPs and `protectedFields` apply to events (needed for S1 step 4), and check subscription limits per connection.
- **Exports:** the ZIP of all originals: memory, CPU and concurrent downloads.
- **Infra:** whether the backup job encrypts the off-site copy (rclone crypt); the ingress annotations (a 2.1 GB body and 1-hour timeouts invite slow-request attacks); the web and worker environments; `values-production.example.yaml`; TLS between pods.
- **Web:** data flows in the map, PlacePicker and PhotoWall; how notifications are rendered; the guide's MDX (static content).
- Run the permission suite (`npm run test:permissions`) once, as a baseline.

## 8. Decisions

| # | Question | Decided 2026-12-16 |
|---|---|---|
| Q1 | Does any installation already hold real data on S3 storage? If so, the ingress logs should be searched for `/parse/files/` (S1). | Open: yours to check. |
| Q2 | Make `TripMemberPrivate` master-only (Cloud functions with auditing), or accept direct reads and change doc 08 (S9)? | Master-only, read through audited functions. |
| Q3 | Who may create trips (S11)? | Only organizers, whom an administrator adds and removes. |
| Q4 | Keep prefilling the invited address on the invitation page (S17)? | No: the page gets the masked address only. |
| Q5 | When a member is removed, delete their rows or anonymize them (S7)? | Delete everything that is theirs on the trip. |

## 9. What was done

Each fix has tests next to it (`apps/server/test/`); only the tests for what changed were run, all passing. Shared, web and chart checks: typecheck, ESLint, Prettier, `check-i18n`, `check-guide`, `make helm-lint`.

| ID | Outcome | Where | Tests |
|---|---|---|---|
| S1 | **Fixed.** Parse's S3 files adapter removed (and the `@parse/s3-files-adapter` dependency), Parse's `fileDownload` off for everyone, `/parse/files` refused in Express before Parse. Storage keys never reach clients: `Photo.file`, `Document.file`, `Trip.coverImage`, `TripMember.avatarImage` are protected fields; clients read the key-free `fileInfo`, `coverInfo`, `avatarInfo`, kept in step by `beforeSave` and backfilled for old rows after migration. `fileUrls` reads files with the master key after the caller's own query decided which objects they may see. | `parseOptions.ts`, `server.ts`, `schema/`, `cloud/files/files.ts`, web `lib/parse/media.ts`, `timeline.ts`, `server.ts` | `fileAccess.test.ts` (incl. live MinIO when it runs), `media`, `memories` |
| S2 | **Fixed.** Parse's `logLevels` for call inputs, results and trigger lines are `silent`; `logFailedCalls` logs failures with function, user and error code only. `apps/server/logs/` untracked and ignored. | `parseOptions.ts`, `cloud/index.ts`, `.gitignore` | `logging.test.ts` |
| S3 | **Fixed.** `TRUST_PROXY` (Express `trust proxy` and Parse `trustProxy`; the chart sets `loopback,uniquelocal`); the web server's calls forward the visitor's address; signed-in functions are limited per account; limits in Redis with several replicas. | `config.ts`, `server.ts`, `parseOptions.ts`, web `lib/parse/server.ts`, chart | `proxy.test.ts` |
| S4 | **Fixed in the chart.** The bundled MongoDB runs with authentication (root user, an application user with `readWrite` and `dbAdmin` on the app's database, replica-set key file); NetworkPolicy on by default, SeaweedFS reachable on its S3 port only and talking to itself on loopback. Checked in a throwaway `mongo:8.0` container: the probe initiates the replica set, the app user writes and indexes but cannot read `admin`, an anonymous client is refused. **Not deployed to a cluster.** | `templates/mongodb.yaml`, `networkpolicy.yaml`, `seaweedfs.yaml`, `secret.yaml`, `_helpers.tpl`, `values*.yaml`, `docs/deployment.md` | `make helm-lint` |
| S5 | **Fixed.** Each PIN try is counted atomically before it is checked; a correct PIN takes its try back and never wipes failures (the partner page's polling did, which gave a guesser 5 fresh tries a minute); new PINs need 6–8 digits; the per-token budget no longer empties itself. | `cloud/partners/partners.ts`, shared `partners.ts`, messages | `partners.test.ts` (20 parallel guesses), shared `domain.test.ts` |
| S6 | **Fixed.** With S3, `masterKeyIps` sees visitors' own addresses; the server refuses the master key on anything that came through a proxy. | `server.ts` | `proxy.test.ts` |
| S7 | **Fixed.** `removeMember`, `leaveTrip`, `setMemberRole`, `transferOwnership`; removal deletes everything that is the member's on the trip, takes them out of the trip's role and every ACL of it (including locations others shared with them, and help requests they saw as a guide), and keeps group documents they filed (handed to the owner). Web: a menu on each person in People, "Leave this trip" in Settings. | `cloud/trips/members.ts`, web `People.tsx`, `SettingsYou.tsx` | `members.test.ts` |
| S8 | **Fixed.** A video is read only as the container its first bytes announce (`-f mov` / `-f matroska`), from local files only (`-protocol_whitelist file`), and every ffprobe/ffmpeg run is killed after a time limit. Testing showed ffmpeg 8 already refuses network URLs in a playlist read from a local file, so the SSRF part was milder than rated; the image's Alpine ffmpeg should stay current (Trivy now checks). | `files/video.ts` | `video.test.ts`, `memories` |
| S9 | **Fixed.** `TripMemberPrivate` is master-only and off the REST allow-list; organizers' reads go through the audited functions; the member's own consent comes from `myTripConsent`. | `schema/index.ts`, `cloud/profile/profile.ts`, web `timeline.ts` | `permissions`, `people`, `operations` |
| S10 | **Fixed.** Parse's MongoDB driver overridden to 7.10 (the server's own pinned to `^7.10.0`): no critical left. The remaining highs (nodemailer, Parse's graphql-tools) cannot reach the app, as `scripts/audit-allowlist.json` records; nodemailer's fix needs v10, which next-auth's peer range does not allow yet. | `package.json`, `apps/server/package.json`, `scripts/audit*` | `npm run audit:prod` |
| S11 | **Fixed (as decided).** Only administrators (`ADMIN_EMAILS`, required in production) and the organizers they list (`Organizer` class, master-only) start trips; *Settings → Organizers* for administrators; the app asks the server (`myAccess`) whether to offer *New trip*. Development without administrators stays open. | `cloud/admin/organizers.ts`, `createTrip.ts`, `schema/admin.ts`, web `admin/organizers`, `lib/parse/trips.ts`, chart | `admin.test.ts`, `permissions` |
| S12 | **Fixed.** `devSignIn` also refuses any request with a forwarding header. | `cloud/users/devSignIn.ts` | `devSignIn.test.ts` |
| S13 | **Fixed.** Every docker-compose port answers on 127.0.0.1 only. Recreate the running containers to apply (`docker compose -f infra/docker-compose.yml up -d`). | `infra/docker-compose.yml` | `docker compose config` |
| S14 | **Fixed** with S1: `fileUrls` checks the key it signs, whatever the variant. | `cloud/files/files.ts` | `fileAccess`, `media` |
| S15 | **Fixed** with S1: the unused `File` fields are gone from the schema and from the editable lists. | `schema/index.ts`, guards | `permissions` |
| S16 | **Fixed.** The server takes Keycloak tokens only with `AUTH_KEYCLOAK=on` (on by default in development, for the seed); off, an adapter refuses every token (leaving the provider out would fall back to Parse's built-in one). The chart sets it from `config.keycloak.enabled`. | `config.ts`, `auth/keycloakAdapter.ts`, `parseOptions.ts`, chart | `keycloakOff.test.ts` |
| S17 | **Fixed (as decided).** The preview returns the masked address only; the invitee types their address on joining (another address still waits for an organizer). Guide story and its screenshot script updated. | `cloud/invitations/invitations.ts`, web `invite/[token]`, `JoinButton.tsx`, guide | `people.test.ts`; e2e `golden-path` updated, not run |
| S18 | **Accepted.** Using up an address's codes is inherent to email codes; it now takes requests from real visitor addresses (S3). | – | – |
| S19 | **Accepted.** PDFs on `/media` (GridFS mode only) come from the API origin, which holds no credentials, with their exact type and `nosniff`; the browsers' PDF viewers run sandboxed. | – | – |
| S20 | **Fixed.** Non-master writes to an archived trip are refused. | `cloud/trips/guards.ts` | `archive.test.ts` |
| S21 | **Fixed.** CI: `npm run audit:prod`, gitleaks over the whole history (`.gitleaks.toml` allows only the old logs, test data), Trivy on both images; the chart's image tag defaults to its `appVersion`, never `latest`. | `.github/workflows/ci.yml`, `.gitleaks.toml`, chart | gitleaks run locally: no leaks |
| S22 | **Note kept.** The browser needs the Parse session token; the CSP is the control. | – | – |

### Left for you

- **Q1:** if any installation has run on S3 storage, search its ingress logs for `/parse/files/` since the first deploy.
- **Deploying:** set `config.adminEmails` (and `ADMIN_EMAILS` outside the chart), keep `config.trustProxy`, add the three MongoDB secrets for the bundled database, and create its users by hand first if its volume predates authentication ([deployment](../deployment.md#self-hosted-on-kubernetes)). The chart changes were rendered and linted, not run on a cluster.
- **Ingress access logs:** keep `/invite/` and `/p/` paths out of them (they hold link tokens).
- **Local stack:** recreate the compose containers so their ports bind to 127.0.0.1.
- **Git history:** the old log files stay in history (test data only). Rewriting history is optional.
- **Not run:** the full test suites, the e2e and guide-capture specs (both changed for S17), and the CI jobs themselves.
