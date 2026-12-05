# Parse Dashboard

> **Development only.** The page at http://localhost:4040 is Parse Dashboard, a third-party admin tool from the Parse project. It is not part of the product: organizers, members and partners never see it, and nothing deploys it.
> For step-by-step tasks, see the **[handbook](parse-dashboard-handbook.md)**.

## In short

Parse Dashboard is the Parse project's open-source web UI for a Parse Server's data. We run version 10.0.0 in Docker as part of `npm run infra:up`. It connects to our local Parse Server with the **master key**. That means it sees every row in every class and can change any of them, past every permission rule the app relies on.

Use it to **look**: check what the seed created, follow a trip's data, find out why something does or doesn't appear, and read Parse's error log. **Change data through the app**, not here.

| | |
|---|---|
| URL | http://localhost:4040 |
| Sign-in | `admin` / `admin` (the dashboard's own login; not a Parse or Keycloak user) |
| Talks to | Parse Server at http://localhost:1337/parse, started by `npm run dev` |
| Defined in | [infra/docker-compose.yml](../../infra/docker-compose.yml), service `parse-dashboard` |
| Image | `parseplatform/parse-dashboard:10.0.0` |
| Upstream docs | https://github.com/parse-community/parse-dashboard |

## How it is wired

```mermaid
flowchart LR
  B["Your browser"] -- "1 · sign in admin/admin" --> D["parse-dashboard container<br/>localhost:4040"]
  D -- "2 · the dashboard UI<br/>and the app settings, master key included" --> B
  B -- "3 · every data request,<br/>sent with the master key" --> P["Parse Server<br/>localhost:1337/parse<br/>(npm run dev)"]
  P --> M[("MongoDB<br/>localhost:27017")]
  P -- "writes" --> L["apps/server/logs/"]
```

The container only serves the UI and checks the dashboard password. **Data requests go from your browser straight to Parse Server on your machine.** Three things follow from that:

- `PARSE_DASHBOARD_SERVER_URL` is `http://localhost:1337/parse`, the address as your browser sees it, not as the container sees it.
- Parse Server allows browser calls from `http://localhost:4040` (`CORS_ORIGINS` in [config.ts](../../apps/server/src/config.ts)). Remove that origin and the dashboard stops working.
- If `npm run dev` is not running, the dashboard still opens and lets you sign in, but it cannot load any data.

After you sign in, **the master key is sent to your browser**. That is acceptable for a development key on your own machine. It is the main reason this setup must never be reachable from anywhere other than localhost.

### Settings

All settings are environment variables on the compose service:

| Variable | Value | Meaning |
|---|---|---|
| `PARSE_DASHBOARD_SERVER_URL` | `http://localhost:1337/parse` | Where your browser reaches Parse Server. |
| `PARSE_DASHBOARD_APP_ID` | `trip-organizer` | Must equal the server's `PARSE_APP_ID`. |
| `PARSE_DASHBOARD_APP_NAME` | `Trip Organizer (dev)` | The label on the app card and in the sidebar. |
| `PARSE_DASHBOARD_MASTER_KEY` | `dev-master-key-not-for-production` | Must equal the server's `PARSE_MASTER_KEY`. The server refuses to start in production with this value. |
| `PARSE_DASHBOARD_USER_ID` / `PARSE_DASHBOARD_USER_PASSWORD` | `admin` / `admin` | The dashboard login. |
| `PARSE_DASHBOARD_ALLOW_INSECURE_HTTP` | `true` | Allows sign-in over plain HTTP. Without it the dashboard insists on HTTPS for any request that does not come from localhost, and inside Docker your requests do not. |

If you change `PARSE_APP_ID` or `PARSE_MASTER_KEY` in `.env`, change the two matching values here as well, then restart the service:

```bash
docker compose -f infra/docker-compose.yml up -d parse-dashboard
```

No cookie secret is set, so the dashboard picks a new one each time the container starts. Restarting it signs you out.

## What the master key bypasses

The app protects data in layers ([02 · Roles & permissions](../02-roles-and-permissions.md), [08 · Privacy & security](../08-privacy-and-security.md)). The dashboard skips almost all of them:

| Rule in the app | Applies to the dashboard? |
|---|---|
| ACLs (who may read or write a row) | **No.** Every row is visible and editable. |
| Class-level permissions (what a class allows at all) | **No.** |
| Route allow-list (`routeAllowList`, which blocks REST routes the app does not use) | **No.** Parse exempts master-key requests. |
| Field guards (`beforeSave` checks on which fields a user may change, and their validation) | **No.** The guards return early for master-key requests ([trips/guards.ts](../../apps/server/src/cloud/trips/guards.ts), [users/guards.ts](../../apps/server/src/cloud/users/guards.ts)). |
| Cloud function checks (deadlines, capacity, roles, consent) | **No.** Editing a row never goes through a Cloud function. |
| Audit log (`AuditLog`) | **No.** Reads and edits made in the dashboard are not recorded. |
| Locked schema | **Partly.** See the next section. |
| Unique indexes | **Yes.** MongoDB refuses a duplicate, such as a second `TravelProfile` for the same user. |
| LiveQuery | **Yes.** A change to a LiveQuery class appears in open app screens right away. |

So a change made here can produce data the app could never produce: a choice after its deadline, a member over capacity, or an `Activity.config` the web app cannot parse.

## The schema is locked

The schema is defined in code, in [apps/server/src/schema/](../../apps/server/src/schema/), with `lockSchemas: true` ([parseOptions.ts](../../apps/server/src/parseOptions.ts)). While the server runs, Parse refuses to create or change a class, even with the master key. The error is *"Cannot perform this operation when schemas options is used."* In the dashboard, these fail on purpose:

- **Create a class** (sidebar), and **Edit → Add a class**
- **Edit → Add a column** and **Edit → Delete a column**
- Saving under **Security → Class Level Permissions** or **Protected Fields**. Use these menus to *read* the permissions the code defines.

To change the schema, edit `apps/server/src/schema/` and restart `npm run dev`.

The lock does **not** cover:

- **Rows.** Adding, editing, importing and deleting rows all work, **Edit → Delete all rows** included.
- **Deleting a class.** Parse refuses only while the class still has rows. After **Delete all rows**, **Edit → Delete this class** drops the class definition, with its permissions and indexes. If that happens, restart `npm run dev` before you use the app again: the restart recreates the class from code. Until then, the first save by Cloud Code would recreate the class with open permissions.

## Pages

| Page | What it is | With our setup |
|---|---|---|
| **Browser** | The data browser: one table per class, with row counts in the sidebar. | The main tool. See [the Browser toolbar](#the-browser-toolbar). |
| **Views** | Saved aggregation queries shown as tables. | Works; none defined. Not used by the app. |
| **Canvas** | Free-form boards of text, graphs and tables. | Works; empty. Not used by the app. |
| **Agent** | An AI chat about your data. | Not configured ("No AI agent configuration found"). Leave it that way: it would send database contents to an outside AI service. |
| **Webhooks** | Cloud Code hosted on another server. | Not used. |
| **Jobs** | Parse background jobs (`Parse.Cloud.job`). | Empty. Reminders, deadline locks and purges run in our own worker ([worker/jobs.ts](../../apps/server/src/worker/jobs.ts)), which `npm run dev` starts. |
| **Logs** | Parse Server's own log files from `apps/server/logs/`. | Works. Shows failed Cloud function calls and failed triggers, **with their full input**. See [Privacy and security](#privacy-and-security). |
| **Config** | Parse Config parameters. | Not used by the app. Values set here change nothing. |
| **API Console** | REST, GraphQL and JS consoles. | The REST console works, with the **Use Master Key?** switch on or off. **Run as…** does not work for us (see the [handbook](parse-dashboard-handbook.md#see-what-a-member-sees)). GraphQL is not mounted on our server. |
| **Push** | Parse push campaigns. | Not set up. The app sends Web Push itself ([cloud/push/](../../apps/server/src/cloud/push/)). |
| **App Settings** | Dashboard preferences: export column and class preferences, keyboard shortcuts, and **Create New User**. | Dashboard-side only. *Create New User* produces a login entry (password, optional encryption and MFA) to paste into a dashboard config file. It does not create a Parse user. |

### The Browser toolbar

| Button | What it does | Notes for us |
|---|---|---|
| **Add Row** | Adds an empty row to the class. | Bypasses all validation. Don't. |
| **Manage Columns** | Hides, shows and reorders columns. | Kept in your browser only. |
| **Browse → As User** | Browses the class as a user, which needs their username and password. | Does not work for us: our users sign in with an email code and have no Parse password. |
| **Data** | Export selected or all rows, export the schema, import rows. | Exports of the private classes contain health data. Imports bypass validation. |
| **Settings → Info Panel** | A side panel for the selected row, filled by a Cloud function. | Not configured. |
| **Graph** | Charts over the class (a preview feature in 10.0). | Nothing configured. |
| **Refresh** | Reloads the table. | The dashboard does not update by itself. Refresh after the app changes something. |
| **Filter** | Field, condition and value filters. | For a pointer field, filter with the target's `objectId`. |
| **Security** | Class-level permissions and protected fields. | Read-only for us (locked schema). |
| **Script** | Runs a configured Cloud function on the selected rows. | None configured. |
| **Edit** | Row and column operations. | The column and class items fail (locked schema), except *Delete this class* on an empty class. Row items work, *Delete all rows* included. |

### Reading the table

- **`objectId`**: Parse's 10-character id. The web app uses it in URLs, for example `/en/trips/<objectId>`.
- **Pointer columns** (`trip`, `user`, `owner`, `tripMember`, …) show the target's id with an arrow. Click the arrow to open that row. MongoDB stores them as `_p_<field>`.
- **Relation columns** (`_Role.users`, `_Role.roles`) show *View relation*.
- **Object columns** show JSON. Text an organizer writes is translatable: `{"default": "Lunch", "i18n": {"sv": "Lunch"}}`.
- **Dates** are shown in your browser's time zone and stored in UTC. A trip's own times follow `Trip.timeZone`.
- **ACL** shows who may read and write the row. `Master Key Only` means no user can; `role:trip_<id>_members` means the trip's members can.
- **`(undefined)`** means the field is not set.
- **File columns** (`coverImage`, `avatarImage`, `file`) hold a stored-file record with storage keys, not a link. The app serves files through short-lived signed URLs, so the dashboard cannot show them.

## Classes

The sidebar lists 24 classes. Names starting with `_` belong to Parse. "Edit here?" says what is acceptable on local test data. The answer is never "yes" for real data.

| Class | What it holds | Sensitive | Edit here? |
|---|---|---|---|
| `_User` | One row per person who has signed in: email, display name, language, time zone, preferences. | Email | Display fields only. Never `email` or `authData`. |
| `_Session` | Parse sessions (24 hours, extended while in use). Includes the `sessionToken`. | Tokens act as the user | Deleting a row signs that user out. Never copy a token. |
| `_Role` | Two roles per trip: `trip_<id>_organizers` and `trip_<id>_members`. ACLs refer to them. | | Never. A changed role silently changes who sees what. |
| `Trip` | Title, dates, time zone, theme, settings, `status` (draft, planning, live, wrapped, archived), owner, both roles. | | Text only. Not `owner`, the roles, `guestCounter`, or `status` (the worker moves it). |
| `TripMember` | Membership: trip, user, `role` (owner, co_organizer, helper, member), `rsvp` (pending, yes, no, maybe), guest number, shared contact. | Contact details when shared | No. `role` must agree with `_Role`. |
| `TripMemberPrivate` | The private part of a membership: consent, the profile snapshot organizers see while consent is active, emergency contact. | **Health data** | Never. |
| `TravelProfile` | A member's reusable profile: diet, allergies, intolerances, alcohol, accessibility, emergency contact, phone. Only the owner reads it in the app. | **Health data** | Never. |
| `Activity` | A timeline item: module type, times, place, module `config`, capacity, choice deadline, live status. | | Use the app's Plan screen. `config` is validated per module. |
| `Action` | Something an activity asks of members: kind, deadline, audience, fallback, `closedAt`. | | No. The worker closes deadlines and applies fallbacks. |
| `ActionResponse` | One member's answer to an action. `subject` points to a **TripMember**. Fallbacks write status `defaulted` or `declined`. | Can reveal needs | No. |
| `Choice` | A member's pick in an activity (dish, slot, pod). `tripMember` points to a **TripMember**. | Can reveal diet | No. |
| `Invitation` | Invitations to a trip. The token is stored only as a hash. | Email | No. Resend from the app. |
| `Partner` | A restaurant, bus company, spa, … linked to a trip. | Business contact | Use the app. |
| `PartnerLink` | A partner's scoped link: scopes, PIN, token hash. | | No. Regenerate or revoke in the app. |
| `Pod`, `PodMember` | Small groups during free time, and who joined them. | | No. |
| `ChangeLog` | What changed in the plan and for whom, behind "what's new". | | Read only. |
| `AuditLog` | Who read health data or used a partner link. `actorType`: user, partner, system. `action`: `private.read`, `export`, `partner.view`, `choice.on_behalf`, … ([full list](parse-dashboard-handbook.md#see-who-read-health-data-or-used-a-partner-link)) | Hashed IP addresses | Never. It is the record. |
| `Notification` | In-app notifications per user. | | You may delete your own test ones. |
| `ScheduledReminder` | Reminders the worker sends: `kind`, `sendAt`, `status` (pending, sending, sent, failed), attempts. | | Read only. |
| `Photo`, `Document` | The photo wall and the documents vault. The file is a stored-file record. | Personal documents | Use the app. |
| `Upload` | Files the server has checked and stored, until a photo, document, cover or avatar claims them. Unclaimed ones are purged. | | No. |
| `SignInCode` | Sign-in code requests. Address and code are stored as keyed hashes; MongoDB deletes each record a day later. | | No. The codes themselves are in Mailpit. |

## Privacy and security

These notes hold for the development setup. Today all the data is seed and test data (`@example.test` addresses).

1. **Health data is fully visible, and reads are not logged.** `TravelProfile` and `TripMemberPrivate` hold allergies and accessibility needs. The app records in `AuditLog` each time an organizer reads it through the completion dashboard, the report or the CSV export. The Parse Dashboard records nothing. [02 · Roles & permissions](../02-roles-and-permissions.md#platform-admin) promises that a platform admin's "access to trip data is logged". The dashboard cannot keep that promise, so it must not become the way operators reach real data (see [Production](#production)).
2. **Parse's log files contain request inputs.** Parse writes every failed Cloud function call and failed trigger to `apps/server/logs/`, with its full input. That includes sign-in email addresses and codes, and the profile fields of a failed save, allergies included. The **Logs** page shows these files. Parse's `logLevels` option (`cloudFunctionError`, `triggerBeforeError`, …) controls these entries; we use the defaults.
3. **The log files are in git.** As of 2026-12-05, `apps/server/logs/` is not in `.gitignore`, and its four files (about 3 MB) were committed. They contain only test data and the repository has no remote yet. Ignore and untrack the folder before the first push.
4. **Exports leave the tool.** *Data → Export* saves files to your Downloads folder. Don't export the health-data classes. If you have to, delete the file afterwards.
5. **Session tokens are visible** in `_Session`. Anyone holding one can act as that user until the session ends.
6. **The master key reaches your browser** (see [How it is wired](#how-it-is-wired)).

## Production

Nothing deploys the dashboard, and the production design does not include it. If operators ever need it, it must at least:

- run behind HTTPS and never be reachable from the internet (a VPN or an IP allow-list);
- replace `admin`/`admin` with named users, encrypted passwords and MFA (the dashboard supports all three), plus `readOnly` users for anyone who only needs to look;
- use the server's read-only master key for read-only users (`readOnlyMasterKey`; `readOnlyMasterKeyIps` currently allows only localhost);
- set a fixed cookie session secret, and `trustProxy` behind a proxy;
- solve the audit gap above, for example with an internal admin screen built on audited Cloud functions instead of raw master-key access.

## Look and feel

The dashboard does not match the app's design, and that is deliberate. It is a third-party tool. Restyling it would mean keeping a fork of Parse Dashboard in step with every upgrade, for a screen only developers see. The [design direction](../05-design-system.md) applies to what organizers, members and partners use, including the Keycloak login pages.

If you want the app to be easy to recognize in the dashboard, two cheap options exist. Both need a dashboard config file (`PARSE_DASHBOARD_CONFIG`, or a mounted `parse-dashboard-config.json`):

- an app icon (`iconsFolder` and `iconName`);
- two background colours for the app (`primaryBackgroundColor` and `secondaryBackgroundColor`).

## Upgrading

Change the image tag in [infra/docker-compose.yml](../../infra/docker-compose.yml), read the release notes for breaking changes, then run `docker compose -f infra/docker-compose.yml up -d parse-dashboard`. The app card shows the Parse Server version it connected to (9.11.0 today).

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| http://localhost:4040 does not load. | The Docker stack is not running. | `npm run infra:up` |
| Signed in, but the classes don't load. | Parse Server is not running. | `npm run dev` |
| Signed out after a restart. | No fixed cookie secret, so a container restart forgets sessions. | Sign in again. |
| "Cannot perform this operation when schemas options is used." | The schema is locked. | Change `apps/server/src/schema/` and restart `npm run dev`. |
| *Browse → As User* refuses every user. | Our users have no Parse password. | Sign in to the app as that user ([handbook](parse-dashboard-handbook.md#see-what-a-member-sees)). |
| *API Console → Run as…* returns an empty result. | It reuses the user's existing session, and in our setup it never sends the query. | Same as above. |
| A change made in the app doesn't show in the dashboard. | The dashboard doesn't update by itself. | **Refresh**. |
| A change made here doesn't show in the app. | The class is not served live, or the screen has cached data. | Reload the app page. |
| A trip screen breaks after an edit here. | The edited value fails the app's validation. | Put the old value back, or [start over](parse-dashboard-handbook.md#start-over). |
| A save fails with a duplicate key error. | A unique index, for example one `TravelProfile` per user. | Edit the existing row instead. |
