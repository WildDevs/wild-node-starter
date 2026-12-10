import type { HttpServer, HttpServerOptions } from '../../core/ports/http.js';
import { createHttpServer as createFastifyServer } from './fastify/index.js';

/**
 * Composition seam for the HTTP layer. scripts/mount.mjs rewrites this file
 * when a profile selects another HTTP adapter. The default build uses Fastify.
 */

export function createActiveHttpServer(options: HttpServerOptions): HttpServer {
  return createFastifyServer(options);
}
