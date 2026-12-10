# Wild Node Starter

Enterprise-grade Node.js starter: TypeScript strict, Fastify 5, Sequelize 6
with SQLite, Postgres, MySQL and MariaDB, ports and adapters, problem+json,
structured logging, OpenAPI, tests and CI.

Work in progress. The v1.0.0 scope and the composition model are defined in
[docs/plan.md](docs/plan.md); decisions live in [docs/adr/](docs/adr/).

## Quick start

```bash
# Clone, then mount a profile (rebrands the kit and writes .env)
git clone <your-fork-url> my-app
cd my-app
./scripts/setup.sh --name "My App" --slug my-app --profile fastify-sequelize

npm install
npm run db:migrate
npm run dev
```

Without flags, `./scripts/setup.sh` asks for the values. Profiles live in
`profiles/*.json`; `fastify-sequelize` is the v1 default. The RBAC profile
arrives with the RBAC feature pack (P3).

The API listens on `http://127.0.0.1:3000`. `GET /healthz` reports liveness,
`GET /readyz` reports database readiness.

## Profiles

| Profile | Status |
| --- | --- |
| `fastify-sequelize` | supported (CI) |
| `fastify-sequelize-rbac` | planned (P3) |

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
| `npm run db:migrate` | apply migrations |
| `npm run db:seed` | apply seeders |
| `npm run ci` | lint, typecheck, test, build |

## License

MIT. Wild Devs project, see LICENSE.
