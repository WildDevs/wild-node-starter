#!/usr/bin/env node
/**
 * Profile mount: rebrands the starter and applies a profile (HTTP adapter,
 * database adapter, dialect, port, package manager). Idempotence is not a
 * goal; run it once on a fresh checkout (docs/architecture/composition.md).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', 'data']);
// The mount tooling must never rewrite itself while it is running.
const SKIP_FILES = new Set(['scripts/mount.mjs', 'scripts/setup.sh']);

const VIEW_ENGINES = ['ejs', 'eta', 'twig', 'dot', 'jsx'];
const HTTP_ADAPTERS = ['fastify', 'express'];
const DB_ADAPTERS = ['sequelize', 'kysely', 'drizzle', 'typeorm', 'prisma'];
const DB_DIALECTS = {
  sequelize: ['sqlite', 'postgres', 'mysql', 'mariadb'],
  kysely: ['sqlite', 'postgres', 'mysql'],
  drizzle: ['sqlite', 'postgres', 'mysql'],
  typeorm: ['sqlite', 'postgres', 'mysql', 'mariadb'],
  prisma: ['sqlite', 'postgres', 'mysql', 'mariadb'],
};
const DB_DEPENDENCIES = {
  sequelize: { dependencies: ['sequelize', 'sqlite3', 'umzug'], devDependencies: [] },
  kysely: {
    dependencies: ['kysely', 'better-sqlite3'],
    devDependencies: ['@types/better-sqlite3'],
  },
  drizzle: {
    dependencies: ['drizzle-orm', 'better-sqlite3'],
    devDependencies: ['@types/better-sqlite3'],
  },
  typeorm: {
    dependencies: ['typeorm', 'reflect-metadata', 'better-sqlite3'],
    devDependencies: ['@types/better-sqlite3'],
  },
  prisma: {
    dependencies: ['@prisma/client'],
    devDependencies: ['prisma'],
  },
};
const ALL_DB_DEPENDENCIES = {
  dependencies: [
    'sequelize',
    'sqlite3',
    'umzug',
    'kysely',
    'drizzle-orm',
    'typeorm',
    'reflect-metadata',
    '@prisma/client',
    'better-sqlite3',
  ],
  devDependencies: ['@types/better-sqlite3', 'prisma'],
};
const HTTP_DEPENDENCIES = {
  fastify: {
    dependencies: ['fastify', '@fastify/helmet', '@fastify/cors', '@fastify/rate-limit'],
    devDependencies: [],
  },
  express: {
    dependencies: ['express', 'ajv', 'ajv-formats', 'helmet', 'cors', 'express-rate-limit'],
    devDependencies: ['@types/express', '@types/cors'],
  },
};
const ALL_HTTP_DEPENDENCIES = {
  dependencies: [
    'fastify',
    '@fastify/helmet',
    '@fastify/cors',
    '@fastify/rate-limit',
    'express',
    'ajv',
    'ajv-formats',
    'helmet',
    'cors',
    'express-rate-limit',
  ],
  devDependencies: ['@types/express', '@types/cors'],
};
const VIEW_DEPENDENCIES = {
  ejs: { dependencies: ['ejs'], devDependencies: ['@types/ejs'] },
  eta: { dependencies: ['eta'], devDependencies: [] },
  twig: { dependencies: ['twig'], devDependencies: ['@types/twig'] },
  dot: { dependencies: ['dot'], devDependencies: ['@types/dot'] },
  jsx: { dependencies: ['preact', 'preact-render-to-string'], devDependencies: [] },
};
const ALL_VIEW_DEPENDENCIES = {
  dependencies: ['ejs', 'eta', 'twig', 'dot', 'preact', 'preact-render-to-string'],
  devDependencies: ['@types/ejs', '@types/dot', '@types/twig'],
};

function fail(message) {
  console.error(`mount: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { features: [] };
  const flags = new Set([
    '--name',
    '--slug',
    '--profile',
    '--http',
    '--db',
    '--dialect',
    '--port',
    '--pm',
    '--db-url',
    '--auth',
    '--views',
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--reinit-git') {
      options.reinitGit = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (flags.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined) fail(`missing value for ${arg}`);
      options[arg.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      i += 1;
    } else {
      fail(`unknown argument: ${arg}`);
    }
  }
  return options;
}

async function walk(dir, files = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const relative = path.relative(ROOT, full);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(full, files);
    } else if (entry.isFile() && !SKIP_FILES.has(relative)) {
      files.push(relative);
    }
  }
  return files;
}

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.json',
  '.ts',
  '.js',
  '.mjs',
  '.sh',
  '.ps1',
  '.yml',
  '.yaml',
  '.example',
  '.txt',
]);

function isTextFile(relative) {
  if (relative === 'LICENSE') return true;
  return TEXT_EXTENSIONS.has(path.extname(relative));
}

async function rebrand(name, slug) {
  const replacements = [
    ['wild-node-starter', slug],
    ['Wild Node Starter', name],
  ];
  let changed = 0;
  for (const relative of await walk(ROOT)) {
    if (!isTextFile(relative)) continue;
    const full = path.join(ROOT, relative);
    const before = await readFile(full, 'utf8');
    let after = before;
    for (const [from, to] of replacements) after = after.split(from).join(to);
    if (after !== before) {
      await writeFile(full, after, 'utf8');
      changed += 1;
    }
  }
  return changed;
}

async function loadProfile(profileName) {
  const file = path.join(ROOT, 'profiles', `${profileName}.json`);
  if (!existsSync(file)) fail(`profile not found: profiles/${profileName}.json`);
  const profile = JSON.parse(await readFile(file, 'utf8'));
  if (!HTTP_ADAPTERS.includes(profile.http)) fail(`unsupported http adapter: ${profile.http}`);
  if (!DB_ADAPTERS.includes(profile.db)) fail(`unsupported db adapter: ${profile.db}`);
  if (profile.features.length > 0) {
    fail(`unknown profile features: ${profile.features.join(', ')}`);
  }
  const views = profile.views ?? 'none';
  if (views !== 'none' && !VIEW_ENGINES.includes(views)) {
    fail(`unknown profile views engine: ${views}`);
  }
  return profile;
}

/**
 * A profile is a preset, not the only path. --http and --db compose an ad-hoc
 * stack, and either flag can override one dimension of a preset. This keeps
 * the CLI free while the shipped profiles stay reproducible CI fixtures.
 */
