import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = process.cwd();
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const server = http.createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0];
  const file = path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
  try { res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(await fs.readFile(file)); }
  catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const state = () => page.evaluate(() => window.arcadeQA.state().game);
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const evidence = path.join(root, 'qa', 'gameplay-evidence', 'pinball-controls');
await fs.mkdir(evidence, { recursive: true });

try {
  await page.goto(`http://127.0.0.1:${server.address().port}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await page.evaluate(() => window.arcadeQA.enter('cosmic-pinball'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'cosmic-pinball');
  await page.keyboard.down('Space');
  await page.waitForTimeout(220);
  const held = await state();
  assert(held.inPlunger && held.shotsFired === 0, `Held launcher fired early: ${JSON.stringify(held)}`);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 1);
  const launched = await state();
  assert(!launched.inPlunger, 'Ball did not leave plunger lane');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
  }
  const flipped = await state();
  assert(flipped.shotsFired === 1, `Flipper inputs counted as extra launches: ${JSON.stringify(flipped)}`);
  await page.screenshot({ path: path.join(evidence, 'playfield-desktop.png') });
  await page.evaluate(() => window.arcadeQA.restart());
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(evidence, 'playfield-mobile.png') });
  assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
  const report = { heldShots: held.shotsFired, releasedShots: launched.shotsFired, afterFlipperInputs: flipped.shotsFired,
    rapidLaunchShots: (await state()).shotsFired, errors };
  await fs.writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context.close(); await browser.close(); await new Promise(resolve => server.close(resolve));
}
