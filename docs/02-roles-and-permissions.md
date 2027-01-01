# 02 · Roles & permissions

[← Index](README.md)

Roles are **per trip**. The same person can organize one trip and be a member of another.

**Starting a trip** is for organizers an **administrator** has listed (decided 2026-12-16, [security review](plans/security-review.md) S11). Administrators are named on the server (`ADMIN_EMAILS`) and manage the list in the app (*Settings → Organizers*); they can start trips themselves. Everyone else signs in, joins the trips they are invited to, and is never offered *New trip* or *Plan a trip*. `createTrip` enforces it. Taking someone off the list stops new trips only: the trips they started stay theirs. In local development without administrators, anyone may start a trip.

## Roles

### Organizer (owner)
The person who created the trip. Exactly one per trip; ownership can be transferred.
- Creates and edits the trip, its theme, and its timeline.
- Invites and removes members, and changes their roles (member, helper, co-organizer). Removing a member deletes everything that is theirs on the trip: membership, needs and contacts, answers, choices, pod places and the pods they started, photos and personal documents, help requests and shared locations, chat messages and reactions, and their private line to the organizers. Their reusable travel profile is theirs and stays.
- Sees member travel-profile data **for members who consented** on this trip (see [08 · Privacy](08-privacy-and-security.md)).
- Creates, scopes, and revokes partner links.
- Sends broadcasts, nudges people with open choices, and runs day-of mode.
- Reads and answers every member's private line in the chat, and moderates the group chat: pins messages and removes anyone's (logged).
- Archives or deletes the trip.

### Co-organizer
Same as the organizer, except they cannot delete the trip, transfer ownership, or remove the owner.

Anyone but the owner can **leave** a trip (*Settings → Leave this trip*), which deletes what is theirs as removal does. The owner hands the trip over first; they stay on as a co-organizer.

### Helper (chaperone)
A staff member or adult who helps run the trip **for an assigned group**, typically on school trips or large company events. A helper:
- Sees the timeline like a member, and takes part in the trip as a member.
- Sees **their group's** needs, emergency contacts (consented), choices, and check-ins, and nobody else's.
- Checks group members in at gatherings, transport, and roll calls, including members without phones.
- Gets missing-person alerts and care reminders for their group.
- Can message their group. Cannot edit the timeline, manage partners, or invite people.

### Member
A trip participant.
- Sees the timeline (except activities in *surprise mode* until revealed).
- Maintains a reusable **travel profile** and gives per-trip consent to share it.
- Makes choices (dishes, seats, time slots, pods, roommates), RSVPs, and answers polls.
- Creates and joins **pods** in free time.
- Chats with the whole group, or privately with the organizers (the *Organizers only* line, which only they and the organizers read). Edits and deletes their own messages; an edited message keeps its earlier versions for everyone in the conversation to see.
- Posts photos and rates activities.
- Can manage **dependents** (see below).

### Dependent
A participant without their own login, such as a child, a younger student, or a partner who doesn't want an account. Managed by a **guardian**, who fills in their profile and makes their choices. A dependent can later be "claimed" by an email address and become a full member.

### Guardian
A person responsible for one or more participants (dependents, or minor members with their own login). A guardian **may or may not be travelling**. On a school trip, parents are guardians who stay at home. A guardian:
- Fills in and maintains the child's travel profile, including medication and care notes.
- Gives the child's consent, completes actions on the child's behalf, and **signs permission slips** (`sign` actions).
- Sees the trip's timeline and **only their own child's** choices, seat, room, and group. Never other participants' data.
- Receives guardian broadcasts and milestone messages ("We've arrived").
- A travelling guardian (a parent on a family trip) is also a member.

### Partner (third party)
A restaurant, bus company, spa, hotel, guide, or activity provider. **No account.** The partner gets a link (see [ADR-0004](decisions/0004-partner-scoped-links.md)) that is:
- **Scoped** to one or more activities and to specific permissions (*scopes*, below).
- **Expiring**: by default 7 days after the last linked activity ends.
- **Revocable** at any time by an organizer.
- Optionally **PIN-protected**, with the PIN shared by phone or SMS.
- **Audit-logged**: every view and every write.

By default partners see **no names**. Guests appear as a table or seat reference plus their needs ("Table 3 · Guest 12 · Nut allergy, SEVERE, carries adrenaline pen"). The organizer can switch the link to show first names.

### Follower: people at home (built 2027-01-01)
Somebody a **member** lets follow their own journeys ([plan](plans/people-at-home.md)): parents, a partner, a friend. No account; a link of their own, which ends by itself three days after the trip. Sees the member's first name, when they travel and by what, delays, and that they have said *on board* or *landed*. Sees nothing else of the trip: no steps, hotels, photos or other people, and never where the member is. Organizers can turn it off for a trip, and do not see who uses it.

### Platform admin
Operates the installation (Keycloak realm, Parse Dashboard). Not part of trip data access in normal operation. Any access to trip data is logged.

## Partner scopes

| Scope | Allows |
|---|---|
| `activity:read` | See the linked activity's time, place, and organizer contact. Always included. |
| `headcount:read` | See the number of attending guests and later changes. |
| `dietary:read` | See per-guest dietary needs and allergies, with severity. |
| `choices:read` | See dish, slot, or seat choices and their counts. |
| `names:read` | See guests' first names. Off by default. |
| `menu:write` | Publish or edit the menu and allergen tags for the linked meal. |
| `status:write` | Post status updates ("table ready", "bus 10 min late", "boat departs from pier 2"). |
| `documents:write` | Upload tickets, vouchers, or menus as PDFs or images. |
| `slots:write` | Define bookable time slots (spa treatments, tours). |
| `chat` | Message thread with the organizers. Members never see the partner's chat. |

