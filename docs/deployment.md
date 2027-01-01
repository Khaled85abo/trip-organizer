# Deployment

[← Index](README.md)

How Trip Organizer runs outside a developer's laptop: the images, the Helm chart, the Makefile, free services for the meantime, and how photos and videos are kept safe for decades. The decision is [ADR-0008](decisions/0008-hosting-kubernetes-helm.md).

## What runs

| Part | Image | State | Notes |
|---|---|---|---|
| Web app (Next.js) | `trip-organizer-web` | none | Built per environment: public settings (`NEXT_PUBLIC_*`) are inlined at build time. Health: `/api/health`. |
| Parse Server + LiveQuery | `trip-organizer-server` | none | REST, websockets, uploads (`/uploads`), signed media (`/media`), "Download all" (`/exports`). Health: `/healthz`, `/readyz`. More than one replica needs Redis. |
| Worker | same, `node dist/worker.js` | none | `WORKER_JOBS=core`: reminders, deadlines, trip statuses and archiving, purges. |
| Media worker | same, `node dist/worker.js` | none | `WORKER_JOBS=media`: video conversion (ffmpeg, CPU-heavy) and the 30-day integrity check. Optional: without it, the worker runs every job. |
| MongoDB 8 | `mongo:8.0` | **database** | Must be a replica set. Holds every record, including the keys and checksums of stored media. |
| Object storage | any S3, or SeaweedFS | **media** | Private bucket; browsers get presigned links. Without S3, files go to MongoDB GridFS (tests and tiny installs). |
| SMTP | any | none | Sign-in codes, invitations, notifications. |

Both images run as a non-root user on a read-only root filesystem; the chart mounts `/tmp` for video uploads (size it to the largest upload).

## The Makefile

`make` lists every target. The ones that matter:

| Target | What it does |
|---|---|
| `make install`, `make dev`, `make infra-up`, `make seed` | Local development, as in the [README](../README.md). |
| `make images` | Builds both images (`TAG`, `REGISTRY`; `WEB_PARSE_URL`, `WEB_LIVEQUERY_URL`, `WEB_FILES_ORIGIN`, `WEB_MAP_TILES_URL` for the web build). |
| `make push REGISTRY=… TAG=…` | Pushes them. |
| `make helm-lint` | Lints the chart with the local and production example values. |
| `make k8s-load` | Copies local images into a laptop cluster (Docker Desktop, kind, k3d). |
| `make k8s-up` | `helm upgrade --install` with `VALUES` (default: `values-local.yaml`) into `NAMESPACE`. Refuses a context that is not a laptop cluster unless `CONFIRM=<context>`. |
| `make k8s-forward` | Port-forwards the local cluster: web 3100, API 1338, media 8334, Mailpit 8026. |
| `make k8s-status`, `make k8s-logs COMPONENT=…` | Pods, services, volumes; one component's logs. |
| `make k8s-down`, `make k8s-purge` | Uninstall (volumes kept); delete the namespace and its data (asks first). |

### On a laptop cluster

```bash
make images        # both images, tagged :local, the web app pointing at 127.0.0.1
make k8s-load      # into Docker Desktop's (or kind's, k3d's) containerd
make k8s-up        # MongoDB, SeaweedFS, Mailpit, server, worker, web
make k8s-forward   # then open http://127.0.0.1:3100; codes arrive at http://127.0.0.1:8026
```

Verified on Docker Desktop's cluster (2026-12-05): sign-up with a code from the cluster's Mailpit, a new trip, the step gallery, a video uploaded, stripped, stored in SeaweedFS and played from a presigned link.

## Self-hosted on Kubernetes

