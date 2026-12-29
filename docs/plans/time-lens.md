# Plan · Time lens: monuments through time

Status: **planned** (2026-12-24). Nothing is built. The user confirmed every decision as recommended ([section 14](#14-decisions)). It belongs with Phase 3 (*Delight & day-of*). The next step is the spike ([section 15](#15-build-order), step 0).

## 1. Goal

A member stands in front of the Citadel of Aleppo or in the courtyard of the Great Mosque. On that step they tap **Time lens** and point the phone at the monument. The app recognizes the monument and fades from the live camera into the same view, then runs time backwards: restorations come undone, walls come down, the hill turns back into a Bronze Age temple mound. Then it moves forward through each era until the monument looks as it does today, and hands back to the live camera.

The member can **move the phone around during the journey and the historical view follows**. Turning left shows the old town beside the citadel as it was in that century, and tilting up shows its sky. The experience is meant to be immersive, and the same content should later play in **VR headsets** at home and in **mixed-reality glasses** on site.

What the user asked for (2026-12-24):

| Asked | Where in this plan |
|---|---|
| A button that starts the camera | Section 3 |
| Recognize the citadel or the mosque when the camera points at it | Section 5 |
| Start from how it looks now, go through history, end at how it looks now | Section 3 (the journey) |
| The historical view follows as the phone moves | Sections 2 and 4 |
| VR or MR later | Sections 2 and 8 |
| A collection of monuments that grows over time | Section 9 |
| A service to make the content | Section 7 |

## 2. The central decision: history is placed around the viewer, not filmed

A video is a flat picture with its framing chosen by whoever made it. It cannot follow the phone. When the member turns 40° to the left, the video has nothing there to show.

So each monument's history is stored as **eras placed in space around a viewpoint**, aligned with the real monument. Each device renders as much of that as it can:

| Level | Devices | What follows what | Content it needs | When |
|---|---|---|---|---|
| **L1 · Look around** | Any phone, iPhone Safari included | Turning and tilting the phone (gyroscope and compass, corrected by recognition) | One **360° panorama per era**, taken from the viewpoint | **v1** |
| **L3 · VR at home** | Quest, Vision Pro, Android XR (WebXR `immersive-vr`) | The head | The same L1 panoramas (stereo pairs later) | Soon after v1. L1 content plays there unchanged |
| **L2 · Walk around** | Android Chrome (WebXR AR). iPhone through a native app or the open-sourced 8th Wall engine | Turning **and walking** | A **3D model or Gaussian splat per era**, placed at real-world coordinates | Later |
| **L4 · MR on site** | Passthrough headsets and glasses | Head and walking, anchored to the monument | L2 scenes plus anchoring | Future |

**Why following rotation alone (3 degrees of freedom) is enough for v1.** The citadel's walls are 50–300 m from the square, and the mosque's minaret is about 30–50 m across the courtyard. Stepping 2 m sideways shifts a wall 100 m away by about 1°. Turning the phone is what the eye notices. As long as the member stays within a few metres of the viewpoint, a view that follows rotation feels pinned in place. If they walk away, the app asks them to come back or offers the next viewpoint.

**Rule: we own the masters in open formats.** That means equirectangular panoramas (TIFF/PNG/EXR), depth maps, glTF meshes, PLY/SPZ splats, WAV sound and JSON story files. Tools change fast. 8th Wall's hosted platform closed in February 2026, and one report says World Labs' Marble closes in January 2027. The app depends on no vendor at runtime. Vendors are only production tools.

## 3. The experience

```mermaid
flowchart LR
    A["Step card<br/>Time lens"] --> B["Permissions<br/>camera + motion"]
    B --> C["Searching<br/>outline + ring"]
    C -->|recognized, held ~1 s| D["Lock<br/>align to the real view"]
    D --> E["Hand-off<br/>camera fades into today's panorama"]
    E --> F["Rewind<br/>now → earliest era"]
    F --> G["Forward<br/>era by era, look around freely"]
    G --> H["Now<br/>fade back to the live camera"]
    C -->|no match after 15 s, no camera, desktop| X["Explore from home<br/>drag or move to look"]
```

1. **Where it appears.** A small glossy *Time lens* bubble appears on the step's card and page, only for steps linked to a monument viewpoint ([section 9](#9-the-library-data-and-roles)). It idle-animates like the other live icons and is never alarming. Before and after the trip, the same entry opens **Explore from home** (step 7).
2. **The first time only**, a short sheet explains the feature: the camera picture stays on the phone; stand at the viewpoint (shown on a mini map); stand still and keep aware of people around you. Then come the **camera** and **motion sensor** permissions. iOS only grants motion inside a tap (`DeviceOrientationEvent.requestPermission()`), so both are asked for from the same tap.
3. **Searching.** The live camera fills the screen with a faint **outline** of the monument as seen from the viewpoint. A ring fills while recognition holds, following the score smoothly rather than jumping. If the member is far from every viewpoint (location checked on the phone only), the screen says where to stand.
4. **Lock and hand-off.** Recognition gives the viewpoint and where the monument sits in the frame. That fixes the panorama's direction to the real world (section 4). **Today's panorama**, photographed from the same spot, fades in over the camera picture. The two match, so the member sees the same scene. The people in the square fade out, and then time begins to run backwards.
5. **The journey** (about 90 seconds by default). First a fast rewind through the eras to the earliest, then forward, with each era held for 5–8 seconds. An **era chip** shows the years and name ("1213 · al-Zahir Ghazi's gate"), and a short caption appears below it. The member can **look around freely the whole time**. The whole surrounding changes with the era, not only the monument: the town, the ground and the sky.
6. **Time control.** A **time ring** at the bottom shows the eras as points. Dragging it scrubs through time; tapping an era stops the journey there; a play button resumes it. Looking around and scrubbing work at the same time.
7. **Back to now.** The last era is today. The panorama fades back to the live camera with the line "This is today."
8. **Explore from home** uses the same eras without the camera or recognition. The member looks around by moving the phone or dragging, and on a desktop by dragging. It works before the trip (anticipation), after it (memories), and as a fallback whenever the camera route fails. Later a **View in VR** button appears here when the browser supports it (L3).

**Sound.** A quiet ambience per era (wind, a market, masons at work) and a music bed. Sound is unlocked by the first tap, since iOS needs a tap before it plays audio. **Inside the mosque, sound is off by default** and captions are on.

**Light.** Today's panorama will not match the sky the member sees if it was taken on a sunny afternoon and they visit at dusk. We capture today's panorama in **day, golden hour and night** light. The app picks one using the sun model we already have (`packages/shared/src/weather/`). The eras are shown in that light: v1 has day and night versions; more can come later.

## 4. Following the phone (L1)

- **Orientation.** `deviceorientation` events are turned into a rotation quaternion, about 50 lines; three.js no longer ships its old controls for this. Heading comes from `webkitCompassHeading` on iOS and `deviceorientationabsolute` on Android; Chrome also has `AbsoluteOrientationSensor`.
- **Smoothing.** The gyroscope handles fast motion and the compass slowly corrects drift (a complementary filter). The panorama moves exactly with the phone and never moves by itself, which keeps it comfortable and is also the rule for VR later.
- **Alignment.** A compass alone is often 10–20° off near stone, steel and phone cases. At lock, recognition says where the monument sits in the frame. We know the monument's bearing from the viewpoint, so the error can be measured and removed. While the journey runs, the camera keeps working in the background at 2 Hz and re-checks the alignment so drift cannot build up. A later refinement is feature matching (OpenCV.js) for exact yaw, pitch and roll.
- **Field of view.** The panorama is drawn with the phone camera's field of view (from the recognition match, or a per-device table), so today's panorama lines up with the live picture at hand-off.
- **Position.** GPS is used only to say "you are at viewpoint X", and only on the phone. It is never used for tracking.
- **Camera picture during the journey.** v1 replaces the view completely, like VR in a window. Later (L1.5), **people segmentation** (MediaPipe's segmenter) can keep the real people near the member visible in front of the past. That is more MR-like and also safer.
- **Safety.** The journey starts only when the phone is held fairly still. If the accelerometer shows walking, it pauses and the live camera returns.

## 5. Recognizing the monument

Recognition runs **on the phone**. No camera picture ever leaves it.

**How it works.** There are three gates:
1. **The step.** The lens exists only on steps linked to a monument, so the question is never "what is this?". It is "is this one of the two or three viewpoints of *this* monument?", which is a much easier problem.
2. **Location** (optional, checked on the phone, never sent) chooses the likely viewpoint and the "stand here" hint. If location is refused, everything still works.
3. **Picture matching.** Every 150–250 ms a reduced frame is turned into an **embedding**, a number fingerprint of the picture, by a small model in a Web Worker. MediaPipe's Image Embedder (MobileNet v3) is the starting choice. The frame's embedding is compared with the viewpoint's **reference embeddings**: 30–60 photos from the viewpoint in different light, seasons and crowds, zoomed in and out, with scaffolding. It is also compared with **negative references**: neighbouring buildings, the souq, sky, people. The rule is a top score above the viewpoint's threshold, a clear margin over the best negative, held for about 0.8 s. The thresholds are set per viewpoint by a calibration script on held-out photos. The target is about 95 % of real attempts recognized and under 1 % false matches.

If MobileNet is not good enough, a stronger model (DINOv2-small through ONNX Runtime Web) can be swapped in behind the same `Recognizer` interface. The reference embeddings are computed offline with exactly the same model and preprocessing.

**Options considered and not chosen:**

| Option | Why not (now) |
|---|---|
| Cloud landmark recognition (Google Cloud Vision) | Camera pictures would leave the phone and go to Google. That breaks our rule that only places, never people's surroundings, leave the installation. It also needs signal. |
| ARCore Geospatial / VPS | Native apps only. Its accuracy comes from Street View imagery, and coverage in Aleppo is unknown and probably thin (check with `checkVpsAvailability` before L2). |
| 8th Wall | The hosted platform closed in February 2026. Its engine is now open source (MIT) but no longer maintained. It is a candidate for walking (L2) on iPhone, not for v1. |
| WebXR `immersive-ar` | Android Chrome only. Safari on iPhone does not support it. |
| Compass and GPS only, no picture matching | Too inaccurate to align the past with the present (10–20°), and it cannot tell whether the member is actually looking at the monument. |

## 6. What one monument needs

**Per monument:** the list of eras (years, name, caption in en/sv/ar, the historian's sources), credits, and a note that the eras are reconstructions.

**Per viewpoint:**
- **Today, captured on site:** a 360° photo (8K or more, bracketed for HDR) from a tripod at exactly the viewpoint, in day, golden-hour and night light. Also the 30–60 recognition photos and the viewpoint's surveyed position and bearing to the monument. For L2 later, a photogrammetry or splat capture of the monument.
- **One 360° panorama per era** (equirectangular master at 8192 × 4096), made from today's capture so the horizon and the hill line up exactly. Optionally a **depth map** per era, which gives parallax and stereo for VR and a route to 3D later.
- **Ambient motion** (optional): short looping clips or particle presets placed at directions on the sphere, such as smoke over the town, flags on the towers, birds, or people at the gate.
- **The journey:** the order of eras, timings, the transition style per step, and sounds.
- The **outline** (an SVG path traced on today's view) for the searching screen.

**Sizes.** Masters stay with us. Phones get 4K **cube maps compressed for the GPU** (KTX2 / Basis, which three.js loads). That is about 1–2 MB per era and a quarter of the GPU memory of plain images; only the current and next era are held in memory. About 12 eras come to **roughly 20–40 MB per viewpoint** with sound. Headsets get 8K. The recognition model and runtime are measured in the spike, probably 10–15 MB, shared by all monuments.

**Transitions are done by the app, not baked into a video.** A "time sweep" (a band of light and dust passing around the member) dissolves one era into the next. With depth maps, walls can rise and fall instead of fading. Because the app draws the transitions, the member can scrub time, and a headset gets the same thing. Authored 360° transition videos can be added later. 360° video generation is still mostly research in 2026 (PanoWorld, 360Anything).

**Showing what is uncertain.** For the earliest eras much of the surrounding town is unknown. The app can draw what the evidence supports sharply and what is guessed as a soft haze. That is honest and also looks beautiful. The historian decides where that line falls.

## 7. Making the content: services

### Recommended pipeline

```mermaid
flowchart LR
    S["On site<br/>360° capture + reference photos"] --> H["Historian<br/>era brief + sources"]
    H --> P["Era panoramas<br/>AI image editing on today's capture"]
    P --> R{"Historian approves<br/>each era"}
    R -->|changes| P
    R --> A["Ambience<br/>loops, sound"]
    A --> B["npm run timelens:build<br/>check, convert, embeddings, upload"]
    B --> L["Library<br/>new version, published by an admin"]
```

1. **On site, about half a day per monument.** Someone in Aleppo, such as the trip's local guide engaged as a partner, takes a consumer 360° camera (Insta360 X-series or similar, about €500–600), a tripod and a phone. They shoot today's panoramas in three lights and the recognition photos. Today's state matters: the **Great Mosque reopened on 8 October 2026 with its minaret rebuilt** from the salvaged stones, so earlier photos show the wrong "now".
2. **Historian.** For each era, a historian writes what stood, what did not, materials and colours, and the sources. Good starting points:
   - the Aga Khan Trust for Culture's documentation of its work on the citadel
   - **Iconem**'s 2023 photogrammetry of 12 Aleppo monuments, including the citadel and the Great Mosque's minaret (funded by ALIPH)
   - the UNESCO/UNITAR report *Five years of conflict* on Aleppo
   - the Syrian Heritage Archive Project
   - archive photographs
3. **Era panoramas: AI image editing on today's panorama.** Image models edit flat pictures best. So each era is made by:
   - editing the monument's part of the panorama as a flat crop at full resolution, with Google's Gemini image models, Adobe Photoshop's Generative Fill / Firefly, or FLUX Kontext;
   - projecting it back onto the sphere;
   - remaking the rest of the sphere (town, ground, sky) with a 360-aware tool such as **Blockade Labs' Skybox AI**, which generates and remixes equirectangular panoramas while keeping their layout. Check its current plans and API before relying on it.

   Editing **the same capture** keeps the camera position, horizon and geometry identical across all eras. **The historian approves each era image before anything else is done with it.** That is the cheapest place to catch mistakes.
4. **Ambience.** Short loops such as people at the gate, smoke or flags can come from an image-to-video model given a crop of the era panorama. **Google Veo 3.1** (first-and-last-frame control, native 9:16) is the first choice, with **Kling** and **Runway Gen-4.5** as alternatives. The result is placed on the sphere as a small video patch. Sound comes from a licensed library or is commissioned.
5. **Build and publish.** `npm run timelens:build <slug>` (to be written):
   - validates the story file (every era has years, captions in en and sv, sources);
   - checks that today's panorama matches the recognition photos;
   - makes the phone and headset versions and the recognition embeddings;
   - uploads a new version.

   An administrator publishes it.

### Where the video services still fit

The first idea was a flashback **video**, and video services (Veo 3.1, Kling, Runway) are still the right tools for flat clips. Since the view must follow the phone, they cannot be the main content. They are used for:
- **ambient loops** inside the panoramas (step 4 above);
- an optional **flat film** of the journey (9:16, for sharing and for the guide). It can be rendered from our own panoramas along a chosen camera path, or made more cinematic with first-and-last-frame video generation between era stills taken from the same viewpoint.

### For flagship monuments or walking (L2): 3D

For the most important monuments, or when walking around (L2) comes, each era becomes a 3D scene:
1. Start from a photogrammetry or splat capture of today: Iconem's data if it can be licensed, or our own capture made with RealityScan, Postshot or Scaniverse.
2. Model each era in Blender, using AI 3D tools for props (Meshy, Tripo, Hunyuan3D). World Labs' Marble turns images and panoramas into splat worlds, but its future is unclear.
3. Render the L1 panoramas, including stereo for VR, from these scenes.

The same scenes then serve L2 and L4. This route is accurate and future-proof but takes weeks of artist time per monument. A studio such as **Iconem**, which has already scanned these sites, could do it as a commission.

### Rough costs (verify before budgeting)

| Item | Cost |
|---|---|
| 360° camera and tripod | about €600, once |
| AI image tools | about $20–60 a month per tool |
| Veo 3.1 for ambient loops | about $0.10–0.40 per generated second; a monument's loops are a few dollars to tens of dollars |
| Historian | the largest cost: about 2–4 days per monument for the brief and reviews |
| Panorama editing | about 3–5 days per viewpoint at first, faster once the routine is set |
| 3D route | weeks per monument, or a studio quote |

## 8. Rendering in the app

- **three.js**, loaded only on the Time lens screen (code-split, so the rest of the app does not grow). Each era is an inward-facing cube with a shader that blends two eras with the time sweep. Ambient patches are small planes on the sphere. The camera's rotation comes from section 4.
- **VR (L3).** The same scene in a WebXR `immersive-vr` session (three.js `WebXRManager`). A **View in VR** button appears when `navigator.xr.isSessionSupported('immersive-vr')` says yes. Nothing in the scene assumes a phone. Later, stereo panoramas or depth-based stereo improve it.
- **Walking (L2), later:** splats per era with **Spark** (a three.js splat renderer with level-of-detail limits for phones and WebXR) or glTF meshes. Tracking comes from WebXR AR on Android, and from a native wrapper (ARKit) or the open 8th Wall engine on iPhone.
- **Budget:** 60 fps on an iPhone 12-class phone. The camera runs only while searching and for the 2 Hz alignment checks. Rendering pauses when the screen is hidden.

## 9. The library: data and roles

Monuments are not trip data. They are shared between trips, like weather `SceneSet`s.

- **`Monument`**:
  - `slug`, `name` (translatable), `city`, `geo`
  - `eras` `[{ id, yearFrom, yearTo, title, caption (translatable), sources, certainty }]`
  - `status`: `draft`, `in_review`, `published`, `retired`
  - `credits`, `reviewedBy` and `reviewedAt` (the historian's sign-off), `createdBy`, `version`
- **`MonumentViewpoint`**:
  - `monument`, `name` (translatable), `geo`, `radiusMeters`, `bearing` (to the monument), `outline` (SVG path)
  - `recognition` `{ modelId, embeddings: StoredFile, thresholds }`
  - `today` `{ day, golden, night: StoredFile }`
  - `scenes` `{ <eraId>: { phone, headset, depth?, ambient[] } }`
  - `journey` (order, timings, sounds), `levels` (`look`; later `walk`), `film?` (flat MP4)
- **`Activity.monument`** (pointer): in the step editor the organizer picks *Time lens: Citadel of Aleppo*. The editor suggests it when the step's place is within about 300 m of a published monument. The tour module's stops (module 10) can link monuments later.
- **Access:** the same as `SceneSet`. Public read with a CLP that requires a session, files through `fileUrls`, under `timelens/<slug>/<version>/`. Versions never change once published, so a phone's offline copy stays valid. Writes go only through Cloud functions, and only **administrators** (`ADMIN_EMAILS`) make and publish monuments. A new admin screen *Settings → Time lens library* sits beside *Organizers*, with the status flow draft → in review → published. Publishing is audited (`monument.published`, `monument.retired`).
- **Growing the library** is adding content, not code: a new monument is a story file, its viewpoints and their files, through the build script and the admin screen.

## 10. Offline, size and battery

Signal at the citadel may be weak, and roaming is expensive.
- **Download for the day.** When the trip is live and the step is within 48 hours, the step offers "Download the Time lens (34 MB)", sized for the phone version. This follows the rule for tickets and documents. Files are stored as blobs in IndexedDB (`idb-keyval` is already a dependency), the app asks for persistent storage (`navigator.storage.persist()`), and copies are removed a week after the step.
- The **recognition model and runtime** are served from our own origin under `/public/models/` with hashed names and cached by the service worker like other static files. No CDN.
- Without a download, the lens streams the current era first and the rest while the member searches.

## 11. Privacy, security and safety

- **Camera:** pictures are processed on the phone only. Nothing is recorded, stored or sent. The camera stops when the screen closes or the app is hidden. (A later "save a postcard" would save the era view, never the camera picture.)
- **Location and motion:** compared on the phone only. This is the same rule as for routes and weather: only places leave the installation, never a member's position.
- **Headers** ([headers.ts](../../apps/web/lib/security/headers.ts)):
  - `Permissions-Policy` has `camera=(self)` already, since the roll call reads badges (2026-12-29).
  - `accelerometer`, `gyroscope` and `magnetometer` already default to self.
  - `xr-spatial-tracking=(self)` is added when VR comes.
  - CSP: `'wasm-unsafe-eval'` is added to `script-src` for the model and texture decoders. The spike confirms what MediaPipe's loader needs under our nonce policy.
  - [headers.test.ts](../../apps/web/lib/security/headers.test.ts) is updated to match.
- **Honesty:** every era says it is a reconstruction. A *Sources* sheet lists the historian and sources. AI-made images keep their provenance marks (SynthID, C2PA) where the tools add them.
- **Safety and respect:** stand still before the journey starts and pause when walking (section 4). In the mosque, sound is off by default, prayer times are respected (the lens suggests waiting), and nothing is shown that would be disrespectful in a place of worship.
- [08 · Privacy & security](../08-privacy-and-security.md) gets a camera and motion section when this is built.

## 12. Accessibility and languages

- **The story in words:** a text panel with each era's caption, readable by screen readers, as an alternative to looking around.
- **Without moving:** dragging or swiping looks around too, and the time ring works with buttons and the keyboard.
- **Reduced motion:** no automatic journey and no particle sweep. Eras change with a plain cross-fade when the member moves the ring.
- **Comfort:** the view only ever moves with the phone, never by itself. That prevents motion sickness, which matters even more in VR.
- **Flashing:** transitions stay under three flashes a second (WCAG 2.3.1).
- **Languages:** captions and era names in en and sv now, ar prepared. In RTL the time ring runs right to left.

## 13. The first two monuments

The era lists below are **drafts from general sources, for the historian to correct**. The war damage and the 2023 earthquake are shown briefly and soberly ([D3](#14-decisions)).

### Citadel of Aleppo: viewpoint *the square before the entrance bridge*

| # | Era (draft) | What the member sees around them |
|---|---|---|
| 0 | **Now** (reopened 2025 after post-earthquake restoration) | Today's capture |
| 1 | c. 3rd–1st millennium BC: temple of the storm god on the hill | A mound with the temple and its reliefs; a small town below (hazy) |
| 2 | c. 300 BC–7th c.: Hellenistic Beroea, Roman and Byzantine acropolis | A walled acropolis; the colonnaded town at its foot |
| 3 | 10th c.: Sayf al-Dawla's fortifications | Stronger walls; a busier town |
| 4 | Early 13th c.: al-Zahir Ghazi | The stone glacis, the moat, the bridge and the gate: the citadel's familiar shape is born |
| 5 | 1260 and 1400: Mongol and Timurid sacks | Damage and smoke (tone to be decided) |
| 6 | 15th–16th c.: Mamluk rebuilding | The great gate block with its machicolations |
| 7 | Ottoman centuries, the 1822 earthquake, the 1830s barracks | Houses inside the walls; ruin after the earthquake |
| 8 | 20th c.: restorations | Close to the citadel of the old postcards |
| 9 | 2012–2016 war and the 2023 earthquake | Damage to the walls and the buildings around the square, then restoration; no suffering people (D3) |
| 10 | **Now** | Back to today's capture, then the live camera |

### Great Mosque of Aleppo: viewpoint *the courtyard, facing the minaret*

| # | Era (draft) | What the member sees around them |
|---|---|---|
| 0 | **Now** (reopened 8 October 2026, minaret rebuilt from its own stones) | Today's capture |
| 1 | Hellenistic: the agora of Beroea | An open market square |
| 2 | Byzantine: the garden of the Cathedral of St Helena | Garden and cathedral (today's Madrasa al-Halawiyya next door) |
| 3 | c. 715–717: the Umayyad mosque | The first mosque around the courtyard |
| 4 | 1090: the Seljuk minaret rises | The minaret, new and sharp-edged |
| 5 | 1169 fire and Nur al-Din's rebuilding; 1260 Mongols and Mamluk restoration | Rebuilding phases |
| 6 | Ottoman centuries | The courtyard much as 20th-century photos show it |
| 7 | 2013: the minaret falls | The fallen minaret and the damaged courtyard, briefly and soberly (D3) |
| 8 | Restoration, 2017–2026 | Scaffolding; the minaret rising again |
| 9 | **Now** | Back to today, then the live camera |

## 14. Decisions

Answered 2026-12-24: the user confirmed every recommendation.

| # | Question | Decision |
|---|---|---|
| D1 | Immersion for v1 | **L1, look around** on every phone (and VR at home soon after). Walking (L2) later, when it is worth a native app or the open 8th Wall engine. |
| D2 | How to make the eras | **AI image editing on our own 360° capture, approved era by era by a historian.** The 3D route or a studio (Iconem) for flagship monuments later. |
| D3 | The war (2012–2016) and the 2023 earthquake in the story | **Shown briefly and soberly**, as damage and restoration, with no suffering people. The rebuilt minaret is part of what visitors see today. |
| D4 | Narration | v1: captions, ambience and music. Narrated voices (en/sv/ar, human or synthetic) later. |
| D5 | Who curates the library | Administrators, for now. Perhaps a curator list later, like the organizer list. |
| D6 | Who captures on site | The trip's local guide on a small contract, with a written shot list. |
| D7 | Who sees the library | Signed-in members only, through their trip's steps. Public pages (for the guide or marketing) later, if wanted. |
| D8 | The camera picture during the journey | Fully replaced in v1. People segmentation (L1.5) next. |
| D9 | Name | "Time lens" is a working name. Swedish and Arabic names to choose. |

## 15. Build order

0. **Spike, about a week (go / no-go).** Measure:
   - orientation tracking on iPhone (Safari and the installed app) and Android Chrome: drift and compass error;
   - recognition accuracy on a photo set, using Wikimedia Commons photos for testing only;
   - 4K cube maps and the time sweep at 60 fps on an older iPhone;
   - the hand-off on a **test viewpoint in Stockholm**, so it can be tried in person here.
1. Headers and permissions; the first-time sheet.
2. **The time engine with Explore from home** (no camera): eras, time sweep, time ring, captions, sound. This is useful on its own and easy to test.
3. Following the phone.
4. Camera, recognition, alignment, hand-off, and the safety pause.
5. Library classes, Cloud functions, the admin screen, `timelens:build`.
6. Linking steps, and the bubble on the step card and page.
7. Download for the day.
8. Content: the citadel first, then the Great Mosque.
9. A guide chapter, and updates to 04 · Features, 06 · Architecture, 07 · Data model and 08 · Privacy.

Later: View in VR (L3) → people segmentation (L1.5) → walking (L2) → MR (L4).

**Tests**, run only for what changed:
- Unit tests for the orientation maths, the filter, the recognition rule (thresholds, hold time) and journey timing.
- The headers test.
- Cloud Code permission tests: only administrators write; members read published monuments only.
- Component tests for each fallback.
- Playwright end-to-end with Chromium's **fake camera** (`--use-file-for-fake-video-capture` with a clip of the test viewpoint) and **emulated orientation** (DevTools sensor overrides), so recognize → lock → journey runs in CI.

## 16. Risks

| Risk | Mitigation |
|---|---|
| Recognition fails in crowds, at night, or from odd angles | Several viewpoints per monument; reference photos in all conditions; Explore from home always available after 15 s |
| Compass error or drift makes the past slide off the present | Alignment from recognition at lock, re-checked at 2 Hz |
| AI images are wrong about history | The historian approves every era; reconstruction labels; a Sources sheet; the "certainty haze" |
| iPhone quirks (motion permission, camera permission asked again in the installed app, audio needs a tap) | Everything asked from one tap; tested in both Safari and the installed app in the spike |
| Size and signal on site | Download for the day; GPU-compressed textures |
| Heat and battery | Camera only for searching and 2 Hz checks; rendering pauses when hidden |
| Safety in a busy square | Start only when standing still; pause when walking; a short safety line |
| Respect in a place of worship | Sound off in the mosque; prayer times respected; the historian and a local adviser review the content |
| Vendors change or close (as 8th Wall did) | Masters in open formats; no vendor at runtime |
| Rights to reference photos, models and music | Licensed or own material only; tool terms checked for commercial use |
