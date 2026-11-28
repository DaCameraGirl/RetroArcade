import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'https://dacameragirl.github.io/RetroArcade-3D-Preview';
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ headless: true, executablePath: chromePath, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`${r.status()} ${r.url()}`); });
await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 60000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
const games = [];
for (const id of ['rock-drift','orbit-siege','swarm-strike','sky-shield','critter-crossing']) {
  await page.evaluate(id => window.arcadeQA.enter(id), id);
  await page.waitForFunction(id => window.arcadeQA.state().game?.id === id, id);
  await page.evaluate(() => window.arcadeQA.input.press('fire'));
  await page.waitForTimeout(id === 'swarm-strike' ? 3500 : 1000);
  if (id === 'critter-crossing') await page.waitForFunction(() => window.arcadeQA.state().game?.modelLoaded, undefined, { timeout: 10000 });
  await page.evaluate(() => { window.arcadeQA.input.release('fire'); document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); });
  await page.screenshot({ path: `qa/arcade3d/hosted-${id}.png` });
  const state = await page.evaluate(() => window.arcadeQA.state());
  games.push({ id, mode: state.mode, shotsFired: state.game?.shotsFired, modelLoaded: state.game?.modelLoaded, gpuRenderer: state.renderer.gpuRenderer, fps: state.renderer.fps, gpuMs: state.renderer.gpuMs });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
}
const unknownHdr = await page.request.get(`${base}/arcade/assets/hdri/night.hdr`);
const report = { base, date: new Date().toISOString(), games, unknownHdrStatus: unknownHdr.status(), errors };
await fs.writeFile('qa/arcade3d/hosted-report.json', JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify(report, null, 2));
if (errors.length || games.length !== 5 || games.some(g => g.mode !== 'playing' || (g.id === 'critter-crossing' ? !g.modelLoaded : g.shotsFired < 1)) || report.unknownHdrStatus !== 404) process.exitCode = 1;
