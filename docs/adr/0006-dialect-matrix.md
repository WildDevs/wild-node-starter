# 6. Database dialect matrix

Status: accepted
Date: 2026-12-10

## Context

The starter must run on SQLite for local development and tests, Postgres for
production, and MySQL/MariaDB for environments that standardize on them.

## Decision

One configuration value selects the dialect. SQLite is dev/test only;
Postgres is the default production target; MySQL and MariaDB connect through
the mysql2 driver. Migration and seed rules: no dialect-specific SQL strings,
JSON through the ORM abstraction, UTC timestamps, no database enums (strings
plus application-level checks), no collation assumptions.

## Consequences

- CI runs the conformance suite against all four dialects (service containers
  for the server dialects, local testcontainers for developers).
- Dialect-specific optimizations are not part of the template; they belong to
  the adopting project.
- A dialect combination without a green conformance run is not supported.
