// Shared helpers for the play-test scripts: serve game/ locally, open it in headless Chromium with every
// non-local request blocked, and collect console errors and failed requests.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const repo = fileURLToPath(new URL('..', import.meta.url));

export async function startServer(port) {
  const proc = spawn(process.execPath, ['serve.ts'], { cwd: repo, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve) => proc.stdout.once('data', resolve));
  return proc;
}

export async function openGame(port, { query = '', width = 1024, height = 640, scale = 1 } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  const page = await context.newPage();
  const problems = { console: [], external: [], failed: [] };
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`http://localhost:${port}/`) || url.startsWith('data:')) return route.continue();
    problems.external.push(url);
    return route.abort();
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.console.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.console.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.failed.push(r.url()));
  await page.goto(`http://localhost:${port}/${query}`);
  await page.waitForFunction(() => window.__lanternwake !== undefined);
  return { browser, page, problems };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function state(page) {
  return page.evaluate(() => ({ scene: window.__lanternwake.scene, s: window.__lanternwake.state, c: window.__lanternwake.campaign }));
}

/** Hold a key for a while, as a player would. */
export async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await sleep(ms);
  await page.keyboard.up(key);
}
