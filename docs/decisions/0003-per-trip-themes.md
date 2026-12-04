# ADR-0003 · Organizer chooses a visual theme per trip

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
Design is the top priority, and every trip should feel unique. A summer archipelago weekend and a winter ski trip shouldn't look the same. A single fixed visual style can't deliver that.

## Decision
- A **theme is a package**: colour tokens (light and dark), typography (including an Arabic pair), shape, texture, an ambient effect, celebration particles, a motion personality, a map style, and invitation and email designs. See [05 · Design system](../05-design-system.md#theme-system).
- The **organizer picks the theme per trip**, with suggestions from dates and destination. Per-trip personalization covers the cover photo, an accent colour derived from it, and a logo or emoji.
- Components use only **semantic tokens**. Themes are CSS custom properties under `[data-theme]` and are mapped into Tailwind v4.
- **Safety tokens** (allergy severity) cannot be overridden by themes.
- Launch with six themes, delivered gradually: two in Phase 1 and the rest in Phase 3.

## Consequences
- ➕ Each trip has its own identity. Theme choice becomes part of the fun of organizing.
- ➕ Adding a theme means adding data and assets, not changing components.
- ➖ The test matrix multiplies (themes × light/dark × LTR/RTL). This is mitigated by Storybook visual regression and automated contrast tests.
- ➖ Asset cost: illustrations and Lottie files per theme (see [Q10](../10-open-questions.md#q10--illustration-and-animation-assets)).
- ➖ Bundle size: theme packs must be dynamically loaded to stay within performance budgets.

[← Index](../README.md)
