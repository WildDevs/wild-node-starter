# Composition model

The starter is a core plus adapters. `src/compose.ts` wires one adapter per
port; everything else talks to interfaces.

## Layering inside a feature (Controller, Service, Repository)

The starter follows a layered pattern inside a ports-and-adapters
architecture. It is not classic MVC: there is no view-model and no Active
Record model in the web layer.

- Controller: `src/features/<feature>/routes.ts`. Thin HTTP handler; the
  adapter validates the request against the route schema, the handler runs
  the auth guard and calls the service. No business logic, no persistence.
- Service: `src/features/<feature>/service.ts`. Business rules, id
  generation (UUIDv7) and normalization. Persistence-blind.
- Repository: the port interface lives next to the feature
  (`<feature>.repository.ts`), the implementation under
  `src/adapters/db/<orm>/repositories`. Features depend on the interface.
- Model: ORM models exist only under `src/adapters/db/<orm>/models`. The rest
  of the application sees plain records (for example `UserRecord`).
- View: optional HTML rendering through the `ViewPort`; JSON APIs have none.

Dependency rule: features import core ports and their own types, never
Fastify or Sequelize. That keeps controllers testable without HTTP and
services testable without a database.

## Ports

- `HttpPort`: `start`, `stop`, `inject`, route registration with plain JSON
  Schema. Implemented by `src/adapters/http/fastify`.
- `DatabasePort`: `connect`, `close`, `migrate`, `seed`, `ping`,
  `transaction`. Implemented by `src/adapters/db/sequelize`.
- `AuthPort`: `authenticate`, `authorize`. Default implementation is
  allow-all; the RBAC pack replaces it.
- `ViewPort`: `render(template, data)` returns HTML. Implemented by one of
  `src/adapters/view/{ejs,eta,twig,dot,jsx}`; `src/adapters/view/active.ts`
  is the seam the mount script rewrites.
- Feature repository ports (for example `UsersRepository`) are defined next
  to their feature and implemented under `src/adapters/db/<orm>/repositories`.

## Rules

1. Only `src/adapters/**` and `src/compose.ts` may import Fastify or
   Sequelize. Features import core ports and their own types only.
2. Adapters must pass the shared conformance suites
   (`tests/conformance`): every `DatabasePort` implementation runs
   `tests/conformance/database.ts` unchanged, HTTP adapters run the route
   integration tests through the composition seam.
3. A profile (`profiles/*.json`) is the supported combination; profiles are
   validated by the CI matrix, not by documentation claims.
4. The mount script rewrites `src/adapters/view/active.ts`, prunes unused
   adapter folders, view engines and package.json dependencies. Manual
   assembly follows the same steps.
