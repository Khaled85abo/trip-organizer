# The guide: step-by-step help for every role

Status: **built**. First version 2026-12-16 (a story for members, a handbook for organizers); **rewritten 2026-12-26** as task-based help for all four roles, after chat, ten languages, offline use, the day companions and phone notifications had made it out of date. This page describes the guide as it is now; the first plan is in git (`git show 72106fc:docs/plans/guide.md`).

## 1. Goal and readers

Anyone who opens the guide finds **what to do next within a minute**: by searching, by choosing their role, or by tapping "?" where they are in the app.

| Reader | What they get |
|---|---|
| **Members** | 20 topics, in the order a trip goes: get started, before, during, health and safety, after, more |
| **Organizers and co-organizers** | 15 topics: set up the trip, people and partners, before departure, during, after, more |
| **Group guides** | 3 topics: the role and its limits, a request for help, keeping the group together |
| **Partners** (a restaurant, a bus company) | 3 topics: their page, the guests' needs, menu and updates |

**Why it changed.** The first guide told a story in eleven chapters. It read well once, but a reader with a question had to know which chapter held the answer, and every new feature had to be written into the plot. Topics are named after what the reader wants to do, stand on their own, and a new feature gets a new topic.

**Not in the guide:** running the platform ([deployment.md](../deployment.md), the [Parse Dashboard handbook](../tools/parse-dashboard-handbook.md)), and anything not built. The guide never says "coming soon".

## 2. The guide at a glance

```mermaid
flowchart TD
  hub["/guide<br/>Search · Choose your role · Common tasks"]
  hub --> M["/guide/member<br/>For members"]
  hub --> O["/guide/organizer<br/>For organizers"]
  hub --> G["/guide/group-guide<br/>For group guides"]
  hub --> P["/guide/partner<br/>For partners"]
  M --> MT["/guide/member/‹topic›"]
  O --> OT["/guide/organizer/‹topic›"]
```

| Role | Section | Topics |
|---|---|---|
| Member | Get started | Join a trip · The app at a glance · Share your needs |
| | Before the trip | To-dos and deadlines · Choose your meals · Choose how you travel · Pack for the trip |
| | During the trip | Follow the day · Use the map and find the group · Changes and notifications · Chat with the group · Free time and small groups · Without a connection |
| | Health and safety | Allergy card and meal check · Get help · Answer a safety check |
| | After the trip | Photos and memories · Passport and postcards |
| | More | Your account · Questions and answers |
| Organizer | Set up the trip | Create a trip · Settings and appearance · Build the plan · Choices and deadlines |
| | People and partners | Invite people and give roles · Work with partners |
| | Before departure | Follow the answers · Check the plan before you leave |
| | During the trip | Change the plan during the trip · Talk with the group · Help requests and meal checks · Run a safety check |
| | After the trip | After the trip · Privacy and personal data |
| | More | Questions and answers |
| Group guide | | Your role as a group guide · Answer a request for help · Keep the group together |
| Partner | | Open your page · Read the guests' needs · Publish your menu and send updates |

The list, its sections, the pictures and the related topics are in `apps/web/lib/guide/topics.ts`.

**Search** covers titles, summaries, headings and the words of every topic, labels included. All words must match; titles rank first, and a heading that says it is opened directly. It forgives case, accents and the forms of a letter in Arabic and Persian (`lib/guide/search.ts`), and works offline: the words come with the page.

## 3. A topic page

1. **The way back:** The guide › For members.
2. **Title and one line** saying what the reader can do after reading, on a painted band.
3. **Where to find it:** the way in the app, in the app's own words (*Settings › Packing list*).
4. **On this page**, when there are two headings or more.
5. **The steps**, numbered, with the real screen beside them.
6. **Related topics**, previous and next, and the date the guide was last gone through (`guideUpdated`).

From 1024 px the role's other topics stay beside the page; from 1280 px so do the page's headings.

## 4. How a topic is written

- One task per topic. The first line helps already; background comes later or not at all.
- Numbered steps for what the reader does, a list for what they get. Short sentences, "you", the active voice.
- Buttons and screens are named with `<Ui k="…">`, never typed.
- *Important* only for what a reader must not miss (an allergy, an emergency, something that cannot be undone); *Good to know* for what calms or explains, such as who sees what.
- Say what the app does today, checked in the code. No promises, no praise.
- Screens show an invented trip (*Kick-off on Sandhamn*); the text speaks to the reader and names no characters.

## 5. The visual toolkit

