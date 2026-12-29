# Plan · The trip without a connection

Status: **built** (steps 1–7, 2026-12-25/26): the connection notice, screens that keep what they show, the trip's data kept on the phone, the member's screens kept so the installed app opens without signal, the files they show (tickets, the cover, the weather plates), the map's streets where the member looked, an outbox for answers given without signal, and a 50 MB budget with a daily sweep and *On this phone* in Settings. The user confirmed D1–D4 as recommended (2026-12-25) and D5, the 50 MB budget (2026-12-26, [section 7](#7-decisions)). What remains is checking on real phones ([section 9](#9-checks)). This is Phase 3.6 of the [roadmap](../09-roadmap.md) and the *Offline & PWA* section of [06 · Architecture](../06-architecture.md#offline--pwa).

## 1. Goal

On a trip the connection comes and goes: a ferry, a mountain road, a basement restaurant, roaming switched off. Until now the app then became useless. A tab tapped without signal ended on the offline page, and a phone that reopened the app from the home screen got nothing but that page.

What the user asked (2026-12-25):

| Asked | Where |
|---|---|
| The events are there all the time, even without a connection | Sections 3 and 5 |
| A clear message when the connection is lost | Section 2 (built) |
| As many features offline as possible | Section 3 |
| Without loading the phone with data the member needs only for a while | Section 4 |

Some things cannot work offline: chat, the photo wall, live positions, and anything other people change while the member has no signal. The app says so plainly and never pretends otherwise.

## 2. Built so far

### Step 1 · The connection notice

- **Knowing the connection** (`lib/pwa/connection.ts`). The browser's offline event counts at once. The browser says "online" whenever the phone has a network, though, even a café Wi-Fi that leads nowhere. So a request that fails for want of a connection, the live socket closing, or a screen that Next.js cannot fetch, leads to a check: a GET of Parse's `/health`, where any answer at all means the connection works. While offline, the check repeats after 5, 10, 20 and then every 30 seconds. It also runs at once when the browser reports a network or the app returns to the screen. Parse SDK 8 reports a lost connection as a `ParseError` **without a code** ("Failed to fetch"), never as code 100. `isConnectionError` handles both, and `errorKey` now shows *We could not reach the server* for it instead of a generic failure.
- **The notice** (`components/pwa/ConnectionNotice.tsx`, in `AppShell`, so on every signed-in screen). It is a near-solid card at the top, because the tab bar and the chat's composer hold the bottom. It says *You're offline · What's on screen stays here. Chat, other screens and changes wait until you're back online*. Once the data is a minute old it also says how old: *Updated 12 minutes ago*. It has *Try again*, and folds into a small *Offline* pill that stays until the connection is back. Then *You're back online* shows for 4 seconds. It is a live region, in all ten languages.
- **Nothing on screen is lost.** TanStack Query follows the monitor, not only the browser: it pauses loading and retrying while offline and refreshes once the connection is back. A failed refresh keeps the loaded data, where six screens used to replace it with *Could not load* (Journey, plan, path planner, facilities, dashboard, report).
- **Tabs wait instead of breaking.** `experimental.useOffline` (Next.js 16.5): a tab tapped offline leaves the open screen in place and opens once the connection is back. Before, Next.js fell back to a full page load, which ended on the offline page and dropped everything shown.

### Step 2 · The trip's data kept on the phone

