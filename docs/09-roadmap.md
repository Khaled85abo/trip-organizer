# 09 · Roadmap

[← Index](README.md)

The roadmap follows the principle **"thin, end-to-end, beautiful"**. Each phase ships something people can use on a real trip, and design quality is part of every phase's definition of done, not a final polish phase.

```mermaid
flowchart LR
    P0["Phase 0<br/>Docs & decisions"] --> P1["Phase 1<br/>Foundations"]
    P1 --> P2["Phase 2<br/>Core loop MVP"]
    P2 --> P3["Phase 3<br/>Delight & day-of"]
    P3 --> P4["Phase 4<br/>Advanced modules"]
    P4 --> P5["Phase 5<br/>Arabic & scale"]
```

Relative size: **S** = small, **M** = medium, **L** = large. Calendar dates are set once the team and capacity are known.

---

## Phase 0: Docs & decisions (S)

- This `docs/` folder.
- Resolve the [open questions](10-open-questions.md) and update the ADRs.

**Done when:** the open questions are answered or explicitly deferred, and ADRs 0004 and 0006 are Accepted or replaced.

---

## Phase 1: Foundations (M)

- npm workspaces monorepo: `apps/web`, `apps/server`, `packages/shared`.
- `infra/docker-compose.yml`: MongoDB, Keycloak (+Postgres) with a realm export, MinIO, Mailpit, Parse Dashboard.
- Parse Server with a defined schema (first classes: `_User`, `Trip`, `TripMember`, `TripMemberPrivate`), CLPs, and per-trip roles.
- **Keycloak → Parse login**: Auth.js, the custom auth adapter with JWKS verification, and session handling.
- next-intl with **en + sv**, plus a **pseudo-RTL locale**, `dir` handling, and a lint rule for logical properties.
- **Theme engine:** token types, CSS variable generation, Tailwind v4 mapping, and the **first two themes** (Archipelago + Winter Aurora, one light-first and one dark-first) including ambient effects.
- Motion primitives: spring presets, shared-element card → detail, the reduced-motion switch.
- Core components in Storybook with theme, mode, direction, and motion toolbars.
- CI: lint, typecheck, unit tests, a Cloud Code permission-test harness, Storybook visual tests, and a contrast test for themes.

**Done when:** a developer runs `docker compose up && npm run dev`, signs in with a seeded Keycloak user, sees an empty trip list in both themes and both languages and in pseudo-RTL, and CI is green.

---

## Phase 2: Core loop MVP (L), *current*

> Progress: see [PROGRESS.md](../PROGRESS.md).

The loop that solves the original three problems.

- **Trips:** the creation wizard (name, dates, theme picker with live preview, cover photo), the organizer timeline builder.
- **Invitations:** paste emails or import a CSV, themed invitation email, `/invite/[token]` landing page, accept flow, consent step.
- **Travel profile:** diet, the EU-14 allergens with severity, alcohol, accessibility, emergency contact. Reused across trips, with per-trip snapshots.
- **Modules:** Gathering point · Transport (basic, without a seat map) · **Meal** (menu, dish choice, allergen conflict warnings, deadline) · Ticketed/Spa (tickets, slots) · **Free time with pods** · Briefing · Custom block.
- **Journey view (core):** the vertical path with the focus line, snap scrolling, a focus card with **"Your part"** (choices, slot, pod), action badges, day markers, and the list view as an alternative. It ships in the two Phase 1 themes.
- **Actions:** `choose`, `acknowledge` (slide-to-confirm), `rsvp`, and `answer`, with deadlines, fallbacks, and reminders. They can be completed inline in the focus card.
- **Actions hub** with a progress ring and the first celebration.
- **Organizer completion dashboard** with nudges, plus CSV and PDF export.
- **Partners:** partner records, scoped links (presets), the **kitchen view** with printable sheet and change banner, and `menu:write` and `status:write`.
- Change log and "what's new since you last looked".
- Notifications: in-app and email (invites, deadline reminders, important changes). The worker with reminders and deadline locks.
- Emergency card.
- A seeded **demo trip** that uses every Phase 2 module.
- Playwright **golden path** E2E.

