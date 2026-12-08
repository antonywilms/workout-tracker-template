---
name: test-checklist
description: Test-quality checklist (happy path, edge and rejected cases, regression tests that fail before the fix, tests that would pass anyway, synthetic data). Use while writing or changing tests, when fixing a bug, and when reviewing whether a change is properly tested.
user-invocable: false
paths:
  - "**/tests/**"
  - "**/test_*.py"
  - "**/*_test.py"
  - "**/conftest.py"
  - "**/*.test.*"
  - "**/*.spec.*"
---

# Test checklist

Single source for this checklist: Claude applies it while writing tests, the `test-guardian` agent
preloads it, and Codex reads this file in the first review pass (`AGENTS.md`). No behaviour enters
the project without a test that would fail without it.

1. When you report results, run the suite and give the real numbers (tests, coverage). Never assume
   they pass. (Codex, in its read-only review, does not run the suite: it points out untested
   behaviour instead.)
2. Each changed function, view or endpoint has a test for the happy path, at least one edge case and,
   for anything permission-related, the rejected case.
3. Bug fixes include a regression test written to fail before the fix.
4. A test that would still pass with its fix reverted proves nothing: look for fixtures that make the
   assertion pass either way (a wall-clock "now" on a boundary, one case where several were planned,
   a mocked value equal to the expected one). The mutation check
   (`scripts/codex/mutation_check.py`) proves it.
5. Tests assert behaviour a user would notice (status codes, rendered text, saved data), not
   implementation details.
6. Tests use synthetic data only.
