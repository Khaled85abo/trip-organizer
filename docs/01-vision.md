# 01 · Vision

[← Index](README.md)

## The problem

Planning a group trip, whether a company kick-off, a team retreat, a **school trip**, or a weekend with friends or family, breaks down in the same three places every time.

1. **Personal info is scattered.** Who is allergic to nuts? Who is vegetarian? Who doesn't drink? Who chose the fish? The answers live in email replies, a spreadsheet someone forgot to update, and the organizer's memory.
2. **The plan gets lost.** The itinerary is sent once, then changed in reply #14 of a two-week email thread. On the day, nobody knows which version is right, where to meet, or which bus to take.
3. **The organizer is the bottleneck.** The restaurant needs the allergy list, the bus company needs the headcount, and the spa needs the time slots. Every question goes through the organizer, who becomes a human switchboard.

## The product in one sentence

**One living place for a group trip.** The organizer builds the plan from activity blocks. Members add their needs and make their choices. Third parties read what they need and contribute directly. It is designed so beautifully that people open it just for the pleasure of it.

## Goals

| Goal | What it means in practice |
|---|---|
| **Single source of truth** | The itinerary in the app is always current. Changes notify the people they affect, including partners. A calendar subscription keeps it in everyone's own calendar. |
| **Collect once, reuse everywhere** | A member enters allergies and preferences once in their travel profile. Every meal, every partner, and every future trip uses it. |
| **Remove the organizer as switchboard** | Partners get a scoped view of exactly the data they need and can update the group themselves ("bus 10 min late", "menu published"). |
| **Delight** | Each trip has its own theme, with ambient animation, playful transitions, and celebration moments. Opening the app should feel like opening a nicely wrapped present. |
| **Safe with sensitive data** | Allergy and health info is treated as GDPR special-category data: consented, minimal, and deleted after the trip. |
| **Inclusive** | Works in English, Swedish, Arabic, Finnish, Persian, French, German, Turkish, Spanish and Russian (Arabic and Persian right to left), with more added from one table. Meets WCAG 2.2 AA. Runs smoothly on a mid-range phone with poor signal. |

## Non-goals (for now)

- Booking engine or payment processing. We link to bookings and payment (e.g. Swish), but we don't sell travel.
- Replacing restaurant POS or hotel systems. Partners use our view; we don't integrate with their back office.
- Public trip discovery or a social network. Trips are private to their members.

## Audiences

| Audience | Typical trip | What's special |
|---|---|---|
| **Company events** | Kick-off, offsite, conference trip, 20–150 people | Partners (restaurant, bus, hotel), dietary lists, agendas, seating, Corporate theme |
| **School trips** | Class day trip, overnight camp, study visit, 20–60 students | Guardians, permission slips, roll calls, helpers per group, children's data, safe defaults ([details](04-features.md#school-trips-p4)) |
| **Private groups** | Friends' weekend, family trip, wedding weekend | Pods, shared costs (Swish), photos, Trip Wrapped, playful themes |

## Design principles

1. **The day-of experience comes first.** The most important moment is standing at a bus stop with 2 % battery. "Where do I go next?" must be one glance away and must work offline. The **Journey view** keeps the next point in focus and reminds each member of *their* part: what they chose, where they sit, what they must do.
2. **Ask once, at the right moment.** Never ask a member for something we already know. Ask for choices when they're relevant, with a clear deadline.
3. **Every role sees a purpose-built view.** An organizer sees completion and gaps. A member sees *their* plan. A kitchen sees counts and allergy flags, not a social feed.
4. **Delight is a feature, not decoration.** Animations communicate state: a choice locked in, a group filling up, a schedule shifting. They are fast, purposeful, and always respect reduced-motion settings.
5. **Privacy by default.** Partners see the minimum, anonymized unless the organizer opts in. Sensitive data has an expiry date.
6. **Modular.** New activity types plug in without touching the core (see [03 · Activity modules](03-activity-modules.md)).

## Personas

### Sara, the organizer
HR coordinator planning a 2-day kick-off for 45 colleagues in the Stockholm archipelago. Today she uses Excel, Outlook, and a lot of phone calls. **She needs** to see at a glance who hasn't answered, to stop forwarding allergy lists, and to change the plan without sending a new email to everyone.

### Ahmed, the member
Engineer, coeliac, doesn't drink alcohol. Usually discovers on the day that the lunch "option" was never passed to the kitchen. **He needs** to enter his needs once, trust they reach the kitchen, and know exactly where to be next. His parents use the app in Arabic when the family travels.

### Lena, the partner
Runs the kitchen at an archipelago restaurant. Gets a forwarded spreadsheet two days before, then three corrections by phone. **She needs** an always-current list of dish counts and allergies, with clear flags for severe cases and a heads-up when something changes.

### Jonas, the co-organizer
Helps Sara on the day. **He needs** a live headcount at the bus and the ability to tell everyone, including the restaurant, that the group is 20 minutes late.

### Maria, the teacher
Takes her class of 26 twelve-year-olds on a two-day camp with three parent helpers. Today she chases paper permission slips, keeps a folder of medication notes, and counts heads at every stop. **She needs** guardians to fill in their child's needs and sign digitally, each helper to see only their group, a fast roll call at every transition, and a calm way to tell parents "we've arrived".

### Yusuf, the guardian
Elsa's father. He isn't travelling. **He needs** to enter Elsa's allergy and medication once, sign the permission slip on his phone, and know she arrived safely, without seeing anyone else's child.

## Success metrics

| Metric | Target (first real trips) |
|---|---|
| Members who complete their travel profile before the deadline | ≥ 90 % |
| Meal choices submitted before the deadline, without organizer chasing | ≥ 85 % |
| Organizer emails sent about logistics during the planning period | ↓ 70 % vs. the previous comparable trip |
| Partners who open their link at least once | ≥ 95 % |
| Required actions completed before their deadline | ≥ 90 % |
| School trips: permission slips collected digitally before the deadline | ≥ 95 % |
| Allergy-related incidents | 0 |
| Weekly active members in the 2 weeks before the trip | ≥ 70 % (people come back for fun, not only obligation) |
| Post-trip rating of the app (1–5) | ≥ 4.5 |

---

Next → [02 · Roles & permissions](02-roles-and-permissions.md)