async function resolveProfile(options) {
  const preset = options.profile === undefined ? undefined : await loadProfile(options.profile);
  const http = options.http ?? preset?.http;
  const db = options.db ?? preset?.db;
  if (http === undefined || db === undefined) {
    fail('either --profile or both --http and --db are required');
  }
  if (!HTTP_ADAPTERS.includes(http)) fail(`unsupported http adapter: ${http}`);
  if (!DB_ADAPTERS.includes(db)) fail(`unsupported db adapter: ${db}`);
  const views = options.views ?? preset?.views ?? 'none';
  if (views !== 'none' && !VIEW_ENGINES.includes(views)) {
    fail(`unknown view engine: ${views} (have: ${VIEW_ENGINES.join(', ')})`);
  }
  return {
    name: options.profile ?? `${http}-${db}`,
    http,
    db,
    views,
    auth: preset?.auth ?? 'allow-all',
    dialect: preset?.dialect ?? 'sqlite',
    features: preset?.features ?? [],
  };
}

async function pruneAdapters(keepHttp, keepDb) {
  const removed = [];
  const httpDir = path.join(ROOT, 'src/adapters/http');
  const dbDir = path.join(ROOT, 'src/adapters/db');
  for (const [dir, keep] of [
    [httpDir, keepHttp],
    [dbDir, keepDb],
  ]) {
    if (!existsSync(dir)) continue;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === keep) continue;
      await rm(path.join(dir, entry.name), { recursive: true, force: true });
      removed.push(path.relative(ROOT, path.join(dir, entry.name)));
    }
  }

  // Adapter-specific conformance tests reference the removed adapter.
  const adapterTests = {
    sequelize: ['database-conformance.test.ts'],
    kysely: ['kysely-conformance.test.ts', 'kysely-repositories.test.ts'],
    drizzle: ['drizzle-conformance.test.ts', 'drizzle-repositories.test.ts'],
    typeorm: ['typeorm-conformance.test.ts', 'typeorm-repositories.test.ts'],
    prisma: ['prisma-conformance.test.ts', 'prisma-repositories.test.ts'],
  };
  for (const [adapter, files] of Object.entries(adapterTests)) {
    if (adapter === keepDb) continue;
    for (const file of files) {
      await rm(path.join(ROOT, 'tests/integration', file), { force: true });
    }
  }
  // The Express HTTP test imports the Sequelize adapter directly; with any
  // other database adapter it must not survive the mount.
  if (keepDb !== 'sequelize') {
    await rm(path.join(ROOT, 'tests/integration/express-http.test.ts'), { force: true });
  }
  return removed;
}

