# Parse Dashboard handbook

Recipes for everyday work with the Parse Dashboard at http://localhost:4040. What the dashboard is, how it is wired and what it bypasses: see the **[reference](parse-dashboard.md)**.

> **The golden rule: look here, change in the app.** The dashboard uses the master key. Every edit skips the permissions, validation and audit log the app depends on.

## Contents

- [Before you start](#before-you-start)
- [Find your way around](#find-your-way-around)
- Recipes
  - [Find a trip](#find-a-trip)
  - [See everything that belongs to a trip](#see-everything-that-belongs-to-a-trip)
  - [Find a person and their trips](#find-a-person-and-their-trips)
  - [See what a member answered](#see-what-a-member-answered)
  - [Find out what happened at a deadline](#find-out-what-happened-at-a-deadline)
  - [Check reminders](#check-reminders)
  - [See who read health data or used a partner link](#see-who-read-health-data-or-used-a-partner-link)
  - [Get a sign-in code](#get-a-sign-in-code)
  - [Get a partner link](#get-a-partner-link)
  - [See what a member sees](#see-what-a-member-sees)
  - [Sign a user out](#sign-a-user-out)
  - [Debug a failed call](#debug-a-failed-call)
  - [Export rows](#export-rows)
  - [Change a value by hand](#change-a-value-by-hand)
  - [Start over](#start-over)
- [Do and don't](#do-and-dont)
- [Words you will see](#words-you-will-see)

## Before you start

1. Start the Docker stack: `npm run infra:up`.
2. Start Parse Server, the worker and the web app: `npm run dev`. Without it, the dashboard opens but has no data.
3. Optional: create a demo trip with `npm run seed`.
4. Open http://localhost:4040 and sign in with `admin` / `admin`.
5. Click **Trip Organizer (dev)**. You land in the **Browser**.

## Find your way around

- **Sidebar.** Under *Browser*, every class with its row count. Classes starting with `_` belong to Parse. The other pages in the sidebar are described in the [reference](parse-dashboard.md#pages); you will rarely need them, apart from **Logs**.
- **Table.** Click a class to see its rows. Click a column header to sort. The row count is at the bottom left.
- **Pointers.** A cell such as `trip` shows the target's id with an arrow. Click the arrow to open that row.
- **Filters.** **Filter** → choose a field → a condition → a value → **Apply**. For a pointer field, the value is the target's `objectId`. **Clear** removes the filter.
- **Long values.** Double-click a cell to read all of it, then press **Escape** to leave without saving.
- **Refresh.** The dashboard does not update by itself. After you change something in the app, click **Refresh**.

Most of the recipes below come down to one move: **take an `objectId`, then filter another class by it.**

## Recipes

### Find a trip

The quickest way is from the web app. Open the trip there and copy the id from the address bar: `http://localhost:3000/en/trips/<objectId>`.

In the dashboard:

1. Open **Trip**.
2. **Filter** → `objectId` → *equals* → paste the id → **Apply**.

Without the id: sort **Trip** by `createdAt` (the newest trip comes first), and double-click `title` to read it.

### See everything that belongs to a trip

Nearly every class has a `trip` pointer. With the trip's `objectId`, open a class and filter **`trip` equals `<objectId>`**:

| To see | Open |
|---|---|
| The plan (timeline) | `Activity` (sort by `startAt`) |
| What the plan asks of members | `Action` |
| Members and their roles | `TripMember` |
| Members' answers and picks | `ActionResponse`, `Choice` |
| Invitations | `Invitation` |
| Partners and their links | `Partner`, `PartnerLink` |
| Free-time groups | `Pod`, `PodMember` |
| Photos and documents | `Photo`, `Document` |
| Plan changes | `ChangeLog` |
| Reminders | `ScheduledReminder` |
| Who read health data, partner visits | `AuditLog` |

The trip's two roles are in `_Role`, named `trip_<objectId>_organizers` and `trip_<objectId>_members`.

### Find a person and their trips

1. Open **_User**. **Filter** → `email` → *equals* → for example `member1@example.test`.
2. Copy that user's `objectId`.
3. Open **TripMember**. **Filter** → `user` *equals* that id. Each row is one trip the person belongs to, with their `role` and `rsvp`.

Keep the two ids apart: a **user** is the person, and a **TripMember** is that person *in one trip*. Most trip data points to the TripMember.

### See what a member answered

1. Find the member's **TripMember** `objectId` for that trip (see the recipe above).
2. Open **Choice** and filter `tripMember` *equals* that id: dishes, slots and pods they picked.
3. Open **ActionResponse** and filter `subject` *equals* that id: their answers to actions (acknowledge, RSVP, questions, …).

An empty result means the member has not answered yet. The completion dashboard in the app (organizer → Dashboard) shows the same information per activity, with names.

### Find out what happened at a deadline

1. Open **Action**, filter `trip`, and find the action (`kind`, `title`, `deadline`).
2. `closedAt` set: the deadline has passed and the worker applied the action's `fallback`.
3. Open **ActionResponse** and filter `action` *equals* the action's id. Responses the fallback created have status `defaulted` or `declined`; the others are real answers.

### Check reminders

Open **ScheduledReminder** and filter `trip`.

| `status` | Meaning |
|---|---|
| `pending` | Waiting for `sendAt`. The worker picks it up once that time has passed. |
| `sending` | The worker is sending it now. If it stays here, the worker stopped mid-send; another worker takes it over after `leaseUntil`. |
| `sent` | Sent. |
| `failed` | Gave up after the maximum number of `attempts`. |

A reminder that stays `pending` after its `sendAt` usually means the worker is not running. Check the `worker` lines in the `npm run dev` output.

### See who read health data or used a partner link

Open **AuditLog** and filter `trip`.

| `action` | Written when |
|---|---|
| `private.read` | An organizer opened members' needs (completion dashboard or report). |
| `export` | An organizer downloaded the CSV export. |
| `partner.view` | A partner opened their link. |
| `partner.link_created` / `partner.link_regenerated` / `partner.link_revoked` | An organizer managed a partner link. |
| `partner.pin_failed` | Someone entered a wrong PIN on a partner link. |
| `partner.seen` / `partner.menu.publish` / `partner.status.post` | A partner marked the list as seen, published a menu, or posted a status ("Table ready"). |
| `choice.on_behalf` / `action.on_behalf` | An organizer answered for a member. This works after the deadline too. |

Reads made in the Parse Dashboard are **not** in this list. The dashboard writes nothing here.

### Get a sign-in code

Not in the dashboard. `SignInCode` keeps only keyed hashes of the address and the code. Every email the app sends lands in **Mailpit**: http://localhost:8025.

### Get a partner link

Not in the dashboard. `PartnerLink` keeps only a hash of the token. `npm run seed` prints the demo restaurant's link. For any other link, open the trip in the app as its organizer and copy or regenerate the link on the partners screen.

### See what a member sees

Sign in to the web app **as that member**, in a private window so your own session stays intact:

1. Open http://localhost:3000 in a private window.
2. Enter the member's email, for example `member3@example.test`.
3. Open http://localhost:8025, find the newest email for that address, and enter the code.

The dashboard's own options for this do not work in our setup:

- **Browse → As User** needs a Parse password, and our users have none.
- **API Console → Run as…** looks up the user's existing session, then sends nothing and shows an empty result.

### Sign a user out

1. Find the user's `objectId` in **_User**.
2. Open **_Session** and filter `user` *equals* that id.
3. Tick the rows, then **Edit → Delete these rows**.

The app then treats that user as signed out, which is handy for testing the sign-in flow. Never copy a `sessionToken` from this table: it lets anyone act as that user.

### Debug a failed call

Open **Logs** in the sidebar. The same lines are in `apps/server/logs/parse-server.err.<date>`. Each failure shows:

- the time and the message, for example `CODE_EXPIRED` or `Profile: you cannot change email.`;
- what failed: *Failed running cloud function signInWithCode*, or *beforeSave failed for _User*;
- the **input** that was sent;
- the error code.

| Code | Meaning |
|---|---|
| 101 | Object not found. Parse also answers this when the user may not see the object. |
| 119 | Operation forbidden. A guard or class-level permission refused it. |
| 141 | A Cloud function crashed. Look at the server output in `npm run dev`. |
| 142 | A Cloud function refused the input on purpose (validation, deadline, a wrong code, …). |

The input can contain email addresses, codes and allergies. Don't paste log lines into tickets or chats without removing those first.

### Export rows

1. Open the class and filter it down to what you need.
2. **Data → Export all rows**, or tick rows and choose **Export selected rows**.
3. Choose CSV or JSON. The file goes to your Downloads folder.

Don't export `TravelProfile`, `TripMemberPrivate`, `_Session` or `AuditLog`. If you have to, delete the file when you are done. For trip numbers, the organizer's CSV export in the app is the better tool: it is audited and safe to open in a spreadsheet.

### Change a value by hand

Rarely, and only on your own test data. For example, shortening a title to see how a screen copes.

1. Double-click the cell, change the value, press **Enter**.
2. Reload the app page and check the result.

There is no undo, so note the old value first. Never edit:

- `ACL` columns, `_Role` rows, or any pointer (`trip`, `user`, `owner`, `tripMember`, …);
- anything ending in `Hash`, and `guestCounter`;
- status fields the worker manages (`Trip.status`, `Action.closedAt`, `ScheduledReminder.status`);
- `TravelProfile` and `TripMemberPrivate`.

Object fields such as `Activity.config` must keep the exact shape the app expects. If a screen breaks, put the old value back or start over.

### Start over

To get clean data, reset instead of deleting rows by hand:

```bash
npm run infra:reset   # wipes MongoDB, the Keycloak database and MinIO, re-imports the Keycloak realm
npm run dev           # recreates the schema on start
npm run seed          # optional: a fresh demo trip
```

Deleting rows by hand leaves pieces behind. A trip owns two roles, memberships, private rows, actions, answers, reminders and files, and no cascade removes them.

## Do and don't

| Do | Don't |
|---|---|
| Look, filter, follow pointers. | Edit data the app could have changed. |
| Use **Logs** to debug failed calls. | Paste log lines with emails, codes or allergies anywhere. |
| Get codes from Mailpit and links from the seed or the app. | Look for codes or tokens in `SignInCode`, `Invitation` or `PartnerLink`: they are hashes. |
| Sign in to the app as a test user to see what they see. | Copy session tokens from `_Session`. |
| Change the schema in `apps/server/src/schema/`. | Use *Create a class*, *Add a column* or *Delete this class*. |
| Start over with `npm run infra:reset`. | Clean up with *Delete all rows*. |
| Leave **Agent** unconfigured. | Connect an AI service to this database. |

## Words you will see

| Word | Meaning |
|---|---|
| **Master key** | The server's all-access key. The dashboard uses it, which is why it sees everything. |
| **objectId** | A row's id: 10 letters and digits. |
| **Pointer** | A link from one row to a row in another class. The dashboard shows it with an arrow. |
| **Relation** | A many-to-many link. Only `_Role` uses them here (its users and sub-roles). |
| **ACL** | Access control list: who may read or write one row. |
| **CLP** | Class-level permissions: what a class allows at all, before ACLs are checked. |
| **Role** | A named group of users. Each trip has an organizers role and a members role. |
| **Session** | A signed-in device. A `sessionToken` acts as the user. |
| **Protected fields** | Fields Parse hides from other users, such as `_User.email`. |
| **LiveQuery** | Parse's live updates. The app uses it so open screens change without a reload. |
| **Cloud function** | Server code the app calls, such as `createTrip` or `signInWithCode`. All writes go through these. |
| **Worker** | Our background process: reminders, deadline locks, purges. Separate from Parse's *Jobs* page. |
