# 04 · Features

[← Index](README.md)

Features that span the whole trip rather than a single activity. Each one is tagged with its target phase from the [roadmap](09-roadmap.md): **P1** to **P5**.

## Trip lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft: organizer creates trip
    Draft --> Invites_sent: invite members
    Invites_sent --> Planning: members join, profiles & choices
    Planning --> Live: first activity starts
    Live --> Wrapped: last activity ends
    Wrapped --> Archived: retention period passes (health data purged)
    Archived --> [*]
```

Each state changes what the home screen shows. *Planning* shows a countdown and to-dos. *Live* shows the Journey view focused on the current point. *Wrapped* shows memories and the survey.

---

## For everyone

### Journey view (P2 / P3)
**The member's main view of the trip.** The trip is drawn as a vertical path of points (activities), with a fixed horizontal **focus line** across the screen. **The next point is above the line and earlier points are below it**, so the trip climbs upward as it progresses. Scrolling moves the points through the focus line, and the point on the line is **highlighted and opens up with the information that matters to this member right now**.

> *Interpretation of the brief* ("a horizontal line where the next point is above and the previous point is below"): we read the horizontal line as the **focus line** the points pass through. Confirm in [Q13](10-open-questions.md#q13--journey-view-orientation).

```
          ·  Supper 19:00          🍽  (action needed)
          ·  Free time 15:00       🥾
  ━━━━━━━━●━ LUNCH 12:30 ━━━━━━━━━━━━━━━━━  ← focus line
          │  Sjökrogen · 400 m · leave in 10 min
          │  You chose: Baked cod 🐟 · no alcohol
          │  Gluten-free noted for the kitchen ✓
          ·  Bus 742 · 09:00       ✓
          ·  Gathering 08:30       ✓
