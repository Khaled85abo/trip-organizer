# Plan · Weather scenes on My Trip

Status: **built** (2026-12-15), steps 0–6 and 8; step 7 waits for organizers' painted sets and a stubbed end-to-end spec (see PROGRESS.md). Scene sets: organizers paint the twelve plates per city in Trip settings and reuse them (section 5). Roadmap item 3.8 (weather). Reference: [`design/My Trip_ Stockholm Weather Themes.png`](../../design/My%20Trip_%20Stockholm%20Weather%20Themes.png) (six panels), with [`design/Stockholm Waterfront Through Six Seasons.png`](../../design/Stockholm%20Waterfront%20Through%20Six%20Seasons.png) for the storm and fog skies.

## 1. Goal and scope

My Trip (the Journey screen, `/trips/[tripId]`) shows the weather the way the mock-up does: the whole screen becomes a painted scene of the city under that weather, with a frosted badge (icon + temperature) in the top corner, and the tab bar's icons dressed for the weather (snow caps when it snows, moonlight at night, …).

**Taken from the mock-up:** the city scene behind the whole screen, the weather badge, the weather's live effects (rain, snow, leaves, stars), the light tint the scene gives cards and pills. **From the newer mock-up** (`design/Stockholm Adventure_ Six Weather Themes.png`, 2026-12-15): a frosted weather pill above the card in focus ("16°C Sunny").

**Not taken from the mock-up:** "My Trip" with the travel case and "Stockholm Adventure" (top left), and the "Thu, Apr 24" date pill (top right). The activities stay as they are now: chips, day tabs, path, bubbles, focus card and its facts. Nothing in the Journey's content changes.

**Where:** the Journey screen only. Map, Plan, To-dos, activity pages, the list and the settings pages keep today's header, cover photo and plain tab icons.

### Decisions (answered 2026-12-11)

| Question | Decision |
|---|---|
| How many conditions | **9 conditions × day/night = 18 states**, dressed by **4 seasons** (section 2) |
| Background art | **Organizers paint it, per city** (changed 2026-12-15): a **scene set** is the 12 plates of one place (section 5), uploaded in Trip settings → Weather scenes. Any trip to the same place can use a set already painted, or its organizer starts a new one. Only the organizer who started a set changes it. Temporary plates for Stockholm are cut from the two images for development (5.5). |
| Trips without scenes | A trip with a scene set gets its painted scenes (they replace the cover photo on My Trip). A trip without one, or whose set lacks the state's plate, keeps the organizer's **cover photo with the weather on top** (sky tint, particles, badge, icons). A trip with no known place shows today's look, without weather. |
| Which moment | **The step in focus:** the weather at its place and its start time (the current hour while it is happening). The scene crossfades once the path settles, never during a swipe. |
| Beyond the forecast (about 16 days) | **Typical weather for the date** from ten years of records, marked "≈" and called typical. |
| Days gone by | **The weather as it was** (recorded), so memories show the real day. |
| Seasons | **Follow the date** (in the trip's time zone, mirrored south of the equator), not the condition: a windy day in July blows green leaves. |
| Notification bell | In the tab bar **if it fits**, otherwise a small glass bell in the top-start corner. Estimate: organizers would have 7 tabs, about 50 px each at 390 px and 42 px at 320 px (under the 44 px target), and "Aviseringar"/"Notifications" do not fit. So it goes top-start, for everyone. Confirmed by measuring in step 5. |
| Provider | **Open-Meteo** (forecast, recent past, archive, history for "typical", sunrise and sunset), behind an adapter so SMHI can be added. Answers open question Q7 for weather. |
| Tapping the badge | Opens **the day's hourly forecast** for the step's place. |
| Cards and pills | **A light tint per scene**: see-through blue glass at night, icier white in snow, slightly cooler in rain and storm. |

## 2. The conditions

Each hour at a place resolves to one **condition**, a **light** and a **season**. Rain, sleet and snow also carry an **intensity** (light, moderate, heavy), which sets particle density and streak length.

### 2.1 Conditions (9)

| # | Condition | Open-Meteo / WMO codes | SMHI symbols (for a later adapter) | Badge icon, day / night |
|---|---|---|---|---|
| 1 | Clear | 0, 1 | 1, 2 | sun / crescent moon |
| 2 | Partly cloudy | 2 | 3, 4 | sun behind a cloud / moon behind a cloud |
| 3 | Cloudy | 3 | 5, 6 | cloud / darker cloud |
| 4 | Fog | 45, 48 | 7 | fog bands / fog bands with moon glow |
| 5 | Rain | 51, 53, 55 (drizzle), 61, 63, 65, 80, 81, 82 | 8–10, 18–20 | cloud with drops |
| 6 | Sleet | 56, 57, 66, 67 | 12–14, 22–24 | cloud with a drop and a flake |
| 7 | Snow | 71, 73, 75, 77, 85, 86 | 15–17, 25–27 | snowflake |
| 8 | Thunderstorm | 95, 96, 99 | 11, 21 | dark cloud with a bolt |
| 9 | Windy | none: mean wind ≥ 8 m/s or gusts ≥ 14 m/s, only when the condition would be 1–3 | the same rule | wind lines / wind lines with a small moon |

Rules:
- Precipitation and fog win over wind. Wind still leans rain and snow (0–35° by speed) and makes the corner branch sway harder.
- Intensity: drizzle and codes 51, 61, 80, 71, 85 are light; 53, 63, 81, 73 moderate; 55, 65, 82, 75, 86 heavy. 77 (snow grains) is light snow.
- The thresholds are constants in one place, unit-tested at their edges.

### 2.2 Light (2)

**Day** between sunrise and sunset at the step's place, **night** otherwise (Open-Meteo's `is_day`; computed with a sunrise equation in `shared` for typical weather beyond the forecast). In December Stockholm is dark from about 14:45, so an afternoon step already shows night, as it really is. Near the poles (no sunrise or no sunset) the sun's elevation decides. The hour around sunrise and sunset warms the day sky slightly (the golden light of the sunny panel).

