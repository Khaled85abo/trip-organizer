# Plan · Arabic, and more languages

Status: **Arabic, Finnish, Persian, French, German, Turkish, Spanish and Russian built** (2026-12-25): the whole app, the guide, emails, exports and the sign-in pages, each machine-drafted and not yet reviewed by a native speaker. New languages are drafted by `npm run i18n:translate` (section 5). The open points are in section 6. Roadmap item: Phase 5, "Arabic translations and full RTL QA" ([09 · Roadmap](../09-roadmap.md)). RTL was built in from day one ([ADR-0005](../decisions/0005-rtl-from-day-one.md)), so Arabic was a translation task, not a redesign.

## 1. Goal and scope

A member, organizer, group guide or partner can use the app from start to finish in Arabic. That covers every screen, every message and email they get, their sign-in, the guide, and what they print or download. Adding the next language should be mostly translation work.

**In scope:** the app's own words (2,100 messages), the guide (22 chapters with their screens and clips), emails, change notices and help reasons the server writes, CSV column names, the Keycloak sign-in pages, and the language pickers.

**Not in scope:** text people write themselves (trip names, step descriptions, menus, chat). Each trip shows it as written. Organizers can't yet add per-language versions (section 6).

## 2. What was built

| Area | What changed |
|---|---|
| One language table | `packages/shared/src/i18n/locales.ts`: one row per language (`name` in its own language, `dir`, `intl` locale for server-side dates). Routes, the Settings and guide pickers, the partner page and partner editor, Storybook, schemas (`languageSchema`), emails and exports all read it. No code says `'en' \| 'sv'` any more. |
| Messages | `apps/web/messages/ar.json`, all 2,100 keys, Modern Standard Arabic. Every plural has the six Arabic forms (zero, one, two, few, many, other). |
| Checks | `npm run i18n:check`: every catalogue in `messages/` is complete and valid ICU, and every plural in a language with more than one/other covers all its forms, as `Intl.PluralRules` gives them. That also covers Polish, Ukrainian and others later. `messages.test.ts` checks that each shipped language has a catalogue and names every language in that language. |
| Language saved | Changing the language in Settings also saves it on the member's account, so emails and notifications follow (before, only the first sign-in set it). |
| Server | Email strings in Arabic, sent with `dir="rtl"` and the sign-in code kept left to right. Change notices ("new time"), help reasons and the activity CSV's column names are in Arabic. Dates use the table's `intl` locale. |
| Right-to-left details | Phone numbers are isolated left to right wherever they are shown (`apps/web/lib/text/bidi.ts`). Without it, the Arabic emergency card showed "+46 70 174 06 10" as "10 06 174 70 46+". Routes point the way the line reads ("Sandhamn ← Strömkajen"), with each place isolated. Chat, descriptions, captions, notes and help messages take their own direction (`dir="auto"`). Typed text follows its first letter, and phone, email, address and code fields stay left to right (`styles/globals.css`). Joined Arabic letters get no letter-spacing. |
| Search | One `fold` (`apps/web/lib/text/fold.ts`) for the trip search and the step gallery. It treats Arabic spelling variants as equal (أ إ آ ٱ → ا, ة → ه, ى → ي, marks and tatweel dropped), so "اوبر" finds "أوبر". Persian kaf and yaa are included for later. |
| Guide | 22 Arabic chapters (`content/guide/ar/`). The demo trip (`npm run guide:seed`) carries Arabic titles and menus, and a third invitee gets her invitation in Arabic. Its screens and clips are captured in Arabic (`GUIDE_LOCALES=ar npm run guide:capture`). `npm run guide:check` compares every language with English. |
| Sign-in pages | `infra/keycloak/.../messages_ar.properties` for the theme's own lines. Keycloak ships the rest in Arabic. |
| Finnish and Persian | The same reach as Arabic: `messages/fi.json` and `fa.json` (2,103 messages), `apps/server/messages/fi.json` and `fa.json`, the sign-in pages, the offline page, the guide's 22 chapters, and a demo trip and invitee per language (Aino, Shirin) for the captured screens. |
| Server catalogues | The emails, change notices, help reasons and CSV column names moved from TypeScript objects to `apps/server/messages/<code>.json`, so the same check and script handle them. |
| Translate script | `npm run i18n:translate` (section 5). The brief, the glossary and each language's notes live in `scripts/i18n/`; `scripts/i18n/sources/<code>.json` records the English each translation was made from. |
| Stricter check | `npm run i18n:check` now covers the server and sign-in catalogues too, and flags a message with other placeholders or tags than English (a translation that renames `{name}` would otherwise fail at runtime). |
| Persian dates | CLDR formats `fa` in the Persian solar calendar with Persian digits ("۲۱ خرداد ۱۴۰۶" for 11 June 2027). The table's `intl` is `fa-u-ca-gregory-nu-latn`, used by the server, and `apps/web/lib/i18n/intlDefaults.ts` maps `fa` to it in the `Intl` formatters next-intl uses (installed in `i18n/request.ts` and `instrumentation-client.ts`), because next-intl formats with the route's locale and has no setting for default options. The result: "11 ژوئن 2027". |
| Fonts | Persian takes the Arabic-script font pair (`:lang(fa)`). Readex Pro, Archipelago's Arabic font, lacks پ چ ژ گ ک ی, so themes have an optional `arabicExtended` pair; Archipelago's is IBM Plex Sans Arabic, which has them (checked in the font files). |
| Not reviewed yet | `reviewed` in the language table (false for ar, fi, fa). Settings says the language is machine translated, and allergens, their severity and diets show the English beside them, "بادام‌زمینی (Peanuts)" (`lib/i18n/safetyTerms.ts`, applied when the catalogue is loaded). |
| Language picker | A list instead of segments in Settings, with room for any number of languages; the guide's and the partner page's language links wrap. |
| French, German, Turkish, Spanish, Russian | The same reach again (2026-12-25): `messages/<code>.json` (2,108 messages each), the server's emails and notices, the sign-in pages, the offline page, the guide's 22 chapters with their screens and clips, and a demo invitee per language (Camille, Lukas, Elif, Lucía, Olga). Drafted in the session, without the API, and checked by the same validators. |
| Cyrillic fonts | Plus Jakarta Sans (Archipelago, Home) and Space Grotesk (Winter Aurora's headings) have no Russian letters. Themes have an optional `cyrillic` pair, used under `:lang(ru)`: Manrope for Archipelago and Home, Manrope and Inter for Winter Aurora (`script: 'cyrillic'` in the table, `cyrillicScriptLanguages`). Inter now loads its Cyrillic subset. Turkish letters (ğ ş ı İ) are in the Latin Extended subsets already loaded. |
| Demo trip words | The guide trip's own texts (titles, menus, notes) live in one table, `apps/web/content/guide/words.ts`, keyed by language: the seed stores them, the capture looks for them on screen, and the guide's [live screens](guide-live-screens.md) show them. A language missing a column fails the type check. The seed's invitees are one per language in `invitees`. |
| Search | `fold` also treats Turkish ı as i; ё and е already matched (marks are dropped), as did ß and ss. |

## 3. Decisions (confirmed 2026-12-25)

The user confirmed every default below as proposed.

| Question | Decision | Why |
|---|---|---|
| Which Arabic | **Modern Standard Arabic**, plain and short. | Read by every Arabic speaker. A dialect would leave out most of them. |
| Digits | **Western digits (0123)** for now. | Times, gates, bus and seat numbers on signs and tickets in Sweden use them. Node, Chrome and Safari all format plain `ar` this way (CLDR 48), so the server and the browser agree. Arabic-Indic digits (٠١٢٣), the choice the docs promise, are section 6.2. |
| Place names | **In Latin letters** inside Arabic text (Strömkajen, Krog Ankaret). The trip's destination may be written in Arabic (ساندهامن). | Members must match them to signs and tickets. |
| Product name | **Trip Organizer** stays in Latin letters, as in Swedish. | It is a name. |
| Addressing the reader | Imperatives and nouns where possible, masculine as the general form where Arabic needs a gender. | The common convention in Arabic interfaces. Rewording to avoid gender is preferred where it reads naturally. |
| Arrows in text | "{from} ← {to}" in Arabic. | In right-to-left text the arrow must point from the old value to the new one. |
| Partner page order | English, Swedish, Arabic (was Swedish, English). | Follows the language table. |

**Finnish and Persian: defaults to confirm.** Chosen as for Arabic; written down in `scripts/i18n/notes/fi.md` and `fa.md`, which the script also reads.

| Question | Default | Why |
|---|---|---|
| Finnish address | The informal singular (sinä) and its imperative: Tallenna, Valitse. | How Finnish apps speak. |
| Finnish and placeholders | Placeholders stand in the nominative ("Matka: {trip}"), never with a case ending glued on. | A name or date in `{trip}` cannot be inflected. |
| Persian register | Standard written Persian, polite plural (شما): انتخاب کنید. | The usual register for Persian interfaces. |
| Persian calendar and digits | **Gregorian dates with Persian month names, Western digits.** | Tickets, timetables and signs in Sweden use them, as for Arabic. The solar calendar would show dates nobody can match. |
| Persian letters | ی and ک (never Arabic ي and ك), the zero-width non-joiner (می‌شود), «» quotes. | Correct Persian spelling. |
| Names in the guide | People's names in the reader's script (احمد، سارا برگ), place names as the app shows them, the destination in Persian letters (ساندهامن), as Arabic does. | Matches the Arabic guide. |
| Safety words | English beside allergens, severity and diets until reviewed, in Arabic too. | A reader of both can check what they choose; a guide can point at the English. |

**French, German, Turkish, Spanish and Russian: defaults to confirm.** Written down in `scripts/i18n/notes/<code>.md`, which the script also reads.

| Question | Default | Why |
|---|---|---|
| French address | **vous**; buttons in the infinitive (Enregistrer). No-break spaces before : ; ? ! and inside « ». | How most French apps speak. |
| German address | **du**, lowercase; buttons in the infinitive. Neutral words where they exist (Teilnehmende, Gruppenleitung), the generic form otherwise (Organisator), no :in. | Modern German apps (and the app's warm voice) use du. |
| Turkish address | **siz** and its imperative (Kaydedin); placeholders stand alone, never with a suffix ("Gezi: {trip}"). | The polite form is standard in Turkish apps; suffixes follow vowel harmony and cannot follow a name we do not know. |
| Spanish | **tú**, Spain's conventions (es-ES dates, «»), words shared with Latin America where possible; never vosotros or ustedes. | One Spanish that reads well everywhere. |
| Russian address | **вы**, lowercase; gender-free wording (present tense, impersonal forms) instead of "(а)" endings; all four plural forms. | The usual register for Russian apps. |
| Partner pages | Formal address in German and Spanish (**Sie**, **usted**) on the page and email a restaurant or bus company reads; the members' app keeps du and tú. | A business reads them. French, Turkish and Russian are formal throughout. |
| Words for the app's ideas | Step: étape, Station, durak, etapa, этап. Journey: Parcours, Ablauf, Rota, Recorrido, Маршрут. Group guide: guide de groupe, Gruppenleitung, grup rehberi, guía de grupo, руководитель группы. Partner: partenaire, Partner, iş ortağı, colaborador, партнёр (`scripts/i18n/glossary.json`). | Short enough for the bottom bar and buttons; Turkish avoids "kayak" (ski) for a kayak: kano. |
| Names in the guide | Latin-script languages keep the names as they are; Russian writes people and the destination in Cyrillic (Ахмед, Сара Берг, Сандхамн) and places as on the signs (Strömkajen), as Arabic and Persian do. | Matches the other guides. |

## 4. Glossary

`scripts/i18n/glossary.json` holds one word per idea in every language (trip, member, organizer, group guide, partner, step, pod, choice, deadline, severe allergy, adrenaline pen, consent and more), with a note on what each means here. The app, emails and guide use it, and `npm run i18n:translate` gives it to Claude and drafts a new language's column first, for a person to check.

## 5. Adding another language

1. **Table:** a row in `packages/shared/src/i18n/locales.ts`: `name`, `dir`, `intl`, `script`, `reviewed: false`. For a right-to-left language, add it to `rtlLanguages` if it is not there. If CLDR's defaults do not suit (another calendar or digits), give `intl` the Unicode extensions, as Persian does.
2. **Notes (optional):** `scripts/i18n/notes/<code>.md`: how the language addresses the reader, and anything a translator should know.
3. **Draft:** `npm run i18n:translate -- <code>`. It drafts the glossary column, then the app's messages, the server's emails and notices, the sign-in pages and the guide, checks every answer like `npm run i18n:check`, and sends a message that fails back once with its problems. `--dry-run` shows the work first; `--only web,server,keycloak,guide` narrows it.
4. **Wire:** the guide's loaders in `content/guide/index.ts`, `capturedLocales` in `lib/guide/shots.ts`, the browser locale in `e2e/guide/harness.ts`, a column in `apps/web/content/guide/words.ts` (the demo trip's words) and an invitee in `scripts/seed-guide.ts`, the code in `ownWords` in the Keycloak `template.ftl` and the realm's `supportedLocales`, the language's block in `public/offline.html`, and the catalogue imports in `apps/server/src/i18n/messages.ts`, Storybook's preview and `messages.test.ts` (TypeScript and the tests name what is missing). Then `npm run guide:seed && GUIDE_LOCALES=<code> npm run guide:capture`, for the screens that are still pictures; live screens need nothing more.
5. **Fonts:** Latin, Cyrillic and Arabic-script languages are covered; check that each theme's font has the letters (section 2, Fonts and Cyrillic fonts). A Cyrillic language other than Russian (Ukrainian) gets `script: 'cyrillic'`. Other scripts, such as Ge'ez, need a font per theme.
6. **Review:** a native speaker reads the allergy, consent and safety wording (section 6.1); then `reviewed: true`.

**Keeping languages current:** when English changes, `npm run i18n:check` notes the translations made from the old English, and `npm run i18n:translate -- --all` updates them, with the old translation as a reference. After a person writes or fixes a translation, `npm run i18n:translate -- <code> --mark` records it as current.

**What the script sends:** only the app's own words, the brief, the glossary and the notes: no trip, member or health data. It uses Claude Opus 5.5 through the Anthropic SDK (credentials: `ant auth login`, or `ANTHROPIC_API_KEY`), with structured output, and prints the tokens used. A whole language is roughly 30–40 thousand tokens of English in and as many out, plus thinking.

**Effort per language:** a few minutes of the script and one capture run, then a native speaker's review. Finnish, Persian, French, German, Turkish, Spanish and Russian were drafted in the session without the API (no credentials on the machine), then checked by the same validators the script uses.

### 5.1 Which languages next

Choose by who travels with the app. For group trips from Sweden these are the likely candidates. Check them against real members before committing.

| Language | Why | Extra work |
|---|---|---|
| **Finnish** | A national minority language in Sweden, and common in workplaces. | None beyond translation. |
| **Persian (Farsi)** | A large community in Sweden. Right to left, like Arabic, so the layout is already proven. | Check the Arabic font pair for Persian letters. Persian digits (۰۱۲۳) are the same open question as Arabic-Indic. |
| **Somali, Tigrinya, Kurdish** | Large communities, often in family and school trips, where a parent may not read Swedish well. | Tigrinya needs a Ge'ez-script font. Kurdish has two scripts (Sorani right to left, Kurmanji Latin), so choose one. |
| **Polish, Ukrainian** | Common first languages in Swedish workplaces. | Four plural forms; the check enforces them. Ukrainian takes the Cyrillic font pair (`script: 'cyrillic'`). |
| **Norwegian, Danish** | International groups and partners abroad (German, Spanish and French are done). | None beyond translation; useful for partner pages first. |

**Done:** Persian and Finnish, then French, German, Turkish, Spanish and Russian (2026-12-25). **Next:** Somali, Tigrinya or Kurdish for family and school trips, Polish or Ukrainian for workplaces; the script drafts any of them, and Tigrinya needs a Ge'ez font first. Partner pages could offer more languages before the whole app does, because a partner sees one page.

## 6. Open points

1. **Native review.** The roadmap requires a native speaker to review the allergy, consent and safety wording, and a full trip tested in each language by native speakers: Arabic, Finnish, Persian, French, German, Turkish, Spanish and Russian. The words to review are in `allergens`, `profile` (allergies, levels), `consent`, `meal.safety`, `emergency`, `help`, `partnerView` (needs) and the emails. Until then `reviewed` stays false: the app says the language is machine translated and shows the English beside allergens, severity and diets.
2. **Arabic-Indic digits.** The profile already has `digits: latn | arab`. Applying it needs the formatting locale (`ar-u-nu-arab`) to differ from the route locale (`ar`). `lib/i18n/intlDefaults.ts` now does this per language (Persian); a per-member choice would need the mapping to follow the member's profile. next-intl uses one locale for both, and an explicit `locale` on every `Link` would turn off prefetching. Options: a small wrapper that passes Intl formatters with `numberingSystem` (next-intl's internal `_formatters`, on the client and in `getRequestConfig`), or ask next-intl for a numbering-system option. Not started.
3. **Organizer text in several languages.** `TranslatableText` has room for `i18n.ar`, but no screen lets an organizer add it yet. A "Translations" field under titles, descriptions and menus would let a mixed group read the plan in their language. An assisted draft fits the AI ideas in open question Q12 ([10 · Open questions](../10-open-questions.md)).
4. **Sign-in pages' Arabic and Cyrillic fonts.** The Keycloak theme ships only Plus Jakarta Sans, so Arabic and Russian letters there come from the system font. Bundle IBM Plex Sans Arabic if Keycloak sign-in is turned on for members (it is off by default: members sign in with a code).
5. **The activity CSV's values** (diet, allergen and accessibility codes) stay codes in every language, as they were in Swedish. Kitchens may prefer words.
6. **Lists in Arabic script.** About 20 places join names, dishes and places with a Latin ", " (`join(', ')`), so Arabic and Persian show "سالمون, سوربه" where "سالمون، سوربه" is correct. A small helper with each language's separator ("، " for Arabic script, from the language table) and a pass over those call sites would fix it; `Intl.ListFormat` does not help here (its narrow unit style joins Persian with bare spaces).
