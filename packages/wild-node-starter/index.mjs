#!/usr/bin/env node
/**
 * wild-node-starter: scaffolds a project from the Wild Node Starter template.
 *
 * Non-interactive:
 *   wild-node-starter create my-app
 *   wild-node-starter --name "My App" --slug my-app --profile fastify-sequelize
 *
 * Interactive (TTY) asks beginner-friendly questions (HTTP framework, RBAC,
 * views, engine, dialect, port, package manager) and derives the matching
 * profile and mount flags. Sources: local directory, git URL or the default
 * GitHub repository.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';

const DEFAULT_SOURCE = 'https://github.com/WildDevs/wild-node-starter.git';
const SKIP = new Set(['.git', 'node_modules', 'dist', 'coverage', 'dist-artifacts', 'data']);
const DIALECTS = ['sqlite', 'postgres', 'mysql', 'mariadb'];
const VIEW_ENGINES = ['none', 'ejs', 'eta', 'twig', 'dot', 'jsx'];
const AUTH_MODES = ['allow-all', 'session'];
const HTTP_ADAPTERS = ['fastify', 'express'];
const DB_ADAPTERS = ['sequelize', 'kysely', 'drizzle', 'typeorm', 'prisma'];
const DB_DIALECTS = {
  sequelize: ['sqlite', 'postgres', 'mysql', 'mariadb'],
  kysely: ['sqlite', 'postgres', 'mysql'],
  drizzle: ['sqlite', 'postgres', 'mysql'],
  typeorm: ['sqlite', 'postgres', 'mysql', 'mariadb'],
  prisma: ['sqlite', 'postgres', 'mysql', 'mariadb'],
};
const DIALECT_HINTS = {
  sqlite: 'recommended for learning, file based',
  postgres: 'production',
  mysql: 'production',
  mariadb: 'production',
};

function fail(message) {
  console.error(`wild-node-starter: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { install: true };
  const flags = new Set([
    '--name',
    '--slug',
    '--profile',
    '--http',
    '--db',
    '--dialect',
    '--db-url',
    '--port',
    '--pm',
    '--auth',
    '--source',
    '--target',
    '--views',
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-install') options.install = false;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === 'create' && options.dir === undefined) {
      // Optional subcommand: `wild-node-starter create my-app`.
    } else if (flags.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined) fail(`missing value for ${arg}`);
      options[arg.slice(2)] = value;
      i += 1;
    } else if (arg.startsWith('-')) fail(`unknown argument: ${arg}`);
    else if (options.dir === undefined) options.dir = arg;
    else fail(`unexpected argument: ${arg}`);
  }
  return options;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isGitSource(source) {
  return source.startsWith('http://') || source.startsWith('https://') || source.startsWith('git@');
}

function listProfiles(templateDir) {
  const dir = path.join(templateDir, 'profiles');
  if (!existsSync(dir)) fail('template has no profiles directory');
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();
}

async function ask(question, fallback) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} [${fallback}]: `)).trim();
    return answer === '' ? fallback : answer;
  } finally {
    rl.close();
  }
}

async function askYesNo(question, fallback) {
  const answer = (await ask(`${question} (y/N)`, fallback ? 'y' : 'n')).toLowerCase();
  return ['y', 'yes', 'j', 'ja'].includes(answer);
}

async function askChoice(question, choices, fallback) {
  console.log(`${question}:`);
  choices.forEach(([value, hint], index) => {
    console.log(`  ${index + 1}) ${value}${hint === undefined ? '' : ` (${hint})`}`);
  });
  const answer = (await ask('Choose number', fallback)).toLowerCase();
  const numeric = Number(answer);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= choices.length) {
    return choices[numeric - 1][0];
  }
  const match = choices.map(([value]) => value).find((value) => value === answer);
  if (match === undefined) fail(`unknown choice: ${answer}`);
  return match;
}

function copyTemplate(sourceDir, targetDir) {
  cpSync(sourceDir, targetDir, {
    recursive: true,
    filter: (src) => {
      const name = path.basename(src);
      return !SKIP.has(name);
    },
  });
}

function dialectChoices(db) {
  return DB_DIALECTS[db].map((dialect) => [dialect, DIALECT_HINTS[dialect]]);
}

function defaultDialect(db) {
  return DB_DIALECTS[db].includes('sqlite') ? 'sqlite' : DB_DIALECTS[db][0];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: wild-node-starter [create] [project-dir] [options]

Without flags the CLI asks a few beginner-friendly questions:
HTTP framework (fastify recommended), login and roles (RBAC), HTML views plus
engine (ejs recommended), database dialect (sqlite recommended), port and
package manager (npm recommended).

Options:
  --name <name>        project title
  --slug <slug>        package/repository name (default: slug of the name)
  --profile <name>     explicit profile; skips the stack questions
  --http <adapter>     fastify | express (free combination)
  --db <adapter>       sequelize | kysely | drizzle | typeorm | prisma
  --dialect <dialect>  sqlite | postgres | mysql | mariadb (default: sqlite)
  --db-url <url>       database URL for non-sqlite dialects
  --port <port>        HTTP port (default: 3000)
  --pm <pm>            npm | pnpm | yarn | bun (default: npm)
  --auth <mode>        allow-all | session (default: allow-all)
  --views <engine>     none | ejs | eta | twig | dot | jsx (default: none)
  --source <dir|url>   template source (default: WildDevs/wild-node-starter)
  --target <dir>       target directory (default: ./<slug>)
  --no-install         skip dependency installation
  --help`);
    return;
  }

  const source = options.source ?? DEFAULT_SOURCE;
  if (!isGitSource(source) && !existsSync(source)) fail(`source not found: ${source}`);

  let name = options.name;
  const about = options.dir;
  let slug = options.slug ?? (about === undefined ? undefined : slugify(about));

  if (name === undefined) {
    if (!process.stdin.isTTY) fail('--name is required in non-interactive mode');
    name = await ask('Project name', 'My App');
  }
  if (slug === undefined) {
    if (!process.stdin.isTTY) fail('--slug is required in non-interactive mode');
    slug = await ask('Repository slug', slugify(name));
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(`invalid slug: ${slug}`);

  let dialect = options.dialect;
  let dbUrl = options['db-url'];
  let port = options.port ?? '3000';
  let pm = options.pm ?? 'npm';
  let authMode = options.auth;
  let views = options.views;
  let profile = options.profile;
  let http = options.http;
  let db = options.db;

  const target = path.resolve(options.target ?? about ?? slug);
  if (existsSync(target) && readdirSync(target).length > 0) {
    fail(`target directory is not empty: ${target}`);
  }
  mkdirSync(target, { recursive: true });

  if (isGitSource(source)) {
    console.log(`Fetching template from ${source}...`);
    execFileSync('git', ['clone', '--depth', '1', source, target], { stdio: 'pipe' });
    rmSync(path.join(target, '.git'), { recursive: true, force: true });
  } else {
    const templateDir = path.resolve(source);
    console.log(`Copying template from ${templateDir}...`);
    copyTemplate(templateDir, target);
  }

  const profiles = listProfiles(target);

  if (profile === undefined) {
    if (!process.stdin.isTTY) {
      if (http === undefined || db === undefined) {
        fail('--profile or both --http and --db are required in non-interactive mode');
      }
    } else {
      console.log('\nA few questions. The defaults are a good start if you are new.\n');

      if (http === undefined) {
        http = await askChoice(
          'HTTP framework',
          [
            ['fastify', 'recommended'],
            ['express', 'classic, more familiar'],
          ],
          'fastify',
        );
      }
      if (db === undefined) {
        db = await askChoice(
          'Database layer / ORM',
          [
            ['sequelize', 'recommended, batteries included'],
            ['kysely', 'type-safe SQL query builder'],
            ['drizzle', 'lightweight SQL builder'],
            ['typeorm', 'decorator based ORM'],
            ['prisma', 'schema-first ORM'],
          ],
          'sequelize',
        );
      }
      if (authMode === undefined) {
        const rbac = await askYesNo('Do you need login, roles and permissions (RBAC)?', false);
        authMode = rbac ? 'session' : 'allow-all';
      }
      if (views === undefined) {
        const wantsViews = await askYesNo('Do you want HTML pages rendered by a view engine?', false);
        views = wantsViews
          ? await askChoice(
              'View engine',
              [
                ['ejs', 'recommended, simple and familiar'],
                ['eta', 'fast, EJS-like'],
                ['twig', 'Twig syntax'],
                ['dot', 'minimal templating'],
                ['jsx', 'Preact components'],
              ],
              'ejs',
            )
          : 'none';
      }
      if (dialect === undefined) {
        dialect = await askChoice('Database dialect', dialectChoices(db), defaultDialect(db));
      }
      if (dialect !== 'sqlite' && dbUrl === undefined) dbUrl = await ask('Database URL', '');
      port = options.port ?? (await ask('HTTP port', '3000'));
      pm = options.pm ?? (await askChoice('Package manager', [['npm', 'recommended'], ['pnpm'], ['yarn', 'experimental'], ['bun', 'experimental']], 'npm'));
    }
  }

  if (profile === undefined) {
    views = views ?? 'none';
    authMode = authMode ?? 'allow-all';
  }

  if (profile !== undefined && !profiles.includes(profile)) {
    fail(`unknown profile: ${profile} (have: ${profiles.join(', ')})`);
  }
  if (http !== undefined && !HTTP_ADAPTERS.includes(http)) {
    fail(`unknown http adapter: ${http} (have: ${HTTP_ADAPTERS.join(', ')})`);
  }
  if (db !== undefined && !DB_ADAPTERS.includes(db)) {
    fail(`unknown db adapter: ${db} (have: ${DB_ADAPTERS.join(', ')})`);
  }
  if (profile !== undefined && dialect === undefined) dialect = 'sqlite';
  if (db !== undefined && dialect === undefined) dialect = defaultDialect(db);
  if (!DIALECTS.includes(dialect)) fail(`unknown dialect: ${dialect}`);
  if (views !== undefined && !VIEW_ENGINES.includes(views)) fail(`unknown views engine: ${views}`);
  if (authMode !== undefined && !AUTH_MODES.includes(authMode)) fail(`unknown auth mode: ${authMode}`);
  if (db !== undefined && !DB_DIALECTS[db].includes(dialect)) {
    fail(`${db} does not support dialect ${dialect} (have: ${DB_DIALECTS[db].join(', ')})`);
  }
  if (dialect !== 'sqlite' && dbUrl === undefined) fail('--db-url is required for non-sqlite dialects');

  const stackFlags = [];
  if (profile !== undefined) stackFlags.push('--profile', profile);
  if (http !== undefined) stackFlags.push('--http', http);
  if (db !== undefined) stackFlags.push('--db', db);

  execFileSync(
    'node',
    [
      path.join(target, 'scripts/mount.mjs'),
      '--name',
      name,
      '--slug',
      slug,
      ...stackFlags,
      '--dialect',
      dialect,
      '--port',
      port,
      '--pm',
      pm,
      ...(authMode === undefined ? [] : ['--auth', authMode]),
      ...(views === undefined ? [] : ['--views', views]),
      ...(dbUrl === undefined ? [] : ['--db-url', dbUrl]),
      '--reinit-git',
    ],
    { cwd: target, stdio: 'inherit' },
  );

  if (options.install) {
    console.log(`\nInstalling dependencies with ${pm}...`);
    execFileSync(pm, ['install'], { cwd: target, stdio: 'inherit' });
  }

  console.log(`\nCreated ${name} in ${target}`);
  console.log(`Stack: ${profile ?? `${http} + ${db}`}, auth ${authMode ?? 'from profile'}, views ${views ?? 'from profile'}, dialect ${dialect}`);
  console.log('Next steps:');
  console.log(`  cd ${path.relative(process.cwd(), target) || '.'}`);
  if (!options.install) console.log(`  ${pm} install`);
  console.log(`  ${pm} run db:migrate`);
  console.log(`  ${pm} run dev`);
  console.log(`  ${pm} run ci`);
  console.log('\nDocs: README.md, docs/plan.md, docs/architecture/ and docs/adr/.');
  console.log('Start editing: src/features/ (routes, services, repositories).');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
