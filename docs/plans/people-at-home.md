# Plan · People at home

Status: **built** (2027-01-01). The user asked for it: *"I want to share my trip with some people who are not participating, like my parents or my friends or my spouse, so they are informed about my journey. This doesn't include any trip specific info. My parents don't need to know what I chose for lunch but need to know if my plane has landed or if I am about to take a plane soon."* The decisions in [section 8](#8-decisions) are built as recommended and confirmed by the user (2027-01-01).

## 1. What it is

- **Ahmed, a member,** opens *People at home*, writes *Mum and Dad*, chooses Arabic, and sends the link the way he sends everything else. No account for them, nothing to install.
- **His parents** open it and read, in Arabic and in their own time: *Ahmed flies in 2 hours. Arlanda to Paris, 10:00–12:35.* Later: *Should be in the air.* Later: *Should have landed at 12:35. No word from Ahmed yet; phones are often off for a while.* And then: *Landed. Ahmed said so at 12:41.*
- **If they like,** they leave their email on that page, and are written to when a journey is about to begin and when Ahmed has arrived. They need not look.
- **Ahmed** gets one card on My Trip when it matters: *Landed? Tell Mum and Dad.* One tap, also without signal.

It is each member's own. Nobody else on the trip, not the organizers either, sees who follows whom.

## 2. What it tells, and what it never does

| The page tells | The page never tells |
|---|---|
| The member's first name | The trip's name, its plan, its photos, its chat |
| Their journeys: by what, when, and for flights, trains, ferries and boats from where to where, with the number | Meals, hotels, activities, choices, needs, costs |
| Delays, new times, cancellations | Names of anybody else, or how many they are |
| What the member said: on board, arrived | The booking reference (with a surname it opens a booking) |
| | Where the member is. It is a plan and two taps, no tracking |
| | That somebody asked for help, or a safety check is on |

The answer is built field by field on the server (`FollowView`), like the partner pages, and a test holds a step full of secrets against it.

**A coach says no places.** Its stop is often the hotel. The member sees exactly what the others see, and can hide any journey.

## 3. Landed means that somebody said so

The app has no flight status service ([I7](../11-feature-ideas.md#i7--live-transit-and-flight-watch) waits for an account with one). So the page knows three things, and never mixes them up:

1. **The plan,** with the delay or the new time the organizers or the bus company gave. Words: *should be in the air*, *should have landed*.
2. **What the member tapped.** Words: *on board*, *landed*. Only this turns the page green.
3. **The flight's number,** so that whoever wants to can look it up.

**A page for worried people must be calm.** Late is not alarming: the same quiet sentence stays, nothing turns red, and nothing counts the minutes since. After half a day, or once the next journey has begun, it only says when it was planned.

## 4. Which journeys

- **From the trip:** the transport steps this member takes. Not one they declined, sit out, or travel their own way (*On my own* means other times). Before they have chosen how to travel, it is not shown, and their page says why.
- **Shown by themselves:** flights, trains, ferries and coaches, and anything of two hours or more. The rest (the tram to the museum) is off, and every one has a switch.
- **Journeys of their own:** in many groups each flies from a different town, and that flight is not in the plan. A member adds it here: by what, from, to, times, number. Times are entered in the trip's time or the phone's, where they differ. At most ten. Nobody on the trip sees them.

## 5. Emails for those who want them

- **They ask for it themselves,** on the page, with their own address. The first email asks whether it was them; only a button on the page it opens turns the rest on (mail scanners follow links, they do not press buttons).
- **At most these:** *about to leave*, three hours before; *arrived*, when the member says so; and *new time* or *cancelled*, if that changes after the first one went out (from 15 minutes, at most four per journey). Each has a link that stops them.
- **No email says that somebody has not been heard from.**
- **A minute's grace:** *arrived* goes out a minute after the tap, so that a slip of the thumb can be undone.
- Times are in the reader's time zone, which the page sends along.
- The worker sends them (`worker/homeMail.ts`), each claimed in the database so that it goes out once.

No push to followers: on an iPhone that needs the page on the home screen first, which is a lot to ask of a grandmother.

## 6. Links, and how they end

- **A link per person or couple,** at most ten, with a name only the member sees and a language. *New link* makes the old one stop; *Remove* ends it, with its emails.
- **The link can be copied again later.** As with every link of the app, the database has only its hash ([ADR-0004](../decisions/0004-partner-scoped-links.md)); the token is worked out from a secret of the server and a random seed in the row, so a copy of the database opens nothing.
- **It ends by itself** three days after the trip, or after the member's last journey if that is later. Then links, addresses, journeys of one's own and taps are deleted.
- **The organizers can turn it off for a trip** (*People at home* in the trip's settings), for a class or a confidential trip. Then every link stops at once. They do not see whether anybody uses it.
- **A member who leaves or is removed** takes all of it along.
- Not indexed, no referrer, limits per address and per link, and nothing in the log but that a link was made or ended.

## 7. On the member's phone

- **The card on My Trip** comes only for somebody with a link: from two hours before a journey *I'm on board*, from its start *I've landed* (*arrived*, for a train). It goes once tapped, with *Undo* for a minute, and by itself twelve hours after the planned arrival.
- **Without signal** the tap waits in the outbox with its own time, so *landed at 12:41* is still true when it is sent at 13:10.
- **No phone notification** to remind of it: it is not worth an interruption, and the card is there when the phone is next opened.

## 8. Decisions

Built as recommended; confirmed by the user on 2027-01-01.

| ID | Question | Recommended (built) | Alternative |
|---|---|---|---|
| D1 | Who shares | Each member, their own journey | The organizer, one link for everybody's families |
| D2 | What is shown | Journeys only, with first name | Also the town they are in, or a photo a day |
| D3 | What *landed* rests on | The member's tap; the plan says *should have* | A flight status service (an account, a cost, I7) |
| D4 | Which journeys | Flights, trains, ferries, coaches and what takes two hours; a switch each | Every transport step |
| D5 | Journeys that are not in the plan | The member adds them, for the people at home only | Only what the organizers planned |
| D6 | How they hear | The page, and emails they ask for themselves | The page only, or the member enters their addresses |
| D7 | When the first email goes | Three hours before | The evening before |
| D8 | Places of coaches, cars and the like | Not shown, as a stop is often the hotel | Shown |
| D9 | Can organizers turn it off | Yes, per trip; on from the start | No |
| D10 | Does the member see whether the page was opened | No | *Opened yesterday* |
| D11 | A phone notification to remind the member to tap | No, the card only | One after each landing |
| D12 | When links end | Three days after the trip or the last journey | With the trip, or never |

## 9. Left out

- *The group has landed*, said once by an organizer for all families: it is one person's word about another. It belongs to the guardians' channel of the school trip pack ([04](../04-features.md#school-trips-p4)).
- Live flight status (I7). When it comes, it becomes a fourth thing the page knows, and *landed* may rest on it.
- Messages back from the people at home. They have each other's numbers.
- **When surprises are built** ([plan](surprise-for-someone.md)): a hidden journey is hidden here too. The one place that reads the steps is `legsOf` in `cloud/atHome/legs.ts`.

## 10. Checks

Unit tests for the phases and what may be tapped when; server tests for who may do what, what the page says and never says, links, emails and the end; component tests for the card and the page; the messages in ten languages; types, lint and format; and the screens looked at in the running app, on a phone, in Arabic and in the dark.

## 11. Where the build stands

| Part | State |
|---|---|
| Shared rules and inputs | ✅ `packages/shared/src/atHome.ts`, `schemas/atHome.ts` |
| Server, worker and their tests | ✅ `cloud/atHome/`, `worker/homeMail.ts`, `test/atHome.test.ts` |
| The member's page and card | ✅ `/trips/{id}/at-home`, the card on My Trip and in the simple view |
| The page for the people at home | ✅ `/follow/{link}`, and `/follow/mail/{link}` behind the emails |
| Words in ten languages | ✅ written by hand; a native reader has not seen them |
| Guide and docs | ✅ a topic of its own with three live screens, and a line for organizers |

Not tried: real phones, and a real mailbox outside the development one.
