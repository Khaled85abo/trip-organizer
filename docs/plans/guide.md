# Plan · The guide: a story for members, a handbook for organizers

Status: **built** (2026-12-16), except the printables, the "Try it" panels, the reference cards, D6 and links in the emails: see PROGRESS.md, "The guide". Decisions in 1.2 confirmed 2026-12-15 (all as recommended). Changes on the way: desktop captures are 1024 × 768 (the app's column left 1280 mostly empty); clips are recorded in light mode only; until "Try it" exists, clips show those moments.

## 1. Goal and scope

Anyone who opens the guide knows **what to do next within a minute**. Members learn by following a story, one person's trip from the invitation to the memories. Organizers get a walkthrough of their first trip and reference cards to come back to. Every section **starts with a picture** and the text supports it, not the other way round.

What makes it state of the art:

| Quality | How |
|---|---|
| **Always true** | Screens are captured from the real app by a script, so a changed screen means running one command, not a redesign. Button names in the text come from the app's own messages (`<Ui k="…">`), so they cannot drift. A check fails when a chapter points at a screen, clip or label that no longer exists. |
| **Story first** | Members read *Ahmed's weekend on Sandhamn*: 11 short chapters, each a painted scene, a few lines of story, the real screen and "Your turn". |
| **Visual first** | Annotated screens with numbered hotspots, short looping clips of gestures, diagrams drawn in the app's glossy style, the painted weather scenes, live icons. |
| **Hands on** | Three "Try it" panels run real components on made-up data (no account, nothing saved). |
| **Found in context** | Linked where people get stuck: the invitation, the consent step, the trip list, the editors, the kitchen view. |
| **For everyone** | English and Swedish, light and dark, reduced motion, RTL-ready for Arabic, WCAG 2.2 AA, readable offline in the installed app. |

### 1.1 Who it is for

| Reader | What they get | Size |
|---|---|---|
| **Members** | The story, plus a 60-second version | 11 chapters, about 8 min |
| **Organizers and co-organizers** (the trip's admins) | "Sara's first trip" in 9 steps, then reference cards | 9 steps + about 14 cards |
| **Group guides** | One chapter: what they see beyond a member | 1 chapter |
| **Partners** (restaurant, bus, spa) | One card for the kitchen view, also as a printable A4 | 1 card |

**Not in the guide:** platform operators (covered by [deployment.md](../deployment.md) and the [Parse Dashboard handbook](../tools/parse-dashboard-handbook.md)), and anything **not built yet**: chat, polls, feedback, push notifications, offline trip data, the calendar feed, the launch themes (3.3), school trips with guardians and permission slips, groups for guides, followers. The guide never says "coming soon". A chapter is added when its feature ships.

### 1.2 Decisions (confirmed 2026-12-15, all as recommended)

| # | Question | Recommendation | Alternatives |
|---|---|---|---|
| D1 | Where the guide lives | **Inside the app at `/guide`**: public (no sign-in, no trip data), in the Home theme, readable offline in the installed app, with printables made from it | A published web page outside the app; a PDF; Markdown in `docs/` (none of these can show live components or stay current by themselves) |
| D2 | Story hero and cast | **The personas from [01 · Vision](../01-vision.md)**: Ahmed (member: coeliac, no alcohol), Sara (organizer), Jonas (group guide on the day), Lena (the kitchen). The story is told in the third person; "Your turn" speaks to the reader | A nameless "you" story; new characters |
| D3 | The story's world | **The demo trip**: gathering at Strömkajen, the boat to Sandhamn, lunch, free time with pods, spa, dinner, the boat home. **Invented names** for businesses (the seed's Sjökrogen and Seglarhotellet are real places) | A city trip in Stockholm itself |
| D4 | Scenes behind each chapter | **The painted weather plates**, and the weather tells the time passing: a cloudy weekday for the invitation, sunrise on the trip morning, rain when the plan changes, fog when Ahmed is lost, snow months later (see 3.3). The temporary Stockholm set works now; a painted Sandhamn set would replace it | One static illustration per chapter (needs new art) |
| D5 | People in pictures | **No drawn people.** Persona photos would look like real people; the app shows initials in its avatars, so the guide does too. Places, objects and the phone carry the story | Commissioned character art |
| D6 | "Try it" panels | **Three**: the consent step showing what the kitchen sees, the dish picker with "Suits me", a small Journey to scroll and swipe. If a component cannot run on made-up data without much rework, it becomes a clip | None (clips only); more panels |
| D7 | How the text is written | **MDX per language** (`content/guide/en/…mdx`, `sv/…`): prose with components such as `<Screen>`, `<Clip>`, `<Ui>`. Adds `@next/mdx` | Chapters as TSX with every paragraph in the messages files (no new dependency, but long prose in JSON is hard to write and review) |
| D8 | Languages at launch | **English and Swedish**, with screens captured in each language. The Swedish needs a native speaker's read-through, as the rest of the app does | English first |
| D9 | Hints inside the app (coach marks such as "swipe for tomorrow" on first use) | **Later, as a separate plan.** The guide comes first; hints can then link into it | Now, as part of this plan |

## 2. The guide at a glance

```mermaid
flowchart TD
  hub["The guide<br/>Who are you on this trip?"]
  hub --> M["I'm going on a trip<br/>Story: Ahmed's weekend on Sandhamn<br/>11 chapters, about 8 min"]
  hub --> O["I'm organizing<br/>Handbook: Sara's first trip<br/>9 steps + reference cards"]
  hub --> G["I'm a group guide<br/>1 chapter"]
  hub --> P["I'm a partner<br/>1 card + printable A4"]
  M --> M60["In a hurry? The 60-second version"]
  O --> R["Reference cards: the seven step types,<br/>deadlines, roles, partners, privacy,<br/>weather scenes, archive"]
```

The hub (phone, 390 px):

```
┌─────────────────────────────────────┐
│  ░░ painted scene, live weather ░░  │
│  The guide                          │
│  Everything about your trip, shown  │
│  ( Search the guide             )   │
│                                     │
│  [art]  I'm going on a trip      ›  │
│         Ahmed's weekend · 8 min     │
│  [art]  I'm organizing           ›  │
│         Sara's first trip · 9 steps │
│  [art]  I'm a group guide        ›  │
│  [art]  I'm a partner            ›  │
│                                     │
│  Print: organizer checklist ·       │
│  partner card · member pocket card  │
└─────────────────────────────────────┘
```

Signed-in readers who open the guide from a trip land on their role's path straight away; the hub stays one tap back.

## 3. Members: *Ahmed's weekend on Sandhamn*

### 3.1 A chapter

```
┌─────────────────────────────────────┐
│ ‹ Story            3 of 11          │
│ ┌─────────────────────────────────┐ │
│ │ ░ painted scene: clear night ░  │ │
│ │   Tell them once                │ │
│ └─────────────────────────────────┘ │
│  Ahmed has explained his coeliac    │
│  disease to every kitchen he has    │
│  met. This time he types it once…   │
│                                     │
│  ┌──────────┐  ① Diet               │
│  │ ①        │  ② How serious        │
│  │   real   │  ③ Adrenaline pen     │
│  │  screen ②│                       │
│  │      ③   │                       │
│  └──────────┘                       │
│  Your turn                          │
│  1. Settings › Dietary preferences  │
│  2. Tick what you can't eat         │
│  Good to know: the kitchen sees     │
│  "Guest 12", never your name.       │
│  ─────── swipe for chapter 4 ────── │
└─────────────────────────────────────┘
```

Rules for every chapter: one painted scene, at most about 150 words of story in short paragraphs, one real screen (or a clip) with at most four hotspots, "Your turn" in at most three steps with the app's own button names, and an optional "Good to know". Chapters are swiped like the Journey's days, and each has its own address, so the app can link to it.

### 3.2 Storyboard

| # | Chapter | What happens | Screens and visuals | Teaches |
|---|---|---|---|---|
| 1 | **An invitation from Sara** | Sara's email arrives; the link opens the trip in its own theme | Invitation email, invitation page · clip: page → Join | What the invitation is; nothing to install or remember |
| 2 | **Six digits** | Join sends a code; Ahmed types it, adds his name, puts the app on his home screen | Email step, code step, install card · clip: six digits auto-submit | No password; install the app |
| 3 | **Tell them once** | Consent in plain words; gluten as a severe allergy, no alcohol, a toilet close by | Consent step, dietary rows with "How serious…", access needs · diagram D2 · **Try it**: switch consent and see what the kitchen sees | Privacy; enter once, change any time |
| 4 | **Things that need you** | The To-dos ring shows 3 open; the chips at the top of My Trip; each one's "by Mon 08:00" | To-dos, choice chips · diagram D3 | Deadlines; what happens if you don't choose; the celebration at 100 % |
| 5 | **Choosing lunch** | "Suits me" hides nothing but sorts the gluten dishes last with "Contains…"; he picks the fish | Dish picker, "Your choice is saved!" · clip: filter, pick, saved · **Try it**: the dish picker | Choices, conflicts, changing until the deadline |
| 6 | **How will you get there?** | The boat, a shared ride or an own ticket; a colleague offers seats from Solna | Travel options, ride offer, "Confirm choice" | Ways to travel, ride sharing, asking a guide about tickets |
| 7 | **The morning of the trip** | The app opens on "Gathering at Strömkajen"; the path, the card in focus, "Your part", the weather badge, the map along the waterway | My Trip with its scene, hourly sheet, Map with Get directions, ticket QR · clip: scroll the path, swipe to Day 2 · **Try it**: a small Journey | Daily use: Now, day tabs, Jump to now, map |
| 8 | **A free afternoon** | Suggestions; "Kayak to the lighthouse · 4 spots"; a spa slot | Free-time cards, pod board, slots · clip: join a pod | Pods and slots |
| 9 | **The plan changes** | Wind delays the boat home 20 minutes; Ahmed's phone shows it before anyone says it | Notifications, "What's new", the moved time on the path | The app is the one source of truth |
| 10 | **Lost on Sandhamn** | Ahmed takes the wrong path in the fog; "I'm lost", sharing for 30 minutes; Jonas sees him on the map; "I'm fine now" | Help sheet, sharing bar, the guide's map, the emergency card (one tap away in Settings) | Help and safety, calmly |
| 11 | **Memories** | Months later, on a snowy evening, the trip is in Memories: photos, videos, who's who, Download all | Photos & videos wall, keepsake card, Memories in the trip list | Nothing is lost; the trip stays to revisit |

**The 60-second version:** three cards: *Join with the code from your email* · *Tell us your needs once* · *On the day, open My trip*. Each card has one picture and links to its chapter.

### 3.3 The story's weather

The scene above each chapter is a painted plate with its live layer (rain, fog, snow, stars), still under reduced motion. The weather moves with the story:

```mermaid
timeline
    title Ahmed's weekend on Sandhamn
    section Two weeks before
        Cloudy weekday : 1 · An invitation from Sara : 2 · Six digits
        Clear night : 3 · Tell them once
    section The week before
        Partly cloudy : 4 · Things that need you
        Clear day : 5 · Choosing lunch
        Windy : 6 · How will you get there?
    section The trip
        Sunrise at Strömkajen : 7 · The morning of the trip
        Sunny afternoon : 8 · A free afternoon
        Rain and wind : 9 · The plan changes
        Fog : 10 · Lost on Sandhamn
    section Months later
        Snowy night : 11 · Memories
```

## 4. Organizers: *Sara's first trip*

### 4.1 Part one: your first trip in 9 steps

A checklist with a progress ring, framed by Sara planning her team's kick-off. Organizers often plan on a laptop, so this part shows **desktop screens** where the screen is wide (plan, dashboard, partners) and phone screens elsewhere. On desktop the steps run down the side and stay in view.

| Step | What Sara does | Visuals | Done when |
|---|---|---|---|
| 1 **Start the trip** | The wizard: name, dates, time zone, destination, a theme from live previews, invitations by paste or CSV, review | Clip through the wizard; the theme picker in each theme | The trip exists and the step gallery opens |
| 2 **Make it look like your trip** | Cover photo and its accent; theme and mode; weather scenes: use a set painted nearby or paint the twelve plates | Cover before and after; diagram D6 | My Trip shows the cover or the scene |
| 3 **Build the plan** | The step gallery (36 kinds, live art); one editor per step type; the place picker; facilities; duplicate, copy to another day, cancel; plan hints | Gallery with hotspots; one reference card per step type (4.2) | Each day has its steps with places |
| 4 **Set choices and deadlines** | "When choices close" presets; a default for those who don't choose; trip-wide questions with fallbacks | Diagram D3; the editor's plain sentence ("Members can choose and change until…") | Every choice has a deadline and a default |
| 5 **Invite people** | People page: invite, roles (member, group guide, co-organizer), resend, revoke, approve | Diagram D1; People with hotspots | Everyone is invited |
| 6 **Bring in partners** | A preset, its scopes, the link shown once, the PIN when names are on, the email | **Side by side: Sara's lunch and Lena's kitchen view** · diagram D5 | Each partner has a link |
| 7 **Watch it fill up** | Dashboard: answers per step, one-tap nudges, the dietary summary, Access & health, CSV and the printable report | Dashboard with hotspots · clip: a nudge | Required answers near 100 % |
| 8 **On the day** | Move a time (members and partners hear it); "1 person needs help"; the map with people sharing; hiding photos | Clip: change a time, then the member's notification | The trip runs from the app |
| 9 **After the trip** | Archived 14 days after the last day, or by hand; reopen; health data removed after the retention days; Download all | Diagram D4 | Memories are kept, health data is gone |

### 4.2 Part two: reference cards

One card per topic, each a picture first, then "what you set · what members see · what partners see".

| Card | Content |
|---|---|
| Gathering, Transport, Meal, Free time, Ticketed, Briefing, Custom | One card per step type: the editor with hotspots next to the member's screen, and the partner's view where there is one |
| Choices, deadlines and defaults | Presets, reminders the day before, what members get at the deadline (D3) |
| Roles | Organizer, co-organizer, group guide, member: who sees what (D1), the matrix of [02 · Roles](../02-roles-and-permissions.md) simplified to what exists |
| Partners and scopes | Presets per partner type, each scope as a check, PINs, expiry, revoke and regenerate (D5) |
| Privacy | Consent, what partners see without names, the audit, retention (D2) |
| Access and health | Facilities per step, "Always with the group", coverage |
| Weather scenes | Using a set, painting the twelve plates, which weather shows which plate (D6) |
| Photos, documents, tickets | Moderation, the document vault, "Add one for everyone" |
| Archive and memories | The trip's life (D4), reopening, downloads |

### 4.3 Group guides and partners

- **Group guide, "Jonas on the pier":** everything a member sees, plus help requests ("1 person needs help", message, last seen, Show on map, Directions, Call, Sorted) and members who share their location on the map. Says plainly that a group guide sees every help request on the trip (groups are not built yet).
- **Partner, "Lena's kitchen":** what the link opens; headcount, counts per dish, the alcohol-free count, needs per guest number with severity and the adrenaline pen; the "since you last looked" banner; publishing the menu; posting a status; the printable kitchen sheet; the PIN and when the link expires. Linked from the partner email and from a small "How this page works" on the kitchen view.

### 4.4 Printables (A4, print styles like the existing report)

- **Organizer checklist:** the 9 steps with tick boxes.
- **Partner card:** the kitchen view in one page, Swedish or English.
- **Member pocket card:** "Three things before the trip" with a QR code to the story (drawn as SVG, as documents already do), for organizers to hand out or attach.

## 5. The visual toolkit

| Visual | What it is | How it is made | Used for |
|---|---|---|---|
| **Real screens** | The app at 390 × 844 (and 1280 for organizer screens), in a drawn phone or browser frame (generic, no brand hardware) | Captured by Playwright from the guide seed, per language, light and dark (served by the reader's mode) | Every chapter and card |
| **Hotspots** | Small numbered glossy dots on a screen, with a list beside it | Elements carry `data-guide="…"`; the capture records their boxes as percentages, so dots stay on target when the screen changes | Explaining a screen's parts |
| **Clips** | 3–8 s loops of a gesture, with a soft dot showing the finger | Captured as frames at full resolution, encoded with ffmpeg (already a server dependency) to MP4 and WebM with a poster, about 600 kB at most | Swipes, slide to confirm, choosing, joining a pod |
| **Try it** | Real components on made-up data; nothing is saved | Components rendered with fixture data in the guide | Consent, dish picker, a small Journey (D6) |
| **Painted scenes** | The weather plates with their live layer | `WeatherScene` and `WeatherLive` reused | Chapter headers, the hub |
| **Diagrams** | Drawn in the app's glossy style, translated, mirrored in RTL | SVG components | D1–D6 below |
| **Art and live icons** | The app's own illustrations and icon library | `components/art`, `AppIcon` | Lists, cards, steps |

**Diagrams:**

| # | Diagram | Shows |
|---|---|---|
| D1 | Who's who on a trip | Organizer, co-organizer, group guide, member, partner, and what each one can do |
| D2 | Where your allergy goes | Ahmed's profile → consent → Sara sees the name and need; the kitchen sees "Guest 12 · Gluten · severe"; other members see nothing |
| D3 | A choice's life | Open → reminder the day before → closes → the default for those who did not choose |
| D4 | A trip's life | Planning → Live → Wrapped → Archived after 14 days → reopen for 14 more |
| D5 | What a partner link can do | Each preset with its scopes as checks |
| D6 | Twelve plates | Which weather and season shows which painted plate |

**Style rules** (from the design direction): pastel and glossy like the mock-ups, small elegant icons, nothing alarming always in view (the help chapter stays calm and the emergency card is shown one tap away, as in the app), motion that follows the finger, a still picture under reduced motion, alt text on every screen written for its language, captions on every clip.

### 5.1 How screens and clips are made

```mermaid
flowchart LR
  seed["Guide seed<br/>personas, trip, photos,<br/>scene set"] --> stack["Dev stack<br/>clock frozen,<br/>weather fixed"]
  shots["Shot list<br/>e2e/guide/shots.ts"] --> cap["Playwright capture<br/>npm run guide:capture"]
  stack --> cap
  cap --> img["Screens<br/>WebP, en and sv,<br/>light and dark"]
  cap --> spots["Hotspots<br/>anchors.json"]
  cap --> clips["Clips<br/>MP4, WebM, poster"]
  img --> mdx["Chapters in MDX"]
  spots --> mdx
  clips --> mdx
  mdx --> check["check-guide<br/>ids, labels, alt text,<br/>en matches sv"]
```

- **Guide seed** (`scripts/seed-guide.ts`): the personas with `.test` addresses, invented business names, a cover photo, the temporary Stockholm scene set, a few photos, dates set from the frozen clock, so "in 2 days", "Now" and deadlines read the same on every capture.
- **Shot list** (`e2e/guide/shots.ts`): for each shot its id, user, route, steps to get there, language, mode, viewport and the anchors to record. The capture runs with reduced motion for stills (live icons show their drawn pose) and with motion for clips.
- **Output:** `apps/web/public/guide/<locale>/<mode>/<id>.webp` at 780 px wide, `clips/<locale>/<id>.mp4|webm` with a poster, and `anchors.json`. Committed like the icon library, so the guide builds without the stack. Estimate: about 60 screens × 2 languages × 2 modes at about 50 kB, plus 12 clips per language: about 15 MB.
- The capture is also a test: if a button moved or a flow broke, the capture fails and says which shot.

## 6. Where it lives and how people find it

| Route | Content |
|---|---|
| `/[locale]/guide` | The hub, with search over headings (accents ignored, like the step gallery) |
| `/[locale]/guide/story` and `/story/<chapter>` | The member story, and the 60-second version |
| `/[locale]/guide/organizer` and `/organizer/<step or card>` | The handbook |
| `/[locale]/guide/group-guide`, `/[locale]/guide/partner` | The two short guides |
| `/[locale]/guide/print/<sheet>` | The printables |

Outside the `(app)` group, so no sign-in; no trip data is read. `noindex` until the product name (Q1) is settled.

| Entry point | Link |
|---|---|
| Settings sheet | A **Guide** row (where the mock-up has "About This App") → the reader's own path |
| Invitation page and invitation email | "New here? See how it works" → the 60-second version |
| After the consent step (first time) | A card "Take the 8-minute story" → chapter 4 onwards |
| Trip list of an organizer without trips | "Planning your first trip?" → handbook step 1 |
| Editors: partner scopes, menu, "When choices close", facilities, weather scenes | A small "?" → the matching reference card |
| Kitchen view and partner email | "How this page works" → the partner card |
| Help sheet | Nothing added: it stays calm and quick |

**Offline:** the production service worker precaches the guide's pages and the member story's pictures (clips stream when online), so an installed app can open the story without signal.

## 7. Content and languages

- `apps/web/content/guide/<locale>/<chapter>.mdx` with front matter (title, tagline, art, weather state, reading time) and components: `<Scene>`, `<Screen id>`, `<Clip id>`, `<Try demo>`, `<Diagram id>`, `<Steps>`, `<Ui k>` (the app's label for a message key, e.g. **Confirm choice**), `<GoodToKnow>`.
- Voice: the app's plain, friendly English; story in the present tense; "you" only in "Your turn".
- `scripts/check-guide.mjs` (run by `npm run lint` with the i18n check): both languages have the same chapters and the same screen, clip, diagram and label ids; every id exists; every screen has alt text.
- Swedish screens in the Swedish guide. The Swedish text is flagged for a native speaker's read-through.
- Arabic later: frames, hotspots and diagrams mirror already; captures for `ar` come with Arabic.

## 8. Build order

| Step | Work |
|---|---|
| 0 | Decisions in 1.2 confirmed |
| 1 | Guide seed: personas, invented places, photos, the scene set, frozen dates |
| 2 | `data-guide` anchors on the screens the guide shows; the capture spec and shot list; stills and hotspots for the first ten shots |
| 3 | The guide's frame: routes, MDX, `Screen` with frame and hotspots, `Clip`, `Scene`, `Steps`, `Ui`, the hub, the chapter pager, search, print styles |
| 4 | Member story in English: chapters 1–11, the 60-second version, their clips |
| 5 | Diagrams D1–D6 |
| 6 | Organizer handbook in English: the 9 steps (desktop captures) and the reference cards |
| 7 | Group-guide chapter, partner card, the three printables |
| 8 | The three "Try it" panels (or clips where a panel costs too much, D6) |
| 9 | Swedish: text and captures |
| 10 | Entry points in the app and the emails; offline precache |
| 11 | Docs (README, 04 "The guide", PROGRESS) |

## 9. Checks (only what changes)

- `check-guide` (ids, labels, alt text, en and sv in step).
- Unit tests for the new components: hotspot placement and keyboard order, clips paused off screen and a poster under reduced motion, the pager, search.
- The capture spec itself, against the dev stack.
- axe on the hub, a story chapter, a handbook step and a printable at 390 and 1280 px, dark mode and pseudo-RTL.
- `messages.test.ts` for the new keys; the guide working offline in a production build.

## 10. Risks and notes

- **Screens still change** (weather step 7, Phase 3.3–3.7). Recapturing is one command; a chapter waits only for features that exist.
- **Saying more than the app does.** Each chapter is checked against PROGRESS's "Open" lists before it is written (for example: group guides see every help request; sharing a location needs the app open; sessions end after a quiet day).
- **"Try it" cost.** The Journey and the dish picker read trip data through queries; running them on made-up data may need a small fixture provider. If it grows, the panel becomes a clip.
- **Weight.** About 15 MB of committed media; pictures load lazily at the size shown, clips only when on screen.
- **New dependency:** `@next/mdx` (D7).
- **Fiction only.** Personas, `.test` addresses, invented businesses, initials instead of faces; no real data in any capture.
- **The story's plates show Stockholm** while chapters 8–10 happen on Sandhamn; a painted Sandhamn set would fit better.
