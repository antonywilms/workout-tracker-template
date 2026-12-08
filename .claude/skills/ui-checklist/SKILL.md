---
name: ui-checklist
description: Visual-consistency checklist against the design system (tokens only, colour and button hierarchy, type scale, spacing, component reuse, placement). Use while writing or changing templates, HTML or CSS, and when reviewing them.
user-invocable: false
paths:
  - "**/templates/**"
  - "**/*.html"
  - "**/*.css"
  - "**/static/**"
---

# UI checklist

Single source for this checklist: Claude applies it while building screens, the
`ui-consistency-reviewer` agent preloads it, and Codex reads this file in the first review pass
(`AGENTS.md`). The design tokens file is named in `CLAUDE.md`.

1. **Tokens only:** no colour literals, inline styles or arbitrary sizes outside the tokens file.
   Grep for them and list every hit.
2. **Colour hierarchy:** neutrals dominate; the accent marks the single most important action on a
   screen.
3. **Button hierarchy:** at most one primary action per section; secondary actions are visibly
   quieter.
4. **Type scale and spacing:** the same level of information uses the same size and weight
   everywhere.
5. **Component reuse:** repeated markup comes from shared partials or components; near-duplicate
   class strings signal a missing component.
6. **Placement:** recurring elements (navigation, primary actions, back links) sit in the same place
   on every page.

## Reporting a finding

Separate **blocking** from **suggestions**; be concrete (file, line, what a user would experience).
