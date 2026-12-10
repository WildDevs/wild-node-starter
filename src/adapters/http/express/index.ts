import { createServer, type Server } from 'node:http';

import AjvModule from 'ajv';
import addFormatsModule from 'ajv-formats';
import cors from 'cors';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { uuidv7 } from 'uuidv7';

import {
  AppError,
  toProblemDetails,
  toProblemFromUnknown,
} from '../../../core/errors.js';
import {
  PERMISSIONS_POLICY,
  contentSecurityPolicy,
  crossOriginRejected,
} from '../../../core/security.js';
import { csrfRejected } from '../../../core/csrf.js';
import type {
  HttpMethod,
  HttpRequest,
  HttpServer,
  HttpServerOptions,
  InjectOptions,
  InjectResult,
  RouteDefinition,
} from '../../../core/ports/http.js';

/**
 * Express 5 adapter. Validates body, query and params with AJV (coercion on,
 * formats registered), renders errors as application/problem+json and keeps
 * the same port contract as the Fastify adapter. `inject` talks to a private
 * ephemeral listener, so tests need no extra dependency.
 */

/**
 * AJV ships CJS typings that do not expose a construct signature under
 * NodeNext, so the adapter narrows it to the small surface it uses.
 */
interface AjvLike {
  compile(schema: object): ValidateFunction;
}

interface ValidateFunction {
  (data: unknown): boolean;
  errors?: ReadonlyArray<{ instancePath?: string; message?: string }> | null;
}

const AjvClass = AjvModule as unknown as new (options?: object) => AjvLike;
const addFormats = addFormatsModule as unknown as (ajv: AjvLike) => AjvLike;

interface CompiledRoute {
  readonly route: RouteDefinition;
  readonly validateBody: ValidateFunction | undefined;
  readonly validateQuery: ValidateFunction | undefined;
  readonly validateParams: ValidateFunction | undefined;
}

function compileValidator(ajv: AjvLike, schema: object | undefined): ValidateFunction | undefined {
  return schema === undefined ? undefined : ajv.compile(schema);
}

function formatErrors(validate: ValidateFunction): string {
  return (validate.errors ?? [])
    .map((error) => `${error.instancePath === '' ? '(root)' : error.instancePath} ${error.message ?? 'invalid'}`)
    .join('; ');
}

function toHttpRequest(request: Request, requestId: string): HttpRequest {
  return {
    method: request.method.toUpperCase() as HttpMethod,
    path: request.path,
    // Express types ParamsDictionary as string | string[], the port is string only.
    params: request.params as Readonly<Record<string, string>>,
    query: request.query,
    body: request.body,
    headers: request.headers,
    ip: request.ip ?? '',
    requestId,
  };
}

function isJsonParseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    (error as { type?: unknown }).type === 'entity.parse.failed'
  );
}

