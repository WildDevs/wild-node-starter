import Fastify, { type FastifyError, type FastifySchema } from 'fastify';
import cors from '@fastify/cors';
import helmet, { type FastifyHelmetOptions } from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { uuidv7 } from 'uuidv7';

import { AppError, toProblemDetails, toProblemFromUnknown } from '../../../core/errors.js';
import {
  PERMISSIONS_POLICY,
  contentSecurityPolicy,
  crossOriginRejected,
} from '../../../core/security.js';
import { csrfRejected } from '../../../core/csrf.js';
import type {
  HttpRequest,
  HttpServer,
  HttpServerOptions,
  InjectOptions,
  InjectResult,
  RouteDefinition,
} from '../../../core/ports/http.js';

/**
 * Fastify implementation of the HTTP port. Everything Fastify-specific lives
 * here: route registration, validation, serialization and error rendering.
 */

interface RawRequest {
  readonly method: string;
  readonly url: string;
  readonly params: unknown;
  readonly query: unknown;
  readonly body: unknown;
  readonly headers: unknown;
  readonly ip: string;
  readonly id: string;
}

function toHttpRequest(request: RawRequest, route: RouteDefinition): HttpRequest {
  return {
    method: route.method,
    path: route.path,
    params: (request.params ?? {}) as Readonly<Record<string, string>>,
    query: (request.query ?? {}) as Readonly<Record<string, unknown>>,
    body: request.body,
    headers: (request.headers ?? {}) as Readonly<Record<string, string | string[] | undefined>>,
    ip: request.ip,
    requestId: request.id,
  };
}

export function createHttpServer(options: HttpServerOptions): HttpServer {
  const security = options.security;
  const app = Fastify({
    loggerInstance: options.logger,
    genReqId: () => uuidv7(),
    bodyLimit: 1024 * 1024,
    trustProxy: typeof security.trustProxy === 'number' ? security.trustProxy > 0 : security.trustProxy,
    requestTimeout: security.requestTimeoutMs,
    connectionTimeout: security.requestTimeoutMs,
  });

  const helmetOptions: FastifyHelmetOptions = {
    contentSecurityPolicy:
      security.cspMode === 'off'
        ? false
        : {
            directives: contentSecurityPolicy(security.production),
            reportOnly: security.cspMode === 'report-only',
          },
    hsts: security.production
      ? { maxAge: 15552000, includeSubDomains: true, preload: false }
      : false,
    xFrameOptions: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
  };
  void app.register(helmet, helmetOptions);

  if (security.corsOrigins.length > 0) {
    void app.register(cors, {
      origin: [...security.corsOrigins],
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['content-type', 'authorization'],
      maxAge: 600,
    });
  }

  app.addHook('onSend', async (_request, reply, payload) => {
    void reply.header('permissions-policy', PERMISSIONS_POLICY);
    if (reply.statusCode === 429) void reply.type('application/problem+json');
    return payload;
  });

  app.addHook('onRequest', async (request, reply) => {
    const crossOrigin = crossOriginRejected(
      request.method,
      request.headers,
      security.corsOrigins,
    );
    const csrf = csrfRejected(
      request.method,
      request.headers,
      security.csrf.secret,
      security.csrf.required,
    );
    if (!crossOrigin && !csrf) return;
    const problem = toProblemDetails(
      AppError.forbidden(
        csrf ? 'CSRF validation failed.' : 'cross-origin request rejected.',
      ),
      {
        instance: request.url,
        requestId: String(request.id),
      },
    );
    await reply.code(403).type('application/problem+json').send(problem);
    return reply;
  });

  void app.register(async (instance) => {
    await instance.register(rateLimit, {
      global: true,
      max: security.rateLimit.max,
      timeWindow: security.rateLimit.windowMs,
    });

    for (const route of options.routes) {
      const schema = route.schema as FastifySchema | undefined;
      instance.route({
      method: route.method,
      url: route.path,
      ...(schema === undefined ? {} : { schema }),
      ...(route.rateLimit === undefined
        ? {}
        : { config: { rateLimit: { max: route.rateLimit.max, timeWindow: route.rateLimit.windowMs } } }),
      handler: async (request, reply) => {
        const httpRequest = toHttpRequest({
          method: request.method,
          url: request.url,
          params: request.params,
          query: request.query,
          body: request.body,
          headers: request.headers,
          ip: request.ip,
          id: String(request.id),
        }, route);

        const result = await route.handler(httpRequest);
        reply.code(result.status);
        if (result.headers !== undefined) {
          for (const [name, value] of Object.entries(result.headers)) {
            void reply.header(name, value);
          }
        }
        return result.body === undefined ? undefined : result.body;
      },
    });
    }
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const requestId = String(request.id);
    if (error.statusCode === 429) {
      const limited = AppError.rateLimited();
      void reply
        .code(limited.status)
        .type('application/problem+json')
        .send(toProblemDetails(limited, { instance: request.url, requestId }));
      return;
    }
    if (error.validation !== undefined) {
      const validation = AppError.validation(error.message);
      void reply
        .code(validation.status)
        .type('application/problem+json')
        .send(toProblemDetails(validation, { instance: request.url, requestId }));
      return;
    }

    const { problem, internal } = toProblemFromUnknown(error, {
      instance: request.url,
      requestId,
    });
    if (internal) {
      options.logger.error({ err: error, requestId }, 'unhandled request error');
    }
    void reply.code(problem.status).type('application/problem+json').send(problem);
  });

  app.setNotFoundHandler((request, reply) => {
    const problem = toProblemDetails(AppError.notFound(), {
      instance: request.url,
      requestId: String(request.id),
    });
    void reply.code(problem.status).type('application/problem+json').send(problem);
  });

  return {
    get address(): string {
      return `http://${options.host}:${String(options.port)}`;
    },
    get native(): unknown {
      return app;
    },
    async start(): Promise<void> {
      await app.listen({ host: options.host, port: options.port });
    },
    async stop(): Promise<void> {
      // Fastify waits for open connections; drop idle keep-alive sockets so a
      // shutdown is bounded even when clients hold connections open.
      const closing = app.close();
      app.server.closeIdleConnections();
      await closing;
    },
    async inject(injectOptions: InjectOptions): Promise<InjectResult> {
      const response = await app.inject({
        method: injectOptions.method,
        url: injectOptions.url,
        ...(injectOptions.payload === undefined ? {} : { payload: injectOptions.payload as object }),
        ...(injectOptions.headers === undefined ? {} : { headers: injectOptions.headers }),
      });
      return {
        status: response.statusCode,
        headers: response.headers as unknown as Readonly<
          Record<string, string | string[] | undefined>
        >,
        body: response.body,
        json<T = unknown>(): T {
          return JSON.parse(response.body) as T;
        },
      };
    },
  };
}
