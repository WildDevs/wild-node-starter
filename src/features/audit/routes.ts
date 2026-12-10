import { requirePrincipal, type AuthPort } from '../../core/auth.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import type { AuditOutcome } from '../../core/ports/audit.js';
import type { AuditService } from './service.js';

/**
 * Read-only audit API. There is intentionally no write, update or delete
 * endpoint: events are appended by the application only. Access requires the
 * dedicated audit:read permission.
 */

interface AuditQuery {
  readonly limit?: number;
  readonly offset?: number;
  readonly action?: string;
  readonly actorId?: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly outcome?: AuditOutcome;
  readonly from?: string;
  readonly to?: string;
}

const auditQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    offset: { type: 'integer', minimum: 0, default: 0 },
    action: { type: 'string', minLength: 1, maxLength: 64 },
    actorId: { type: 'string', minLength: 1, maxLength: 64 },
    targetType: { type: 'string', minLength: 1, maxLength: 64 },
    targetId: { type: 'string', minLength: 1, maxLength: 64 },
    outcome: { type: 'string', enum: ['success', 'failure', 'denied'] },
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
  },
} as const;

export function auditRoutes(deps: {
  readonly service: AuditService;
  readonly auth: AuthPort;
}): RouteDefinition[] {
  return [
    defineRoute<never>({
      method: 'GET',
      path: '/api/v1/audit',
      schema: { query: auditQuerySchema },
      handler: async (request) => {
        const principal = await requirePrincipal(deps.auth, request, 'audit:read');
        const query = request.query as AuditQuery;
        const requestedLimit = Number(query.limit ?? 20);
        const requestedOffset = Number(query.offset ?? 0);
        const limit =
          Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 100
            ? requestedLimit
            : 20;
        const offset = Number.isInteger(requestedOffset) && requestedOffset >= 0 ? requestedOffset : 0;
        const page = await deps.service.query({
          ...(query.action === undefined ? {} : { action: query.action }),
          ...(query.actorId === undefined ? {} : { actorId: query.actorId }),
          ...(query.targetType === undefined ? {} : { targetType: query.targetType }),
          ...(query.targetId === undefined ? {} : { targetId: query.targetId }),
          ...(query.outcome === undefined ? {} : { outcome: query.outcome }),
          ...(query.from === undefined ? {} : { from: new Date(query.from) }),
          ...(query.to === undefined ? {} : { to: new Date(query.to) }),
          limit,
          offset,
        });

        await deps.service.record({
          actorId: principal.id,
          actorType: 'user',
          action: 'audit.read',
          outcome: 'success',
          requestId: request.requestId,
          ip: request.ip,
          metadata: { filters: { ...query } },
        });

        return {
          status: 200,
          body: {
            data: page.rows.map((event) => ({
              ...event,
              occurredAt: event.occurredAt.toISOString(),
            })),
            meta: { limit, offset, total: page.total },
          },
        };
      },
    }),
  ];
}
