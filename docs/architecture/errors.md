# Error catalogue

The API reports every error as RFC 9457 `application/problem+json`. The
`code` member carries the stable machine-readable value; clients branch on
`code`, never on `detail` text.

| Code | Status | Meaning |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | Request body, query or params failed schema validation |
| `UNAUTHORIZED` | 401 | Missing or invalid credentials |
| `FORBIDDEN` | 403 | Authenticated principal lacks the permission |
| `NOT_FOUND` | 404 | Resource or route does not exist |
| `CONFLICT` | 409 | Request conflicts with current state (for example duplicate email) |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL` | 500 | Unexpected server error; details stay in the logs |

Example:

```json
{
  "type": "urn:wild:problem:conflict",
  "title": "Conflict",
  "status": 409,
  "code": "CONFLICT",
  "detail": "A user with email \"dup@example.com\" already exists.",
  "instance": "/api/v1/users",
  "requestId": "019a2f4c-..."
}
```
