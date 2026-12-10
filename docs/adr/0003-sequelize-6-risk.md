# 3. Sequelize 6 with documented risk

Status: accepted
Date: 2026-12-10

## Context

Sequelize 6 receives security fixes only (last release 6.37.8, March 2026);
Sequelize 7 has been in alpha for years (7.0.0-alpha.48, February 2026) with a
thin maintainer team. The project owner wants Sequelize as the first ORM.

## Decision

Ship Sequelize 6.37.x as the first database adapter. Isolate it completely
behind `DatabasePort` and the per-feature repository interfaces; no Sequelize
type or import appears in `src/features/`. Document the risk in the adapter
README and revisit when 7.0 reaches stable or a security fix is missing for
more than 90 days.

## Consequences

- A later move to Sequelize 7 or to Kysely/Drizzle/TypeORM is an adapter
  change, not a rewrite of feature modules.
- Dependency upgrades of Sequelize are watched separately (Dependabot plus a
  monthly review).
- The migration toolchain is Umzug with an explicit registry, independent of
  the ORM version.