Needs an ingress controller (the chart's annotations are for ingress-nginx), TLS (cert-manager or your own certificate), a storage class, and an image registry.

1. **Images:** `make images push REGISTRY=registry.example.org/trip-organizer TAG=0.1.0 WEB_PARSE_URL=https://api.trips.example.org/parse WEB_LIVEQUERY_URL=wss://api.trips.example.org/parse WEB_FILES_ORIGIN=https://files.trips.example.org`
2. **Secrets** (one Secret, named in `secrets.existingSecret`):

   | Key | Value |
   |---|---|
   | `parseMasterKey` | `openssl rand -base64 48` |
   | `authSecret` | `openssl rand -base64 48` |
   | `filesSigningSecret` | `openssl rand -base64 48` (signs media and export links) |
   | `smtpUrl` | `smtps://user:password@smtp.example.org:465` |
   | `databaseUri` | with an external MongoDB: a user with `readWrite` and `dbAdmin` on the app's database only, never a root user |
   | `mongodbRootPassword`, `mongodbPassword`, `mongodbReplicaSetKey` | with the bundled MongoDB, which runs with authentication: `openssl rand -hex 24` for each password (the application's goes into the connection string, so it must be URL-safe), `openssl rand -base64 756 \| tr -d '\n'` for the key |
   | `s3AccessKey`, `s3SecretKey` | the bucket's keys |
   | `seaweedfsS3Config` | with `storage.mode: seaweedfs`: SeaweedFS's identities JSON for the same keys (the chart writes it when it creates the Secret) |
   | `vapidPrivateKey` | with `config.push.publicKey`: the private half of the VAPID pair for phone notifications (below) |

3. **Values:** start from `values-production.example.yaml`: `urls`, `image`, the database, `storage`, `ingress`, `backup`, and `config.adminEmails`: the administrators who decide which organizers may start trips (required; Parse Server refuses to start without one).
4. **Install:** `make k8s-up VALUES=prod-values.yaml NAMESPACE=trip-organizer TAG=0.1.0 REGISTRY=… CONFIRM=<context>`.

Rules of thumb:
- **HTTPS everywhere.** Browsers give the Parse SDK `crypto.randomUUID` only in secure contexts (https or loopback): over plain http on any other address, nothing works.
- **Uploads:** the ingress must accept bodies as large as `config.videoMaxMb` on `/uploads`, and transfers that take long there and on `/exports` and `/media`. The chart does this with a second Ingress for those paths only (`ingress.largeTransfers`); everything else takes bodies of up to 1 MB with the controller's usual timeouts. LiveQuery's websockets stay open by themselves (Parse pings every 10 seconds).
- **Visitors' addresses:** `config.trustProxy` (default `loopback,uniquelocal`) tells Parse Server to believe the `X-Forwarded-For` of the ingress controller and the web pods. Without it every visitor has the ingress's address: per-address rate limits are shared by everyone and audit entries cannot tell visitors apart. Keep the ingress controller's `use-forwarded-headers` off (its default), so it replaces an address a visitor sends rather than passing it on. The ingress controller itself must see visitors' real addresses: set its Service to `externalTrafficPolicy: Local`, or enable the PROXY protocol on both the load balancer and the controller. With the default (`Cluster`), visitors arrive as node addresses, every visitor shares one rate-limit budget, and every visitor looks like a private address to `masterKeyIps`. Check after installing: the server's log line for a refused call (`Cloud function failed`) and the ingress access log should show your own public address. Configure the ingress's access log not to record `/invite/`, `/p/`, `/q/`, `/t/` and `/postcard/` paths: they hold link tokens.
- **Master key:** `config.masterKeyIps` lets the worker use the master key from its own pod. The default allows the private address ranges; narrow it to the cluster's pod range. The server also refuses the master key on anything that came through a proxy, in every form Parse accepts it (header, HTTP Basic auth, request body). The ingress does not strip it: the server does.
- **Scaling:** web scales freely (HPA available). More than one server replica needs `redis.enabled` and `secrets.redisPassword`. Workers can run twice safely (jobs claim work atomically) but one is enough. Slot and RSVP capacity is checked one booking at a time per server process; with several server replicas two bookings at once can still both take a last place.
- **`networkPolicy.enabled`** (on by default): every pod of the release is closed unless allowed. The ingress controller (matched by `networkPolicy.ingressController`) reaches web and server; web and the workers reach the server; the app's pods and the backup jobs reach MongoDB, SeaweedFS (its S3 port only), Redis and Mailpit; nothing else reaches anything. With `networkPolicy.egress.enabled` (default) pods may send only to DNS, those services and the outside except `blockedCidrs` (the cloud metadata range); where the database, bucket, mail and Keycloak are all outside the cluster, add the cluster's pod and service ranges there. It needs a CNI that enforces NetworkPolicy. **Check once on your cluster** that sign-in, uploads, mail and the nightly backups work with it.
- **Temporary space for uploads:** a video needs twice its size while it is checked. `server.tmpSize` (9Gi) holds two of the largest videos (`config.videoMaxMb`), and `server.uploadTmpBudgetMb` (keep it below tmpSize) is what uploads may use at once; one that would go over is refused with "try again". Each person may upload `UPLOAD_DAILY_MB` (20 GB) a day.
- **Backups:** the backup Secret holds `accessKey`, `secretKey`, `cryptPassword` and `cryptSalt`, the last two as `rclone obscure <secret>` prints them; keep them outside the cluster too, or the backups cannot be read. Give the backup bucket versioning (and object lock where the store has it). For read-only backups, set `secrets.mongodbBackupPassword` (a new bundled volume creates the user; on an existing one, in the MongoDB pod as root: `db.getSiblingDB('admin').createUser({ user: 'trip-organizer-backup', pwd: '<password>', roles: [{ role: 'read', db: 'trip-organizer' }] })`), or put a read-only `backupDatabaseUri` in the Secret for an external database; and `secrets.s3BackupAccessKey`/`s3BackupSecretKey` for the media copy. To restore: `rclone copy vault:database/<dump> .` with the same crypt settings, then `mongorestore --archive=<dump> --gzip`.
- **Map tiles:** by default browsers load the map's tiles and label fonts from OpenFreeMap, which then sees the area on screen. To keep that in house, serve OpenMapTiles-schema tiles and glyphs yourself and set `NEXT_PUBLIC_MAP_TILES_URL` and `NEXT_PUBLIC_MAP_GLYPHS_URL` at build time. The same settings open the service worker's own policy to those hosts, so it can keep the streets a member looked at for offline use ([offline plan](plans/offline.md), step 5): serve them over https, with CORS for the app's origin.
- **Public holidays** for the plan checker and *Good to know* come from Nager.Date (free, no key): set `HOLIDAYS_URL=https://date.nager.at/api/v3` on the server, or your own copy of its API. Unset, organizers see that holidays are not checked; only a country code and a year are sent ([plan](plans/day-companions.md#7-plan-checker-i6)).
- **Exchange rates** for *Good to know* are the European Central Bank's daily reference rates (free, no key): set `RATES_URL=https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml` on the server, or your own copy in the same form. The server asks twice a day at most and sends nothing about a trip. Unset, members type a rate themselves ([plan](plans/well-prepared.md#3-know-before-you-go-i3)).
- **Northern lights** tonight, for trips far enough north or south, come from the forecast of the planetary K index by NOAA’s Space Weather Prediction Center (free, no key): set `AURORA_URL=https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json` on the server, or your own copy in the same form. The server asks every three hours at most, for everyone at once, and sends nothing about a trip or a place. Unset, the app says nothing about them ([plan](plans/close-at-hand.md#7-northern-lights-i40)).
- **Stories of places** come from Wikipedia, Wikidata and Wikimedia Commons (free, no key): set `PLACE_STORIES=on` and `PLACE_STORIES_CONTACT` to a web address or email of whoever runs the installation. Wikimedia asks its clients for a contact and otherwise answers only 10 requests a minute, less than one story takes. The server needs to reach `*.wikipedia.org`, `www.wikidata.org`, `commons.wikimedia.org` and `upload.wikimedia.org`. Unset, organizers can still write their own words; only a step's position or the words an organizer searches for are sent ([plan](plans/shared-moments.md#2-place-stories-i27)).
- **Phone notifications** (Web Push, [plan](plans/web-push.md)): make a VAPID pair once with `npx web-push generate-vapid-keys`, put the public half in `config.push.publicKey`, the private half in `secrets.vapidPrivateKey`, and a real contact in `config.push.subject` (`mailto:ops@example.org` or an `https:` page; Apple refuses placeholders). The chart gives them to the server and the workers (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`); Parse Server refuses to start with half a pair or the development contact. Without a pair no push is sent and the app hides the phone switch. A new pair replaces every phone's subscription: each phone subscribes again with the new key the next time the app opens. Production refuses a malformed pair (a trailing newline, `=` padding, or halves that do not belong together). The server sends only to the browsers' own push services (Google, Mozilla, Apple, Microsoft) over https; `config.push.hosts` (`PUSH_HOSTS`) adds others. With `networkPolicy.egress`, the server and workers must reach the internet on 443. Development without a pair makes one and keeps it in MongoDB (`ServerKey`).
- **The worker sends notifications** (since 2026-12-26, [plan](plans/web-push.md#84-d14--sending-in-the-background)): emails and phone notifications are queued and a core worker (`WORKER_JOBS` `all` or `core`) sends them every 2 seconds, digests and the morning push once a minute. Without a running worker nobody hears anything but the bell. `NOTIFY_DELIVERY=inline` makes the server send them itself, for a single-process setup without the worker.
- **Seeding** works against this machine only; `SEED_ALLOW_HOST=<host>` allows a shared development server on purpose.
- **Upgrading a bundled MongoDB that ran without authentication** (before 2026-12-16): its volume has no users, and the image creates them only on an empty volume. Before upgrading, create them by hand: in the MongoDB pod, `mongosh` (no password needed yet) → `use admin` → `db.createUser({ user: 'root', pwd: '<mongodbRootPassword>', roles: ['root'] })` and `db.createUser({ user: 'trip-organizer', pwd: '<mongodbPassword>', roles: [{ role: 'readWrite', db: 'trip-organizer' }, { role: 'dbAdmin', db: 'trip-organizer' }] })`, then upgrade with the three new secrets.

## Media storage

Photos and videos are memories people may look for in twenty years. What the app does (see [06 · Architecture](06-architecture.md#photos-and-videos-for-the-long-term-2026-12-05)): full-quality originals in formats that will still open (JPEG; the video's own stream, with H.264 copies for playback), no location metadata, a SHA-256 per original, a check of every file every 30 days, and **Download all** so members keep their own copy.

What operations must add:
1. **A store you control.** SeaweedFS from the chart for a start; for production, SeaweedFS with replication (its own chart, several volume servers) or object storage RISE operates. Turn on **bucket versioning** where the store supports it, and object lock or retention if the controller requires it.
2. **A copy somewhere else.** `backup.media` copies the bucket every night to S3 at another site; files that changed or were deleted move to `media-history/<date>` there instead of disappearing.
3. **The database too.** The records hold every key and checksum: without them the media is a pile of anonymous files. `backup.database` dumps it nightly (kept 35 days, see [08](08-privacy-and-security.md#retention)).
4. **Restore drills** each quarter: restore a dump and a day of media into a test namespace and open an old trip.
5. **Watch** the `Stored media is missing or changed` log line and the `media_missing` audit entries.
6. **CORS for reading.** The app keeps a trip's tickets, cover and weather plates on the phone for use without a connection ([offline plan](plans/offline.md), step 4), so it fetches files from the browser as well as showing them. The bucket needs a CORS rule allowing `GET` (and `HEAD`) from the app's origin, exposing `Content-Type`. Without it, files still show online but are not kept. The development store (GridFS behind `/media`) already answers with CORS for `CORS_ORIGINS`.

Rough size: a trip of 30 people adding 100 photos each is about 15 GB of originals; a few minutes of video per person adds as much again.

## Free services in the meantime

Until the cluster is ready, free tiers can host what they fit. They suit a demo or a pilot without real health data; check each provider's current limits, terms (several free tiers exclude commercial or production use) and data-processing agreement first.

| Part | Where | How |
|---|---|---|
| Web app | **Vercel** | Import the repository, root directory `apps/web`; build command `cd ../.. && npm run themes:build && npm run build -w @trip-organizer/web`; environment: the `NEXT_PUBLIC_*` values (pointing at the API below), `AUTH_SECRET`, `PARSE_SERVER_URL` (the API's public URL). |
| Media | **Supabase Storage** (S3-compatible endpoint) or **Cloudflare R2** | `S3_ENDPOINT` (Supabase: `https://<project>.supabase.co/storage/v1/s3`), `S3_REGION`, `S3_BUCKET`, the S3 access keys; `NEXT_PUBLIC_FILES_ORIGIN` for the CSP. Free tiers are small (Supabase: about 1 GB and 50 MB per file, so set `VIDEO_MAX_MB=50`); R2's free tier is larger and has no egress fees. Check presigned-URL support before relying on a provider. |
| Database | **MongoDB Atlas** free cluster, EU region | `DATABASE_URI` from Atlas. Not Supabase's Postgres: the code uses MongoDB features that would need porting (see [ADR-0008](decisions/0008-hosting-kubernetes-helm.md#context)). |
| Parse Server + worker | a small always-on container host, or the cluster | The server image (`make server-image`), run twice: `node dist/index.js` and `node dist/worker.js`. Vercel and Supabase do not run long-lived processes with websockets and ffmpeg. |
| Email | any SMTP provider's free tier | `SMTP_URL`, `MAIL_FROM`. |

### Moving to self-hosted, media first

1. Install the chart with `storage.mode: seaweedfs` (or your object storage) and the API on the cluster.
2. Copy the media with the keys unchanged, so every record keeps working: `rclone copy supabase:<bucket> cluster:<bucket> --checksum`.
3. Point `S3_ENDPOINT` and `NEXT_PUBLIC_FILES_ORIGIN` at the new store; redeploy; check old photos open; then delete the free bucket.
4. Later: `mongodump` from Atlas and `mongorestore` into the cluster's MongoDB, then the web app.
