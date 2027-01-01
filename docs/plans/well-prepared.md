# Plan · The fourth set of ideas: well prepared, well kept

Status: **built** (2026-12-29), with the guide in ten languages; not tried on real phones or with a real printer. The user asked to continue with the next planned extra features. The [first eight](day-companions.md), the [quiet helpers](quiet-helpers.md) and the [shared moments](shared-moments.md) are built; these six came next. They were picked from the [feature ideas](../11-feature-ideas.md) by the same rules as before: no open decision stands in the way, no paid service or outside account is needed, and no spike on real phones comes first. Where an idea has a part that breaks a rule, that part is left out and named. The decisions in [section 8](#8-decisions) are built as recommended and confirmed by the user.

| Order | Idea | Where |
|---|---|---|
| 1 | [I11](../11-feature-ideas.md#i11--the-trips-footprint) The trip's footprint | [Section 2](#2-the-trips-footprint-i11) |
| 2 | [I3](../11-feature-ideas.md#i3--know-before-you-go) Know before you go | [Section 3](#3-know-before-you-go-i3) |
| 3 | [I12](../11-feature-ideas.md#i12--ask-several-venues) Ask several venues | [Section 4](#4-ask-several-venues-i12) |
| 4 | [I9](../11-feature-ideas.md#i9--import-bookings) Import bookings | [Section 5](#5-import-bookings-i9) |
| 5 | [I22](../11-feature-ideas.md#i22--badges-wristbands-and-tags) Badges, wristbands and tags | [Section 6](#6-badges-wristbands-and-tags-i22) |
| 6 | [I29](../11-feature-ideas.md#i29--the-trip-book) The trip book | [Section 7](#7-the-trip-book-i29) |

**Left for later, and why:** I5 (hiding a step from some members touches every query: a plan and a security review of its own), I7 (outside accounts), I10 (leads into Q2, organizations), I18 (a spike first), I19 (its own router and tiles), I33–I35 (Q12).

## 1. Rules for all six

- **No new phone notification.** The bell only where somebody has to know. The only new emails go to venues an organizer writes to.
- **Paper comes from the browser.** Badges and the book are pages laid out for print; *Save as PDF* is the phone's or the computer's own. No PDF service.
- **Files are read on the organizer's own device** (I9); nothing is sent anywhere to be understood.
- **Pages without sign-in** (a venue's, a found tag's) show as little as they can, end by themselves, and share the budget of the others (`cloud/budget.ts`).
- Ten languages, light and dark, Arabic and Persian mirrored, reduced motion, offline where a member may need it.

## 2. The trip's footprint (I11)

- **The estimate.** Each leg gets kilograms of CO₂e per person from its mode and distance, with the UK government's *Greenhouse gas reporting: conversion factors 2026* (Open Government Licence). Per passenger-km: train 0.031, tram 0.021, metro 0.015, coach 0.039, local bus 0.102, taxi 0.149, ferry on foot 0.019; a car 0.166 per km, shared by those in it; flights 0.229 (short), 0.128 (up to 3,700 km), 0.153 (longer), with the effects of flying high included. Walking and cycling count as zero. A boat that is no ferry, a cable car and *other* have no factor: the leg says *no estimate* and the total says how many are missing.
- **The distance** is the way on the map when the server has it, otherwise the straight line and a fifth more (flights: the straight line, because the factors already hold the detour).
- **Own tickets** count only when the organizer says what most take (*Most go by*, new beside *Own ticket* on the leg). A car holds two people, or those the shared rides name.
- **For organizers:** a page, *Footprint*, from the dashboard: the total, per person and per leg, by the ways members chose, with the factors and their source, and a CSV for the company's report.
- **For members:** a small leaf on the lowest way in *How do you travel?*, only when ways differ by a fifth or more. No number, no message.

## 3. Know before you go (I3)

A page for the destination, *Good to know*, kept offline.

- **From tables, for every country the app knows** (`packages/shared/src/places`): the currency, plugs and voltage, which side the traffic drives on, the time difference against the phone's clock, and the public holidays during the trip.
- **Where a wrong line could hurt someone, the app does not guess.** The emergency number is the one in the trip's settings (112, which the whole EU guarantees, until an organizer changes it); where 112 is not known to answer, organizers are asked to check it. Tap water is called fine only where that is well established; elsewhere: ask, or drink bottled water.
- **Customs as short notes** that countries share: cash or card, tipping, dress at mosques and churches, Friday, Ramadan (only when the trip falls in it), shoes off indoors, quiet Sundays, late dinners, the right of public access, bargaining. Written once in ten languages; a table says which belong where.
- **Phrases**: twelve in the local language, when it is one of the app's ten, with how they sound in Latin letters for Arabic, Persian and Russian, and a button that reads them aloud with the phone's own voice.
- **A converter** with the European Central Bank's daily rates, asked by our server once a day and kept on the phone. For a currency the bank does not list (the Syrian pound) the member types a rate, kept on the phone.
- **The organizer's own notes** at the top, in their words.

## 4. Ask several venues (I12)

- **The question.** From *Partners*, an organizer writes one request: what for, when, how many, a budget per person, wishes. The needs can be added as numbers (*3 vegetarian, 1 severe nut allergy*), never names, from what members agreed to share with partners.
- **The venues.** Up to eight, each with a name, an email and a language. Each gets an email with a link of its own (`/q/{token}`), kept as a hash. The page works without an account, in ten languages: yes or no, a price per person, a menu with allergens and diets, a message, until when the offer stands. They can change the answer until the organizer has decided.
- **The answers** side by side: price, message, how many of the needs the menu covers.
- **The choice.** *Choose this one* makes the venue a partner of the trip and, when the request belongs to a meal, puts its menu into the step. The others get a thank you by email, and their links say that the request is closed. Nothing is paid or booked in the app; the page says so on both sides.
- Links end a week after the date asked for. At most five open requests a trip.

## 5. Import bookings (I9)

- **A page beside Plan** takes emails (`.eml`), saved web pages, calendar files (`.ics`) and Wallet passes (`.pkpass`). They are read in the browser, and nothing is sent before the organizer adds it. Reservations written for machines (schema.org as JSON-LD or microdata), calendar events and boarding passes become drafts: flights, trains, buses, hotels, restaurants and events, with times in their own zone, places and booking references.
- **Every draft is looked at first.** A list shows what each would become; the organizer corrects it, leaves it out, or adds it. What is already in the plan (same time and kind) is marked.
- **Booking references** go to the organizer's own documents, which only organizers see, unless the organizer chooses to show them in the steps: with a name, a reference is often enough to cancel a booking.
- **The email itself is not kept.** PDFs in it can be, as documents for the organizers.
- **PDFs** are not read: that needs AI, which waits for Q12. The trip's own email address needs an inbox: later.

## 6. Badges, wristbands and tags (I22)

- **Print** badges (name, trip, day), wristbands and luggage tags in the trip's theme, for everyone or some. Each has a QR code with a random link and nothing else; a badge shows the name, and a wristband or a luggage tag has it on a strip to cut off, so that each finds its owner. The number to call can be printed as well.
- **If found:** the link opens a page that says *This belongs to someone on a trip* or *This person is with a group*, with a button to call the number the organizer chose. No name, no trip, no place. It ends a week after the trip; a lost tag can be ended on its own. The code itself is kept (server only), so the same tag can be printed again.
- **Roll call:** an organizer or a group guide starts a count. Members are ticked off by hand or by scanning their codes with the phone's camera, by several helpers at once, also without signal. It says who is missing. Those who sit the step out are not expected. A count can be ended and started again; the last one of each day is kept until the health snapshots are purged (30 days after the trip unless the trip says otherwise). A luggage tag does not count for its owner.
- **Left for later:** the missing-person flow, checking in to sessions, and swapping cards (Phase 4 and 5).

## 7. The trip book (I29)

- **A line a day.** From six in the evening until midnight, a card on My Trip asks one question, the same for everyone (*What was the best moment?*, *What made you laugh?*, five in turn). A member answers in a line, and says whether their first name may stand under it; without it nobody learns whose it is, the organizers neither. One a day, changed until the trip is archived, taken back at any time. Without signal it waits on the phone. One thing to write at a time: the time capsule's card waits until the question is answered or put away.
- **The book:** `/trips/{id}/book`. Until six on the last evening it shows a member their own lines; from then on (or once the trip is archived, for one that ended early) a cover, a part for each day (the day's painted scene, its steps, the way on the map, up to six photos and the lines) and the whole way. The photos are the ones with the most hearts, filled up from across the day; hearts are new on the wall, one each. A photo that does not say when it was taken belongs to the day of its step. The organizers can leave photos and lines out.
- **Who does not want to be in it.** The app has no setting for *no photos of me*, and nobody can be recognised on a photo. So anyone on the trip can keep a photo out of the book, from the photo itself. The organizers see that somebody asked, not who, and cannot put it back. Hidden photos stay out.
- **On paper:** A4 pages for both sides, and the whole way as a poster (A4 or A3), printed or saved as PDF from the browser. The maps are drawn on the device for print (`lib/book/mapPicture.ts`), with their credits.
- **Left for later:** ordering a printed book (an outside service).

## 8. Decisions

Built as recommended and confirmed by the user (2026-12-29).

| ID | Question | Built (as recommended) | Alternative |
|---|---|---|---|
| D1 | Which emission factors | The UK government's 2026 set, for every trip | A set per country |
| D2 | What members see of it | A leaf on the lowest way, no numbers | The kilograms beside each way |
| D3 | Who writes the customs | Short notes shared by countries, written once | A text per destination, by organizers |
| D4 | Where exchange rates come from | The European Central Bank, through our server; otherwise the member's own rate | A commercial feed with every currency |
| D5 | What venues learn | Numbers of needs, only if the organizer adds them; the organizer's name and a title written for them, never the trip's name or members | Free text only |
| D6 | What choosing a venue does | A partner and its menu; no booking or payment | Also a partner link at once |
| D7 | How files are read | In the organizer's browser, without AI; PDFs only kept | AI reads the rest (Q12) |
| D8 | What a found tag shows | A call button, no name and no trip | The first name |
| D9 | Who can run a roll call | Organizers and group guides | Any member |
| D10 | Who sees the lines before the book | The group, from the last evening | Only the writer until it is printed |
| D11 | How the book becomes paper | The browser's *Print* and *Save as PDF* | A PDF made by the server |
| D12 | How somebody stays out of the book | Per photo, by anyone on the trip, without saying who | A *no photos of me* setting in the profile, which organizers would have to apply by hand |

## 9. Checks

Only what each step adds or changes is tested: a unit test per pure module, server tests for the new Cloud functions, the message test and `i18n:check`, types, lint and format; at the end the screens in the running app, the guide with its recording, and the browser tests for what changed.

## 10. Where the build stands

All six steps are finished, the guide included. Open: native speakers for the new words, real phones (the camera in *Roll call*, the evening card) and a real printer.

| Step | Shared inputs | Server and its tests | Web and its tests | Words in ten languages | Guide and docs |
|---|---|---|---|---|---|
| 1 Footprint (I11) | ✅ `footprint.ts` (factors, distances, `lightestWay`), `csv.ts`, `ownMode` on a leg | ✅ `cloud/prepared/footprint.ts` (`tripFootprint`), 2 tests | ✅ `components/prepared/Footprint.tsx`, page `/footprint` (linked from the dashboard), the leaf in `TravelPicker` | ✅ `footprint.*`, `travel.lightest`, `plan.transport.ways.ownMode*` | ✅ organizer *Follow the answers*, member *Choose how you travel*; screen `footprint` |
| 2 Good to know (I3) | ✅ `places/practical.ts` (money, roads, water, 112, customs per country), `places/phrases.ts` | ✅ `cloud/prepared/{goodToKnow,rates}.ts` (`goodToKnow`, `saveGoodToKnow`; `RateCache`, `RATES_URL`), `cloud/companions/holidays.ts` shared with the plan checker; 4 tests | ✅ `components/prepared/{GoodToKnow,Converter,PhraseList}.tsx`, `lib/prepared/money.ts`, page `/good-to-know`, tile in Settings, kept offline (`sw.js` v16) | ✅ `goodToKnow.*` | ✅ member *Pack for the trip*, organizer *Settings and appearance*; screen `good-to-know` |
| 3 Venues (I12) | ✅ `schemas/prepared.ts` (ask, answer, views), `menuSuits` in `conflicts.ts`, kind `venue_answer` | ✅ `cloud/prepared/venues.ts`, `VenueRequest`, `VenueAsk`, purge list, emails; 8 tests | ✅ `components/prepared/{Venues,AskVenuesDialog,CurrencySelect}.tsx` on `/venues` (linked from Partners), the venue's page `/q/[token]` with `components/venue-view/*`, `lib/venue/actions.ts` | ✅ `venues.*`, `venueView.*` | ✅ organizer *Work with partners*, partner *Open your page*; screens `venues`, `venue-request` |
| 4 Import (I9) | (none needed) | (none needed: `saveActivity`, `saveDocument`) | ✅ readers in `lib/bookings/*` (16 tests), `components/prepared/{BookingImport.tsx,bookingDrafts.ts}` (10 tests), page `/plan/import`, `plan/ImportLink.tsx`; a step may now end on a later day (`endDays` in `ActivityEditor`) | ✅ `bookings.*`, `plan.fields.endsOn` | ✅ organizer *Build the plan* (words only) |
| 5 Tags and roll call (I22) | ✅ `schemas/prepared.ts` (tags, roll call) | ✅ `cloud/prepared/{tags,rollCall}.ts`, `TripTag`, `RollCall`, `Trip.tagPhone`, purge and removal; 10 tests | ✅ `components/prepared/{Tags,TagSheet,RollCall,ScanDialog}.tsx`, `lib/tags/scan.ts` (the browser's reader or `jsqr`), pages `/tags`, `/roll-call` (kept offline for guides, ticks wait in the outbox) and `/t/[token]`; `ui/{PrintSheet,QrCodeSvg,LanguageLinks}.tsx`, `styles/print.css`; the camera in `Permissions-Policy`; tried with a pretend camera | ✅ `tags.*`, `rollCall.*`, `foundTag.*` | ✅ group guide *Keep the group together*, organizer *Invite people*, *Run a safety check*; screens `roll-call`, `tags` |
| 6 The book (I29) | ✅ `book.ts` (when, questions, which photos), `schemas/prepared.ts` | ✅ `cloud/prepared/book.ts` (`myDayLines`, `saveDayLine`, `deleteDayLine`, `heartPhoto`, `keepPhotoOut`, `leaveOutOfBook`, `tripBook`), `DayLine`, `Photo.hearts`/`outOfBook`/`outOfBookFor`, removal; 10 tests | ✅ `components/book/*` (card on My Trip, page `/book`, printed pages, poster), `lib/book/*`, `components/map/routes.ts` (out of `MapScreen`), `photos/HeartButton.tsx`, `PrintSheet` with papers, `saveDayLine` in the outbox | ✅ `book.*`, `photos.{heart,notInBook,backInBook}` | ✅ member *Photos and memories*, organizer *After the trip*; screens `day-line`, `trip-book` |

**For every step:** words by hand in all ten catalogues (terms in [shared-moments.md](shared-moments.md#10-where-the-build-stands)), then `npm run i18n:translate -- --all --mark`; a new member screen goes into `TRIP_SCREENS` *and* both patterns in `public/sw.js` (with a new `VERSION`), and into the Settings sheet in `BottomNav.tsx`; a new class goes into `schema/modules.ts` and, if a member writes to it, into `trips/members.ts` and the retention table in `08-privacy-and-security.md`; before a push, `npm run lint` and `npm run format:check` whole.
