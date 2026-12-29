# Plan · The fifth set of ideas: close at hand

Status: **built** (2026-12-29), with the guide in ten languages; not tried on real phones. The user asked to continue with the next planned extra features. The [first eight](day-companions.md), the [quiet helpers](quiet-helpers.md), the [shared moments](shared-moments.md) and [well prepared](well-prepared.md) are built; these six came next. They were picked from the [feature ideas](../11-feature-ideas.md) by the same rules as before: no open decision stands in the way, no paid service or outside account is needed, and no spike on real phones comes first. Few of the numbered ideas pass those rules any more, so four of the six come from the *smaller ideas*, which have numbers now too (I36–I47). Where an idea has a part that breaks a rule, that part is left out and named. The decisions in [section 8](#8-decisions) are built as recommended and confirmed by the user.

| Order | Idea | Where |
|---|---|---|
| 1 | [I44](../11-feature-ideas.md#smaller-ideas) Important changes need a confirm | [Section 2](#2-important-changes-need-a-confirm-i44) |
| 2 | [I43](../11-feature-ideas.md#smaller-ideas) See the trip as… | [Section 3](#3-see-the-trip-as-i43) |
| 3 | [I36](../11-feature-ideas.md#smaller-ideas) Wi-Fi as a QR code | [Section 4](#4-wi-fi-i36) |
| 4 | [I19](../11-feature-ideas.md#i19--nearby-essentials-and-step-free-routes) Nearby essentials | [Section 5](#5-nearby-essentials-i19) |
| 5 | [I10](../11-feature-ideas.md#i10--organizer-memory) Organizer memory | [Section 6](#6-organizer-memory-i10) |
| 6 | [I40](../11-feature-ideas.md#smaller-ideas) Sky alerts | [Section 7](#7-northern-lights-i40) |

**Left for later, and why:** I5 (hiding a step from some members touches every query: a plan and a security review of its own), I7 (outside accounts), I18 (a spike first), the step-free routes of I19 (a router of its own), I33–I35 (Q12), I37 Room ready (needs rooming), I47 Today at camp (needs guardians and photo consent). I38, I39, I41, I42, I45 and I46 are free to be picked.

## 1. Rules for all six

- **No new phone notification.** I44 uses the one a change sends already; the others send nothing.
- **Nothing about a member leaves the phone.** What is nearby is worked out on the phone, from the map it has. The aurora forecast is asked by our server, once for everyone.
- **No new outside account.** The map's own tiles hold the toilets; NOAA's forecast is open to all.
- Ten languages, light and dark, Arabic and Persian mirrored, reduced motion, offline where a member may need it.

## 2. Important changes need a confirm (I44)

"The bus now leaves at 07:00" reaches the bell, a phone or an email, and nobody knows who read it.

- **Asking.** When an organizer changes the time, the place or the pickup of a step, or cancels it, the editor shows what members will read and a switch: *Ask everyone to confirm*. It is off, and suggested when the step starts within two days.
- **For the member:** the step's card shows what it was and what it is now, with the slide to confirm of the briefings. It counts in *To do*. Without signal the answer waits on the phone. The notice of the change says that a confirm is asked; there is no second one.
- **For the organizers:** the dashboard shows who has not confirmed, first in its list, with the nudge that exists. An organizer can confirm for someone they called.
- **Another change** to the same step replaces the question, and everyone is asked again: a yes to 07:00 is not a yes to 06:30. A change back to what it was ends it.
- It closes by itself when the step begins (the earlier of its old and new times that is still ahead).
- **Who made the change** has seen it: they are not asked.

Built on `Action` (`acknowledge`, `moduleKey: 'change'`), so nothing new has to be learned by the worker, the exports or the outbox.

## 3. See the trip as… (I43)

An organizer cannot see what a member sees, and finds out from a phone call.

- **From the organizers' menu:** *See the trip as…* a member, a member with needs (pick them: allergies, diet, no alcohol, a wheelchair, a toilet close by, …), a group guide, or one of the trip's partners. A member has answered nothing yet, whoever is chosen.
- **The whole app** then looks as it does for them: the organizers' tools are gone, the dishes warn about the allergy, the facilities they need come first. A strip at the top says *You see the trip as a member with a nut allergy* with *Stop*. It lasts until it is stopped or the tab is closed.
- **Nothing is sent.** Every button that would write says that this is a preview. The server knows nothing about it: it is the organizer's own session, shown differently, so it cannot open anything the organizer may not see.
- **What stays out:** chats and the private line, and everything that belongs to one person (answers, medicine, passport). They say so.
- **A partner's page** is shown as the server builds it for that link, from *Partners* too (*See their page*), without counting as a visit.

## 4. Wi-Fi (I36)

- **On a step** (a hotel, a cabin, a venue, a train): the network's name, its password (none for an open one) and a note.
- **For members:** on the step's card the name, *Copy password*, and *Show code*: another phone joins by pointing its camera at it. Kept offline with the plan, which is when it is needed.
- **For the reception desk or the cabin's door:** the code printed on a page (A5 or A4), from the step.
- Only the group sees it: not partners, not the calendar feed, not the big screen, not the trip book.

## 5. Nearby essentials (I19)

- **On the map:** a button, *Nearby*, with toilets, drinking water, pharmacies and cash machines, off until chosen and remembered on the phone. A tap on one says what it is, how far it is, and opens directions.
- **On the step's card:** a member whose profile says they need a toilet close by reads *Toilet 120 m*, when no organizer has described one. The nearest is worked out on the phone, from the step's place; their need is told to nobody.
- **Where it comes from:** the map tiles (OpenStreetMap), which are kept on the phone already. So it works on the ferry, and nobody learns what was looked for.
- **Honest about gaps:** OpenStreetMap does not know every toilet, and the tiles do not say whether one is accessible, open or free. The card says so in a line.
- **Left for later:** benches (not in the tiles), step-free routes (a router of its own).

## 6. Organizer memory (I10)

- **Partners from earlier trips.** On *Partners*, *From an earlier trip* lists the ones the organizer has worked with: the name, what for, how many trips, when last, and whether there is a menu. Adding one copies its contact to this trip. When a meal is chosen too, its last menu comes along as the meal's menu, for the organizer to check: prices and dishes change.
- **Notes for next time.** On a step that has begun, organizers can write what to remember (*Book the 10:00 slot; it gets crowded later*). The next time a step is planned at the same place (within 150 m, or the same name), the note is there, with its date, in the editor and in the plan.
- **Whose memory it is.** The trips one organizes, no others: whoever stops being an organizer of a trip no longer sees what it remembers. A partner may ask to be forgotten: deleting it in the old trip does that.
- **No member data crosses trips.** Not a count, a rating or a name. The app has no ratings yet; the average the idea speaks of waits for them.
- **Left for later:** an address book for a whole organization (Q2).

## 7. Northern lights (I40)

- **When it is worth it:** a trip in the north (or the far south), at a time of year with dark evenings. Elsewhere nothing changes.
- **Tonight's chance** from three things the app can know: the forecast of the Kp index by NOAA's Space Weather Prediction Center, how dark it gets where the group is, and the clouds in the weather forecast. It says *Good chance tonight, 22–01*, or *Some chance*, and what stands in the way (clouds, a bright sky). When there is no chance it says nothing.
- **Where:** on the evening card (*Tonight, for tomorrow*) and under the weather on My Trip from the afternoon on. No notification: whoever wants to wait for it opens the app.
- **One request for everyone,** every three hours, about the whole Earth; no place and no trip is sent.

## 8. Decisions

Built as recommended and confirmed by the user on 2026-12-29.

| ID | Question | Recommended (built) | Alternative |
|---|---|---|---|
| D1 | When is a confirm asked | When the organizer says so, suggested for steps within two days | Always for changes of time and place |
| D2 | A second change | Asks everyone again | Asks only those who have not confirmed |
| D3 | Does the confirm wake a phone | Only as the change itself would (within twelve hours) | Always |
| D4 | How the preview works | On the organizer's own device, writing nothing | A test member with a session of their own |
| D5 | Whose needs the preview uses | Picked from a list, nobody's in particular | A real member's, which would show health data for no reason |
| D6 | Who sees the Wi-Fi password | The group, on the step | Only on the day |
| D7 | Where nearby places come from | The map tiles on the phone | A service asked with the phone's place (more detail, but it learns who looks for what) |
| D8 | Which essentials | Toilets, water, pharmacies, cash machines | Cafés and shops as well |
| D9 | What the memory is tied to | The trips one organizes | A list each organizer keeps by hand |
| D10 | Who reads a note for next time | The organizers of the trip it was written in | Only its writer |
| D11 | Whose aurora forecast | NOAA's, free and open | A Nordic service with an agreement |
| D12 | Does a good night notify | No, the evening card only | One phone notification for those who ask for it |

## 9. Checks

Only what each step adds or changes is tested: a unit test per pure module, server tests for the new Cloud functions, the message test and `i18n:check`, types, lint and format; at the end the screens in the running app, the guide with its recording, and the browser tests for what changed.

## 10. Where the build stands

| Step | Shared inputs | Server and its tests | Web and its tests | Words in ten languages | Guide and docs |
|---|---|---|---|---|---|
| 1 Confirm (I44) | ✅ `changeAsk.ts` (what changed, when it closes), `askConfirm` in `saveActivity` | ✅ `cloud/activities/changeAsk.ts` (an `acknowledge` action, `moduleKey: 'change'`), the line in the bell, the push and the email; a step that is on again is news now; 6 tests | ✅ `actions/ChangeFacts.tsx`, `plan/ConfirmChange.tsx` in the editor, the panel, To do and the dashboard (*Confirm for …*); a cancelled step no longer counts in To do; 6 tests | ✅ `actions.change.*`, `plan.confirm.*`, `dashboard.confirmFor*` | ✅ *Confirm a change* (member/todos), *Ask everyone to confirm* (organizer/changes), live screen `change-confirm` |
| 2 See the trip as (I43) | – | ✅ `partnerPreview` (the page a link shows, not counted, in the audit log); 1 test | ✅ `lib/preview/` (what the tab remembers, which functions may still run, the changed timeline, which screens are closed), `components/preview/` (strip and gate in `TripFrame`, the page `see-as`, the partner’s page at `partners/[linkId]`); no kept copy and no outbox in a tab with a preview; 9 tests, and a walk through it in the browser | ✅ `preview.*`, `errors.PREVIEW`, `files.errors.PREVIEW`, `notifications.previewEmpty`, `partners.seePage` | ✅ *See the trip as your members do* (organizer/readiness), live screen `see-as` |
| 3 Wi-Fi (I36) | ✅ `wifi.ts` (what a network can be called, the code a camera reads); 3 tests | ✅ `Activity.wifi`, deleted when the trip is archived; 3 tests (the group only: not partners, not big screens) | ✅ `components/wifi/` (card, code, page to print, fields in the editor), a line on the step’s card; 4 tests | ✅ `wifi.*`, `plan.errors.wifi` | ✅ *Get on the Wi-Fi* (member/around), *Add the Wi-Fi* (organizer/plan), live screen `wifi`; the retention table |
| 4 Nearby (I19) | – | – (nothing is asked of the server) | ✅ `lib/map/nearby.ts` (reads the places out of the map’s own tiles) and `useNearby.ts`, `components/map/Nearby.tsx` (the button and its sheet on the map, small pins from zoom 13, the nearest toilet on a step whose organizer described none, for a member who needs one); `@mapbox/vector-tile` and `pbf`, which the map brought already, are named in `apps/web/package.json`; 6 tests | ✅ `nearby.*` | ✅ *Find a toilet, water or a pharmacy* (member/map); the guide’s kept streets hold these places now (`e2e/guide/streets.ts`) |
| 5 Memory (I10) | ✅ `earlier.ts` (when two places are the same, which notes a step gets); 6 tests | ✅ `cloud/earlier/`: `partnersFromBefore`, `menusFromBefore`, `saveStepNote`, `notesFromBefore`; class `StepNote`, deleted with its step; 5 tests | ✅ `lib/parse/earlier.ts`, `components/earlier/`: the section on *Partners*, *Start from an earlier menu* in a meal without one, *For next time* on a step that has begun, the note in the editor, the list and the path; 5 tests | ✅ `earlier.*` | ✅ *Work with someone again* (organizer/partners), *Remember it for next time* (organizer/after), live screen `next-time`; the data model and the retention table |
| 6 Northern lights (I40) | ✅ `aurora.ts` (how far the lights reach, how dark it gets, the clouds, tonight’s hours); 8 tests | ✅ `auroraForecast` in `cloud/dayOf/aurora.ts`, `AURORA_URL`, kept in `RateCache` through `cloud/kept.ts`, which the exchange rates use now too; 2 tests | ✅ `lib/day/tonight.ts` and `useTonightSky.ts`, `components/day/TonightSky.tsx` in the evening card and on its own under the weather; 6 tests | ✅ `aurora.*` | ✅ *Watch for northern lights* (member/my-trip); `AURORA_URL` in the deployment guide |

**For every step:** words by hand in all ten catalogues (terms in [shared-moments.md](shared-moments.md#10-where-the-build-stands)), then `npm run i18n:translate -- --all --mark`; a new member screen goes into `TRIP_SCREENS` *and* both patterns in `public/sw.js` (with a new `VERSION`), and into the Settings sheet in `BottomNav.tsx`; a new class goes into `schema/modules.ts` and, if a member writes to it, into `trips/members.ts` and the retention table in `08-privacy-and-security.md`; before a push, `npm run lint` and `npm run format:check` whole.
