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
const rouletteOnly = process.env.ARCADE_QA_ROULETTE_ONLY;
const tablesOnly = process.env.ARCADE_QA_TABLES_ONLY;
const tableStations = ['sicbo', 'blackjack', 'draw', 'poker'];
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
async function startRoom(page, selector) {
  await page.locator(selector + ':not([disabled])').evaluate(button => {
    (window.loungeQA || window.arcadeQA).skipRender = true;
    button.click();
  }, null, { timeout: 60_000 });
}
async function capture(page, name) {
  await page.evaluate(() => {
    const qa = window.loungeQA || window.arcadeQA;
    if (!qa) return undefined;
    qa.skipRender = false;
    return new Promise(resolve => {
      let frames = 5;
      const fill = () => {
        if (--frames) requestAnimationFrame(fill);
        else resolve();
      };
      requestAnimationFrame(fill);
    });
  });
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.screenshot({ path: path.join(outDir, name + '.png'), timeout: 20_000 });
        return;
      } catch (error) {
        if (attempt === 2) throw error;
        await page.waitForTimeout(500);
      }
    }
  } finally {
    await page.evaluate(() => {
      const qa = window.loungeQA || window.arcadeQA;
      if (qa) qa.skipRender = true;
    });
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
  await startRoom(page, '#boot-start');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await capture(page, 'grand-arcade-showroom');
  await page.locator('#menu-btn').click();
  await page.locator('[data-a=casino]').click();
  await page.waitForURL(/\/arcade\/lounge(?:\.html)?\?qa=1$/);
  // The Grand casino links its lacquer, marble and crystal shaders on the first
  // frame; SwiftShader CI needs more than 30 s for that, real GPUs need well under 1 s.
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 60000 });
  await startRoom(page, '#lounge-start');
  await page.waitForFunction(() => {
    const state = window.loungeQA.state();
    return state.mode === 'walk' && state.modelReady;
  }, undefined, { timeout: 30_000 });
  await capture(page, 'grand-casino-atrium');

  const stations = {};
  const wallet = () => page.evaluate(() => window.loungeQA.state().game);
  const cabinetOutlines = await page.evaluate(() => window.loungeQA.cabinetOutlines());
  for (const id of [...GRAND_SLOTS, 'fruit', 'neon', 'haunt']) assert.ok(cabinetOutlines[id], 'missing classic cabinet outline: ' + id);
  assert.ok(Object.values(cabinetOutlines).every(points => points.length >= 14));
  assert.equal(new Set(Object.values(cabinetOutlines).map(points => JSON.stringify(points))).size, Object.keys(cabinetOutlines).length);
  async function takeSeat(id) {
    await page.locator('#lounge-directory-btn').click();
    await page.locator(`[data-lounge-station=${id}]`).click();
    await page.waitForFunction(station => window.loungeQA.state().game.active === station, id);
  }
  async function assertRoulettePocket(page, number) {
    await page.locator(`#lounge-status-line[data-pocket="${number}"]`).waitFor();
    const wheel = await page.evaluate(() => window.loungeQA.state().game.roulette.wheel);
    const { POCKETS } = await page.evaluate(() => import('/arcade/js/lounge/roulette.js').then(({ POCKETS }) => ({ POCKETS })));
    const index = Math.round((wheel.angle - wheel.rotor) * POCKETS.length / (2 * Math.PI));
    assert.equal(POCKETS[(index % POCKETS.length + POCKETS.length) % POCKETS.length], number);
    assert.ok(wheel.radius < .4, 'The ball should settle inside the pocket ring.');
  }
  await page.evaluate(() => { Math.random = () => .001; });
  for (const id of rouletteOnly ? ['roulette'] : tablesOnly ? tableStations : STATIONS) {
    await takeSeat(id);
    await page.waitForFunction(() => window.loungeQA.state().mode === 'seated', undefined, { timeout: 8000 });
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => window.loungeQA.state());
    assert.equal(st.avatarVisible, true);
    stations[id] = { seated: true, ...(cabinetOutlines[id] ? { outline: cabinetOutlines[id] } : {}) };
    // Classic machines open on max lines; these checks use the original single-line rule.
    if (await page.locator('[data-a=lines]').count()) while ((await wallet()).lines !== 1) await page.locator('[data-a=lines]').click();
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
      // Five scatters on the centre line: the paytable's five-of-a-kind scatter pay plus the jackpot.
      const fivePay = await page.evaluate(id => import('/arcade/js/lounge/slot-math.js').then(m => import('/arcade/js/lounge/data.js').then(d => m.payFor(d.STATIONS.find(s => s.id === id), d.STATIONS.find(s => s.id === id).scatter, 5))), id);
      assert.equal(placed.bank.credits, debit.bank.credits + before.bet * fivePay + debit.bank.jackpot);
      assert.equal(placed.bank.jackpot, 5000);
      assert.equal(placed.bank.pendingSpin, null);
      await page.locator('[data-a=bonus-0]').click();
      const final = await wallet();
      assert.ok(final.bank.credits > placed.bank.credits);
      await page.evaluate(() => window.loungeQA.click('bonus-0'));
      assert.equal((await wallet()).bank.credits, final.bank.credits);
      stations[id] = { ...stations[id], wager: before.bet, jackpot: debit.bank.jackpot, bonus: placed.bonus, bonusCredits: final.lastWin };
    }
    if (['fruit', 'neon', 'haunt'].includes(id)) {
      const before = await wallet();
      await page.locator('[data-a=spin]').click();
      const debit = await wallet();
      assert.equal(debit.bank.credits, before.bank.credits - before.bet);
      await page.evaluate(() => window.loungeQA.click('spin'));
      assert.equal((await wallet()).bank.credits, debit.bank.credits);
      await page.waitForFunction(() => !window.loungeQA.state().game.busy);
      if (id === 'fruit') await page.locator('[data-a=bonus-0]').click();
      const final = await wallet();
      assert.ok(final.bank.credits > debit.bank.credits);
      assert.equal(final.bank.pendingSpin, null);
      stations[id].round = { wager: before.bet, credits: final.bank.credits, result: final.lastResult };
      await capture(page, `grand-slot-${id}-settled`);
    }
    if (id === 'sicbo') {
      const table = page.frameLocator('iframe');
      const roll = table.locator('#sicRoll');
      await roll.waitFor();
      await roll.evaluate(() => { Math.random = () => 0; });
      await table.locator('[data-sic-bet=any-triple]').click();
      const before = (await wallet()).bank.credits;
      await roll.click();
      await table.getByRole('img', { name: 'Three dice rolling' }).waitFor();
      await table.getByRole('img', { name: 'Dice faces 1, 1, 1' }).waitFor();
      assert.equal(await table.locator('.grand-dice-bowl canvas').getAttribute('data-top-faces'), '1,1,1');
      await table.getByText(/Any triple pays/).waitFor();
      await page.waitForFunction(credits => window.loungeQA.state().game.bank.credits === credits, before + 750);
      assert.equal((await wallet()).bank.credits, before + 750);
      stations[id].netCredits = 750;
      await capture(page, 'grand-casino-sicbo');
    }
    if (id === 'blackjack') {
      const table = page.frameLocator('iframe');
      const deal = table.locator('#bjDeal');
      const before = (await wallet()).bank.credits;
      await deal.click();
      const cards = table.locator('.player-zone .grand-art-card');
      await cards.nth(1).waitFor();
      const holeCard = table.locator('.dealer-zone .bj-card-back.grand-art-card');
      const result = table.locator('.bj-result-strip');
      await holeCard.filter({ visible: true }).or(result.filter({ visible: true })).first().waitFor();
      const concealed = await holeCard.isVisible();
      if (concealed) await table.locator('#bjStand').click();
      await result.waitFor();
      assert.equal(await holeCard.isVisible(), false);
      assert.equal(await table.locator('.bj-outcome-layer').isVisible(), false);
      assert.equal(await cards.count(), 2);
      const paid = Number((await table.locator('#bjPaid').textContent()).replace(/,/g, ''));
      await page.waitForFunction(value => window.loungeQA.state().game.bank.credits === value, before - 25 + paid);
      await capture(page, 'grand-casino-blackjack-desktop');
      stations[id].settled = { wagered: 25, paid, concealed };
    }
    if (id === 'poker') {
      const table = page.frameLocator('iframe');
      const royal = table.locator('.pk-pay-row').filter({ hasText: 'Royal Flush' }).locator('strong');
      const deals = table.locator('#pkDeal');
      for (const [stake, returnValue] of [[1, 250], [5, 4000]]) {
        if (stake === 5) {
          for (let i = 1; i < stake; i++) await table.locator('#pkBetUp').click();
        }
        assert.equal(Number((await royal.textContent()).replace(/,/g, '')), returnValue);
        const before = (await wallet()).bank.credits;
        await deals.evaluate(() => {
          let position = 51;
          Math.random = () => position-- === 47 ? 39.4 / 48 : .999999;
        });
        await deals.click();
        await table.locator('.pk-card.grand-art-card').nth(4).waitFor();
        await table.locator('.pk-card').first().click();
        assert.equal(await table.locator('.pk-card').first().getAttribute('aria-pressed'), 'true');
        await table.locator('#pkHoldAll').click();
        await table.locator('#pkDraw').click();
        await table.locator('.pk-pay-row.active').filter({ hasText: 'Royal Flush' }).waitFor();
        await page.waitForFunction(value => window.loungeQA.state().game.bank.credits === value, before - stake + returnValue);
      }
      await capture(page, 'grand-casino-video-poker-desktop');
      stations[id].royalReturns = [250, 4000];
    }
    if (id === 'draw') {
      const table = page.frameLocator('iframe');
      const before = (await wallet()).bank.credits;
      await table.locator('#drawMain').click();
      const hand = table.locator('.draw-your-cards [data-card-index].grand-art-card');
      await hand.nth(4).waitFor();
      const ante = before - (await wallet()).bank.credits;
      assert.ok(ante > 0);
      const discarded = await hand.first().getAttribute('aria-label');
      await hand.first().click();
      assert.equal(await hand.first().getAttribute('aria-pressed'), 'true');
      await table.locator('#drawMain').click();
      await table.locator('#drawCheck').waitFor();
      assert.notEqual(await hand.first().getAttribute('aria-label'), discarded);
      await table.locator('#drawCheck').click();
      await table.locator('.draw-poker-game:is([data-phase=showdown],[data-phase=player-response])').waitFor();
      if (await table.locator('#drawFold').count()) await table.locator('#drawMain').click();
      await table.locator('.draw-poker-game[data-phase=showdown]').waitFor();
      stations[id].ante = ante;
      stations[id].completed = true;
      await capture(page, 'grand-casino-five-card-draw');
    }
    if (id === 'roulette') {
      assert.equal(await page.locator('.roulette-cell').count(), 49);
      await page.locator('canvas[aria-label*="roulette wheel"]').waitFor();
      await page.evaluate(() => { Math.random = () => 8.5 / 37; });
      const before = (await wallet()).bank.credits;
      await page.locator('[data-a=denom-5]').click();
      for (const choice of ['17', 'black', 'c2', 'red']) await page.locator(`[data-a=chip-${choice}]`).click();
      assert.equal((await wallet()).bank.credits, before);
      await page.locator('[data-a=spin-roulette]').click();
      await page.evaluate(() => window.loungeQA.click('spin-roulette'));
      assert.equal((await wallet()).bank.credits, before - 20);
      await assertRoulettePocket(page, 17);
      assert.deepEqual(await page.locator('.roulette-cell.winning').evaluateAll(nodes =>
        nodes.map(node => node.dataset.a).sort()), ['chip-17', 'chip-black', 'chip-c2']);
      assert.equal((await wallet()).bank.credits, before - 20 + 5 * (36 + 2 + 3));
      stations[id].settled = { pocket: 17, wagered: 20, returned: 205 };
      await capture(page, 'grand-casino-roulette-desktop');
    }
    await page.locator('#lounge-leave').click();
    await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 8000 });
  }

  if (!rouletteOnly && !tablesOnly) {
    await takeSeat('diamond');
    await page.evaluate(() => { Math.random = () => .001; });
    // Single-line play: five scatters pay the paytable's five-of-a-kind scatter pay plus the jackpot.
    while ((await wallet()).lines !== 1) await page.locator('[data-a=lines]').click();
    const preReload = await wallet();
    await page.locator('[data-a=spin]').click();
    const inFlight = await wallet();
    assert.ok(inFlight.bank.pendingSpin);
    await page.reload();
    await startRoom(page, '#lounge-start');
    const recovered = await wallet();
    assert.equal(recovered.bank.pendingSpin, null);
    const fivePay = await page.evaluate(() => import('/arcade/js/lounge/slot-math.js').then(m => import('/arcade/js/lounge/data.js').then(d => { const s = d.STATIONS.find(x => x.id === 'diamond'); return m.payFor(s, s.scatter, 5); })));
    assert.equal(recovered.bank.credits, preReload.bank.credits - preReload.bet + preReload.bet * fivePay + inFlight.bank.jackpot);
    await page.reload();
    await startRoom(page, '#lounge-start');
    assert.equal((await wallet()).bank.credits, recovered.bank.credits);
  }
  if (!tablesOnly) {
    await takeSeat('roulette');
    await page.evaluate(() => { Math.random = () => 0; });
    await page.locator('[data-a=denom-5]').click();
    await page.locator('[data-a=chip-0]').click();
    await page.locator('[data-a=chip-black]').click();
    const beforeRouletteReload = (await wallet()).bank.credits;
    await page.locator('[data-a=spin-roulette]').click();
    assert.ok((await wallet()).bank.pendingRoulette);
    await page.reload();
    await startRoom(page, '#lounge-start');
    assert.equal((await wallet()).bank.credits, beforeRouletteReload - 10 + 180);
    assert.equal((await wallet()).bank.pendingRoulette, null);
    await page.reload();
    await startRoom(page, '#lounge-start');
    assert.equal((await wallet()).bank.credits, beforeRouletteReload - 10 + 180);
  }
  await page.locator('#lounge-hud .lounge-back').click();
  await page.waitForURL('**/arcade/?qa=1');
  await page.close();

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.addInitScript(init);
  phone.on('pageerror', error => errors.push(error.message));
  await phone.goto(base, { waitUntil: 'domcontentloaded' });
  await capture(phone, 'grand-entrance-mobile');
  await phone.getByRole('link', { name: 'Enter the casino' }).tap();
  await phone.waitForURL(/\/arcade\/lounge(?:\.html)?\/?\?enter=1$/);
  await phone.waitForFunction(() => document.querySelector('#lounge-boot')?.classList.contains('hidden') && !document.querySelector('#lounge-hud')?.classList.contains('hidden'), undefined, { timeout: 60_000 });
  const qaUrl = new URL(phone.url());
  qaUrl.searchParams.delete('enter');
  qaUrl.searchParams.set('qa', '1');
  await phone.goto(qaUrl.toString());
  try {
    await phone.waitForFunction(() => !!window.loungeQA);
    await phone.evaluate(() => { window.loungeQA.skipRender = true; });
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
  if (!rouletteOnly && !tablesOnly) {
    await phone.locator('#lounge-directory-btn').tap();
    await phone.locator('[data-lounge-station=ocean]').tap();
    await phone.locator('[data-a=spin]').tap();
    await phone.waitForFunction(() => !document.querySelector('.lounge-reel-row.spinning'));
    await capture(phone, 'grand-slot-mobile');
    await phone.locator('#lounge-leave').tap();
  }
  let phoneTableRounds;
  if (!rouletteOnly) {
    const mobileTable = phone.frameLocator('iframe');
    await phone.locator('#lounge-directory-btn').tap();
    await phone.locator('[data-lounge-station=sicbo]').tap();
    const roll = mobileTable.locator('#sicRoll');
    await roll.evaluate(() => {
      const example = [.04, .56, .89];
      Math.random = () => example.shift() ?? 0;
    });
    await mobileTable.locator('[data-sic-bet=total-11]').tap();
    await roll.tap();
    await mobileTable.getByRole('img', { name: 'Dice faces 1, 4, 6' }).waitFor();
    assert.equal(await mobileTable.locator('.grand-dice-bowl canvas').getAttribute('data-top-faces'), '1,4,6');
    await mobileTable.getByRole('status').filter({ hasText: /Total 11 pays 175/ }).waitFor();
    await mobileTable.getByRole('img', { name: 'Dice faces 1, 4, 6' }).scrollIntoViewIfNeeded();
    await capture(phone, 'grand-casino-sicbo-phone');
    await phone.locator('#lounge-leave').tap();
    await phone.locator('#lounge-directory-btn').tap();
    await phone.locator('[data-lounge-station=poker]').tap();
    await mobileTable.locator('#pkDeal').tap();
    const hand = mobileTable.locator('.pk-card.grand-art-card');
    await hand.nth(4).waitFor();
    await hand.first().tap();
    assert.equal(await hand.first().getAttribute('aria-pressed'), 'true');
    const cardEdges = await hand.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().right));
    const width = await mobileTable.locator('html').evaluate(el => el.clientWidth);
    assert.ok(cardEdges.every(right => right <= width + 1), JSON.stringify(cardEdges));
    await capture(phone, 'grand-casino-video-poker-phone');
    await mobileTable.locator('#pkDraw').tap();
    await mobileTable.locator('#pkDeal').waitFor();
    await phone.locator('#lounge-leave').tap();
    phoneTableRounds = true;
  }
  let phoneRound;
  if (!tablesOnly) {
    await phone.locator('#lounge-directory-btn').tap();
    await phone.locator('[data-lounge-station=roulette]').tap();
    await phone.evaluate(() => { Math.random = () => 0; });
    const phoneBefore = await phone.evaluate(() => window.loungeQA.state().game.bank.credits);
    await phone.locator('[data-a=denom-5]').tap();
    await phone.locator('[data-a=chip-0]').tap();
    await phone.locator('[data-a=spin-roulette]').tap();
    await assertRoulettePocket(phone, 0);
    phoneRound = await phone.evaluate(() => window.loungeQA.state().game);
    assert.equal(phoneRound.bank.credits, phoneBefore + 175);
    await phone.locator('.roulette-wheel-slot').scrollIntoViewIfNeeded();
    await capture(phone, 'grand-casino-roulette-phone');
  }
  await phone.close();

  const report = { stations, pendingSpinRecoveredOnce: !rouletteOnly && !tablesOnly, arcadeCasinoRoundTrip: true, mobileHudReachable: true,
    mobileTouchSpin: !rouletteOnly && !tablesOnly, rouletteReloadRecoveredOnce: !tablesOnly, phoneTableRounds,
    roulettePhone: phoneRound && { pocket: 0, return: phoneRound.lastWin, credits: phoneRound.bank.credits }, errors };
  await fs.writeFile(path.join(outDir, 'grand-casino-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
