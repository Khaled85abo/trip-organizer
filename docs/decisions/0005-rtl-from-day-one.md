# ADR-0005 · RTL (Arabic) support from day one

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
English and Swedish launch first, and **Arabic** is a priority next language. Adding right-to-left support to a finished UI is expensive: every margin, animation direction, icon, and gesture has to be revisited.

## Decision
- Use **logical CSS properties only** (Tailwind `ms/me/ps/pe/start/end`), enforced by a lint rule.
- Set `dir` per locale on `<html>`. Horizontal motion and gestures are multiplied by the direction. Directional icons are mirrored.
- Each theme defines an **Arabic font pair**.
- Use ICU messages (next-intl) with **all Arabic plural forms**. `Intl` handles dates and numbers, and members can choose Western or Arabic-Indic digits.
- A **pseudo-RTL locale** runs from Phase 1, and visual regression runs in both directions.

## Consequences
- ➕ Arabic becomes a translation task in Phase 5, not a redesign.
- ➕ It improves layout quality in general (no hard-coded left or right assumptions).
- ➖ Developers must follow the logical-property rules, and Storybook stories must be checked in RTL.

[← Index](../README.md)
