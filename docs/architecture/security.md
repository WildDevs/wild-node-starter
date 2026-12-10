# Security baseline

Both HTTP adapters enforce the same policy. Configuration lives in
`src/core/security.ts`; values come from the environment (see `.env.example`)
and are validated in `src/core/config/env.ts`.

## Headers

helmet (`@fastify/helmet`, `helmet`) sets the structural headers:
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`,
`Cross-Origin-Resource-Policy`, `Origin-Agent-Cluster`,
`X-DNS-Prefetch-Control`, `X-Download-Options`,
`X-Permitted-Cross-Domain-Policies`.

A `Permissions-Policy` header disables camera, microphone, geolocation,
payment, USB, sensors and interest cohorts. `X-Powered-By` is disabled (Express)
or never set (Fastify).

Content-Security-Policy is enforced by default (`CSP_MODE=enforce`). The policy
has no inline allowances:

- `script-src 'none'` and `script-src-attr 'none'` (the demo ships no
  JavaScript; adopters add their bundle and adjust the policy)
- `style-src 'self'`, `style-src-attr 'none'`
- `default-src 'self'`, `connect-src 'self'`, `img-src 'self' data:`,
  `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`
- `upgrade-insecure-requests` in production

`report-only` and `off` remain available for migrations. The demo views load a
linked stylesheet from `/assets/styles.css`; they contain no inline `<style>`
blocks, `style=` attributes or scripts, so the strict policy holds.

HSTS is emitted only when `NODE_ENV=production` (6 months, includeSubDomains,
no preload).

## CORS

`CORS_ORIGINS` is a comma-separated allowlist. An empty list disables CORS
entirely (same-origin only). With an allowlist, credentials are allowed, the
methods are GET/POST/PUT/PATCH/DELETE/OPTIONS and the allowed headers are
`content-type` and `authorization`. Preflight responses are cached for ten
minutes.

## Cross-origin guard and CSRF

Unsafe methods (POST, PUT, PATCH, DELETE) pass two independent checks:

1. Origin/Referer must match the request host or an entry in `CORS_ORIGINS`.
   Requests without either header (CLI clients, server-to-server) are allowed.
2. CSRF tokens are mandatory when `AUTH_MODE=session`:
   - Before login, `GET /api/v1/auth/csrf` returns a random token and stores
     its HMAC signature in an HttpOnly cookie. Unsafe requests must echo the
     token in `x-csrf-token`; this signed double-submit challenge protects the
     login endpoint itself.
   - After login, the required header is an HMAC of the opaque session token
     bound to the session cookie (session-bound synchronizer token). It changes
     per session and cannot be forged without `CSRF_SECRET`; `/auth/me` and the
     login response return it as `csrfToken` and `x-csrf-token`.
   - `Sec-Fetch-Site: cross-site` is rejected before token verification.

`CSRF_SECRET` (>= 32 characters) signs the tokens. A random per-process secret
is generated in development and test; production with session auth refuses to
start without an explicit secret. Share the same secret across PM2 instances so
session-bound tokens validate on every worker. Token comparison is
constant-time, and the CSRF cookie is HttpOnly with `SameSite=Lax`; browsers
never need to read it because the token is delivered in the response body.

## Audit trail

Security- and data-relevant actions append to `audit_events`; there is no
update or delete path in the application. Each row stores actor, actor type,
action, target, outcome, reason, request id, IP, user agent and JSON metadata,
plus an `integrity_hash`: HMAC-SHA256 over the canonical event payload keyed
with `AUDIT_SECRET` (falls back to `CSRF_SECRET`). A modified row no longer
matches its hash; ordering/tamper-evidence across deletions requires shipping
the events to an append-only sink, which the JSON log stream supports.

Current events: `auth.login` (success and failure), `auth.logout`,
`user.created`, `authz.denied` and `audit.read`. Audit reads stay outside the
returned page so the response cannot include itself. The read API is
`GET /api/v1/audit` with filters (`action`, `actorId`, `targetType`,
`targetId`, `outcome`, `from`, `to`) and pagination; it requires
`roles:manage` until the dedicated `audit:read` permission arrives with RBAC
management.

Audit writes are awaited but fail open: a repository error is logged and the
business action continues. Alert on `failed to append audit event`. Events
cover the audit store; transactional outbox semantics and hash chaining are
the next hardening steps.

## Rate limits and timeouts

A global in-memory limit applies per client IP (`RATE_LIMIT_MAX` per
`RATE_LIMIT_WINDOW_MS`, default 600 per minute). Sensitive routes declare a
tighter limit in the route definition; login uses `LOGIN_RATE_LIMIT_MAX` per
`LOGIN_RATE_LIMIT_WINDOW_MS` (default 10 per 15 minutes). Both adapters render
429 as `application/problem+json` with code `RATE_LIMITED`.

`REQUEST_TIMEOUT_MS` bounds request and connection timeouts (Fastify request
and connection timeout, Node `requestTimeout`/`headersTimeout` for Express).

## Reverse proxies

Set `TRUST_PROXY` when the app sits behind nginx, Traefik or a load balancer:
`true`, a hop count (`1`), or a trust category (`loopback`). Without it, the
client IP is the proxy and `Secure` cookie detection can be wrong. Fastify
treats a numeric value as "trust proxies" (boolean semantics); Express uses the
numeric hop count.

## Production checklist

- `NODE_ENV=production`, `AUTH_MODE=session`, strong admin passwords.
- `CSRF_SECRET` set to at least 32 random characters and identical across
  workers.
- `CSP_MODE=enforce` (the default) and no inline scripts/styles in your pages.
- `TRUST_PROXY` set to the actual proxy topology.
- Durable rate-limit store if you run multiple instances (replace the in-memory
  store; the interface is adapter-local today).
- TLS terminates in the proxy; HSTS is sent by the app in production.
