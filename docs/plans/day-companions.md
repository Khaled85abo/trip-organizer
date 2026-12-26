# Plan · The first eight ideas: companions for the day

Status: **built** (2026-12-25), pushed to dev as 5bdd85b. The user picked the eight ideas the [feature ideas](../11-feature-ideas.md#recommended-first) recommend first and said "start with these". The user confirmed every decision as recommended (2026-12-25, [section 10](#10-decisions)). Built in the main session, one idea at a time, in the order of [section 11](#11-build-order); two read-only reviewers checked the result at the end (the user allowed up to three agents). What is left is in [section 14](#14-not-done-yet).

| Order | Idea | Where |
|---|---|---|
| 1 | [I17](../11-feature-ideas.md#i17--allergy-card-in-the-local-language) Allergy card in the local language, with the meal check | [Section 2](#2-allergy-card-i17) |
| 2 | [I14](../11-feature-ideas.md#i14--good-morning-and-tonight-for-tomorrow) + [I15](../11-feature-ideas.md#i15--today-on-the-lock-screen) Morning card and today on the lock screen | [Section 3](#3-morning-card-and-lock-screen-i14-i15) |
| 3 | [I16](../11-feature-ideas.md#i16--find-the-group) Find the group | [Section 4](#4-find-the-group-i16) |
| 4 | [I2](../11-feature-ideas.md#i2--a-packing-list-that-knows-the-trip) Packing list | [Section 5](#5-packing-list-i2) |
| 5 | [I21](../11-feature-ideas.md#i21--safety-check) Safety check | [Section 6](#6-safety-check-i21) |
| 6 | [I6](../11-feature-ideas.md#i6--the-plan-checker) Plan checker | [Section 7](#7-plan-checker-i6) |
| 7 | [I24](../11-feature-ideas.md#i24--trip-passport) Trip passport | [Section 8](#8-trip-passport-i24) |
| 8 | [I28](../11-feature-ideas.md#i28--painted-postcards) Painted postcards | [Section 9](#9-painted-postcards-i28) |

## 1. What they share

- **The destination's country** (`packages/shared/src/places/countries.ts`). The trip stores a place name and a position, never a country. The trip's time zone names one, though: `Asia/Damascus` is Syria, `Europe/Stockholm` Sweden. A table of time zones gives the country, and a table of countries gives its language among the app's ten, its plug types and its voltage, and whether Friday prayer and Ramadan shape the day. Nothing is looked up online, so it works offline.
- **The trip's screens on the phone.** The allergy card, find the group, the packing list and the passport join the screens the service worker keeps ([offline plan](offline.md), step 3), so they open without signal.
- **The design language** of [design/](../../design/): `PageHero`, `RowCard`, `Notice`, the live step illustrations, the feature icons (allergies, directions, baggage, safety, achievements, battery, weather). Nothing alarming stays in view: the safety question appears only while a check is open.
- **Words in ten languages.** New text is written in English and translated in the session (no API key on this machine), recorded with `npm run i18n:translate -- <language> --mark`. The allergy card's own sentences need the native review that is already open for eight languages.

## 2. Allergy card (I17)

- **The card** (`/trips/{id}/allergy-card`): full screen, black on white, in the destination's language, with the member's own language below. It is built from the travel profile: each allergen with its severity ("I have a severe allergy to peanuts. Even a trace is dangerous."), the adrenaline pen, intolerances, the diet, and "Please check every ingredient. Thank you." The screen stays on (Screen Wake Lock). A row of the ten languages lets the member switch the top language. The emergency card is one tap away, and the emergency card links back.
- **Its words** (`lib/allergyCard/phrases.ts`) are in all ten languages in the page's code, so the card works offline and in any interface language. The allergen names are the ones the message catalogues already use, which a test checks. A language not yet reviewed by a native speaker says so on the card, in the member's language.
- **The meal check.** After a meal the member took part in, a member with dietary needs gets one question on the step: *My meal was right* or *Something was wrong*, with an optional line. Organizers see the answers on the dashboard; the kitchen's link sees only the number of problems reported for its meal. The line is health data: only organizers read it, and it is deleted with the trip's health data.
- **Later:** the camera spotter (D2).

## 3. Morning card and lock screen (I14, I15)

- **The day's card** on My Trip, built on the phone from the timeline, the weather and the to-dos (`lib/day/brief.ts`, pure and tested):
  - **In the evening** (from 18:00, or once the day's last step has ended) it is about tomorrow: tomorrow in three lines, an alarm suggestion (30 minutes before the first step, rounded down to five), what to have ready (from the packing rules of tomorrow's steps: swimsuit, tickets, passport), and tomorrow's weather.
  - **In the morning** (from 04:00 until the day's first step starts, at most until noon) it is about today: what to wear for the weather at the day's steps ("4 °C at the ferry, 14 °C at noon: layers"), the one to three things the day asks ("Lunch choice closes at 10:00"), and the sunset when an outdoor step ends after it.
  - It folds away with a tap and comes once per day and kind, never as a stream (remembered on the phone).
- **Today as a picture** (`lib/day/lockScreen.ts`): the day's steps, times and places and the organizers' number, drawn in the trip's colours at the phone's screen size, with the top left clear for the clock. It is saved through the share sheet (or downloaded where there is none). The day card offers it. When the day's plan changes after a picture was saved, the card says *Today changed. Save a new one?*

## 4. Find the group (I16)

- **Compass** (`/trips/{id}/find`): a big arrow points to the meeting point with the distance. It uses only the phone's position and compass, so it needs no map and no signal. The targets: the next meeting point with a place, then the next step with a place, then any guide who shares their position with the member (through the existing location share). Within 20 m it says *You're here* and offers *I'm here*, which stamps the step in the passport.
- **Beacon**: the whole screen in the trip's colour with its icon, pulsing slowly, the screen kept on. At night it flashes slowly instead. Never faster than one cycle a second (WCAG 2.3.1 allows three flashes a second); under reduced motion a steady glow.
- **Privacy:** nothing new is stored or sent.
- The bearing, distance, heading and arrival maths is pure and tested (`lib/find/bearing.ts`).

## 5. Packing list (I2)

- **Built from the plan** on the phone (`lib/packing/rules.ts`, pure and tested), each item with the reason and the first day it is needed:
  - **Steps**: kayak or boat trip (clothes that may get wet and a change), spa or sauna (swimsuit, flip-flops), hike, walk or ski (good shoes or boots), gala dinner or party (something smart), flights (passport, ID), ticketed steps (the tickets, and the organizer's *what to bring*), the beach (swimwear, sun cream).
  - **Weather**: rain at a step outdoors (rain jacket), below 5 °C (warm layers), below −5 °C (hat, gloves), above 25 °C in sun (sun cream, hat, water bottle).
  - **Facilities**: no drinking water at a step (a water bottle), no shelter outdoors with rain (rain jacket).
  - **The member's needs**, from their own profile, on their phone only: adrenaline pens (two), a cool bag for medicine, the charger for a medical device, the allergy card saved.
  - **Destination**: its plug types and voltage, and an adapter.
- **Shared items** (`PackingItem`): organizers list what the group needs once; each item can be claimed by one member ("Elif brings the speaker"), and the claimer can give it back.
- **Ticks** stay on the phone, per account and trip, and work offline. The evening card lists what is not ticked for tomorrow.

## 6. Safety check (I21)

- **Starting** (`/trips/{id}/safety`, organizers and helpers): *Start a safety check* with an optional line ("Fire near the hotel"). One check is open per trip at a time. Every member is told in the app and by email (Web Push is not built yet, [roadmap](../09-roadmap.md) 3.6).
- **Answering**: while a check is open and the member has not answered, every trip screen shows one full-screen question, **Are you safe?**, with *I'm safe* and *I need help*. *I need help* opens a help request with the member's location if they allow it, so guides see it on the map as today.
- **The list** fills live: *Needs help*, *No answer yet* (a call button when the member shares a phone number, and, for organizers, their emergency contact when they consented to share it; that read is audited), *Safe*. Whoever may start a check (organizers and group guides) may close it; answers are deleted two days later. Group guides reach it from the Settings sheet's trip tiles, organizers from *Organize*. One check is open per trip, guarded by a lock and a unique index.
- **Later:** guardians (P4) and the travel advice watch (D10).

## 7. Plan checker (I6)

- **Checks** run in the organizer's browser (`lib/plan/checker.ts`, pure and tested), on the timeline:
  - **Time**: two steps that overlap; a gap shorter than the walk between their places (distance × 1.3 at 4.5 km/h, plus 5 minutes); an outdoor step that ends after sunset (computed from the place and date).
  - **Holidays and closures** at the destination: public holidays from Nager.Date (free, no key), fetched by the server once a year per country and kept (`tripHolidays`, `HolidayCache`); Christmas Eve, Midsummer Eve and New Year's Eve in Sweden; Ramadan (from the Islamic calendar the browser knows) and Friday midday in countries where they shape the day.
  - **People**: a long walk (over 3 km), stairs or steep ground, or no step-free access, when members who walk slowly or use a wheelchair are on the trip (from the counts in `facilityNeeds`, never names).
  - **Choices**: a meal whose choices close in the next three days with members still missing.
- **The readiness meter** on the dashboard: *Ready to go* or *3 things to look at*, each with *Open the step* and *That's fine*. A dismissed finding stays dismissed for every organizer (stored on the trip) until the step changes.
- **Later:** opening hours from OpenStreetMap, once places carry an OpenStreetMap id (D11).

## 8. Trip passport (I24)

- **The page** (`/trips/{id}/passport`): one stamp space per step. A stamped step shows its own illustration pressed like an ink stamp, slightly crooked (the angle comes from the step, so it never changes), with the date and the place, landing with a soft thump (still under reduced motion).
- **Stamping**: *I was here* on a step from 30 minutes before it starts to 2 hours after it ends, *I'm here* on the compass, or automatically when the member completed a to-do of that step. Stamps are stored on the server, readable only by the member (`PassportStamp`).
- **Rare stamps**: the northern lights (an aurora step), the first step of the trip, and *Early chooser* when every choice was made before it closed.
- **The lifetime passport** (on the profile): countries, cities and kinds of step across trips ("Ferries: 14").
- On by default. A trip setting turns it off for formal trips. There is no leaderboard.

## 9. Painted postcards (I28)

- **From a step**: *Send a postcard*. The card shows the city's painted plate in the weather at the step, the member's message (up to 280 characters), the step's illustration as the stamp, the date and the place, and optionally one of the member's own photos from the trip's photo wall.
- **Sent** as a link or by email. The recipient sees that card and nothing else of the trip, on a page without sign-in (`/postcard/{token}`). The link expires after 30 days unless the member keeps it; the member can delete it at any time.
- **Off on school trips unless the teacher turns them on:** a trip setting, on by default. Printed cards stay off until there is a payment decision.
- **Privacy:** the token is stored only as a hash, the page sets `noindex` and no referrer, and the photo is served through a short signed link.

## 10. Decisions

Confirmed by the user as recommended (2026-12-25), as built.

| ID | Question | Confirmed (as recommended) | Alternative |
|---|---|---|---|
| D1 | The allergy card's language | From the trip's time zone's country, English where none of the ten is spoken; the member can switch | An organizer setting per trip |
| D2 | The camera allergen spotter | **Later**: Tesseract.js is 2–4 MB of code and 1–2 MB per language, which needs a place in the offline budget first | Build it now, online only |
| D3 | Who sees the meal check | Organizers see answers and lines; the kitchen only counts | The kitchen sees the line too |
| D4 | Morning and evening card | In the app only, until Web Push | Wait for Web Push |
| D5 | The lock-screen picture | Drawn on the phone, nothing sent | Rendered by the server |
| D6 | *I'm here* on the compass | Stamps the passport | Tells the guides (roll call, later) |
| D7 | Packing ticks | On the phone only | Synced across the member's devices |
| D8 | Who claims shared items | One member per item, can give it back | Several members per item |
| D9 | Safety check audience | All members; organizers and helpers see the list | Per group guide's own group (needs groups) |
| D10 | Travel advice watch, guardians | **Later** (no readable feed chosen; P4) | — |
| D11 | Opening hours | **Later**, with a place layer | Look up OpenStreetMap by name now |
| D12 | Passport switch | On by default, a trip setting turns it off | Follow the gamification switch (off by default) |
| D13 | Postcard photo | One of the member's photos on the trip's photo wall | A new upload just for postcards |

## 11. Build order

1. Shared country table; the allergy card; the meal check.
2. The day's card; today as a picture.
3. Find the group (compass and beacon).
4. The packing list, with shared items.
5. The safety check.
6. The plan checker and the readiness meter.
7. The passport.
8. Postcards.

## 12. Checks

Only the code each step adds or changes is tested ([PROGRESS](../../PROGRESS.md)): a new unit test file per pure module, the server tests of new Cloud functions, the message test and `i18n:check`, typecheck and lint on the touched files. The full unit, permission, visual and end-to-end suites are not run.

## 13. Review (2026-12-25)

Two read-only reviewers (server, web) read the finished code. Fixed from their findings: removing a member now deletes their meal checks, safety answers, postcards and stamps, frees what they claimed, and a demoted guide loses access to others' safety answers; meal checks are purged with the health data, refused after it, and deleted with their meal; organizers read them through the audited `mealCheckReport` (no 1,000-row cap); the postcard and email caps are counted in the audit log, so deleting a card hands back nothing; rate limits for the new functions; one claim at a time per packing item; one open safety check per trip; the safety question sends one answer however often it is tapped, takes focus, makes the page behind it inert, and the help screen closes when the emergency card opens; the beacon wears the trip's colour; the compass turns the short way; the passport and shared packing items are kept offline; a to-do's stamp carries the step's date; *That's fine* on missing choices stays until the deadline moves; the evening card shows every step on days of three; *Have ready* skips ticked items; the lock-screen picture has an opaque base.

## 14. Not done yet

- **Later by decision:** the camera allergen spotter (D2), the travel advice watch and guardians (D10), opening hours (D11), printed postcards (no payment decision).
- **Web Push** (roadmap 3.6) was built on 2026-12-26 ([plan](web-push.md)): the safety check now reaches phones with the app closed, through quiet hours. The evening card still shows only in the app (D4); sending it as a push is not built.
- **Native review** of the allergy card's sentences and the new texts in the eight unreviewed languages (as for the rest of the app).
- **The guide** does not describe the new screens yet.
- **Not measured on real phones:** the compass on iOS and Android (heading and permission), the beacon's brightness, the lock-screen picture's size on several phones.
