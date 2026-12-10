#!/usr/bin/env node
/**
 * Vendors the instruction layer of wild-agentic-starter (AGENTS.md, docs/rules,
 * docs/ai and the tool bridge files) into this repository and records a
 * checksum manifest for drift detection.
 *
 * Usage:
 *   node scripts/add-agent-kit.mjs --source ../wild-agentic-starter
 *   node scripts/add-agent-kit.mjs --source https://github.com/WildDevs/wild-agentic-starter
 *   node scripts/add-agent-kit.mjs --check
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST = path.join(ROOT, '.agent-kit.json');
const LAYER = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  'QWEN.md',
  'CONVENTIONS.md',
  '.github/copilot-instructions.md',
  'docs/rules',
  'docs/ai',
];

function fail(message) {
  console.error(`agent-kit: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source') {
      options.source = argv[i + 1];
      if (options.source === undefined) fail('missing value for --source');
      i += 1;
    } else if (arg === '--check') {
      options.check = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      fail(`unknown argument: ${arg}`);
    }
  }
  return options;
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function walk(dir, base = dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, files);
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return files;
}

function check() {
  if (!existsSync(MANIFEST)) fail(`manifest not found: ${path.relative(ROOT, MANIFEST)}`);
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const drifted = [];
  for (const [file, expected] of Object.entries(manifest.files)) {
    const full = path.join(ROOT, file);
    if (!existsSync(full)) drifted.push(`missing: ${file}`);
    else if (sha256(full) !== expected) drifted.push(`modified: ${file}`);
  }
  if (drifted.length > 0) {
    console.error('agent-kit: instruction layer drifted from the manifest:');
    for (const entry of drifted) console.error(`  ${entry}`);
    console.error('Re-run without --check to re-vendor, or update the manifest deliberately.');
    process.exit(1);
  }
  console.log(`agent-kit: OK (${Object.keys(manifest.files).length} files match the manifest)`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log('usage: node scripts/add-agent-kit.mjs --source <dir|git-url> | --check');
    return;
  }
  if (options.check) {
    check();
    return;
  }

  let source = options.source ?? path.resolve(ROOT, '..', 'wild-agentic-starter');
  let cleanup;
  let commit;

  if (source.startsWith('http') || source.startsWith('git@')) {
    const temp = mkdtempSync(path.join(tmpdir(), 'agent-kit-'));
    execFileSync('git', ['clone', '--depth', '1', source, temp], { stdio: 'ignore' });
    source = temp;
    cleanup = () => rmSync(temp, { recursive: true, force: true });
  }
  if (!existsSync(source)) fail(`source not found: ${source}`);

  try {
    commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    commit = 'no-git';
  }

  const files = {};
  for (const entry of LAYER) {
    const from = path.join(source, entry);
    if (!existsSync(from)) continue;
    const to = path.join(ROOT, entry);
    cpSync(from, to, { recursive: true });
    const list = readdirSync(from, { withFileTypes: true }).some((child) => child.isDirectory())
      ? walk(from)
      : [''];
    for (const rel of list) files[rel === '' ? entry : `${entry}/${rel}`] = sha256(path.join(ROOT, entry, rel));
  }

  const manifest = {
    source: options.source ?? 'local checkout',
    commit,
    syncedAt: new Date().toISOString(),
    files,
  };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`agent-kit: vendored ${Object.keys(files).length} files from ${commit.slice(0, 12)}`);
  console.log('agent-kit: instruction layer only; the kit forge CI and issue templates were not copied');
  if (cleanup !== undefined) cleanup();
}

main();
