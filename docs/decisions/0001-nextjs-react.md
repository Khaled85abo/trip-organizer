# ADR-0001 · React + Next.js for the web app

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
Design and motion are the top product priority ("people open it to enjoy the animations"). The app must be a mobile-first, installable PWA, render public pages (invitations, partner views) quickly, and support RTL. The team also knows Vue 3 and Quasar from the Huge webportal.

## Decision
Build the web app with **React and Next.js (App Router, TypeScript)**.

## Consequences
- ➕ The strongest ecosystem for rich UI motion (Motion, Lottie/Rive, View Transitions integrations), accessible primitives (Radix), and mobile sheets (vaul).
- ➕ Server rendering for `/invite/[token]` and `/p/[token]`, so first impressions are fast, plus themed Open Graph images.
- ➕ Mature i18n (next-intl) and PWA tooling (Serwist).
- ➖ A different framework from the Huge webportal (Vue + Quasar), so less code reuse and a learning curve for Vue-first developers.
- ➖ Most app screens are client-rendered (Parse SDK + LiveQuery), so we use only part of Next.js's server features.

## Alternatives considered
- **Vue 3 + Nuxt:** matches existing team knowledge. Motion for Vue and GSAP are good, but the animation and component ecosystem is smaller.
- **React Native / Expo:** native feel, but app-store friction for one-off trip members and partners. A PWA covers the needs, and Expo can be reconsidered later.

[← Index](../README.md)