### 2.3 Seasons (4): the decoration

Season by the date in the trip's time zone (north: Mar–May spring, Jun–Aug summer, Sep–Nov autumn, Dec–Feb winter; shifted six months south of the equator). It chooses:
- the **corner branch**: cherry blossom, green leaves, orange leaves, frost;
- **what the wind carries**: petals, green leaves, autumn leaves, snow grains;
- **the city's trees** in the painted plate (section 5.3).

### 2.4 The 18 states

| State | Scene (live layer on top of the plate) | Cards and pills | Tab icons |
|---|---|---|---|
| Clear · day | sun glints on the water, the branch sways gently, the season's petals or leaves now and then | default glass | a warm glint sweeps the active icon |
| Clear · night | stars twinkle, a rare shooting star, lights shimmer on the water | see-through blue glass | moonlit tint, two small stars twinkle by the active icon |
| Partly cloudy · day | clouds drift slowly | default | a small cloud puff rests on the active icon |
| Partly cloudy · night | stars, a cloud drifts past the moon | blue glass | moonlit, cloud puff |
| Cloudy · day | a slow cloud deck | slightly cooler glass | muted; a soft cloud shadow passes over the bar |
| Cloudy · night | slow drift, no stars | blue glass | moonlit, muted |
| Fog · day | mist bands drift across the city and the screen | milky glass | a mist veil drifts across the bar |
| Fog · night | mist bands, halos round the lamps | milky blue glass | mist veil, moonlit |
| Rain · day | slanted streaks at three depths, rings on the water line | cool glass | drops on the medallions, one runs down now and then |
| Rain · night | streaks catching the city's light | blue glass | drops, moonlit |
| Sleet · day | streaks and wet flakes together | cool glass | drops and a flake |
| Sleet · night | the same, lit from below | blue glass | drops and a flake, moonlit |
| Snow · day | flakes at three depths (soft bokeh close by), drifting with the wind, frost specks low down | icy white glass, frosted rim | snow caps on the icons, a flake drifts past |
| Snow · night | flakes catching the lamp light | blue glass, frosted rim | snow caps, moonlit |
| Thunderstorm · day | heavy rain and a soft sky flash at most every 6–12 s (never strobing: WCAG 2.3.1) | cooler, darker glass | drops and a rare flash on the glass |
| Thunderstorm · night | the same | blue glass | the same, moonlit |
| Windy · day | the season's leaves, petals or snow grains blow across the whole screen, down to the tab bar; the branch sways in gusts | default | icons sway with the gusts, a leaf crosses the bar |
| Windy · night | dim leaves blow, stars | blue glass | sway, moonlit |

