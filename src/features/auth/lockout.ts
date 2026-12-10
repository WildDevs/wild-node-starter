import type { AuditService } from '../audit/service.js';

/**
 * Account lockout derived from the append-only audit trail. It is shared by
 * all workers and survives restarts because failures and the last successful
 * login are persisted; no extra table is required.
 */

export interface LoginLockoutOptions {
  readonly maxFailures: number;
  readonly windowMs: number;
}

export const DEFAULT_LOGIN_LOCKOUT: LoginLockoutOptions = {
  maxFailures: 5,
  windowMs: 15 * 60_000,
};

export async function isLockedOut(
  audit: Pick<AuditService, 'query'>,
  email: string,
  ip: string,
  options: LoginLockoutOptions = DEFAULT_LOGIN_LOCKOUT,
  now: Date = new Date(),
): Promise<boolean> {
  const since = new Date(now.getTime() - options.windowMs);
  const success = await audit.query({
    action: 'auth.login',
    outcome: 'success',
    targetType: 'email',
    targetId: email,
    ip,
    from: since,
    limit: 1,
    offset: 0,
  });
  const from = success.rows[0]?.occurredAt ?? since;
  const failures = await audit.query({
    action: 'auth.login',
    outcome: 'failure',
    targetType: 'email',
    targetId: email,
    ip,
    from,
    limit: 1,
    offset: 0,
  });
  return failures.total >= options.maxFailures;
}
