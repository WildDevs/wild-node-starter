# Wild Node Starter

<div align="center">

<img src="docs/assets/hero-node.svg" alt="Wild Node Starter banner" width="900">

<p><strong>One starter. Your stack.</strong></p>

<a href="https://github.com/WildDevs/wild-node-starter/actions/workflows/ci.yml"><img src="https://github.com/WildDevs/wild-node-starter/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
<a href="https://discord.wild-devs.net"><img src="https://img.shields.io/badge/Discord-join%20the%20community-5865F2?logo=discord&logoColor=white" alt="Discord"></a>

</div>

A production-minded Node.js and TypeScript starting point that you copy, own
and adapt. Pick Fastify or Express, one of five database layers, a view engine
if you need HTML, and optional RBAC. The scaffold keeps only the code for your
choice and leaves you with a small, typed application instead of a framework
dependency.

Built by [Wild Devs](https://wild-devs.net). Join the
[Discord](https://discord.wild-devs.net) for questions and feedback; new
contributors start with [CONTRIBUTING.md](CONTRIBUTING.md) and
[good first issues](https://github.com/WildDevs/wild-node-starter/issues?q=is%3Aopen+label%3A%22good+first+issue%22).

## Quick start

Node.js 24+ and npm are the only local requirements.

```bash
git clone https://github.com/WildDevs/wild-node-starter.git my-app
cd my-app
./scripts/setup.sh                 # choose HTTP, database, views, RBAC
npm install
npm run db:migrate
npm run dev
curl -s http://127.0.0.1:3000/healthz
```

The wizard explains every choice and recommends a default. On Windows, run
`./scripts/setup.ps1` instead. The mounted demo is available at
`http://127.0.0.1:3000/` when you select a view engine.

![The mounted Wild Node Starter demo page](docs/assets/demo-home.png)

_This is the actual mounted demo, not a mockup. Run the quick start and open
`/` to see the same page with your project name._

```text
HTTP:      Fastify 5 or Express 5
Database:  Sequelize, Kysely, Drizzle, TypeORM or Prisma
Dialects:  SQLite, Postgres, MySQL, MariaDB (adapter dependent)
Views:     EJS, Eta, Twig, doT, Preact/JSX or none
Auth:      allow-all or cookie sessions with RBAC
Deploy:    native PM2 or Docker
```

## What this is for

Most Node templates make one decision for you: a framework, an ORM, a project
layout, and a security posture. Wild Node Starter separates those decisions
through ports and adapters, then mounts exactly the combination you select.
The result is ordinary application code in your repository, with no runtime
dependency on this template and no hidden upgrade service.

It is useful when you want to:

- start a new API without spending the first week on structure, config,
  logging, errors, migrations, auth and tests
- keep the freedom to use Fastify with Prisma, Express with Kysely, or any
  other combination from the supported matrix
- begin with a security baseline instead of adding helmet, CSRF, rate limits,
  session hashing and audit logging after the first incident
- show new developers one clear path from route to service to repository
- deploy natively under PM2 without giving up Docker as an option
- own the code completely, with no generator, no Kubernetes and no framework
  lock-in

It is not a low-code builder, an admin UI generator, or a microservice
platform. It is a deliberate starting point that stays small enough to read.

## What you get

- Strict TypeScript, native ESM and Node 24+.
- Two HTTP adapters behind one typed port: Fastify and Express.
- Five database adapters behind one `DatabasePort`: Sequelize, Kysely,
  Drizzle, TypeORM and Prisma.
- Portable migrations, seeders and a shared database conformance suite.
- Optional cookie sessions with argon2id hashes, server-side sessions, roles,
  permissions, RBAC management endpoints, audit trail and login lockout.
- A security baseline with helmet headers, enforced CSP, CORS allowlist, CSRF,
  rate limits, request timeouts and problem+json errors.
- Optional server-rendered pages with five view engines, or no view layer at
  all.
- Structured logs, request ids and a protected Prometheus endpoint with HTTP
  request metrics.
- Health and readiness endpoints, graceful shutdown, PM2 ecosystem file and a
  multi-stage Docker image.
- GitHub Actions for quality, every adapter profile, both HTTP adapters,
  dialect containers, view engines, PM2, security scans, SBOM and releases.
- ADRs, architecture notes and a setup wizard that explains its choices.

## Agent-ready

The codebase is deliberately legible to coding agents: typed ports, one
composition root, ADRs and no hidden generated layer. If you use Claude Code,
Codex, Cursor, Copilot or a similar tool, vendor the optional instruction layer
from [wild-agentic-starter](https://github.com/WildDevs/wild-agentic-starter):

```bash
node scripts/add-agent-kit.mjs --source ../wild-agentic-starter
node scripts/add-agent-kit.mjs --check   # detect drift against .agent-kit.json
```

It adds `AGENTS.md`, `docs/rules`, `docs/ai` and the tool bridges. Only the
instruction layer is copied; the kit's forge CI and issue templates stay out.

## Requirements

- Node.js 24 or newer
- npm, pnpm, yarn or bun
- Optional: Docker for container deployments and PostgreSQL/MySQL containers
- Optional: PM2 for native production deployment

## Ways to start

The quick start above is the five-line path. These variants skip the wizard or
fit a multi-project workflow.

### 1. Explicit stack, no questions

```bash
./scripts/setup.sh --name "My App" --slug my-app \
  --http express --db kysely --views ejs --auth session --dialect sqlite
```

The mounted project contains only Express, Kysely and EJS. Removed adapters,
their dependencies and their adapter-specific tests are pruned; the code that
remains still passes typecheck, lint and the test suite.

### 2. A tested preset

Profiles are CI fixtures for common choices:

```bash
./scripts/setup.sh --name "My App" --slug my-app --profile fastify-sequelize-rbac
```

### 3. Scaffold several projects from a checkout (preview)

The CLI is usable from a template checkout today and is not published on npm
yet:

```bash
node packages/wild-node-starter/index.mjs \
  --name "Shop" --slug shop \
  --http express --db typeorm --views jsx --auth session \
  --source . --target ../shop
```

It copies the template, runs the same mount step, initializes a fresh git
history and installs dependencies with the selected package manager. Add
`--no-install` to inspect the project first.

## Choose your stack

All ten HTTP and database combinations are supported:

| | Sequelize | Kysely | Drizzle | TypeORM | Prisma |
| --- | --- | --- | --- | --- | --- |
| Fastify 5 | yes | yes | yes | yes | yes |
| Express 5 | yes | yes | yes | yes | yes |

Database dialect support:

| Adapter | SQLite | Postgres | MySQL | MariaDB |
| --- | --- | --- | --- | --- |
| Sequelize | yes | yes | yes | yes |
| Kysely | yes | yes | yes | no, driver gap |
| Drizzle | yes | yes | yes | no |
| TypeORM | yes | yes | yes | yes |
| Prisma | yes | yes | yes | yes (mysql provider) |

Views are independent of the HTTP and database choice: `none`, `ejs`, `eta`,
`twig`, `dot` or `jsx`. RBAC is enabled with `--auth session`; package manager
choice is independent as well.

### Presets

| Profile | HTTP | Database | Auth | Views |
| --- | --- | --- | --- | --- |
| `fastify-sequelize` | Fastify 5 | Sequelize 6 | allow-all | none |
| `fastify-sequelize-rbac` | Fastify 5 | Sequelize 6 | session + RBAC | none |
| `fastify-sequelize-ejs` | Fastify 5 | Sequelize 6 | allow-all | EJS |
| `fastify-sequelize-eta` | Fastify 5 | Sequelize 6 | allow-all | Eta |
| `fastify-sequelize-twig` | Fastify 5 | Sequelize 6 | allow-all | Twig |
| `fastify-sequelize-dot` | Fastify 5 | Sequelize 6 | allow-all | doT |
| `fastify-sequelize-jsx` | Fastify 5 | Sequelize 6 | allow-all | Preact/JSX |
| `express-sequelize` | Express 5 | Sequelize 6 | allow-all | none |
| `fastify-kysely` | Fastify 5 | Kysely 0.29 | allow-all | none |
| `fastify-drizzle` | Fastify 5 | Drizzle 0.45 | allow-all | none |
| `fastify-typeorm` | Fastify 5 | TypeORM 1.1 | allow-all | none |
| `fastify-prisma` | Fastify 5 | Prisma 6.19 | allow-all | none |

Profiles can be combined with `--views` and `--auth`; the free combination is
not limited by the preset. CI runs the five Fastify database profiles, the
Express/Sequelize profile, the four remaining Express database combinations,
every view engine and the dialect containers.

## Recipes

### REST API with Fastify and PostgreSQL

```bash
./scripts/setup.sh --name "Orders API" --slug orders-api \
  --http fastify --db drizzle --dialect postgres \
  --db-url "postgres://user:password@localhost:5432/orders" \
  --auth session

npm install
npm run db:migrate
npm run db:seed
npm run dev
```

You get health endpoints, problem+json errors, users, auth, RBAC and audit
routes, plus the migration and seeder commands. The database URL is written to
`.env`.

### Server-rendered site with Express and EJS

```bash
./scripts/setup.sh --name "Team Site" --slug team-site \
  --http express --db prisma --views ejs

npm install
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:3000/` for the demo page and `/about` for the second
page. The strict CSP works with the included stylesheet; inline scripts and
inline styles are intentionally blocked.

### Internal admin API with RBAC

```bash
./scripts/setup.sh --name "Admin API" --slug admin-api \
  --http fastify --db typeorm --auth session

npm install
npm run db:migrate
npm run db:seed
npm run dev
```

The development seed creates `admin@example.com` with the password
`admin-dev-password` only outside production. The admin role has
`users:read`, `users:write`, `roles:manage` and `audit:read`. Change the seed
password or create your own admin before using this anywhere real:

```bash
npm run user:create -- --email ops@example.com \
  --password "a-long-unique-passphrase-9" --role admin
```

### Custom combination with pnpm and JSX

```bash
node packages/wild-node-starter/index.mjs \
  --name "Dashboard" --slug dashboard \
  --http express --db prisma --views jsx --auth session \
  --dialect sqlite --pm pnpm --source . --target ../dashboard

cd ../dashboard
npm run db:migrate
npm run db:seed
npm run dev
```

### API smoke test

With `AUTH_MODE=allow-all` (the default when you do not pass `--auth session`):

```bash
curl -s http://127.0.0.1:3000/healthz
curl -s -X POST http://127.0.0.1:3000/api/v1/users \
  -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","name":"Ada Lovelace"}'
```

The second request returns `201` with a `Location` header, a UUIDv7 id and a
normalized email.

## Authentication and RBAC

`AUTH_MODE=allow-all` is the default for API-only projects. It warns loudly in
production. `AUTH_MODE=session` enables cookie sessions and RBAC.

Login uses a CSRF challenge:

```bash
npm run db:seed
CSRF=$(curl -s -c cookies.txt http://127.0.0.1:3000/api/v1/auth/csrf | jq -r .csrfToken)

curl -s -b cookies.txt -c cookies.txt -X POST \
  http://127.0.0.1:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -H "x-csrf-token: $CSRF" \
  -d '{"email":"admin@example.com","password":"admin-dev-password"}'

curl -s -b cookies.txt http://127.0.0.1:3000/api/v1/auth/me
curl -s -b cookies.txt http://127.0.0.1:3000/api/v1/users
```

If `jq` is not installed, copy `csrfToken` from the first response by hand.

Sessions are stored server-side; only a SHA-256 token hash is persisted. The
cookie is HttpOnly, SameSite=Lax and Secure in production. The API supports
login, logout, current principal, session listing and revoke-all, role CRUD and
user-role assignment. Five failed logins for the same email and source IP
within fifteen minutes return `429`; a successful login resets the counter.
Every relevant action is written to the append-only audit trail, readable at
`GET /api/v1/audit` with `audit:read`.

More detail: [docs/architecture/auth.md](docs/architecture/auth.md) and
[docs/architecture/security.md](docs/architecture/security.md).

## What it makes easier

| Problem | What is already here |
| --- | --- |
| Framework and ORM lock-in | Typed ports with interchangeable HTTP and database adapters |
| Adding security later | Helmet, strict CSP, CORS, CSRF, rate limits, timeouts, secure cookies |
| Repeating auth code | Sessions, argon2id, guards, permission catalog, RBAC API |
| Debugging authorization | Append-only audit events with HMAC integrity hashes |
| Repeating migration setup | Portable migrations and seeders for every adapter |
| Proving adapters still work | Shared conformance suite plus CI jobs against real databases |
| Inconsistent errors | `AppError` taxonomy and RFC 9457 problem+json |
| Ops gaps | Health/readiness, graceful shutdown, PM2 cluster config, Docker image |
| Observability gaps | Structured logs, request ids, access logs, protected metrics |
| "It works locally" | Type-aware lint, coverage gate, OpenAPI drift check, production audit |
| Not knowing where code goes | `core` ports, `features` use cases, `adapters` implementations |

## Security baseline

Both HTTP adapters enforce:

- helmet headers, HSTS in production, frame denial, nosniff, no-referrer and
  Permissions-Policy
- an enforced strict CSP without inline scripts or inline styles; report-only
  and off modes exist for migrations
- CORS allowlist from `CORS_ORIGINS`; an empty value disables CORS
- a cross-origin guard on unsafe methods plus CSRF: signed challenge before
  login, session-bound HMAC token afterwards, `Sec-Fetch-Site` rejection
- global and login-specific rate limits returned as problem+json
- server-side sessions with HttpOnly/SameSite=Lax cookies and hashed tokens
- argon2id password hashes, a password policy for operator-created accounts and
  audit-backed login lockout
- `TRUST_PROXY` and `REQUEST_TIMEOUT_MS` for deployments behind a proxy
- append-only audit events with HMAC integrity hashes
- a CI security workflow: production dependency audit, CodeQL, gitleaks, Trivy
  and an SPDX SBOM

`CSRF_SECRET` is required in production with session auth. `METRICS_TOKEN`
enables `GET /metrics`; without it the endpoint does not exist. See
[SECURITY.md](SECURITY.md) for reporting and
[docs/architecture/security.md](docs/architecture/security.md) for the full
model.

## Views

Choose an engine with `--views` or a profile. The demo renders `/` and `/about`
using a shared header and footer:

| Engine | Templates | Notes |
| --- | --- | --- |
| `ejs` | `views/ejs` | EJS 7, `<%= %>` |
| `eta` | `views/eta` | Eta 4, `it` context |
| `twig` | `views/twig` | Twig 3 |
| `dot` | `views/dot` | doT, `{{=it.x}}` |
| `jsx` | `src/views/jsx` | Preact components compiled by tsc |

`npm run views:check` renders both pages and checks the layout. Without views,
the page routes and engine dependencies are not mounted.

## Database workflow

```bash
npm run db:migrate          # apply migrations
npm run db:seed             # seed baseline data
npm run test:dialect        # dialect conformance against DATABASE_URL
```

Migrations and seeders are explicit commands; the server never changes the
schema on boot. SQLite works with zero setup. For Postgres, MySQL or MariaDB,
set `DATABASE_DIALECT` and `DATABASE_URL`, or pass `--dialect` and `--db-url` to
the wizard. Prisma's provider is rewritten during mount.

## Deployment

### Native PM2

```bash
npm run build
pm2 start ecosystem.config.cjs --env production
# or: npm run pm2:start / npm run pm2:reload / npm run pm2:stop
```

`ecosystem.config.cjs` runs `dist/server.js` in cluster mode, uses
`WEB_CONCURRENCY` for the instance count (default 1), caps memory at 512 MB and
allows ten seconds for graceful shutdown. Set `PORT`, database variables and
`TRUST_PROXY` in the environment.

### Docker

```bash
docker compose up --build
```

The multi-stage image uses `node:26-bookworm-slim`, production dependencies
only, a non-root user and a healthcheck. Compose starts PostgreSQL and applies
migrations before the server.

## Everyday commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | watch mode with tsx |
| `npm run build` | compile to `dist/` |
| `npm run start` | run the compiled server |
| `npm run lint` | type-aware ESLint |
| `npm run typecheck` | tsc without emit |
| `npm run test` | Vitest suite |
| `npm run test:coverage` | coverage gate |
| `npm run test:dialect` | dialect conformance against `DATABASE_URL` |
| `npm run views:check` | render and verify the demo pages |
| `npm run openapi` | regenerate `docs/openapi.json` |
| `npm run openapi:check` | fail when the OpenAPI document drifted |
| `npm run db:migrate` / `db:seed` | migrations and seeders |
| `npm run user:create` | create a login with a role |
| `npm run audit:prod` | production dependency audit |
| `npm run ci` | the full local gate |
| `npm run pm2:start` / `pm2:reload` / `pm2:stop` | native deployment |

`npm run ci` runs lint, typecheck, tests, OpenAPI drift, build and the
production dependency audit. CI adds adapter profile jobs, dialect containers,
all view engines, PM2 smoke and the security workflow.

## Project layout

```text
src/core/        ports, config, errors, logging, auth contract, security
src/features/    users, auth, RBAC, audit, pages, metrics
src/adapters/    http/{fastify,express}, db/{sequelize,kysely,drizzle,typeorm,prisma},
                 views, crypto, session auth
src/compose.ts   the only module that wires adapters
profiles/        tested presets used by CI and release artifacts
tests/           conformance, integration, unit and shared helpers
docs/            ADRs, architecture notes, plan, roadmap, OpenAPI document
```

Rules: features do not import Fastify, Express, Sequelize, Kysely, Drizzle,
TypeORM or Prisma; adapters implement ports; migrations stay dialect-portable;
UUIDv7 ids are generated in the service layer. More:
[docs/architecture/composition.md](docs/architecture/composition.md).

## Adoption and updates

This is a copied starting point, not a dependency. You own the generated code
and can change any part of it. There is no runtime link back to this repository
and no automatic upgrade path. When upstream changes matter, compare the
relevant files or commits and merge them manually. The ADRs and the changelog
are written to make those comparisons understandable.

For the optional coding-agent instruction layer, see
[Agent-ready](#agent-ready).

## Releases

Every `v*` tag builds one ZIP per profile plus `SHA256SUMS`. Download a ZIP,
verify it, then run `npm install`, `npm run db:migrate` and `npm run dev`.
`npm` and `pnpm` are tested in CI. Free combinations are created from a
checkout with the CLI or `setup.sh`; profiles remain the release presets.

## Documentation

- [docs/plan.md](docs/plan.md) for the product and composition model
- [docs/adr/](docs/adr/) for architecture decisions
- [docs/architecture/](docs/architecture/) for errors, composition, auth and security
- [docs/roadmap.md](docs/roadmap.md) for what is done and what comes next
- [CHANGELOG.md](CHANGELOG.md) for changes
- [CONTRIBUTING.md](CONTRIBUTING.md) for the local workflow and review gates
- [packages/wild-node-starter/README.md](packages/wild-node-starter/README.md) for the CLI

## Wild Starters

Part of the Wild Devs starter series. Each starter is independent, copyable and
owned by the project that uses it.

- [Wild Agentic Starter](https://github.com/WildDevs/wild-agentic-starter) - one ruleset that every coding agent reads.
- [Wild Node Starter](https://github.com/WildDevs/wild-node-starter) - a production-minded Node.js and TypeScript stack.
- [Wild Node MCP Starter](https://github.com/WildDevs/wild-node-mcp-starter) - a secure TypeScript MCP server.
- [Wild Python MCP Starter](https://github.com/WildDevs/wild-python-mcp-starter) - a secure Python MCP server.

## Community and contributing

Built by [Wild Devs](https://wild-devs.net). Join the
[Discord](https://discord.wild-devs.net) for questions, feedback and show and
tell. Contributions are welcome: read [CONTRIBUTING.md](CONTRIBUTING.md), then
look for [good first issues](https://github.com/WildDevs/wild-node-starter/issues?q=is%3Aopen+label%3A%22good+first+issue%22)
or open an issue with a concrete use case.

## License

MIT. Wild Devs project, see [LICENSE](LICENSE).
