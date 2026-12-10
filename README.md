# Wild Node Starter

Enterprise-grade Node.js starter: TypeScript strict, Fastify 5, Sequelize 6
with SQLite, Postgres, MySQL and MariaDB, ports and adapters, problem+json,
structured logging, OpenAPI, tests and CI.

Work in progress. The v1.0.0 scope and the composition model are defined in
[docs/plan.md](docs/plan.md); decisions live in [docs/adr/](docs/adr/).

## Quick start

```bash
npm ci
npm run db:migrate
npm run dev
```

The API listens on `http://127.0.0.1:3000`. `GET /healthz` reports liveness,
`GET /readyz` reports database readiness.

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
