# Plan · The second set of ideas: quiet helpers

Status: **built** (2026-12-29). The user asked to continue with the planned extra features. The [first eight](day-companions.md) are built; these six came next. They were picked from the [feature ideas](../11-feature-ideas.md) by three rules: no open decision stands in the way (Q2 organizations, Q12 AI), no paid service or outside account is needed, and no spike on real phones comes first. The decisions in [section 8](#8-decisions) are built as recommended and confirmed by the user (2026-12-29).

| Order | Idea | Where |
|---|---|---|
| 1 | [I20](../11-feature-ideas.md#i20--not-today) Not today, with *How are you holding up?* | [Section 2](#2-not-today-i20) |
| 2 | [I8](../11-feature-ideas.md#i8--answer-once) Answer once | [Section 3](#3-answer-once-i8) |
| 3 | [I4](../11-feature-ideas.md#i4--the-name-game) The name game | [Section 4](#4-the-name-game-i4) |
| 4 | [I31](../11-feature-ideas.md#i31--medication-that-follows-the-clock) Medication that follows the clock | [Section 5](#5-medication-that-follows-the-clock-i31) |
| 5 | [I23](../11-feature-ideas.md#i23--simple-view) Simple view | [Section 6](#6-simple-view-i23) |
| 6 | [I1](../11-feature-ideas.md#i1--the-trips-advent-calendar) The trip's advent calendar | [Section 7](#7-the-trips-advent-calendar-i1) |

## 1. What they share

- **The patterns of the first eight**: classes read through the ACL and written by Cloud functions only, inputs in `packages/shared`, pure and tested rules in `apps/web/lib`, member screens kept offline, new text in ten languages.
- **Restraint with notifications** ([web push](web-push.md), D7): each new kind says below whether it is worth a phone.
- **Nothing alarming stays in view.** Sitting out is a quiet line on a step, never a red button.

## 2. Not today (I20)

- **Sit this one out.** On a step that has not ended, a member who is ill or tired leaves it, or everything left of that day, with an optional line about why. The step stays in their plan, muted, with *I'm coming after all*. It works without signal through the outbox.
- **One meaning of "taking part".** `StepSkip` (one row per member and step) is read by every place that counts people: the partner's numbers, dishes and needs, the restaurant's live news, the dashboard's missing answers, reminders, default choices at a deadline, and the report. The member's own choice is kept, so coming back restores it.
- **Who knows.** Organizers get one notification per tap ("Ahmed sits out Hike" or "Ahmed sits out 3 steps"), on the phone only when a step is within 12 hours. The reason is never in a notification, email or push: it stands on the dashboard's *Sitting out* list, which organizers read through an audited function. The kitchen sees its count fall, never who or why.
- **A step moved to another day** takes everyone back in: "not today" was about that day. Other changes to a step still reach those who sit it out.
- **How are you holding up?** An organizer asks from the dashboard, at most once a day. Members see one card on My Trip with three faces and *I'd like to talk*; it is in the bell, never on the phone. Organizers see how many chose each face once three have answered, and the names of those who want to talk, never whose face was which. The question closes after 14 hours; the answers are deleted two days later.

**Privacy:** a reason may reveal health. The row is readable by the member and the organizers, refused once the trip's health data is purged, and deleted with it.

## 3. Answer once (I8)

- **The trip's questions** (`TripQuestion`): a question and an answer, optionally about a step. Everyone on the trip reads them on `/trips/{id}/questions`, with a search, kept offline. A step shows its own ("Questions about this step · 2").
- **From the chat.** Under an organizer's own message on a private line: *Add to the trip's questions*. It opens a form with the answer filled in; the member's last message is offered as the question. Nothing is saved until the organizer has edited it, and no trace of who asked is kept.
- **Before a member writes** on the private line, the composer suggests up to two questions that match what they typed. The matching runs on the phone (`lib/questions/match.ts`): words folded for case, accents and Arabic letter forms, common short words ignored.

## 4. The name game (I4)

- `/trips/{id}/name-game`: a face from who's who and four names, one minute, repeating the faces the member gets wrong most. Only members with a photo on their card appear, never the player. It needs four faces.
- **Progress** ("You know 31 of 45 faces") stands on who's who. A face counts as known after two right answers in a row. It is kept on the phone only.
- A trip setting turns it off.

## 5. Medication that follows the clock (I31)

- `/trips/{id}/medicine`: reminders the member writes for themselves, **on this phone only**, wiped at sign-out like the packing ticks. Nothing is sent, and no organizer knows.
- **Three kinds of time**: with a meal (it moves when the meal moves), at a time at home (it keeps a 24-hour rhythm), or at a time there. When the trip's clock differs from home, the page says what that means: "08:00 at home is 09:00 there".
- **When it is due**, a card on My Trip shows it from 15 minutes before until it is ticked. The page says plainly that a web app cannot ring while it is closed, and suggests an alarm for anything that must not be missed.

## 6. Simple view (I23)

- Three big blocks instead of the Journey: **Now**, **Next** (with when to leave) and **Help** (call the organizers, *I'm lost*, the emergency card). Large type, high contrast, no animation.
- **Read it to me** uses the phone's own voice in the member's language, where the phone has one.
- The member turns it on in Settings or on the view itself, per phone, and *Show everything* leaves it. It reads the same kept copy, so it works offline.

## 7. The trip's advent calendar (I1)

- The organizer turns it on in *Organize* and chooses 7, 10 or 14 days. Each of the last days before departure has a door on My Trip.
- **The doors are the cover photo cut into pieces**: an opened door shows its piece, and the picture is complete on departure day.
- **Behind a door** is a line from the organizer, a face from who's who, or, when it is left empty, something from the trip itself: a choice that closes soon, the weather, a step to look forward to. Departure day shows the first step and "See you at 07:30".
- **No peeking.** What the organizer wrote is sent only once its day has come in the trip's time zone (`tripDoors`). Which doors a member opened is kept on their phone.

## 8. Decisions

Built as recommended; confirmed by the user on 2026-12-29.

| ID | Question | Built (as recommended) | Alternative |
|---|---|---|---|
| D1 | Who sees the reason for sitting out | Organizers only, on the dashboard, audited | Group guides too |
| D2 | A booked slot or seat when sitting out | Kept, so the member can come back; the partner's count leaves them out | Free it for someone else |
| D3 | *How are you holding up?* answers | Counts from three answers up, names only of those who want to talk | Organizers see each member's face |
| D4 | Phone notification when someone sits out | Only for a step within 12 hours | Always, or never |
| D5 | Who writes the trip's questions | Organizers | Members may suggest them |
| D6 | The name game's progress | On the phone only | Synced |
| D7 | Medication | On the phone only, shown in the app | A push at the time (the server would learn the times) |
| D8 | Simple view | Chosen per phone by the member | A guardian or organizer can suggest it (needs P4 roles) |
| D9 | The advent calendar | Off until an organizer turns it on | On for every trip |

## 9. Checks

As before, only the code each step adds or changes is tested: a unit test per pure module, server tests for the new Cloud functions, the message test and `i18n:check`, typecheck, and lint and format. The full permission, visual and end-to-end suites are not run.

## 10. Where the build stands

Kept current while building, so that a new session can continue from here. Read this section first, then `git status`: finished pieces may still be uncommitted.

| Step | Shared inputs | Server and its tests | Web and its tests | Words in ten languages | Guide and docs |
|---|---|---|---|---|---|
| 1 Not today (I20) | ✅ | ✅ | ✅ | ✅ | ✅ |
| 2 Answer once (I8) | ✅ | ✅ | ✅ | ✅ | ✅ |
| 3 The name game (I4) | ✅ the `nameGame` setting | none needed | ✅ | ✅ | ✅ |
| 4 Medication (I31) | none needed | none needed | ✅ | ✅ | ✅ |
| 5 Simple view (I23) | none needed | none needed | ✅ | ✅ | ✅ |
| 6 Advent calendar (I1) | ✅ and the `doors` setting | ✅ | ✅ | ✅ | ✅ |

**Where things are**

- Shared: `packages/shared/src/schemas/quietHelpers.ts`; the kinds `sits_out`, `mood_check` and `wants_talk` in `schemas/notifications.ts`; the settings in `schemas/trip.ts`; four new reasons in `errors.ts`.
- Server: `apps/server/src/schema/quietHelpers.ts` (all five classes) and `apps/server/src/cloud/quietHelpers/`. Who takes part is decided by `skippersOf`, `skippedSteps` and `stepAudience` in `cloud/context.ts` and `isParticipant` in `cloud/actions/actions.ts`; the dashboard, the report and the worker use them.
- Tests: `apps/server/test/quietHelpers.sitOut.test.ts` and `quietHelpers.mood.test.ts`.

- Web, step 1: `components/quietHelpers/` (`SitOut`, `SittingOutSection`, `MoodCard`, `MoodSection`, `MoodFace`), `lib/parse/quietHelpers.ts`, `skips` on the timeline and `skipped` on a point (`lib/trip/points.ts`), `skipStep` in the outbox.
- Step 2: `cloud/quietHelpers/questions.ts` (test `quietHelpers.questions.test.ts`), `lib/questions/match.ts`, `/trips/{id}/questions` (`TripQuestions`, `QuestionForm`, `QuestionList`, `StepQuestions`), and in the chat *Add to questions for everyone* and `QuestionSuggestions`. The service worker is v14.
- Step 3: `lib/nameGame/` (rules in `game.ts`), `components/quietHelpers/NameGame.tsx`, `/trips/{id}/name-game`, the card on who's who (`Directory.tsx`), the switch in the trip's settings. Not kept offline: the pictures are not.
- Step 4: `lib/medicine/` (rules in `schedule.ts`), `components/quietHelpers/Medicine.tsx` and `MedicineCard.tsx`, `/trips/{id}/medicine` (kept offline). Added while building: a medicine with a meal also has a time for days without that meal; a reminder left unanswered gives way to the next one of the same name, so it never stands there twice; *Not this time* beside *Taken*; from three hours' difference the page suggests asking a doctor or pharmacist.
- Step 5: `lib/simple/` (now, next and when to leave in `steps.ts`; the choice on this phone in `useSimpleView.ts`), `lib/speech/readAloud.ts` (only voices that live on the phone), `components/quietHelpers/SimpleView.tsx`, shown by `JourneyScreen` instead of the Journey; the weather scene rests while it is on. The switch is in the Settings sheet under *Reduce motion* and stays after signing out, like the colour mode. When to leave is said only when the step before it that day and the next one both have a place, within a walk (the plan checker's pace).
- Step 6: `cloud/quietHelpers/doors.ts` (`tripDoors`, `saveTripDoor`; test `quietHelpers.doors.test.ts`), `lib/doors/calendar.ts` (the grid and what an empty door shows), `AdventCalendar.tsx` on My Trip and `DoorsEditor.tsx` in the trip's settings. With 7, 10 or 14 days there are 8, 11 or 15 doors: the day of departure has its own. A person behind a door is removed with them.

**Done at the end, once for all six**

- The new screens looked at in the running app on the guide's demo trip: phone and desktop, light and dark, English and Arabic. Fixed on the way: the bell's line for someone sitting out lacked its scope (`lib/notifications/values.ts`, tested for every kind in every language); the cards on My Trip were see-through in dark mode; in Arabic the simple view turned a journey round.
- The guide: new sections in *Follow the day*, *The app at a glance*, *Chat with the group*, *Share your needs*, and for organizers in *Follow the answers*, *Talk with the group* and *Settings and appearance*, in ten languages. Two new live screens (`sit-out`, `simple-view`); all 56 recorded again.
- `docs/11-feature-ideas.md`, `PROGRESS.md` and the documents on the guide and offline use.

**Left**

- Real phones: *Read it to me* with the voices they have, and the medication card over a day.
- Native readers for the new words in nine languages, like the rest.

**For every step:** words by hand in all ten catalogues, then `npm run i18n:translate -- --all --mark`; a new member screen goes into `TRIP_SCREENS` *and* both patterns in `public/sw.js` (with a new `VERSION`), and into the Settings sheet in `BottomNav.tsx`; before a push, `npm run lint` and `npm run format:check` whole.
