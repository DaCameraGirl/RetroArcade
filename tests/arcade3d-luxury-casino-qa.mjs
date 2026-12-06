import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const GRAND_SLOTS = ['egypt', 'ocean', 'wild', 'cosmic', 'dragon', 'diamond'];
const STATIONS = [...GRAND_SLOTS, 'fruit', 'neon', 'haunt', 'poker', 'draw', 'blackjack', 'sicbo', 'roulette'];

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = process.env.ARCADE_PREVIEW || `http://127.0.0.1:${port}`;
const outDir = path.resolve(process.env.ARCADE_QA_EVIDENCE || 'qa/luxury-production');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const init = () => {
  if (!localStorage.getItem('retroarcade3d_v1')) {
    localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: 'Low', muted: true } }));
  }
};
await page.addInitScript(init);
async function capture(page, name) {
  await page.evaluate(() => {
    const qa = window.loungeQA || window.arcadeQA;
    if (!qa) return undefined;
    qa.skipRender = false;
    return new Promise(resolve => {
      let frames = 5;
      const fill = () => {
        if (--frames) requestAnimationFrame(fill);
        else { qa.skipRender = true; resolve(); }
      };
      requestAnimationFrame(fill);
    });
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.screenshot({ path: path.join(outDir, name + '.png'), timeout: 20_000 });
      return;
    } catch (error) {
      if (attempt === 2) throw error;
      await page.waitForTimeout(500);
    }
  }
}

const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push('console: ' + m.text()); });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  assert.equal(await page.title(), 'RetroArcade Grand');
  await page.getByRole('link', { name: 'Enter the arcade' }).waitFor();
  await capture(page, 'grand-entrance-desktop');
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.locator('#boot-start:not([disabled])').click();
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await capture(page, 'grand-arcade-showroom');
  await page.locator('#menu-btn').click();
  await page.locator('[data-a=casino]').click();
  await page.waitForURL(/\/arcade\/lounge(?:\.html)?\?qa=1$/);
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 30000 });
  await page.locator('#lounge-start').click();
  await page.waitForFunction(() => {
    const state = window.loungeQA.state();
    return state.mode === 'walk' && state.modelReady;
  }, undefined, { timeout: 30_000 });
  await capture(page, 'grand-casino-atrium');

  const stations = {};
  const wallet = () => page.evaluate(() => window.loungeQA.state().game);
  async function takeSeat(id) {
    await page.locator('#lounge-directory-btn').click();
    await page.locator(`[data-lounge-station=${id}]`).click();
    await page.waitForFunction(station => window.loungeQA.state().game.active === station, id);
  }
  await page.evaluate(() => { Math.random = () => .001; });
  for (const id of STATIONS) {
    await takeSeat(id);
    await page.waitForFunction(() => window.loungeQA.state().mode === 'seated', undefined, { timeout: 8000 });
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => window.loungeQA.state());
    assert.equal(st.avatarVisible, true);
    stations[id] = { seated: true };
    if (GRAND_SLOTS.includes(id)) {
      await page.locator('.lounge-reel .reel-symbol').first().waitFor();
      await capture(page, `grand-slot-${id}`);
      const before = await wallet();
      await page.locator('[data-a=spin]').click();
      const debit = await wallet();
      assert.equal(debit.bank.credits, before.bank.credits - before.bet);
      await page.evaluate(() => window.loungeQA.click('spin'));
      assert.equal((await wallet()).bank.credits, debit.bank.credits);
      await page.locator('[data-a=bonus-0]').waitFor();
      const placed = await wallet();
      assert.equal(placed.bank.credits, debit.bank.credits + before.bet * 30 + debit.bank.jackpot);
      assert.equal(placed.bank.jackpot, 5000);
      assert.equal(placed.bank.pendingSpin, null);
      await page.locator('[data-a=bonus-0]').click();
      const final = await wallet();
      assert.ok(final.bank.credits > placed.bank.credits);
      await page.evaluate(() => window.loungeQA.click('bonus-0'));
      assert.equal((await wallet()).bank.credits, final.bank.credits);
      stations[id] = { ...stations[id], wager: before.bet, jackpot: debit.bank.jackpot, bonus: placed.bonus, bonusCredits: final.lastWin };
    }
    if (id === 'sicbo') {
      const table = page.frameLocator('iframe');
      const roll = table.locator('#sicRoll');
      await roll.waitFor();
      await roll.evaluate(() => { Math.random = () => 0; });
      await table.locator('[data-sic-bet=any-triple]').click();
      const before = (await wallet()).bank.credits;
      await roll.click();
      await table.getByText(/Any triple pays/).waitFor();
      await page.waitForFunction(credits => window.loungeQA.state().game.bank.credits === credits, before + 750);
      assert.equal((await wallet()).bank.credits, before + 750);
      stations[id].netCredits = 750;
      await capture(page, 'grand-casino-sicbo');
    }
    if (id === 'draw') {
      const table = page.frameLocator('iframe');
      const before = (await wallet()).bank.credits;
      await table.locator('#drawMain').click();
      await table.locator('.draw-your-cards [data-card-index]').first().waitFor();
      const ante = before - (await wallet()).bank.credits;
      assert.ok(ante > 0);
      stations[id].ante = ante;
      await capture(page, 'grand-casino-five-card-draw');
    }
    await page.locator('#lounge-leave').click();
    await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 8000 });
  }

  await takeSeat('diamond');
  const preReload = await wallet();
  await page.locator('[data-a=spin]').click();
  const inFlight = await wallet();
  assert.ok(inFlight.bank.pendingSpin);
  await page.reload();
  await page.locator('#lounge-start:not([disabled])').click();
  const recovered = await wallet();
  assert.equal(recovered.bank.pendingSpin, null);
  assert.equal(recovered.bank.credits, preReload.bank.credits - preReload.bet + preReload.bet * 30 + inFlight.bank.jackpot);
  await page.reload();
  await page.locator('#lounge-start:not([disabled])').click();
  assert.equal((await wallet()).bank.credits, recovered.bank.credits);
  await page.locator('#lounge-hud .lounge-back').click();
  await page.waitForURL('**/arcade/?qa=1');
  await page.close();

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.addInitScript(init);
  phone.on('pageerror', error => errors.push(error.message));
  await phone.goto(base, { waitUntil: 'domcontentloaded' });
  await capture(phone, 'grand-entrance-mobile');
  await phone.getByRole('link', { name: 'Enter the casino' }).tap();
  try {
    await phone.locator('#lounge-start:not([disabled])').tap({ timeout: 60_000 });
  } catch (error) {
    throw new Error(await phone.locator('#lounge-status').textContent(), { cause: error });
  }
  for (const id of ['lounge-directory-btn', 'lounge-avatar-btn', 'lounge-cam-btn']) {
    const reachable = await phone.locator('#' + id).evaluate(button => {
      const { right, top, height } = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(right - 3, top + height / 2));
    });
    assert.equal(reachable, true, `The touch look zone covered ${id}`);
  }
  await phone.locator('#lounge-directory-btn').tap();
  await phone.locator('[data-lounge-station=ocean]').tap();
  await phone.locator('[data-a=spin]').tap();
  await phone.waitForFunction(() => !document.querySelector('.lounge-reel-row.spinning'));
  await capture(phone, 'grand-slot-mobile');
  await phone.close();

  const report = { stations, pendingSpinRecoveredOnce: true, arcadeCasinoRoundTrip: true, mobileHudReachable: true, mobileTouchSpin: true, errors };
  await fs.writeFile(path.join(outDir, 'grand-casino-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
