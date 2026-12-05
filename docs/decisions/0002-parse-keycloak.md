# ADR-0002 · Self-hosted Parse Server + Keycloak

- **Status:** Accepted; amended by [ADR-0007](0007-email-code-sign-in.md): members sign in with an emailed code, Keycloak is kept behind `AUTH_KEYCLOAK=on`
- **Date:** 2026-12-04

## Context
The app needs a database with fine-grained access control for three very different roles, realtime updates (pods filling up, seat maps, headcounts), file storage (tickets, photos), scheduled jobs (reminders, retention purges), and email-based onboarding. The team already operates **Parse** and **Keycloak** for the Huge webportal, and EU or self-hosting is preferred because of health-related data.

## Decision
- **Parse Server** for data, Cloud Code (business rules and triggers), **LiveQuery** (realtime), and files (S3 adapter → MinIO).
- **Keycloak** for identity: a dedicated realm, OIDC with PKCE, passkeys, and an optional magic link.
- A **custom Parse auth adapter** turns a verified Keycloak JWT (JWKS) into a Parse session, following the verification approach of Huge's `server/src/authMiddleware.js`.
- Partners do not use Keycloak (see [ADR-0004](0004-partner-scoped-links.md)).

## Consequences
- ➕ Reuses existing operational know-how and infrastructure, with self-hosting and data in the EU.
- ➕ Parse provides ACLs, roles, CLPs, LiveQuery, files, and Cloud triggers out of the box.
- ➕ Keycloak provides passkeys, MFA policies, identity brokering, and admin tooling.
- ➖ Parse ACLs work per object, not per field, so sensitive fields need separate classes (see [07 · Data model](../07-data-model.md)).
- ➖ Wiring Keycloak and Parse together is our code to maintain (adapter, session revocation on logout).
- ➖ Scheduled jobs need our own worker. Parse has no built-in scheduler.

## Alternatives considered
- **Supabase** (Postgres + Auth + RLS + Realtime): an excellent fit technically, but a new stack for the team and outside existing RISE operations.
- **Firebase:** fast to build on, but Google-hosted, which complicates health-data hosting requirements.
- **Custom Node API + Postgres:** maximum control, but realtime, files, and permissions would all have to be built.

[← Index](../README.md)
