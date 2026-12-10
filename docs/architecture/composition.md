# Composition model

The starter is a core plus adapters. `src/compose.ts` wires one adapter per
port; everything else talks to interfaces.

## Ports

- `HttpPort`: `start`, `stop`, `inject`, route registration with plain JSON
  Schema. Implemented by `src/adapters/http/fastify`.
- `DatabasePort`: `connect`, `close`, `migrate`, `seed`, `ping`,
  `transaction`. Implemented by `src/adapters/db/sequelize`.
- `AuthPort`: `authenticate`, `authorize`. Default implementation is
  allow-all; the RBAC pack replaces it.
- Feature repository ports (for example `UsersRepository`) are defined next
  to their feature and implemented under `src/adapters/db/<orm>/repositories`.

## Rules

1. Only `src/adapters/**` and `src/compose.ts` may import Fastify or
   Sequelize. Features import core ports and their own types only.
2. Adapters must pass the shared conformance suite (`tests/conformance`).
3. A profile (`profiles/*.json`) is the supported combination; profiles are
   validated by the CI matrix, not by documentation claims.
4. The mount script rewrites `src/compose.ts`, prunes unused adapter folders
   and package.json dependencies. Manual assembly follows the same steps.