```

- **Opens on the right point:** the current activity if one is running, otherwise the next one. If a required action is overdue, a chip such as "2 things need you" jumps straight to it.
- **Snap scrolling:** every point settles on the focus line. The focused point grows, takes the theme's accent colour, and expands into a **focus card**. Other points shrink and fade slightly with distance, which gives a sense of depth.
- **The focus card puts the member's own situation first.** It acts as a reminder:
  - *Lunch:* "You chose: Baked cod · no alcohol · gluten-free noted for the kitchen".
  - *Bus:* "Bus 742 · seat 14B, next to Ahmed".
  - *Spa:* "Your slot 14:30 · ticket ready" (opens the pass).
  - *Free time:* "You're in the Kayak pod · meet 14:00 at the dock".
  - *Hotel:* "Room 212 with Sara · Wi-Fi: tap to copy".
  - It also shows the time and a countdown, the place with a mini-map, a "leave in N min" hint (walking time from the member's location if they share it, otherwise from the previous stop), a weather chip, and directions.
- **Actions happen inline.** If the point needs something ([Actions](03-activity-modules.md#actions-what-a-point-asks-of-you)), the focus card shows it right there. The member picks a dish from the menu inside the card, or slides to acknowledge. When done, the stamp animation plays and the point's badge turns into a check.
- **Badges on points that are not in focus:** a pulsing dot means an action is needed, a check means done, a clock means a deadline is close, a lock means surprise, and a flip icon means Plan B is active.
- **Past points** stay compact with a one-line memory ("You had: Baked cod") and an optional one-tap rating.
- **Day markers** on the path ("Saturday · Day 2"), plus a slim scrubber on the edge to jump between days.
- **Live:** when the next activity starts, the path advances gently by itself. It does this only if the member hasn't scrolled in the last few seconds, and never steals their position.
- **Themed path:** each theme draws the path in its own style. Fjäll is a trail with switchbacks, Archipelago a line of buoys rising from the sea, Aurora a constellation where each point is a star, Midsommar a flower stem, Autumn a branch, and Desert a lantern-lit path (see [05 · Design system](05-design-system.md#journey-view)).
- **Other views of the same data:** a classic day **list** and the trip **map**. Both are always one tap away and give an accessible alternative.

### Countdown & invitation (P3)
- **Invitation:** a themed, animated invitation card (an envelope opens and the card slides out) with RSVP and fun-fact questions. It works before login, so the first impression is the trip, not a login form.
- **Pre-trip countdown:** days, hours, and minutes until departure, with the theme's ambient animation. Milestones (one week, one day) trigger a small themed moment.

### Timeline list & map (P2 / P3)
- A day-by-day **list**, the plain alternative to the [Journey view](#journey-view-p2--p3), with sticky day headers, activity cards, and a module icon per card. Organizers use it as their default editing view.
- **Trip map:** every located activity on one map in the trip's theme style. The route is drawn in order with an animated line, and tapping a pin opens the card.
- **Trip map** is its own tab, see [Trip map](#trip-map-p3).
- **Calendar subscription (ICS feed)** (P3): a personal, secret feed URL that the member adds to Apple, Google, or Outlook calendar once. Every change in the app appears in their calendar automatically. This is the antidote to "the plan got lost in email".

### Actions hub: "My to-dos" (P2)
- Every open [action](03-activity-modules.md#actions-what-a-point-asks-of-you) in one list: *complete your profile*, *choose lunch dish (closes Fri 18:00)*, *pick a seat*, *join a pod*, *acknowledge the safety briefing*. Tapping an item jumps to that point in the Journey view, already in focus.
- A **progress ring** fills as to-dos are completed. 100 % triggers the theme's celebration (confetti in the theme's shape: petals, snowflakes, leaves, and so on).
- Deadlines are colour-graded (relaxed, soon, urgent).

### Living itinerary & change awareness (P2)
- Every organizer change is recorded in a **change log**.
- **"What's new since you last looked":** changed cards get a subtle glow, and a summary sheet lists the changes ("Lunch moved to 12:30", "Bus number is now 742").
- Members are notified only about changes that **affect them** (their activities, their pods, their seat).

### Notifications (P2 / P3)
| Channel | Used for | Phase |
|---|---|---|
| In-app notification center | Everything | P2 |
| Email | Invitations, deadline reminders, important changes, a daily digest (opt-in) | P2 |
| Web Push (installed PWA, iOS 16.4+ / Android / desktop) | Day-of updates, "leave now", delays, reveals | P3 |
| SMS (optional, via a provider) | Critical day-of messages to people without push | P5 |

**Smart reminders:** "Lunch choices close in 24 h", "Leave in 15 min to reach the gathering point", "Your spa slot starts in 30 min". Members control quiet hours and channels per category.

### Chat (P3)
- A trip-wide chat, plus a thread per activity and per pod.
- Reactions, replies, images, and pinned messages (organizers).
- A separate **organizer ↔ partner** channel per partner link. Members never see it.
- Organizers can make an announcement channel read-only.

### Polls (P3)
Quick polls by organizers, and optionally by members: date options, activity votes, "where should we eat on Saturday?" Results use animated bars, and options can be anonymous.

### Who's who (P3)
A member directory with photo, name, a short "about me", and fun-fact answers (used by icebreakers and the quiz). Contact details are shown only if the member opts in. It helps people put names to faces before they arrive.

### Trip map (P3)
A **Map** tab in the bottom bar, after the Map screen in `design/Pastel Stockholm Travel App Mockup.png` (built 2026-12-05, redesigned the same day). The map fills the screen under the trip's header in the app's own pastel style (cream land, sky-blue water, mint parks, white streets, few labels; a dusk version in dark mode), drawn from OpenMapTiles vector tiles. Each stop is the activity's glossy bubble, as on the Journey, with its step number. The lines follow the way people actually travel: a walk between stops along the streets (by road when there is no footpath or it is too far to walk), a bus or car transfer along the roads, and a boat along the ferry lines on the water; trains and flights, which no router here follows, are a gentle curve rather than a ruler line. Walks are solid, transfers dotted, both in the theme's colour. The map **opens on the member's next step** (what runs now, or comes next, by the Journey's rule), zoomed in, its bubble larger and glowing with its time and name. Frosted cards along the bottom are the day's stops in order (step, kind, time, walking time and distance once the member has shown where they are, "Get directions", details): swipe them and the map follows, tap a bubble and its card slides in. The cards are the accessible list of the stops. Day tabs float at the top, with "Show where I am" and "Ask a guide" as round buttons. Organizers put a place on the map in the activity editor, by searching (the server asks the geocoder) or by tapping the map.

### Help and location sharing (P3)
Built 2026-12-05. A member who is lost, or who books their own ticket, asks a **guide** for help: from the Map tab, the Settings sheet ("Get help"), or a leg's own-ticket card. Guides are the trip's organizers and its **group guides** (the `helper` role, invited as "Group guide"). They are told in the app and by email, and see the request with a message and a phone number to call back. A lost member can **share their location** for 15 to 120 minutes: it updates from their phone while the app is open (at most every 15 seconds), shows on the guides' map with its accuracy, and disappears when the member stops, says "I'm fine now", or a guide marks it sorted. Only the member, the organizers and the group guides can read a request; it is deleted two days after it last changed.

### Documents vault (P3)
Tickets, boarding passes, insurance, a packing list, and maps, per member and per trip. **Available offline**, with QR codes shown at full brightness. Later (P5): Apple Wallet and Google Wallet passes.
**Tickets in their event** (built 2026-12-05): a document can belong to an activity. Every event with tickets (transport and ticketed activities, or any event that has one) shows a **Tickets** section with the member's own ticket and any group ticket, QR code one tap away. Organizers add each member's ticket (a file or a code) or one for everyone from that section, and see who still has none; a member travelling on their own adds their own.

### Emergency card (P2)
Always one tap away: local emergency number (112 in Sweden, EU-wide), organizer phone numbers, the nearest hospital or emergency room for the current activity's location, and the member's own critical needs ("Severe nut allergy, adrenaline pen in bag"). Organizers can see members' emergency contacts (consented).

### Buddy system (P4)
The organizer pairs members as buddies (or lets them pair themselves). At check-ins, buddies confirm each other, which helps on big trips and school trips.

### Weather (P3)
A forecast per located activity (SMHI for Sweden, Open-Meteo globally). Weather warnings on outdoor activities suggest **Plan B** to the organizer.

### Photos (P3)
A photo wall per trip and per activity. Members upload, and organizers moderate. The organizer can mark photos as shareable with followers. EXIF location is stripped on upload (privacy).

### Memories & Trip Wrapped (P4)
After the trip, an animated, swipeable **story** in the trip's theme: the cover, "we travelled 214 km", "ate 312 meals", "18 pods formed", the scavenger-hunt winners, the best photos, and a thank-you from the organizer. It can be shared as a link (no personal data) or exported as a short video or PDF (P5).

### Feedback (P3)
An emoji rating plus a comment after each activity (optional, one tap), and an end-of-trip survey. Organizers see aggregated results, which also help when they reuse a template.

### Light gamification (P4, opt-in per trip)
A few tasteful badges: *Early bird* (all choices done in the first 24 h), *Explorer* (joined 3 pods), *Shutterbug* (10 photos), *Quiz champion*. No leaderboards for personal info. The organizer can turn it off for formal trips.

---

## For organizers

### Trip creation wizard (P2)
1. Name, dates, destination.
2. **Pick a theme.** Suggested from dates and destination, with a live preview (see [05 · Design system](05-design-system.md)).
3. Optional cover photo. The accent colour is extracted from it automatically.
4. Start from a **template** or blank.
5. Add members (paste a list of emails, import a CSV, or add one by one).
6. Review, then send invitations.

### Timeline builder (P2)
- Drag modules from a palette onto days, and reorder by drag and drop.
- Inline editing with a live member preview.
- Duplicate an activity, or copy it to another day.
- Validation hints ("Lunch has no deadline", "Transport has no seat map but 45 members").

### Completion dashboard (P2)
- Per trip: profiles complete, RSVPs, choices per activity, and acknowledgements.
- Per activity: "8 of 32 haven't chosen a dish". One tap sends a **nudge**, a friendly reminder to just those people.
- Dietary summary across the trip (counts by allergen, diet, and alcohol-free).
- Export: CSV or PDF per activity.

### Day-of control room (P4)
The organizer's live cockpit:
- The current activity with its headcount.
- **Schedule shift:** "We're 20 min late" shifts all of today's remaining activities. The timeline **ripples** forward visually, members are notified, and **affected partners are notified automatically** ("Group now arrives 12:50 instead of 12:30").
- Broadcast a message with read receipts.
- Flip an activity to Plan B, or reveal a surprise.
- See who's late, who's missing, and pod locations (who's on the boat tour).

### Partner management (P2)
- Add a partner (name, type, contact).
- Attach the partner to activities, then choose a scope preset and adjust it.
- Send the link by email (themed) or copy it, optionally with a PIN.
- See when the partner last opened the link and what they changed.
- Revoke or regenerate the link.

### Templates (P4)
- Save any trip as a template (structure, modules, and texts, without members or personal data).
- A template gallery: *Company kick-off*, *Team offsite*, *Ski trip*, *Archipelago weekend*, *Wedding weekend*, *School trip*.

### Expenses (P4)
- Cost per person per activity, or as a trip total.
- Members see what they owe. The organizer marks payments as received.
- A **Swish** payment link or QR code with a prefilled amount and message (Sweden). Bank details for others.
- Optional shared-expense splitting for small private trips.

### Co-organizer collaboration (P2)
Multiple organizers edit at the same time with live updates. Changes are attributed ("Jonas changed the bus time").

---

## For partners (P2)

- Partners open a link on any device. There is no app and no account.
- They see a **purpose-built view** per partner type (the kitchen view, transport view, and so on in [03 · Activity modules](03-activity-modules.md)).
- A **change banner** shows what changed since their last visit.
- They contribute within their scopes: menu, status, documents, slots, chat.
- They get an email when numbers are final or when something important changes.
- They can choose their own language, independent of the trip's language.

---

## School trips (P4)

The same app works for **school trips** (class trips, overnight camps, study visits), with a "school trip" template that switches on safer defaults and adds the features below.

| Who | In the app |
|---|---|
| **Teacher** | Organizer |
| **Other staff and adult chaperones** | **Helpers**: each is responsible for a small group of students (see [02 · Roles](02-roles-and-permissions.md#helper-chaperone)) |
| **Students** | Members with their own login (older students), or **dependents** managed by their guardians (younger students, or students without phones) |
| **Parents and guardians** | **Guardians**: they usually don't travel, but they fill in their child's profile, give consent, and sign the permission slip |

- **Guardian onboarding:** the teacher imports the class list (student name plus guardian emails). Each guardian gets an invitation, fills in the child's travel profile (allergies, diet, **medication and care notes**), sets emergency contacts, gives consent, and **signs the permission slip** (a `sign` action with the exact document version recorded).
- **Permission-slip tracker:** the teacher sees signed, pending, and declined slips per student, and nudges guardians in one tap.
- **Groups and helpers:** the class is split into small groups, each with one or two helpers. A helper sees only their group's needs, emergency contacts, and check-ins.
- **Roll call at every transition:** a [Roll call](03-activity-modules.md#18--roll-call-school-trips-and-large-groups) point or a check-in on transport. Helpers can check off students who don't have phones. A missing student triggers the missing-person flow.
- **Buddy pairs** are on by default.
- **Care reminders for staff:** for example "Elsa: medication at 12:00", shown only to the teacher and Elsa's helper.
- **Guardian updates:** a read-only guardian channel (broadcasts from the teacher) and optional milestone messages ("We've arrived at the hostel", "On the bus home, arriving 16:40"). Guardians see the trip's Journey view and **only their own child's** details.
- **Safe defaults:** member chat off or teacher-moderated, photos visible only inside the trip, a **per-student photo consent** set by the guardian (students without consent are left out of shared photos and Trip Wrapped), no partner names, and contact details hidden between members.
- **Printable fallback:** a one-page itinerary per student, plus a group list for helpers, in case phones run out of battery.
- **Templates:** class day trip, overnight camp, study visit abroad.

---

## Later: AI assistant (P5, optional)

Only if the user decides to include it (see [10 · Open questions](10-open-questions.md)). Possible capabilities:
- Draft an itinerary from a description ("2-day kick-off in the archipelago for 40 people, one dinner, outdoor activities").
- Summarize dietary needs into a kitchen brief in the partner's language.
- Translate free-text notes between members and partners.
- Suggest free-time options near an activity's location.
Personal health data is **never** sent to an AI service without an explicit organizer setting and a data-processing agreement.

---

Next → [05 · Design system](05-design-system.md)
