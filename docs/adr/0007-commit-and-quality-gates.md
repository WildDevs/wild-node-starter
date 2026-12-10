# 7. Commit discipline and quality gates

Status: accepted
Date: 2026-12-10

## Context

The starter defines how a project is worked on, not only how it starts. Two
extremes exist: open repositories with no gates, and opinionated local hooks
that fight existing setups.

## Decision

Gates live in CI: ESLint (type-aware), Prettier check, `tsc --noEmit`,
Vitest with a coverage gate (80 lines/functions/statements, 70 branches),
build, and Conventional Commits enforced by commitlint (from P4). Git hooks
are opt-in via `npm run hooks:install`; the template never installs hooks
silently.

## Consequences

- Local workflows stay free; violations are caught at the PR gate.
- Every rule is one command away locally: `npm run ci`.
- Husky remains an adoption decision, not a template default.
