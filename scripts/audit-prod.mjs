import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

/**
 * Production dependency audit that also works for pnpm projects, where no
 * package-lock.json exists. It generates a lockfile-only npm tree first (no
 * scripts, no install) and then audits production dependencies.
 */
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (!existsSync('package-lock.json')) {
  const generate = spawnSync(
    npm,
    ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
    { stdio: 'inherit' },
  );
  if (generate.status !== 0) process.exit(generate.status ?? 1);
}

const audit = spawnSync(npm, ['audit', '--omit=dev', '--audit-level=high'], {
  stdio: 'inherit',
});
process.exit(audit.status ?? 1);
