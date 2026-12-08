---
name: plan-review
description: Send the current plan to Codex for an independent critique against the real code, before building. Use for large or risky items (risky areas listed in CLAUDE.md, or several apps), or when the author types /plan-review. Not for small items.
argument-hint: "[optional focus, e.g. security, migration, personal data]"
---

Plan critique from ADR-0002. Use it for items that touch risky areas (`CLAUDE.md`, "Review flow")
or several apps. For a small item, say it is not worth it and stop.

1. Take the latest plan in this conversation. If there is none, say so and stop. Check it follows
   "Plan format" in `CLAUDE.md` (especially "Side effects" and "What I am most likely wrong about");
   complete any missing section first.
2. Save it to `.codex-tmp/plano.md` (ignored by git) with the `PLANNING.md` item, the relevant ADRs and the
   requested focus (`$ARGUMENTS`). Never include real personal data.
3. Run it in the background and wait for it (Codex's sandbox is read-only):

   ```
   python3 scripts/codex/codex_review.py --mode plan --round <N> [--focus "$ARGUMENTS"]
   ```

   Exit codes:
   - 0 = APPROVE
   - 10 = APPROVE_WITH_CHANGES
   - 11 = REDO
   - 12 = inconclusive: rerun once
   - 13 = Codex changed a file: stop and show the author

   The text is in `.codex-tmp/plan/round-<N>/review.md`.
4. Show the author the critique, split into what you **accept** (with the change to the plan) and
   what you **dispute** (with the reason and the ADR).
5. Update `.codex-tmp/plano.md` with the revised plan (the code review will use it), present it and **wait
   for explicit approval**. At most 2 critique rounds per item.