- **The rules** (`lib/offline/keep.ts`, pure and tested). They keep the trip list, timeline, documents, who's who, weather and map route lines, and only for trips in their window (D2), counted in the trip's own days. The trip list keeps only those trips. Documents are kept only if they are the member's or the group's, by time (D3). Never another member's, even when an organizer's query returns them, and none at all without the timeline that says whose they are. The weather keeps today and the next 2 days at each place. Writes are never kept: that is the outbox's job (step 6).
- **The copy** (`lib/offline/store.ts`). It lives in an IndexedDB database of the app's own (`trip-organizer-offline`), with one entry per account, through TanStack's persister. The rules run on every save (at most every 2 s) and again on restore, so a trip whose window closed while the phone was put away never comes back. A copy older than 30 days is dropped whole, and so is a copy from another build (`BUILD_STAMP`, set in `next.config.ts`). New code only arrives online, so it refetches at once. Kept queries stay in memory for as long as the app runs (`gcTime: Infinity` in their hooks, on restore and when fetched ahead). Otherwise TanStack would drop them after 5 minutes unseen, and the next save would drop them from the phone too.
- **Fetched ahead** (`components/pwa/KeepAhead.tsx`, in the signed-in layout). While online, it loads the timeline, documents and weather of every trip in its window (no weather for a trip without places), so they are kept even if the member never opened those screens.
- **Forgotten.** The copy is wiped by both sign-out buttons, and by the landing and sign-in pages, which only signed-out visitors and expired sessions see. A save the signed-in screens had already scheduled cannot bring it back: after a wipe, nothing is written until a new sign-in.
- **The age.** When the app opens without a connection, the notice gives the age of the restored copy.
- **Shown at once, then refreshed.** The restored copy counts as old as soon as it is restored, so everything on screen refreshes straight away online. Otherwise a reload within the data's fresh time would have shown the copy instead of what changed; offline, the refresh waits.