| Visual | Component | Notes |
|---|---|---|
| Real screens | `<Screen id alt>` with `<Spot at>` | A drawn phone (390 × 844) or browser (1024 × 768), the capture for the reader's language and colour mode, up to four numbered parts. *Pack for the trip* shows the app's own screen instead of a capture ([live screens](guide-live-screens.md)) |
| Clips | `<Clip id alt>` | Three gestures: swiping days, choosing lunch, joining a pod. They play only on screen, with a pause button |
| Diagrams | `<Diagram id>` | `allergy-flow`, `choice-life`, `roles`, `permissions` (who can do what), `trip-life`, `partner-scopes` |
| Notes | `<GoodToKnow>`, `<Important>` | |
| Painted bands | `GuideScene` | The weather plates, dimmed in dark mode |

### 5.1 How screens and clips are made

`npm run guide:seed && npm run guide:capture`, against the dev stack with the clock frozen in June 2027.

- **Seed** (`scripts/seed-guide.ts`, words per language in `apps/web/content/guide/words.ts`): the personas with `@kickoff.test` addresses, invented businesses, one trip with every feature the guide shows.
- **Capture** (`scripts/capture-guide.mjs`, `e2e/guide/`): the shots run in stages, because some change what others show. Within a stage that only reads the trip, four languages are captured side by side; the rest run alone. `GUIDE_LOCALES`, `GUIDE_MODES`, `GUIDE_SHOTS`, `GUIDE_CLIPS` and `GUIDE_STAGE` narrow a run. Runs must not overlap. After the last stage the trip is archived: seed again before retaking an earlier screen.
- **Output:** 53 screens × 10 languages × light and dark in `apps/web/public/guide/shots`, 3 clips × 10 languages in `public/guide/clips`, the parts' positions in `lib/guide/shots.json`. About 95 MB in all; pages load only what is shown.
- The capture is also a test: when a button moved or a flow broke, it fails and names the shot.
- **Live screens** replace the captures, one screen at a time, so that a new language needs no pictures: `npm run guide:record`, see [guide-live-screens.md](guide-live-screens.md). *Pack for the trip* is the first.

## 6. Where it lives and how people find it

Public, outside the `(app)` group: no sign-in, no trip data, `noindex` until the product's name (Q1) is settled.

| From | To |
|---|---|
| Settings › The guide; an empty trip list | The start |
| The invitation page, "New here?" | *Join a trip* |
| After the first consent step | *The app at a glance* |
| "?" beside *When choices close*, the partners intro, *Weather scenes* | The matching organizer topic |
| "How this page works" on the partner's page | *For partners* |

**Old addresses** (`/guide/story/…`, `/guide/organizer/invite`, `/guide/organizer/on-the-day`) are redirected for good (`movedPages` in `topics.ts`, `redirects` in `next.config.ts`).

**Offline:** the service worker keeps every guide page as it is read, and nine ahead of time in the language of the page that installs it: the start, the member page, *Follow the day*, the map, *Without a connection*, *Get help*, the safety check, the allergy card, and the group guide's *Answer a request for help*. Pictures and live screens are kept once seen.

## 7. Content and languages

- `apps/web/content/guide/<locale>/<role>/<topic>.mdx`, each with `meta` (title, summary), listed in `content/guide/index.ts`. English, Swedish, Arabic, Finnish, Persian, French, German, Turkish, Spanish, Russian; another language falls back to English.
- Every language has the same topics, screens, parts, notes, labels and number of headings: links to a heading (`#section-2`) work in all of them.
- Headings are plain text (no `<Ui>`): "On this page" and the search read them.
- The frame's words are `guide.*` in `messages/<locale>.json`. Translations follow `scripts/i18n/brief.md` and the glossary. Native review is open for the nine translated languages.

## 8. When something changes in the app

1. **A label:** nothing to do; the guide follows the messages.
2. **A screen:** retake it (5.1), and look at the parts' numbers. A live screen follows the app by itself; record it again when its example data changes or the browser test says it asks something new.
3. **A feature:** add or change the topic in ten languages, its entry in `topics.ts` and `index.ts`, its shot in `e2e/guide/shots.ts`; move `guideUpdated`.

## 9. Checks

- `npm run guide:check` (part of `npm run lint`): topics, screens, clips, parts, notes, diagrams, labels, headings and alt texts, in every language; the live screens' recordings.
- Unit: `lib/guide/topics.test.ts` (addresses, sections, menu paths, redirects), `lib/guide/search.test.tsx`, `lib/guide/replay.test.ts` (live screens), `components/guide/*.test.tsx`.
- Browser: `e2e/tests/guide.spec.ts`, with axe on the start, a role, the search, a topic, a live screen, the table in dark mode, the language menu and a mirrored phone.

## 10. Not done

- Printable sheets (organizer checklist, partner card, member pocket card), "Try it" panels, links in the invitation and partner emails.
- Clips in dark mode (dark readers see the light ones).
- A native speaker's read-through of the nine translations.
