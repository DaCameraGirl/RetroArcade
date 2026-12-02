import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.env.ARCADE_URL || 'http://127.0.0.1:8765';
const out = path.resolve('qa/arcade3d');
await fs.mkdir(out, { recursive: true });
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', ...(process.env.ARCADE_SWIFTSHADER ? ['--use-gl=angle', '--use-angle=swiftshader'] : [])] });
const errors = [], results = [], assertions = [], mechanicChecks = [], externalRequests = [], audioChecks = [];
let skyBatterySwitch = false;
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('request', r => { if (r.url().startsWith('http') && !r.url().startsWith(base)) externalRequests.push(r.url()); });
page.on('pageerror', e => errors.push(e.stack || String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(`${m.text()} (${m.location().url})`); });
await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.arcadeQA || document.querySelector('#boot-status')?.textContent.includes('Unable'), { timeout: 45000 });
const bootStatus = await page.locator('#boot-status').innerText();
if (!await page.evaluate(() => !!window.arcadeQA)) throw new Error(`Boot failed: ${bootStatus}\n${errors.join('\n')}`);
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForTimeout(2200);
await page.screenshot({ path: path.join(out, 'lobby.png') });
const ids = ['spore-runner','brick-blitz','rock-drift','orbit-siege','swarm-strike','sky-shield','critter-crossing','garden-wyrm','pyramid-pogo','burrow-blaster','girder-gauntlet','feather-fury','sky-joust','garden-of-doom','whack-a-bot'];
for (const id of ids) {
  await page.evaluate(id => window.arcadeQA.enter(id), id);
  await page.waitForFunction(id => window.arcadeQA.state().game?.id === id, id, { timeout: 15000 });
  const audioNow = await page.evaluate(() => window.arcadeQA.state().audio);
  audioChecks.push({ id, running: audioNow.state === 'running', music: audioNow.musicSources === 1, musicId: audioNow.musicId });
  const before = await page.evaluate(() => window.arcadeQA.state());
  if (id === 'swarm-strike') {
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing');
    const captured = await page.evaluate(() => { const before = window.arcadeQA.state().game.lives; const triggered = window.arcadeQA.capture(); const game = window.arcadeQA.state().game; return triggered && game.captured && game.lives === before - 1; });
    mechanicChecks.push({ id, pass: captured });
  }
  await page.evaluate(() => window.arcadeQA.input.press('fire'));
  await page.waitForTimeout(900);
  await page.evaluate(() => window.arcadeQA.input.release('fire'));
  if (id === 'critter-crossing') {
    await page.waitForFunction(() => window.arcadeQA.state().game?.modelLoaded, undefined, { timeout: 8000 });
    await page.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
    await page.screenshot({ path: path.join(out, `${id}.png`) });
  }
  if (['spore-runner', 'critter-crossing', 'pyramid-pogo', 'girder-gauntlet'].includes(id)) {
    await page.evaluate(id => window.arcadeQA.input.press(id === 'pyramid-pogo' ? 'right' : 'up'), id);
    await page.waitForTimeout(id === 'pyramid-pogo' ? 350 : 450);
    await page.evaluate(id => window.arcadeQA.input.release(id === 'pyramid-pogo' ? 'right' : 'up'), id);
  }
  await page.waitForTimeout(750);
  if (id === 'burrow-blaster') {
    await page.evaluate(() => window.arcadeQA.input.press('right'));
    await page.waitForTimeout(650);
    await page.evaluate(() => { window.arcadeQA.input.release('right'); window.arcadeQA.input.press('up'); });
    await page.waitForTimeout(650);
    await page.evaluate(() => window.arcadeQA.input.release('up'));
  }
  if (id === 'rock-drift') await page.waitForTimeout(1100);
  if (id === 'swarm-strike') {
    await page.waitForFunction(() => window.arcadeQA.state().game?.leadModels > 0, undefined, { timeout: 8000 });
    await page.waitForFunction(() => window.arcadeQA.state().game?.diving > 0, undefined, { timeout: 8000 });
  }
  await page.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  if (id !== 'critter-crossing') await page.screenshot({ path: path.join(out, `${id}.png`) });
  const after = await page.evaluate(() => window.arcadeQA.state());
  if (id === 'garden-wyrm') mechanicChecks.push({ id, pass: after.game.worms >= 1 && after.game.segments >= 6 && after.game.mushrooms >= 1 });
  if (id === 'rock-drift') mechanicChecks.push({ id, pass: after.game.saucers > 0 && after.game.saucerShotsFired > 0 });
  if (id === 'pyramid-pogo') mechanicChecks.push({ id, pass: after.game.availableDiscs === 2 && after.game.pogoHops > 0 && after.game.pogoRow > 0 });
  if (id === 'burrow-blaster') mechanicChecks.push({ id, pass: after.game.tunnelsDug > 0 && after.game.soilCells < 90 });
  if (id === 'girder-gauntlet') {
    await page.waitForFunction(() => window.arcadeQA.state().game?.catVisible, undefined, { timeout: 8000 });
    const beforeLives = after.game.lives;
    await page.evaluate(() => { window.arcadeQA.hammer(); window.arcadeQA.barrel(); });
    await page.waitForFunction(() => window.arcadeQA.state().game?.hammerHits > 0, undefined, { timeout: 2000 });
    const powered = await page.evaluate(() => window.arcadeQA.state().game);
    mechanicChecks.push({ id, pass: after.game.jumpCount > 0 && after.game.climbDistance > 0 && after.game.barrels > 0 && powered.catVisible && powered.hammerHits > 0 && powered.lives === beforeLives });
  }
  if (id === 'sky-shield') {
    await page.evaluate(() => window.arcadeQA.input.tap('alt'));
    await page.waitForFunction(() => window.arcadeQA.state().game?.selected === 2, undefined, { timeout: 2000 });
    skyBatterySwitch = true;
  }
  if (id === 'feather-fury') mechanicChecks.push({ id, pass: after.game.shotsFired > 0 && after.game.blocks >= 1 });
  if (id === 'sky-joust') mechanicChecks.push({ id, pass: after.game.shotsFired > 0 && after.game.enemies >= 1 });
  if (id === 'garden-of-doom') mechanicChecks.push({ id, pass: after.game.plants >= 1 && after.game.shotsFired >= 1 });
  if (id === 'whack-a-bot') mechanicChecks.push({ id, pass: after.game.holes >= 9 && after.game.shotsFired >= 1 });
  const changed = after.game.score !== before.game.score || after.game.bullets !== before.game.bullets || after.game.shotsFired !== before.game.shotsFired ||
    after.game.player.some((v, i) => Math.abs(v - before.game.player[i]) > .05) || after.game.lives !== before.game.lives;
  assertions.push({ id, gameplayChanged: changed });
  results.push({ id, before: before.game, after: after.game, frameMs: after.renderer.frameMs, fps: after.renderer.fps, gpuMs: after.renderer.gpuMs, gpuRenderer: after.renderer.gpuRenderer, gpuTimerSupported: after.renderer.gpuTimerSupported, dpr: after.renderer.dpr, geometries: after.renderer.info.geometries, textures: after.renderer.info.textures });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 15000 });
}
await page.evaluate(() => window.arcadeQA.enter('brick-blitz'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'brick-blitz');
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
const hiddenPaused = await page.evaluate(() => window.arcadeQA.state().paused && window.arcadeQA.state().game.state === 'paused');
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.querySelector('#modal [data-a=exit]')?.click(); });
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
const geometrySamples = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.arcadeQA.enter('brick-blitz'));
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing');
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  geometrySamples.push(await page.evaluate(() => window.arcadeQA.state().renderer.info.geometries));
}
const geometryStable = Math.max(...geometrySamples) - Math.min(...geometrySamples) === 0;
await page.evaluate(() => window.arcadeQA.enter('spore-runner'));
await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing');
await page.evaluate(() => window.arcadeQA.input.press('up'));
await page.waitForTimeout(600);
await page.evaluate(() => { window.arcadeQA.input.release('up'); window.arcadeQA.finish(); });
await page.waitForFunction(() => document.querySelector('#modal h2')?.textContent.includes('GAME OVER') || document.querySelector('#modal h2')?.textContent.includes('NEW HIGH SCORE'));
if (await page.locator('#modal h2').innerText() === 'NEW HIGH SCORE') await page.locator('#modal [data-a=ok]').dispatchEvent('click');
await page.waitForFunction(() => document.querySelector('#modal h2')?.textContent.includes('GAME OVER'));
await page.locator('#modal [data-a=exit]').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
const ticketAfterGame = await page.evaluate(async () => (await import('/arcade/js/core/save.js')).Save.data.tickets);
await page.evaluate(async () => { const { Save } = await import('/arcade/js/core/save.js'); const { UI } = await import('/arcade/js/core/ui.js'); Save.addTickets(40); UI.prizes(); });
await page.locator('#modal [data-p=duck]').dispatchEvent('click');
const prizeOwned = await page.evaluate(async () => (await import('/arcade/js/core/save.js')).Save.ownsPrize('duck'));
await page.locator('#modal [data-a=close]').dispatchEvent('click');
await page.evaluate(() => localStorage.setItem('retroarcade3d_v1', '{broken'));
await page.reload();
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
const corruptSaveBoot = await page.evaluate(() => window.arcadeQA.state().mode === 'boot');
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
mobile.on('pageerror', e => errors.push('mobile: ' + String(e)));
await mobile.goto(`${base}/arcade/?qa=1`);
await mobile.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await mobile.locator('#boot-start').dispatchEvent('click');
const stickBox = await mobile.locator('#stick').boundingBox();
await mobile.mouse.move(stickBox.x + 15, stickBox.y + stickBox.height / 2);
await mobile.mouse.down();
await mobile.waitForFunction(() => !!window.arcadeQA.state().nearest, undefined, { timeout: 10000 });
await mobile.mouse.up();
const useBox = await mobile.locator('#btn-use').boundingBox();
await mobile.touchscreen.tap(useBox.x + useBox.width / 2, useBox.y + useBox.height / 2);
await mobile.waitForFunction(() => window.arcadeQA.state().mode === 'playing', undefined, { timeout: 15000 });
const mobileState = await mobile.evaluate(() => window.arcadeQA.state());
await mobile.screenshot({ path: path.join(out, 'mobile.png') });
if (mobileState.mode === 'playing') {
  const beforeShots = mobileState.game.shotsFired;
  const fireBox = await mobile.locator('#btn-a').boundingBox();
  await mobile.touchscreen.tap(fireBox.x + fireBox.width / 2, fireBox.y + fireBox.height / 2);
  await mobile.waitForTimeout(350);
  var mobileDidFire = (await mobile.evaluate(() => window.arcadeQA.state().game?.shotsFired)) > beforeShots;
  await mobile.locator('#gh-pause').dispatchEvent('click');
  await mobile.locator('#modal [data-a=exit]').dispatchEvent('click');
  await mobile.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  var mobileExited = true;
}
const fallback = await browser.newPage();
await fallback.addInitScript(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') ? null : orig.call(this, type, ...args); }; });
await fallback.goto(`${base}/arcade/`);
await fallback.waitForFunction(() => document.querySelector('#nogl')?.offsetWidth > 0, undefined, { timeout: 15000 });
const webglFallback = await fallback.locator('#nogl').isVisible();
const casino = await browser.newPage();
casino.on('pageerror', e => errors.push('casino: ' + String(e)));
await casino.goto(`${base}/index.html`);
await casino.locator('[data-room=classics]').click();
await casino.locator('[data-game=frog-crossing]').click();
const casinoFrogOpens = await casino.locator('#frogCanvas').count() > 0 && await casino.locator('#play-area').isVisible();
const previewEntry = await casino.locator('a.arcade-3d-entry').getAttribute('href');
const report = { base, date: new Date().toISOString(), browser: await browser.version(), bootStatus, corruptSaveBoot, hiddenPaused, geometrySamples, geometryStable, skyBatterySwitch, mechanicChecks, audioChecks, externalRequests, ticketAfterGame, prizeOwned, mobileState, mobileDidFire: !!mobileDidFire, mobileExited: !!mobileExited, webglFallback, casinoFrogOpens, previewEntry, assertions, errors, results };
await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify({ errors: errors.length, externalRequests: externalRequests.length, corruptSaveBoot, hiddenPaused, geometrySamples, geometryStable, skyBatterySwitch, audioAllRunning: audioChecks.every(a => a.running && a.music), mechanicChecks, webglFallback, casinoFrogOpens, ticketAfterGame, prizeOwned, mobileMode: mobileState.mode, mobileDidFire: !!mobileDidFire, mobileExited: !!mobileExited, mobilePosition: mobileState.lobbyPosition, gameplayChanged: assertions.filter(a => a.gameplayChanged).length, games: results.length, gpuRenderer: results[0]?.gpuRenderer, fps: results.map(x => x.fps) }, null, 2));
if (errors.length || externalRequests.length || !corruptSaveBoot || !hiddenPaused || !geometryStable || !skyBatterySwitch || audioChecks.some(a => !a.running || !a.music) || mechanicChecks.some(x=>!x.pass) || !webglFallback || !casinoFrogOpens || ticketAfterGame <= 0 || !prizeOwned || results.length !== 15 || assertions.some(a => !a.gameplayChanged) || mobileState.mode !== 'playing' || !mobileDidFire || !mobileExited) process.exitCode = 1;
