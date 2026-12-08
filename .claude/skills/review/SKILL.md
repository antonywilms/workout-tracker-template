---
name: review
description: Two-layer code review for the current plan item. Codex reviews the diff in a read-only sandbox through scripts/codex/codex_review.py, then Claude triages and runs only the Claude reviewer agents still needed. Use on your own when a plan item's implementation is done and its tests pass, or when the author types /review. Do not use while an item is half-built.
argument-hint: "[--uncommitted to review only uncommitted changes]"
---

Review flow from ADR-0002 (`docs/codex/README.md`). Talk to the author in Portuguese.

## 1. Scope and level

1. List the changed files: `git diff --stat main...HEAD` plus `git status --short` (only
   the latter if `$ARGUMENTS` has `--uncommitted`).
2. Classify them by area: code (views, forms, auth, queries, settings), public endpoints, personal
   data, payments, migrations, AI features, templates/CSS, infrastructure, dependencies, docs.
3. Pick the **level** from "Review flow" in `CLAUDE.md` and state it in one line:
   - **level 0** (docs, comments, formatting, renames, small visual tweak with no logic): confirm
     tests and pre-commit passed, say no AI review is needed, and stop;
   - **level 1** (small behaviour change outside risky areas): `--level 1`, no focus;
   - **level 2** (risky area, end of item, before a PR): `--level 2` with up to two focus areas from
     `docs/codex/README.md`, riskiest first.
   If the item is half-built, suggest accumulating and reviewing at the end, and stop.
4. If the author already ran `/codex:review` or `/codex:adversarial-review` and the result is in this
   conversation, **do not call Codex again**: go to section 3.
5. Check that the approved plan is in `.codex-tmp/plano.md` ("Plan format" in `CLAUDE.md`); if not, save
   it now. Without a plan, the requirements and architecture gates are N/A.

## 2. Codex review (automatic, read-only sandbox)

Run it **in the background** (a round takes 3-15 minutes; the script kills a stalled run) and wait
for the completion notice:

```
python3 scripts/codex/codex_review.py --scope <branch|uncommitted> --level <1|2> [--focus "<focus 1>"] [--focus "<focus 2>"] --round <N>
```

`--round` restarts at 1 per item. `--dry-run` writes the exact prompt without calling Codex. The
script builds the diff (without the `never_send` paths in `scripts/codex/config.json`), adds the plan
and the round history, runs `codex exec --sandbox read-only` and writes everything to
`.codex-tmp/review/round-<N>/`. Read `result.json`, show the author `review.md`, and act on the exit
code:

| Exit | Outcome | Action |
| --- | --- | --- |
| 0 | LGTM | section 3 (second layer if level 2 calls for it), then section 5 |
| 10 | CHANGES_REQUESTED | section 3 |
| 11 | BLOCKED | a real BLOCKER/HIGH needing a broad fix → stop and propose a separate item; no findings and the text blames tooling → treat as 12 |
| 12 | INCONCLUSIVE | empty, partial or self-contradicting. Read `stderr_tail`; never approve. Triage any BLOCKER/HIGH in the partial text; otherwise rerun once, then use the second layer |
| 13 | TREE_CHANGED | **stop**: show `git status` and `git diff`; ask the author whether to discard |
| 2 | usage or setup error | read the message (codex not on PATH, empty patch, plan not found) |

If Codex is out of usage, say so in one line, ask the author to log it in `docs/codex/usage-log.md`,
and use the Claude reviewers Codex would have covered.

## 3. Triage and second layer

1. **Verify every BLOCKER/HIGH yourself** before proposing a fix: open the quoted code and confirm
   the reproduction.
2. Classify each finding:
   - **[AC], [ARCH] or [SECURITY]:** minimal direct fix, even outside the diff. A broad fix means
     BLOCKED and a separate item. Never dismiss these as out of scope. An [ARCH] deviation that is
     better and breaks no invariant: record it in the plan instead of reverting.
   - **[CORRECTNESS] on an axis already fixed** (anti-escalation): dismiss unless it names a
     concrete, different failure mode.
   - **[CORRECTNESS] that needs files outside the scope:** dismiss and note a follow-up.
   - **Real bug or bad test:** fix the root cause.
   - **MEDIUM/LOW:** note it; fix only as a one-liner in a file you are already editing.
3. Launch Claude reviewers **only at level 2** and **only** where they add something:
   - checks that need a browser or a hands-on pass;
   - a second opinion on a BLOCKER/HIGH in a sensitive area;
   - the specialists Codex would have covered, if it could not run;
   - `dependency-auditor` when dependencies changed.
4. Present: **blocking**, **suggestions**, **dismissed** (with the reason). Ask the author which
   fixes to apply. **Do not fix anything before the answer.**

## 4. Fix and next round

1. Before editing each file, follow "Facts before fixing" in `CLAUDE.md`.
2. Every [CORRECTNESS] fix with a reproduction gets a test written to fail before the fix.
3. Append one line per finding to `.codex-tmp/review/history.md`, for example
   `Round N: [HIGH][AC] AC-1 <criterion> -> FIXED: <change, file:line> + <test>`. Other outcomes:
   `DISMISSED (escalation)`, `DISMISSED (out of scope)`, `RECORDED`, `NEEDS AUTHOR`, `NOTED`. The
   script sends this history in the next round.
4. After fixing a BLOCKER/HIGH, run section 2 again with `--round <N+1>`, focused on the fixed area.
   At most **2 rounds** per item; after that, the author decides. Never leave a blocking fix
   unreviewed.
5. The item is done when no BLOCKER/HIGH is open in either layer.

## 5. Mutation check (level 2, critical areas, new behavioural tests)

After LGTM, run in the background (time-box: 20 minutes):

```
python3 scripts/codex/mutation_check.py --scope <branch|uncommitted> --tests <file::test> [...] [--also <changed conftest or fixture>]
```

It runs the new tests against the **old** code in a throwaway git worktree, without touching the
project folder.

| Exit | Meaning | Action |
| --- | --- | --- |
| 0 | Every new test failed on the old code | Good |
| 1 | A test passes without its change | A [HIGH][TEST] finding; back to section 4 |
| 3 | Inconclusive (import errors) | Narrow the selection |

"Not run" is a legitimate result when stated with the reason. Never claim it ran when it did not.