**Done when:** a real small trip (10–20 people) can be planned end to end. The organizer sends no logistics email outside the app. The restaurant receives correct counts and allergy flags through its link. Permission tests cover every sensitive class.

---

## Phase 3: Delight & day-of (L)

- The full **launch theme set** (Midsommar Meadow, Autumn Forest, Fjäll/Ski, Desert Oasis added), theme suggestions, and an accent colour from the cover photo.
- The **animated invitation** (envelope), the countdown, and the full set of signature moments (see [05 · Design system](05-design-system.md#signature-moments)).
- **Journey view, full experience:** themed paths for every theme, distance depth effects, auto-advance during the trip, the day scrubber, "leave in N min", and a weather chip.
- **Trip map** with the animated route and themed map styles.
- **PWA:** install prompt, offline caches (trip data, tickets, tiles), an offline write queue, and **Web Push**.
- **ICS calendar subscription.**
- Chat (trip, activity, and pod threads, plus organizer ↔ partner), polls, the who's-who directory, the photo wall, the documents vault, and activity feedback.
- Accessibility audit (WCAG 2.2 AA) and Lighthouse budgets enforced in CI.

**Done when:** members use the app as their only source of truth on the trip day, even with poor signal. Post-trip rating ≥ 4.5. The weekly-active target from the [vision](01-vision.md#success-metrics) is met on a pilot trip.

---

## Phase 4: Advanced modules (L)

- The **pairing engine**, with seat maps (Transport), table plans and place cards (Supper), and **rooming** with room reveals (Accommodation).
- Check-in headcounts (gathering and boarding), the buddy system.
- **Day-of control room:** schedule shift with ripple and partner auto-notification, broadcasts with read receipts, Plan B, surprise reveals.
- Modules: Workshop (Q&A, live polls), Guided tour, Team challenge, **Scavenger hunt**, **Quiz night**, Party (song requests), Departure & return.
- **Expenses** with Swish links and QR codes.
- **Templates** and the template gallery.
- **Trip Wrapped**, light gamification (opt-in).
- **School trip pack:** guardian roles and onboarding from a class list, `sign` actions (permission slips) with a tracker, `upload` actions, helper groups, roll call and the missing-person flow, care reminders for staff, a guardian channel with milestone messages, photo consent, safe defaults, and printable fallbacks (see [04 · School trips](04-features.md#school-trips-p4)).

**Done when:** a 40+ person company trip with a bus, a dinner table plan, and rooming runs without spreadsheets, and the organizer can shift the schedule live with partners notified automatically. **And** a school class trip runs with 100 % of permission slips collected digitally and a roll call at every transition.

---

## Phase 5: Arabic & scale (M–L)

- **Arabic** translations and full RTL QA, with Arabic-Indic digits as an option. Native-speaker review of the allergy and safety wording. *Translations, RTL QA and the Arabic guide built 2026-12-25 ([plan](plans/languages.md)); the digits option and the native-speaker review are still open.*
- More themes (Spring Bloom, City Nights, Travel Journal, Corporate with a logo).
- Apple and Google Wallet passes for tickets. Optional SMS for critical messages.
- AI assistant features, if approved (see [10 · Open questions](10-open-questions.md)).
- Follower links. *Built 2027-01-01 as [people at home](plans/people-at-home.md): each member's own journeys, not the trip.*
- Production deployment on Kubernetes, backups and restore drills, monitoring and alerting.
- **Security review / penetration test** and a DPO review of [08 · Privacy & security](08-privacy-and-security.md).

**Done when:** the app runs in production for external organizations, a full trip has been tested in Arabic by native speakers, and the security review findings are resolved.

---

## Cross-phase quality gates (every phase)

- Every new screen works in all available themes, light and dark, LTR and pseudo-RTL, and with reduced motion.
- No serious or critical axe violations. Contrast tests pass.
- Permission tests exist for every new class or Cloud function.
- i18n keys exist for every available language.
- Performance budgets hold on a mid-range Android device.
- Docs are updated whenever a decision changes, with a new ADR.

---

Next → [10 · Open questions](10-open-questions.md)
