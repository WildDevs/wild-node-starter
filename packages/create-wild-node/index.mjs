#!/usr/bin/env node
/**
 * create-wild-node: scaffolds a project from the Wild Node Starter template.
 *
 * Non-interactive:
 *   node index.mjs --name "My App" --slug my-app --profile fastify-sequelize
 *
 * Interactive (TTY): prompts for name, slug and profile after fetching the
 * template profile list. Sources: a local directory, a git URL, or the
 * default GitHub repository.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';

const DEFAULT_SOURCE = 'https://github.com/WildDevs/wild-node-starter.git';
const SKIP = new Set(['.git', 'node_modules', 'dist', 'coverage', 'dist-artifacts', 'data']);

function fail(message) {
  console.error(`create-wild-node: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { install: true };
  const flags = new Set([
    '--name',
    '--slug',
    '--profile',
    '--dialect',
    '--port',
    '--pm',
    '--source',
    '--target',
    '--views',
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-install') options.install = false;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (flags.has(arg)) {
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

function copyTemplate(sourceDir, targetDir) {
  cpSync(sourceDir, targetDir, {
    recursive: true,
    filter: (src) => {
      const name = path.basename(src);
      return !SKIP.has(name);
    },
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: create-wild-node [project-dir] [options]

Options:
  --name <name>        project title
  --slug <slug>        package/repository name (default: slug of the name)
  --profile <name>     profile from the template (default: fastify-sequelize)
  --dialect <dialect>  sqlite | postgres | mysql | mariadb (default: sqlite)
  --port <port>        HTTP port (default: 3000)
  --pm <pm>            npm | pnpm | yarn | bun (default: npm)
  --views <engine>     ejs | eta | twig | dot | jsx (default: none)
  --source <dir|url>   template source (default: WildDevs/wild-node-starter)
  --target <dir>       target directory (default: ./<slug>)
  --no-install         skip dependency installation
  --help`);
    return;
  }

  const source = options.source ?? DEFAULT_SOURCE;
  if (!isGitSource(source) && !existsSync(source)) fail(`source not found: ${source}`);

  let name = options.name;
  let about = options.dir;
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

  const dialect = options.dialect ?? 'sqlite';
  if (!['sqlite', 'postgres', 'mysql', 'mariadb'].includes(dialect)) {
    fail(`unknown dialect: ${dialect}`);
  }
  const port = options.port ?? '3000';
  const pm = options.pm ?? 'npm';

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
  let profile = options.profile;
  if (profile === undefined) {
    if (!process.stdin.isTTY) fail('--profile is required in non-interactive mode');
    console.log('Available profiles:');
    for (const entry of profiles) console.log(`  - ${entry}`);
    profile = await ask('Profile', 'fastify-sequelize');
  }
  if (!profiles.includes(profile)) fail(`unknown profile: ${profile} (have: ${profiles.join(', ')})`);

  execFileSync(
    'node',
    [
      path.join(target, 'scripts/mount.mjs'),
      '--name',
      name,
      '--slug',
      slug,
      '--profile',
      profile,
      '--dialect',
      dialect,
      '--port',
      port,
      '--pm',
      pm,
      ...(options.views === undefined ? [] : ['--views', options.views]),
      '--reinit-git',
    ],
    { cwd: target, stdio: 'inherit' },
  );

  if (options.install) {
    console.log(`\nInstalling dependencies with ${pm}...`);
    execFileSync(pm, ['install'], { cwd: target, stdio: 'inherit' });
  }

  console.log(`\nCreated ${name} in ${target}`);
  console.log('Next steps:');
  console.log(`  cd ${path.relative(process.cwd(), target) || '.'}`);
  if (!options.install) console.log(`  ${pm} install`);
  console.log(`  ${pm} run db:migrate`);
  console.log(`  ${pm} run dev`);
  console.log(`  ${pm} run ci`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
