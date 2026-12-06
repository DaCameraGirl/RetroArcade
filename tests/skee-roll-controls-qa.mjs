import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = process.cwd();
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };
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
const evidence = process.env.ARCADE_SKEE_EVIDENCE || path.join(root, 'qa', 'gameplay-evidence', 'skee-roll-controls');
await fs.mkdir(evidence, { recursive: true });

try {
  await page.goto(`http://127.0.0.1:${server.address().port}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await page.evaluate(() => window.arcadeQA.enter('skee-roll-blitz'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'skee-roll-blitz');
  await page.keyboard.down('Space');
  await page.waitForTimeout(250);
  const held = await state();
  assert(held.state === 'aim' && held.shotsFired === 0, `Held input rolled early: ${JSON.stringify(held)}`);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 1);
  const launched = await state();
  assert(launched.state !== 'aim', 'Ball did not enter lane');
  await page.evaluate(() => { window.arcadeQA.skipRender = true; });
  await page.waitForFunction(() => window.arcadeQA.state().game?.lives === 8, undefined, { timeout: 30000 });
  await page.evaluate(() => { window.arcadeQA.skipRender = false; });
  const settled = await state();
  assert(settled.shotsFired === 1 && settled.state === 'aim' &&
    settled.score === (settled.lastPocket?.points ?? 0),
    `First roll did not settle once: ${JSON.stringify(settled)}`);
  await page.screenshot({ path: path.join(evidence, 'lane-desktop.png') });

  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 2);
  await page.evaluate(() => { window.arcadeQA.skipRender = true; });
  await page.waitForFunction(() => window.arcadeQA.state().game?.lives === 7, undefined, { timeout: 30000 });
  await page.evaluate(() => { window.arcadeQA.skipRender = false; });
  const second = await state();
  assert(second.shotsFired === 2 && second.state === 'aim', `Rapid tap caused duplicate or missing roll: ${JSON.stringify(second)}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(evidence, 'lane-mobile.png') });
  await page.evaluate(() => { window.arcadeQA.skipRender = true; });
  const roll = page.locator('[data-skee-roll]');
  const power = page.locator('[data-skee-power]');
  for (let shot = 3; shot <= 9; shot++) {
    await power.evaluate(input => {
      input.value = '38';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await roll.tap();
    await page.waitForFunction(expected => window.arcadeQA.state().game?.shotsFired === expected, shot, { timeout: 10000 });
    await page.waitForFunction(expected => {
      const game = window.arcadeQA.state().game;
      return game?.shotsFired === expected && game.state === 'aim' &&
        (expected < 9 ? game.lives === 9 - expected : game.level === 2);
    }, shot, { timeout: 30000 });
  }
  await page.evaluate(() => { window.arcadeQA.skipRender = false; });
  const nextRound = await state();
  assert(nextRound.level === 2 && nextRound.lives === 6 && nextRound.shotsFired === 9,
    `Nine real rolls did not advance the round correctly: ${JSON.stringify(nextRound)}`);
  await page.screenshot({ path: path.join(evidence, 'round-two-mobile.png') });
  assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
  const report = { heldShots: held.shotsFired, firstScore: settled.score, firstBallsLeft: settled.lives,
    rapidShots: second.shotsFired, secondBallsLeft: second.lives, roundTwoScore: nextRound.score,
    roundTwoBalls: nextRound.lives, mobileAspect: nextRound.cameraAspect, errors };
  await fs.writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context.close(); await browser.close(); await new Promise(resolve => server.close(resolve));
}
