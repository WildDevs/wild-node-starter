# wild-node-starter

Scaffolds a project from [Wild Node Starter](https://github.com/WildDevs/wild-node-starter):
TypeScript 6, Fastify 5, Sequelize 6, ports and adapters, optional cookie
sessions with RBAC.

## Usage

```bash
npx wild-node-starter my-app
# or fully non-interactive
npx wild-node-starter --name "My App" --slug my-app --profile fastify-sequelize
```

The CLI clones the template (or uses `--source <dir>` for a local checkout),
copies the project, rebrands it with `scripts/mount.mjs`, initializes a fresh
git history and installs dependencies.

Options: `--name`, `--slug`, `--profile`, `--dialect`, `--port`, `--pm`,
`--source`, `--target`, `--no-install`, `--help`.

## Local testing

```bash
node packages/wild-node-starter/index.mjs \
  --name "CLI Test" --slug cli-test --profile fastify-sequelize \
  --source . --target /tmp/cli-test --no-install
```

## Publishing

The package is not published yet. Maintainers: bump the version here, run the
repository gate, then `npm publish --access public` from this directory.
