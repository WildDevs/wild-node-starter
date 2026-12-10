# 5. RBAC as an opt-in feature pack

Status: accepted
Date: 2026-12-10

## Context

The series targets enterprise projects where authentication and RBAC are
expected, but a starter that ships a mandatory user/session system is harder
to adopt for APIs that authenticate elsewhere (gateway, service mesh, tokens
issued by another system). The project owner decided the setup default is "no
RBAC".

## Decision

The core knows only `Principal` and `AuthPort`. The default implementation is
an allow-all adapter that logs a loud warning in production. The RBAC feature
pack (argon2, sessions, users, roles, permissions, `requirePermission`) is
opt-in via the setup prompt (default N) or the profile
`fastify-sequelize-rbac`.

## Consequences

- Projects without RBAC run immediately and stay upgradeable: adding the pack
  is a documented, mechanical step.
- Allow-all in production is possible but visibly warned; documentation
  states it is not for real deployments.
- The RBAC pack owns its tables and migrations; core migrations never depend
  on it.
