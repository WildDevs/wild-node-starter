# wild-node-starter

Scaffolds a project from [Wild Node Starter](https://github.com/WildDevs/wild-node-starter):
TypeScript 6, ports and adapters, free choice of Fastify or Express, five
database adapters (Sequelize, Kysely, Drizzle, TypeORM, Prisma), optional
views and optional cookie sessions with RBAC.

## Usage

```bash
npx wild-node-starter my-app
# or compose any supported stack explicitly
npx wild-node-starter --name "My App" --slug my-app --http express --db kysely --views ejs
# presets remain available
npx wild-node-starter --name "My App" --slug my-app --profile fastify-sequelize
```

The CLI clones the template (or uses `--source <dir>` for a local checkout),
copies the project, rebrands it with `scripts/mount.mjs`, initializes a fresh
git history and installs dependencies.

Options: `--name`, `--slug`, `--profile`, `--http`, `--db`, `--dialect`,
`--views`, `--auth`, `--port`, `--pm`, `--source`, `--target`, `--no-install`,
`--help`.

## Local testing

```bash
node packages/wild-node-starter/index.mjs \
  --name "CLI Test" --slug cli-test --profile fastify-sequelize \
  --source . --target /tmp/cli-test --no-install
```

## Publishing

The package is not published yet. Maintainers: bump the version here, run the
repository gate, then `npm publish --access public` from this directory.
