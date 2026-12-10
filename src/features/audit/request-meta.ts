import type { HttpRequest } from '../../core/ports/http.js';
import type { AuditEventInput } from '../../core/ports/audit.js';

/**
 * Request metadata attached to audit events. Kept in one place so every
 * feature records the same correlation fields.
 */
export function requestAuditMeta(
  request: HttpRequest,
): Pick<AuditEventInput, 'requestId' | 'ip' | 'userAgent'> {
  const userAgent = request.headers['user-agent'];
  return {
    requestId: request.requestId,
    ip: request.ip,
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 255) : null,
  };
}