export function createExpressServer(options: HttpServerOptions): HttpServer {
  const security = options.security;
  const app: Express = express();
  const requestIdOf = (response: Response): string => String(response.locals['requestId'] ?? '');
  const rateLimitHandler = (request: Request, response: Response): void => {
    const problem = toProblemDetails(AppError.rateLimited(), {
      instance: request.path,
      requestId: requestIdOf(response),
    });
    response.status(429).type('application/problem+json').json(problem);
  };

  app.disable('x-powered-by');
  app.set('trust proxy', security.trustProxy);
  const helmetOptions: Parameters<typeof helmet>[0] = {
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
  app.use(helmet(helmetOptions));
  app.use((_request, response, next) => {
    response.setHeader('permissions-policy', PERMISSIONS_POLICY);
    next();
  });
  if (security.corsOrigins.length > 0) {
    app.use(
      cors({
        origin: [...security.corsOrigins],
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['content-type', 'authorization'],
        maxAge: 600,
      }),
    );
  }
  app.use((request, response, next) => {
    const requestId = uuidv7();
    response.locals['requestId'] = requestId;
    response.setHeader('x-request-id', requestId);

    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      options.logger.info(
        {
          requestId,
          method: request.method,
          path: request.path,
          status: response.statusCode,
          durationMs,
          ip: request.ip,
        },
        'request completed',
      );
    });
    next();
  });
  app.use((request, response, next) => {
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
    if (!crossOrigin && !csrf) {
      next();
      return;
    }
    const problem = toProblemDetails(
      AppError.forbidden(
        csrf ? 'CSRF validation failed.' : 'cross-origin request rejected.',
      ),
      {
        instance: request.path,
        requestId: requestIdOf(response),
      },
    );
    response.status(403).type('application/problem+json').json(problem);
  });
  app.use(
    rateLimit({
      windowMs: security.rateLimit.windowMs,
      limit: security.rateLimit.max,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: rateLimitHandler,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const ajv = new AjvClass({ coerceTypes: true, strict: false });
  addFormats(ajv);

  for (const route of options.routes) {
    const compiled: CompiledRoute = {
      route,
      validateBody: compileValidator(ajv, route.schema?.body),
      validateQuery: compileValidator(ajv, route.schema?.query),
      validateParams: compileValidator(ajv, route.schema?.params),
    };
    const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    const limiters =
      route.rateLimit === undefined
        ? []
        : [
            rateLimit({
              windowMs: route.rateLimit.windowMs,
              limit: route.rateLimit.max,
              standardHeaders: 'draft-8',
              legacyHeaders: false,
              handler: rateLimitHandler,
            }),
          ];

    app[method](route.path, ...limiters, async (request: Request, response: Response, next: NextFunction) => {
      try {
        if (compiled.validateBody !== undefined && !compiled.validateBody(request.body)) {
          throw AppError.validation(`body: ${formatErrors(compiled.validateBody)}`);
        }
        if (compiled.validateQuery !== undefined && !compiled.validateQuery(request.query)) {
          throw AppError.validation(`query: ${formatErrors(compiled.validateQuery)}`);
        }
        if (compiled.validateParams !== undefined && !compiled.validateParams(request.params)) {
          throw AppError.validation(`params: ${formatErrors(compiled.validateParams)}`);
        }

        const requestId = String(response.locals['requestId'] ?? '');
        const result = await compiled.route.handler(toHttpRequest(request, requestId));

        response.status(result.status);
        if (result.headers !== undefined) {
          for (const [name, value] of Object.entries(result.headers)) {
            response.setHeader(name, value);
          }
        }
        if (result.body === undefined) {
          response.end();
          return;
        }
        if (typeof result.body === 'string') {
          response.send(result.body);
          return;
        }
        response.json(result.body);
      } catch (error) {
        next(error);
      }
    });
  }

  const requestIdFromResponse = (response: Response): string =>
    String(response.locals['requestId'] ?? '');

  app.use((request: Request, response: Response) => {
    const problem = toProblemDetails(AppError.notFound(), {
      instance: request.path,
      requestId: requestIdFromResponse(response),
    });
    response.status(problem.status).type('application/problem+json').json(problem);
  });

  app.use((error: unknown, request: Request, response: Response, _next: NextFunction) => {
    const requestId = requestIdFromResponse(response);
    const normalized = isJsonParseError(error) ? AppError.validation('Invalid JSON body.') : error;
    const { problem } = toProblemFromUnknown(normalized, { instance: request.path, requestId });
    if (problem.status >= 500) {
      options.logger.error({ err: error, requestId }, 'request failed');
    }
    response.status(problem.status).type('application/problem+json').json(problem);
  });

  let mainServer: Server | undefined;
  let internalServer: Server | undefined;
  let internalBaseUrl: string | undefined;
  let address = '';

  function createNodeServer(): Server {
    const server = createServer(app);
    server.requestTimeout = security.requestTimeoutMs;
    server.headersTimeout = security.requestTimeoutMs + 5000;
    return server;
  }

  async function ensureInternalServer(): Promise<string> {
    if (internalBaseUrl !== undefined) return internalBaseUrl;
    const server = createNodeServer();
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    internalServer = server;
    const bound = server.address();
    if (bound === null || typeof bound === 'string') {
      throw new Error('failed to bind the internal listener');
    }
    internalBaseUrl = `http://127.0.0.1:${bound.port}`;
    return internalBaseUrl;
  }

  return {
    get address() {
      return address;
    },
    async start() {
      const server = createNodeServer();
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(options.port, options.host, () => resolve());
      });
      mainServer = server;
      address = `http://${options.host}:${options.port}`;
    },
    async stop() {
      for (const server of [mainServer, internalServer]) {
        if (server === undefined) continue;
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      mainServer = undefined;
      internalServer = undefined;
      internalBaseUrl = undefined;
    },
    async inject(injectOptions: InjectOptions): Promise<InjectResult> {
      const base = await ensureInternalServer();
      const headers: Record<string, string> = { ...injectOptions.headers };
      let body: string | undefined;
      if (injectOptions.payload !== undefined) {
        headers['content-type'] = 'application/json';
        body = JSON.stringify(injectOptions.payload);
      }
      const response = await fetch(new URL(injectOptions.url, base), {
        method: injectOptions.method,
        headers,
        ...(body === undefined ? {} : { body }),
      });
      const text = await response.text();
      const responseHeaders: Record<string, string | string[] | undefined> = {};
      response.headers.forEach((value, name) => {
        responseHeaders[name] = value;
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) responseHeaders['set-cookie'] = cookies;
      return {
        status: response.status,
        headers: responseHeaders,
        body: text,
        json: <T = unknown>(): T => JSON.parse(text) as T,
      };
    },
    native: app,
  };
}
