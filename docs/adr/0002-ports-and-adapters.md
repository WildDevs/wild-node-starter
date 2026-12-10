# 2. Ports and adapters as the composition model

Status: accepted
Date: 2026-12-10

## Context

Framework (Fastify, Express), ORM (Sequelize, Prisma, Kysely, Drizzle,
TypeORM), database dialect (SQLite, Postgres, MySQL, MariaDB) and optional
features (RBAC) multiply into dozens of combinations. One repository per
combination is unmaintainable; a free generator promises combinations nobody
tests.

## Decision

The core defines narrow ports: HttpPort, DatabasePort, AuthPort and one
repository port per feature. Adapters implement the ports and live in
`src/adapters/`. `src/compose.ts` is the only module that knows which adapter
runs. Every adapter must pass the shared conformance suite. Profiles
(`profiles/*.json`) describe a supported combination; a profile is supported
only when it is green in CI.

## Consequences

- Framework and ORM imports are confined to `src/adapters/`; ESLint and review
  enforce this.
- A new framework or ORM is an additive change: folder, dependencies,
  conformance run, profile.
- Feature modules stay ORM- and framework-free and survive an adapter swap.
- The support matrix is honest: only CI-tested profiles carry a green badge.
