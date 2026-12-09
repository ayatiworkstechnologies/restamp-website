#!/usr/bin/env node
/**
 * Playwright test server (used by playwright.config.ts `webServer`).
 *
 * Builds and serves a PRODUCTION build of the current working tree from an
 * isolated temp copy, so it never shares `.next` with a developer's
 * `next dev` (usually on :3000) and never rewrites tracked files (Next edits
 * tsconfig.json for a custom distDir). Production mode also avoids per-route
 * dev compilation delays and the dev error overlay.
 *
 * The copy keeps the project's .env / .env.local, so the build talks to the
 * same backend as local development (NEXT_PUBLIC_API_URL).
 *
 *   E2E_PORT  port to serve on (default 3001)
 */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.E2E_PORT || '3001';
const work = path.join(tmpdir(), `restamp-website-e2e-${port}`);
const SKIP = new Set(['.next', 'node_modules', '.git', 'test-results', 'playwright-report', 'blob-report']);

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
cpSync(root, work, {
  recursive: true,
  filter: (src) => !SKIP.has(path.relative(root, src).split(path.sep)[0]),
});
if (!existsSync(path.join(root, 'node_modules'))) {
  console.error('[e2e-server] node_modules missing: run npm install first');
  process.exit(1);
}
symlinkSync(path.join(root, 'node_modules'), path.join(work, 'node_modules'), 'dir');

const next = path.join(work, 'node_modules', '.bin', 'next');
const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' };
console.log(`[e2e-server] building ${work}`);
const build = spawnSync(next, ['build'], { cwd: work, env, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

console.log(`[e2e-server] starting on :${port}`);
const server = spawn(next, ['start', '-p', port], { cwd: work, env, stdio: 'inherit' });
const stop = () => server.kill('SIGTERM');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));
