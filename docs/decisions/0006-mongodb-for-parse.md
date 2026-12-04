# ADR-0006 · MongoDB as Parse Server's database

- **Status:** Proposed (see [Q3](../10-open-questions.md#q3--mongodb-or-postgres-for-parse))
- **Date:** 2026-12-04

## Context
Parse Server supports MongoDB and PostgreSQL. Module configuration (`Activity.config`, `Choice.value`) is flexible, nested JSON validated by zod. We also need a job queue for the worker.

## Decision
Use **MongoDB** (replica set) as Parse's database.

## Consequences
- ➕ MongoDB is Parse's primary, most widely used, and best-tested adapter.
- ➕ Nested module config maps naturally to documents.
- ➕ A MongoDB-backed job queue (Agenda or equivalent) needs no extra infrastructure.
- ➕ A replica set enables transactions and change streams.
- ➖ Keycloak still needs Postgres, so we run two database engines.
- ➖ Reporting and analytics are less convenient than SQL. Exports or a reporting replica can address this later.

## Alternatives considered
- **PostgreSQL:** one database engine for Keycloak and Parse, and SQL for reporting, but Parse's Postgres adapter is less widely used. Choose this if RISE operations strongly prefer Postgres.

[← Index](../README.md)
