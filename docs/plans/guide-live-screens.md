# The guide's live screens

Status: **step 1 built** (2026-12-26): *Pack for the trip* shows a live screen in ten languages. The other 53 screens are still pictures; converting them is step 2, to be decided (L5).

## 1. Why

The guide shows every screen as a picture, taken once per language and colour mode.

| | Per language | Ten languages | Twenty languages |
|---|---|---|---|
| Pictures (54 screens, light and dark) | 108 | 1,080 | 2,160 |
| Clip files (3 clips) | 9 | 90 | 180 |
| Size | about 9.5 MB | 95 MB | about 190 MB |

Every new language adds 117 files and a long capture run. Every changed screen has to be taken again twenty times, and each retake stays in git for good (about 170 MB of guide media is in the history already). The goal is many more languages, so the number of pictures must not depend on the number of languages.

**The idea.** The words on those pictures come from the app's own messages, which every language already has. So the guide shows **the app's real screen** in the drawn phone, filled with recorded example data, instead of a picture of it.

| | Pictures | Live screens |
|---|---|---|
| A new language | 108 pictures and a capture run | nothing but its words in the demo trip's table |
| A changed button or colour | retake 20 pictures | nothing; the guide shows the new one |
| Changed example data, or a screen that asks the server something new | retake 20 pictures | record the screen again, once; a browser test says when |
| Light and dark, right to left | captured each | the app does it |

## 2. How it works

```mermaid
flowchart LR
  A["Demo trip<br/>(npm run guide:seed)"] -->|"npm run guide:record<br/>once, in English"| R["Recording<br/>content/guide-screens/packing.json"]
  W["The demo trip's words<br/>content/guide/words.ts"] --> P
  R --> P["/sv/guide-screen/packing<br/>the app's own screen"]
  M["The app's messages<br/>messages/sv.json"] --> P
  P -->|"in a drawn phone"| G["/sv/guide/member/packing"]
```

