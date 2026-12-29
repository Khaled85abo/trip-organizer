# Plan · The third set of ideas: shared moments

Status: **built** (2026-12-29), with the guide in ten languages; not tried on a real TV or on real phones. The user asked to continue with the next planned extra features. The [first eight](day-companions.md) and the [quiet helpers](quiet-helpers.md) are built; these six came next. They were picked from the [feature ideas](../11-feature-ideas.md) by the same rules as last time: no open decision stands in the way, no paid service or outside account is needed, and no spike on real phones comes first. The decisions in [section 8](#8-decisions) are built as recommended and confirmed by the user.

| Order | Idea | Where |
|---|---|---|
| 1 | [I27](../11-feature-ideas.md#i27--place-stories) Place stories | [Section 2](#2-place-stories-i27) |
| 2 | [I26](../11-feature-ideas.md#i26--our-map) Our map | [Section 3](#3-our-map-i26) |
| 3 | [I32](../11-feature-ideas.md#i32--prayer-times-and-fasting) Prayer times and fasting | [Section 4](#4-prayer-times-and-fasting-i32) |
| 4 | [I13](../11-feature-ideas.md#i13--big-screen-links) Big-screen links | [Section 5](#5-big-screen-links-i13) |
| 5 | [I25](../11-feature-ideas.md#i25--phones-in-sync) Phones in sync | [Section 6](#6-phones-in-sync-i25) |
| 6 | [I30](../11-feature-ideas.md#i30--anniversaries-and-a-time-capsule) Anniversaries and a time capsule | [Section 7](#7-anniversaries-and-a-time-capsule-i30) |

**Left for later, and why:** I3 (needs written primers per destination), I5 (hiding a step from some members touches every query: a plan and a security review of its own), I7 and I9 (outside accounts or an inbox), I10 (leads into Q2, organizations), I11, I12 and I29 (free to pick next), I18 (a spike first), I19 (its own router and tiles), I22 (roll call comes with Phase 4), I33–I35 (Q12).

## 1. Rules for all six

- **Nothing loud.** No new phone notification. The bell only where somebody has to know, and one email a year after a trip.
- **Belief stays on the phone** (I32), like medication: worked out there, stored there, seen by nobody.
- **The outside world hears about places, never people.** Wikipedia is asked by our server, once, when an organizer picks a story; members' phones never contact it.
- **Public pages show as little as they can** and end by themselves.
- Ten languages, light and dark, Arabic and Persian mirrored, reduced motion, offline where a member may need it.

## 2. Place stories (I27)

A step's place can have a small story: what it is, when it was built, a picture, and a line from the organizers.

- **Finding it.** On a step with a place on the map, an organizer taps *Add the story of this place*. The server asks Wikipedia which articles are about places within 500 m, sorted by how well their name fits the step's place. The organizer picks one, or none, or searches by name: many famous places have no position in Wikipedia's index (the Citadel of Aleppo is one). Nothing is published by itself: the nearest article to a restaurant is often the church next door. The step's own name is never sent, it could be somebody's home; only its position, or the words the organizer types.
- **Keeping it.** The server fetches the article's introduction in each of the ten languages that has one, the year it was built from Wikidata, and the article's main picture when Wikimedia Commons lists a free licence for it. All of it is stored with the trip (`PlaceStory`).
- **Reading it.** A card on the step: the picture, the first sentences in the member's language (English, then any language, when theirs has no article; the card says which language it is in), *Built in 1230*, the organizers' own line, and *Wikipedia, CC BY-SA 4.0* with a link and the picture's author. The words are kept offline with the trip, in the member's language only; the picture needs a connection. A step moved more than 2 km away no longer shows its story, and organizers are told.
- The organizer can write a line of their own, or only that, without Wikipedia.
- **Settings.** `PLACE_STORIES=on` and `PLACE_STORIES_CONTACT` on the server; unset in production, stories are the organizers' own words only. Wikimedia lets a client that names a contact ask 200 times a minute and any other 10 times; one story takes about 13 requests, so production needs the contact. The server asks at most three things at once and waits when told to. A story that lost a language to a busy Wikipedia says so to organizers, who can fetch the rest.

## 3. Our map (I26)

- Any member can put a pin on the trip's map: a place they choose with a tap on the map, from where they are, or at one of the trip's steps, with a line (*Best cardamom bun*), and a photo if they like. The photo is an ordinary photo of the wall, with its rules (location data removed, hidden photos hidden, photo consent).
- Pins are small hearts on everyone's map (the Map tab, and *Our map* in Settings). A tap opens the line, the photo and who wrote it, with *Show me the way*.
- A list under the map, newest first, for those who cannot use a map.
- Authors remove their own pins; organizers can remove any. A trip setting turns it off. At most 30 pins a member and 500 a trip.
- Kept in the archive, read-only. Handing the map to the next trip needs every author's yes: later.

## 4. Prayer times and fasting (I32)

- **On the phone only.** A page in Settings, *Prayer times*: the five times and sunrise for each day of the trip at the place of that day's steps, worked out on the phone with the `adhan` library (MIT, no dependencies), without a request. The method (eleven, from the Muslim World League to North America) follows the country and can be changed, as can the later Asr. Compared with aladhan.com for Mecca and Aleppo: the same to within a minute or two. In places where the sun hardly sets, the night is divided by the usual rule, and the page says so.
- **The direction of the Qibla**, with the compass the app already has.
- **On My Trip**, when the member turns it on: the next prayer as a quiet line, and *I am fasting* adds the times of suhoor and iftar.
- **Keep my meal for later.** An organizer can offer it on a meal. A member taps it until the meal starts; the kitchen and the organizers see *3 meals to keep for later*, never who or why: only the member can read the row, and nobody is notified. Those who sit the meal out are not counted.

## 5. Big-screen links (I13)

- An organizer makes a link for a TV or a projector and chooses what it shows: **the day** (the weather scene, now and next, today's steps) or **the photos** (a slow slideshow). They switch it from their phone; the screen asks every five seconds and follows. Without a connection the last view stays up, and the clock on it is the server's, because a TV's own is often wrong.
- The screen needs no sign-in and shows no names, no needs and no chat. Hidden photos stay out, and photos only show when an organizer has chosen them.
- The link ends the day after the trip and can be ended at once. At most five a trip. The token is stored hashed, as for partners.
- **A TV is connected by a number.** Nobody types a long link with a remote: the TV opens `/screen` and someone types eight digits from the organizer's phone. The number works once, for 15 minutes, and is kept as a hash. *Connect* again ends what the old link and number show.
- It keeps the screen awake, hides the pointer, and works with a TV's remote: nothing on it needs a click.

## 6. Phones in sync (I25)

- An organizer picks a moment: *Light up* (every phone glows in the trip's colour and pulses together), *Wave*, *Countdown* or *A toast* with a few words. It starts five seconds later on every phone that has the trip open.
- Each phone measures how its clock differs from the server's, so they act together.
- Nothing flashes more than once a second, and with reduced motion it is a steady glow. A tap ends it on that phone. No notification: people are in the same room, and somebody says *open the app*.
- At most one at a time, and one every 15 seconds. The organizer can stop it on every phone.
- Whoever opens the trip in the middle joins where the others are. An open safety check comes before it.
- Tried with four browsers on one computer, one with its clock half a year off: all changed within 6 ms. Real phones on real networks are still to be tried.

## 7. Anniversaries and a time capsule (I30)

- **The capsule.** From six in the evening of the first day until a week after the trip, a member can write one note to themselves and one to the group, on a page of its own (Settings, *Time capsule*; a card on My Trip offers it once, until something is in it or *Not now*). The author can change their notes until the trip ends; after that a first note still goes in, and what is in is sealed. Nobody can read a sealed note, its author and the organizers included: no client can query the rows, and the only function that gives them out checks the date. The author can take a note back at any time, unread: it is theirs.
- **A year after the trip's last day** the capsule opens for everyone at once. At nine that morning the worker tells the members who travelled: a line in the bell, and one email for those who have not turned *Memories* off in their notification settings. Never the phone. The email says that there are notes, not what they say. A trip whose anniversary passed more than a month ago is marked in silence, so a new installation does not write to everyone about old trips.
- **Old trips** has a card, *One year ago*, for a month: three photos from across the trip, the member's own note, and the first notes to the group. The capsule's page shows them all; organizers can remove a note to the group once it is open, and it goes for everyone.
- Removing a member removes their notes.
- **Left for later:** *Plan a reunion* (a new trip with the same people invited), and later anniversaries.

## 8. Decisions

Built as recommended; confirmed by the user on 2026-12-29.

| ID | Question | Built (as recommended) | Alternative |
|---|---|---|---|
| D1 | Who publishes a place's story | An organizer picks it; the app only suggests | Automatic for every place |
| D2 | Where members read it from | Our server, copied once | Wikipedia directly (it would see members' addresses) |
| D3 | Who may add pins | Every member; a trip setting turns it off | Organizers approve each pin |
| D4 | A pin's photo | Also on the photo wall, under its rules | Only on the pin |
| D5 | Prayer times | On the phone only, off until turned on | Synced between a member's phones |
| D6 | *Keep my meal for later* | The kitchen sees a number only | Names, as for allergies |
| D7 | What a big screen may show | The day or the photos; no names; ends the day after the trip | Also polls and the quiz (when they exist) |
| D8 | Who starts phones in sync | Organizers; only on phones with the trip open | Any member, or with a notification |
| D9 | When the capsule opens | A year after the last day, for everyone at once | A date the organizer picks |
| D10 | The anniversary email | One, the first year, can be turned off | Every year |

## 9. Checks

Only what each step adds or changes is tested: a unit test per pure module, server tests for the new Cloud functions, the message test and `i18n:check`, types, lint and format; at the end the screens in the running app, the guide with its recording, and the browser tests for what changed.

## 10. Where the build stands

Every step is finished. What is left: a native speaker's look at the words, a real TV and real phones.

| Step | Shared inputs | Server and its tests | Web and its tests | Words in ten languages | Guide and docs |
|---|---|---|---|---|---|
| 1 Place stories (I27) | ✅ `schemas/sharedMoments.ts` | ✅ `cloud/moments/{wiki,placeStories}.ts`, 13 tests | ✅ `components/moments/{PlaceStory,StoryPicker}.tsx`, kept offline (`stories`) | ✅ `placeStory.*` | ✅ `deployment.md`; guide: `member/my-trip`, `organizer/plan` |
| 2 Our map (I26) | ✅ | ✅ `cloud/moments/mapPins.ts`, 4 tests | ✅ `components/moments/{OurMap,MapPins,PinComposer}.tsx`, hearts on the Map tab, kept offline (`pins`, `/our-map`, sw v15) | ✅ `ourMap.*` | ✅ guide: `member/map` with the live screen `our-map` (kept offline), `organizer/look` |
| 3 Prayer times (I32) | ✅ `keepForLater` in `mealConfigSchema`, `keepMealInputSchema` | ✅ `cloud/moments/mealKeeps.ts` (`MealKeep`, a number on the kitchen's page and in the step's report), 4 tests | ✅ `lib/prayer`, `components/prayer`, `components/moments/KeepMeal.tsx` (queued offline), page `/prayer`; compass shared in `components/find/compass.tsx` | ✅ `prayer.*`, `keepMeal.*` | ✅ guide: `member/needs` with the live screen `prayer`, `member/meals`, `organizer/choices`, `partner/guests` |
| 4 Big-screen links (I13) | ✅ `BigScreenView` and the inputs | ✅ `cloud/moments/bigScreens.ts` (`BigScreen`), 7 tests; one budget for every page without sign-in in `cloud/budget.ts`; the weather of one place through `weatherReader` | ✅ `components/bigScreen`, `lib/bigScreen`, pages `/screen` (the number), `/screen/[token]` and the organizers' `/trips/[id]/screens` | ✅ `bigScreen.*`, `screens.*` | ✅ guide: `organizer/look` with the live screen `big-screens` |
| 5 Phones in sync (I25) | ✅ `SyncMoment` and its times | ✅ `cloud/moments/syncMoments.ts` (`SyncMoment`, one row a trip, gone an hour later), 2 tests | ✅ `lib/sync` (the clock's offset, the timing), `components/moments/{PhonesInSync,SyncManager}.tsx`, page `/phones`; overlay mounted in the trip's layout, not in the frame the guide shares | ✅ `inSync.*` | ✅ guide: `organizer/look` |
| 6 Time capsule (I30) | ✅ `capsuleTimes`, `capsulePhase`, `isAnniversary`, the inputs; the kind `anniversary` and the group `memories` in `schemas/notifications.ts` | ✅ `cloud/moments/capsule.ts` (`CapsuleNote`, the server's alone; `rememberTrips` in the worker; `Trip.rememberedAt`), 5 tests | ✅ `components/moments/{Capsule,CapsuleCard,CapsuleNotes,Anniversaries}.tsx`, page `/capsule`, the card in Old trips, *Memories* in the notification settings (email only) | ✅ `capsule.*`, the emails `anniversary` and `anniversaryCapsule` | ✅ `08-privacy-and-security.md`; guide: `member/photos` with the live screen `capsule` |

**Found on the way:** every component that reads the timeline opened its own nine live subscriptions; together they passed the 100 the server allows a connection, and the last ones got no updates. `useLiveInvalidation` now shares one subscription per query (Map tab: 16). With a sheet open, the page underneath takes no taps, and that included the full-screen overlays: the *Are you safe?* question could be answered with a keyboard but not with a finger. `useModalIsolation` now lets every overlay take its own taps. Markers on a map no longer lie over the cards that float on it (`TripMap`, `isolate`). CI's secret scan took chat message ids in the guide's recording for keys: `.gitleaks.toml` has an exception for exactly that shape.

**The terms the app uses for a step:** sv *steg*, ar *محطة*, fi *vaihe*, fa *مرحله*, fr *étape* (vous), de *Programmpunkt* (du), tr *adım* (siz), es *etapa* (tú), ru *этап* (вы). The guide says *Station* in German and *durak* in Turkish, as before.

**For every step:** words by hand in all ten catalogues, then `npm run i18n:translate -- --all --mark`; a new member screen goes into `TRIP_SCREENS` *and* both patterns in `public/sw.js` (with a new `VERSION`), and into the Settings sheet in `BottomNav.tsx`; a new class goes into `schema/modules.ts` and, if a member writes to it, into `trips/members.ts`; before a push, `npm run lint` and `npm run format:check` whole.
