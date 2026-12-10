# Changelog

All notable changes to this project are documented in this file. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the
project versions with [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Repository scaffold: strict TypeScript, ESLint, Prettier, Vitest, CI script.
- Core layer: validated environment config, structured logging, problem+json
  error model, pagination helpers, ports for HTTP, database and auth.
- Fastify HTTP adapter and Sequelize database adapter (SQLite, Postgres,
  MySQL, MariaDB) with explicit migration registry and demo users module.
- Health endpoints `/healthz` and `/readyz`.
- Setup wizard (`scripts/setup.sh` plus `scripts/mount.mjs`): rebrands the
  kit, mounts a profile, writes `.env`, pins the package manager and offers a
  fresh git history.
- Plan and architecture decision records under `docs/`.
