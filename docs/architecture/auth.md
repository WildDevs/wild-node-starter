# Authentication and authorization

Two auth modes exist, selected through `AUTH_MODE` in the app config:

- `allow-all` (default): an adapter returns an anonymous principal and grants
  every permission. Convenient for API-only projects. The adapter logs a loud
  warning when it runs in production.
- `session`: cookie sessions with argon2id password hashes, roles and
  permissions. `npm run db:seed` installs the baseline catalog and, outside
  production, a development admin (`admin@example.com` / `admin-dev-password`).

## Session model

Login verifies the password, creates a random 256-bit token, stores only its
SHA-256 hash in `sessions` and returns the token in an `HttpOnly`,
`SameSite=Lax` cookie (`Secure` in production, `SESSION_TTL_HOURS` lifetime).
Every request resolves the cookie to a principal by joining user roles and
permissions. Logout deletes the session row; expired sessions are deleted
lazily on access.

Passwords use argon2id with OWASP parameters (64 MiB, t=3, p=4). Unknown
emails still run a dummy verification so response timing does not reveal which
accounts exist.

## Permissions

The permission catalog lives in data, not code:

| Code | Meaning |
| --- | --- |
| `users:read` | list and read users |
| `users:write` | create users |
| `roles:manage` | manage roles and permissions |

Roles aggregate permissions (`role_permissions`); users receive roles
(`user_roles`). Route guards call `requirePrincipal(auth, request, '<code>')`,
which throws 401 without a session and 403 without the permission.

## Operational notes

- Create logins with `npm run user:create -- --email … --password … --role admin`.
- Rotate sessions by deleting rows in `sessions`; lowering `SESSION_TTL_HOURS`
  affects new sessions only.
- The service-managed demo admin is never seeded in production
  (`context.environment`), and the seeder refuses to create duplicate emails.
- Cookies are not CSRF tokens: state-changing endpoints rely on JSON bodies and
  `SameSite=Lax`. Add an explicit token strategy before serving browser forms
  from third-party contexts.
