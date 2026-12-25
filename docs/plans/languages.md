# Plan · Arabic, and more languages

Status: **Arabic built** (2026-12-25): the whole app, the guide, emails, exports and the sign-in pages. The open points are in section 6. Roadmap item: Phase 5, "Arabic translations and full RTL QA" ([09 · Roadmap](../09-roadmap.md)). RTL was built in from day one ([ADR-0005](../decisions/0005-rtl-from-day-one.md)), so Arabic was a translation task, not a redesign.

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

## 4. Glossary

Use these words everywhere, so the app, emails and guide say the same thing.

| English | Arabic |
|---|---|
| trip | رحلة |
| member (role) | مشارك |
| organizer / co-organizer | منظم / منظم مشارك |
| group guide | مرشد المجموعة |
| partner | شريك |
| step (on the path) | محطة |
| activity | نشاط |
| My trip / Journey | رحلتي / المسار |
| pod | مجموعة صغيرة |
| choice / choices close | اختيار / تُغلق الاختيارات |
| deadline | الموعد النهائي |
| to-dos | المهام |
| dashboard | لوحة المتابعة |
| travel profile | ملفك للسفر |
| severe allergy / intolerance | حساسية شديدة / عدم تحمّل |
| adrenaline pen | قلم أدرينالين |
| accessibility / facilities | إمكانية الوصول / المرافق |
| consent | الموافقة |
| guest (partner view) | الضيف |
| weather scenes | مشاهد الطقس |
| archived | مؤرشفة |

## 5. Adding another language

The table, checks and pickers are in place, so a new language is a checklist:

1. **Table:** one row in `packages/shared/src/i18n/locales.ts` (`name`, `dir`, `intl`). For a right-to-left language, add it to `rtlLanguages` too if it is not there.
2. **Messages:** `apps/web/messages/<code>.json`. `npm run i18n:check` lists every missing key and plural form.
3. **Fonts:** Latin, Cyrillic and Arabic-script languages are covered by the themes' fonts. Persian, Kurdish (Sorani) and Urdu use the Arabic pair, so check that its font has their letters (پ چ ژ گ ڤ ێ ۆ ڕ ڵ). Other scripts, such as Tigrinya's Ge'ez, need a font per theme.
4. **Server:** a block in `apps/server/src/email/templates.ts`, and rows for change notices (`cloud/changes.ts`), help reasons (`cloud/dayOf/help.ts`) and CSV columns (`cloud/dashboard/dashboard.ts`). TypeScript lists what is missing.
5. **Guide:** `content/guide/<code>/` (22 chapters), the loaders in `content/guide/index.ts`, `LOCALES` in `scripts/check-guide.mjs`, the language in `e2e/guide/harness.ts`, a third value in `t()`/`pick()` for the demo trip, then `npm run guide:seed && GUIDE_LOCALES=<code> npm run guide:capture`.
6. **Sign-in pages:** `messages_<code>.properties` in the Keycloak theme, the code in `ownWords` in `template.ftl`, and in the realm's `supportedLocales`.
7. **Review:** a native speaker reads the allergy, consent and safety wording before release (section 6.1).

**Effort per language:** about 10,000 words of app text, 6,000 of guide, 1,000 of emails and smaller text. That is a few days for a translator, plus the review and one capture run. Machine translation as a first draft is reasonable for everything except section 6.1's wording, which a person must own.

### 5.1 Which languages next

Choose by who travels with the app. For group trips from Sweden these are the likely candidates. Check them against real members before committing.

| Language | Why | Extra work |
|---|---|---|
| **Finnish** | A national minority language in Sweden, and common in workplaces. | None beyond translation. |
| **Persian (Farsi)** | A large community in Sweden. Right to left, like Arabic, so the layout is already proven. | Check the Arabic font pair for Persian letters. Persian digits (۰۱۲۳) are the same open question as Arabic-Indic. |
| **Somali, Tigrinya, Kurdish** | Large communities, often in family and school trips, where a parent may not read Swedish well. | Tigrinya needs a Ge'ez-script font. Kurdish has two scripts (Sorani right to left, Kurmanji Latin), so choose one. |
| **Polish, Ukrainian** | Common first languages in Swedish workplaces. | Four plural forms; the check enforces them. |
| **Norwegian, Danish, German, Spanish** | International groups and partners abroad. | None beyond translation; useful for partner pages first. |

**Recommendation:** Persian and Finnish next. Persian reuses all the RTL work and reaches a large group. Finnish is a minority language and costs nothing beyond translation. Partner pages could offer more languages before the whole app does, because a partner sees one page.

## 6. Open points

1. **Native review.** The roadmap requires a native speaker to review the allergy, consent and safety wording, and a full trip tested in Arabic by native speakers. The words to review are in `allergens`, `profile` (allergies, levels), `consent`, `meal.safety`, `emergency`, `help`, `partnerView` (needs) and the emails. Until then, mark Arabic as reviewed by no one.
2. **Arabic-Indic digits.** The profile already has `digits: latn | arab`. Applying it needs the formatting locale (`ar-u-nu-arab`) to differ from the route locale (`ar`). next-intl uses one locale for both, and an explicit `locale` on every `Link` would turn off prefetching. Options: a small wrapper that passes Intl formatters with `numberingSystem` (next-intl's internal `_formatters`, on the client and in `getRequestConfig`), or ask next-intl for a numbering-system option. Not started.
3. **Organizer text in several languages.** `TranslatableText` has room for `i18n.ar`, but no screen lets an organizer add it yet. A "Translations" field under titles, descriptions and menus would let a mixed group read the plan in their language. An assisted draft fits the AI ideas in open question Q12 ([10 · Open questions](../10-open-questions.md)).
4. **Sign-in pages' Arabic font.** The Keycloak theme ships only Plus Jakarta Sans, so Arabic letters there come from the system font. Bundle IBM Plex Sans Arabic if Keycloak sign-in is turned on for members (it is off by default: members sign in with a code).
5. **The activity CSV's values** (diet, allergen and accessibility codes) stay codes in every language, as they were in Swedish. Kitchens may prefer words.
