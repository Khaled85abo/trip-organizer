# 10 · Open questions

[← Index](README.md)

Decisions still needed. Each has a recommendation so it can be answered quickly. When one is answered, record the answer here, and if it changes architecture, add or update an ADR in [`decisions/`](README.md#decision-records-adrs).

| # | Question | Needed before | Status |
|---|---|---|---|
| Q1 | Product name | Phase 2 (emails, invitations) | Open |
| Q2 | Primary audience | Phase 1 | Open |
| Q3 | MongoDB or Postgres for Parse | Phase 1 | Open (proposal: MongoDB) |
| Q4 | Keycloak instance and passwordless method | Phase 1 | Decided: email codes ([ADR-0007](decisions/0007-email-code-sign-in.md)) |
| Q5 | Hosting target and domain | Phase 1 (CI/CD), Phase 5 (production) | Proposed: Kubernetes with Helm ([ADR-0008](decisions/0008-hosting-kubernetes-helm.md)); domain open |
| Q6 | CI platform | Phase 1 | Open |
| Q7 | Map tiles and geocoding provider | Phase 2 | Open (proposal: Protomaps) |
| Q8 | Partner-link PIN default | Phase 2 | Open |
| Q9 | Retention defaults | Phase 2 | Open (proposal: 30 days) |
| Q10 | Illustration and animation assets | Phase 1 | Open |
| Q11 | Swish integration depth | Phase 4 | Open (proposal: links/QR only) |
| Q12 | AI assistant features | Phase 5 | Open |
| Q13 | Journey view orientation | Phase 2 | Open (proposal below) |
| Q14 | Student accounts on school trips | Phase 4 | Open |
| Q15 | Object storage now that MinIO community images are discontinued | Phase 2 (uploads) | Proposed: SeaweedFS in the chart, or RISE's object storage ([ADR-0008](decisions/0008-hosting-kubernetes-helm.md)) |

---

### Q1 · Product name
"Trip Organizer" is a working name. A name sets the tone of invitations and emails, so we need one before Phase 2.
**Ideas:** *Karavan* (caravan: group travel; the word is recognizable in Swedish, English, and Arabic), *Samla* (Swedish "gather"), *Färd* (Swedish "journey"), *Wayfare*.
**Next step:** check trademarks and domains for the shortlist.

### Q2 · Primary audience and pilot
Three audiences are now in scope: **company events** (kick-offs, offsites), **school trips** (class trips, camps, study visits), and **private groups** (friends, families, weddings). Which one do we pilot first?
**Why it matters:** it decides template priorities, which phase gets the [School trip pack](04-features.md#school-trips-p4), whether a Corporate theme with a logo ships early, whether organizations need SSO and shared templates, and whether there is billing.
**Recommendation:** design for all three, and **pilot with company events**. They have an organizer with real pain, repeat usage, and clear partners, and their data is less sensitive than children's. School trips follow in Phase 4, after the guardian and consent features are in place. If a school pilot is more important, the School trip pack can move up to Phase 3.

### Q3 · MongoDB or Postgres for Parse
**Recommendation: MongoDB** ([ADR-0006](decisions/0006-mongodb-for-parse.md)). It is Parse's primary and most-tested database, it handles flexible module config objects naturally, and LiveQuery and the job queue work with it out of the box.
**Question for you:** what database does the Huge webportal's Parse use, and does RISE ops prefer one? Matching existing operations may outweigh the technical preference.

### Q4 · Keycloak instance and passwordless method
- Use an **existing RISE Keycloak** with a new realm, or a **dedicated instance**?
- Which passwordless methods for members: **passkeys only** (built into Keycloak), passkeys plus an **email magic link** (needs an open-source Keycloak extension), or social login (Google, Microsoft, Apple)?
**Recommendation:** a dedicated realm, and passkeys plus a magic link. Many members join one trip, and a password is the biggest drop-off point. Social login can be added later.
**Decided (2026-12-05):** members sign in with a 6-digit code sent by email, handled by Parse, with no Keycloak page in between ([ADR-0007](decisions/0007-email-code-sign-in.md)). Keycloak stays in the repository, off unless `AUTH_KEYCLOAK=on`; which instance to use is open again only if it is turned back on.

### Q5 · Hosting target and domain
Production on RISE's Kubernetes cluster (like the Huge services) or elsewhere? Which domain?
**Recommendation:** RISE Kubernetes, if policy allows a service used by external participants. It keeps data in the EU and on infrastructure the team already runs.

### Q6 · CI platform
GitHub Actions or RISE's GitLab CI? Docker image registry?

### Q7 · Map tiles and geocoding
- **Self-hosted Protomaps** (one PMTiles file on MinIO): no per-request costs and no third party sees users' map views, but the extract must be built and updated.
- **MapTiler** (hosted): quickest start and beautiful base styles, but it needs an API key and has usage limits.
**Recommendation:** start with MapTiler in Phase 2 for speed, then move to self-hosted Protomaps before external launch. Geocoding with Photon.
*Weather, answered 2026-12-11:* Open-Meteo for the forecast, recorded days and typical weather, behind an adapter so SMHI can be added ([ADR-0009](decisions/0009-weather-open-meteo.md)). Its free API is for non-commercial use; a commercial pilot needs its paid plan or a self-hosted copy.

### Q8 · Partner-link PIN default
Should partner links require a PIN by default?
**Recommendation:** PIN **off** by default, because data is anonymized and friction for restaurants matters. The PIN turns **on automatically** when `names:read` is granted.

### Q9 · Retention defaults
Health snapshots purged **30 days** after the trip ends. *Update 2026-12-05 (trip admin's request):* trips are archived **14 days** after they end and are **never deleted automatically**; photos and videos are kept for as long as the trip exists. Controllers and their DPOs should confirm this for personal data other than health data (names, photos, choices), and decide whether a trip deletion on request is needed. Organizers can change the snapshot purge from 0 to 90 days. Are these acceptable to the intended controllers and their DPOs?

### Q10 · Illustration and animation assets
Design is the top priority, so the themes need custom illustrations (module icons, empty states, the envelope, the room door, celebrations).
**Options:** commission an illustrator for a consistent set per theme, start with open-license assets and replace them later, or generate drafts and have a designer finish them.
**Recommendation:** commission the **module icon set and the invitation envelope** early (Phase 1–2), as they are the most visible, and use open-license assets elsewhere until Phase 3.

### Q11 · Swish integration depth
- **Swish links and QR codes** with a prefilled amount and message. No agreement is needed, and the organizer marks payments as received.
- **Swish Commerce API.** Payment confirmation is automatic, but it needs a business agreement and certificates.
**Recommendation:** links and QR codes only.

### Q12 · AI assistant features
Include AI features in Phase 5 (draft an itinerary, kitchen brief summaries, translation, nearby suggestions)?
**If yes:** which provider, and the rule that **health data is never sent** unless an organizer explicitly enables it under a data processing agreement.

### Q13 · Journey view orientation
The brief: *"a horizontal line where the next point is above and the previous point is below; when the user scrolls, the next point is highlighted and information is displayed."* The proposal in [04 · Journey view](04-features.md#journey-view-p2--p3):
- The trip is a **vertical path**. A fixed **horizontal focus line** crosses the screen, **future points are above it and past points below**, and the trip climbs upward.
- Scrolling moves points through the line. The point **on the line** is highlighted and expands to show the member's own details (for example "You chose: Baked cod") and any action to take.

**To confirm:** is this the intended picture? Or should the path itself run **horizontally** (swiping left and right along the trip), with the info card above the line for the next point and below it for the previous one? Both can be built on the same components, but the gestures and the themed path art differ.

### Q14 · Student accounts on school trips
Do students get their own login, or are they **dependents** managed by guardians and teachers?
**Recommendation:** configurable per trip. Students aged **13 and over** may have their own login (for the Journey view, choices, and pods), while guardians still own consent, care notes, and permission slips. Younger students are dependents and use a printed itinerary or a shared class view. The school decides, together with its DPO.

### Q15 · Object storage
The architecture names **MinIO** for files. In 2025 MinIO stopped publishing community Docker images, and the official `minio/minio` image is no longer available on Docker Hub or Quay (found while building Phase 1).
**For now:** local development uses `pgsty/minio`, a community rebuild of the same server. The app only talks to it through the Parse S3 adapter, so any S3-compatible store works without code changes.
**Options for production:** a supported MinIO build (commercial, or a maintained rebuild), another self-hosted S3-compatible store (SeaweedFS, Garage, RustFS), or object storage RISE already operates.
**Recommendation:** use whatever S3-compatible storage RISE operations already runs. Otherwise SeaweedFS, which is mature and Apache-2.0. Decide before Phase 2 enables uploads.

### Smaller questions to confirm
- Should members see each other's dietary needs (for example to share dishes)? **Proposal: no**, only organizers and partners.
- Which two themes come first in Phase 1? **Proposal:** Archipelago (light-first) + Winter Aurora (dark-first), to exercise both ends of the token system.
- Should followers (family at home) be in scope at all? **Yes**, asked for by the user on 2027-01-01 and built as [people at home](plans/people-at-home.md).

---

[← Index](README.md) · Next → [11 · Feature ideas](11-feature-ideas.md)
