// Catalog deduplication + Memory Matrix gameplay QA.
// Verifies: no dedicated-facility game is duplicated as a cabinet, the retired
// Turbo Drift GP duplicate is gone from launchers, every facility game still
// launches, and Memory Matrix plays through rounds, a loss and a restart using
// real keyboard input, then returns to the hub. Screenshots go to qa/catalog.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try { const data = await fs.readFile(filePath); res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' }); res.end(data); }
  catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const outDir = path.resolve('qa/catalog');
// Software-rendered CI runs at a few fps, so waits scale up there.
const SLOW = process.env.CI ? 4 : 1;
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: path.join(outDir, 'videos'), size: { width: 1280, height: 720 } } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
const assert = (c, m) => { if (!c) throw new Error('ASSERTION FAILED: ' + m); };
const st = () => page.evaluate(() => window.arcadeQA.state());
const report = { catalog: {}, facilities: {}, memoryMatrix: {}, errors };

async function toLobby() {
  if ((await st()).mode !== 'lobby') {
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 * SLOW });
  }
}
async function enter(id) {
  await toLobby();
  await page.evaluate(g => window.arcadeQA.enter(g), id);
  await page.waitForFunction(g => window.arcadeQA.state().game?.id === g, id, { timeout: 12000 * SLOW });
}
async function tap(key) { await page.keyboard.down(key); await page.waitForTimeout(110); await page.keyboard.up(key); await page.waitForTimeout(70); }
async function selectTile(idx) {
  for (let guard = 0; guard < 20; guard++) {
    const g = (await st()).game; const tx = idx % g.size, tz = Math.floor(idx / g.size);
    const [cx, cz] = g.cursor;
    if (cx === tx && cz === tz) break;
    if (cx < tx) await tap('ArrowRight'); else if (cx > tx) await tap('ArrowLeft');
    else if (cz < tz) await tap('ArrowDown'); else await tap('ArrowUp');
  }
  await tap('Space');
}
async function waitInput() { await page.waitForFunction(() => { const g = window.arcadeQA.state().game; return g && (g.phase === 'input' || g.state === 'over'); }, undefined, { timeout: 20000 * SLOW }); }

try {
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar').disabled, undefined, { timeout: 30000 * SLOW });
  await page.locator('#boot-avatar').click();
  await page.waitForSelector('#av-preview', { timeout: 10000 * SLOW });
  await page.locator('[data-a="save-play"]').click();
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 * SLOW });

  const cat = await page.evaluate(async () => {
    const d = await import('/arcade/js/data.js');
    return { games: d.GAMES.map(g => g.id), cabinets: d.CABINET_GAMES.map(g => g.id), facilities: d.GAMES.filter(g => g.facility).map(g => g.id) };
  });
  assert(cat.games.length === 30 && new Set(cat.games).size === 30, 'catalog must have 30 distinct games');
  assert(!cat.games.includes('turbo-drift-gp'), 'Turbo Drift GP duplicate must be retired');
  assert(cat.cabinets.every(id => !cat.facilities.includes(id)), 'no facility game may also be a cabinet');
  report.catalog = { games: cat.games.length, cabinets: cat.cabinets.length, facilities: cat.facilities };
  await page.screenshot({ path: path.join(outDir, 'lobby.png') });

  for (const id of cat.facilities) {
    await enter(id);
    report.facilities[id] = 'launched';
  }
  await toLobby();
  await page.evaluate(() => window.arcadeQA.enter('turbo-drift-gp'));
  await page.waitForTimeout(600);
  assert((await st()).mode === 'lobby', 'retired id must not launch anything');

  // Memory Matrix: play real rounds with the keyboard.
  await enter('memory-matrix');
  let rounds = 0;
  for (; rounds < 3; rounds++) {
    await waitInput();
    if (rounds === 0) await page.screenshot({ path: path.join(outDir, 'memory-matrix-input.png') });
    const seq = (await st()).game.sequence;
    for (const i of seq) await selectTile(i);
    await page.waitForFunction(r => (window.arcadeQA.state().game?.level || 0) > r + 1, rounds, { timeout: 8000 * SLOW });
  }
  const mid = (await st()).game;
  assert(mid.score > 0 && mid.mistakes === 0 && mid.level === 4, `expected round 4 with score, got ${JSON.stringify(mid)}`);
  await waitInput();
  assert((await st()).game.size === 4, 'grid grows to 4x4 at round 4');
  await page.screenshot({ path: path.join(outDir, 'memory-matrix-4x4.png') });
  report.memoryMatrix.afterThreeRounds = { score: mid.score, level: mid.level };

  // Lose all lives with deliberate wrong picks.
  for (let k = 0; k < 3; k++) {
    await waitInput();
    const g = (await st()).game; if (g.state === 'over') break;
    const wrong = (g.sequence[g.inputIdx] + 1) % (g.size * g.size);
    await selectTile(wrong);
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => window.arcadeQA.state().game?.state === 'over', undefined, { timeout: 8000 * SLOW });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, 'memory-matrix-gameover.png') });
  report.memoryMatrix.loss = 'game over after 3 mistakes';
  const save = page.getByRole('button', { name: /save/i });
  if (await save.isVisible().catch(() => false)) { await save.click(); await page.waitForTimeout(700); }
  await page.screenshot({ path: path.join(outDir, 'memory-matrix-results.png') });
  report.memoryMatrix.resultButtons = await page.locator('#modal button').allTextContents().catch(() => []);
  const again = page.locator('#modal button').filter({ hasText: /again|retry|restart/i }).first();
  if (await again.isVisible().catch(() => false)) {
    await again.click();
    await waitInput();
    const g = (await st()).game;
    assert(g.level === 1 && g.score === 0 && g.lives === 3, 'Play Again restarts a fresh run');
    report.memoryMatrix.restart = 'play again reset to round 1';
  }

  // Restart path: re-enter several times and compare renderer memory for leaks.
  await toLobby();
  const before = (await st()).renderer.info;
  for (let k = 0; k < 4; k++) { await enter('memory-matrix'); await waitInput(); await toLobby(); }
  const after = (await st()).renderer.info;
  report.memoryMatrix.leakCheck = { before, after };
  assert(after.geometries - before.geometries < 40 && after.textures - before.textures < 20, `possible leak ${JSON.stringify({ before, after })}`);
  assert((await st()).mode === 'lobby', 'returns to the hub');

  assert(errors.length === 0, 'browser errors: ' + errors.join(' | '));
  report.pass = true;
} catch (e) {
  report.pass = false; report.failure = String(e.message || e);
  await page.screenshot({ path: path.join(outDir, 'failure.png') }).catch(() => {});
} finally {
  await context.close(); await browser.close(); server.close();
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}
