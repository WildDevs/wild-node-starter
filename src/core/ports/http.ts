/**
 * HTTP port. Handlers and modules speak only this vocabulary; an adapter
 * (Fastify today, Express later) translates between the port and the
 * framework. Handlers receive validated input and return a plain response.
 */

import type { Logger } from '../logger.js';
import type { SecurityOptions } from '../security.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';

export interface HttpRequest<Body = unknown> {
  readonly method: HttpMethod;
  readonly path: string;
  readonly params: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, unknown>>;
  readonly body: Body;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly ip: string;
  readonly requestId: string;
}

export interface HttpResponse<Body = unknown> {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: Body;
}

export type RouteHandler<Body = unknown> = (
  request: HttpRequest<Body>,
) => HttpResponse | Promise<HttpResponse>;

/**
 * Validation schemas are plain JSON Schema objects (TypeBox output), so any
 * adapter or validator can consume them.
 */
export interface RouteSchema {
  readonly body?: object;
  readonly query?: object;
  readonly params?: object;
}

export interface RouteDefinition {
  readonly method: HttpMethod;
  readonly path: string;
  readonly schema?: RouteSchema;
  /**
   * Optional tighter rate limit for sensitive routes (for example login).
   * The adapter falls back to the global limit when omitted.
   */
  readonly rateLimit?: { readonly max: number; readonly windowMs: number };
  readonly handler: RouteHandler;
}

/**
 * Typed helper for module routes. The cast is safe because the adapter
 * validates the request against the route schema before the handler runs.
 */
export function defineRoute<Body = unknown>(options: {
  readonly method: HttpMethod;
  readonly path: string;
  readonly schema?: RouteSchema;
  readonly rateLimit?: { readonly max: number; readonly windowMs: number };
  readonly handler: (request: HttpRequest<Body>) => HttpResponse | Promise<HttpResponse>;
}): RouteDefinition {
  return options as unknown as RouteDefinition;
}

export interface InjectOptions {
  readonly method: HttpMethod;
  readonly url: string;
  readonly payload?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface InjectResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
  json<T = unknown>(): T;
}

export interface HttpServer {
  readonly address: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  inject(options: InjectOptions): Promise<InjectResult>;
  readonly native: unknown;
}

export interface HttpServerOptions {
  readonly host: string;
  readonly port: number;
  readonly routes: readonly RouteDefinition[];
  readonly logger: Logger;
  readonly environment: 'development' | 'test' | 'production';
  readonly security: SecurityOptions;
}
