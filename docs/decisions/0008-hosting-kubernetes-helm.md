# ADR-0008 · Self-hosted on Kubernetes with Helm and Make; free services only in the meantime

- **Status:** Proposed
- **Date:** 2026-12-05
- **Answers in part:** [Q5](../10-open-questions.md#q5--hosting-target-and-domain) (hosting) and [Q15](../10-open-questions.md#q15--object-storage) (object storage)

## Context
The trip admin asked for deployment managed with **Kubernetes, Helm and Make**, using free services such as Vercel and Supabase for now and hosting everything ourselves later, **media storage first**: photos and videos of people are personal data, they are kept for decades, and they take most of the space.

The app has five moving parts: the Next.js web app (stateless), Parse Server with LiveQuery (a long-running process with websockets and ffmpeg), the background worker, MongoDB, and S3-compatible object storage. The code relies on MongoDB-specific features: atomic `findOneAndUpdate` claims in the worker (reminders, video conversion), TTL indexes (help requests, shared locations, sign-in codes, route cache), unique indexes created with the MongoDB driver, GridFS as the fallback file store, and tests on an in-memory MongoDB.

## Decision
- **One chart, `infra/helm/trip-organizer`**, deploys the whole app: web, server, worker and a separate media worker (video conversion, integrity checks), and optionally the data services for a self-hosted install: a single-node MongoDB replica set, **SeaweedFS** for media (S3-compatible, Apache-2.0), Redis for LiveQuery with several server replicas, and Mailpit for test clusters. Nightly backups (database dump, media copy keeping every changed or deleted file in a dated folder) go to S3 at another site. `values-local.yaml` runs it on a laptop cluster; `values-production.example.yaml` shows production.
- **The Makefile** is the entry point for development, images and the cluster (`make images`, `make k8s-load`, `make k8s-up`, `make k8s-forward`, …). `make k8s-up` deploys without asking only to laptop clusters.
- **Two images**: the server image (Parse Server, LiveQuery, worker, ffmpeg) is the same for every environment; the web image is built per environment because Next.js inlines public settings at build time.
- **Until we self-host**, free services may host the parts they fit:
  - **Web on Vercel** (the Next.js app only).
  - **Media on Supabase Storage** (its S3-compatible endpoint), or Cloudflare R2: both work with the S3 store unchanged.
  - **Database on MongoDB Atlas** (free M0, EU region), **not Supabase's Postgres**: Parse can run on Postgres, but this code's MongoDB features (above) would need porting first.
  - **Parse Server and the worker** need a long-running container; neither Vercel nor Supabase runs one. They go on a small container host or straight onto the cluster.
- **Self-hosting order:** media storage first (SeaweedFS or object storage RISE already operates), then the API and worker, then the database, then the web app.

## Consequences
- ➕ The same images and chart run on a laptop, a test cluster and production; moving from free services is a change of values, not of code.
- ➕ Media can leave third parties first, as asked, while the rest of the stack still runs elsewhere.
- ➕ Media durability is designed in: originals, checksums, a 30-day integrity check, versioned off-site copies, exports members can keep.
- ➖ Free tiers have limits that matter here: small storage, file size caps that rule out longer videos, sleeping containers, and terms that may not allow production use or meet a data-processing agreement. They suit a pilot, not real trips with health data.
- ➖ Running MongoDB and SeaweedFS ourselves means owning their backups, upgrades and monitoring. The bundled single-node versions are for small installs; production should use an operator or a managed service.
- ➖ The app must be served over **HTTPS** (or loopback): browsers only give the Parse SDK `crypto.randomUUID` in secure contexts.

## Alternatives considered
- **Everything on Supabase** (Postgres, Storage, Auth, Realtime): a good platform, but it replaces Parse (already weighed in [ADR-0002](0002-parse-keycloak.md)); Postgres for Parse alone needs the MongoDB features ported.
- **Plain manifests or Kustomize** instead of Helm: fewer moving parts, but no templating for the optional data services and per-environment values the admin asked for.
- **MinIO** for self-hosted media: its community images are discontinued ([Q15](../10-open-questions.md#q15--object-storage)); SeaweedFS is maintained and Apache-2.0. Garage (AGPL) is another option.

[← Index](../README.md)
