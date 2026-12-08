---
name: security-checklist
description: Application-security checklist (secrets, injection, authorization and tenancy, input and files, production settings, abuse, data exposure, races). Use while writing or changing views, forms, authentication, queries, settings, public endpoints, file handling or infrastructure, and when reviewing them.
user-invocable: false
paths:
  - "**/views*.py"
  - "**/views/**"
  - "**/forms*.py"
  - "**/serializers*.py"
  - "**/urls.py"
  - "**/api/**"
  - "**/auth*"
  - "**/middleware*.py"
  - "**/permissions*.py"
  - "**/settings*.py"
  - "**/settings/**"
  - "Dockerfile"
  - "docker-compose*.yml"
---

# Security checklist

Single source for this checklist: Claude applies it while building, the `security-reviewer` agent
preloads it, and Codex reads this file in the first review pass (`AGENTS.md`).

While building, apply each item to the code you are writing; do not wait for the review to find it.

1. **Secrets:** nothing secret in code, settings defaults, fixtures, logs or git history (run
   `gitleaks detect` if available).
2. **Injection:** raw SQL, shell commands with user input, template injection, marking user data as
   safe HTML, unsafe deserialisation (`yaml.load`, `pickle`).
3. **Authorization and tenancy:** every view checks who the user is *and* what they may see; one
   account can never read another's records (IDOR); admin and staff paths are protected.
4. **Input and files:** validation on every form and API input; size limits; uploads checked by type
   and stored outside the web root; no path traversal.
5. **Production settings:** debug off, strict allowed hosts, HTTPS redirect, HSTS, secure cookies,
   CSRF on every state-changing request; for Django,
   `manage.py check --deploy --fail-level WARNING` with fictitious production values.
6. **Abuse:** rate limits on login, signup, contact forms, AI endpoints and anything that costs money
   per request.
7. **Data exposure:** no personal data in responses that do not need it, logs, error trackers or
   analytics.
8. **Races on money or security:** read-modify-write on balances, quotas, tokens or one-time links is
   atomic.

## Reporting a finding

Severity (BLOCKER, HIGH, MEDIUM, LOW), file and line, the concrete exploit ("an attacker could X and
get Y"), and the fix. BLOCKER and HIGH block the merge.