function isFileEngine(views) {
  return views !== 'none' && views !== 'jsx';
}

async function pruneViewLayer(views) {
  const removed = [];
  const adapterDir = path.join(ROOT, 'src/adapters/view');
  if (existsSync(adapterDir)) {
    for (const entry of await readdir(adapterDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (views !== 'none' && entry.name === views) continue;
      await rm(path.join(adapterDir, entry.name), { recursive: true, force: true });
      removed.push(`src/adapters/view/${entry.name}`);
    }
  }

  const viewsRoot = path.join(ROOT, 'views');
  if (existsSync(viewsRoot)) {
    if (!isFileEngine(views)) {
      await rm(viewsRoot, { recursive: true, force: true });
      removed.push('views');
    } else {
      for (const entry of await readdir(viewsRoot, { withFileTypes: true })) {
        if (entry.name === views) continue;
        await rm(path.join(viewsRoot, entry.name), { recursive: true, force: true });
        removed.push(`views/${entry.name}`);
      }
    }
  }

  if (views !== 'jsx') {
    await rm(path.join(ROOT, 'src/views'), { recursive: true, force: true });
  }

  if (views === 'none') {
    await rm(path.join(ROOT, 'src/scripts/check-views.ts'), { force: true });
  }

  // These tests reference every engine or the ejs adapter specifically, so
  // they only exist in the template repository, never in a mounted project.
  await rm(path.join(ROOT, 'tests/unit/views-engines.test.ts'), { force: true });
  await rm(path.join(ROOT, 'tests/integration/pages.test.ts'), { force: true });
  if (views !== 'ejs') {
    await rm(path.join(ROOT, 'tests/integration/express-http.test.ts'), { force: true });
    await rm(path.join(ROOT, 'tests/integration/express-security.test.ts'), { force: true });
  }

  return removed;
}

function activeViewSource(views) {
  const header = "import type { ViewPort } from '../../core/ports/view.js';\n";
  const types = `\nexport interface ActiveView {
  readonly engine: string;
  readonly port: ViewPort;
}

export interface ActiveViewOptions {
  readonly viewsDir: string;
}
`;

  if (views === 'none') {
    return `${header}${types}
/**
 * Composition seam. scripts/mount.mjs rewrites this file when a profile picks
 * a view engine; without views the page routes stay unmounted.
 */
export function createActiveViewEngine(_options: ActiveViewOptions): ActiveView | undefined {
  return undefined;
}
`;
  }

  if (views === 'jsx') {
    return `${header}
import { createJsxViewEngine } from './jsx/index.js';
import { viewComponents } from '../../views/jsx/registry.js';
${types}
export function createActiveViewEngine(_options: ActiveViewOptions): ActiveView {
  return { engine: 'jsx', port: createJsxViewEngine({ components: viewComponents }) };
}
`;
  }

  const factories = {
    ejs: 'createEjsViewEngine',
    eta: 'createEtaViewEngine',
    twig: 'createTwigViewEngine',
    dot: 'createDotViewEngine',
  };
  const factory = factories[views];
  return `${header}
import { ${factory} } from './${views}/index.js';
${types}
export function createActiveViewEngine(options: ActiveViewOptions): ActiveView {
  return {
    engine: '${views}',
    port: ${factory}({ viewsDir: \`\${options.viewsDir}/${views}\` }),
  };
}
`;
}

async function writeActiveView(views) {
  await writeFile(path.join(ROOT, 'src/adapters/view/active.ts'), activeViewSource(views), 'utf8');
}

async function pruneViewDependencies(views) {
  const file = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  const keep =
    views === 'none' ? { dependencies: [], devDependencies: [] } : VIEW_DEPENDENCIES[views];

  for (const scope of ['dependencies', 'devDependencies']) {
    const section = pkg[scope];
    if (section === undefined) continue;
    for (const name of ALL_VIEW_DEPENDENCIES[scope]) {
      if (!keep[scope].includes(name)) delete section[name];
    }
  }
  if (views === 'none') delete pkg.scripts['views:check'];
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

async function syncTsconfig(views) {
  const file = path.join(ROOT, 'tsconfig.json');
  const tsconfig = JSON.parse(await readFile(file, 'utf8'));
  if (views === 'jsx') {
    tsconfig.compilerOptions.jsx = 'react-jsx';
    tsconfig.compilerOptions.jsxImportSource = 'preact';
  } else {
    delete tsconfig.compilerOptions.jsx;
    delete tsconfig.compilerOptions.jsxImportSource;
  }
  await writeFile(file, `${JSON.stringify(tsconfig, null, 2)}\n`, 'utf8');
}

function httpActiveSource(http) {
  if (http === 'express') {
    return `import type { HttpServer, HttpServerOptions } from '../../core/ports/http.js';
import { createExpressServer } from './express/index.js';

/**
 * Composition seam for the HTTP layer. scripts/mount.mjs rewrites this file
 * when a profile selects another HTTP adapter.
 */
export function createActiveHttpServer(options: HttpServerOptions): HttpServer {
  return createExpressServer(options);
}
`;
  }
  return `import type { HttpServer, HttpServerOptions } from '../../core/ports/http.js';
import { createHttpServer as createFastifyServer } from './fastify/index.js';

/**
 * Composition seam for the HTTP layer. scripts/mount.mjs rewrites this file
 * when a profile selects another HTTP adapter.
 */
export function createActiveHttpServer(options: HttpServerOptions): HttpServer {
  return createFastifyServer(options);
}
`;
}

async function applyHttpLayer(http) {
  const adapterDir = path.join(ROOT, 'src/adapters/http');
  if (existsSync(adapterDir)) {
    for (const entry of await readdir(adapterDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === http) continue;
      await rm(path.join(adapterDir, entry.name), { recursive: true, force: true });
    }
  }
  await writeFile(path.join(adapterDir, 'active.ts'), httpActiveSource(http), 'utf8');

  if (http !== 'express') {
    await rm(path.join(ROOT, 'tests/integration/express-http.test.ts'), { force: true });
    await rm(path.join(ROOT, 'tests/integration/express-security.test.ts'), { force: true });
  }

  const file = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  const keep = HTTP_DEPENDENCIES[http];
  for (const scope of ['dependencies', 'devDependencies']) {
    const section = pkg[scope];
    if (section === undefined) continue;
    for (const name of ALL_HTTP_DEPENDENCIES[scope]) {
      if (!keep[scope].includes(name)) delete section[name];
    }
  }
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

function dbActiveSource(dbAdapter) {
  const header = `import type { DatabaseConfig } from '../../core/config/env.js';
import type { Logger } from '../../core/logger.js';
import type { DatabasePort } from '../../core/ports/db.js';
import type { AuditRepository } from '../../core/ports/audit.js';
import type { RbacRepository } from '../../core/ports/rbac.js';
import type { AuthRepository } from '../../features/auth/auth.repository.js';
import type { UsersRepository } from '../../features/users/users.repository.js';
`;
  const types = `
export interface DatabaseBundle {
  readonly db: DatabasePort;
  readonly users: UsersRepository;
  readonly auth: AuthRepository;
  readonly audit?: AuditRepository;
  readonly rbac?: RbacRepository;
}

export interface ActiveDatabaseOptions {
  readonly config: DatabaseConfig;
  readonly logger: Logger;
  readonly environment: 'development' | 'test' | 'production';
}
`;

  if (dbAdapter === 'prisma') {
    return `${header}
import { PrismaDatabase } from './prisma/index.js';
import { PrismaAuthRepository } from './prisma/repositories/auth.js';
import { PrismaAuditRepository } from './prisma/repositories/audit.js';
import { PrismaRbacRepository } from './prisma/repositories/rbac.js';
import { PrismaUsersRepository } from './prisma/repositories/users.js';
${types}
export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new PrismaDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();
  return {
    db,
    users: new PrismaUsersRepository(db.client),
    auth: new PrismaAuthRepository(db.client),
    audit: new PrismaAuditRepository(db.client),
    rbac: new PrismaRbacRepository(db.client),
  };
}
`;
  }

  if (dbAdapter === 'typeorm') {
    return `${header}
import { TypeOrmDatabase } from './typeorm/index.js';
import { TypeOrmAuthRepository } from './typeorm/repositories/auth.js';
import { TypeOrmAuditRepository } from './typeorm/repositories/audit.js';
import { TypeOrmRbacRepository } from './typeorm/repositories/rbac.js';
import { TypeOrmUsersRepository } from './typeorm/repositories/users.js';
${types}
export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new TypeOrmDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();
  return {
    db,
    users: new TypeOrmUsersRepository(db.dataSource),
    auth: new TypeOrmAuthRepository(db.dataSource),
    audit: new TypeOrmAuditRepository(db.dataSource),
    rbac: new TypeOrmRbacRepository(db.dataSource),
  };
}
`;
  }

  if (dbAdapter === 'drizzle') {
    return `${header}
import { DrizzleDatabase } from './drizzle/index.js';
import { DrizzleAuthRepository } from './drizzle/repositories/auth.js';
import { DrizzleAuditRepository } from './drizzle/repositories/audit.js';
import { DrizzleRbacRepository } from './drizzle/repositories/rbac.js';
import { DrizzleUsersRepository } from './drizzle/repositories/users.js';
${types}
export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new DrizzleDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();
  return {
    db,
    users: new DrizzleUsersRepository(db.executor),
    auth: new DrizzleAuthRepository(db.executor),
    audit: new DrizzleAuditRepository(db.executor),
    rbac: new DrizzleRbacRepository(db.executor),
  };
}
`;
  }

  if (dbAdapter === 'kysely') {
    return `${header}
import { KyselyDatabase } from './kysely/index.js';
import { KyselyAuthRepository } from './kysely/repositories/auth.js';
import { KyselyAuditRepository } from './kysely/repositories/audit.js';
import { KyselyRbacRepository } from './kysely/repositories/rbac.js';
import { KyselyUsersRepository } from './kysely/repositories/users.js';
${types}
export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new KyselyDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();
  return {
    db,
    users: new KyselyUsersRepository(db.native),
    auth: new KyselyAuthRepository(db.native),
    audit: new KyselyAuditRepository(db.native),
    rbac: new KyselyRbacRepository(db.native),
  };
}
`;
  }

  return `${header}
import { SequelizeDatabase } from './sequelize/index.js';
import { SequelizeAuthRepository } from './sequelize/repositories/auth.js';
import { SequelizeAuditRepository } from './sequelize/repositories/audit.js';
import { SequelizeRbacRepository } from './sequelize/repositories/rbac.js';
import { SequelizeUsersRepository } from './sequelize/repositories/users.js';
${types}
export async function createActiveDatabase(
  options: ActiveDatabaseOptions,
): Promise<DatabaseBundle> {
  const db = new SequelizeDatabase({
    config: options.config,
    logger: options.logger,
    environment: options.environment,
  });
  await db.connect();

  return {
    db,
    users: new SequelizeUsersRepository(db.userModel),
    auth: new SequelizeAuthRepository({
      userModel: db.userModel,
      roleModel: db.roleModel,
      permissionModel: db.permissionModel,
      sessionModel: db.sessionModel,
      queryInterface: db.queryInterface,
    }),
    audit: new SequelizeAuditRepository(db.auditModel),
    rbac: new SequelizeRbacRepository({
      roleModel: db.roleModel,
      permissionModel: db.permissionModel,
      userModel: db.userModel,
      queryInterface: db.queryInterface,
    }),
  };
}
`;
}

async function applyDbLayer(dbAdapter) {
  await writeFile(path.join(ROOT, 'src/adapters/db/active.ts'), dbActiveSource(dbAdapter), 'utf8');

  const file = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  const keep = DB_DEPENDENCIES[dbAdapter];
  for (const scope of ['dependencies', 'devDependencies']) {
    const section = pkg[scope];
    if (section === undefined) continue;
    for (const name of ALL_DB_DEPENDENCIES[scope]) {
      if (!keep[scope].includes(name)) delete section[name];
    }
  }
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

async function applyPrismaLayer(dbAdapter, dialect) {
  const file = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.scripts ??= {};
  if (dbAdapter === 'prisma') {
    const generate = 'node scripts/prisma-generate.mjs';
    pkg.scripts.postinstall = generate;
    pkg.scripts['prisma:generate'] = generate;
  } else {
    delete pkg.scripts.postinstall;
    delete pkg.scripts['prisma:generate'];
  }
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`);

  if (dbAdapter !== 'prisma') return;
  const schemaFile = path.join(ROOT, 'src/adapters/db/prisma/schema.prisma');
  const provider = dialect === 'postgres' ? 'postgresql' : dialect === 'sqlite' ? 'sqlite' : 'mysql';
  const schema = await readFile(schemaFile, 'utf8');
  await writeFile(
    schemaFile,
    schema.replace(/provider = "(sqlite|postgresql|mysql)"/, `provider = "${provider}"`),
  );
}

async function writeEnv({ dialect, port, dbUrl, authMode }) {
  const lines = [
    '# Generated by scripts/setup.sh. Never commit real values.',
    '',
    'NODE_ENV=development',
    'HOST=127.0.0.1',
    `PORT=${port}`,
    'LOG_LEVEL=info',
    '',
    `AUTH_MODE=${authMode}`,
    'SESSION_TTL_HOURS=12',
    '',
    `DATABASE_DIALECT=${dialect}`,
  ];
  if (dialect === 'sqlite') {
    lines.push('SQLITE_PATH=./data/app.sqlite');
  } else {
    lines.push(`DATABASE_URL=${dbUrl ?? ''}`);
  }
  lines.push('', 'CORS_ORIGINS=', '');
  await writeFile(path.join(ROOT, '.env'), lines.join('\n'), 'utf8');
}

async function detectPackageManagerVersion(pm) {
  try {
    return execFileSync(pm, ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    return undefined;
  }
}

async function setPackageManager(pm) {
  const file = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  const version = await detectPackageManagerVersion(pm);
  if (version === undefined) return false;
  pkg.packageManager = `${pm}@${version}`;
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  return true;
}

function reinitGit(name) {
  execFileSync('rm', ['-rf', path.join(ROOT, '.git')]);
  execFileSync('git', ['init', '-b', 'main'], { cwd: ROOT, stdio: 'ignore' });
  execFileSync('git', ['add', '-A'], { cwd: ROOT });
  try {
    execFileSync('git', ['commit', '-m', `feat: initial ${name} project`], {
      cwd: ROOT,
      stdio: 'ignore',
    });
  } catch {
    console.warn('mount: git commit skipped (identity not configured?)');
  }
}

function usage() {
  console.log(`Usage: node scripts/mount.mjs --name <name> --slug <slug> (--profile <profile> | --http <adapter> --db <adapter>) [options]

Options:
  --http <fastify|express>                    compose the HTTP adapter directly
  --db <sequelize|kysely|drizzle|typeorm|prisma>
                                              compose the database adapter directly
  --dialect <sqlite|postgres|mysql|mariadb>   default: profile dialect
  --port <port>                                default: 3000
  --pm <npm|pnpm|yarn|bun>                     default: npm
  --db-url <url>                               required for non-sqlite dialects
  --views <engine>                             none | ejs | eta | twig | dot | jsx
  --auth <allow-all|session>                   default: profile auth or allow-all
  --reinit-git                                  replace history with a fresh initial commit
  --help`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }
  if (!options.name) fail('--name is required');
  if (!options.slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(options.slug)) {
    fail('--slug is required (lowercase, digits and hyphens)');
  }

  const profile = await resolveProfile(options);
  const dialect = options.dialect ?? profile.dialect ?? 'sqlite';
  if (!DB_DIALECTS[profile.db].includes(dialect)) {
    fail(
      `${profile.db} does not support dialect ${dialect} (have: ${DB_DIALECTS[profile.db].join(', ')})`,
    );
  }
  if (dialect !== 'sqlite' && !options.dbUrl) {
    fail('--db-url is required for non-sqlite dialects');
  }
  const views = options.views ?? profile.views ?? 'none';
  if (views !== 'none' && !VIEW_ENGINES.includes(views)) {
    fail(`unknown view engine: ${views} (have: ${VIEW_ENGINES.join(', ')})`);
  }
  const port = options.port ?? '3000';
  const pm = options.pm ?? 'npm';
  const authMode = options.auth ?? profile.auth ?? 'allow-all';
  if (!['allow-all', 'session'].includes(authMode)) {
    fail(`unknown auth mode: ${authMode}`);
  }

  const rebranded = await rebrand(options.name, options.slug);
  const removed = await pruneAdapters(profile.http, profile.db);
  await applyHttpLayer(profile.http);
  await applyDbLayer(profile.db);
  await applyPrismaLayer(profile.db, dialect);
  const removedViews = await pruneViewLayer(views);
  await writeActiveView(views);
  await pruneViewDependencies(views);
  await syncTsconfig(views);
  await writeEnv({ dialect, port, dbUrl: options.dbUrl, authMode });
  const pmPinned = await setPackageManager(pm);
  if (options.reinitGit) reinitGit(options.name);

  console.log(`\nMounted ${options.profile === undefined ? 'stack' : `profile "${options.profile}"`}`);
  console.log(`  project:  ${options.name} (${options.slug})`);
  console.log(`  http:     ${profile.http}`);
  console.log(`  db:       ${profile.db}`);
  console.log(`  dialect:  ${dialect}`);
  console.log(`  port:     ${port}`);
  console.log(`  auth:     ${authMode}`);
  console.log(`  views:    ${views}`);
  console.log(`  pm:       ${pm}${pmPinned ? ' (pinned in package.json)' : ' (not found locally, packageManager not pinned)'}`);
  console.log(
    `  files:    ${rebranded} rebranded, ${removed.length + removedViews.length} adapter/view paths removed`,
  );
  console.log('\nNext steps:');
  console.log(`  1. ${pm} install`);
  console.log(`  2. ${pm} run db:migrate`);
  console.log(`  3. ${pm} run dev`);
  console.log(`  4. ${pm} run ci`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
