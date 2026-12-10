# Roadmap

Working document for the enterprise hardening of wild-node-starter. No
feature generator and no Kubernetes/Helm by decision: Docker stays an option,
production runs natively under PM2.

## Done

- Core + ports/adapters architecture, five DB adapters, two HTTP adapters,
  view engines, setup wizard, CLI, profiles, CI dialect matrix, releases.
- Security baseline: helmet headers, enforced strict CSP (no inline styles or
  scripts), CORS allowlist, CSRF (signed challenge + session-bound token +
  Sec-Fetch-Site), rate limits, trust proxy, request timeouts.
- Append-only audit trail with HMAC integrity hashes, events for login
  success/failure, logout, user creation, authorization denials and audit
  reads; admin read API; storage in all five DB adapters.
- PM2 ecosystem (cluster, memory cap, graceful shutdown) and CI smoke.
- CI security workflow: production dependency audit, CodeQL
  (security-extended), gitleaks, Trivy misconfig/secret scan, SPDX SBOM.

## Next: P0

- RBAC management: roles CRUD, assign/revoke, dedicated `audit:read`
  permission, admin-only routes, audit events for every change.
- Auth completion: password reset, email verification, MFA (TOTP/WebAuthn),
  API keys/service auth, session listing and revoke-all, expired-session
  cleanup, account lockout/backoff, password policy and breach check.
- Audit hardening: transactional outbox semantics for audit writes, hash
  chaining with a verify job, retention policy and SIEM shipping profile.
- Supply chain: pin GitHub Actions by SHA, signed releases/provenance,
  container image scan in CI, dependency review.

## Next: P1

- Observability: OpenTelemetry traces, Prometheus metrics, access logs for
  both adapters, error reporting, dashboards and alert rules.
- Data: soft delete, GDPR export/delete, optimistic locking, cursor
  pagination, down migrations, production-safe seeding, backup/restore
  runbook, retention jobs.
- Reliability: shared rate-limit store (Redis), outbox/queue, idempotency
  keys, retries/timeouts/circuit breaker for external calls.
- Deployment: production compose profile, zero-downtime migration notes,
  secrets management, PM2 multi-instance checklist.

## Next: P2

- Admin UI, i18n/accessibility, email templates, uploads with AV scan,
  signed webhooks.
- Contract tests, mutation testing, k6 load tests, browser E2E,
  testcontainers, chaos/failure injection.
- Automated versioning/changesets, published `create-wild-node`, documented
  upgrade path for adopted projects.
- Free CLI combination of HTTP adapter and DB adapter (`--http` + `--db`)
  with a matrix CI cell per combination; profiles remain presets.
