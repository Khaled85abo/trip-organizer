# Plan · Security review, second pass

Status: **fixes implemented** (2026-12-25), S23–S62, from the most severe down; not committed or deployed. [Section 8](#8-what-was-done) says what changed for each finding and what is left for you. This pass follows [the first review](security-review.md) (S1–S22, fixed 2026-12-16) and continues its numbering at S23.

## 1. Scope and method

- Five read-only reviews of `dev` at 759910b, run side by side:
  1. sign-in, sessions, invitations, partners, schema permissions, the REST allow-list and LiveQuery;
  2. the feature Cloud functions (chat, activities and the planner, actions, pods, scenes, day-of, profile, notifications, email);
  3. files, uploads, exports, the HTTP routes, the worker and outbound calls;
  4. the web app;
  5. the Helm chart, Dockerfiles, Keycloak, CI, dependencies, secrets and scripts.
- Each review started from the first review: S1–S21 were checked again, not reported again unless a fix is incomplete. Section 7 of the first review ("still to review") is now covered.
- Where a finding depended on a library, it was traced in `node_modules` (parse-server 9.11, ws, busboy, sharp, @aws-sdk). Suspected holes were confirmed with throwaway tests against the in-memory test server, run one at a time and deleted afterwards. Memory figures were measured on macOS; Linux in the container may differ.
- Also run: `npm run audit:prod`, `npm audit --omit=dev`, `helm template` and `helm lint`, `docker compose config`, and a pattern scan of every tracked file and the whole git history.
- The severity scale is the first review's. **Critical**: anyone can read private data. **High**: a likely path to private data, sessions, or a whole-service outage. **Medium**: needs another failure or an insider, or a promised control is missing. **Low**: defence in depth, development only, or small leaks.

**In short:** no one can read private data they should not, and chat, the newest feature, holds up. All four Highs are ways to take the whole service down. Two need only an account, which anyone with an inbox can make; one needs nothing at all. They fit the chart: a single server pod with 1.5 GiB of memory and a 4 GiB `/tmp`. Two earlier fixes have gaps: the master-key guard (S6) and archived trips (S20). A third control, the CSP that S22 relies on, can be dropped with a crafted link. Backups are neither encrypted nor expired.

## 2. Findings at a glance

| ID | Severity | Area | Finding |
|---|---|---|---|
| [S23](#s23--livequery-regex-subscriptions-freeze-the-server) | High | LiveQuery | Any signed-in account can freeze the server with `$regex` subscriptions |
| [S24](#s24--oversized-bodies-and-websocket-frames-crash-the-server-before-sign-in) | High | HTTP | 20 MB JSON bodies or one 60 MB WebSocket frame crash the server, before sign-in |
| [S25](#s25--a-few-parallel-photo-uploads-use-up-the-servers-memory) | High | Uploads | Three or four parallel 350 KB photo uploads use up the server's memory |
| [S26](#s26--aborted-video-uploads-fill-tmp-and-get-the-pod-evicted) | High | Uploads | Aborted or slow video uploads are never cleaned up; `/tmp` fills and the pod is evicted |
| [S27](#s27--the-master-key-gets-past-the-s6-guard) | Medium | Auth | The master key gets past the S6 guard by Basic auth or in the body |
| [S28](#s28--pages-with-a-dot-in-the-last-segment-get-no-csp) | Medium | Web | Any page whose last segment has a dot is served without CSP or security headers |
| [S29](#s29--triproutes-routes-any-coordinates) | Medium | Abuse | `tripRoutes` routes any coordinates: heavy CPU, 1,200 tile fetches per call |
| [S30](#s30--fun-facts-have-no-size-limit-over-rest) | Medium | Members | Who's-who fun facts have no size limit over REST (megabytes per member) |
| [S31](#s31--cancelled-downloads-hold-storage-streams) | Medium | Exports | Cancelled "Download all" streams are never released; in S3 mode uploads eventually hang |
| [S32](#s32--bulk-deletes-over-1000-files-fail-silently) | Medium | Files | Deleting more than 1000 files at once fails silently; files stay in storage (breaks S7) |
| [S33](#s33--off-site-backups-are-not-encrypted) | Medium | Backups | Off-site backups are not encrypted (doc 08 promises they are) |
| [S34](#s34--media-backups-never-expire-and-can-be-deleted-from-the-cluster) | Medium | Backups | Media backups never expire, and the cluster can delete them |
| [S35](#s35--backup-jobs-are-probably-blocked-by-the-networkpolicy) | Medium | Backups | Backup jobs are probably blocked by the chart's own NetworkPolicy (suspected) |
| [S36](#s36--the-networkpolicy-leaves-the-app-pods-and-all-egress-open) | Medium | Infra | NetworkPolicy covers only the data services: app pods and all egress are open |
| [S37–S62](#s37s62--low-findings) | Low | Various | 26 smaller findings, in a table below |

## 3. Findings

### S23 · LiveQuery regex subscriptions freeze the server

**What happens.** LiveQuery is on for 15 classes ([parseOptions.ts:235-238](../../apps/server/src/parseOptions.ts)). Every save on one of them is matched against every subscription of that class, synchronously, before any ACL check. Parse allows `$regex` by default (`requestComplexity.allowRegex` is not set) and gives each regex check up to 100 ms (`liveQuery.regexTimeout`). There is no `beforeConnect` or `beforeSubscribe` trigger, so nothing limits how many subscriptions a connection holds or what they ask for. A subscription only needs a session, and `signInWithCode` makes an account for any inbox.

**Confirmed.** An account with no trip opened one WebSocket and made 10 subscriptions on `Trip` with a slow regex on a field that does not exist. One organizer's trip update then blocked the server for 1.4–2.0 s, and the attacker received no events. The cost grows with the number of subscriptions: 1,000 mean minutes of block per save, on every chat message or location update.

**Fix.**
- Set `requestComplexity.allowRegex: false`. Neither the web app nor the server uses `$regex` (checked), and this closes it for REST too.
- Add `beforeSubscribe` on every live class: require `where.trip` to be a trip the caller belongs to (`user` = caller for `Notification`), allow only equality and `$in`, and cap subscriptions per connection.
- Add `beforeConnect` that requires a valid session.
- Lower `liveQuery.regexTimeout` to a few milliseconds as a backstop.

### S24 · Oversized bodies and WebSocket frames crash the server before sign-in

**What happens.** `maxUploadSize` is not set, so Parse parses JSON bodies up to 20 MB, before it checks the app id and before the rate limits (`parse-server/lib/ParseServer.js:304-333`). LiveQuery's WebSocket server has no `maxPayload` (the `ws` default is 100 MiB), and Parse parses each message before checking anything. The ingress allows 2.1 GB bodies on every path. The chart runs one server replica with a 1536 MiB memory limit.

**Confirmed.**
- Four parallel 20 MB bodies of `[{},{},…]` with no app id: heap +1.38 GB.
- One 60 MB WebSocket message: heap +1.32 GB.

So about 80 MB of requests from anyone, signed in or not, gets the only server pod killed for running out of memory, again and again.

**Fix.**
- `maxUploadSize: '256kb'` (check the largest real function input first; files go through `/uploads`, not Parse).
- A size check in `server.ts` for `/parse`, by `Content-Length` and while streaming.
- A LiveQuery `wssAdapter` with a `maxPayload` of about 64 KB.
- Ingress limits per path, so only `/uploads` takes large bodies (see S52).

### S25 · A few parallel photo uploads use up the server's memory

**What happens.** [process.ts:74-107](../../apps/server/src/files/process.ts) decodes each image three times and writes a full-resolution progressive original. [uploads.ts:286-290](../../apps/server/src/http/uploads.ts) holds the whole body in memory, and nothing limits how many uploads run at once: the rate limit allows 60 per 10 minutes, all in parallel. sharp uses libuv's four threads, which also serve DNS, file I/O and the argon2 PIN checks.

**Confirmed.** A 353 KB JPEG of 60 megapixels (the cap) costs about 460 MB to process; four in parallel cost 1.8–2.6 GB. Any trip member can get the server killed this way. The video poster path calls `sharp(frame)` without the 60 MP cap (sharp's default is 268 MP). It also buffers ffmpeg's output with no limit, and video dimensions have no cap.

**Fix.** A process-wide limit of one or two sharp or ffmpeg jobs at a time; one upload in flight per user; `sharp.concurrency(1)` and `sharp.cache(false)`; the 60 MP cap on posters; a dimension cap on videos (for example 8192) and on ffmpeg output. Alternatively, move image processing to the media worker.

### S26 · Aborted video uploads fill `/tmp` and get the pod evicted

**What happens.** `spoolFile` ([uploads.ts:135-166](../../apps/server/src/http/uploads.ts)) pipes the request into busboy and never watches for the client going away. If the upload is aborted, the promise never settles, the temp folder's cleanup never runs, and the partial file stays until the pod restarts. Node's default `requestTimeout` of 300 s cuts off any honest upload that takes longer than five minutes in the same way. A full 2 GB video also needs its stripped copy beside it, about 4 GiB in all: exactly the chart's `server.tmpSize`. When the `emptyDir` goes over its limit, the pod is evicted.

**Confirmed.** After aborting a partial upload, its file was still there.

**Fix.**
- Use `pipeline(req, parser)`; on `close` or `aborted`, destroy busboy and the write stream, and reject.
- Allow one video at a time per server, and delete the input once the output is written.
- Size `tmpSize` for the allowed concurrency.
- Remove stale `trip-upload-*` folders at start-up.
- Set a deliberate request timeout for `/uploads`.

### S27 · The master key gets past the S6 guard

**What happens.** The guard in [server.ts:41-48](../../apps/server/src/server.ts) refuses the master key on proxied requests, but only in the `X-Parse-Master-Key` and `X-Parse-Maintenance-Key` headers. Parse also accepts it two other ways:
- an `Authorization: Basic base64(appId:masterKey)` header;
- `_ApplicationId` and `_MasterKey` in the body, when there is no app-id header (`parse-server/lib/middlewares.js:123-183`).

`values.yaml:71-75` says the ingress strips the header; no such annotation exists in `ingress.yaml`. What is left is `masterKeyIps` (every private range) against the visitor's address.

**Confirmed.** With `X-Forwarded-For` set, the header form gets 403, but the Basic form and the body form both get 200 and list the organizers' addresses.

**When it bites.** This needs a leaked master key, plus a visitor whose address the server sees as private. That happens:
- for a request from any pod (see S36);
- for users on an office or VPN network that uses private addresses;
- where the ingress controller's Service uses `externalTrafficPolicy: Cluster` (its default), so visitors arrive as node addresses. In that case S3 comes back too: every visitor shares the per-address limits.

**Fix.**
- In the guard, also refuse any `Authorization: Basic` header, and any `/parse` request without an `X-Parse-Application-Id` header (the app always sends one).
- Better still, take the master key only on a second, internal port that only the worker can reach.
- Narrow `masterKeyIps` to the worker pods.
- Correct the comment in `values.yaml`.
- Document in [deployment](../deployment.md) how to keep visitors' real addresses (`externalTrafficPolicy: Local` or proxy protocol) and how to check them.
- Add the Basic and body cases to `proxy.test.ts`.

### S28 · Pages with a dot in the last segment get no CSP

**What happens.** The proxy's matcher ([proxy.ts:46](../../apps/web/proxy.ts)) skips every path that ends in `.<word>`, meant for static files. Dynamic segments accept dots, so `/en/trips/x.y` or `/en/trips/<id>/chat/organizers/x.y` still render the signed-in app. Those pages are served with no Content-Security-Policy, nosniff, Referrer-Policy or HSTS. Only `/sw.js` gets fallback headers in `next.config.ts`. A CSP applies per document, so every later in-app navigation in that tab stays without one.

**Why it matters.** The Parse session token reaches browser JavaScript by design (S22), and the CSP is what turns an HTML injection into a non-event. A link like this, sent to a member in chat or by email, removes that layer for their session. No injection is known today; this is the safety net.

**Fix.** Exclude only the real static prefixes (`_next/static`, `_next/image`, `favicon.ico`, `sw.js`, `offline.html`, `vendor/`, `icons/`, `app-icons/`, `guide/shots/`, `guide/clips/`, `weather/`). Have the `[tripId]`, `[activityId]` and `[memberId]` routes answer `notFound()` for ids that are not `^[A-Za-z0-9]{1,32}$`. Add a matcher test for a dotted path. **To confirm** on a running build: `curl -sI <app>/en/trips/x.y | grep -i content-security` prints nothing.

### S29 · `tripRoutes` routes any coordinates

**What happens.** [routes.ts:117-143](../../apps/server/src/cloud/dayOf/routes.ts) takes each leg's start and end from the client; nothing ties them to the trip's places. One call takes 30 legs; a boat leg fetches and decodes up to 40 map tiles; members may call 60 times a minute. The ferry pathfinder then takes about 2 s of blocking CPU per leg at its node cap (measured). Unroutable legs are never cached, and a tiny change of coordinates misses the cache. Drive legs have no distance limit, and with a router configured a continent-wide route returns megabytes of geometry, kept in `RouteCache` for 60 days.

**Attack.** One member's script stalls the server for everyone and floods the tile and routing providers, which may block the installation.

**Fix.** Build the legs on the server from the trip's activities, or refuse endpoints more than about 100 m from a place of the trip. Cap tile fetches per call, cache empty results briefly, bound leg distance, and run the pathfinder off the main thread or with a spatial index.

### S30 · Fun facts have no size limit over REST

**What happens.** `saveMyCard` allows five prompts of 140 characters, but the `TripMember` guard ([guards.ts:38-42](../../apps/server/src/cloud/trips/guards.ts)) accepts any number of keys of up to 280 characters each. Organizers can write every member's row through its ACL, and the guard applies the same field list to them, so they can also rewrite another member's fun facts or RSVP.

**Confirmed.** A member stored 5.8 MB on their own row (the ceiling is MongoDB's 16 MB). Every member who opens People or the timeline downloads it, and LiveQuery pushes it to every subscriber on each update.

**Fix.** Use `saveMyCard`'s schema in the guard (the known prompt keys, 140 characters), or take `funFacts` off the REST-editable list and write it only through `saveMyCard`. Refuse organizers writing another member's card fields.

### S31 · Cancelled downloads hold storage streams

**What happens.** [exports.ts:134-139](../../apps/server/src/http/exports.ts) pipes the ZIP into the response; when the client goes away, the ZIP is unpiped but never destroyed, and `zipStream` never closes the file it was reading. In S3 mode each held stream keeps one of the S3 client's 50 sockets, and the client has no socket or request timeout. The export link can be reused for 10 minutes with no limit on parallel downloads. `/media` in GridFS mode has the same pattern.

**Confirmed.** After an aborted download, the storage stream was still open.

**Attack.** Fifty cancelled downloads, deliberate or accumulated over the pod's life, and every upload and export on the server waits forever. Viewing photos keeps working, because browsers fetch them from storage directly.

**Fix.** `pipeline(zip, res)` and `try/finally { body.destroy() }` in `zipStream`; a request handler with timeouts on the S3 client (a separate client for exports); one export at a time per user.

### S32 · Bulk deletes over 1000 files fail silently

**What happens.** [store.ts:266-273](../../apps/server/src/files/store.ts) sends every key in one `DeleteObjects` request. S3, MinIO and SeaweedFS refuse more than 1000 keys, and `deleteStoredFiles` only logs a warning. The callers then delete the database rows anyway, so nothing remembers the files.

**When it happens.**
- Removing a member who uploaded more than about 333 photos (three files each). This breaks the S7 decision to delete everything that is theirs.
- The daily purge of unclaimed uploads, which works in batches of up to 1500 keys.

**Fix.** Delete in chunks of 1000, check the `Errors` in each answer, and delete rows only once their files are gone (or queue failed keys for the worker). Not yet run against MinIO.

### S33 · Off-site backups are not encrypted

**What happens.** [backup.yaml](../../infra/helm/trip-organizer/templates/backup.yaml) copies the nightly `mongodump` and all media to plain rclone S3 remotes. The dump holds health snapshots, documents, and `_Session`, where Parse keeps session tokens in clear. Sessions extend on use, so a backup holds live logins. [Doc 08](../08-privacy-and-security.md) promises "encryption at rest (disk and backups)".

**Fix.** Wrap both targets in an rclone `crypt` remote, with its password in a Secret that is also kept outside the cluster. Consider leaving `_Session` out of the dump.

### S34 · Media backups never expire and can be deleted from the cluster

**What happens.** `rclone sync --backup-dir media-history/<date>` keeps every changed or deleted file forever. Nothing prunes it, so deleted tickets and purged trips stay off-site; doc 08 promises "rolling 35 days, purges reach backups through expiry". The backup key must be able to delete, and it lives in a cluster Secret, so whoever takes the cluster can also wipe the backups.

**Fix.** Prune `media-history` older than the retention period (or set a bucket lifecycle rule). Turn on versioning and object lock on the backup bucket, and give the prune step its own credential where the store allows it.

### S35 · Backup jobs are probably blocked by the NetworkPolicy

**What happens.** [networkpolicy.yaml:28-39](../../infra/helm/trip-organizer/templates/networkpolicy.yaml) admits backup pods by `batch.kubernetes.io/cronjob-name`, but Kubernetes labels Job pods with `job-name` and `controller-uid`, not with a CronJob name. If so, with the policy on (the default) and the bundled MongoDB or SeaweedFS, every nightly backup fails to connect.

**Fix.** Give the job templates an explicit label (for example `app.kubernetes.io/component: backup`) and select on it. **Suspected**: check a backup pod's labels once on a cluster (`kubectl get pod --show-labels`).

### S36 · The NetworkPolicy leaves the app pods and all egress open

**What happens.** The chart's policies only restrict who reaches MongoDB, SeaweedFS and Redis. Any pod in any namespace can reach the server directly. Parse trusts it as a proxy (`uniquelocal`), so it can forge visitor addresses, and a known master key works from it (S27). No pod has egress rules. The server and the media worker run ffmpeg on uploads, hold every secret as environment variables, and can reach the cloud metadata address (169.254.169.254) and the rest of the cluster. SeaweedFS binds its internal ports to `0.0.0.0`, so keeping them private rests on the CNI enforcing NetworkPolicy. In the production example (external database and storage), only the Redis policy applies.

**Fix.**
- A default-deny policy (ingress and egress) for the release.
- Ingress to web and server from the ingress controller only, plus server ↔ worker.
- Egress to DNS, the data services, SMTP, and the configured outbound hosts; block 169.254.0.0/16.
- Bind SeaweedFS's internal ports to loopback.
- Give the media worker only the secrets it needs.

### S37–S62 · Low findings

| ID | Finding | Fix |
|---|---|---|
| S37 | **S20 is incomplete.** `updateTrip`, `setTripCover`, the scene-set functions, `acceptInvitation`, `approveInvitation` and `resendInvitation` change archived trips, because they save with the master key and skip `assertWritable`. Confirmed: an archived trip was renamed, and a new member joined it from an older invitation. Partner links keep working on archived trips and `expiresAt` has no upper bound. | Call `assertWritable` in each; decide whether `partnerView` serves archived trips, or cap `expiresAt`. |
| S38 | **S22's controls are not built.** Sessions extend on every use with no absolute lifetime, and the button meant to sign out everywhere ends only the current session. A stolen token lasts as long as it is used. | A function that deletes all of the user's `_Session` rows, wired to the button; an absolute cap (a worker job deleting old sessions). |
| S39 | **Rate limits.** Per-address limits key on the full IPv6 address, so a /64 gives unlimited budget. With Redis configured and down, the limiter lets everything through. `requestSignInCode` can still mail codes to any number of addresses (the rest of S11). The web app's Keycloak bridge (`lib/auth/parseBridge.ts`) does not forward the visitor's address, so Keycloak sign-ins share one bucket per web pod. | Key IPv6 by /64; a global hourly budget for sign-in codes; alert on limiter errors; forward the visitor's address in `parseRequest`. |
| S40 | **Recipient cap and fan-out.** `notify()` and `nudge` set no query limit, so Parse's default of 100 applies, and members past the first 100 silently get nothing, cancellations included (a correctness bug). Notifications and emails are sent one by one inside the request; `chatInbox` counts each line separately (up to 1,000 queries). | `.limit(ids.length)`; batch the saves and queue emails to the worker; one aggregate for unread counts. |
| S41 | **Pod capacity.** A lost race increments `inCount` without a row, so a pod fills with phantom places; one member can join two pods of one block. Confirmed. | Save the row first under a unique `(activity, tripMember)` index, then count; or recount after each change. |
| S42 | **Slot and RSVP capacity.** Once a slot is over capacity by more than 50, the check finds no index (`-1`) and accepts new bookings (confirmed); parallel bookings can both pass. | Treat `-1` as full; an atomic counter as for pods. |
| S43 | **`tripWeather`** takes any date window (1900, 9999), up to 12 archive calls per request, 60 requests a minute: one member can use up the provider's free quota. | Clamp to the trip's dates plus a margin; a provider budget per installation. |
| S44 | **Scene sets.** `sceneSets` lists every set in the installation with its place name and how many trips use it, which reveals other organizers' destinations. Attaching someone else's set blocks its creator from ever deleting it. | List nearby sets only, without names or counts for others' sets; let the creator detach a set. |
| S45 | **`facilityNeeds`** reads accessibility needs from `TripMemberPrivate` without an audit entry (the S9 promise); in a small trip a count points to one person. | Audit it; hide counts below a small threshold. |
| S46 | **Organizer data.** A fallback's `defaultValue` takes any JSON unless the type is `default`. The Trip guard checks fields but stores the unparsed value, so extra keys are kept. One activity can reach several MB (dishes × 10 languages). | A strict schema; store the parsed value; cap an activity's size (for example 256 KB). |
| S47 | **Bidirectional-text controls** (U+202E, U+2066–2069) stay in chat text, trip titles and display names; a chat link can show `bank.com` and open somewhere else. | Strip them in the shared schemas; render autolinks in `<bdi dir="ltr">`. |
| S48 | **`/parse//files/…`** gets past S1's Express refusal (the `/parse` mount eats the slash). Parse still refuses every download and upload, so nothing leaks. Confirmed. | Mount the refusal on `/^\/parse\/+files(\/\|$)/i`. |
| S49 | **Worker leases.** A reminder's lease is computed from the start of the tick, so a slow tick hands out leases that have already expired. The video lease (30 min) is shorter than ffmpeg's limit (4 h). Two workers can do the same job; `worker.yaml` says two are safe. | Take the time at each claim; make the lease longer than the tool's limit or renew it; finish conditionally on a lease token. |
| S50 | **Upload limits.** No storage quota per user or trip (60 uploads of up to 2 GB per 10 minutes, counted per replica). `claimUpload` is not atomic, so two claims can attach the same files to two objects (same user and trip). Long videos hold the single transcode queue for up to 4 hours each. | A storage budget; an atomic claim; a duration and dimension cap. |
| S51 | **Addresses in logs.** The mailer logs SMTP error text, which usually quotes the recipient's address. | Log the error code only, or redact addresses. |
| S52 | **Ingress annotations apply everywhere.** The 2.1 GB body, 1-hour timeouts and unbuffered requests apply to every host and path; there are no connection limits. Node's 300 s `requestTimeout` cuts off long honest uploads. | A separate ingress or path for `/uploads` and the WebSocket; defaults elsewhere; `limit-connections`; a deliberate timeout for uploads. |
| S53 | **CI never runs on `dev`**, which is 19 commits ahead of `main`, so the S21 audit, gitleaks and Trivy steps have not run on them. Actions are pinned by tag, not by commit; the gitleaks image and the Trivy version are not pinned. | Run CI on `dev`; pin actions by SHA and the scanners by digest and version. |
| S54 | **`translate.ts` checks** compare only capitalised components in the guide's MDX. A model's answer could add a JS expression or an import, which runs when the site is built. Keycloak properties are not checked at all, and a newline in an answer would add keys. The committed translations are clean (checked). | Require identical expressions, imports and tags; refuse `\n`, `\`, `<` and `{` in properties. |
| S55 | **Images pinned by tag**, not digest (`node:24-alpine`, `mongo:8.0`, `redis`, `rclone`, `seaweedfs`; a third-party `minio` rebuild in compose); `apk add ffmpeg` unpinned. | Pin by digest; let Renovate bump them. |
| S56 | **Nested `.env` files** (`apps/web/.env`, `.env.production`) would reach the web image: `.dockerignore` matches only the root, and Next copies those files into its standalone output. None exist today. | `**/.env` and `**/.env.*` (except `.env.example`) in `.dockerignore` and `.gitignore`. |
| S57 | **Development only:** the dev server listens on every interface and accepts the public dev master key and `devSignIn` from loopback, so a DNS-rebinding page can reach it. | In development, refuse Hosts other than `localhost` and `127.0.0.1`. |
| S58 | **Seed scripts** refuse only `NODE_ENV=production`; a shell with production `PARSE_SERVER_URL` and master key would run master-key deletes there (limited to the seed's own trips). | Refuse unless the host is localhost. |
| S59 | **Least privilege in the chart.** The dump runs as the app user, not a read-only backup user; the SeaweedFS identity has `Admin` and the backup reuses it; backup containers and several `emptyDir`s have no resource or size limits. | A read-only backup user and identity; limits. |
| S60 | **Map tiles and fonts** come from OpenFreeMap by default, so a third party sees the area on screen, including a member's live location. The MapLibre worker has no Referrer-Policy. Tile choice is still provisional (Q7). | Self-host or proxy tiles and glyphs (`NEXT_PUBLIC_MAP_TILES_URL` exists); `no-referrer` on `/vendor/*`. |
| S61 | **The production CSP allows `http://localhost:8080`** (the Keycloak default) in `connect-src` and `form-action`, even with Keycloak off. | Add the Keycloak origin only when it is configured and on. |
| S62 | **TLS between pods**: none (MongoDB, S3, Redis without a password). Acceptable only with enforced NetworkPolicy (S36); the production example does not ask for `tls=true` on its external database. | Require TLS for external databases and storage; a Redis password. |

## 4. The first review's fixes, checked again

| ID | Today |
|---|---|
| S1 | Holds: downloads off for everyone, storage keys protected, LiveQuery applies the protected fields (checked). The Express refusal can be bypassed with a double slash, harmlessly (S48). |
| S2 | Holds. |
| S3 | Holds in code; depends on the cluster keeping visitors' addresses (S27), IPv6 and Redis caveats (S39). |
| S4 | Holds in the chart; app pods and egress open (S36), backups probably blocked (S35). |
| S5 | Holds. |
| S6 | **Incomplete** (S27). |
| S7 | Holds, except that file deletion fails above about 333 photos (S32). |
| S8 | Holds; the poster cap and video dimensions are open (S25). |
| S9 | Holds, except `facilityNeeds` (S45). |
| S10 | Holds: `audit:prod` passes, no new high or critical since 2026-12-16, the five allow-list entries are still justified. |
| S11 | Holds for trips; mailing sign-in codes to many addresses remains (S39). |
| S12–S17 | Hold. |
| S18, S19 | Accepted, unchanged. |
| S20 | **Incomplete** (S37). |
| S21 | Holds in content, but CI does not run on `dev` (S53). |
| S22 | Neither suggested control is built (S38), and the CSP can be dropped (S28). |

The first review's section 7 is now covered: module validation (S46), pods (S41), the directory (sound), scenes (S44), the weather and route caches (S29, S43), notification payloads (sound; S40), worker leasing (S49), LiveQuery (S23), the ZIP export (S31), backups and ingress (S33–S35, S52), and the web's map, PlacePicker, PhotoWall, notifications and guide (sound; S60).

## 5. What looked sound

- **Chat:** every function checks the caller. A private line is readable by the organizers and that member only. Edits are author-only, with history visible only to the thread. Replies stay in the thread, retries are idempotent, archived trips are closed, and removal purges everything. Messages render as text, and links autolink only for `http(s)`.
- **Authorization:** every function taking an id checks membership, role, and that secondary ids belong to the same trip. The REST allow-list refused all 38 probed routes, including `/batch` sub-requests, and every path trick tried. Mass assignment of `ACL`, `owner`, `role`, `status`, `email` and `authData` is refused.
- **Sign-in and links:** codes stored as HMACs and counted before checking. Keycloak tokens checked for issuer, audience, type and subject. 256-bit invitation and partner tokens, hashed. PINs hashed with argon2id, with the S5 race fixed.
- **Emails:** every translated string is escaped; links come from `WEB_URL`, never from request headers; chat emails do not include the message. None of the ten languages adds markup, URLs or placeholders.
- **Files:** signed URLs are HMAC-SHA256 over the key, expiry and name, compared in constant time. Storage keys are random. Types are read from the bytes, metadata is stripped from every copy, and ffmpeg arguments come only from the server. Exports defuse CSV formulas and have no zip-slip.
- **Outbound calls:** every host comes from config (no SSRF), URLs are built with `URL`, and every call has a timeout.
- **Web:** server actions validate everything and rely on Next's origin check, redirects are restricted, there is no `dangerouslySetInnerHTML`, no third-party scripts, no session token in `localStorage`, the service worker caches no trip data, and the guide screenshots use example addresses only.
- **Infra:** every pod runs non-root with a read-only filesystem, no capabilities and seccomp. Secrets are required, never generated. The Keycloak realm uses a confidential client with PKCE and exact redirects. CI has `contents: read` and no `pull_request_target`.
- **Secrets:** no keys, tokens or private keys in any tracked file or in the history; the 13 commits since the first review are clean.

## 6. Order of work

1. **Configuration, small and urgent** (S23, S24, S27, S28, S30, S48): `allowRegex: false`, `beforeConnect` and `beforeSubscribe`, `maxUploadSize`, the LiveQuery `maxPayload`, the master-key guard, the proxy matcher, and the fun-facts guard.
2. **Upload and export pipeline** (S25, S26, S31, S32): a limit on parallel image and video work, abort handling and temp cleanup, releasing streams, S3 timeouts, and chunked deletes.
3. **Abuse of server-side work** (S29, S43, S40): routes built from the trip's places, the weather window clamped, recipients past 100.
4. **Chart and CI** (S33–S36, S52, S53, S62): encrypted and expiring backups, the backup label, default-deny NetworkPolicy with egress, per-path ingress limits, CI on `dev`. Needs a cluster to check.
5. **The remaining Low findings.**

Each step runs only the tests for what it changes.

## 7. Not verified

- S28 against a running build (one `curl`), and S35 on a cluster (one `kubectl`).
- S32 against MinIO or SeaweedFS.
- Memory figures (S24, S25) were measured on macOS; the container runs Linux with musl.
- The chart has still not run on a cluster since the first review.
- The full, e2e and guide-capture suites were not run; the probes ran one file at a time and were deleted.

## 8. What was done

Every finding, from the most severe down (2026-12-25). Each fix has tests beside it; only the tests for what changed were run (30 server test files, 347 tests, all passing at the end; the touched web and shared tests; typecheck, ESLint, Prettier, `check-i18n`, `check-guide`, `make helm-lint`, `docker compose config`).

| ID | Outcome | Where | Tests |
|---|---|---|---|
| S23 | **Fixed.** `allowRegex: false` (REST and LiveQuery), `liveQuery.regexTimeout: 10`. A `beforeSubscribe` on every live class takes only the web app's shapes (`trip` of a trip the caller belongs to, `objectId` on Trip, `user` = the caller on Notification and TripMember) and needs a session. A guarded WebSocket adapter caps each connection at 100 subscriptions and 300 messages a minute. | `cloud/liveQuery.ts`, `http/liveSocket.ts`, `parseOptions.ts`, `server.ts` | `liveQuery.test.ts` |
| S24 | **Fixed in the server.** `/parse` bodies are capped at 512 KB (by `Content-Length` and while reading), parsed before Parse, and at most 4 large bodies (over 16 KB) per visitor and 32 in all are read at once; LiveQuery messages are capped at 64 KB. Per-path ingress limits are S52. | `http/parseGuards.ts`, `server.ts`, `parseOptions.ts` | `proxy.test.ts`, `liveQuery.test.ts` |
| S27 | **Fixed.** The master key is refused through a proxy in every form: headers, HTTP Basic auth, `_MasterKey` in a JSON or form body. The `values.yaml` comment is corrected; the deployment guide says how to keep visitors' real addresses. | `http/parseGuards.ts`, `server.ts`, chart `values.yaml`, `docs/deployment.md` | `proxy.test.ts` |
| S28 | **Fixed.** The proxy also runs for every locale-prefixed path, so dotted ids get the CSP; the trip, activity, report and private-line routes answer 404 for malformed ids. | web `proxy.ts`, `lib/ids.ts`, trip routes | `proxyMatcher.test.ts` (Next's own matcher compiler, every locale, every `public/` entry) |
| S30 | **Fixed.** `funFacts` is off the REST-editable list (only `saveMyCard` writes it); a `TripMember` row is writable over REST by its own member only. | shared `schemas/trip.ts`, `cloud/trips/guards.ts` | `permissions.test.ts` |
| S48 | **Fixed.** The refusal matches `/parse` followed by any number of slashes and `files`, in any case. | `http/parseGuards.ts`, `server.ts` | `fileAccess.test.ts` |
| S25 | **Fixed.** Images are decoded under a process-wide gate weighed by pixels (64 MP and two jobs at once), with one libvips thread and no cache; one person has at most two uploads in flight (counted before the first lookup since 2026-12-29: uploads arriving at the same moment slipped past the limit); posters keep the 60 MP cap; tool output is capped at 64 MB and videos at 8192 px a side. The archive original uses the standard JPEG encoder (quality 92, 4:4:4): mozjpeg took 17 s of CPU for a 60 MP photo, against 0.8 s, for the same memory. | `files/gate.ts`, `files/process.ts`, `files/video.ts`, `http/uploads.ts` | `uploadLimits.test.ts`, `media`, `memories`, `video`, `files` |
| S26 | **Fixed.** An abandoned upload (in memory or on disk) settles and frees what it held; a video reserves twice its size of temporary space first (`UPLOAD_TMP_BUDGET_MB`, chart `server.uploadTmpBudgetMb`, with `server.tmpSize` raised to 9Gi), or is refused with RATE_LIMITED; one video is processed at a time; its input is deleted once stripped; stale temp folders are removed at start-up. Requests may take an hour; a connection idle for 5 minutes is closed. | `http/uploads.ts`, `server.ts`, `config.ts`, chart | `uploadLimits.test.ts` |
| S31 | **Fixed.** The archive and `/media` are piped with `pipeline`; files still being read are destroyed when the download stops (destroying the archive alone does not reach a file waiting for data); one archive at a time per person; the S3 client has connection and idle timeouts. | `http/exports.ts`, `files/zip.ts`, `http/uploads.ts`, `files/store.ts` | `memories.test.ts` (a stalled file is let go) |
| S32 | **Fixed.** S3 deletes go in batches of 1000 and report failures per key; whatever storage does not confirm is queued (`FileDeletion`, master-only) and retried by the worker with back-off, 10 tries; removing a member reads all their rows, not the first 1000. | `files/store.ts`, `cloud/files/files.ts`, `schema/files.ts`, `worker/jobs.ts`, `cloud/context.ts`, `cloud/trips/members.ts` | `fileDeletion.test.ts`, `members` |
| S29 | **Fixed.** Only legs whose ends are within 100 m of a place of the trip (an activity's place, a transfer's ends) are routed; others, and legs over 1000 km, come back as curves. Misses are cached for a day; router answers are capped at 5 MB and tiles at 2 MB. | `cloud/dayOf/routes.ts` | `dayOf.test.ts` |
| S43 | **Fixed.** The weather window is clamped to the trip's dates plus a week either side. | `cloud/dayOf/weather/index.ts` | `weather.test.ts` |
| S40 | **Fixed.** `notify` reads every recipient (pages of 1000), saves notifications in batches and sends emails five at a time; `nudge` and `organizerUsers` set their limits; `chatInbox` skips counting lines read since their last message and counts the rest eight at a time. | `cloud/notify.ts`, `cloud/dashboard/dashboard.ts`, `cloud/chat/index.ts`, `cloud/context.ts` | `notify.test.ts` (130 recipients), `chat`, `operations`, `partners` |
| S33 | **Fixed in the chart.** Backups go through an rclone `crypt` remote over the backup bucket (`backup.target.encrypt`, on by default; `cryptPassword` and `cryptSalt` in the backup Secret, as `rclone obscure` prints them); file names are encrypted too; the dump leaves `_Session` out. | chart `backup.yaml`, `values.yaml` | `make helm-lint`, rendered |
| S34 | **Fixed in the chart.** A second container prunes `media-history/<date>` folders older than `backup.media.keepHistory` (35) days, by the folder's date (a moved file keeps its original time); the values say to give the bucket versioning and object lock. | chart `backup.yaml`, `values.yaml` | the prune script run in the `rclone/rclone:1.70` image |
| S35 | **Fixed in the chart.** Backup pods carry `app.kubernetes.io/component: backup-database` / `backup-media`, which the policies select on. | chart `backup.yaml`, `networkpolicy.yaml` | rendered |
| S36 | **Fixed in the chart.** A default policy closes every pod of the release (DNS allowed); web and server take connections from the ingress controller (server also from web and the workers); workers take none; with `networkPolicy.egress.enabled` (default), server, workers and backups reach their data services and the outside except `blockedCidrs` (the metadata range; add the cluster's ranges where everything is external); Mailpit takes SMTP from the app only. SeaweedFS's internal ports still bind to all interfaces inside the pod (closed by the policy). | chart `networkpolicy.yaml`, `values.yaml` | rendered; **not run on a cluster** |
| S52 | **Fixed in the chart.** The main Ingress takes 1 MB bodies with the controller's timeouts; a second Ingress carries the 2.1 GB body, 1-hour timeouts and unbuffered transfers for `/uploads`, `/exports` and `/media` on the API host only. Connection and rate limits are left to the operator (a hotel's Wi-Fi puts a group behind one address). | chart `ingress.yaml`, `values.yaml`, `docs/deployment.md` | rendered |
| S53 | **Fixed.** CI runs on pushes to `dev` too; every third-party action is pinned to a commit (tag beside it), the gitleaks image by digest, Trivy's version explicitly. | `.github/workflows/ci.yml` | – (runs on the next push) |
| S62 | **Fixed in the chart.** The bundled Redis requires a password (`secrets.redisPassword`, checked by the chart), which the server's URL carries; the production example asks for TLS to an external database. | chart `extras.yaml`, `_helpers.tpl`, `secret.yaml`, values | rendered |
| S37 | **Fixed.** `updateTrip`, `setTripCover`, `saveSceneSet`, `setTripSceneSet`, `acceptInvitation`, `approveInvitation` and `resendInvitation` refuse archived trips (archived trips take no new members; photos stay open for the memories); partner links stop working when their trip is archived, and last at most 30 days after their last activity. | `cloud/trips/updateTrip.ts`, `cloud/media/cover.ts`, `cloud/scenes/index.ts`, `cloud/invitations/invitations.ts`, `cloud/partners/partners.ts` | `archive.test.ts`, `partners.test.ts` |
| S38 | **Fixed.** `endAllSessions` deletes all of the caller's sessions; *Settings* has "Sign out on all devices" under "Sign out" (10 languages); the worker ends sessions older than `SESSION_MAX_DAYS` (30) however much they are used. | `cloud/users/sessions.ts`, `worker/jobs.ts`, `config.ts`, web `lib/auth/actions.ts`, `SettingsYou.tsx`, messages | `sessions.test.ts`; `check-i18n` |
| S39 | **Fixed.** Before Parse, the sign-in, invitation-preview and partner routes are limited per network (IPv6 by /64), in memory, so they hold when Redis is down; sign-in codes have an installation-wide hourly budget (`SIGN_IN_CODES_TOTAL_PER_HOUR`, 1000); the web app's Keycloak bridge forwards the visitor's address. | `http/parseGuards.ts`, `server.ts`, `cloud/users/signInCode.ts`, `config.ts`, web `lib/auth/parseBridge.ts` | `proxy.test.ts` |
| S41 | **Fixed.** A unique index on `(activity, tripMember)` keeps one pod per block; a join saves its row before counting its place, and gives the place back if the row went meanwhile; a join that loses a race answers with the member's current place. Since 2026-12-29 the changes in one free-time block also take turns: a place could still be taken away between its row and its count, and stay counted. | `cloud/pods/pods.ts`, `schema/index.ts` | `operations.test.ts` (parallel joins, three runs) |
| S42 | **Fixed.** Slot, seat and RSVP bookings run one at a time per activity or action in the process (write, then check); not being among the loaded rows counts as full; someone who already holds the place keeps it. With several server replicas the check is as before. | `cloud/actions/actions.ts`, `cloud/context.ts` (`keyedLock`) | `timeline.test.ts` (three people, one place) |
| S44 | **Fixed.** Another organizer's set that is not near the trip is listed without its place, distance or trip count; a set's maker can delete it even when other trips show it (they go back to their cover photo). | `cloud/scenes/index.ts`, shared `weather/scenes.ts`, web `WeatherScenesSettings.tsx` | `scenes.test.ts` |
| S45 | **Fixed (counts kept).** `facilityNeeds` writes a `private.read` audit entry. Counts are not hidden below a threshold: organizers need them to plan, and with consent they already see each member's needs through audited reads. | `cloud/facilities/index.ts` | `facilities.test.ts` |
| S46 | **Fixed.** A fallback's default value is taken only with the `default` fallback and up to 4 KB; the Trip guard stores the checked fields, not what was sent; an activity is refused above 256 KB of JSON. | shared `schemas/action.ts`, `cloud/trips/guards.ts`, `cloud/activities/activities.ts` | `organizerData.test.ts` |
| S47 | **Fixed.** Embedding, override and isolate controls are dropped from translatable text, display names (REST too) and chat; right-to-left marks and joiners stay; chat links render isolated left to right. | shared `schemas/common.ts`, `signIn.ts`, `chat.ts`, `cloud/users/guards.ts`, web `chat/parts.tsx` | shared `bidi.test.ts` |
| S49 | **Fixed.** A reminder's lease runs from the moment it is claimed; the video lease (4 h 15 min) is longer than ffmpeg's limit. | `worker/jobs.ts`, `worker/mediaJobs.ts` | `dayOf`, `memories`, `timeline` (traced; no race test) |
| S50 | **Fixed.** Claiming an upload counts claims atomically (only the first takes the file); each person may store `UPLOAD_DAILY_MB` (20 GB) in 24 hours; videos keep their duration cap and now a dimension cap (S25). | `cloud/files/files.ts`, `schema/files.ts`, `http/uploads.ts`, `config.ts` | `uploadLimits.test.ts` |
| S51 | **Fixed.** A failed email logs the SMTP code, response code and command, and the error text with addresses redacted; no subject. | `email/mailer.ts` | `mailer.test.ts` |
| S54 | **Fixed.** A translated chapter must keep English's imports, exports, `{…}` expressions and lowercase tags exactly, and its meta must be plain strings; Keycloak properties refuse line breaks, backslashes, markup English lacks, and must keep its placeholders. All 198 committed chapters and every catalogue pass. | `scripts/translate.ts`, `scripts/i18n/catalogues.mjs` | `check-i18n`; the chapter rules run over every chapter |
| S55 | **Fixed.** The Dockerfiles' base image, the chart's images and the local stack's are pinned by digest; Dependabot proposes updates for actions, Dockerfiles and compose (the chart's by hand). `apk add` stays unpinned (Trivy scans the result). | Dockerfiles, chart `values.yaml`, `infra/docker-compose.yml`, `.github/dependabot.yml` | `make helm-lint`, `docker compose config` |
| S56 | **Fixed.** `.env` files are ignored at any depth by Docker and git. | `.dockerignore`, `.gitignore` | `git check-ignore` |
| S57 | **Fixed.** In development the server answers only to localhost, IP addresses and names in `DEV_ALLOWED_HOSTS`. | `http/parseGuards.ts`, `server.ts`, `config.ts` | `proxy.test.ts` |
| S58 | **Fixed.** The seeds refuse any server but this machine unless `SEED_ALLOW_HOST` names it. | `scripts/local-only.ts`, `scripts/seed*.ts` | run by hand |
| S59 | **Fixed in the chart (optional).** With `secrets.mongodbBackupPassword` the bundled MongoDB gets a read-only backup user the dump signs in as (`backupDatabaseUri`, also usable for an external database); with `s3BackupAccessKey`/`SecretKey` SeaweedFS gets a read-and-list identity the media copy uses; backup containers have resources, scratch volumes size limits. The app's SeaweedFS identity keeps Admin (it creates the bucket). | chart `mongodb.yaml`, `secret.yaml`, `backup.yaml`, `values.yaml` | rendered; the key fallback run in the rclone image |
| S60 | **Fixed (header).** `/vendor/*` (the map's worker) is served with `Referrer-Policy: no-referrer`. Tiles and label fonts still come from OpenFreeMap unless `NEXT_PUBLIC_MAP_TILES_URL` and `NEXT_PUBLIC_MAP_GLYPHS_URL` point at your own (Q7, yours to decide). | web `next.config.ts`, `docs/deployment.md` | – |
| S61 | **Fixed.** Keycloak's origin is in the CSP only with `AUTH_KEYCLOAK=on`. | web `proxy.ts`, `lib/security/headers.ts` | `headers.test.ts` |

### Left for you

- **On a cluster** (nothing in the chart has run on one yet): the default-deny NetworkPolicy with egress (S36: sign-in, uploads, mail, LiveQuery, backups), the backup jobs with encryption, pruning and their labels (S33–S35), the split Ingress (S52), the Redis password (S62). Check that visitors' real addresses reach the server (`externalTrafficPolicy: Local` or PROXY protocol, S27).
- **Secrets to add before backups run:** `cryptPassword` and `cryptSalt` in the backup Secret (or `backup.target.encrypt: false`, not recommended); optionally the read-only backup credentials (S59). With `redis.enabled`, `secrets.redisPassword`. Keep the crypt secrets outside the cluster.
- **The backup bucket:** turn on versioning, and object lock where the store has it (S34).
- **S28:** confirm on a running build that `curl -sI <app>/en/trips/x.y` now has a Content-Security-Policy.
- **Decisions taken for you, to revisit if you disagree:** sessions end after 30 days (S38, `SESSION_MAX_DAYS`); a daily upload budget of 20 GB per person (S50); 1000 sign-in codes an hour for the installation (S39); archived trips take no new members, and partner links close with them (S37); a scene set's maker can delete it even when other trips show it (S44); facility counts are not hidden below a threshold (S45); the archive original uses the standard JPEG encoder instead of mozjpeg (S25).
- **Still open:** map tiles and label fonts come from OpenFreeMap until you serve your own (S60, Q7); SeaweedFS binds its internal ports to all interfaces inside its pod (the NetworkPolicy closes them); slot and RSVP capacity is exact on one server replica only (S42); the chart's images need updating by hand (Dependabot covers actions, Dockerfiles and compose).
- **Not run:** the full, e2e and guide-capture suites. *Settings* has a new "Sign out on all devices" line, so the guide's settings screenshots and the visual baselines may need a new capture.
- **Local stack:** recreate the compose containers to pick up the pinned images (`docker compose -f infra/docker-compose.yml up -d`).

