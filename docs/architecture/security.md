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

Content-Security-Policy is configurable through `CSP_MODE`:

- `report-only` (default): the policy is sent as
  `Content-Security-Policy-Report-Only`; nothing is blocked while you verify
  pages.
- `enforce`: the policy is enforced. The demo views only need `'self'` plus
  inline style attributes, which the policy allows explicitly.
- `off`: no CSP header.

Directives: `default-src`, `base-uri`, `connect-src`, `font-src`,
`form-action`, `frame-ancestors`, `img-src`, `object-src`, `script-src`,
`script-src-attr`, `style-src`, and `upgrade-insecure-requests` in production.

HSTS is emitted only when `NODE_ENV=production` (6 months, includeSubDomains,
no preload).

## CORS

`CORS_ORIGINS` is a comma-separated allowlist. An empty list disables CORS
entirely (same-origin only). With an allowlist, credentials are allowed, the
methods are GET/POST/PUT/PATCH/DELETE/OPTIONS and the allowed headers are
`content-type` and `authorization`. Preflight responses are cached for ten
minutes.

## Cross-origin write guard

Every unsafe method (POST, PUT, PATCH, DELETE) with an `Origin` or `Referer`
header must match either the request host or an entry in `CORS_ORIGINS`.
Mismatches get `403 application/problem+json` before validation or business
logic. Requests without either header (CLI clients, server-to-server) are
allowed; browsers always send `Origin` for unsafe methods. This blocks CSRF
and login CSRF without a token round-trip; combine it with `SameSite=Lax`
session cookies (already the default) and do not expose the API with
`AUTH_MODE=allow-all` in production.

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
- `CSP_MODE=enforce` after checking the report-only output.
- `TRUST_PROXY` set to the actual proxy topology.
- Durable rate-limit store if you run multiple instances (replace the in-memory
  store; the interface is adapter-local today).
- TLS terminates in the proxy; HSTS is sent by the app in production.
