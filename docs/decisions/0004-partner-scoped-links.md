# ADR-0004 · Partners use scoped links, not accounts

- **Status:** Proposed
- **Date:** 2026-12-04

## Context
Third parties (restaurants, bus companies, spas, hotels, guides) need group information and want to contribute (menus, status updates, tickets) without going through the organizer. They work with many groups and won't create accounts for each one. They may open the link on a shared kitchen tablet.

## Decision
- An organizer creates a **partner link** for one or more activities with a set of **scopes** (see [02 · Roles](../02-roles-and-permissions.md#partner-scopes)), an **expiry** (default 7 days after the last linked activity), and an optional **PIN**.
- The token is 256-bit random and **stored only as a hash**. It is revocable and regenerable.
- Partners access data only through the Cloud functions `partnerView` and `partnerAction`, which return **server-built projections** containing only the fields the scopes allow. Names are excluded unless `names:read` is granted.
- Every view and write is written to the `AuditLog`.

## Consequences
- ➕ No friction for partners. The organizer stops being the switchboard.
- ➕ Least-privilege access by construction. Partners never touch Parse classes.
- ➖ Anyone holding the link can view it. This is mitigated by anonymization by default, expiry, an optional PIN, rate limits, audit logs, and `Referrer-Policy: no-referrer`.
- ➖ Partners who work with us repeatedly don't get a cross-trip dashboard. An optional partner account can be added later without changing this model.

## Alternatives considered
- **Keycloak accounts for partners:** stronger identity, but much higher friction and account sprawl.
- **Email the data (PDF or CSV):** no live updates, and it leaves copies of health data in inboxes.

[← Index](../README.md)