**Measured** (2026-12-25, "Old Damascus days", 14 days, 9 members, under way): **198 KB** in all. Timeline 39 KB, weather 157 KB (3 days × the trip's places; the whole month was 727 KB, 95 % of the first copy), who's who 1 KB, a day's route lines 0.4 KB, the trip list 0.3 KB. With Parse unreachable, the reloaded trip showed today's step, "Now", its weather and the day tabs from the copy. The cover photo did not show: it is a file, which steps 3 and 4 handle.

### Step 3 · Screens offline

- **Which screens** (`lib/offline/screens.ts`). For each trip in its window: My trip, the list, the map, to-dos, emergency, documents and who's who, plus the pages of its steps near in time (48 h before to 24 h after, like tickets), and the trip list. Never organizer tools (plan, dashboard, reports, settings, partners), chat or photos. `KeepAhead` sends the list to the worker after fetching the data ahead, including each trip's first and last day and when its window closes, as instants in the trip's time zone. It also sends an empty list when no trip is in its window, so the worker drops what it held. On a first visit the message waits for the worker to finish installing.
- **The worker** (`public/sw.js`, v6). It checks the page's list (ids, paths, instants, at most 10 trips and 60 screens each), stores it in its own cache (`kept-screens`, not versioned, so a copy keeps the files it was rendered with), and fetches missing or hour-old screens ahead, one by one. It stops if the session has ended (a redirect to sign-in). With each screen it keeps the files it loads: code, styles, fonts, the icons, and the code chunks load on demand. Turbopack names those in the chunks that load them, so following the names reaches the map's library and the weather's live layer: at most 22 chunks, 1.6 MB, for the whole app. A visit to a kept screen is answered from the network and refreshes the copy. The copy is used when the network fails, answers with a server error, or keeps the member waiting more than 6 s. Screens whose trip window closed, and files no kept screen needs, are dropped each time the page sends its list. Icons and the map's worker (`/app-icons/`, `/vendor/`) are also kept as they load, network first.
- **Opening without signal.** The installed app starts at `/`. Without a connection the worker sends it to the trip happening now, or otherwise the trip list, if it holds a copy, and to the offline page if not. The screen comes from the copy and the data from the kept data, with the notice.
- **Moving between screens offline** (`components/pwa/OfflineNavigation.tsx`). A tap on a link to a kept screen loads that page, which the worker answers from its copy. Other links still wait for the connection (`experimental.useOffline`). Once the connection is back, the server-rendered parts refresh (`router.refresh()`), since a copy's header may be older than the data.
- **Forgotten.** Sign-out deletes the worker's cache from the page, and tells the worker to stop any work it started (`forget`).

**Measured** in a production build (2026-12-25, the same two-week trip under way, its ninth day). The worker kept 19 screens, **2.4 MB**: about 130 KB each, since the page carries what React needs to take it over, and 11 of them are the steps of yesterday, today and the next two days. With them come 74 files, **4.2 MB**: the code and styles, the icons, and the map's library (1.1 MB) and its worker. With the data (0.2 MB), that makes **about 6.8 MB** for this trip, inside the plan's 5–30 MB. Without signal, the app opened at `/` on the trip, with today's step and the notice, and the map tab opened with its stops drawn on the map's plain land. The plan and chat pages showed the offline page. After sign-out, nothing remained, and the app opened offline on the offline page. A first run found the on-demand chunks missing on the first visit (the page loads before the worker controls it), which made the map blank and the snow layer fail. Following chunk names fixed it.

### Step 4 · Tickets, the cover and the weather plates

- **Which files** (`lib/offline/files.ts`, `filesToKeep`). For each trip in its window: its cover photo, and only the painted plates its steps from today to two days on will show. They are worked out with the same `stepWeather` My Trip uses: 3 of the Damascus set's 12, 245 KB, where the whole set would be several MB. Also the files of the documents it keeps, by the D3 rule: the member's and the group's, from 48 h before their step to 24 h after, without a step for the whole window, pinned for the whole window, never another member's. No photos, no avatars.
- **Kept by the page.** Files are private and their links last minutes, so `KeepAhead` asks `fileUrls` for links while online, fetches the bytes with CORS, and stores them in the cache `kept-files` under a stable name (class, object, variant, position) with their metadata. A file is fetched again only when its stored object changes (the link's path), not for each new signature. Files no longer wanted are dropped; a group whose links cannot be had keeps what it had; and files are dropped only once every trip answered. Only pictures and PDFs are kept, since the copies are served from the app's own origin. They carry `nosniff`, and pictures a sandbox CSP, as the file server serves them. `KeepAhead` now also runs again when a trip's timeline, documents or weather really change (a ticket added on the way, a new step), after a 2 s pause. A refetch with the same answer costs nothing.
- **Shown from the phone.** `useFileUrls` falls back to the kept copy when it has no link, offline or because the call failed. The cover, the plates and the documents need no change of their own. The worker (v14 since the questions and the medication, docs/plans/quiet-helpers.md; v15 since the group’s map, docs/plans/shared-moments.md) answers the kept files' paths (`/__kept-file/…`); without a worker (development) they are blob URLs.
- **Opened in the app.** Offline, a document opens in a viewer sheet in the app, a picture as it is and a PDF in a frame. A new tab would open outside an installed app, away from its kept copy.
- **Keep offline.** A pin on each of the member's and the group's documents keeps it for the whole trip, on this phone, per account (`lib/offline/pins.ts`, `localStorage`). A kept document says *Available offline*. In the vault and on a step's tickets.
- **The code at the gate.** A browser cannot raise the screen's brightness. The code stays black on white, as it was, and the screen now stays on while it is shown (Screen Wake Lock, `lib/pwa/screenAwake.ts`).
- **Forgotten.** Sign-out deletes the kept files and the pins with the rest.
- **Production needs** a CORS rule on the bucket for `GET` from the app's origin ([deployment](../deployment.md#media-storage)). Without it, files show online but are not kept.

**Measured** in a production build (2026-12-25, the same trip): 3 plates, 245 KB, and a ticket uploaded for the check, 7 KB as the server's WebP. The trip has no cover photo. Without signal, My Trip showed its plate from the phone, the documents screen showed the ticket *Available offline*, and it opened in the app's viewer. After sign-out, no file remained.

### Step 5 · The map's streets where the member looked

- **Kept as seen** (`public/sw.js`, v9, D4). The trip map's tiles, its label fonts and its tile index (TileJSON) are kept by the service worker as the map loads them: network first, a copy stored beside each answer, only while a trip is in its window. Offline, or when the tile server errs or keeps the member waiting 3 s, the copy is shown; a used copy moves to the back of the queue. A place never looked at stays plain land, as before.
- **Capped at 15 MB**, least recently used out (each copy carries its size and when it was last used; trimmed every 25 new copies and with every list from the page). **Dropped** when no trip is in its window (the page's list says so) and at sign-out (the worker's `forget`, and the page deletes the cache itself, `forgetKeptTiles`).
- **Knowing a map request at once.** The browser stops an idle worker and wakes it for the next request, so the worker cannot wait for the page's list to know whether a request is the map's. The page registers it as `/sw.js?tiles=…&glyphs=…` (`lib/offline/mapSources.ts`, `workerUrl`), and the worker reads the map's addresses from its own URL (https only, http only on this machine). Every other request from another origin is left alone.
- **The worker's own policy** allowed only its own origin, which would have blocked the tiles: it now allows `connect-src` to the map's hosts and nothing else (next.config.ts, from the same `mapSources`).

**Measured** in a production build (2026-12-26, a new trip in Gothenburg, a phone-sized screen at street level): the first view kept **358 KB** (the index, two tiles, one font); panning around the old town, 1.2 MB; zooming out to the whole city, 1.6 MB. The 15 MB cap holds about ten such looks.

### Step 6 · The outbox

- **What waits** (`lib/offline/outboxRules.ts`): answering a to-do (`completeAction`), a meal, travel or slot choice (`saveChoice`), the passport's *I was here* (`stampPassport`) and the meal check (`checkMeal`). Check-in and *running late* do not exist yet; they join when they are built. Everything else still needs a connection and says so.
- **How** (`lib/offline/outbox.ts`): each write is a TanStack mutation under the key `['outbox', …]`, all in one scope, so they go out one at a time in the order made. TanStack already follows the app's connection monitor: offline a write pauses at once, and goes out once the server answers. A lost connection keeps trying (with growing pauses); a refusal does not.
- **Kept on the phone.** Paused outbox writes are saved with the account's copy (`shouldDehydrateMutation`, and `trimForKeeping` keeps only them) and resumed when the copy is restored (`resumePausedMutations`), so closing the app loses nothing. They go out with the session of the moment they are sent, and are wiped at sign-out with the rest.
- **Shown on the row** (`components/pwa/OutboxNote.tsx`): *Waiting to send. It goes out once you're back online.* on the to-do, choice, stamp or meal check it concerns; once sent, the row shows the server's answer. A refusal (a passed deadline, a full slot) stays on its row with the usual explanation and an *OK* that puts it away (kept for a day). The connection notice counts what waits: *2 changes wait to be sent* (and *2 waiting* on the folded pill).
- **The server stays authoritative.** A to-do or choice whose deadline passed while it waited is refused as before. The one exception is the passport: a stamp asked for during a step without signal carries the moment of the tap (`at`), which the server believes within the last 48 hours and not ahead of its own clock (`stampMoment`).

### Step 7 · The budget, the daily sweep and *On this phone*

- **The budget** (`lib/offline/budget.ts`, D5): at most **50 MB** for the whole app, read with `navigator.storage.estimate()` (where a browser does not say, what the app knows it keeps). After every keep pass (`KeepAhead`), above it the map's streets go first, least recently used first, then documents not needed in the next 48 hours: those without a step, then pinned ones, the largest first (`planEviction`, pure). The trip's data, its screens, the cover, the next days' plates and the documents of the next 48 hours are never given up. The app does not ask for persistent storage.
- **Not fetched straight back.** Once documents had to go, the app stays *tight* for a day: the files it keeps are only those of the next 48 hours (`filesToKeep(…, tight)`, `isDocumentSoon`), so a pass does not fetch them again at once. After the day it measures again.
- **The daily sweep.** The keep pass runs again once a day while the app is open, and when it comes back to the screen after a day away: windows that closed drop their screens, files and streets even when nothing else changed. It already ran each time the app opened and with every change.
- **Nothing after sign-out.** A keep pass still running when the member signs out stops before telling the worker, keeping files or trimming (`keepingAllowed`), so it cannot bring back a list, files or streets after the wipe (a race the fourth test made visible).
- ***On this phone*** in Settings (`components/pwa/OnThisPhone.tsx`): *12.4 MB for Old Damascus days and Old Aleppo days*, *A trip is kept from two days before until the day after, within 50 MB.*, and **Clear**, which gives up the kept screens, files and streets (the trip's data and anything waiting in the outbox stay) and lets the keep pass bring back what the trips need now while online.

What is left: checking on real phones (section 9).

## 3. What can work offline

| Feature | Offline | How | Size per trip (measured 2026-12-25 for data; files estimated) |
|---|---|---|---|
| **Journey: the events, times, places, my choices, "now/next"** | Read | Kept copy of the member's timeline query (built) | 39 KB (14 days) |
| **Plan list, activity detail** | Read | Same data | — |
| **Emergency: organizers' and local numbers** | Read; calling works (`tel:` needs no data) | Kept copy | < 10 KB |
| **To-dos** | Read, tick off (queued) | Kept copy, outbox | < 10 KB |
| **Tickets, vouchers, QR codes** | Read; the screen stays on while a code shows | QR codes from the kept document list; files kept by the D3 rule, opened in the app (built) | QR: < 1 KB; files 0.1–2 MB each |
| **The trip's cover and weather plates** | Shown | Kept files: the cover, the plates of the next days (built) | cover ~0.3 MB; 3 plates 245 KB |
| **Map** | Stops and route lines always; streets only where already seen | Stops from the timeline and route lines kept (built); tiles, fonts and the tile index kept as viewed, capped (built) | 0.4 KB a day of lines; tiles ≤ 15 MB (a look: 0.4–1.6 MB) |
| **Weather** | Today and the next 2 days, with their age | Kept copy (built) | 157 KB |
| **Who's who** | Names, roles, what members share; no photos | Kept copy once opened (built) | 1 KB |
| **Check-in, choices, "running late"** | Queued, sent when back | Outbox (section 6) | tiny |
| Chat | Only what is on screen; no sending | — | — |
| Photo wall, live positions, help requests | No: they say they need a connection. The emergency screen keeps its phone numbers | — | — |
| Organizer tools (dashboard, reports, exports, planning) | No copies. Organizers plan online | — | — |
| The guide | Already offline | Service worker (built) | — |

## 4. The storage rule: only what the member needs now, only while they need it

1. **Only trips in their window.** A trip is kept from **2 days before it starts until 1 day after it ends**. Outside its window, nothing of it stays on the phone. A member with four trips this year carries one at a time.
2. **Only the member's own view.** The timeline as the member sees it, their tickets and documents, and the trip's emergency numbers. Never organizer views, other people's documents or other members' health details. The member's own allergies stay, since the Journey shows them.
3. **Documents by time, not all at once.** A ticket is kept from 48 hours before its activity until 24 hours after. A member can pin a document to keep it for the whole window (*Keep offline*, built). Its file follows the same rule.
4. **Map tiles only where the member looked**, least recently used first out, capped at 15 MB.
5. **A budget.** At most **50 MB** for the whole app, read with `navigator.storage.estimate()`. Above it, tiles go first, then documents not needed in the next 48 hours. The app does **not** ask for persistent storage, so the phone may still clear it under pressure. The app copes with a missing copy (it simply loads again online).
6. **Cleared automatically.** Copies outside their window are dropped each time the app opens and with every save. Everything is wiped at sign-out, at *Sign out on all devices*, and when an expired session sends the member to sign in.

The data itself is small, about 0.2 MB for a two-week trip, and with its screens and their files it comes to about 6.8 MB (measured, section 2). A member on a one-week trip carries about 5–30 MB while it lasts (pages, data, a few tickets, the tiles they looked at) and nothing a day after it ends. The app’s own code is cached once, for all trips, as it is today.

## 5. Opening the app without signal (the central decision)

Decided and built: **A** (D1, step 3; section 2).

Trip screens are rendered on the Next.js server, which checks the session first. Without a connection that server is unreachable, so offline the phone needs **its own copy of each screen**, as well as of the data.

| Option | What the phone keeps | For | Against |
|---|---|---|---|
| **A · Copies of the member's screens** (recommended) | The service worker keeps the last copy of My trip, Plan, Map, To-dos, Emergency, each activity opened, and the trip list, for trips in their window. It also keeps the code files each copy needs. Offline it serves the copy, and the app fills it from the kept data | The member gets the same screens they know, the design intact, no second app to maintain | The copies contain the session token the page hands to the browser. That adds little risk: the same phone already holds the signed-in cookie, sign-out revokes the token on the server, sessions end after 30 days at most, and the copies are wiped at sign-out and at the window's end |
| **B · As A, without the token in the pages** | The same, but the browser fetches the token from a small no-store route at start | No token in any copy | Changes how sessions reach the browser, and every query must wait for the token: more work in the sign-in path |
| **C · One offline trip page** | A single precached page that draws a simpler read-only agenda, tickets and numbers from the kept data | Smallest change to the server side | A second, plainer interface for the most important moment of the trip. It drifts from the real screens |

## 6. Offline writes

Built (step 6, section 2). A to-do answered, a meal, travel or slot choice, a passport stamp and a meal check are queued in an outbox kept with the account's copy (IndexedDB) and shown as *Waiting to send*. They go out in order once the connection is back. The server stays authoritative: a change after its deadline, or to a choice that is full, comes back with the existing friendly explanation (`errors.DEADLINE_PASSED`…), shown on the row it concerns. Check-in and "running late" join the outbox when those features are built.

## 7. Decisions

| # | Decision | Recommended | Alternatives | Status |
|---|---|---|---|---|
| D1 | How the app opens without signal | **A**: copies of the member's screens, token included, wiped at sign-out and window end | B (token kept out of pages), C (one offline page) | **confirmed** |
| D2 | A trip's window on the phone | **2 days before to 1 day after** | Only during the trip; from 7 days before | **confirmed** |
| D3 | Tickets and documents | **48 h before their activity, plus pinned** | Only pinned; all of the member's for the window | **confirmed** |
| D4 | Map streets offline | **Only where the member looked, ≤ 15 MB** | Download the trip's area ahead (30–80 MB); none | **confirmed** |
| D5 | The budget | **50 MB** | 25 MB; 100 MB | **confirmed** (2026-12-26) |

## 8. Build order

1. ✅ **Connection notice**, paused and resumed loading, screens that keep their data, tabs that wait (section 2).
2. ✅ **Kept data** (section 2): the rules, the copy per account, fetched ahead, forgotten at sign-out, sizes measured.
3. ✅ **Screens offline** (D1, section 2): the worker keeps the member's screens and their files for trips in their window; the app opens on the trip without signal; kept tabs open offline.
4. ✅ **Tickets and documents** (D3, section 2): their files kept and opened in the app, a *Keep offline* pin, the screen kept on for a code; the cover and the next days' plates too.
5. ✅ **Map tiles** (D4, section 2): kept as viewed while a trip is in its window, 15 MB, least recently used out, dropped with the window and at sign-out.
6. ✅ **Outbox** (section 2): to-dos, choices, passport stamps and meal checks wait, survive a restart, go out in order; check-in and "running late" when they exist.
7. ✅ **Budget and cleanup** (D5, section 2): estimate, eviction order (streets, then documents not needed soon), a day of *tight*, the daily sweep, *On this phone* with *Clear* in Settings.

## 9. Checks

- Unit: the monitor (built, 13 tests), the notice (built, 8), the keep rules (built, 15), the copy (built, 5), fetching ahead (built, 5), the screens to keep (built, 4), moving between screens offline (built, 5), the files (built, 9), pins (built, 4), the file fallback (built, 3), the document row and the code's wake lock (built, 6), the map's streets in the worker (built, 7, run in a sandbox with a fake cache and network) and the map's sources (built, 2); the outbox's rules (built, 3) and the outbox itself with a real query client (built, 4: sent online; queued offline, waiting, sent in order; a refusal kept, a lost connection retried; kept through a restart), the notice's count (built, 1), the queued stamp's moment (built, shared 1 and server 1), and the budget (built, 6: the plan's order, nothing under the budget, never what is needed now, tight mode in the files kept, measuring and giving up on a fake cache, *Clear*) and *On this phone* (built, 1).
- End to end, with Playwright's `setOffline` and blocked Parse routes: the notice; data kept on screen; a tab tapped offline opening when back (run by hand on 2026-12-25). `e2e/tests/offline.spec.ts` (built, production builds only, `E2E_PRODUCTION=1`): a new trip in its window with a ticket file, kept; opened at `/` offline on it; a kept tab opens; the ticket *Available offline* opens in the app's viewer; chat shows the offline page; nothing left after sign-out, files included; and a second test (built): the map looked at online keeps its tiles, fonts and index, they answer offline, and none stays after sign-out (needs the internet for the real tiles); a third (built): an answer given without signal shows *Waiting to send*, survives a reload offline, and goes out once back; and a fourth (built): Settings says how much is kept for which trip, and *Clear* gives up the streets while the trip's screens come back.
- In a production build (the service worker runs only there), on a real iPhone and Android phone in airplane mode.
