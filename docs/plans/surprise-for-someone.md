# Plan · A surprise for someone

Status: **planned** (2026-12-29), nothing built. The user asked for a plan for idea [I5](../11-feature-ideas.md#i5--a-surprise-for-someone): a step hidden from one person, or a few, with its own security review. The decisions in [section 9](#9-decisions) are confirmed by the user as recommended (2026-12-29).

The security review is [section 3](#3-what-would-give-it-away-today), the rule that follows from it is [section 4](#4-the-rule), and how we will know that it holds is [section 11](#11-tests).

## 1. What it is

Sara turns 40 on the second evening of the trip. Everyone knows but Sara.

- **Erik, an organizer,** makes the step as usual (dinner, 18:00, a restaurant, a menu) and chooses **Hide from…** Sara. He sees a small preview: *What Sara sees*.
- **Sara** sees *Something's planned*, 18:00–21:00, and a line Erik wrote for her: *Meet in the lobby, dress warmly.* The time is taken, so she plans nothing else. She is not asked anything and hears nothing about it.
- **Everyone else** sees the cover too, with a small lock; a tap opens the real step. They answer its to-dos, and has a **secret chat** and, if somebody starts one, a **collection for a gift**.
- **The restaurant** sees the step as usual, with a line that it is a surprise for one of the guests. Sara is counted, and so are her allergies.
- **At 18:00** the card turns over on Sara's phone: the real step, its menu checked against her allergies, and *Read how it was planned*.

## 2. What it promises

Each promise is a test in [section 11](#11-tests).

1. Until the reveal, **no answer from the server to a hidden member contains the step**: not its words, place, time changes, people, pictures or id, and not that anything was refused. An id they should not know answers like one that does not exist.
2. **They always see that something is hidden from them, and when.** Never an unexplained gap.
3. **It always opens**, with its chat, at the latest a day after the step ends. Nothing is hidden from a member for good.
4. **Safety hides nothing.** Asking for help, *Are you safe?*, roll call and allergies work as if there were no surprise.
5. **Nothing changes for trips without a surprise.**

## 3. What would give it away today

The app reads the plan in two ways, and they fail differently.

- **What the phone asks the database itself** (the steps and the 16 classes that hang on them, by query and live) is filtered by each row's access list. Hiding works here if the lists are right.
- **What a Cloud function answers** is read with the master key, which sees everything. The function has to leave the step out by itself, and none does today.

**Tried, not assumed.** A throwaway test (2026-12-29) hid a lunch from a member and from a co-organizer by changing only the step's own access list, and then asked for everything:

| Asked as someone it is hidden from | Result |
|---|---|
| Steps by query, by id, by title, and as a count | Nothing |
| To-dos with their step included; to-dos whose step has a certain title | Nothing about the step |
| Live updates at the moment it is hidden, renamed in the same save | The old version once more, never the new one |
| Live updates at the reveal | The step, without its earlier version |
| The change log | **Still there:** its rows have lists of their own. It gives the step's id, and the old and the new time |
| A change of time | **The bell says the title** |
| *Not today* for the rest of the day | **Gives the step's id, and quietly takes the guest off their own party** |
| The dashboard, the step's report and its CSV, who sits out (co-organizer) | **Everything** |
| Partner links and roll call (co-organizer) | **The step's id** |
| The list of partners (co-organizer) | **The bakery's name** |
| The big screen on the wall | **Title, time and place** |

**The rest, from reading the code:**

| Where | What gives it away |
|---|---|
| 27 queries for steps in 17 files | All but the weather's use the master key |
| Rows that hang on a step | To-dos and answers, choices, pods, photos, documents, stories, questions, meal checks, *Not today* and changes set their lists in about 20 places, each for the whole trip or all organizers |
| 12 kinds of notification that name a step | `activity_changed`, `activity_cancelled`, `choose_again`, `ride_changed`, `action_reminder`, `nudge`, `partner_status`, `menu_published`, `meal_issue`, `sits_out`, `pod_promoted`, `venue_answer`; with their emails, digests, held pushes and queued deliveries |
| `membersMissing` and the deadline job | Reminds the guest, and answers *no* for them when the default is to decline |
| Trip book, photo ZIP | Photos on the step; the ZIP names its folders after steps |
| `tripRoutes` | Knows every place on the map |
| Venues, footprint, partners, menus and notes from earlier trips | For an organizer it is hidden from |
| `canRead` in the chat | Treats every thread that is not the group chat as an organizers' line, so a new kind of thread would open to every organizer |
| `purgeMember`, `addTripMember`, `moveToRole` | Know two roles per trip; somebody who left would stay in the surprise's |
| On other people's phones | A push on the lock screen, today as a lock-screen picture (I15), and My Trip open on the table |

The calendar feed of the idea is not built. When it is, it is one more place where the rule below applies.

## 4. The rule

### 4.1 Two things per surprise

- **A circle.** Each trip has two roles, members and organizers. A surprise gets the same two, without the people it is hidden from: `trip_<id>_s_<surprise>_members` and `…_organizers`. Every row that hangs on the step names the circle's roles instead of the trip's. The database then refuses everybody else, organizers and the owner included.
- **A cover for each hidden member** (`StepCover`): title, a line, start, end, readable by that member alone. A class of its own, not a step that pretends: nothing that counts, exports or shows steps can mistake it for one, and it says nothing about which step it stands for.

This replaces `ActivitySecret` in [07 · Data model](../07-data-model.md#activitysecret), which was never built. It moved a step's text aside but left everything that hangs on the step open.

### 4.2 One door to the steps

A new file, `cloud/steps.ts`, is the only place that reads steps, and rows that hang on them, with the master key.

| Who is asking | How |
|---|---|
| **A person** | `stepsFor(access)` and `stepFor(access, id)` read with the **person's own session**, as the weather already does. The database decides, and a hidden id is *not found*. |
| **Nobody in particular** (worker, kitchen page, counting who comes) | `everyStep(trip)`. What it returns goes to partners or into sums, never to a member. |
| **A screen on the wall** | `publicSteps(trip)`: covered until the reveal. |
| **Writing a row that hangs on a step** | `aclFor(step, …)`: the circle's list while hidden, the trip's otherwise. |
| **Telling people** | `notify` takes the **step** itself instead of its title, and drops the people it is hidden from: from the bell, the email and the phone. |

A test reads the source and fails when a master-key query for these classes stands anywhere else. A function written next year is then safe because the unsafe way does not pass CI, not because somebody remembered.

### 4.3 People who come and go

- **Somebody joins the trip:** into the circle (D10).
- **Somebody leaves or is removed:** out of the circle's roles in the same first step that takes them out of the trip's, before anything else is deleted.
- **A role changes:** within the circle too. A hidden member who becomes an organizer stays hidden from it.
- **One more person should not know:** possible while it is hidden, with the warning from section 5.
- **The guest leaves the trip:** their cover goes. With nobody left to hide it from, it becomes an ordinary step.

## 5. Hiding, changing, revealing

**Hiding a new step** is the clean case. **Hiding one that was already visible** is allowed, with a warning: *Sara may already have seen this step.* Its traces go for her: notifications in the bell, waiting emails and pushes, its lines in the change log. What her phone keeps for offline use is replaced the next time it is online.

**Order.** Hiding: the covers first, then the step, then what hangs on it. Revealing: the other way round, the cover last. Nobody sees a gap or half a step.

**Changes while hidden.** The circle hears about them like about any change. When the time moves, the cover moves and the guest hears *What's planned at 18:00 starts at 19:00*. When the step is cancelled or deleted, the cover goes, and the organizer is asked whether the guest should still learn of it.

**The reveal** (D3):

- at the step's start, at another time, or when an organizer opens it by hand;
- *Open now* and *Wait 15 minutes* for every organizer in the circle; a delay reported on the step moves the start along;
- at the latest a day after the step ends, or when the trip is archived;
- done by the worker, which runs every minute, or at once by hand. It is claimed so that it runs once, and every part can be repeated, so a crash halfway is finished on the next run.

**On the guest's phone:** the card turns over once (a plain fade with reduced motion), then the step is like any other. One line in the bell, nothing on the phone's lock screen (D8). Old changes to the step are not listed as news. Without signal the cover stays until the phone is online.

**What the guest cannot do, somebody does for them** (D6):

- Counted as coming, also on a step people sign up for, and by the kitchen and roll call. Never reminded, never declined by a deadline.
- The dashboard says *Choose for Sara*, with the *on behalf of* that organizers already have. She sees what was chosen after the reveal and can change it if choices are still open.
- Allergies follow the consent she has given, unchanged. As she cannot check the menu, the organizer sees a line in its place: *Sara can't see this menu. Severe: nuts.* Or, without consent: *Sara has not shared any needs. Ask the kitchen what is in everything.*
- *Not today* on the cover works. The organizers in the circle hear that Sara is not coming to what they planned.

## 6. The secret chat

- A new kind of thread, `surprise`, with the circle's access list. Text, replies, reactions and voice messages work as in the group chat, and so does its silence: only a reply tells its addressee.
- **Above the messages, from the first one on:** *Sara can read this when the surprise opens.* (D4)
- Writing closes a day after the reveal, so there is time for a thank-you. The guest can write in it too.
- In the group chat the circle sees one quiet line while a surprise is on: *Sara reads here*, with a link to the secret chat.
- `canRead` decides per kind of thread, and a kind it does not know is refused.

## 7. A collection for a gift

- **Anyone in the circle can start one,** one per surprise: what it is for, a suggested amount (or *what you like*), until when, and how to pay: a Swish number, or a link to a known payment service.
- **The app never touches money** ([Q11](../10-open-questions.md#q11--swish-integration-depth)). It shows number, amount and message, each with *Copy*; on a phone a button that opens Swish, on a computer a code to scan.
- *I've paid* is the member's own word. **Only the collector sees the list,** and ticks off what has arrived. Others see their own line and nothing about anybody else, not even a count: in a small group a count is a name.
- No reminders. The step shows *Until Thursday*, and that is all.
- **The guest never sees the collection,** also not after the reveal: who gave, or did not, is not part of the surprise.
- The number or link is deleted when the trip is archived, the list with the other private rows (30 days after the trip, or what the organizers chose).
- **To check first:** the link that opens Swish with everything filled in. A web search did not find it in Swish's own documentation. The collection does not depend on it: the copy buttons always work.

## 8. What the app cannot hide

The editor says this in two lines, where the surprise is made.

- **What people write or show elsewhere:** the group chat, a photo without a step, *candles* on the shared packing list.
- **Where people are.** Whoever shares their location with the group shows it to the guest too. The app says so when somebody in the circle turns it on that day.
- **A phone on the table.** So pushes and emails about it name neither title nor place (D7), the lock-screen picture shows the cover, and in the circle's own plan the step is covered until it is tapped.
- **For a guest who is an organizer:** receipts, and a venue request or partner that is not tied to the step. What is tied to it is hidden; the editor asks for the tie.

**What it must not become.** A chat that leaves out one person is also a tool for leaving somebody out, not least in a school class. Therefore: only organizers can make one, it is always announced by a cover, it always opens, chat included, it hides from five people at most and always from fewer than half the group (D1), and making, changing and opening it are in the audit log.

## 9. Decisions

Confirmed by the user on 2026-12-29, all as recommended.

| ID | Question | Recommended | Alternative |
|---|---|---|---|
| D1 | Whom a step can be hidden from | One to five people, fewer than half the group, **also organizers and the owner** | Members only: much less to change, but the person who arranges everything can never be surprised |
| D2 | What they see | An honest cover: *Something's planned* with its time; the organizer can change the title and add a line | A made-up step that looks real |
| D3 | When it opens | At the step's start unless changed; also another time or by hand; at the latest a day after it ends | Always by hand |
| D4 | Does the chat open to the guest | Yes, and everyone reads that from the first message on | Stays closed, or the organizer decides at the end |
| D5 | Hiding a step people have already seen | Allowed, with a warning, and its traces are removed | Only new steps |
| D6 | The guest and the kitchen | Counted, with the allergies they share; organizers choose for them and are told what to look out for | Not counted until the reveal |
| D7 | Emails, pushes and lock screens of those who know | Without title or place; the step is covered in their plan until it is tapped | As for any step |
| D8 | How the guest hears of the reveal | The card turns over, one line in the bell | Also on the phone |
| D9 | Who sees who has paid | The collector alone; others see only their own line | A count for everyone |
| D10 | Somebody who joins the trip later | Is in on it, and the organizers are told | Is not, until an organizer lets them in |
| D11 | *Hide from everyone* (surprise mode in [03](../03-activity-modules.md)) | Later, on the same rule | Together with this |
| D12 | The first step of the build | The one door for all steps, before anything is visible: it makes every later feature safer too | Filter only where something leaks today |

D1 decides the size. Hiding from organizers is a good part of the work in steps 1 and 2: dashboard, exports, partners, venues, roll call, footprint, earlier trips.

## 10. Steps

Larger than the idea's **M**: together an **L**, because of steps 1 and 2. Each step can be pushed alone, and nobody can make a surprise before step 3 is done.

| Step | What | Size |
|---|---|---|
| 1 The one door | `cloud/steps.ts`; the 27 queries (and, since 2027-01-01, the one in `cloud/atHome/legs.ts`, which tells a member's journeys to their people at home), the 11 functions that look up a step by id, and `notify` move to it; the test that reads the source. No visible change | M |
| 2 Circle and cover | `Surprise`, `StepCover`, the two roles, `aclFor`, joining, leaving and role changes, hiding and its traces; the search for leaks ([section 11](#11-tests)), first red, then green | M–L |
| 3 The plan | *Hide from…* in the editor with *What Sara sees*; the cover on My Trip, list, map, today and simple view; the lock; big screens; *Choose for Sara*; the partner page's line; emails and pushes without title | M |
| 4 The reveal | By time, by hand and at the latest; the card that turns; archive | S–M |
| 5 The secret chat | The kind of thread, its place in the chat hub, the line in the group chat | S |
| 6 The collection | `Gift`, `GiftShare`, payment links, the collector's list | S–M |
| 7 Guide and docs | A topic for organizers and one for those who know, in ten languages, live screens; docs 02, 03, 06, 07, 08; retention | S–M |

**New classes** (all in `schema/modules.ts`, `trips/members.ts` and the retention table in 08): `Surprise` (circle), `StepCover` (its member), `Gift` (circle), `GiftShare` (its member and the collector).

## 11. Tests

- **The search for leaks,** the heart of it. A test makes a trip in which every text, place, name, file and note of a hidden step carries one invented word, and uses everything the app has on it: to-dos, choices, pods, photos, documents, a partner, venues, a roll call, a chat, a collection. Then a hidden **member**, a hidden **guide**, a hidden **co-organizer** and a hidden **owner** each ask for everything: every readable class by query, count, include and nested query, every live class, and **every Cloud function there is** (174 today). Neither the word nor one of the ids may come back, nor stand in their bell, email, digest or push.
- **It cannot fall behind:** the functions and classes come from the server's own list. One that the test does not know fails it.
- **The same trip without a surprise** gives the same answers before and after step 1.
- **At every moment:** hiding, changing, moving, cancelling, revealing (also stopped halfway), archiving, joining, leaving, changing role.
- **After the reveal** the guest sees everything a member sees, the chat included, but not the collection.
- **Safety:** the kitchen's page counts the guest's nuts; a deadline does not decline them; their call for help reaches every guide.
- In the browser: one run with two phones, Erik's and Sara's, from *Hide from…* to the card that turns.

## 12. Left out

- Hiding from everyone (D11), a scratch-off card, several surprises on one step.
- Paying in the app, splitting costs, reminders to pay (*Expenses*, P4).
- A made-up step as a disguise (D2). The organizer can write the cover's title; the app does not invent one.
- A trip whose only organizer is the guest: somebody has to be made co-organizer first.

## 13. Where the build stands

| Step | Shared inputs | Server and its tests | Web and its tests | Words in ten languages | Guide and docs |
|---|---|---|---|---|---|
| 1 The one door | – | – | none needed | none needed | – |
| 2 Circle and cover | – | – | none needed | none needed | – |
| 3 The plan | – | – | – | – | – |
| 4 The reveal | – | – | – | – | – |
| 5 The secret chat | – | – | – | – | – |
| 6 The collection | – | – | – | – | – |

**For whoever builds it:** the checklist per step is at the end of [in-good-company.md](in-good-company.md#10-where-the-build-stands). The server tests' harness signs users in and calls functions (`apps/server/test/harness.ts`), and `liveQuery.test.ts` has a small client for live updates; the throwaway test of section 3 was made of these two and is not kept.
