# Plan · Planning as a game, and wishing for it

Status: **built** (2026-12-31), with the guide in ten languages; not tried on real phones, and the new words have had no native review. The user asked for more activities and better ones, for live illustrations everywhere, and for planning that feels like a game to the organizer and is fun for the group. The decisions in [section 6](#6-decisions) are built as recommended and confirmed by the user.

| Part | For | Where |
|---|---|---|
| 134 kinds of step (were 83), each with a look of its own | Organizers | [Section 2](#2-more-kinds-each-with-its-own-look) |
| Roll for ideas, and the trip's flavours | Organizers | [Section 3](#3-the-idea-table-and-the-trips-flavours) |
| Every illustration moves, and does a trick when tapped | Everyone | [Section 4](#4-every-illustration-moves) |
| Wish cards | Members | [Section 5](#5-wish-cards) |

**Where the ideas come from.** Apps for planning together (Roameo, SwipeSights, TripCrew, Troupe) let a group swipe or vote on what to do; travel diaries (Travel Tracker, Polarsteps) let a traveller collect; Airbnb's and GetYourGuide's trend reports for 2026 name what people look for (night skies, crafts, the outdoors). We took the swipe, the collection and the kinds, and left out what does not suit this app: rankings between people, votes with names, streaks, and reminders to come back.

## 1. Rules

- **The game helps, it never decides.** Nothing is added to a plan by itself, nothing is lost by not playing, and the gallery with its search is right there.
- **No points, no ranks, no streaks,** neither for organizers nor for members.
- **No notification.** One card on My Trip invites, and *Not now* puts it away for good.
- **Nobody learns who wishes for what.** Counts only, to organizers and members alike.
- Everything works with the keyboard, with a screen reader, in Arabic and Persian, in the dark, and without motion.

## 2. More kinds, each with its own look

- **51 new kinds,** from a road trip and a rest stop to rafting, dog sledding, stargazing, pottery, a treasure hunt, a crayfish party, iftar and *Lend a hand* (the whole list is in [03 · Activity modules](../03-activity-modules.md#step-gallery)). They are kinds of the modules that exist: no new module, and no change to what an activity stores.
- **132 looks (were 58).** Kinds that shared a drawing got their own, so a card in the gallery, a point on the path and a stamp in the passport say which kind it is. Steps that are already in a plan keep the look they have.
- **What comes with a kind** grew with them: the packing list knows what rafting and skating need, and the soundscape knows which of the new steps are by the water and which are out in nature.
- **The editor's look picker** shows the looks of the same family first; *All 132 looks* opens the rest by group.

## 3. The idea table and the trip's flavours

- **Three cards face down and a die,** at the top of the gallery. *Roll* deals three kinds for that day and says why each is there, in this order: the group wishes for it, it goes well after the day's last step (a sauna after a hike), it is a flavour the trip does not have, it is in season, or a surprise.
- **Pin a card** and roll the others again. A tap adds one, like any tile in the gallery.
- **What is never dealt:** journeys, plain meals and practical steps; what is in the trip already; what is out of season at that place (the month, turned round south of the equator; snow and northern lights only far enough from it); and wine tasting, drinks, iftar and birthdays, which belong to some groups only and are found in the gallery.
- **The trip's flavours** are the seven groups (*Food & drink*, *Sights*, …), as seven pictures that come alive when the trip has a step of that kind. A tap shows that group's kinds. When a new step brings a flavour that was missing, a small line says so. There is no score to reach: a spa weekend is whole with two.
- **A new step lands** on the path with a small burst of stars.
- All of it is worked out on the organizer's phone (`packages/shared/src/modules/ideas.ts`): pure functions, where chance comes in from outside, so a test can hold the die.

## 4. Every illustration moves

- **All looks are live.** The eleven drawings that stood still move now, and several older ones were drawn again: the walk, skiing, the cable car, games, golf, the theatre.
- **Tricks:** the large illustration on a step's page and on a page's heading jumps, twirls or wobbles when it is tapped, by turns. It is decoration and says nothing to a screen reader.
- **The rules of live art stay** ([05 · Design system](../05-design-system.md#live-art)): still is complete, only what is on screen moves, reduced motion shows the drawn pose.
- `components/art/art.test.tsx` draws every look and fails when one is missing, does not move, or is drawn with errors.

## 5. Wish cards

- **For members, before the trip:** eight cards at a time, a drawing with a name and a line. Right (or the heart) for *I would love this*, left (or the cross) for *not for me*, and *undo* for the last one. The arrow keys do the same.
- **The deck** holds the 92 kinds that say something about what a group enjoys, without those out of season (72 to 85 remain in Sweden, by month), shuffled in each member's own way, so that every card is seen by somebody.
- **Afterwards** they see the group's favourites as counts, and *In the plan* on what the organizers have added.
- **For organizers:** *The group wishes for* is a row in the gallery, hearts stand on the tiles, and the idea table deals wishes first.
- **What leaves the phone:** the hearts only, stored by member (class `Wish`), so that they can be taken back. *Not for me* stays on that phone. `tripWishes` answers with counts, one's own hearts, and how many people took part.
- **Not on any card:** a place of worship, iftar, wine and drinks: a heart there would say something about a person's faith or habits.
- **A heart is not a booking and not a vote.** The page says that the organizers see the hearts when they plan, and promises nothing.
- **When a group is small,** a count can still tell: in a group of three, one heart that is not mine belongs to one of two people. That is why nothing sensitive is on the cards.

## 6. Decisions

Built as recommended, and confirmed by the user on 2026-12-31.

| ID | Question | Recommended (built) | Alternative |
|---|---|---|---|
| D1 | Who sees whose wishes | Nobody: counts only | Names for organizers |
| D2 | Does *not for me* go to the server | No, it stays on the phone | Counted, so organizers see what to avoid |
| D3 | How members hear about the wish cards | One card on My Trip, and the Settings sheet | A notification when the trip is made |
| D4 | Is there a score for a plan | No, flavours only | Points or badges for organizers |
| D5 | Can an organizer turn the wish cards off for a formal trip | Not yet | A switch in the trip's settings |
| D6 | What is left off the cards | Worship, iftar, wine tasting, drinks | Everything in the gallery |
| D7 | Do wishes close | They stay open until the trip ends, then the page shows what the group loved; the invitation goes when the trip starts | Closed when the plan is published |

## 7. Checks

Unit tests for the rules of rolling, flavours and the deck, for the gallery, the wish cards and every drawing; server tests for who may save and what is told; the messages in ten languages, types, lint and format; and the screens looked at in the running app on a phone and on a desktop, in Arabic, German, dark and without motion.

**Open:** real phones (the swipe above all) and a native reader for the new words (crayfish in Arabic and Persian first).
