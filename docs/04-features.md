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
    Wrapped --> Archived: 14 days after the last day, or by an organizer
    Archived --> Wrapped: an organizer reopens it (14 more days)
```

Each state changes what the home screen shows. *Planning* shows a countdown and to-dos. *Live* shows the Journey view focused on the current point. *Wrapped* and *Archived* show memories: the To-dos tab becomes **Memories** (photos and videos). Health snapshots are purged on their own clock (default 30 days after the end, see [08](08-privacy-and-security.md#retention)), independent of archiving.

### Archive and memories (P3)
Built 2026-12-05. **A trip that is over is archived, never deleted.** It stays for the group to come back to at any time, years later: the plan day by day, who was there, and every photo and video, to look at or download. The worker archives a trip 14 days after its last day (time for last uploads and corrections); an organizer can archive sooner, or reopen an archived trip (Trip settings → Archive), which archives it again 14 days later. Finished trips move to **Old trips**, a tab of the bottom bar outside trips, newest first, with an "Archived" or "Just ended" mark (until 2026-12-16 a section called Memories at the bottom of the trip list). Inside, a card says the trip is a keepsake and leads to its photos and videos. What an archived trip refuses (`TRIP_ARCHIVED`): plan changes, answers and choices, groups, invitations, new partner links and partner writes, help requests and shared locations; questions still open show as closed. What stays open: reading everything, adding photos and videos, captions, the cover, withdrawing consent, revoking partner links.

---

## For everyone

### Your trips
Outside trips the bottom bar has **Home**, **Old trips**, New trip (for people who may start trips) and Settings. Home lists the upcoming and current trips, soonest first, as cards in each trip's theme; Old trips (`/trips/past`) lists the trips that are over, newest first, kept with their photos and videos, and Home leads back. On either list, from four trips on, a **search** finds a trip by any word of its name (in any of its languages) or its place, ignoring case and accents ("tromso" finds Tromsø), and **filter chips** narrow by the member's role (Organizer, Group guide, Member; shown when they have more than one) and, among old trips, by year. A search with nothing on its list but matches on the other offers them ("Show 1 old trip"), taking the words along (`?q=`). Built 2026-12-16 (Upcoming and Ended tabs on one screen that morning, replaced the same day after review).

**Appearance.** Settings shows the language (English, Svenska, العربية; since 2026-12-25 the choice is also saved on the account, so emails and notifications follow it), the colour mode (Auto, Light, Dark) and Reduce motion in plain view, not folded away, so switching between light and dark is one tap from any screen; the choice is kept in a cookie and applied at once. Dark mode changes surfaces, cards and bars; pictures keep their own light (the weather scene shows a sunny morning as one, see [Weather](#weather-p3)).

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
| Web Push (installed PWA, iOS 16.4+ / Android / desktop) | Day-of updates, "leave now", delays, reveals. **Built 2026-12-26** ([plan](plans/web-push.md)): every in-app notification also reaches the member's phones, with the bell's title and line in their language | P3 |
| SMS (optional, via a provider) | Critical day-of messages to people without push | P5 |

**Smart reminders:** "Lunch choices close in 24 h", "Leave in 15 min to reach the gathering point", "Your spa slot starts in 30 min". Members control quiet hours and channels per category.

**Notification settings** (built 2026-12-26, [plan](plans/web-push.md)): a *Notifications* screen (`/profile/notifications`, from the Settings sheet and the profile page). *On this phone* turns phone notifications on from a tap, says what stops them (blocked in the browser, needs the Home Screen app on iPhone and iPad) and sends a test. *Email* turns all email on or off. *What you hear about* has five groups, each with *Phone* and *Email*: **Safety and help** (safety checks, help requests, locations shared with you; always on a phone with notifications on), **Changes to the plan**, **Reminders**, **Messages** and **For organizers**. **Quiet hours**, on from 22:00 to 07:00 by each phone's own clock, hold everything but safety and help and changes to a step in the next 12 hours; the rest waits in the bell. The bell always gets everything. A card on My Trip offers phone notifications once, from a week before a trip; *Not now* hides it for 30 days.

**Not too many** (2026-12-26, [plan, section 3.6](plans/web-push.md#36-not-too-many-d7d10)): a phone that buzzes for everything gets ignored, so only what needs the member soon reaches it: safety and help, a change to a step in the next 12 hours, reminders and nudges, messages, a choice to make again, a place that opened up, a meal that was not right. Plans further ahead and organizers' paperwork come by email and wait in the bell. One push per conversation or step every 10 minutes (a burst of changes to today's plan is one push), 2 minutes between ordinary ones, and at most 6 ordinary ones a day, with replies counted apart; what needs the member's answer and organizers' alerts are not limited by the day; changes go only to those the step concerns, and a restaurant's news only to those at the step (only *delayed* and *ready* on the phone). At night an urgent change wakes the phone only for a step before the quiet hours end. Safety checks and help requests are never held back.

**Fewer emails, and a calm morning** (2026-12-26, [plan, section 8](plans/web-push.md#8-next-email-and-sending-d11d14)): changes to steps further than 12 hours away come as one email per trip, 30 minutes after the last one (every 3 hours at most); reminders and nudges close together as one; organizers get one summary an hour of join requests, consents, menus and members' messages. What quiet hours held from the phone comes as one push when they end, if still unread. A transport step's new pickup or drop-off is told like a moved step.

### Chat (P3)
Built 2026-12-21: **Chat** has its own button, a speech bubble beside the bell at the top of every trip screen (on My Trip, next to the bell in the top-start corner), carrying the number of unread messages and moving while there are any (moved there from the Settings menu on 2026-12-22, to be easy to find). Inside, a member chooses between two conversations:

- **Everyone on the trip**: the group chat. Organizers, group guides and members all read and write in it.
- **Organizers only**: the member's private line to the organizers (the owner and co-organizers). Only that member and the organizers read it: for questions or worries one would rather not raise in front of everyone. Organizers see every member's line under *Members' messages*, newest first, and can start one with any member (*Write to a member*).

In a conversation: replies (quoting the message, tap to jump to it), six reactions (👍 ❤️ 😂 😮 🎉 🙏), web addresses as links, day separators and a "New messages" line where the member stopped reading, and messages arriving live. Members **edit** and **delete** their own messages. **An edited message keeps its earlier versions**: "edited · see earlier versions" under it shows each one with when it was written, to everyone in the conversation (at most 20 edits per message). Deleting removes the text and its earlier versions; a "This message was deleted" marker keeps its place. Organizers **pin** messages in the group chat (shown at the top) and **remove** anyone's message ("Removed by an organizer", recorded in the audit log). Archived trips keep their chat to read, but take no new messages; deleting stays possible.

**Notifications:** ordinary group messages notify nobody; the unread counts are enough. A reply tells the person replied to, in the app. A private line tells the other side (the organizers, or the member) in the app when the conversation turns to them or picks up after 15 quiet minutes, and by email only after such a pause, so a live exchange sends no mail. Emails never contain the message, only who wrote and a link.

Still to come: threads per activity and per pod, images, a read-only announcements channel, and the **organizer ↔ partner** channel per partner link (members never see it).

### Polls (P3)
Quick polls by organizers, and optionally by members: date options, activity votes, "where should we eat on Saturday?" Results use animated bars, and options can be anonymous.

### Wish cards (built 2026-12-31)
- Before the trip each member swipes through eight activity cards: a heart for what they would enjoy, a cross for what is not for them. The group and the organizers see how many hearts an activity has, never whose. See the [plan](plans/playful-planning.md#5-wish-cards).

### People at home (built 2027-01-01)
A member lets their parents, partner or a friend follow their journeys, and nothing else of the trip ([plan](plans/people-at-home.md)).
- **A link per person,** in their language, without an account: *Ahmed flies in 2 hours*, *Should be in the air*, *Ahmed has landed*. The plan only ever says *should have*; *landed* is the member's own tap.
- **The member decides** which journeys are shown, and adds those that are not in the plan, such as their own flight to the group.
- **A card on My Trip** asks *On board?* and *Landed?* when it is time. One tap, also without signal; no notification reminds of it.
- **Emails for those who ask for them** on the page: before a journey, when its time changes, and on arrival.
- Organizers can turn it off for a trip. Everything is deleted three days after the trip or the last journey.

### Who's who (P3)
A member directory with photo, name, a short "about me", and fun-fact answers (used by icebreakers and the quiz). Contact details are shown only if the member opts in. It helps people put names to faces before they arrive.

### Trip map (P3)
A **Map** tab in the bottom bar, after the Map screen in `design/Pastel Stockholm Travel App Mockup.png` (built 2026-12-05, redesigned the same day). The map fills the screen under the trip's header in the app's own pastel style (cream land, sky-blue water, mint parks, white streets, few labels; a dusk version in dark mode), drawn from OpenMapTiles vector tiles. Each stop is the activity's glossy bubble, as on the Journey, with its step number. The lines follow the way people actually travel: a walk between stops along the streets (by road when there is no footpath or it is too far to walk), a bus or car transfer along the roads, and a boat along the ferry lines on the water; trains and flights, which no router here follows, are a gentle curve rather than a ruler line. Walks are solid, transfers dotted, both in the theme's colour. The map **opens on the member's next step** (what runs now, or comes next, by the Journey's rule), zoomed in, its bubble larger and glowing with its time and name. Frosted cards along the bottom are the day's stops in order (step, kind, time, walking time and distance once the member has shown where they are, "Get directions", details): swipe them and the map follows, tap a bubble and its card slides in. The cards are the accessible list of the stops. Day tabs float at the top, with "Show where I am" and "Ask a guide" as round buttons. Organizers put a place on the map in the activity editor, by searching (the server asks the geocoder) or by tapping the map.

### Help and location sharing (P3)
Built 2026-12-05. A member who is lost, or who books their own ticket, asks a **guide** for help: from the Map tab, the Settings sheet ("Get help"), or a leg's own-ticket card. Guides are the trip's organizers and its **group guides** (the `helper` role, invited as "Group guide"). They are told in the app and by email, and see the request with a message and a phone number to call back. A lost member can **share their location** for 15 to 120 minutes: it updates from their phone while the app is open (at most every 15 seconds), shows on the guides' map with its accuracy, and disappears when the member stops, says "I'm fine now", or a guide marks it sorted. Only the member, the organizers and the group guides can read a request; it is deleted two days after it last changed.

### Facilities for access and health (P3)
Built 2026-12-05. For senior members and members with medical conditions, who need certain facilities to be there most of the time. The organizer describes, per step, what it offers (Yes / Partly / No, with where it is and how far): **getting around** (step-free access, lift, seats and rest areas, short walk, drop-off and parking, a wheelchair to borrow), **comfort** (toilets, an accessible toilet, shelter, drinking water, a quiet space), **health** (first-aid kit, defibrillator, medical staff nearby, pharmacy, a fridge for medicine, power for medical devices) and **help** (hearing loop, someone to help), plus the ground (flat, gentle slopes, steep, stairs, uneven), how far members walk, and a note. In the trip settings, **Always with the group** lists what the group brings everywhere (a first-aid kit, a defibrillator, a trained guide, a wheelchair, a cool bag for medicine, power, water).

Members add needs to their travel profile (wheelchair, walking slowly, hearing, vision, and, new: a toilet close by, rest breaks, medicine kept cold, a medical device that needs power). Their own device matches needs to facilities: a step's page shows **Matters to you** first (described or not), then what else is there; the Journey's card adds a gentle "Access" line when a step lacks, or only partly has, something they need; and **Access & health** (Settings → This trip) shows the group's support, then step by step the facilities the member follows (their own needs by default), with how many steps offer each. Organizers see, in the plan, which steps do not yet describe what members need ("Describe for members: toilets, step-free access"), and in the editor "2 members need this", from counts only (`facilityNeeds`: per need, from profiles shared with the organizers, never who).

### Sharing a location (P3)
Built 2026-12-05. Any member can share where they are, not only when lost: to find each other at a market, on a hike, after free time. From the Map tab (round button) or Settings ("Share my location"), they choose **who sees it**: their guides (organizers and group guides), everyone on the trip, and/or members they pick by name; and **for how long**: 30 minutes, 1, 3 or 8 hours. The position follows the phone while the app is open (at most every 15 to 20 seconds); a bar on every trip page says who sees it and until when, with Stop. Others see a blue bubble with the member's initials on their map, a "2 people sharing with you" pill with "seen 2 minutes ago", Show and Directions; members chosen by name get one in-app notification. One share per member and trip (`LocationShare`, its ACL lists exactly the chosen audience). Only the latest position is kept; stopping deletes the share, and MongoDB removes a forgotten one ten minutes after its time is up. Archived trips take no new shares.

### Documents vault (P3)
Tickets, boarding passes, insurance, a packing list, and maps, per member and per trip. **Available offline**, with QR codes shown at full brightness. Later (P5): Apple Wallet and Google Wallet passes.
**Tickets in their event** (built 2026-12-05): a document can belong to an activity. Every event with tickets (transport and ticketed activities, or any event that has one) shows a **Tickets** section with the member's own ticket and any group ticket, QR code one tap away. Organizers add each member's ticket (a file or a code) or one for everyone from that section, and see who still has none; a member travelling on their own adds their own.

### Emergency card (P2)
Always one tap away: local emergency number (112 in Sweden, EU-wide), organizer phone numbers, the nearest hospital or emergency room for the current activity's location, and the member's own critical needs ("Severe nut allergy, adrenaline pen in bag"). Organizers can see members' emergency contacts (consented).

### Buddy system (P4)
The organizer pairs members as buddies (or lets them pair themselves). At check-ins, buddies confirm each other, which helps on big trips and school trips.

### Weather (P3)
A forecast per located activity (SMHI for Sweden, Open-Meteo globally). Weather warnings on outdoor activities suggest **Plan B** to the organizer.

**Weather scenes** ([plan](plans/weather-scenes.md), built 2026-12-15): My Trip shows a painting of the city under the weather at the step in focus, with the weather moving over it (rain, snow, leaves on the wind, stars, fog, soft lightning) and the season's branch in the corner. The trip header gives way to the bell and a **weather badge** (icon and temperature; "≈" for typical weather) that opens the **day hour by hour** for the step's place (sunrise and sunset among the hours, "Recorded" for days gone by, "Typical…" beyond the 16-day forecast). Each step's card carries a small pill ("16°C Sunny"), the cards and pills take the weather's tint, and the tab bar is dressed for it (snow caps, moonlight, drops). The scene follows the step in focus once the path settles; after sunset it is night. A trip with no known place shows no weather. The paintings come in **scene sets** of twelve per place (built 2026-12-15): in Trip settings → Weather scenes an organizer uses a set already painted for a place near the destination, or starts a new one and uploads its twelve paintings (spring, summer, autumn and winter days, grey day, rain, snow, fog, storm, clear night, cloudy night, winter night), each with what to paint and when it is shown. A set is reused by every trip that picks it; only the organizer who started it changes it. Without a set, or for a painting not there yet, My Trip shows the cover photo with the weather on top.

### Photos and videos (P3)
A wall of photos and videos per trip and per activity. Members and guides add them (several at once, photos and videos together), and organizers can hide one. Location data is removed on upload: photos are re-encoded, videos are rewritten without their metadata and data streams. They are **kept as long as the trip exists, archived trips included** (built 2026-12-05): each photo keeps a full-resolution original and each video its original stream, both downloadable ("Download original"), and **Download all** gives one ZIP of every original the member can see, in folders per day, with a captions file, so the trip can be kept outside the app too. The wall is ordered by when things happened (the camera's date), videos show their length, play in the lightbox, and get a playable copy when the phone filmed in a format some browsers do not play. Details in [06 · Architecture](06-architecture.md#photos-and-videos-for-the-long-term-2026-12-05).

### Memories & Trip Wrapped (P4)
After the trip, an animated, swipeable **story** in the trip's theme: the cover, "we travelled 214 km", "ate 312 meals", "18 pods formed", the scavenger-hunt winners, the best photos, and a thank-you from the organizer. It can be shared as a link (no personal data) or exported as a short video or PDF (P5).

### Feedback (P3)
An emoji rating plus a comment after each activity (optional, one tap), and an end-of-trip survey. Organizers see aggregated results, which also help when they reuse a template.

### Light gamification (P4, opt-in per trip)
A few tasteful badges: *Early bird* (all choices done in the first 24 h), *Explorer* (joined 3 pods), *Shutterbug* (10 photos), *Quiz champion*. No leaderboards for personal info. The organizer can turn it off for formal trips.

### The guide (P3)
**Built 2026-12-16, rewritten 2026-12-26** ([plan](plans/guide.md)). Help inside the app at `/guide`, public (no sign-in, no trip data), in the app's ten languages, readable offline in the installed app. The start has a search over every topic, the four roles, and the most common tasks:
- **Members**, 20 topics in the order a trip goes: joining, needs, to-dos, meals, travel, packing; the day, the map and the compass, notifications, chat, free time, no signal; the allergy card, help, the safety check; photos, the passport; the account; questions and answers.
- **Organizers**, 15 topics: creating a trip, its look, the plan, choices, people and roles, partners, following the answers, the readiness check, changes, chat, help, the safety check, after the trip, personal data, questions and answers.
- **Group guides** and **partners**, 3 topics each.

A topic answers one question: where it is in the app (*Settings › Packing list*), numbered steps beside the real screen with its parts numbered, what is important, and what to read next. A table says who can do what, from member to organizer. The screens are the app's own, in the reader's language and colour mode, filled from one recording of a fictional trip (`npm run guide:seed && npm run guide:record`, [plan](plans/guide-live-screens.md)); button names come from the app's own messages; `npm run guide:check` (part of `npm run lint`) fails when a topic points to a screen, part or label that no longer exists, or when a language differs from English. Ways in from the app: a **Guide** row in Settings, "New here?" on the invitation page and on an empty trip list, a line after the first consent step, "How this page works" on the partner page, and a "?" beside *When choices close*, the partners intro and *Weather scenes*. Addresses of the first guide (a story in chapters) lead to the matching topic.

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
- Two planners, chosen with a switch at the top of Plan and remembered per device (cookie `to_planner`; the path is the default):
  - **Path** (built 2026-12-16): the member's Journey view (day pages, path, day tabs), with a plus after each day's last step (an empty day has the plus alone); the day opens on it, and a tap opens the step gallery for that day. A step takes its place by time, so one that starts between two others lands between them, and the path glides to a step once it is saved. The step in focus shows a card with its time, place, the first hint and its menu; a tap on it opens the editor. Days outside the trip's dates that have steps get pages of their own. Questions for the whole trip open in a sheet.
  - **List**: the days one under the other, each a list of its steps.
- **Roll for ideas** (built 2026-12-31): in the step gallery a die deals three ideas for the day, each with its reason, and the trip collects *flavours*. Nothing is added by itself. See the [plan](plans/playful-planning.md).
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
