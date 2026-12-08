---
name: release-check
description: Full pre-release gate. Codex reviews everything since the last tag in a read-only sandbox, then the remaining Claude reviewers run, then release-readiness gives the verdict.
disable-model-invocation: true
---

Pre-release gate from ADR-0002. Talk to the author in Portuguese.

1. Run the project's full check (`make check`) and report the result.
2. Find the last release tag (`git describe --tags --abbrev=0`; if there is none, use the first
   commit).
3. Run in the background and wait for it:
   `python3 scripts/codex/codex_review.py --scope branch --base <tag> --level 2 --focus "security: apply .claude/skills/security-checklist/SKILL.md" --round 1`
   Handle the exit code as in `/review`, section 2 (13 = stop and show the author). If Codex cannot
   run, add `security-reviewer` and `test-guardian` to step 4.
4. Run in parallel the Claude reviewers that need hands-on checks for this project
   (test-guardian and ui-consistency-reviewer).
5. Then run `release-readiness` with all the findings (Codex and Claude).
6. Report the verdict: CLEARED or BLOCKED, with what the author must do personally.
