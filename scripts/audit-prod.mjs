import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

/**
 * Production dependency audit that works across package managers:
 * - pnpm projects use pnpm audit (npm audit crashes on pnpm's symlink tree)
 * - npm projects generate a lockfile-only tree when no package-lock exists
 * - yarn/bun are experimental and skipped with a warning
 */
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const yarn = process.platform === 'win32' ? 'yarn.cmd' : 'yarn';

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  return result.status ?? 1;
}

const agent = process.env.npm_config_user_agent ?? '';
const usesPnpm = existsSync('pnpm-lock.yaml') || agent.startsWith('pnpm');
const usesYarn = existsSync('yarn.lock') || agent.startsWith('yarn');
const usesBun = existsSync('bun.lockb') || agent.startsWith('bun');

if (usesPnpm) {
  process.exit(run(pnpm, ['audit', '--prod', '--audit-level', 'high']));
}
if (usesYarn || usesBun) {
  console.log('yarn/bun production audit is not supported by this wrapper; see the security workflow');
  process.exit(0);
}

if (!existsSync('package-lock.json')) {
  const generate = run(npm, [
    'install',
    '--package-lock-only',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
  ]);
  if (generate !== 0) process.exit(generate);
}

process.exit(run(npm, ['audit', '--omit=dev', '--audit-level=high']));
