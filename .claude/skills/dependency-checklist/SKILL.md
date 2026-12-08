---
name: dependency-checklist
description: Dependency checklist (known vulnerabilities, licences, maintenance, necessity, pinning). Use when adding, removing or upgrading a dependency, and before a release.
user-invocable: false
paths:
  - "pyproject.toml"
  - "uv.lock"
  - "requirements*.txt"
  - "package.json"
  - "package-lock.json"
---

# Dependency checklist

Single source for this checklist: Claude applies it before adding a package, the
`dependency-auditor` agent preloads it, and Codex reads this file in the first review pass
(`AGENTS.md`). Keep the dependency tree small, current and safe. Run the tools for real; never infer
vulnerabilities from memory.

Before adding a package, ask item 4 first: can a few lines of code replace it?

1. **Vulnerabilities:** `pip-audit` (Python) and `npm audit` (JavaScript), with each CVE, its
   severity and the fixed version.
2. **Licences:** any copyleft licence (GPL, AGPL) and what it means for a commercial or public
   project.
3. **Maintenance:** packages with no release in 18 months, or more than one major version behind;
   the framework on a supported release.
4. **Necessity:** packages declared but never imported; libraries a few lines of code could replace.
5. **Pinning:** lock files committed.

End with a short, prioritised action list.
