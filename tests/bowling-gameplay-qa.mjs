// Championship Bowling: play a full 10-frame game with real keyboard input.
// Varies aim and power each delivery, includes a deliberate gutter ball,
// checks that the scoreboard total matches standard scoring of the rolls,
// then uses Play Again and returns to the hub.
import path from 'node:path';
import fs from 'node:fs/promises';
import { openArcade, assert } from './lib/arcade-harness.mjs';
// Software-rendered CI runs at a few fps, so waits scale up there.
const SLOW = process.env.CI ? 4 : 1;

const src = await fs.readFile(new URL('../arcade/js/games/neon_bowling.js', import.meta.url), 'utf8');
const s0 = src.indexOf('function computeBowlingScores'); let d = 0, e = src.indexOf('{', s0);
for (let i = e; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) { e = i + 1; break; } }
const scoreRolls = new Function(`${src.slice(s0, e)}; return computeBowlingScores;`)();

const outDir = path.resolve('qa/bowling');
const h = await openArcade({ outDir });
const { page } = h;
const report = { deliveries: [], errors: h.errors };

async function ready() {
  await page.waitForFunction(() => { const g = window.arcadeQA.state().game; return g && (g.over || (!g.rolling && g.pinsetterTimer <= 0 && g.activePlayer === 0)); }, undefined, { timeout: 45000 * SLOW });
  await page.waitForTimeout(250);
  return h.game();
}
async function deliver(aimTarget, powerTarget, angleKey = null) {
  // Steer the release slider (-100..100) to the target with the arrow keys.
  for (let i = 0; i < 40; i++) {
    const v = +(await page.locator('[data-bowl="release"]').inputValue().catch(() => '0'));
    if (Math.abs(v - aimTarget) <= 6) break;
    const k = v < aimTarget ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(k); await page.waitForTimeout(Math.min(260, Math.abs(v - aimTarget) * 4)); await page.keyboard.up(k);
  }
  if (angleKey) { await page.keyboard.down(angleKey); await page.waitForTimeout(1100); await page.keyboard.up(angleKey); }
  else for (let i = 0; i < 20; i++) {
    const a = +(await page.locator('[data-bowl="angle"]').inputValue().catch(() => '0'));
    if (Math.abs(a) <= 2) break;
    const k = a > 0 ? 'ArrowDown' : 'ArrowUp';
    await page.keyboard.down(k); await page.waitForTimeout(Math.min(400, Math.abs(a) * 55)); await page.keyboard.up(k);
  }
await page.keyboard.down('Space');
  const t0 = Date.now();
  while (Date.now() - t0 < 4000 * SLOW) { const g = await h.game(); if (g.rolling || (g.lastPower ?? 0) >= powerTarget) break; const pw = await page.locator('[data-bowl="power"]').inputValue().catch(() => '0'); if (+pw >= powerTarget * 100) break; }
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.arcadeQA.state().game?.rolling, undefined, { timeout: 8000 * SLOW });
}

try {
  await h.boot();
  await h.enter('neon-bowling');
  await page.waitForTimeout(1200);
  await h.shot('bowling-start.png');
  let n = 0;
  while (n < 24) {
    const g = await ready();
    if (g.over || (await page.locator('#modal button').count())) break;
    const gutterBall = n === 3;
    await deliver(gutterBall ? 90 : [0, -12, 12, 0, 20, -20][n % 6], [0.72, 0.6, 0.85, 0.7, 0.78][n % 5], gutterBall ? 'ArrowUp' : null);
    if (gutterBall) report.gutterAttempt = { angle: await page.locator('[data-bowl="angle"]').inputValue().catch(() => '?') };
    if (n === 0) { await page.waitForTimeout(700); await h.shot('bowling-ball-rolling.png'); await page.waitForTimeout(1300); await h.shot('bowling-pin-impact.png'); }
    await page.waitForFunction(() => { const g = window.arcadeQA.state().game; return !g || !g.rolling || g.over; }, undefined, { timeout: 20000 * SLOW });
    const after = await h.game();
    report.deliveries.push({ n, frame: after.currentFrame + 1, gutter: !!after.lastDelivery?.gutter, knocked: after.lastDelivery?.knocked, intendedGutter: gutterBall });
    n++;
  }
  await page.waitForSelector('#modal button', { timeout: 60000 * SLOW });
  const g = await h.game();
  const expected = scoreRolls(g.rolls).total;
  report.rolls = g.rolls; report.pinfall = g.pinfall; report.expected = expected;
  assert(g.rolls.length >= 11 && g.rolls.length <= 21, `full game roll count, got ${g.rolls.length}`);
  assert(g.pinfall === expected, `scoreboard ${g.pinfall} must equal standard scoring ${expected}`);
  assert(report.deliveries.some(x => x.intendedGutter && x.gutter), 'aiming far right produced a gutter ball');
  const save = page.getByRole('button', { name: /save/i });
  if (await save.isVisible().catch(() => false)) { await save.click(); await page.waitForTimeout(600); }
  await h.shot('bowling-results.png');
  await page.locator('#modal button').filter({ hasText: /again/i }).first().click();
  await h.waitGame(g => g.rolls.length === 0 && g.currentFrame === 0, null, 10000);
  await h.toLobby();
  assert(h.errors.length === 0, 'browser errors: ' + h.errors.join(' | '));
  report.pass = true;
} catch (err) {
  report.pass = false; report.failure = String(err.message || err);
  await h.shot('failure.png').catch(() => {});
} finally {
  await h.close();
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, deliveries: report.deliveries.length, gutters: report.deliveries.filter(x => x.gutter).length, knocked: report.deliveries.map(x => x.knocked).join(',') }, null, 2));
  if (!report.pass) process.exitCode = 1;
}
