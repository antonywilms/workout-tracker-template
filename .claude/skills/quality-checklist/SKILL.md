---
name: quality-checklist
description: Maintainability checklist (readability, duplication, project conventions, framework idioms such as N+1 queries, error handling, dead code). Use before declaring a plan item done, when refactoring, and when reviewing code for quality.
user-invocable: false
---

# Quality checklist

Single source for this checklist: Claude applies it before calling an item done, the
`quality-reviewer` agent preloads it, and Codex reads this file in the first review pass
(`AGENTS.md`). It covers maintainability only: security is `security-checklist`, tests are
`test-checklist`.

1. **Readability:** clear names, functions that do one thing, low complexity, no clever one-liners
   that hide intent.
2. **Duplication:** logic repeated across views, templates or services that should be shared.
3. **Project conventions:** everything in `CLAUDE.md` and the ADRs (where logic lives, how settings
   are read, naming, language).
4. **Framework idioms:** no N+1 queries, forms or schemas for input, type hints where the project
   uses them.
5. **Error handling:** no bare `except`, no silent failures, user-facing errors are designed states.
6. **Debt:** dead code, unused imports, TODOs without an owner.

## Reporting a finding

**Blocking** findings first, then **suggestions**: file, line, the problem in one sentence, the
concrete fix. If the code is good, say so plainly. Do not invent findings.
