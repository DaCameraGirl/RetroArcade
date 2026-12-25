// Classic slot paylines in the real casino page: line selector, 3-row window,
// winning-line overlay, credit accounting, the WILD free-spin feature (including
// a reload in the middle of the feature), and the phone layout.
import path from 'node:path';
import fs from 'node:fs/promises';
import { openArcade, assert } from './lib/arcade-harness.mjs';
// Software-rendered CI runs at a few fps, so waits scale up there.
const SLOW = process.env.CI ? 4 : 1;

const outDir = path.resolve('qa/classic-slots');
const h = await openArcade({ outDir, url: '/arcade/lounge.html?qa=1' });
const { page } = h;
const report = { errors: h.errors };
const game = () => page.evaluate(() => window.loungeQA.state().game);
// Queue exact reel stops: index into the machine's symbol strip, one per reel.
// Each reel draws three weighted cells (top, centre, bottom). A stop index
// sets the centre symbol; top and bottom are its strip neighbours, as before.
const W5 = [2, 3, 4, 5, 6, 1];
const queueStops = (symbols, stops, weights = W5) => page.evaluate(([n, idx, w]) => {
  const total = w.reduce((a, b) => a + b, 0), at = i => { i = (i + n) % n; return (w.slice(0, i).reduce((a, b) => a + b, 0) + w[i] / 2) / total; };
  const q = idx.flatMap(i => [at(i - 1), at(i), at(i + 1)]), orig = window.__origRandom || (window.__origRandom = Math.random);
  Math.random = () => (q.length ? q.shift() : orig());
}, [symbols.length, stops, weights]);
async function startCasino() {
  await page.locator('#lounge-start:not([disabled])').click({ timeout: 60000 * SLOW });
  await page.waitForFunction(() => window.loungeQA?.state().mode === 'walk', undefined, { timeout: 30000 * SLOW });
}
async function seat(id) {
  await page.locator('#lounge-directory-btn').click();
  await page.locator(`[data-lounge-station=${id}]`).click();
  await page.waitForFunction(s => window.loungeQA.state().game.active === s, id);
  await page.waitForTimeout(400);
}
async function spinAndSettle() {
  await page.locator('[data-a=spin]').click();
  await page.waitForFunction(() => !window.loungeQA.state().game.busy && !document.querySelector('.lounge-reel-row.spinning'), undefined, { timeout: 15000 * SLOW });
  await page.waitForTimeout(150);
}
const EGYPT = ['SCARAB', 'ANKH', 'SUN', 'CROWN', 'GEM', 'WILD'];