Under reduced motion (device or in-app), every state is still: the plate, a frozen frame of its particles, no flashes, no sway. Particle density follows the ambient engine's quality tiers.

### 2.5 Where the weather comes from for a step

1. **Place:** the step's `location.geo`, else the trip's `destination.geo`. No place at all: no weather, today's look.
2. **Time:** the step's start hour; while the step is happening, the current hour.
3. **Source:** within the forecast (today to about +16 days): **forecast**. Before today: **recorded**. Beyond the forecast: **typical** (section 4.3).
4. **Scene:** the trip's scene set (`Trip.sceneSet`), its plate for the state (5.3) if painted; otherwise the cover photo with weather layers (section 3.5).

## 3. The screen

### 3.1 Top of My Trip

- The trip header (case, title, place and dates) is gone on the Journey screen. The trip's name stays as a visually hidden `h1`.
- **Weather badge** in the top-end corner (top right; top left in RTL): a frosted glass disc, 76 px on phones and 88 px wide, white rim and inner glow as in the mock-up. A live glossy weather icon (about 36 px) above the temperature (bold white, soft shadow). Temperatures come from `Intl` (`−2 °C` in Swedish, with a true minus sign); typical shows `≈14°`. It is a button whose name reads the whole state ("Weather at Nordic Bites at 12:30: rain, 12 degrees. Show the day's forecast").
- **Bell** in the top-start corner as a 40 px glass button, or in the tab bar if measurement says it fits (section 1).
- The Journey (chips, day tabs, path) moves up into the space the header used. The city stays visible behind the top rows, as in the mock-up.

### 3.2 The scene, bottom to top

