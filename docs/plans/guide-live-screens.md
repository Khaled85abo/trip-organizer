# The guide's live screens

Status: **built** (2026-12-26). All 78 screens of the guide (54 at first; on 2026-12-29 two more came with the [quiet helpers](quiet-helpers.md), four with the [shared moments](shared-moments.md), eight with [well prepared](well-prepared.md), four with [close at hand](close-at-hand.md) and six with [in good company](in-good-company.md)) are the app's own screens, in ten languages, light and dark. Step 1 (*Pack for the trip*) was pushed the same day; step 2 converted the other 53 and dropped the three clips. Made faster on 2026-12-29 (section 7). Real phones have not been tried.

## 1. Why

The guide showed every screen as a picture, taken once per language and colour mode.

| | Per language | Ten languages | Twenty languages |
|---|---|---|---|
| Pictures (54 screens, light and dark) | 108 | 1,080 | 2,160 |
| Clip files (3 clips) | 9 | 90 | 180 |
| Size | about 9.5 MB | 95 MB | about 190 MB |

Every new language added 117 files and a long capture run. Every changed screen had to be taken again twenty times, and each retake stays in git for good. The goal is many more languages, so the number of pictures must not depend on the number of languages.

**The idea.** The words on those pictures come from the app's own messages, which every language already has. So the guide shows **the app's real screen** in the drawn phone, filled with recorded example data, instead of a picture of it.

| | Pictures | Live screens |
|---|---|---|
| A new language | 108 pictures and a capture run | nothing but its words in the demo trip's table |
| A changed button or colour | retake 20 pictures | nothing; the guide shows the new one |
| Changed example data, or a screen that asks the server something new | retake 20 pictures | record the screen again, once; a browser test says when |
| Light and dark, right to left | captured each | the app does it |
| In the repository | 1,170 files, 95 MB | one recording of 230 kB (19 kB zipped), the email in 19 kB, and 38 files of streets and photos, 2.1 MB, for **all** languages |

## 2. How it works

```mermaid
flowchart LR
  A["Demo trip<br/>(npm run guide:seed)"] -->|"npm run guide:record<br/>once, in English"| R["One recording<br/>content/guide-screens/recording.json"]
  L["What each screen shows<br/>content/guide-screens/screens.ts"] --> A
  W["The demo trip's words<br/>content/guide/words.ts"] --> P
  L --> P
  R --> P["/sv/guide-screen/packing/packing<br/>the app's own screen"]
  M["The app's messages<br/>messages/sv.json"] --> P
  P -->|"in a drawn phone or browser"| G["/sv/guide/member/packing"]
```

1. **The list** (`content/guide-screens/screens.ts`) says for each screen who looks at which page, at what moment of the story, what they open first, and which parts get a number. The app and the recorder read the same list.
2. **The recording** holds what the server answered while that person looked.
3. **A page per view**, `/<language>/guide-screen/<view>/<id>`, renders the app's own page in the app's own frame and answers its requests from the recording. It never signs anyone in and never contacts Parse.
4. **The guide** shows that page in the drawn phone or browser: `<Screen id="packing" alt="…" />`.

### 2.1 The recording

`npm run guide:record` (`e2e/guide/record.spec.ts`) plays the trip's story once, in English, with the clock at the story's moment: a week before, the evening before, the morning, a lost member, a storm, after the trip (`e2e/guide/story.ts`). It takes about a minute and a half. Before anything is saved it is cleaned (`e2e/guide/compose.ts`):

