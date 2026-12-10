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
- RBAC management: role CRUD, assign/revoke, dedicated `audit:read`
  permission, admin-only routes, audit events for every change, persisted in
  all five DB adapters.
- Auth completion (core): session listing and revoke-all, expired-session
  cleanup, password policy for operator-created accounts, audit-backed login
  lockout per email and source IP.
- Observability: structured access logs for both HTTP adapters, protected
  Prometheus endpoint and adapter-independent HTTP request/duration metrics.
- Free stack composition: `--http` and `--db` build any of the ten HTTP × DB
  combinations; views, RBAC, dialect and package manager stay independent.
  Presets remain CI fixtures and release artifacts.
- Append-only audit trail with HMAC integrity hashes, events for login
  success/failure, logout, user creation, authorization denials and audit
  reads; admin read API; storage in all five DB adapters.
- PM2 ecosystem (cluster, memory cap, graceful shutdown) and CI smoke.
- CI security workflow: production dependency audit, CodeQL
  (security-extended), gitleaks, Trivy misconfig/secret scan, SPDX SBOM.

## Next: P0

- Auth completion: password reset, email verification, MFA (TOTP/WebAuthn),
  API keys/service auth, breach check.
- Audit hardening: transactional outbox semantics for audit writes, hash
  chaining with a verify job, retention policy and SIEM shipping profile.
- Supply chain: pin GitHub Actions by SHA, signed releases/provenance,
  container image scan in CI, dependency review.

## Next: P1

- Observability: OpenTelemetry traces, error reporting, dashboards and alert
  rules (metrics, access logs and the protected endpoint are done).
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