1. **Plate**: the painted sky, city and water, fixed behind the whole screen and anchored to the top. A tall plate on phones, a wide one on desktop (`<picture>`). It replaces the theme's sky and the cover photo on the Journey screen.
2. **Branch** (the season's, transparent) in the top-start corner, mirrored in RTL, swaying.
3. **Haze**: the scene's own colour softening the lower part behind the cards, as in the mock-up (bright by day, deep blue at night).
4. **Live layer**: a canvas on the ambient engine with the weather effects (rain, drizzle, sleet, snow, leaves, petals, stars, fog bands, glints), plus a lightning overlay. The theme's own ambient effect (waves, aurora) pauses on this screen.
5. **Glass tint**: `data-weather` and `data-light` on the trip scope set the card and pill glass variables per state. Text tokens stay; contrast is checked in every state (section 7).

### 3.3 Changing scenes

- The Journey publishes the step in focus once the path settles (the existing settle after scroll) and after a day swipe ends. Nothing changes mid-drag.
- Same plate and state, different temperature: only the number changes (a 250 ms count).
- Different state: the next plate is decoded first (`img.decode()`), then crossfades over 600 ms with the brand's settle easing. The badge icon cross-dissolves with a small scale (250 ms). Particles change density and kind over the same 600 ms.
- Reduced motion: an instant swap.

### 3.4 The hourly sheet (badge tap)

A sheet (the existing `Dialog`) for the step's place and day: one row per hour (time, live icon, temperature, chance of rain, wind), sunrise and sunset placed between the hours, the step's hour highlighted. Recorded days say "Recorded". Typical says "Typical for 24 April here, from ten years of records. The forecast arrives about 16 days before." Footer: "Weather data by Open-Meteo.com" (licence attribution).

### 3.5 Trips without scenes

The cover photo (as today) graded by the state with CSS (night: darker and bluer; rain: cooler and dimmer; snow: paler and cooler; fog: a white veil from the middle down; storm: dark), the same haze, live layer, badge, glass tint and tab dressing. Without a cover photo: the theme's sky, graded the same way.

### 3.6 Dark mode and RTL

- Dark mode: every plate as painted, day and night, with the same haze; cards, sheets and bars use the dark surfaces with the same per-state tint. (Changed 2026-12-16 after review: dimmed day plates under a navy haze read as dusk, so a sunny morning no longer looked like one. The badge keeps dark ink on its white day bubble in both modes.)
- RTL: badge top-left, bell top-right. The branch always stays in the bell's corner (top-start, mirrored), so it never sits under the badge.

## 4. Data

### 4.1 Server

- **Adapter** `cloud/dayOf/weather/openMeteo.ts`:
  - forecast: `api.open-meteo.com/v1/forecast` with hourly `temperature_2m, weather_code, is_day, wind_speed_10m, wind_gusts_10m, precipitation, precipitation_probability`, daily `sunrise, sunset`, `wind_speed_unit=ms`, the trip's `timezone`, `past_days` for the last few days;
  - recorded: `archive-api.open-meteo.com/v1/archive` (ERA5) for days older than the forecast API's past window;
  - typical: ten years of the archive's hourly data for the place, fetched once and summarised per calendar week and hour (median temperature, most frequent condition family, share of wet hours), kept for a year.
- **Config**: `WEATHER_URL` (exists; unset = weather off in production), `WEATHER_ARCHIVE_URL`, optional `WEATHER_API_KEY` (Open-Meteo's commercial host). Development defaults to the public endpoints, as place search does with Photon.
- **Cache** `WeatherCache` (master only, unique key `kind:lat,lng:date`, TTL): forecast refreshed after 1 h, and a stale answer kept up to 6 h for when the provider fails; recorded days kept a year; typical kept a year.
- **Cloud function** `tripWeather({ tripId, from?, to? })`: trip members only (archived trips included, for memories). It gathers the trip's places, rounds them to 2 decimals (about 1 km) and returns per place the hours of the requested days, each with `{ at, tempC, condition, intensity, isDay, windMs, gustMs, precipMm, precipChance, source }`, plus sunrise and sunset per day. Rate limit 60 a minute, like `tripRoutes`.
- **Privacy**: only rounded place coordinates and dates leave the installation. Never a member, never a member's shared location.
- **Scene sets** (built 2026-12-15, `cloud/scenes/`): class `SceneSet` (`name`, `place` `{ name, geo? }` copied from the trip it was started on, `plates`: `StoredFile`s with `slot` = the plate, `createdBy`) and `Trip.sceneSet`. Functions: `sceneSets({ tripId })` lists every set for the trip's organizers, those within 60 km of the destination first (or with the same place name when either has no position), with plates painted, distance, whether the caller started it and how many trips use it; `saveSceneSet` starts a set for the trip's destination and uses it (or renames one of yours); `setScenePlate` puts an upload (purpose `scene`) in one of the 12 places or empties it (only the set's maker; atomic array operations, so parallel uploads are kept); `setTripSceneSet`; `deleteSceneSet` (maker only, refused with `SCENE_SET_IN_USE` while a trip shows it). Plates are art, not personal data: they are stored under `scenes/` (no trip owns them) and any signed-in user gets signed URLs through `fileUrls` (`SceneSet` is readable with a session, `createdBy` is a protected field, and the class is not on the REST allow-list).

Built differently from the first draft: sunrise, sunset and day or night are computed in `shared` for every source (ADR-0009), not read from the provider.

### 4.2 Shared (`packages/shared/src/weather/`)

The condition enum, the WMO mapping, intensity, the windy rule, day/night (with the sunrise equation), the season, the typical summary, the hour picked for a step, and the plate chosen for a state (section 5.3). All pure and unit-tested. Already there (`weather/scenes.ts`, 2026-12-15): the conditions, lights and seasons, the 12 plates, `plateFor`, and the scene set inputs.

### 4.3 Web

- `useTripWeather(tripId)`: TanStack Query, refreshed every 30 min while open; the last answer is kept, so poor signal keeps the scene.
- **Trip settings → Weather scenes** (built 2026-12-15, `WeatherScenesSettings`): sets painted near the destination with Use, Paint a new set, and sets for other places; the trip's set as a grid of its 12 places (the one in hand outlined), and for the place in hand what to paint, when My Trip shows it, a hint when a painting is small or wide, and (for the set's maker) Add, Replace and Remove. After each upload the next empty place is taken up.
- `WeatherSceneProvider` in the trip layout: the Journey publishes the focused step's state; the backdrop, badge and tab bar read it. Outside the Journey screen the provider is empty and everything looks as today.
- The trip layout switches the header and the backdrop by route (the Journey root versus the rest) with a small client component, since `AppShell` and `TripHeader` are server components.
- **Development override**: `?weather=rain&light=night&season=autumn&temp=12&intensity=heavy` on the Journey (development only, like the development sign-in), and a `/dev/weather` gallery with all 18 states × 4 seasons, for review and screenshots.

## 5. Art (the organizers' part)

A **scene set** is the 12 plates of tiers 1 and 2 below for one place. Organizers paint (upload) them in Trip settings; a set can be used by any trip and changed only by the organizer who started it. A set may be incomplete: a state whose plate is missing shows the cover photo with the weather (3.5).

### 5.1 Plates (painted sky, city and water)

**Size:** tall 1290 × 2796 px for phones (wide 2880 × 1620 for desktop, later). PNG or JPEG, sRGB, up to 30 MB. The server re-encodes each upload (upload purpose `scene`) to WebP at full size (longest side up to 2880 px) and a 480 px thumbnail. Still to do: AVIF and a 780 px copy for 2× phones (about 250 kB each), in the upload step rather than a build script.

**Composition (tall plate):**
- The skyline (City Hall's tower and Gamla Stan) from about 14 % to 27 % of the height; the tower at about two thirds of the width; the waterline at about 27 %.
- Calm sky in the top-right corner (x 72–100 %, y 3–15 %): the badge sits there.
- Little detail in the top-left corner (x 0–30 %, y 0–25 %): the bell and the branch go there.
- 27–45 %: water and reflections. 45–100 %: soft atmosphere (clouds, mist, water haze) in the scene's colours, low detail, lighter in the middle where the cards are. The bottom 12 % calm (tab bar).
- **Not in the plate:** text, UI, the corner branch, falling rain, snow, leaves or petals, lightning bolts (the app draws all of those live).
- The same painterly pastel style and skyline as the mock-up.

**Prompt template:** "Painterly pastel illustration of the Stockholm waterfront with City Hall's tower and Gamla Stan, in the style of the attached reference, *[scene]*. Portrait 1290×2796. The skyline across the upper third with its waterline at 27 % of the height and the tower at two thirds of the width, calm water with reflections below it, then soft *[colours]* haze and clouds filling the lower half with little detail. Calm sky in the top-right corner. No text, no user interface, no tree branch in the corners, no falling rain, snow or leaves, no lightning."

| Tier | Plate | Scene | Mock-up reference |
|---|---|---|---|
| 1 | `clear-day-summer` | blue sky, peach clouds, low golden sun on the left, green trees | Sunny 16° |
| 1 | `rain-day-green` | dark slate clouds, dim city with lit windows, wet reflections | Rain 12° |
| 1 | `snow-day-winter` | pale blue-white sky, snow on roofs, frosted trees | Snow −2° |
| 1 | `bright-day-autumn` | soft blue sky, streaky clouds, orange and yellow trees | Windy 17° |
| 1 | `clear-night-green` | deep navy sky with stars and a moon, lit city, golden reflections | Night 8° |
| 1 | `bright-day-spring` | blue sky, fluffy clouds, trees in blossom | Partly cloudy 20° |
| 2 | `overcast-day-green` | even grey-white sky, dry city, soft light | — |
| 2 | `fog-day` | mist over the water, city faded, lamps glowing | Six Seasons: fog |
| 2 | `storm-day` | dark, dramatic storm clouds, city still lit | Six Seasons: storm |
| 2 | `cloudy-night` | overcast night, lit windows, wet reflections, no stars | — |
| 2 | `clear-day-winter` | clear blue sky, snow on roofs, frosted trees | — |
| 2 | `snow-night-winter` | snowy night, snow on roofs, lit windows | — |
| 3 | `clear-night-winter` | stars over a snow-covered city | — |
| 3 | `clear-night-autumn` | stars, autumn trees in the lamp light | — |
| 3 | `overcast-day-autumn` | grey sky, autumn trees | — |
| 3 | `overcast-day-winter` | grey sky, snow on the ground | — |

Tiers 1 and 2 (12 plates) cover all 18 states and make a scene set. Tier 3 is not part of a set for now: those states use the fallbacks in 5.3.

### 5.2 Branches (4)

Transparent PNG, 1200 × 1600 px, the branch entering from the top-left corner and reaching about a third across: cherry blossom (spring), green leaves (summer), orange leaves (autumn), frosted (winter). The app dims them at night.

### 5.3 Which plate a state uses

| State family | Spring | Summer | Autumn | Winter |
|---|---|---|---|---|
| Clear, partly cloudy, windy · day | `bright-day-spring` | `clear-day-summer` | `bright-day-autumn` | `clear-day-winter` |
| Cloudy · day | `overcast-day-green` | `overcast-day-green` | `overcast-day-autumn` → `rain-day-green` | `overcast-day-winter` → `snow-day-winter` |
| Rain, sleet · day | `rain-day-green` | `rain-day-green` | `rain-day-green` | `rain-day-green` |
| Snow · day | `snow-day-winter` (any season) | | | |
| Fog · day | `fog-day` (any season) | | | |
| Thunderstorm · day | `storm-day` (any season) | | | |
| Clear, partly cloudy, windy · night | `clear-night-green` | `clear-night-green` | `clear-night-autumn` → `clear-night-green` | `clear-night-winter` → `snow-night-winter` |
| Cloudy, fog, rain, sleet, thunderstorm · night | `cloudy-night` | `cloudy-night` | `cloudy-night` | `snow-night-winter` |
| Snow · night | `snow-night-winter` (any season) | | | |

`a → b`: plate *a*, or *b* until *a* exists. With sets of 12 (5.1) it is always *b*: `plateFor` in `packages/shared/src/weather/scenes.ts`. Partly cloudy and windy differ from clear by their live layer (drifting clouds; blowing leaves and swaying branch) and the badge.

### 5.4 Badge icons

Drawn in code as glossy SVG in the style of the existing live art (`components/art/live/weather.tsx`), so they animate: the sun's rays turn, drops fall, the flake turns, the moon glows, the bolt flickers once in a while. 12 icons: sun, moon, sun-cloud, moon-cloud, cloud, dark cloud, fog, rain cloud, sleet cloud, snowflake, storm cloud, wind. Separately made art can replace them file for file later.

### 5.5 Until organizers paint them

A development scene set "Stockholm (temporary)", made by the seed: the strips of *Stockholm Waterfront Through Six Seasons* (summer, rain, snow, storm, fog, autumn), with the sky extended upward and the water and haze downward in their own colours; night plates darkened from the summer strip with code-drawn stars. Soft on phones, but enough to build and review everything else.

## 6. Build order

One area at a time in the main session, each checked before the next; PROGRESS.md updated after each.

| Step | Area | Done when |
|---|---|---|
| 0 | ✅ Scene sets (2026-12-15): shared plates and `plateFor`, `SceneSet` and its Cloud functions, the `scene` upload, Trip settings → Weather scenes | Done: `weather/scenes.test.ts` (7), `test/scenes.test.ts` (13), the files, media and schema tests; the flow in a browser at 390 px, 1280 px and pseudo-RTL with axe |
| 1 ✅ | Shared weather model (2.1–2.5, 5.3) | Every WMO code mapped, edges of wind and intensity, day/night incl. polar cases, seasons in both hemispheres, the plate for every state × season, all unit-tested |
| 2 ✅ | Server: adapter, `WeatherCache`, `tripWeather`, config | Server tests with a stubbed `fetch` pass (section 7) |
| 3 ✅ | Scene: the trip's set's plates, branch, haze, glass tint, crossfade; the temporary Stockholm set in the seed; dev override and `/dev/weather` | All 18 states × 4 seasons render in the gallery at 390 px and 1280 px |
| 4 ✅ | Live effects on the ambient engine: rain, drizzle, sleet, snow, leaves, petals, stars, fog, glints, lightning; still frames under reduced motion | Each effect within the 2 ms frame budget on a 4× CPU-throttled phone profile; no flash faster than WCAG allows |
| 5 ✅ | My Trip: header removed, bell (measured, then placed), badge and hourly sheet, scene following the focused step, card and pill tint, cover photo with weather outside Stockholm | The Journey matches the mock-up's weather parts side by side, with the activities unchanged |
| 6 ✅ | Tab bar dressing for the 18 states | Snow caps, moonlight, drops, sway, glint, cloud puff, mist; live, still under reduced motion |
| 7 | The organizers' art, final pass | A real set uploaded through Trip settings; screenshots next to each mock-up panel; axe in every state, light and dark, LTR and RTL; image weight and frame budget checked |
| 8 ✅ | Docs | 04 Weather, 05 weather scenes, badge and icon dressing, 06 provider and cache, 07 `WeatherCache`, 08 what leaves the installation, 10 Q7, ADR-0009 (weather provider), PROGRESS.md |

## 7. Checks (only what changes)

- **Shared:** new `weather/*.test.ts` (`scenes.test.ts` exists).
- **Scene sets:** `test/scenes.test.ts` (exists): organizers only, stored under `scenes/`, parallel uploads kept, replace and remove delete the old painting, only the caller's own `scene` uploads, signed URLs with slots, no REST reads or writes, near sets first, reuse without changing, rename, delete only when unused.
- **Server:** new `test/weather.test.ts` with a stubbed `fetch`: members only, outsiders refused, archived trips allowed; rounded places and nothing about members in outgoing URLs; cache hits without a second fetch; forecast, recorded and typical by date; provider failure gives the stale answer or none, never an error page; rate limit. Plus `test/schema.test.ts` for the new class.
- **Web:** unit tests for the step's state from the focused point, the badge (name, typical marker, minus sign, `Intl` units) and the tab dressing; Storybook stories for the scene (18 states × seasons) and the badge, with visual + axe on those stories only.
- **End to end:** a new `e2e/tests/weather.spec.ts` with the weather stubbed: no header on My Trip, badge and bell present, the scene changes when swiping to another day and when the focus moves to an evening step, the hourly sheet opens, axe in a few states.
- **In a browser:** phone 390 × 844 and desktop 1280, next to each mock-up panel; RTL; dark mode; reduced motion; a performance trace (the live layer under glass cards with `backdrop-filter`); no console errors.
- Typecheck, ESLint, Prettier, logical CSS and i18n on the touched files. The full suites are not run.

## 8. Risks and notes

- **Glass over a moving canvas:** every frame of the live layer makes the browser re-blur the glass above it. Measure on a throttled phone profile; if it costs too much, cap the layer's frame rate or keep particles mostly where there is no glass.
- **Image weight:** only the current plate loads with the page (high priority); the next is fetched when the focus moves near it. The service worker caches them later (3.6).
- **Open-Meteo terms:** free for non-commercial use with attribution (CC BY 4.0); a commercial pilot needs their paid plan or a self-hosted copy. Recorded in ADR-0009.
- **Typical weather is an estimate:** always marked "≈" and called typical, never shown as a forecast.
- **No alarms:** severe-weather warnings and the Plan B suggestion to organizers (docs 04) are a separate, later item. Nothing alarming stays in view.
- **Found while planning:** with 6 tabs, Swedish "Inställningar" probably does not fit its tab at 390 px today. Checked during the bell measurement (step 5).
- **Desktop plates** (wide) come after the tall ones; until then, the tall plate is anchored so the city stays in view.