- **Words become references.** A text the app stores with translations is replaced by its key in the demo trip's table (`{ "$word": "boat" }`). The page puts the reader's language back. A text that is not in the table stops the recording, so no translatable text can stay in English unnoticed. What a person types in one language (a name, a role, a photo's caption) stays as typed, as in the app.
- **Shared answers are kept once.** 56 screens need 122 different answers; each screen lists the ones it uses.
- **Ids are replaced** by readable, stable ones (`guideBoat`), and the server's times by the story's. A new demo trip still moves some of them by seconds, so a full recording changes more lines than what really changed.
- **Nothing secret is kept.** Session tokens and device ids are dropped; a signed file address or a token in an answer stops the recording.
- **Pictures and streets** the answers point to are copied to `public/guide/media` and `public/guide/map`, once for all languages. Of the streets only the layers the app's map draws, the places it looks for (`lib/map/nearby.ts`) and the letters its names use are kept (`e2e/guide/streets.ts`): 0.3 MB instead of 1.3, the same picture to the pixel.

Then every live screen is opened from the recording alone: it must say the same words as the app did, find its numbered parts, and ask nothing that was not recorded.

`GUIDE_SCREENS=a,b npm run guide:record` records only those screens on the same seed; `GUIDE_KEEP=1` composes again from what was heard last. An act that changed the trip cannot be taken back: the recorder says when it needs a new seed.

### 2.2 The page in the frame

- **The same code.** The trip's frame is `components/trip/TripFrame.tsx`, the home pages' is `components/layout/HomeShell.tsx`; both are used by the app and by the live screens. Seven pages were split into a thin page that reads the session or the address and a screen that draws (`TripsScreen`, `NewTripScreen`, `ProfileScreen`, `NotificationSettingsScreen`, `InvitationView`, `PartnerPageView`, `HomeShell`).
- **The replay** (`components/guide/live/ReplayProvider.tsx`, `lib/guide/replay.ts`) sets the browser of the frame up before the screen starts: requests to Parse are answered from the recording, everything else is held back, there is no live connection, the clock stands at the story's moment, and storage is a scratch copy.
- **The device** (`lib/guide/device.ts`) is the story's too: its place, compass, time zone and permissions. A guide page raises no prompt and reads nothing of the reader's phone.
- **The scene** (`lib/guide/scene.ts`): the page opens what the topic talks about (a dish picker, the hourly weather, the wizard's second step), scrolls to it, and measures where its numbered parts are. Buttons and fields are named by the app's message keys, so they are found in every language.
- Motion is off. The whole page is `inert`: nothing in it can be tapped or focused.

### 2.3 In the guide

`components/guide/LiveScreen.tsx`: the page at its real size (390 × 844, or 1024 × 768 for organizers), scaled to the drawn frame, loaded when the reader comes near it. **The screens of a topic take turns** (`lib/guide/turns.ts`): side by side they share one processor, so the first of four used to be ready no sooner than the last. The first is in the page's HTML and starts at once; then one at a time, the nearest first, and the one in view ahead of the rest. Until it is ready the frame shows a quiet placeholder; if it cannot load, the alt text, and it tries again when the connection returns. For a screen reader it is one image with the alt text. `ScreenFigure.tsx` puts the numbers where the page says its parts are, and keeps them inside the frame.

**Its own page around it.** The live screens have their own root layout (`app/(guide-screen)/[locale]/layout.tsx`), beside the app's, because that one sends all of the app's words with every page. Each view brings only the groups of words its code can reach: `npm run guide:messages` works them out from the imports and writes `content/guide-screens/messages.json`. `guide:check` fails when a view uses another group since, and the browser test when a word is missing.

### 2.4 The invitation email

It is not a page of the app, so it has no request to record. `npm run guide:email` (part of `guide:record`) lets the server's own code write the email in every language and stores it as a tree of elements (`invitation.json`). React draws it: no HTML is injected. `guide:check` writes it again and fails when it differs.

### 2.5 Adding or changing a screen

1. Describe it in `content/guide-screens/screens.ts` (a `View` it does not know yet also needs a page under `app/(guide-screen)/[locale]/guide-screen/<view>/[id]/`, and `npm run guide:messages`).
2. `ADMIN_EMAILS=sara@kickoff.test npm run dev`, `npm run guide:seed` and `npm run guide:record`.
3. `<Screen id="…" alt="…">` in the topic, in every language.

**A new language** needs a column in `words.ts` and `npm run guide:email`. Nothing is recorded or captured.

## 3. Security

| Concern | Answer |
|---|---|
| Framing | Only `/<language>/guide-screen/<view>/<id>` may be framed, and only by the app itself (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`). Every other page keeps `'none'` and `DENY`. |
| Reaching the server | The frame's policy allows connections to the page's own origin only, so not even a mistake in the replay reaches Parse or the map's servers. |
| The reader's session | Never read: the page does not call `auth()`; the session in the frame is made up. |
| The reader's device | Scratch storage, no offline store, no real position, compass, notifications or sharing. |
| What the recording holds | Personas and invented businesses at `@kickoff.test`; checked by the recorder and by `guide:check`. |

## 4. Offline

The service worker (v15) keeps guide pages, live screens and their pictures as they are read: network first, the kept copy without signal.

**Nine topics are kept ahead, whole, with a trip that is near.** When the worker prepares a member's trip ([offline plan](offline.md)), it also keeps the nine pages a member may need on the way with their 16 live screens, code, icons and photos (`GUIDE_AHEAD`, `GUIDE_SCREENS_AHEAD`), once per language and version. That is about 1 MB to download (about 10 MB unpacked, inside the 50 MB budget; most is the app's code, which the phone has anyway). Someone who only opens the site, a restaurant for example, loads just the nine pages' text as before.

Left out on purpose: the streets behind the maps (0.3 MB for a drawing). Without signal those maps show their pins and route on plain land, as the app's own map does where nobody looked.

## 5. Checks

- `guide:check` (part of `npm run lint`): every screen is shown by a topic, has a page and a recording; every message it names exists in every language; every word, picture and street is there; no secrets; the email is the server's own; each view lists the words it uses; the streets hold what the app uses of them; the worker's list is what its topics show.
- Unit: the replay, the scene, the device, the figure and frame, the turns, the headers, and the worker keeping the guide with a trip.
- Browser: `e2e/tests/guide.spec.ts` opens every live screen in a rotating language and fails when one asks for something that is not recorded, misses a part or a word, or cannot be opened; `e2e/tests/map.spec.ts` uses the map's live screen to test the map's cards; `e2e/tests/offline.spec.ts` (production build) reads a topic it never opened without signal.

**When they fail:** *not recorded* means that the app asks the server something new; *did not appear* that a step on the way has gone. Both mean `guide:seed` and `guide:record`, after a look at the screen's entry in the list.

## 6. Steps

1. ✅ **Packing topic**: the parts above, one screen, ten languages.
2. ✅ **The other 53 screens**, the numbered parts, the opening steps, the shared recording, the map's streets, the email, and reading without signal.
3. ✅ **The three clips** (swiping days, choosing lunch, joining a pod) are dropped; the text says the gesture.
4. ✅ **Clean up**: the capture scripts, `shots.json`, `public/guide/shots` and `public/guide/clips` are gone. The old pictures stay in git's history (about 170 MB); rewriting it is a separate decision.

**Possible later:** fewer words per frame. Most of a live page's 48 kB is the app's whole message catalogue (38 kB); sending only the parts the screen uses would leave about 12 kB.

## 7. Measured

On a production build on this machine, 2026-12-26.

- **Every screen in every language.** 54 screens × 10 languages in light, and all 54 in dark in English and Arabic: each one ready, nothing unanswered, no error, no part missing. Four of the languages ran in another time zone.
- **Looks the same.** Against the app itself with the same clock, 0.0–0.9% of the pixels differ. The two help screens on the map cannot be compared that way (the server's clock is today's there) and were looked at by hand.
- **Speed**, until the topic's first screen shows, measured again on 2026-12-29, before and after the changes of that day. *Slow* is a processor at a quarter behind a line of 1.6 Mbit/s and 150 ms; *ordinary* a processor at half with 30 Mbit/s. The text is there after 1.1 s on a slow first visit and 0.2 s otherwise.

| Topic | Slow, first visit | Slow, next visit | Ordinary, first and next |
|---|---|---|---|
| Pack for the trip (1 screen) | 4.7 → 4.6 s | 1.4 → 1.3 s | not measured |
| Use the map (2) | 12.0 → 8.9 s | 2.3 → 1.5 s | 1.4 and 1.0 → 1.1 and 0.7 s |
| Follow the day (4) | 7.1 → 5.6 s | 4.0 → 1.8 s | 2.0 and 1.6 → 1.3 and 1.1 s |
| Build the plan (4, desktop) | 8.1 → 5.7 s | 4.3 → 1.6 s | not measured |

- **The map's old number was wrong.** The first measurement said 6.1 s: the browser's own throttle does not slow a worker down, and the map's code and tiles load in one. Now the whole line is slowed.
- **What helped:** the screens taking turns (most of it), the streets (0.8 MB less on the map topic), the map's code and its worker loading together as soon as the map opens (also in the app), only a view's own words (half of each page), no waiting where nothing opens, and files that never change staying in the browser's cache.
- **What did not:** loading Parse's library with the first code (faster on two topics, slower on the map; within the noise).
- **What is left** of a slow first visit is about 0.9 MB, mostly the app's own code, which a signed-in member already has. A picture showed after 2.8 s. A reader who scrolls to the second screen at once waits for it as long as before (0.3 s longer on an ordinary phone).
- **Memory.** The topic with four screens takes 50 MB, so frames out of sight are left in place.

## 8. Decisions

| | Decision | By |
|---|---|---|
| L1 | Live screens instead of a picture per language; the packing topic first | User, 2026-12-26 |
| L2 | Recorded answers, not a public demo trip on the server: nothing to keep running, nothing to abuse, works without signal | Default |
| L3 | A page in a frame, not the components inside the guide's page: the screen's own width, theme, storage and clock stay apart from the guide's | Default |
| L4 | Live screens stand still and cannot be operated: the guide explains, the app is one tap away | Default |
| L5 | Convert the other 53 screens and drop the clips | User, 2026-12-26 |
| L6 | The live screens for reading without signal come with a near trip, not with every visit; without the maps' streets | Default |