try {
  await page.evaluate(() => localStorage.removeItem('retroarcade3d_lounge_v1'));
  await page.reload();
  await startCasino();
  await seat('egypt');
  let g = await game();
  assert(g.lines === 10, `5-reel machines open on 10 lines, got ${g.lines}`);
  const cells = await page.locator('.lounge-reel-row.rows-3 .reel-cell').count();
  assert(cells === 15, `3-row window shows 15 cells, got ${cells}`);
  const seen = [];
  for (let i = 0; i < 3; i++) { await page.locator('[data-a=lines]').click(); seen.push((await game()).lines); }
  assert(seen.join() === '1,5,10', 'line selector cycles 1, 5, 10: ' + seen);

  // A uniform stop pays on several lines at once; the overlay draws them.
  const before = (await game()).bank.credits;
  await queueStops(EGYPT, [1, 1, 1, 1, 1]);
  await spinAndSettle();
  g = await game();
  report.multiLine = { hits: g.hits.map(x => x.line), lastWin: g.lastWin, result: g.lastResult };
  assert(g.hits.length >= 3, 'several winning lines');
  assert(g.bank.credits === before - g.bet + g.lastWin, 'credits = before - bet + win');
  assert(await page.locator('.pay-line').count() === g.hits.length, 'one overlay line per winning line');
  assert(await page.locator('.reel-cell.hit').count() >= 5, 'winning cells highlighted');
  await page.waitForTimeout(900);
  await h.shot('egypt-winning-lines.png');

  // Free spins: WILD on the centre row of reels 2, 3 and 4.
  const c0 = (await game()).bank.credits;
  await queueStops(EGYPT, [4, 5, 5, 5, 2]);
  await spinAndSettle();
  g = await game();
  assert(g.freeSpins?.left === 5 && g.freeSpins.lines === 10, 'five free spins awarded at 10 lines: ' + JSON.stringify(g.freeSpins));
  assert(await page.locator('[data-a=spin]').textContent() === 'FREE SPIN (5)', 'spin button shows the free spins');
  assert(await page.locator('[data-a=bet-up]').isDisabled(), 'bet locked during free spins');
  await h.shot('egypt-free-spins-awarded.png');
  const afterTrigger = g.bank.credits;
  assert(afterTrigger === c0 - g.bet + g.lastWin, 'trigger spin accounted');

  // Two free spins, then reload mid-feature.
  let winsDuringFree = 0;
  for (let i = 0; i < 2; i++) { const b = (await game()).bank.credits; await spinAndSettle(); const a = await game(); assert(a.bank.credits === b + a.lastWin, 'free spin costs nothing'); winsDuringFree += a.lastWin; }
  assert((await game()).freeSpins.left === 3, 'three free spins left');
  await page.reload();
  await startCasino();
  await seat('egypt');
  g = await game();
  assert(g.freeSpins?.left === 3, 'free spins survive a reload: ' + JSON.stringify(g.freeSpins));
  for (let i = 0; i < 3; i++) { const b = (await game()).bank.credits; await spinAndSettle(); const a = await game(); assert(a.bank.credits === b + a.lastWin, 'free spin costs nothing after reload'); winsDuringFree += a.lastWin; }
  g = await game();
  assert(g.freeSpins === null, 'feature ends after five spins');
  assert(/FEATURE COMPLETE|bonus/i.test(g.lastResult) || g.bonus, 'player told the feature ended: ' + g.lastResult);
  assert(!(await page.locator('[data-a=bet-up]').isDisabled()), 'bet unlocked after the feature');
  report.freeSpins = { winsDuringFree, final: g.lastResult };
  await h.shot('egypt-after-free-spins.png');

  // Three-reel machine: 5 lines, rules text explains lines.
    // Paytable and a hidden-prize pick bonus with a full reveal.
  assert(await page.locator('.slot-paytable tbody tr').count() === 6, 'paytable lists all six symbols');
  const pb = (await game()).bank.credits;
  await queueStops(EGYPT, [0, 0, 0, 3, 4]);
  await spinAndSettle();
  g = await game();
  assert(g.bonus === 'scarab', 'three scarabs open the bonus: ' + g.bonus);
  const afterTriggerBonus = g.bank.credits;
  assert(afterTriggerBonus === pb - g.bet + g.lastWin, 'bonus trigger spin accounted');
  await page.locator('[data-a=bonus-1]').click();
  await page.locator('.bonus-card').first().waitFor();
  assert(await page.locator('.bonus-card').count() === 3 && await page.locator('.bonus-card.chosen').count() === 1, 'all three prizes revealed, one chosen');
  const prize = Number((await page.locator('.bonus-card.chosen b').textContent()).replace(/,/g, ''));
  g = await game();
  assert(g.bank.credits === afterTriggerBonus + prize && prize > 0, `bonus prize credited: ${prize}`);
  report.bonus = { prize, revealed: await page.locator('.bonus-card b').allTextContents() };
  await page.waitForTimeout(800);
  await h.shot('egypt-bonus-reveal.png');
  await page.locator('[data-a=bonus-done]').click();
  await page.locator('.lounge-reel-row').waitFor();
await page.locator('#lounge-leave').click();
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 8000 * SLOW });
  await seat('fruit');
  g = await game();
  assert(g.lines === 5 && await page.locator('.reel-cell').count() === 9, '3-reel machine opens on 5 lines with a 3x3 window');
  assert(/Choose 1, 3, 5 lines/.test(await page.locator('.lounge-rules').textContent()), 'rules explain the lines');
  await spinAndSettle();
  await h.shot('fruit-3x3.png');

  // Phone layout.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const box = await page.locator('.lounge-reel-row').boundingBox();
  assert(box && box.width <= 390, 'reels fit a phone width');
  await h.shot('fruit-phone.png');
  assert(h.errors.length === 0, 'browser errors: ' + h.errors.join(' | '));
  report.pass = true;
} catch (e) {
  report.pass = false; report.failure = String(e.message || e);
  await h.shot('failure.png').catch(() => {});
} finally {
  await h.close();
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}

