# Changelog

All notable changes to this project are documented in this file. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the
project versions with [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Free stack composition via `--http` and `--db`: any of the ten HTTP × database
  combinations can be scaffolded, with views, RBAC, dialect and package manager
  independent of the preset. The wizard asks for the database adapter/ORM;
  the four Express combinations without a preset run in CI.
- Audit API pagination normalizes query strings, fixing 500s on Express with
  adapters that do not coerce `limit`/`offset`.
- Prometheus metrics endpoint at GET /metrics: disabled unless METRICS_TOKEN
  (>= 16 characters) is set, requires an exact bearer token compared in
  constant time, and exposes prefixed process/runtime metrics. Tested on both
  HTTP adapters.
- Express access logs: method, path, status, duration, request id and client IP
  are emitted as structured logs on response finish, matching Fastify's request
  logging.
- Login lockout derived from the audit trail: five failed sign-ins per account
  and source IP within 15 minutes block further attempts from that pair with
  429 until the window clears; successful logins reset the counter. Shared
  across workers, no extra table, and a single attacker cannot lock the real
  user out from another address.
- Password policy for operator-created accounts: minimum 12 characters,
  at least three of lowercase/uppercase/digit/symbol, rejection of common
  passwords, repeated characters and account-identifying substrings; enforced
  by `npm run user:create`.
- Session management: `GET /api/v1/auth/sessions` lists the caller's active
  sessions (hash-prefix ids, timestamps), `DELETE /api/v1/auth/sessions`
  revokes all sessions with an optional `keepCurrent=false`, expired sessions
  are purged on every login, and revoke-all is audited as
  `session.revoked_all`. Implemented in all five DB adapters.
- RBAC management API across all five DB adapters: role and permission
  catalogs, role CRUD (create/update/delete, admin role protected, duplicate
  and unknown-permission validation), user-role assignment/revocation with
  idempotent assign and 404s, roles:manage/users:read enforcement, audit
  events role.created/updated/deleted/assigned/revoked. The audit read API now
  requires the dedicated audit:read permission from the baseline.
- CI security workflow (security.yml): production dependency audit gated at
  high, CodeQL security-extended for JavaScript/TypeScript, gitleaks secret
  scan, Trivy filesystem misconfig/secret scan and an SPDX SBOM artifact.
  Production audit is also part of npm run ci. Dependency overrides clear the
  known tar/minimatch/prisma-config highs; the Prisma CLI moved to
  devDependencies with a postinstall wrapper that skips production installs.
- Audit trail: append-only `audit_events` (migration 003) with identical
  storage in Sequelize, Kysely, Drizzle, TypeORM and Prisma, AuditPort/
  AuditRepository, AuditService with canonical HMAC integrity hashes, events
  for auth.login success/failure, auth.logout, user.created, authz.denied and
  audit.read, plus a paginated admin API under /api/v1/audit (roles:manage).
- Security baseline shared by Fastify and Express: helmet headers with an
  enforced strict CSP (script-src 'none', no inline styles or scripts) and
  production HSTS, CORS allowlist, cross-origin guard, signed CSRF challenge
  before login and session-bound CSRF tokens afterwards, Sec-Fetch-Site
  rejection, global and login rate limits rendered as problem+json,
  configurable trust proxy and request timeouts. Demo views now use a served
  stylesheet so the strict policy works. New env keys documented in
  .env.example; architecture notes in docs/architecture/security.md.
- PM2 support: ecosystem.config.cjs (cluster mode, memory cap, graceful
  shutdown window), npm scripts pm2:start/pm2:reload/pm2:stop and a CI smoke
  job that boots the built server under PM2 and checks /healthz.
- Prisma adapter: schema.prisma with provider rewrite on setup (sqlite,
  postgresql, mysql for MariaDB), Prisma Client repositories for users and
  auth with nested role/permission selects, raw-DDL migrations and seeders
  with own bookkeeping, datasource URL resolved from config, seam variant,
  profile fastify-prisma, postinstall prisma generate for mounted projects,
  CI job "prisma profile" plus Postgres and MySQL dialect jobs. Prisma 6.19
  is pinned; pnpm build allowlist extended.
- TypeORM adapter: explicit-column entities (no decorator metadata needed),
  users and auth repositories with role/permission joins, shared-DDL
  migrations and seeders, transaction support, seam variant, profile
  fastify-typeorm, CI job "typeorm profile" plus Postgres and MySQL dialect
  jobs. TypeORM 1.x uses the better-sqlite3 driver.
- Drizzle adapter completed for the supported dialects: users and auth
  repositories (SQL templates through the shared executor), MySQL/MariaDB
  transaction support, RBAC baseline seeding, seam variant, profile
  fastify-drizzle, CI job "drizzle profile" and dialect jobs against real
  Postgres and MySQL containers.
- Drizzle adapter foundation: shared schema DDL module (`src/adapters/db/ddl.ts`,
  used by Drizzle now and the remaining adapters next), a DrizzleDatabase
  DatabasePort on drizzle-orm 0.45 with better-sqlite3, node-postgres and
  mysql2 executors, own migration/seeder bookkeeping, RBAC baseline seeding,
  and the shared conformance suite passing on SQLite. Repositories, seam
  variant, profile and dialect jobs follow.
- Kysely dialect coverage: the dialect conformance test now runs through the
  database seam, so it validates either adapter; CI gained "dialect postgres
  (kysely)" and "dialect mysql (kysely)" jobs that scaffold the profile and
  test against real service containers.
- Kysely adapter completed for the supported dialects: users and auth
  repositories (roles/permissions via joins, sessions, role assignment), the
  RBAC baseline seeder with argon2 dev admin, and the database composition
  seam (`src/adapters/db/active.ts`) that mount rewrites; new profile
  fastify-kysely and CI job "kysely profile" running the full suite on a
  scaffolded Kysely project. MariaDB stays unsupported by this adapter.
- Kysely database adapter (Kysely 0.29, better-sqlite3/pg/mysql2) implementing
  the DatabasePort for sqlite, postgres and mysql with explicit per-dialect
  DDL, Kysely Migrator bookkeeping for migrations and seeders, and the shared
  conformance suite; mariadb is rejected with a clear error until a driver
  integration lands. Repositories and profile wiring follow in the next step.
- Scaffolder renamed to `wild-node-starter` (bin `wild-node-starter`, optional
  `create` subcommand) and turned into a beginner wizard: HTTP framework,
  RBAC yes/no, HTML views yes/no plus engine with recommendations, dialect,
  port and package manager; it derives the profile and mount flags.
- Shared database conformance suite (`tests/conformance/database.ts`) covering
  connect/ping, idempotent migrations, idempotent seeders and transaction
  commit/rollback; the Sequelize adapter runs it in CI, future adapters must
  pass it unchanged.
- Express 5 HTTP adapter with AJV validation (coercion and formats), the same
  problem+json error model, request IDs and an `inject` that talks to a
  private listener. `src/adapters/http/active.ts` is the new seam; mount
  rewrites it, prunes the other adapter and its dependencies, and the CI job
  "express profile" scaffolds the profile and runs the full suite on Express.
- Optional view layer: `ViewPort` plus adapters for ejs, eta, twig, doT and
  JSX (preact). Mount time selection via `--views <engine>` or the five new
  profiles; the demo site renders `/` and `/about` with header and footer
  partials. Mounting prunes unused engines, views and dependencies; the CI
  view job scaffolds every engine and runs `npm run views:check`.
- `docs/architecture/composition.md` now spells out the Controller, Service,
  Repository layering (option a) including the model and view boundaries.

### Changed

- Refreshed the Fastify 5.12.9 and ESLint 10.17.0 patch pins and added a
  `uuid` 11.1.1 override to clear the moderate Sequelize advisory. Prisma and
  TypeScript remain on their existing pins.

### Fixed

- The CLI no longer forces `views none` and `auth allow-all` when a profile is
  selected. Profile-provided views and auth now survive unless `--views` or
  `--auth` explicitly override them.
- The demo feature list now reflects both HTTP adapters, all five database
  adapters and PM2 deployment instead of the old Fastify/Sequelize-only copy.

## [1.2.0] - 2026-12-10

### Added

- `create-wild-node` CLI under `packages/create-wild-node`: clones (or copies
  from `--source`), scaffolds, rebrands, initializes git and installs
  dependencies; interactive prompts on a TTY, flags otherwise. Unpublished;
  CI smoke-tests the non-interactive path.

## [1.1.1] - 2026-12-10

### Fixed

- pnpm 10 ignored native build scripts (argon2, esbuild, sqlite3), which broke
  the pnpm CI matrix. `package.json` now declares
  `pnpm.onlyBuiltDependencies` so pnpm builds those three dependencies.

## [1.1.0] - 2026-12-10

### Added

- Package-manager matrix in CI: npm and pnpm on Node 24 and 26.
- Agent-kit drift check in the quality job (skips when `.agent-kit.json` is
  absent).
- Release workflow: every `v*` tag builds one ZIP per profile plus
  `SHA256SUMS` with `scripts/package-profiles.mjs` (dependency-free ZIP
  writer) and attaches them to the GitHub release.
- OpenAPI generation from the route table (`npm run openapi`), checked in as
  `docs/openapi.json` and enforced by `npm run openapi:check` inside `ci`.

## [1.0.0] - 2026-12-10

### Added

- Repository scaffold: strict TypeScript, ESLint, Prettier, Vitest, CI script.
- Core layer: validated environment config, structured logging, problem+json
  error model, pagination helpers, ports for HTTP, database, auth and
  password hashing, cookie helpers.
- Fastify HTTP adapter and Sequelize database adapter (SQLite, Postgres,
  MySQL, MariaDB) with explicit migration registry, seeders and transactions.
- Health endpoints `/healthz` and `/readyz`.
- Users feature with pagination, UUIDv7 keys and permission guards.
- RBAC pack behind `AUTH_MODE=session`: argon2id hashes, server-side sessions,
  roles, permissions, login/logout/me routes, baseline seeder, `user:create`
  script, timing-equalized login and dialect-portable schema.
- Setup wizard (`scripts/setup.sh`, `scripts/setup.ps1`, `scripts/mount.mjs`):
  rebrands the kit, mounts a profile, writes `.env`, pins the package manager
  and offers a fresh git history.
- CI: GitHub Actions (quality matrix on Node 24 and 26, Postgres, MySQL and
  MariaDB conformance jobs), GitLab CI and Gitea Actions.
- Docker: multi-stage image with healthcheck, compose file with Postgres and
  migrations on startup.
- Agent layer vendoring: `scripts/add-agent-kit.mjs` with checksum manifest
  and drift check.
- Architecture decision records 0001-0008, plan, composition and auth docs.
