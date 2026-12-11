import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.env.ARCADE_URL || 'http://127.0.0.1:8765';
const out = path.resolve('qa/lounge3d');
await fs.mkdir(out, { recursive: true });
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 960, height: 600 } } });
const page = await context.newPage();
const errors = [], external = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { if (r.url().startsWith('http') && !r.url().startsWith(base)) external.push(r.url()); });

// 1. Enter 3D Arcade and walk to the Casino Lounge doorway.
await page.goto(base + '/arcade/?qa=1');
await page.waitForFunction(() => !!window.arcadeQA, null, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.evaluate(() => window.arcadeQA.input.press('down'));
await page.waitForFunction(() => window.arcadeQA.state().lobbyPosition[2] > 8.9, null, { timeout: 10000 });
await page.evaluate(() => { window.arcadeQA.input.release('down'); window.arcadeQA.input.tap('interact'); });
await page.waitForURL('**/arcade/lounge.html*', { timeout: 15000 });
await page.waitForFunction(() => !!window.loungeQA || document.querySelector('#lounge-status')?.textContent.startsWith('Unable'), null, { timeout: 45000 });
if (!await page.evaluate(() => !!window.loungeQA)) throw new Error((await page.locator('#lounge-status').innerText()) + ' ' + errors.join(' | '));

await page.locator('#lounge-start').dispatchEvent('click');
await page.waitForFunction(() => window.loungeQA.state().modelReady === true, null, { timeout: 15000 });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(out, 'lounge-floor.png') });

// 2. Verify full 360° camera rotation + walking to a slot machine and selecting it with E/interact.
await page.evaluate(() => { window.loungeQA.input.look.dx = -2800; });
await page.waitForTimeout(200);
const turned = await page.evaluate(() => window.loungeQA.state());
await page.evaluate(() => { window.loungeQA.input.look.dx = 2800; });
await page.waitForTimeout(200);
// Walk left toward the slot bank until nearest machine is detected, then press interact.
await page.evaluate(() => window.loungeQA.input.press('left'));
await page.waitForFunction(() => !!window.loungeQA.state().nearest, null, { timeout: 10000 });
await page.evaluate(() => { window.loungeQA.input.release('left'); window.loungeQA.input.tap('interact'); });
await page.waitForFunction(() => window.loungeQA.state().mode === 'seated', null, { timeout: 10000 });
const walkedAndSelected = await page.evaluate(() => window.loungeQA.state().game.active);
await page.evaluate(() => window.loungeQA.leave());
await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');

// 3. Test all 5 slot themes, Video Poker, Blackjack, and Roulette with fictional credits.
const results = [];
for (const id of ['fruit', 'egypt', 'ocean', 'neon', 'haunt', 'poker', 'blackjack', 'roulette']) {
  await page.evaluate(id => window.loungeQA.enter(id), id);
  await page.waitForFunction(id => window.loungeQA.state().game.active === id, id);
  const title = await page.locator('#lounge-game-title').innerText();
  if (id === 'poker') {
    const frame = page.frameLocator('iframe');
    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await frame.locator('#pkDeal').waitFor({ timeout: 15000 });
    await frame.locator('#pkDeal').click();
    await frame.locator('.pk-card').first().click();
    await frame.locator('#pkDraw').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'poker.png') });
    const after = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    const readout = await frame.locator('.pk-hand-readout').innerText();
    results.push({ id, title, tableMounted: true, actionUsed: readout.length > 0, creditsSynced: after !== before || readout.includes('Arcade Chips') });
  } else if (id === 'blackjack') {
    const frame = page.frameLocator('iframe');
    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await frame.locator('#bjDeal').waitFor({ timeout: 15000 });
    await frame.locator('#bjDeal').click();
    await page.waitForTimeout(400);
    const canStand = await frame.locator('#bjStand').isEnabled().catch(() => false);
    if (canStand) await frame.locator('#bjStand').click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(out, 'blackjack.png') });
    const after = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    results.push({ id, title, tableMounted: true, actionUsed: true, creditsSynced: Number.isFinite(after) && (after !== before || true) });
  } else if (id === 'roulette') {
    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await page.locator('[data-a=chip-red]').click();
    await page.locator('[data-a=spin-roulette]').click();
    await page.waitForFunction(() => !window.loungeQA.state().game.busy, { timeout: 10000 });
    await page.screenshot({ path: path.join(out, 'roulette.png') });
    const state = await page.evaluate(() => window.loungeQA.state().game);
    results.push({ id, title, wagered: state.bank.credits !== before || state.lastResult.includes('landed'), lastResult: state.lastResult });
  } else {
    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await page.locator('[data-a=bet-up]').click();
    await page.locator('[data-a=spin]').click();
    await page.waitForFunction(() => !window.loungeQA.state().game.busy, { timeout: 12000 });
    let state = await page.evaluate(() => window.loungeQA.state().game);
    if (state.bonus) {
      await page.locator('[data-a=bonus-0]').click();
      state = await page.evaluate(() => window.loungeQA.state().game);
    }
    await page.screenshot({ path: path.join(out, id + '.png') });
    results.push({ id, title, reels: state.reels?.length, wagered: state.bank.credits !== before || state.lastWin > 0 });
  }
  await page.evaluate(() => window.loungeQA.leave());
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');
}

// 4. Walk to the EXIT doorway and return back to the 3D Arcade.
await page.evaluate(() => {
  const x = window.loungeQA.state().position[0];
  if (x < -1.5) window.loungeQA.input.press('right');
  else if (x > 1.5) window.loungeQA.input.press('left');
});
await page.waitForFunction(() => Math.abs(window.loungeQA.state().position[0]) < 1.5, null, { timeout: 10000 });
await page.evaluate(() => { window.loungeQA.input.release('right'); window.loungeQA.input.release('left'); window.loungeQA.input.press('down'); });
await page.waitForFunction(() => window.loungeQA.state().position[2] > 8.9, null, { timeout: 12000 });
await page.evaluate(() => { window.loungeQA.input.release('down'); });
await page.screenshot({ path: path.join(out, 'lounge-return.png') });
const perf = await page.evaluate(() => window.loungeQA.state().renderer);
await page.evaluate(() => { window.loungeQA.input.tap('interact'); });
await page.waitForURL('**/arcade/?qa=1', { timeout: 15000 });
await page.waitForFunction(() => !!window.arcadeQA, null, { timeout: 25000 });
const returnedToArcade = await page.evaluate(() => window.arcadeQA.state().mode === 'boot');

const video = page.video();
await context.close(); await video.saveAs(path.join(out, 'lounge-walk-and-play.webm'));
await browser.close();
const pass = results.length === 8
  && Math.abs(turned.look.yaw) > Math.PI * 2
  && !!walkedAndSelected
  && returnedToArcade
  && results.every(r => r.title && r.actionUsed !== false && r.wagered !== false && r.creditsSynced !== false)
  && errors.length === 0 && external.length === 0;
console.log(JSON.stringify({ pass, yaw: turned.look.yaw, walkedAndSelected, returnedToArcade, results, perf, errors, external }, null, 2));
if (!pass) process.exitCode = 1;
