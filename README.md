# Trip Organizer *(working name)*

One living place for a group trip: company events, school trips, and private getaways. The **organizer** builds the plan from activity blocks (gathering point, transport, lunch, spa, free time, supper, …). **Members** follow the trip on a scrolling **journey path** that puts the next stop in focus and reminds them of their own choices. They add their allergies and preferences once, and take the actions a stop asks for, such as choosing a dish or acknowledging something. **Partners**, such as the restaurant or the bus company, see exactly what they need and contribute directly, without the organizer as a switchboard. Every trip gets its own visual theme, and the app is designed so people open it just to enjoy it.

**Status:** Phase 2, the core loop: built and verified locally (see the progress tracker for what is assumed and what is left). Progress is tracked in **[PROGRESS.md](PROGRESS.md)**; the plan lives in **[docs/](docs/README.md)**.

| Stack | |
|---|---|
| Web | React + Next.js (PWA), Tailwind v4, Motion |
| Backend | Parse Server (Cloud Code, LiveQuery) on MongoDB |
| Identity | Keycloak |
| Languages | English, Swedish, Arabic and Persian (RTL), Finnish, French, German, Turkish, Spanish, Russian; more from one table ([plan](docs/plans/languages.md)) |

## Getting started

Needs Node.js 24 or 26 and Docker.

```bash
npm install
npm run infra:up    # MongoDB, Keycloak (+Postgres), MinIO, Mailpit, Parse Dashboard
npm run dev         # Parse Server + LiveQuery on :1337, the worker, Next.js on :3000
npm run seed        # optional, in another terminal: a demo trip using every module
```

The seed signs the test users in through Keycloak, builds a three-day archipelago trip (gathering point, boat, safety briefing, lunch with a menu, free time with pods, spa slots, dinner, workshop), onboards eight members with profiles, consent and choices, and prints the restaurant's partner link. Run it again for another demo trip.

Open http://localhost:3000 and sign in with the **Development sign-in** panel under the address field: one tap for the seeded `organizer@example.test`, `member1@example.test` or `member2@example.test`, or any address you type, without a code. It exists only in development and only for this computer ([details](docs/06-architecture.md#development-sign-in)). To try the real flow, ask for a code: it lands in Mailpit.

With `AUTH_KEYCLOAK=on`, the seeded Keycloak users sign in with passwords: `organizer@example.test` / `organizer`, `member1@example.test` … `member12@example.test` / `member`.

No `.env` is needed for local development; [.env.example](.env.example) lists every setting and its default.

| Service | URL |
|---|---|
| Web app | http://localhost:3000 |
| Theme gallery (development only) | http://localhost:3000/en/dev/themes |
| Parse Server | http://localhost:1337/parse |
| Parse Dashboard (`admin` / `admin`, development only: [reference](docs/tools/parse-dashboard.md), [handbook](docs/tools/parse-dashboard-handbook.md)) | http://localhost:4040 |
| Keycloak admin (`admin` / `admin`) | http://localhost:8080 |
| Mailpit | http://localhost:8025 |
| Storybook (`npm run storybook`; the icon library is under *Design system / Icon library*) | http://localhost:6006 |

The preferences menu (palette icon) switches language (every shipped language, plus pseudo-RTL in development), colour mode and motion, and in development previews the app in each trip theme.

## Deployment

`make` lists the targets: images (`make images`), the Helm chart in `infra/helm/trip-organizer` (`make helm-lint`, `make k8s-up`), and a laptop cluster (`make k8s-load k8s-up k8s-forward`). See **[docs/deployment.md](docs/deployment.md)**, including free services for the meantime and how photos and videos are kept.

## Checks

| Command | What it runs |
|---|---|
| `npm run lint` | ESLint (with the logical-properties rule for RTL), the logical-CSS check, and the i18n key check |
| `npm run typecheck` | TypeScript in every workspace |
| `npm test` | Unit tests: theme contrast gate, colour maths, schemas, module configs, allergen conflicts, open actions, Journey points, CSP, components |
| `npm run test:permissions` | Cloud Code permission tests against a real Parse Server and in-memory MongoDB: every class, invitations, partner projections, deadlines, the worker jobs |
| `npm run storybook:build && npm run test:visual` | Every story in every theme × light/dark × LTR/RTL: screenshots and axe |
| `npm run test:e2e` | Playwright against the running stack: sign-in, languages, pseudo-RTL, themes, live updates, and the golden path (organizer plans a lunch, a member chooses, the restaurant sees the count and the allergy flag) |

`npm run infra:reset` wipes the local databases and re-imports the Keycloak realm.
