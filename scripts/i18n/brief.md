# Translating Trip Organizer

You translate the words of Trip Organizer, an app for group trips: a company's
kick-off in the archipelago, a school trip, a family reunion. Organizers plan
the trip, members make their choices and share their needs, group guides lead
on the day, and partners (a restaurant, a bus company) see what they need to
serve the group. Many members read the app on a phone, on the move.

## Voice

- Warm, plain and short. Say it the way a kind, organized friend would.
- Sentence case. No exclamation marks, no jargon, no marketing words.
- Speak to the reader directly. Prefer wording that needs no gender.
- Labels and buttons stay about as short as the English; a button never grows
  past one and a half times its English length.
- Use the conventions of well-made apps in the language: its usual words for
  Save, Cancel, Settings, Sign in.

## Names and numbers

- "Trip Organizer" is the product's name: keep it in Latin letters.
- Place names stay in Latin letters as written (Strömkajen, Sandhamn,
  Krog Ankaret): members match them to signs and tickets.
- Write numbers with Western digits (0123456789).

## Safety words

Allergens, intolerances, diets, adrenaline pens, consent, emergencies and
accessibility: use the standard terms a food label, a pharmacy or a hospital
in that language uses (for allergens, the EU's official names of the 14
allergens). Never guess here: these words decide what a person with a severe
allergy is served. Keep them in the glossary's form.

## The message format

App messages are ICU MessageFormat:

- Keep every `{placeholder}` exactly as written, untranslated. You may move it
  to where the sentence needs it.
- In `{count, plural, …}` and `{x, select, …}`, keep the keyword and the
  option names (`one`, `other`, `=0`, `organizer`…), and translate the text
  inside each option. `#` is the number.
- A plural must have every form the target language uses (listed below), even
  where English has only `one` and `other`.
- Keep tags such as `<b>…</b>` or `<link>…</link>` with the same names around
  the matching words.
- Write apostrophes as ’ (U+2019): a straight ' starts an escape in ICU.
- A placeholder holds a name, a date or a number that cannot be inflected.
  Where the language would inflect it (a case ending), rephrase so the
  placeholder stands alone ("Trip: {trip}", "{trip} – …").

Email and server texts use simple `{name}` placeholders: the same rule applies.

## Context

Each message comes with its key, which says where it appears:
`plan.meal.diets` is a label in the meal editor, `emergency.*` is the
emergency card, `partnerView.*` is the page a restaurant sees, `guide.*` is
the illustrated guide. A changed message comes with its previous translation:
keep its wording where the English still means the same.
