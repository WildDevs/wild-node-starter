# Wild Node Starter

[![ci](https://github.com/WildDevs/wild-node-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/WildDevs/wild-node-starter/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Enterprise-grade Node.js starter: TypeScript strict, Fastify 5, Sequelize 6
with SQLite, Postgres, MySQL and MariaDB, ports and adapters, problem+json,
cookie sessions with RBAC, structured logging, tests, Docker and CI for
GitHub, GitLab and Gitea.

The v1.0.0 scope and the composition model are defined in
[docs/plan.md](docs/plan.md); decisions live in [docs/adr/](docs/adr/).

## Quick start

```bash
# Clone, then mount a stack (rebrands the kit and writes .env)
git clone <your-fork-url> my-app
cd my-app
./scripts/setup.sh --name "My App" --slug my-app --http express --db kysely --views ejs

npm install
npm run db:migrate
npm run dev
```

Profiles remain available as presets:

```bash
./scripts/setup.sh --name "My App" --slug my-app --profile fastify-sequelize
```

Or with the scaffolder (preview, not yet on npm):

```bash
node packages/wild-node-starter/index.mjs my-app
```

The scaffolder asks beginner-friendly questions and explains defaults:
HTTP framework (fastify recommended), database layer/ORM (sequelize
recommended), login and roles (RBAC), HTML views plus engine (ejs recommended),
database dialect filtered to what the chosen adapter supports (sqlite
recommended), port and package manager (npm recommended). It composes exactly
that stack instead of forcing a preset.

Without flags, `./scripts/setup.sh` asks for the values. Windows: the same
wizard exists as `scripts/setup.ps1`; both call `scripts/mount.mjs`.

The API listens on `http://127.0.0.1:3000`. `GET /healthz` reports liveness,
`GET /readyz` reports database readiness.

## Profiles and free combinations

A profile is a tested preset that pins HTTP adapter, database adapter and auth
mode. It is a shortcut, not a restriction: `--http` and `--db` compose any
supported combination, and `--views`, `--auth`, `--dialect` and `--pm` stay
independent of it.

| | Sequelize | Kysely | Drizzle | TypeORM | Prisma |
| --- | --- | --- | --- | --- | --- |
| Fastify 5 | yes | yes | yes | yes | yes |
| Express 5 | yes | yes | yes | yes | yes |

All ten HTTP × database combinations are supported. Views can be added to any
of them (`none`, `ejs`, `eta`, `twig`, `dot`, `jsx`), RBAC uses `--auth
session`, and npm/pnpm/yarn/bun remain package-manager choices. Seeded presets:

| Profile | HTTP | Database | Auth | Views |
| --- | --- | --- | --- | --- |
| `fastify-sequelize` | Fastify 5 | Sequelize 6 | allow-all | none |
| `fastify-sequelize-rbac` | Fastify 5 | Sequelize 6 | session + RBAC | none |
| `fastify-sequelize-<engine>` | Fastify 5 | Sequelize 6 | allow-all | ejs, eta, twig, dot or jsx |
| `express-sequelize` | Express 5 | Sequelize 6 | allow-all | none (combine with `--views`) |
| `fastify-kysely` | Fastify 5 | Kysely 0.29 | allow-all | none (combine with `--views`) |
| `fastify-drizzle` | Fastify 5 | Drizzle 0.45 | allow-all | none (combine with `--views`) |
| `fastify-typeorm` | Fastify 5 | TypeORM 1.1 | allow-all | none (combine with `--views`) |
| `fastify-prisma` | Fastify 5 | Prisma 6.19 | allow-all | none (combine with `--views`) |

Prove a free combination locally:

```bash
node packages/wild-node-starter/index.mjs --name "Shop" --slug shop \
  --http express --db typeorm --views twig --auth session --dialect sqlite
```

The resulting project contains only the chosen HTTP adapter and database
adapter, plus the chosen view engine; CI verifies the four Express combinations
that have no preset, while the Fastify combinations are covered by the profile
jobs.

Database adapters: Sequelize covers all four dialects; Kysely covers SQLite,
Postgres and MySQL (MariaDB is rejected with a clear error until a driver
integration lands). Drizzle covers SQLite, Postgres and MySQL; TypeORM covers
SQLite, Postgres, MySQL and MariaDB; Prisma covers SQLite, Postgres, MySQL and
MariaDB (through the mysql provider). All adapters pass the shared conformance
suite.

## Security

The hardened baseline is documented in `docs/architecture/security.md` and
shared by both HTTP adapters:

- helmet headers (CSP enforced by default without inline allowances, HSTS in
  production, frame denial, nosniff, no-referrer, Permissions-Policy)
- CORS allowlist via `CORS_ORIGINS` (empty disables CORS)
- cross-origin guard on POST/PUT/PATCH/DELETE plus CSRF tokens: signed
  challenge before login, session-bound token afterwards, `Sec-Fetch-Site`
  rejection, `CSRF_SECRET` required in production
- global rate limit plus a tighter login limit (429 as problem+json)
- append-only audit trail (`audit_events`) for logins, failures, user creation,
  authorization denials and audit reads, with HMAC integrity hashes and a
  paginated admin API at `GET /api/v1/audit` (audit:read)
- RBAC management API: role/permission catalogs and user-role assignment
  across all five DB adapters, audited
- CI security workflow: production dependency audit (high/critical),
  CodeQL security-extended, gitleaks, Trivy misconfig/secret scan and an SPDX
  SBOM; `npm run ci` also runs the production audit
- configurable `TRUST_PROXY` and `REQUEST_TIMEOUT_MS`
- HttpOnly/SameSite=Lax session cookies, SHA-256 token hashes, argon2id

### Deployment with PM2

```bash
npm run build
pm2 start ecosystem.config.cjs --env production
# or: npm run pm2:start / npm run pm2:reload / npm run pm2:stop
```

`ecosystem.config.cjs` runs `dist/server.js` in cluster mode (instances from
`WEB_CONCURRENCY`, default 1), restarts on failure, caps memory at 512 MB and
gives the graceful shutdown 10 seconds. Set `PORT`, database variables and
`TRUST_PROXY` in the environment before starting. Docker Compose remains the
alternative.

## Authentication

`AUTH_MODE=allow-all` (default) keeps API-only projects unauthenticated and
warns loudly in production. `AUTH_MODE=session` enables cookie sessions with
argon2id hashes, roles and permissions. Seed the baseline and log in:

```bash
npm run db:seed
# dev admin: admin@example.com / admin-dev-password (never seeded in production)
curl -c cookies.txt -X POST http://127.0.0.1:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"admin-dev-password"}'
curl -b cookies.txt http://127.0.0.1:3000/api/v1/users
npm run user:create -- --email ops@example.com --password "long-password" --role admin
```

Details, permission catalog and CSRF notes: [docs/architecture/auth.md](docs/architecture/auth.md).

## Views (optional)

Choose a template engine at mount time with `--views` or a profile. The demo
site renders `/` and `/about` with `partials/header` and `partials/footer`:

| Engine | Templates | Notes |
| --- | --- | --- |
| `ejs` | `views/ejs` | EJS 7, `<%= %>` |
| `eta` | `views/eta` | Eta 4, `it` context |
| `twig` | `views/twig` | Twig 3 |
| `dot` | `views/dot` | doT, `{{=it.x}}` |
| `jsx` | `src/views/jsx` | Preact components, compiled by tsc |

Layout composition (header, body, footer) happens in the adapter for the
file engines, so the page templates stay small. `npm run views:check` renders
both pages and asserts header and footer are present; the CI view job mounts
every engine and runs it. Without views the page routes and the engine
dependencies are not mounted at all.

## Docker

```bash
docker compose up --build
```

The image is multi-stage (`node:26-bookworm-slim`, production dependencies
only, non-root user, healthcheck). Compose starts Postgres and runs migrations
before the server.

## Agentic layer (optional)

The instruction layer of [wild-agentic-starter](https://github.com/WildDevs/wild-agentic-starter)
(AGENTS.md, `docs/rules`, `docs/ai`, tool bridges) can be vendored into the
project:

```bash
node scripts/add-agent-kit.mjs --source ../wild-agentic-starter
node scripts/add-agent-kit.mjs --check   # drift check against .agent-kit.json
```

Only the instruction layer is copied; the kit's forge CI and issue templates
stay out.

## Releases

Every release tag publishes one ZIP per profile plus `SHA256SUMS`, built by
`scripts/package-profiles.mjs`. Download, verify with `sha256sum -c` and run
`npm install`, `npm run db:migrate`, `npm run dev`. `npm` and `pnpm` are both
supported and tested in CI.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | watch mode with tsx |
| `npm run build` | compile to `dist/` |
| `npm run start` | run the compiled server |
| `npm run lint` | ESLint, type-aware |
| `npm run typecheck` | tsc without emit |
| `npm run test` | Vitest test suite |
| `npm run test:coverage` | tests with coverage gate |
| `npm run test:dialect` | dialect conformance against `DATABASE_URL` |
| `npm run openapi` | regenerate `docs/openapi.json` |
| `npm run openapi:check` | fail when the OpenAPI document drifted |
| `npm run db:migrate` | apply migrations |
| `npm run db:seed` | apply seeders |
| `npm run user:create` | create a login with a role |
| `npm run ci` | lint, typecheck, test, build |

## Architecture

```
src/core/       ports, config, errors, logging, auth contract
src/features/   users, auth (services, routes, repository ports)
src/adapters/   fastify, sequelize, argon2, session auth
src/compose.ts  the only module that wires adapters
```

Rules: features never import Fastify or Sequelize; adapters implement ports;
migrations stay dialect-portable; UUIDv7 keys are generated in the service
layer. See [docs/architecture/composition.md](docs/architecture/composition.md).

## License

MIT. Wild Devs project, see LICENSE.
