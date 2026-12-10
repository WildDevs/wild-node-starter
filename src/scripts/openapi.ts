import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { buildRoutes } from '../compose.js';
import { createAllowAllAuth } from '../core/auth.js';
import { loadConfig } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';
import type { DatabasePort } from '../core/ports/db.js';
import type { RouteDefinition } from '../core/ports/http.js';
import type { AuthRepository } from '../features/auth/auth.repository.js';
import { createAuthService } from '../features/auth/service.js';
import type { UsersRepository } from '../features/users/users.repository.js';

/**
 * Generates docs/openapi.json from the route table, so the spec cannot drift
 * from the schemas the adapter validates against. `--check` only compares.
 *
 * Usage: npm run openapi | npm run openapi:check
 */

const OUTPUT = path.resolve(import.meta.dirname, '../../docs/openapi.json');
const checkOnly = process.argv.includes('--check');

function unavailable(): never {
  throw new Error('not available during OpenAPI generation');
}

const config = loadConfig({
  NODE_ENV: 'production',
  HOST: '127.0.0.1',
  PORT: '3000',
  LOG_LEVEL: 'silent',
  AUTH_MODE: 'session',
  SESSION_TTL_HOURS: '12',
  DATABASE_DIALECT: 'sqlite',
  SQLITE_PATH: './data/app.sqlite',
  CORS_ORIGINS: '',
  CSRF_SECRET: 'openapi-generation-only-secret-000000000000000000',
});
const logger = createLogger({ level: 'silent', environment: 'production' });

const db: DatabasePort = {
  dialect: 'sqlite',
  connect: () => Promise.reject(new Error(unavailable.name)),
  close: () => Promise.reject(new Error(unavailable.name)),
  migrate: () => Promise.reject(new Error(unavailable.name)),
  seed: () => Promise.reject(new Error(unavailable.name)),
  ping: () => Promise.reject(new Error(unavailable.name)),
  transaction: () => Promise.reject(new Error(unavailable.name)),
};

const users: UsersRepository = {
  create: unavailable,
  findById: unavailable,
  findByEmail: unavailable,
  list: unavailable,
};

const authRepository: AuthRepository = {
  findUserByEmail: unavailable,
  createSession: unavailable,
  findSession: unavailable,
  deleteSession: unavailable,
  listSessions: unavailable,
  revokeSessions: unavailable,
  deleteExpiredSessions: unavailable,
  createUserWithRole: unavailable,
};

const auth = createAllowAllAuth({ logger, environment: 'production' });
const authService = createAuthService({
  repository: authRepository,
  hasher: { hash: unavailable, verify: unavailable },
  sessionTtlHours: config.sessionTtlHours,
});

const routes = buildRoutes({
  config,
  logger,
  db,
  users,
  auth,
  authService,
});

type JsonObject = Record<string, unknown>;

function primitiveSchema(name: string, schema: unknown): JsonObject {
  const object = (schema ?? {}) as JsonObject;
  const type = object['type'];
  const format = object['format'];
  return {
    type: typeof type === 'string' ? type : 'string',
    ...(typeof format === 'string' ? { format } : {}),
  };
}

function parametersFor(route: RouteDefinition): JsonObject[] {
  const parameters: JsonObject[] = [];
  const params = route.schema?.params as { properties?: Record<string, unknown>; required?: string[] } | undefined;
  for (const [name, schema] of Object.entries(params?.properties ?? {})) {
    parameters.push({
      name,
      in: 'path',
      required: true,
      schema: primitiveSchema(name, schema),
    });
  }
  const query = route.schema?.query as { properties?: Record<string, unknown>; required?: string[] } | undefined;
  for (const [name, schema] of Object.entries(query?.properties ?? {})) {
    parameters.push({
      name,
      in: 'query',
      required: (query?.required ?? []).includes(name),
      schema: primitiveSchema(name, schema),
    });
  }
  return parameters;
}

function operationFor(route: RouteDefinition): JsonObject {
  const pathKey = route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  const tag = pathKey.startsWith('/api/v1/') ? (pathKey.split('/')[3] ?? 'api') : 'system';
  const operation: JsonObject = {
    operationId: `${route.method.toLowerCase()}${pathKey.replace(/[^a-zA-Z0-9]+/g, '_')}`,
    tags: [tag],
    responses: {
      '200': { description: 'Success' },
      '400': { description: 'Validation failed (application/problem+json)' },
      '401': { description: 'Unauthorized (application/problem+json)' },
      '403': { description: 'Forbidden (application/problem+json)' },
      '404': { description: 'Not found (application/problem+json)' },
    },
  };
  const parameters = parametersFor(route);
  if (parameters.length > 0) operation.parameters = parameters;
  if (route.schema?.body !== undefined) {
    operation.requestBody = {
      required: true,
      content: { 'application/json': { schema: route.schema.body } },
    };
  }
  return operation;
}

const paths: Record<string, Record<string, JsonObject>> = {};
for (const route of routes) {
  const pathKey = route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  paths[pathKey] = { ...(paths[pathKey] ?? {}), [route.method.toLowerCase()]: operationFor(route) };
}

const packageJson = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8'),
) as { version?: unknown };
const version = typeof packageJson.version === 'string' ? packageJson.version : '0.0.0';

const document = {
  openapi: '3.1.0',
  info: {
    title: 'Wild Node Starter API',
    version,
    license: { name: 'MIT' },
  },
  servers: [{ url: 'http://127.0.0.1:3000' }],
  paths,
};

const serialized = `${JSON.stringify(document, null, 2)}\n`;

if (checkOnly) {
  let current: string | undefined;
  try {
    current = readFileSync(OUTPUT, 'utf8');
  } catch {
    current = undefined;
  }
  if (current !== serialized) {
    console.error('openapi: docs/openapi.json is out of date; run npm run openapi');
    process.exit(1);
  }
  console.log('openapi: docs/openapi.json is up to date');
} else {
  writeFileSync(OUTPUT, serialized, 'utf8');
  console.log(`openapi: wrote ${path.relative(process.cwd(), OUTPUT)} (${Object.keys(paths).length} paths)`);
}