1. **A recording** holds what the server answered while one persona looked at one screen: the trip, the member, the moment, and each request with its answer.
2. **A page of its own**, `/<language>/guide-screen/<id>`, renders the same components as the app (the trip's header, the screen, the tab bar) and answers their requests from the recording. It never signs anyone in and never contacts Parse.
3. **The guide** shows that page in the drawn phone. Topics do not change: `<Screen id="packing" alt="…" />` shows a live screen when the id has a recording, and a picture otherwise, so screens move over one at a time.

### 2.1 The recording

`npm run guide:record` (`e2e/guide/record.spec.ts`, screens listed in `e2e/guide/screens.ts`) opens each screen once, in English, against the seeded demo trip with the clock at the story's moment, and writes `content/guide-screens/<id>.json`. Before anything is saved it is cleaned:

- **Words become references.** A text the app stores with translations is replaced by its key in the demo trip's table (`{ "$word": "boat" }`). The page puts the reader's language back. A text that is not in the table stops the recording, so no translatable text can stay in English unnoticed. What a person types in one language (a name, a place, a line about themselves) stays as typed, as in the app.
- **Ids are replaced** by readable, stable ones (`guideBoat`), and the times of seeding by fixed ones, so recording again changes only what changed: a new demo trip gave the same file, byte for byte.
- **Nothing secret is kept.** Session tokens and device ids are dropped; a signed file address or a token in an answer stops the recording. Then the live screen itself is opened: it must show the same words as the app, and answers it does not need are dropped. `npm run guide:check` looks for the same in what is committed.

### 2.2 The page in the frame

- The trip's frame (theme, header, cover, tab bar) is one component, `components/trip/TripFrame.tsx`, used by the trip's layout and by the live screens, so both always look the same.
- `components/guide/live/ReplayProvider.tsx` sets the browser of the frame up before the screen starts: requests to Parse are answered from the recording, everything else is held back, there is no live connection, the clock stands at the story's moment, and storage is a scratch copy, so the reader's own data is neither read nor changed.
- An address the screen believes it is at (`lib/navigation/place.tsx`), so the right tab is lit.
- Motion is off. The whole page is `inert`: nothing in it can be tapped or focused.

### 2.3 In the guide

`components/guide/LiveScreen.tsx`: the page at its real size (390 × 844), scaled to the drawn phone, loaded when the reader comes near it. Until it is ready the phone shows a quiet placeholder; if it cannot load, the phone shows the alt text and tries again when the connection returns. For a screen reader it is one image with the alt text, as before.

## 3. Security

| Concern | Answer |
|---|---|
| Framing | Only `/<language>/guide-screen/…` may be framed, and only by the app itself (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`). Every other page keeps `'none'` and `DENY`. |
| Reaching the server | The frame's policy allows connections to the page's own origin only, so not even a mistake in the replay reaches Parse. |
| The reader's session | Never read: the page does not call `auth()`; the session in the frame is made up. |
| The reader's device | The frame has its own scratch storage and no offline store. |
| What the recording holds | Personas and invented businesses at `@kickoff.test`; checked by the recorder and by `guide:check`. |

## 4. Offline

The service worker keeps a live screen as it keeps guide pages: network first, the kept copy without signal. A live screen that was never opened answers with an error, not with the app's offline page, and the phone shows the alt text. When screens of the nine pages kept ahead of time are converted (step 2), their live screens join that list; that makes them readable without signal in full, which their pictures are not today.

## 5. Checks

- `guide:check`: a live screen has a recording, its words are in the table, and it holds no secrets; a picture left behind for a live screen is an error.
- Unit: request keys and replay, words in each language, the headers of framed and other pages.
- Browser (`e2e/tests/guide.spec.ts`): the live screen shows the reader's language, nothing goes to Parse, axe passes; every recording in the folder still answers all that its screen asks.
- By hand: speed and reading offline, on a production build (section 7).

## 6. Steps

1. **Packing topic** (built): the parts above, one screen, ten languages; its 20 pictures, manifest entry and shot removed.
2. **The other screens**, in groups that share a persona and a moment. New parts needed:
   - *Numbered parts*: measured in the frame from the same anchors the shots name today, so they fit every language without a table of positions.
   - *A shared base*: screens of one trip repeat the same answers (18 screens measured: 77 different answers, 211 kB zipped in all). One base recording and each screen's differences.
   - *A first tap*: about 15 shots open something first (a dish picker, the hourly weather, the wizard). Each gets a small opening step run in the frame.
   - *Text the server writes* in the member's language (notifications): recorded per language from the server's own messages.
   - *Pictures in answers* (covers, photos): copied to `public/guide/media` once, for all languages.
   - *Fewer words per frame*: most of a live page's 49 kB is the app's whole message catalogue (38 kB); sending the parts the screen uses would leave about 12 kB.
3. **What stays a picture**: the invitation email and other things that are not a screen of the app. One picture for all languages where it has no words, English otherwise.
4. **The three clips** are dropped; the text already says the gesture.
5. **Clean up**: the capture scripts, `shots.json`, `public/guide/shots` and `public/guide/clips`. The old pictures stay in git's history; rewriting it is a separate decision.

Until a screen is converted, a new language shows its English picture (`shotLocale` in `lib/guide/shots.ts`), so adding languages does not wait for step 2.

## 7. Measured

A production build on this machine, slowed down to a slow phone (processor at a quarter, slow 4G: 1.6 Mbit/s, 150 ms), 2026-12-26.

| | Live screen | Picture |
|---|---|---|
| The topic's text can be read after | 0.3–0.5 s | 0.3 s |
| The screen shows, first visit | **5.5 s** | 2.8 s |
| The screen shows, next visit | **1.4–1.5 s** | not measured |
| The same on an ordinary phone and Wi-Fi, first and next | 0.7 s and 0.6 s | not measured |
| Loaded for the screen itself | 49 kB, and the app's code once | 72 kB |
| Stored in the repository | 98 kB for all languages (5 kB zipped) | 20 files, about 1.4 MB |

- **Looks the same.** Against the old pictures in English, Arabic, Russian and Turkish, light and dark, 0.2–0.3% of the pixels differ.
- **Offline.** Shown from the kept copy without signal; without a copy the phone shows the alt text; back online it loads by itself.
- **The cost** is the first live screen of a visit on a slow phone: about three seconds more than a picture, while the text is already there. Real phones were not tried.

## 8. Decisions

| | Decision | By |
|---|---|---|
| L1 | Live screens instead of a picture per language; the packing topic first | User, 2026-12-26 |
| L2 | Recorded answers, not a public demo trip on the server: nothing to keep running, nothing to abuse, works without signal | Default |
| L3 | A page in a frame, not the components inside the guide's page: the screen's own width, theme, storage and clock stay apart from the guide's | Default |
| L4 | Live screens stand still and cannot be operated: the guide explains, the app is one tap away | Default |
| L5 | Convert the rest, or keep pictures | **Open**, after step 1 |
