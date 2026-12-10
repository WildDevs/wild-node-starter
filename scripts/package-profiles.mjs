#!/usr/bin/env node
/**
 * Builds one ready-to-run ZIP per profile plus a SHA256SUMS file. Used by the
 * release workflow and locally:
 *
 *   node scripts/package-profiles.mjs --out dist-artifacts
 *
 * Each archive contains the mounted template (rebranded, .env written) with a
 * generic project name, so adopters can rename later or use it as-is.
 * A minimal store-only ZIP writer keeps this dependency-free.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');

function fail(message) {
  console.error(`package-profiles: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { out: 'dist-artifacts' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') {
      options.out = argv[i + 1];
      if (options.out === undefined) fail('missing value for --out');
      i += 1;
    } else {
      fail(`unknown argument: ${argv[i]}`);
    }
  }
  return options;
}

// --- minimal ZIP (stored entries, no compression) -------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function walk(dir, base = dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, files);
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return files;
}

function writeZip(srcDir, prefix, zipPath) {
  const entries = [];
  const localParts = [];
  let offset = 0;
  const dosTime = 12 << 11;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 10;

  for (const relative of walk(srcDir).sort()) {
    const data = readFileSync(path.join(srcDir, relative));
    const name = Buffer.from(`${prefix}/${relative}`, 'utf8');
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    entries.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralSize = entries.reduce((size, part) => size + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length / 2, 8);
  end.writeUInt16LE(entries.length / 2, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  writeFileSync(zipPath, Buffer.concat([...localParts, ...entries, end]));
}

// --- packaging ------------------------------------------------------------

function copyTrackedFiles(destination) {
  const listing = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'buffer' });
  for (const relative of listing.toString('utf8').split('\0')) {
    if (relative === '') continue;
    const from = path.join(ROOT, relative);
    try {
      if (!statSync(from).isFile()) continue;
    } catch {
      continue;
    }
    const to = path.join(destination, relative);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(from));
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(ROOT, options.out);
  mkdirSync(outDir, { recursive: true });

  const profiles = readdirSync(path.join(ROOT, 'profiles'))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();
  if (profiles.length === 0) fail('no profiles found');

  const sums = [];
  for (const profile of profiles) {
    const work = mkdtempSync(path.join(tmpdir(), `profile-${profile}-`));
    try {
      copyTrackedFiles(work);
      execFileSync(
        'node',
        [
          path.join(work, 'scripts/mount.mjs'),
          '--name',
          'Wild Node Starter',
          '--slug',
          `wild-node-starter-${profile}`,
          '--profile',
          profile,
          '--port',
          '3000',
          '--pm',
          'npm',
        ],
        { cwd: work, stdio: 'pipe' },
      );
      const zipName = `wild-node-starter-${profile}.zip`;
      writeZip(work, `wild-node-starter-${profile}`, path.join(outDir, zipName));
      const hash = createHash('sha256')
        .update(readFileSync(path.join(outDir, zipName)))
        .digest('hex');
      sums.push(`${hash}  ${zipName}`);
      console.log(`built ${zipName}`);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  writeFileSync(path.join(outDir, 'SHA256SUMS'), `${sums.join('\n')}\n`, 'utf8');
  console.log(`wrote ${path.join(options.out, 'SHA256SUMS')}`);
}

main();
