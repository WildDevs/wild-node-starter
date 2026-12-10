# 1. Node.js and toolchain versions

Status: accepted
Date: 2026-12-10

## Context

Node.js 26 is the Active LTS line (released May 2026, LTS since October 2026,
end of life April 2029). Node.js 24 is Maintenance LTS until April 2028.
TypeScript 7 (the native compiler) is the current release, but
typescript-eslint 8.x supports only `>=4.8.4 <6.1.0`; the template picks
TypeScript 6.0, the newest line with complete lint and tooling support.
Fastify 5 is the supported major line. The starter targets new projects that
must run for years without a rewrite.

## Decision

Target Node.js 26, declare `engines: >= 24.0.0`, and run CI on 24 and 26.
Native ESM only (`"type": "module"`), no transpiler in the build path: tsx for
development, `tsc` for the production build. Strict TypeScript with
`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and
`verbatimModuleSyntax`.

## Consequences

- No CommonJS compatibility layer; ESM-only dependencies only.
- Consumers on Node 24 keep working; Node 26 is the recommended runtime.
- Toolchain upgrades are separate changes with their own verification.
