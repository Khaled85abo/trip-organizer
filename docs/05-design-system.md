# 05 · Design system

[← Index](README.md)

Design is a top priority. The bar is that **people open the app just to enjoy it**. Three ideas carry that:

1. **Every trip has its own theme.** The organizer picks a theme per trip, so a midsummer archipelago weekend and a winter ski trip feel like two different apps ([ADR-0003](decisions/0003-per-trip-themes.md)).
2. **Motion explains what happens.** Animations show state changes: a choice is locked in, a pod fills up, the schedule shifts. They are never decoration for its own sake.
3. **Calm by default, joyful at moments.** The interface is quiet while you read and celebratory when you complete something.

---

## Visual language

The reference is the mock-ups in [`design/`](../design/): a member's trip as a path of illustrated points, a lunch with its details and choices, choosing a dish, and the "choice saved" moment. Every theme keeps this language and changes its colours, scenery and type. The organizer's tools and the sign-in pages speak the same language: planning should feel like the same place the members enjoy.

| Element | What it looks like | Where it lives |
|---|---|---|
| **Backdrop** | The theme's sky, fixed behind the content: in light themes a soft blue fading into a warm peach horizon, with faint clouds. | `gradients.ambient`, `.app-backdrop` |
| **Scenery** | Inside a trip, the top of the screen is the trip's **cover photo**, chosen by an organizer (usually the city or a landmark). It is woven into the page as in `design/`: full strength behind the header, melting into the sky below, with a soft veil of the page's colour at the very top so the trip's name stays readable over any photo. A trip without a cover shows only its theme's sky. On the trip lists, each card's top shows the trip's own picture: its cover photo, else its city as its weather scene set paints it on a fine day (framed on the skyline), else the drawn landscape of its theme, which also stays while the picture loads or if it fails. Sign-in keeps the drawn landscape. | `components/trip/TripCover.tsx`, `components/trip/TripCard.tsx`, `components/art/Scenery.tsx` |
| **Type** | Bold, friendly sans-serif headings in deep navy (Plus Jakarta Sans for Home and Archipelago), muted body text. | `typography` |
| **Cards** | Frosted glass: translucent white, a blurred backdrop, a light rim and a soft, tinted shadow, with large radii (24 px cards, 16 px controls, pills for buttons; see [Foundations](#foundations)). | `cardStyle: 'glass'`, `.card` |
| **Illustrations** | Each module has a glossy, soft-3D illustration (a plate, a bus or ferry, binoculars, a map pin, a ticket, a shield) in a round "bubble" of its own colour. The point that is happening now or next glows warm. | `components/art/ModuleArt.tsx`, `Bubble.tsx` |
| **Main action** | A glossy orange pill ("Save changes", "Choose your meal") with dark ink, from the theme's `gradients.cta` and `on-cta`. Secondary actions are frosted pills with a hairline. Blue marks selection and navigation. | `Button` |
| **Fact rows** | Small filled icons in fixed colours (a blue menu, a red allergy warning, a teal clock, a violet pin), each next to a label and a value. | `components/activity/ActivityFacts.tsx` |
| **Screen header** | Every screen opens with an illustration in its bubble, a big title and a warm line under it ("Choose your lunch · A delicious meal awaits!"), the organizer's tools included (calendar for Plan, chart for the dashboard, a shop for partners, a gear for settings). | `components/ui/PageHero.tsx` |
| **Rows** | Lists are white pill rows: an illustration or avatar on the start side, a title and a short line, a value or chevron on the end side. A row's extra actions (duplicate, copy, delete) sit behind a "more" button, never in a toolbar. | `RowCard`, `RowArt`, `RowMenu` |
| **Notes** | A soft tint with a round, filled icon ("You can change your choice until…"). Text stays in the text colour, so every tone reads at full contrast. | `Notice` |
| **Dishes** | Dish cards with an illustration (dishes have no photos), green diet tags, "Contains …" and a round check; the chosen card has a blue ring. Allergy conflicts stay under the dish in the safety colours. Confirming shows a green check with warm rays and "Enjoy your lunch!". | `components/actions/DishPicker.tsx` |
| **Sign-in** | Keycloak's pages (sign in, create an account, forgot password) use the app's sky, scenery, masthead, frosted card and orange pill, with tokens and art generated from the app. | `infra/keycloak/themes/trip-organizer` |
| **Navigation** | A floating frosted tab bar of feature icons (the current tab active and live, open to-dos as the To-dos icon's badge): Home, My trip, To-dos and Settings (organizers also get Plan). Everything else is one tap away in the Settings sheet, the emergency card included. The trip header carries only the travel case, the trip's name, where and when, and the notification bell. | `components/layout/BottomNav.tsx` |

**Accessibility over imitation.** The mock-ups use white text on orange; that cannot reach 4.5:1, so the call to action uses dark ink on the same orange. The contrast gate checks `on-cta` against every stop of the CTA gradient, as it does for the hero.

### Live art

Built 2026-12-05. The illustrations are **live**: the sailboat rocks on drifting waves and its sail fills, the ferry puffs smoke while a gull passes, the bus's wheels turn, the giraffe nods and blinks while the elephant flaps its ear and a bird hops on its back, robins bob on a birch twig while gulls cross the sky, fish swim through the aquarium, the Ferris wheel turns with its cabins upright, flames flicker, steam rises from coffee, snow falls by the sauna. 132 looks for steps since 2026-12-31 (35 at first), in `apps/web/components/art/` (`ModuleArt.tsx` and `live/`), and none of them stands still.

Rules:
- **Still is complete.** Every motion starts and ends at the drawn pose, so a still illustration is the full picture. Reduced motion (the device or the in-app choice) shows exactly that pose.
- **Live only where it helps.** The step gallery, the plan's rows and the editor's chosen look move; on the Journey only the point in focus moves, and on the map only the selected stop. Everything else rests.
- **Only on screen.** Live art animates only while it is on screen (one shared `IntersectionObserver`); a gallery of 134 kinds animates the dozen in view.
- **Cheap motion.** CSS keyframes on transforms and opacity only (`styles/live-art.css`): parts opt in with a class (`la la-bob`, `la la-spin`, …) and tune duration, amplitude and origin with custom properties. No JavaScript per frame, no filters, no layout.
- Computed coordinates are rounded (`polar()`), so server and browser render the same markup.
- **A moving part never carries a `transform` of its own.** `.la` sets the transform's origin and box, so a `transform` attribute on the same element lands somewhere else: put it on a `<g>` around the part.
- **Tricks** (`PlayBubble.tsx`, [plan](plans/playful-planning.md#4-every-illustration-moves)): the large illustration on a step's page and in a page's heading jumps, twirls or wobbles when tapped, with a burst of stars. Decoration only; nothing depends on it.
- `art.test.tsx` draws every look and fails when one is missing, does not move or renders with errors.


## Foundations

Added 2026-12-07 from the visual direction guide, [`design/travel_app_visual_direction_and_icon_design_guide.pdf`](../design/travel_app_visual_direction_and_icon_design_guide.pdf): *a calm, welcoming travel companion with expressive, story-like 3D icons, clear navigation and small moments of delight; premium and friendly, not busy or childish.* The values live in `packages/shared/src/themes/brand.ts` and reach CSS as variables on `:root` (`themes.generated.css`), the same in every theme and mode.

### Brand palette

| Colour | Guide | Use | In the Home theme |
|---|---|---|---|
| Ocean blue | `#168BEE` · `--brand-ocean` | Primary actions, links, active navigation | `primary` `#006EC3` (ocean darkened in OKLCH to 4.7:1, so it reads as text); `focus` and `path` are the guide's ocean itself (UI only, 3.2:1); dark mode `#45A3FF` |
| Warm orange | `#FF9E25` · `--brand-orange` | The main call to action, food, highlights | the heart of `gradients.cta` (`#FFB84F → #FF9E25 → #FF8A14`), dark ink on it |
| Fresh green | `#43C9A0` · `--brand-green` | Success, completed states, healthy choices | `success` `#007A5C` (same hue, 4.8:1); the completed icon halo |
| Lavender | `#8064E9` · `--brand-lavender` | Secondary features, help, special activities | icon halos |
| Sunshine | `#FFCA50` · `--brand-sunshine` | Rewards, attention accents, cheerful details | icon halos |
| Warm cream | `#F5F0E9` · `--brand-cream` | Soft surfaces, warm neutral backgrounds | available for soft surfaces |

Rules:
- **Blue acts, orange calls.** Blue marks interaction and selection; orange is reserved for the one important action of a screen.
- **Brand colours are decorative.** Text and controls use the semantic tokens (`primary`, `success`, …), which the contrast gate tests; the brand colours tint halos, glows and illustrations. Trip themes keep their own semantic colours, so a trip still feels like its own place, but every theme shares the foundations below and the icon library.
- **Few glowing things at once.** One active glow per screen region; the rest stays quiet.

### Shape, spacing, type

| Foundation | Value |
|---|---|
| Corner radius | cards 24 px (`rounded-card`), controls 16 px (`rounded-control`), pills fully round (`rounded-pill`). Every theme uses `brandRadius`; a surface inside a card takes the card radius minus its padding. |
| Spacing | 8 px steps (Tailwind 2, 4, 6, 8, …); 4 px only inside dense controls. `--space-step`. |
| Surfaces | rounded cards, generous spacing, soft shadows, translucent (frosted) surfaces where useful. Photos (a trip cover, a restaurant) sit softly blurred behind key content so text stays legible. |
| Type | deep navy text (`text`) on light themes; bold, friendly display headings. |

### Motion foundations

| Token | Value | For |
|---|---|---|
| `--motion-quick` | 150 ms | presses, small toggles |
| `--motion-base` | 250 ms | most feedback: a state change, a badge |
| `--motion-slow` | 350 ms | a choice settling, a check revealed |
| `--motion-scene` | 600 ms | only a meaningful scene change |
| `--ease-standard` / `ease-standard` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | most feedback |
| `--ease-settle` / `ease-settle` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | scale-and-settle (a favourite saved, a badge arriving) |

Feedback stays between 150 and 350 ms. Reduced motion (the device or the in-app choice) is respected everywhere, and animation never carries a status alone.

## Icon library

The app has three kinds of pictures, each with its own job:

| Kind | What | Where | Source |
|---|---|---|---|
| **Feature icons** | The guide's 32 glossy 3D objects on frosted medallions: the shared vocabulary for features and statuses | the tab bar, the header's bell, the Settings sheet (links, tiles, settings list), notifications, the activity page's and the wizard's fact tables; 24–64 px | `components/icons/` (`AppIcon`, `catalog.ts`), files in `apps/web/public/app-icons` |
| **Illustrations** | A drawn scene per kind of trip step (a sailboat, the zoo, a spa) | the Journey, step rows, screen headers (`PageHero`), empty states, 56 px and up | `components/art/` ([live art](#live-art)) |
| **UI glyphs** | Flat, single-colour symbols (Lucide) | buttons, chevrons, inline controls, the Journey card's small fact lines (below 24 px) | `lucide-react` |

One family per place: a list uses feature icons *or* illustrations, not both. Add a feature icon only when a new feature genuinely needs its own symbol; first try an existing one with a [state](#icon-states).

### Catalogue

Named in lowercase kebab-case, as the guide asks, in its four groups:

| Group | Icons |
|---|---|
| Core navigation | `my-trip` · `map` · `restaurant` · `activities` · `transport` · `directions` · `schedule` · `notifications` · `old-trips` (the app's own) |
| Personal & account | `settings` · `profile` · `favorites` · `rewards` · `safety` · `travel-info` · `support` · `help` |
| Restaurant & dietary | `dietary-preferences` · `allergies` · `menu` · `table-number` |
| Travel utilities | `qr-scanner` · `boarding-pass` · `baggage` · `wifi` · `battery` · `weather` · `photos` · `payment` · `trip-route` · `explore` · `achievements` · `confirmed` |

**The app's own additions** follow the same style from a single object on a white page in `design/icons` (a `source` in `catalog.ts` instead of a `cell`): `npm run icons:library -w @trip-organizer/web -- --only <name>` floods the page away from the edges (white parts inside the object stay), brings the object up to the guide's saturated, glossy look (more saturation and contrast, a hue nudge towards its royal blue, a gloss across the top, a contact shadow) and sets it on a drawn medallion: the guide's frosted gradient, a glow in the icon's tint from the bottom, a soft rim light. The first is `old-trips`, a photo album (2026-12-16; chosen over a suitcase with an alarm clock, which read as "coming soon" and blurred at 24 px).

Storybook shows them all under *Design system / Icon library* (Library, States, Sizes, Cues), in every theme and mode.

```tsx
<AppIcon name="restaurant" />                                  // 40 px, decorative, live
<AppIcon name="notifications" state="attention" count={3} />   // a warm badge with 3
<AppIcon name="confirmed" state="completed" size="lg" />       // a green check
<AppIcon name="safety" label="Emergency card" />               // stands alone: has a name
<AppIcon name="schedule" live={false} />                       // a long, dense list: still
```

Sizes: `xs` 24, `sm` 32, `md` 40, `lg` 48, `xl` 64 px (the medallion; what pokes out of it, like the bus's nose, draws a little beyond). The files are 192 and 96 px WebP (5–15 kB), chosen by `srcset`, so icons stay sharp up to 64 px on 3× screens. Bigger moments use an illustration instead.

### Icon states

| State | Looks | When |
|---|---|---|
| `default` | the icon on its medallion, a soft halo in its colour | available, not selected |
| `active` | brighter, a ring and a stronger halo in its colour, 8 % larger | the current tab, a selected meal, the active step |
| `completed` | a green check badge | a finished activity, a saved preference, a confirmed booking |
| `attention` | a small warm badge (with a count if given), livelier motion | a new notification, missing information, a time-sensitive update |
| `disabled` | desaturated, no halo, no motion | unavailable or not yet open |

The row around an icon always says its state in words too.

### Live icons

The user asked for live icons that draw the eye and make the app more fun (2026-12-07), so every feature icon has an idle motion of its own, in the spirit of the [live art](#live-art): the bell swings, the heart beats, the bus drives off and back, the gear turns a tooth, the suitcase hops, the camera flashes, the QR code gets scanned, the trophy and the shield gleam, wifi sends out a ring. Rules:

- **Move, then rest.** A motion takes about a second, then the icon rests in its drawn pose for about four (`attention` rests less). Instances are staggered, so a screen of icons takes turns rather than moving together.
- **Only on screen.** One shared `IntersectionObserver` (`useOnScreen`): off-screen icons rest. Read notifications rest; unread ones are live.
- **Answer the finger.** Hovering or focusing an icon's row plays its motion once, at once.
- **Still is complete.** Every motion starts and ends at the drawn pose; reduced motion shows the still icon.
- **Cheap.** CSS keyframes on transforms and opacity only (`styles/app-icons.css`), no JavaScript per frame. `live={false}` for long lists.

This goes further than the guide's "avoid continuous looping animation", on purpose: the rests, the staggering and the on-screen rule keep it calm.

On top, the guide's one-shot **cues** play when an icon's state changes (never on arrival): the map pin pulses when it becomes active, the restaurant and menu lift, transport and the boarding pass nudge forward, the bell wiggles when an alert arrives, favourites, rewards and achievements pop, and the confirmation's check is revealed with a soft green glow.

### Where the files come from

The guide's catalogue is one 1536 × 1024 image inside the PDF. `npm run icons:library -w @trip-organizer/web` (`apps/web/scripts/build-icon-library.ts`) cuts each icon out of it: it finds each medallion's centre, keeps the medallion as a solid disc (so white details, like a plate or a cloud, stay solid on dark backgrounds), keeps what pokes out of it with the page colour un-mixed, drops the label and the soft glow (the halo is drawn in CSS, per state), and writes the WebP files, which are committed. `--preview <file.png>` writes a review sheet on the light and dark page colours. `components/icons/catalog.test.ts` checks every file is there, transparent at the corners and solid at the centre.

To replace the art (say, with separately exported or animated assets from a designer, as the guide's handoff section suggests), keep the names and the medallion's share of the square (`APP_ICON_MEDALLION_SHARE`), and `AppIcon` keeps working.

## Theme system

### What a theme contains

A theme is a **package**, not just a colour palette:

| Part | Description |
|---|---|
| **Colour tokens** | Light and dark variants, mapped to semantic tokens (see [Token architecture](#token-architecture)). |
| **Gradients** | Hero/cover gradient, card sheen, ambient background. |
| **Typography** | A display and body font pair for Latin script **and** an Arabic pair, with sizes and line heights tuned per script. |
| **Shape** | Corner radius scale, card style (flat, glass, paper, raised), divider style. |
| **Texture** | Optional subtle background texture: paper grain, linen, a geometric pattern, or a noise film. |
| **Ambient effect** | A lightweight animated background layer such as falling snow, drifting petals, waves, or aurora. Lazy-loaded, and disabled under reduced motion. |
| **Celebration** | The particle shape and colours for confetti moments (petals, snowflakes, leaves, stars, …). |
| **Motion personality** | Spring presets (bouncy, floaty, crisp, silky) used by every animated component. |
| **Illustrations & icons** | Module icons and empty-state illustrations in the theme's style. |
| **Map style** | A MapLibre style JSON matching the theme (water, land, and road colours, plus label font). |
| **Invitation & email** | The invitation card design and the HTML email template. |
| **Pull-to-refresh** | A small themed animation: a sailboat crosses, a snowflake spins, a leaf falls. |

### Launch catalogue (proposal)

Six themes at launch, chosen to cover Swedish seasons and an Arabic-speaking audience. Colours are starting points; every theme must pass automated contrast tests before it ships.

#### 🌼 Midsommar Meadow
*Summer, countryside, celebrations.*
- **Palette:** cream `#FFFBF2` · meadow green `#2F7D4F` · buttercup `#F2B81F` · wildflower pink `#E86A92` · sky `#8EC9F0`. Dark base `#12231A`.
- **Type:** Fraunces (display) + Nunito (body). Arabic: Baloo Bhaijaan 2.
- **Ambient:** drifting pollen and an occasional butterfly crossing.
- **Celebration:** flower petals. **Motion:** bouncy.

#### ⛵ Archipelago (Skärgård)
*Summer by the sea, boats, islands.*
- **Palette (as built, after [`design/`](../design/)):** hazy sky `#CBE2F8` fading to peach `#FBE4D2` · navy text `#14254A` · sea blue `#1764C0` · sunny orange call to action `#FFB547 → #FF861C`. Dark mode is the same coast at dusk, base `#07172A`.
- **Scenery:** a pastel waterfront town with a brick tower and copper spires, reflected in the water, and an island with a red cottage.
- **Type:** Plus Jakarta Sans (display and body). Arabic: Readex Pro.
- **Ambient:** a slow wave line along the bottom edge and light glints on the water.
- **Celebration:** bubbles and tiny paper sailboats. **Motion:** floaty.

#### 🍂 Autumn Forest
*September to November, cabins, mushroom walks, cosy dinners.*
- **Palette:** parchment `#FBF5EE` · rust `#8C3B1F` · amber `#D98E04` · moss `#4F6B3A` · bark `#3B2A20`. Dark base `#1C1410`.
- **Type:** Playfair Display + Source Sans 3. Arabic: Amiri (display) + Noto Sans Arabic.
- **Ambient:** falling leaves that drift with the scroll.
- **Celebration:** a burst of leaves. **Motion:** soft, gentle.

#### 🌌 Winter Aurora (Norrsken)
*December to February, polar night, northern lights. Dark-first.*
- **Palette:** polar night `#0B1026` · frosted glass `rgba(255,255,255,0.08)` · aurora gradient `#3CF2B5 → #6C7CFF → #C46BFF` · snow `#EAF2FF`. Light variant base `#F4F7FF`.
- **Type:** Space Grotesk + Inter. Arabic: IBM Plex Sans Arabic.
- **Ambient:** a slowly shifting aurora gradient, twinkling stars, and soft snowfall.
- **Celebration:** a star burst with shimmering trails. **Motion:** silky, smooth.

#### 🎿 Fjäll / Ski
*Mountains, ski trips, crisp winter or spring days.*
- **Palette:** snow `#F7FAFC` · alpine blue `#1F3A5F` · safety orange `#FF6B35` · pine `#2E5E4E`. Dark base `#0E1724`.
- **Type:** Outfit (display and body). Arabic: Tajawal.
- **Ambient:** snowfall plus a parallax mountain silhouette that shifts as you scroll.
- **Celebration:** a burst of snowflakes. **Motion:** crisp, snappy.

#### 🏜️ Desert Oasis
*Warm destinations, evening gatherings, geometric elegance.*
- **Palette:** sand `#FBF3E6` · terracotta `#B5532E` · oasis teal `#1E8C8C` · gold `#D4A24C` · dusk `#2A1E3F`. Dark base `#1A1424`, with lantern gold.
- **Type:** Cormorant Garamond + Manrope. Arabic: El Messiri (display) + Cairo (body).
- **Ambient:** a subtle geometric pattern texture, heat shimmer by day, and floating lantern lights in dark mode.
- **Celebration:** golden stars and lantern sparks. **Motion:** graceful.

**Later themes:** Spring Bloom · City Nights (neon) · Travel Journal (paper, stamps, ticket stubs) · Corporate (neutral, with the organization's logo and brand colour) · Christmas Market · Lakeside Cabin.

### Per-trip personalization
- **Cover photo** at the top of the trip, woven into the page behind the header, with a slight parallax drift.
- **Accent from the photo:** the dominant colour is extracted from the cover photo and offered as the accent, then contrast-corrected automatically (OKLCH lightness adjustment) until it passes AA.
- **Logo or trip emoji** for company trips or inside jokes.
- **Light / dark / auto** chosen per member, independent of the trip's theme.

### Theme suggestions
The theme picker ranks themes using:
- **Dates:** the month or season, with Midsommar week, Christmas, and Ramadan or Eid as special date windows.
- **Destination:** coastal, mountain, city, or latitude, derived from geocoding.
- **Trip type:** taken from the template (corporate leans toward the cleaner themes).

The picker shows a **live preview**: the trip's cover, the next activity card, and an invitation thumbnail, rendered in each theme. Switching themes plays a **circular reveal** from the tapped swatch (View Transitions API, with a cross-fade fallback).

### Token architecture

Three layers. Components only ever use **semantic** tokens.

```
primitive  →  semantic             →  component
--meadow-600   --color-primary         --card-bg
--sand-50      --color-surface         --ticket-stamp
               --color-text            --seat-taken
               --color-accent          …
               --color-success/warning/danger
               --color-allergen-severe
               --radius-card, --shadow-raised
               --spring-default, --duration-fast
```

- Themes are defined in TypeScript (`packages/shared/themes/<id>/theme.ts`), with a type that forces every semantic token to be present.
- A build step generates CSS custom properties under `[data-theme="<id>"]` and `[data-theme="<id>"][data-mode="dark"]`.
- **Tailwind CSS v4** maps its theme to these variables through `@theme`, so `bg-surface` or `text-primary` work in every theme.
- The trip layout (`app/[locale]/trips/[tripId]/layout.tsx`) sets `data-theme`. Outside a trip, a neutral **Home** theme applies.
- Theme packs (fonts, ambient effect, Lottie files, map style) are **dynamically imported**, so the app only downloads the active theme.

**Safety tokens are not themeable.** Allergy severity colours and icons (`--color-allergen-*`) keep a fixed hue family in every theme: OKLCH hue 27° (severe, red), 50° (allergy, orange) and 90° (intolerance and preference, amber). Only their lightness is derived per theme and mode, from the theme's surface, until contrast passes. Severity is never shown by colour alone; it always has an icon and a text label.

**Text on the hero gradient** uses its own token, `--color-on-hero`, because the gradient can be light in one theme and dark in another. The contrast test checks it against every colour stop of the hero gradient, not only the solid tokens. The **call-to-action gradient** (`--gradient-cta`, utility `bg-cta`) works the same way with `--color-on-cta`.

The full token list, the contrast rules every theme must pass, and the CSS generator live in `packages/shared/src/themes/`.

---

## Motion

### Principles
1. **Purposeful.** Every animation answers "what just happened?" or "where did that come from?".
2. **Fast.** 150–400 ms for UI transitions. Celebrations may run up to 1.2 s but never block input.
3. **Physical.** Springs, not linear easing. Each theme's motion personality tunes stiffness and damping.
4. **Spatial continuity.** Elements morph from where they were (shared-element transitions), so the user never loses context.
5. **Interruptible.** Every animation can be interrupted by the next tap.
6. **Respectful.** `prefers-reduced-motion` disables ambient effects and parallax, swaps movement for cross-fades, and turns celebrations into a static badge. Members can also reduce motion in app settings.

### Spring presets (starting values)

| Personality | Stiffness | Damping | Mass | Used by |
|---|---|---|---|---|
| Bouncy | 380 | 18 | 1 | Midsommar Meadow |
| Floaty | 160 | 20 | 1 | Archipelago |
| Gentle | 200 | 26 | 1 | Autumn Forest |
| Silky | 120 | 22 | 1.2 | Winter Aurora |
| Crisp | 500 | 32 | 1 | Fjäll / Ski |
| Graceful | 180 | 24 | 1 | Desert Oasis |

### Signature moments

| Moment | Animation |
|---|---|
| Open an activity | The timeline card expands into the detail view (shared element). Content staggers in. |
| Journey view load | The path draws itself from the bottom up to the focus line, then the points rise in with a 30 ms stagger. |
| Scroll the journey | Points snap onto the focus line. The focused point grows and expands into its focus card, and the others scale and fade with distance. |
| Complete an action | Slide-to-acknowledge fills with the accent colour. On release, a stamp lands and the point's badge morphs into a check. |
| Choose a dish | The dish card flips into a "ticket" with a stamp landing on it. |
| Complete all to-dos | The progress ring closes, then the theme's celebration plays. |
| Invitation | An envelope opens, the card slides out, and the cover image settles with parallax. |
| Surprise reveal | Scratch-off canvas or card flip, then the celebration. |
| Seat or pod taken live | The seat or avatar pops in with a spring. Mutual pairs link with a small heart or handshake. |
| Schedule shift | Following cards ripple forward and their times roll like an odometer. |
| Headcount | The ring fills with each check-in, and a celebration plays when everyone is there. |
| Room reveal | A door opens to show the room number. |
| Plan B | The card flips to its alternative side. |
| Countdown | The digits roll. Milestone days trigger a themed moment. |
| Theme switch | Circular reveal from the swatch. |
| Pull to refresh | The theme's small animation. |
| Loading | Skeletons shimmer in the theme's colours. Never a bare spinner. |

### Tools
- **Motion** ([motion.dev](https://motion.dev)) for React: layout and shared-element animations, gestures, springs.
- **View Transitions API** for page-level and theme transitions, with progressive enhancement.
- **Lottie** (or Rive) for illustrated moments: the envelope, the door, celebrations that need art.
- **Canvas 2D** for ambient particle effects. A small in-house engine with a particle budget per device tier, paused when the tab is hidden.

### Haptics & sound
- **Haptics:** the Vibration API on supporting devices (Android) for key confirmations such as a check-in, a locked choice, or a celebration. It is ignored silently elsewhere.
- **Sound** (P5, off by default): soft themed sounds for celebrations.

---

## Journey view

The member's main trip view (product behaviour in [04 · Features](04-features.md#journey-view-p2--p3)). It is the app's signature screen, so it gets its own spec.

### Layout
- A vertical path down the middle of the screen. **Future points are above, past points below.** Each point is its module's illustration in a bubble on the path, with a pill below it: time and title. The line runs **from the day's first bubble to its last, solid, and no further**, so it connects the points and suggests nothing before the first or after the last; a day with one point has no line.
- The point in focus sits in the **middle of the view** (as built; the first spec had a focus line at 40 %). It moves to the *start* side, grows, glows warm and shows "Now" or "in 2 days" under it; its **focus card** sits on the *end* side, across the path, as in [`design/`](../design/). Sides are logical, so they mirror in RTL.
- The focus card shows the name (linking to the full page), then the few facts that matter to the member (their dish, their allergies, the time, the place), then what still needs them as one orange button. The button opens the answer in a sheet, so the member never leaves the path.
- **One page per day.** A multi-day trip shows one day at a time; the member swipes left and right between days (mirrored in RTL), or taps the **day tabs** just above the tab bar, within the thumb's reach and clear of the city at the top: a small frosted pill with "Day 1 Fri 11", "Day 2 Sat 12", … on one line each (36 px tall). The day on screen is the larger, solid (primary) one; the others are plain text on the glass. (Until 2026-12-16 the tabs were tall cards above the path, where they covered the city and were hard to reach.) Arrow Left/Right on a point also change the day. Each day keeps its own point in focus while the member looks at another. A day opens on the point happening now or next when it has one, otherwise at its first point, or for a day gone by, at its last. Only the day on screen is in the accessibility tree.
- A "Jump to now" button appears when the member has scrolled away from the current point.
- The point in focus is about a third larger than the others (92 px on phones, 104 px wide; others about 69 and 78 px), and its card is compact: a 15–16 px title, 13 px facts kept to two lines each, at most four facts (two when an answer is needed).

### Motion
- **One value per point.** How close a point is to the middle of the view (0 far away, 1 in the middle, eased) drives everything about it: how far it moves to the start side, how much it grows, the caption giving way to "Now" or "in 2 days", and its focus card fading and sliding in from the end side. So the bubbles glide with the member's finger and never jump when the focus changes hands; there is no layout swap at a threshold. (As built after review on 2026-12-04; the first build swapped layouts on focus change and felt jumpy.)
- **Settling, not snapping:** when the member lets go, the nearest point glides to the middle on a soft spring (no bounce). The browser's scroll snap and smooth scroll are quick and cannot be tuned, so they are not used for the path. Jumps within a day ("N things need you", "Jump to now") glide on the same spring. Touching or scrolling stops a glide at once.
- **Days are pages:** the horizontal swipe between days follows the finger and uses the browser's paging (scroll snap, one day per swipe), the feel members know from photo galleries. A jump to a point on another day places the point first, then slides the day in.
- **The day tabs follow the pager:** the highlight travels between tabs and each tab grows and takes the highlight's colours by how much of its day is on screen, so they move with the finger during a swipe and on the same glide after a tap; nothing switches at a threshold. "Jump to now" floats beside the tabs in a column of its own, so its appearing never moves them or the path.
- **Distance effects:** points towards the edges of the view recede (scale 1.0 → 0.88, opacity 1 → 0.6), from the same scroll position, in every browser. Only `transform` and `opacity` are animated.
- **Focus card:** the cards of the points next to the focus are ready (hidden from assistive technology and inert), so a card never pops in.
- **Auto-advance** when the next activity starts uses a gentle spring scroll, and only if the member has been idle for more than 5 s.
- **Reduced motion:** no scale or fade by distance, no auto-advance, instant settling and instant card swaps. The focused point is marked by colour, border, and weight.

### Themed path
As built, every theme draws the same soft line and bubbles, in its own colours, under its own scenery. The table is the longer-term idea for theme-specific path art.

| Theme | Path | Points | Focus line |
|---|---|---|---|
| Midsommar Meadow | A flower stem curving gently | Blossoms that open on focus | A ribbon of wildflowers |
| Archipelago | A rope line rising from the water | Buoys that bob on focus | The water surface; past points sit "under water" |
| Autumn Forest | A branch | Leaves that turn amber on focus | A soft mist band |
| Winter Aurora | A constellation line | Stars that flare on focus | The aurora band itself |
| Fjäll / Ski | A trail with switchbacks | Trail markers | A ridge line |
| Desert Oasis | A lantern-lit path | Lanterns that light up on focus | The horizon at dusk |

### Accessibility
- The DOM is an **ordered list in chronological order**. It is rendered bottom-up visually, so screen readers still read the trip in time order.
- "Focus" in the visual sense follows keyboard focus. Arrow Up and Arrow Down move between points, and Enter opens the full detail.
- Each point's accessible name includes its state, for example "Lunch, 12:30, action required: choose your dish, closes Friday 18:00".
- Nothing depends on scrolling alone. The [list view](04-features.md#timeline-list--map-p2--p3) and the actions hub reach every point and every action.

### Performance
- Points outside a window of ±15 are virtualized, which matters for long trips with many activities.
- Path art is SVG drawn once per day segment, and decorative animations pause while the member scrolls fast.

---

### Weather scenes on My Trip
Built 2026-12-15 after `design/My Trip_ Stockholm Weather Themes.png` and `design/Stockholm Adventure_ Six Weather Themes.png` ([plan](plans/weather-scenes.md)).
- **The scene, bottom to top:** the painted plate of the trip's scene set for the state (one of twelve per city, uploaded by organizers in Trip settings), fixed behind the screen and anchored to the top (on wide screens shifted so the skyline stays in the upper third); without a plate, the theme's sky and the cover photo graded by the weather (night darker and bluer, rain cooler, snow paler, fog veiled, storm dark). Then the season's **branch** in the top-start corner (blossom, leaves, autumn leaves, frost; drawn in code until painted branches arrive; sways, in gusts when windy), a **haze** in the scene's colour behind the cards, and the **live layer** on the ambient engine. The theme's own ambient effect steps aside on this screen.
- **Changing scenes:** a new plate is decoded first, then crossfades over 600 ms with the settle easing; particles change over the same 600 ms. Nothing changes while the member drags the path.
- **Glass:** cards and pills take a light tint per state (see-through blue at night, icier with a frosted rim in snow, cooler in rain and storm, milky in fog). Text tokens stay; checked with axe in every state, light and dark, LTR and RTL.
- **Badge:** a frosted disc in the top-end corner with a live icon over the temperature: dark text on light glass by day, white on deep glass at night. The bell moves to a glass button in the top-start corner (seven tabs do not fit at 320 px).
- **Weather icons:** twelve glossy live icons (sun, moon, sun and cloud, moon and cloud, cloud, dark cloud, fog, rain, sleet, snow, storm, wind): rays turn, drops fall, the flake turns, the bolt flickers once every few seconds (never a strobe).
- **Tab bar:** dressed for the state: moonlight, a glint, a cloud puff, mist, drops (one runs down), snow caps, swaying icons and a crossing leaf, a soft flash every 9 s in a storm.
- **Reduced motion:** a still frame of everything: no particles moving, no sway, no flashes, no crossfade.

## Components

A small, opinionated component library built on **Radix UI primitives**, which give accessible behaviour. shadcn/ui is the starting point, heavily restyled. **vaul** handles bottom sheets, which are the main pattern on mobile.

| Group | Components |
|---|---|
| Layout | AppShell (backdrop, scenery, header), TripHeader, BottomNav with its Settings sheet |
| Journey | JourneyPath, JourneyPoint, FocusLine, FocusCard, DayScrubber, JumpToNow |
| Activity | ActivityCard, ActivityDetail, PlanBFlip, SurpriseCard |
| Action | ActionPrompt, SlideToConfirm, InlineChoice, SignatureSheet, ActionBadge |
| Input | Button, IconButton, TextField, Select, SegmentedControl, Toggle, Stepper, ChipGroup, DateTimePicker |
| Choice | DishCard, SeatMap, TablePlan, SlotPicker, PodCard, ProgressRing, ToDoList |
| Info | Badge, AllergenChip (icon + label + severity), Avatar, AvatarStack, Countdown, WeatherChip, Toast, EmptyState, Skeleton |
| Media | MapView (MapLibre), TicketPass, PhotoGrid, StoryViewer (Trip Wrapped) |
| Overlay | Sheet, Dialog, Popover, ConfirmSheet |
| Theme | ThemeProvider, AmbientLayer, Celebration, ThemePreview, ThemePicker |
| Art | AppMark, ModuleArt (one illustration per module and transport mode), Bubble, Scenery (one per theme) |
| Icons | AppIcon (the feature icon library: the guide's 32 live icons and the app's own additions, five states) |

Every component has a **Storybook** story with toolbar switches for **theme × light/dark × LTR/RTL × reduced motion**. Visual regression tests run on those combinations (see [06 · Architecture](06-architecture.md#testing)).

**Icons:** three kinds, each with its job (see [Icon library](#icon-library)): the guide's feature icons (`AppIcon`), illustrations per kind of step (`ModuleArt`), and [Lucide](https://lucide.dev) glyphs for controls.

---

## Accessibility (WCAG 2.2 AA)

- **Contrast:** automated tests check every theme in light and dark mode. Body text needs 4.5:1, and large text and UI components need 3:1. A theme that fails cannot be merged.
- **Never colour alone:** severity, status, and availability always pair colour with an icon and text.
- **Touch targets** of at least 44 × 44 px.
- **Focus:** visible, themed focus rings and full keyboard support (Radix).
- **Screen readers:** every map has a list alternative, seat maps are navigable as a grid, and live updates such as a headcount use polite `aria-live` regions.
- **Text scaling** to 200 % without loss of content.
- **Reduced motion** is respected everywhere (see the motion principles above).
- **Plain language:** short sentences, and allergy wording reviewed for clarity in every language.

---

## Internationalization & RTL

The app speaks **English**, **Swedish** and **Arabic** (since 2026-12-25). RTL was supported from day one ([ADR-0005](decisions/0005-rtl-from-day-one.md)), so Arabic was a translation, not a redesign. Languages come from one table; adding one is described in the [languages plan](plans/languages.md).

| Rule | How |
|---|---|
| Direction | `<html lang dir>` set from the locale. Arabic uses `dir="rtl"`. |
| Layout | **Only logical properties.** Tailwind's `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`. A lint rule bans `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, and `text-right`. |
| Motion | Horizontal motion is multiplied by the direction (`x * dir`). Swipes, carousels, and progress bars flow right-to-left in Arabic. The vertical Journey path is direction-neutral, and only its side labels mirror; swiping between its days flows right-to-left. |
| Icons | Directional icons (arrows, back, chevrons, send) are mirrored. Clocks, media controls, logos, and maps are not. |
| Fonts | Each theme defines an Arabic font pair. `:lang(ar)` switches fonts and adds slightly more line height. |
| Numbers & dates | `Intl` APIs throughout. Arabic shows Western digits (0123) for now; the choice of Arabic-Indic (٠١٢٣) is open ([plan](plans/languages.md#6-open-points)). Time zones are always explicit. |
| Plurals | ICU MessageFormat through **next-intl**. Arabic has six plural forms, and messages must cover them all. |
| Content | Organizer-written text (activity descriptions, menus) can have per-language versions (stored; no screen to add them yet). Partners pick their own language. People's own text (chat, names, notes) takes its own direction (`dir="auto"`), and phone numbers and routes are isolated so they read the right way in either direction. |
| Testing | A **pseudo-RTL locale** (English text, RTL direction) from Phase 1, so RTL bugs are caught before Arabic translations exist. Visual regression runs in both directions. |

---

## Performance budgets

| Metric | Budget (mid-range Android, 4G) |
|---|---|
| Largest Contentful Paint | < 2.5 s |
| Interaction to Next Paint | < 200 ms |
| Initial JS (gzip, excluding the theme pack) | < 200 KB |
| Theme pack (fonts, ambient effect, Lottie) | < 150 KB, loaded after first paint |
| Ambient effect frame cost | < 2 ms per frame; particle count scales down on slow devices |
| Animation frame rate | 60 fps. Only `transform` and `opacity` are animated. |

Ambient effects pause when the tab is hidden and scale down automatically when the frame time rises.

---

Next → [06 · Architecture](06-architecture.md)
