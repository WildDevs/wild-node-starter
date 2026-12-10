# 8. Package manager support

Status: accepted
Date: 2026-12-10

## Context

Teams standardize on npm, pnpm, yarn or bun. Corepack is experimental and not
a safe assumption for a template. A committed template lockfile would bind
every adopter to one manager.

## Decision

npm and pnpm are supported and run in the CI matrix. yarn 4 and bun are
documented and experimental until their matrix jobs stay green. The template
commits no lockfile; `package.json` pins exact versions and `.npmrc` sets
`save-exact=true`. The setup writes the `packageManager` field for the chosen
manager, removes foreign lockfiles and installs with that manager. Docker and
CI snippets are generated per chosen manager; no corepack dependency.

## Consequences

- The adopting project owns its lockfile and commits it in its initial
  commit.
- Package.json scripts stay manager-agnostic (local binaries only).
- yarn/bun users can adopt the template, but support claims wait for CI.