Organizers pick from **scope presets** per partner type: *Restaurant*, *Transport*, *Spa / activity*, *Hotel*, *Guide*. They can then adjust individual scopes.

## Permission matrix

✅ allowed · 👁 read only · 🔒 own data only · 👥 assigned group only · ⚙️ through a scope · — not allowed

The *Dependent / guardian* column shows what a guardian can do **for their own child**.

| Resource / action | Owner | Co-org | Helper | Member | Dependent / guardian | Partner | Follower |
|---|---|---|---|---|---|---|---|
| Trip details (name, dates, theme) | ✅ | ✅ | 👁 | 👁 | 👁 | ⚙️ partial | — (colours only) |
| Change theme / cover | ✅ | ✅ | — | — | — | — | — |
| Timeline, non-surprise activities | ✅ | ✅ | 👁 | 👁 | 👁 | ⚙️ linked only | — |
| People at home: one's own links, journeys, *I've landed* | 🔒 own | 🔒 own | 🔒 own | 🔒 own | — | — | 👁 that member's journeys |
| Surprise activities before reveal | ✅ | ✅ | — (teaser only) | — (teaser only) | — | ⚙️ linked only | — |
| Create / edit / delete activities | ✅ | ✅ | — | — | — | — | — |
| Member list (names, photos) | ✅ | ✅ | 👁 | 👁 | 👁 | ⚙️ `names:read` | — |
| Member contact details | ✅ | ✅ | 👥 | 🔒 + opt-in sharing | 🔒 | — | — |
| Travel profile (diet, allergies, alcohol, care notes) | ✅ consented members | ✅ consented members | 👥 consented | 🔒 | 🔒 | ⚙️ `dietary:read`, anonymized | — |
| Emergency contact | ✅ consented members | ✅ consented members | 👥 consented | 🔒 | 🔒 | — | — |
| Actions: complete (choose, acknowledge, answer, …) | ✅ on behalf (logged) | ✅ on behalf (logged) | 🔒 own | 🔒 own, until deadline | 🔒 for child | — | — |
| Actions: `sign` permission slips | — | — | — | — | ✅ for child | — | — |
| Choices (dish, seat, slot) | ✅ all | ✅ all | 👥 read | 🔒 make / change own until deadline | 🔒 for child | ⚙️ `choices:read` | — |
| Check-ins / roll call | ✅ all | ✅ all | 👥 check in others | 🔒 self | 👁 own child's status | — | — |
| Pods: create / join | ✅ | ✅ | ✅ | ✅ | for child | — | — |
| Seat / table / room plans | ✅ edit | ✅ edit | 👁 | 👁 + requests | 👁 own child | ⚙️ read if linked | — |
| Invite / remove members | ✅ | ✅ | — | — | — | — | — |
| Partner links: create / revoke | ✅ | ✅ | — | — | — | — | — |
| Broadcasts, nudges, schedule shift | ✅ | ✅ | 👥 message own group | — | — | ⚙️ `status:write` (own activity) | — |
| Guardian channel | ✅ post | ✅ post | 👁 | — | 👁 | — | — |
| Trip chat (group) | ✅ + pin, remove any | ✅ + pin, remove any | ✅ | ✅ (school default: off or moderated) | — | — | — |
| Chat: private line to the organizers | ✅ every line | ✅ every line | 🔒 own | 🔒 own | — | — | — |
| Chat: edit / delete a message | 🔒 own (+ remove any) | 🔒 own (+ remove any) | 🔒 own | 🔒 own | — | — | — |
| Organizer ↔ partner chat | ✅ | ✅ | — | — | — | ⚙️ `chat` | — |
| Photos | ✅ moderate | ✅ moderate | ✅ add / delete own | ✅ add / delete own | 👁 if photo consent | — | — |
| Expenses (cost, paid status) | ✅ | ✅ | 🔒 own | 🔒 own | 🔒 for child | — | — |
| Completion dashboard | ✅ | ✅ | 👥 | — | — | — | — |
| Audit log | ✅ | 👁 | — | — | — | — | — |
| Delete trip / transfer ownership | ✅ | — | — | — | — | — | — |

## How it is enforced

Enforcement happens on the server only; the UI just hides what the server would refuse. Details are in [06 · Architecture](06-architecture.md) and [07 · Data model](07-data-model.md).

- Every Parse class has **Class-Level Permissions** that deny public access.
- Each trip has Parse **Roles**: `trip_<id>_organizers`, `trip_<id>_members`, and one `trip_<id>_group_<gid>_helpers` role per helper group. Object ACLs grant read or write to those roles. A group's private records add that group's helpers role. Guardians get access through ACL entries on their own child's records.
- Sensitive data (travel profile snapshots, emergency contacts) is held in a master-only class: organizers see it, while consent is active, only through Cloud functions that write an audit entry for every read; a member reads their own consent through `myTripConsent`.
- Partners **never** query Parse classes. A Cloud Code function checks their link token and scopes and returns a **projection** built server-side.
- Every write runs through `beforeSave` validation, which checks deadlines, capacity, and that the user is allowed to change that field.

---

Next → [03 · Activity modules](03-activity-modules.md)
