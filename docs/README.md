# Trip Organizer: Documentation

> **Status:** Phase 1, foundations. Progress is tracked in [PROGRESS.md](../PROGRESS.md).
> **Working name:** "Trip Organizer" (final name is an [open question](10-open-questions.md)).

A mobile-first app that keeps a group trip in **one living place**: the plan, everyone's needs and choices, and the third parties who serve the group. It is designed so people *want* to open it.

## Reading order

| # | Document | What it answers |
|---|---|---|
| 01 | [Vision](01-vision.md) | Why we build this, for whom, and how we know it works |
| 02 | [Roles & permissions](02-roles-and-permissions.md) | Who can see and do what: organizer, helper, member, guardian, partner |
| 03 | [Activity modules](03-activity-modules.md) | The building blocks of a trip timeline (gathering, transport, meal, …) |
| 04 | [Features](04-features.md) | Everything that spans the whole trip: Journey view, actions hub, notifications, school trips, … |
| 05 | [Design system](05-design-system.md) | Per-trip themes, motion, accessibility, RTL |
| 06 | [Architecture](06-architecture.md) | Next.js + Parse Server + Keycloak; login, invite, and partner flows |
| 07 | [Data model](07-data-model.md) | Parse classes, fields, and access control |
| 08 | [Privacy & security](08-privacy-and-security.md) | GDPR (allergies are health data), consent, retention, hardening |
| 09 | [Roadmap](09-roadmap.md) | Phases and their definition of done |
| 10 | [Open questions](10-open-questions.md) | Decisions we still need |
| 11 | [Feature ideas](11-feature-ideas.md) | What could come next: 35 ideas to choose from by number, none decided yet |
| – | [Deployment](deployment.md) | Images, the Helm chart and Makefile, free services for now, keeping media for decades |

### Decision records (ADRs)

Short records of *why* we chose something. New decisions get a new numbered file. A replaced decision is marked **Superseded**, never deleted.

| ADR | Decision | Status |
|---|---|---|
| [0001](decisions/0001-nextjs-react.md) | React + Next.js for the web app | Accepted |
| [0002](decisions/0002-parse-keycloak.md) | Self-hosted Parse Server + Keycloak as backend and identity | Accepted |
| [0003](decisions/0003-per-trip-themes.md) | Organizer chooses a visual theme per trip | Accepted |
| [0004](decisions/0004-partner-scoped-links.md) | Partners use scoped links, not accounts | Proposed |
| [0005](decisions/0005-rtl-from-day-one.md) | RTL (Arabic) support built in from day one | Accepted |
| [0006](decisions/0006-mongodb-for-parse.md) | MongoDB as Parse Server's database | Proposed |
| [0007](decisions/0007-email-code-sign-in.md) | Members sign in with a code sent by email | Accepted |
| [0008](decisions/0008-hosting-kubernetes-helm.md) | Self-hosted on Kubernetes with Helm and Make; free services only in the meantime | Proposed |

### Developer tools

Tools for working on the app. None of them ships with the product.

| Tool | Documents |
|---|---|
| Parse Dashboard (http://localhost:4040): browse and debug the local database | [Reference](tools/parse-dashboard.md) · [Handbook](tools/parse-dashboard-handbook.md) |

## Glossary

| Term | Meaning |
|---|---|
| **Trip** | One event with dates, members, a theme, and a timeline. |
| **Timeline / itinerary** | The ordered list of activities in a trip, grouped by day. |
| **Activity (block)** | One item on the timeline, such as "Lunch at Sjökrogen". It has a *module type*. |
| **Module** | A kind of activity (Gathering, Transport, Meal, …) with its own settings, member view, and optional partner view. |
| **Organizer** | A person who plans the trip. The owner, plus any co-organizers. |
| **Member** | A trip participant. |
| **Dependent** | A participant without their own login, managed by a guardian, such as a child, a younger student, or a partner without email. |
| **Guardian** | A person who acts for a dependent or minor: fills in their profile, gives consent, and signs permission slips. Often not travelling (parents on a school trip). |
| **Helper** | A chaperone responsible for an assigned group: sees that group's needs and does its check-ins. |
| **Journey view** | The member's main trip view: a vertical path with future points above and past points below a fixed **focus line**. The point on the line is highlighted and shows the member's own details and actions. |
| **Action** | Something a point asks of a member: choose, acknowledge, RSVP, answer, upload, or sign. It can be required, has a deadline, and can be completed inline in the Journey view. |
| **Partner** | A third party serving the group (restaurant, bus company, spa, hotel, guide). Partners use a scoped link, not an account. |
| **Travel profile** | A member's reusable info: diet, allergies, alcohol preference, accessibility needs, emergency contact. |
| **Choice** | A member's selection within an activity: a dish, a seat, a time slot, a pod. Completing a `choose` action saves a choice. |
| **Pod** | A small self-organized group within free time ("Bird watching at 14:00, 4 spots"). |
| **Theme** | The visual package for a trip: colours, fonts, ambient animation, map style, celebration effects. |
| **Day-of mode** | The organizer's live control room while the trip is running. |

## Conventions

- Docs are written in English. The product ships in English, Swedish, Arabic, Finnish, Persian, French, German, Turkish, Spanish and Russian ([languages plan](plans/languages.md)).
- Diagrams use [Mermaid](https://mermaid.js.org/) and render in GitHub and in VS Code's Markdown preview.
- "MUST / SHOULD / MAY" follow RFC 2119 meaning where they appear.
