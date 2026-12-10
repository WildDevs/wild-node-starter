import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

/**
 * Runs prisma generate when the CLI is installed. Production installs with
 * --omit=dev skip the generation because the client was generated at build
 * time; this keeps postinstall from failing there.
 */
if (!existsSync('node_modules/prisma/package.json')) {
  console.log('prisma CLI not installed; skipping client generation');
  process.exit(0);
}

const binary = process.platform === 'win32' ? 'node_modules/.bin/prisma.cmd' : 'node_modules/.bin/prisma';
const result = spawnSync(
  binary,
  ['generate', '--schema', 'src/adapters/db/prisma/schema.prisma'],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
process.exit(result.status ?? 1);
