# Security policy

## Supported versions

The latest release on the `main` branch (1.x) receives security fixes. Older
snapshots and mounted copies of the template are the responsibility of the
project that adopted them.

## Reporting a vulnerability

Do not open a public issue. Report privately through GitHub Security
Advisories:

1. Open the repository's Security tab.
2. Choose "Report a vulnerability".
3. Describe the impact, the affected version or commit, and a reproduction
   (request sequence, configuration, logs with secrets removed).

You will get an acknowledgement as soon as a maintainer sees the report, a
triage decision, and a coordinated disclosure date for confirmed issues. Please
leave time for a fix before publishing details.

## Scope

- Authentication and session handling (`AUTH_MODE=session`): cookie flags,
  token handling, password hashing, permission checks.
- SQL or command injection through request data.
- Secrets or credentials leaking into logs, responses or committed files.
- Dependency vulnerabilities that affect a supported profile.

Out of scope: misconfiguration of deployed copies (for example running
`AUTH_MODE=allow-all` in production, which logs a warning), missing rate
limiting in front of a deployment, and issues in third-party services.
