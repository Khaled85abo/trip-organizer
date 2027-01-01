# 03 · Activity modules

[← Index](README.md)

A trip's timeline is built from **activities**. Each activity has a **module type** that decides what the organizer configures, what members see and do, and what a partner can see. Modules are plugins (see [Module architecture](#module-architecture)), so the catalogue can grow without changing the core.

## Shared capabilities (every module)

| Capability | Description |
|---|---|
| **Time window** | Start and end, or "all day". Shown in the trip's time zone, with the member's local time if it differs. |
| **Location** | Map pin plus address, a place photo, and directions deep links (Apple Maps, Google Maps). Optional for some modules. |
| **Description & attachments** | Rich text, images, PDFs. |
| **Participation** | *Everyone* (default), *opt-in with RSVP*, or *assigned* (the organizer picks who). |
| **Capacity & waitlist** | Optional maximum. When someone leaves, the waitlist moves up automatically and the next person is notified. |
| **Actions** | What the point asks of each member: choose a dish, acknowledge, RSVP, answer, upload, or sign. Each action is required or optional and has a deadline. See [Actions](#actions-what-a-point-asks-of-you) below. |
| **Choice deadline** | After the deadline, choices lock. Organizers can still edit. Reminders go out automatically (see [04 · Features](04-features.md#notifications-p2--p3)). The organizer picks it relative to the start (30 minutes, 1 hour or 3 hours before, the evening before at 18:00) or a time of their own, and sees in plain words until when members can change; new meals start at "the evening before". Members see "You can change until …" next to the choice, a chip at the top of their trip for every choice still open, and "Choices closed …" afterwards. |
| **Default choice** | Optional, for a meal's dishes and drinks and for a leg's way to travel: what members who have not chosen get when choices close. Members see it before then ("If you don't choose by …, you'll get …"); at the deadline it becomes their choice, counted by the kitchen and marked as defaulted. |
| **Cost** | Per person, or included. Feeds into [Expenses](04-features.md#expenses-p4). |
| **Partner link** | Attach one or more partners with scopes (see [02 · Roles](02-roles-and-permissions.md#partner-scopes)). |
| **Plan B** | An alternative version (place, time, description) for bad weather. The organizer flips to Plan B with one tap, everyone is notified, and the card does a "flip" animation. |
| **Surprise mode** | Members see only a teaser ("Something special at 15:00 🎁") until a reveal time or a manual reveal. The reveal is a scratch-off or card-flip animation. Partners still see full details. |
| **Status** | `planned` → `upcoming` → `now` → `done`, or `cancelled`. Drives the Journey view (which point is in focus) and animations. |
| **Feedback** | Optional emoji rating plus comment after the activity ends. |
| **People at home** | Only transport steps are ever told to them, and each member decides for their own journeys ([plan](plans/people-at-home.md)). Nothing to set on the step. |

---

## Actions: what a point asks of you

Some points only inform ("Bus leaves 07:00"). Others **need something from the member**: choosing a dish at lunch, or simply acknowledging something. Any activity can carry one or more **actions**. Modules add sensible defaults (a Meal with dish choice adds a `choose` action automatically), and the organizer can add actions to any point.

| Kind | Example | Completed when |
|---|---|---|
| `choose` | Pick your lunch dish, a seat, a spa slot, a pod | A valid choice is saved (module-specific, see each module below) |
| `acknowledge` | "I've read the safety briefing", "I'll bring my swimsuit", "I understand the bus leaves 07:00 sharp" | The member confirms with a **slide-to-confirm** gesture (or a button with assistive tech) |
| `rsvp` | "Join the optional boat tour?" | Yes or no is answered |
| `answer` | "Shoe size for ski rental?", "A question for the speaker?" | A short form is submitted (text, number, or single or multiple choice) |
| `upload` | Photo of an ID card, a signed form | A file is uploaded |
| `sign` | A guardian's **permission slip** for a school trip | The guardian signs: typed name, confirmation checkbox, timestamp, and the hash of the exact document version |

**Every action has:**
- **Required or optional.** A point with a required action stays "open" for that member until the action is done.
- **Deadline,** plus automatic reminders before it.
- **Audience:** everyone, opt-in participants, specific members or groups, or **guardians** (school trips).
- **Who may complete it:** the member, their guardian, or an organizer on their behalf (logged).
- **Fallback at the deadline:** *keep open* (the organizer handles it), *apply a default* (for example "vegetarian dish if nobody chose"), or *mark as declined*.

**Where actions show up:**
- **On the journey path:** a pulsing badge on the point. When the point reaches the focus line, the action appears **inline in the focus card**, so the member picks the dish or slides to acknowledge right there (see [04 · Journey view](04-features.md#journey-view-p2--p3)).
- In the **actions hub** ("My to-dos") with deadlines.
- On the **organizer dashboard** as completion per action, with one-tap nudges.

Completing an action plays a short confirmation (stamp, check, or the theme's micro-celebration), and the point's badge turns into a check.

---

## Step gallery

Built 2026-12-05, grown 2026-12-16 and 2026-12-31. When an organizer adds a step (from the plus at the end of a day on the path planner, from the list planner, or straight after creating a trip, when the gallery opens on the first day), they pick from a **gallery of step kinds**, not from the seven modules. A step kind is a module with a head start and its own live illustration: a *boat trip* is a transport leg by boat, a *zoo visit* a ticketed activity, *fika* a set meal at 15:00, *kayaking* an opt-in activity. The 134 kinds are grouped (Getting there, Food & drink, Sights & culture, Experiences, Sport & active, Outdoors, Wellbeing, Together & info) and searchable in the member's language, accents ignored: every word of the search must match the kind's name, description, group, module or its **keywords** (other words people use, never shown: "subway" and "tube" find the metro, "kubb" finds team games). While searching, each group's chip shows how many of its kinds match. The trip's own steps come first ("Already in this trip"), so a lunch or a ferry is one tap from being repeated on another day; each kind shows how many times the trip already uses its look.

| Group | Kinds (module) |
|---|---|
| Getting there | Meeting point, rest stop, airport check-in (gathering); bus, airport transfer, train, night train, tram, metro, ferry, cruise, boat trip, flight, carpool, rental car, taxi, by bike, on foot, cable car, road trip, electric scooters (transport) |
| Food & drink | Breakfast, brunch, lunch, packed lunch, picnic, fika, something sweet, dinner, gala dinner, barbecue, pizza night, afternoon tea, iftar, crayfish party (meal); food market (free time); food tour, wine tasting (ticketed); drinks (custom) |
| Sights & culture | Museum, art gallery, castle or palace, lighthouse, ancient ruins, botanical garden, planetarium or science centre, theatre or opera, concert or show, festival (ticketed); old town stroll (free time); sightseeing, viewpoint, place of worship, fireworks or light show (custom) |
| Experiences | Zoo visit, aquarium, amusement park, water park, hot-air balloon, cinema, bowling, mini golf, go-karting, arcade or VR, escape room, cooking class, pottery or crafts, watch a game, magic or comedy show, ticketed activity (ticketed); treasure hunt, karaoke, dance night, quiz night, board game night (custom) |
| Sport & active | Kayaking, rafting, surfing, snorkelling or diving, skiing, ice skating, dog sledding, cycling tour, golf, fishing, climbing, zipline or treetop course, horse riding, archery or axe throwing, padel or tennis (ticketed); swimming (free time); sledding, team games, morning run (custom) |
| Outdoors | Bird watching, hike, beach, walking tour, berry and mushroom picking, free time (free time); wildlife safari, whale or dolphin watching, farm visit (ticketed); campfire, camping, watch the sunset, stargazing, northern lights (custom) |
| Wellbeing | Spa, hot springs or hot tub, massage (ticketed); sauna, cold dip, yoga (custom); rest (free time) |
| Together & info | Welcome, safety briefing, farewell (briefing); registration (gathering); meeting, workshop, team building, icebreaker, photo challenge, lend a hand, party, birthday surprise, gift exchange, trip awards, hotel check-in, hotel check-out, group photo, custom step (custom); shopping (free time) |

What not everybody can or wants to do (climbing, rafting, a cold dip, wine tasting) starts as opt-in; the organizer can change it.

**The gallery is also a game** (2026-12-31, [plan](plans/playful-planning.md)): a die deals three ideas for the day, each with its reason, the trip collects flavours, and the members' hearts from their wish cards stand on the tiles. The same kinds, and nothing is added by itself.

Transport modes grew with the kinds: tram, metro, taxi, bike, on foot and cable car join bus, coach, train, ferry, boat, flight and car. The trip map draws a tram or metro leg as rail, a taxi along roads, a bike or a walk along paths, and a cable car as a curve.

The kind decides how the step looks and starts; the module decides what members do. An activity stores its **look** (`art`, one of `stepArts` in `packages/shared/src/modules/steps.ts`); the editor shows the looks of the same family first and all 132 by group behind a button, and the chosen one comes alive. Without a stored look, the module's own art is used (a meal's art follows its kind: coffee for breakfast and fika, candles for dinner). See [05 · Design system](05-design-system.md#live-art) for the illustrations.

## Core modules (from the original brief)

### 1 · Gathering point
*Where and when we meet.*

| | |
|---|---|
| **Organizer configures** | Place (map pin), time, meeting instructions, optional photo of the exact spot ("by the red clock at the main entrance"), organizer phone, check-in window. |
| **Member sees / does** | Big map card with a pulsing pin, a countdown, and a "Get directions" button. Taps **"I'm here"** to check in. Taps **"Running late"** to pick an ETA (5 / 10 / 20 min / custom), which notifies the organizers. |
| **Organizer live view** | Live headcount ring (32 / 45 here). List of who's missing with a one-tap call or ping. List of who's running late, with ETAs. |
| **Partner view** | Usually none. A transport partner can see the gathering time and the headcount. |
| **Delight** | The headcount ring fills with a spring animation. The last check-in triggers a small themed celebration ("Everyone's here! 🎉"). |

### 2 · Transport
*Bus, train, ferry, flight, or car-pool.*

| | |
|---|---|
| **Organizer configures** | Mode, operator, vehicle or line number, departure and arrival points (map route), times, booking reference, optional **seat map** (choose a template such as a 49-seat coach or a 2+2 bus, or draw one), seat-selection on or off, "sit together" requests on or off. |
| **Member sees / does** | Route card with an animated line drawn between stops. Vehicle number shown large ("Bus **742**"). If seat selection is on, an interactive seat map: pick a seat, or send a **"sit with"** request to someone. Can flag needs (*front seat for motion sickness*, *wheelchair space*). |
| **Pairing engine** | Mutual "sit with" requests are matched automatically. The engine assigns seats while respecting pairs and small groups, accessibility needs, and the organizer's locked seats. The organizer reviews the result and can drag and drop to adjust, then publishes. Members get "Your seat: 14B, next to Ahmed 🙌". The same engine powers [table plans](#7--supper--dinner) and [rooming](#8--accommodation--rooming). |
| **Boarding** | Optional boarding check-in, like the gathering-point headcount but per vehicle. |
| **Partner view** (`Transport` preset) | Times, pickup points, headcount per stop, accessibility needs (anonymized), and a status button: *On time / Delayed N min / Arrived*. Status updates are pushed to members. |
| **Car-pool variant** | Drivers offer seats and passengers request them. Shows who rides with whom. |
| **Ways to travel** (built 2026-12-05) | The organizer offers one or more: **group transport** (the vehicle above), **shared rides** (members who drive offer seats; others join a car, or say they are looking for one), and **own ticket** (members book themselves, with a note on what to book and "Ask a guide for help"). With more than one way, or with shared rides, members choose how they travel before choices close, and the organizer can set the way members get if they do not choose. A car fills up to its seats; a driver who offers fewer seats or stops driving keeps the passengers who joined first, and the others are told to choose again. Who rides in a car is shown to that car and the guides; who is still looking, to drivers and guides. |
| **Tickets** (built 2026-12-05) | Each member's ticket, or one for everyone, belongs to the leg and shows in its Tickets section (see [Documents vault](04-features.md#documents-vault-p3)). |
| **Delight** | Seats "pop" when taken in real time. When a pair is matched, their two seats link with a small heart or handshake animation. |

### 3 · Meal (lunch, breakfast, fika)
*Restaurant, menu, choices, and allergies, without the organizer as switchboard.*

| | |
|---|---|
| **Organizer configures** | Restaurant (name, place, contact), seating time, **menu mode**: *set menu* (no choice), *choose a dish per course*, or *buffet*. Optionally invites the restaurant to publish the menu itself. Sets the choice deadline and whether drinks or alcohol preferences are asked. |
| **Menu** | Courses → dishes. Each dish has a name, description, photo, **allergen tags** (the EU-14 list, see below), diet labels (vegetarian, vegan, halal, kosher, gluten-free, lactose-free), and an optional price. Any text can have a translated version. |
| **Member sees / does** | A beautiful menu card. Their profile is checked against each dish: **conflicting dishes show a clear warning** ("Contains nuts. You've listed a nut allergy.") and are sorted last. They choose a dish per course and an optional drink preference (with / without alcohol), and can add a note to the kitchen. The choice can change until the deadline. |
| **Partner view** (`Restaurant` preset) | **Kitchen view.** Counts per dish ("Fish × 18, Veg × 9, Kids' pasta × 3"), a per-guest list of needs with **severity flags** (preference / intolerance / allergy / *severe allergy, carries adrenaline pen*), alcohol-free count, and table or seat references. A **printable kitchen sheet** (A4, large type, allergen icons). A **change banner** ("3 changes since you last looked") shows the changes. The partner can publish or edit the menu and allergen tags and post "Table ready". |
| **Delight** | Choosing a dish flips the card to a "ticket" stamped with the dish name. When all members have chosen, the organizer sees a celebration and the partner gets a "Final numbers ready ✔" email. |

### 4 · Spa / ticketed activity
*Anything where people need a ticket or a time slot.*

| | |
|---|---|
| **Organizer configures** | Venue, place, time, **tickets** (upload one PDF per person or a group ticket, or generate QR codes from a list), "what to bring" checklist, optional **time slots** with capacity (e.g. massage at 14:00 / 14:30 / 15:00, 2 places each). |
| **Member sees / does** | Their personal ticket as a full-screen pass (QR at max brightness, available offline), the location, and the checklist. Books a slot: first come, first served, with a waitlist. |
| **Partner view** (`Spa / activity` preset) | Booked slots with headcount (anonymized by default), accessibility needs, and the ability to define or edit slots and upload tickets. |
| **Delight** | The ticket slides up from a "wallet" like a real pass. The checklist items tick off with small springs. |

### 5 · Mingle / social
*Place, time, and things that get people talking.*

| | |
|---|---|
| **Organizer configures** | Place, time, dress code, optional **icebreakers**: "Find someone who…" bingo, random conversation prompts, or a "two truths and a lie" round. These are built from the fun-fact answers members gave when they RSVPed. |
| **Member sees / does** | Place and time, dress code with an illustration, and their bingo card. They mark a square by scanning another member's QR code or tapping their name. |
| **Delight** | Bingo lines light up. The first full card triggers a group-wide shout-out. |

### 6 · Free time ("your own time")
*Suggestions, plus self-organizing groups (pods).*

| | |
|---|---|
| **Organizer configures** | The time window, curated **suggestions** (hiking trail, bird hide, boat tour, sauna, café, and so on, each with a map pin, duration, difficulty, link, and photo), and whether members may create their own pods. |
| **Pods** | Anyone can propose a pod: "🥾 Hike to the lookout, 14:00, meet at the reception, 6 spots, leader Ahmed". Others join with one tap. Each pod has a capacity, a waitlist, a meeting point, and a **mini-chat**. A suggestion can be turned into a pod in one tap. |
| **Member sees** | The suggestions map and a live board of pods filling up, with who's in each (avatars). |
| **Organizer sees** | Who's in which pod, and who isn't in any. This helps with safety ("Is anyone out on the water?"). |
| **Delight** | Avatars fly into a pod card when people join. Full pods show a "Full 🔥" stamp. |

### 7 · Supper / dinner
Everything in [Meal](#3--meal-lunch-breakfast-fika), plus:
- **Table plan.** The organizer defines tables (round or long, number of seats). The pairing engine places members while respecting "sit with" requests and optional mixing rules ("mix departments", "keep couples together"). The organizer adjusts by drag and drop and publishes.
- **Place cards.** Printable name cards in the trip's theme, with a QR code to the member's table.
- Members see "You're at **Table 4**" with a mini table map showing who's beside them.

---

## Additional modules

### 8 · Accommodation & rooming
Hotel or cabin details, check-in and check-out times, Wi-Fi name and password (tap to copy), breakfast times, house rules. **Rooming**: members send mutual roommate requests, the pairing engine proposes room assignments, the organizer publishes, and each member gets a **room-number reveal** (door-opening animation). The hotel partner sees the rooming list (names only with `names:read`) and accessibility needs.

### 9 · Workshop / session
For kick-offs and conferences. Agenda with speakers (photo and bio), slides or attachments, a **live Q&A** (members submit and up-vote questions), and **live polls** with animated results. An optional room or track if sessions run in parallel; members pick one and capacity is enforced.

### 10 · Guided tour / excursion
Guide info and contact, a route with points of interest on the map, short notes per stop that unlock as the group reaches them, and what to bring. The guide (partner) can post updates and see the headcount.

### 11 · Team challenge
Team builder (random, balanced by rules such as "mix departments", or self-chosen), team names and colours, a **live scoreboard** the organizer updates, and an animated leaderboard with a podium at the end.

### 12 · Scavenger hunt / photo walk
Clues and challenges, optionally pinned on the map and optionally unlocked by time or by arriving near the place. Teams or individuals submit photos or answers. Organizers approve and award points. The leaderboard and photo gallery feed into [Trip Wrapped](04-features.md#memories--trip-wrapped-p4).

### 13 · Quiz night
A live quiz in our own format. The organizer projects the questions on a screen and members answer on their phones. It supports questions about the group itself ("Who has visited the most countries?"), built from RSVP fun facts. Scores, streaks, and a final podium.

### 14 · Party / evening
Dress code (illustrated), **song requests** (members add songs and up-vote them, and the organizer exports the list for the DJ), and a photo-booth prompt.

### 15 · Briefing / safety
Important info everyone must read, such as life-jacket rules, an evacuation point, or a safety talk. It comes with a required **`acknowledge` action** ("I've read this"), which organizers track on the completion dashboard.

### 16 · Departure & return
Checkout reminders, return transport (links to a Transport activity), lost and found (photo plus "is this yours?"), and the end-of-trip feedback survey.

### 17 · Custom block
A generic activity: title, time, place, rich text, attachments, and an optional RSVP, poll, or checklist. It covers anything the catalogue doesn't.

### 18 · Roll call (school trips and large groups)
A point that exists only to confirm that everyone is present, for example before the bus leaves the museum. Helpers check off their own group (for students without phones), or members check in themselves. A missing person starts the **missing-person flow**: their helper and buddy are alerted, their last check-in and pod are shown, and the guardian or emergency contact is one tap away for the organizer. See [04 · School trips](04-features.md#school-trips-p4).

---

## Standard allergen list

We use the **EU 14 allergens** (Regulation EU 1169/2011) as the canonical list, each with a stable code, an icon, and translations (en / sv / ar):

`gluten` · `crustaceans` · `eggs` · `fish` · `peanuts` · `soybeans` · `milk` · `nuts` · `celery` · `mustard` · `sesame` · `sulphites` · `lupin` · `molluscs`

Members can also add free-text intolerances. Diet types: `none`, `vegetarian`, `vegan`, `pescetarian`, `halal`, `kosher`, plus free text.
**Severity levels:** `preference` < `intolerance` < `allergy` < `severe` (with "carries adrenaline pen" flag).

---

## Module architecture

Every module is one entry in a **module registry** in `packages/shared` (schema and logic) and `apps/web` (UI):

```ts
// packages/shared/modules/types.ts (sketch)
export interface ModuleDefinition<Config, Choice = never> {
  type: string;                      // 'meal', 'transport', …
  version: number;                   // for config migrations
  configSchema: ZodType<Config>;     // validated on client AND in Cloud Code beforeSave
  choiceSchema?: ZodType<Choice>;    // what a member can submit
  capabilities: {                    // which shared capabilities apply
    location: boolean; capacity: boolean; choices: boolean;
    partnerPresets: PartnerPreset[]; planB: boolean; surprise: boolean;
  };
  partnerProjection?: (ctx) => PartnerView;   // server-side only: what partners may see
  reminders?: (activity) => ReminderSpec[];   // e.g. "choices close in 24 h"
}

// apps/web/modules/<type>/ (UI)
//   Card.tsx       – timeline card
//   Detail.tsx     – full-screen member view
//   Editor.tsx     – organizer configuration form
//   Partner.tsx    – partner view (if any)
//   Live.tsx       – organizer day-of widget (if any)
```

Rules:
- **One schema, two places.** The same zod schema validates on the client (forms) and in Cloud Code (`beforeSave`), so invalid config can never be stored.
- **Partner projections run on the server only** and return plain objects. They never return Parse objects.
- **Versioned config.** Each module ships migrations from `version n` to `n+1`.
- **Adding a module** means adding one folder per app, registering it, adding its i18n keys in English (`npm run i18n:translate -- --all` drafts the other languages), and adding one Playwright smoke test. No core changes.

---

Next → [04 · Features](04-features.md)
