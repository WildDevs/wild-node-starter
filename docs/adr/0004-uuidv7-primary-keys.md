# 4. UUIDv7 primary keys

Status: accepted
Date: 2026-12-10

## Context

Auto-increment IDs leak volume and are hard to generate client-side or across
shards. UUIDv4 is random and hurts index locality. SQLite, Postgres, MySQL
and MariaDB each type IDs differently.

## Decision

Use UUIDv7, generated in the application layer (uuidv7 package) before
insert. Column type is `DataTypes.UUID`; no database-side defaults. The
service layer owns ID generation, not the repository and not the database.

## Consequences

- Identical behavior on all four dialects; migrations stay portable.
- IDs are time-ordered, which keeps B-tree inserts local.
- Tests must not assume database-generated IDs.
- On SQLite the UUID is stored as text; indexes remain fine for the expected
  volumes of these templates.
