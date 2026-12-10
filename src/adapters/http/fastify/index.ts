import Fastify, { type FastifyError, type FastifySchema } from 'fastify';
import { uuidv7 } from 'uuidv7';

import { AppError, toProblemDetails, toProblemFromUnknown } from '../../../core/errors.js';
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
  const app = Fastify({
    loggerInstance: options.logger,
    genReqId: () => uuidv7(),
    bodyLimit: 1024 * 1024,
  });

  for (const route of options.routes) {
    const schema = route.schema as FastifySchema | undefined;
    app.route({
      method: route.method,
      url: route.path,
      ...(schema === undefined ? {} : { schema }),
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

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const requestId = String(request.id);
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
