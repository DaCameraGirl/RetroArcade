// Grand Hoops gameplay QA with real keyboard input.
// Timed mode: shoot with charged power, confirm the live ball rebounds and the
// rebounder lob-passes it back (no teleport). Practice mode: chase the rebound
// on foot and collect it. 3-PT contest: run out the rack to a game over.
import path from 'node:path';
import fs from 'node:fs/promises';
import { openArcade, assert } from './lib/arcade-harness.mjs';

const outDir = path.resolve('qa/hoops');
// Software-rendered CI runs at a few fps and the game caps dt, so game time runs slow there.
const SLOW = process.env.CI ? 4 : 1;
const h = await openArcade({ outDir });
const { page } = h;
const report = { timed: {}, practice: {}, contest: {}, errors: h.errors };

async function shoot(target = 0.66, shotName) {
  await page.keyboard.down('Space');
  const t0 = Date.now();
  while (Date.now() - t0 < 3000 * SLOW) {
    const g = await h.game();
    if (g.power >= target - 0.02) break;
  }
  await page.keyboard.up('Space');
  await h.waitGame(g => g.state === 'in_flight', null, 4000 * SLOW);
  if (shotName) { await page.waitForTimeout(280); await h.shot(shotName); }
  await page.waitForFunction(() => document.querySelector('#modal button') || window.arcadeQA.state().game?.state !== 'in_flight', undefined, { timeout: 8000 * SLOW });
}
const clickMode = async m => { await page.locator(`[data-nh="mode:${m}"]`).click(); await page.waitForTimeout(250); };

try {
  await h.boot();
  await h.enter('neon-hoops');
  await page.waitForTimeout(800);
  await h.shot('hoops-start.png');
  await page.evaluate(() => window.arcadeQA.poolQa()?.qaResetBallStep?.());

  // Timed mode: six shots at a free-throw-ish power from the start spot.
  for (let i = 0; i < 6; i++) {
    await shoot([0.66, 0.6, 0.72, 0.64, 0.68, 0.62][i], i === 0 ? 'hoops-ball-in-flight.png' : null);
    const g = await h.game();
    if (g.state === 'loose' && i === 0) { await page.waitForTimeout(350); await h.shot('hoops-live-rebound.png'); }
    await h.waitGame(g => g.state === 'dribbling', null, 9000 * SLOW);
  }
  let g = await h.game();
  report.timed = { shots: g.shotsFired, made: g.made, score: g.score, passes: g.passes, pickups: g.pickups, maxBallStep: +g.maxBallStep.toFixed(3), at: g.maxBallStepState };
  assert(g.shotsFired === 6, 'six shots counted');
  assert(g.passes >= 1 && g.pickups >= 6, 'rebounder passed the ball back and it was caught');
  assert(g.maxBallStep < 15, `ball teleported: peak speed ${g.maxBallStep} m/s`);
  assert(g.score === 0 ? g.made === 0 : g.made > 0, 'score matches makes');

  // Practice mode: walk to the rebound and collect it before the pass.
  await clickMode('practice');
  await page.evaluate(() => window.arcadeQA.poolQa()?.qaResetBallStep?.());
  await shoot(0.95); // deliberately long so the ball rebounds away
  const pickupsBefore = (await h.game()).pickups, passesBefore = (await h.game()).passes;
  const t0 = Date.now(); let walked = false;
  while (Date.now() - t0 < 2600 * SLOW) {
    g = await h.game();
    if (g.state === 'dribbling') break;
    const dx = g.ball[0] - g.player[0], dz = g.ball[2] - g.player[2];
    const keys = [];
    if (Math.abs(dx) > 0.3) keys.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (Math.abs(dz) > 0.3) keys.push(dz < 0 ? 'ArrowUp' : 'ArrowDown');
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(90);
    for (const k of keys) await page.keyboard.up(k);
    walked = walked || keys.length > 0;
    if (!walked) continue;
    if (Date.now() - t0 > 500 && Date.now() - t0 < 700) await h.shot('hoops-chasing-rebound.png');
  }
  await h.waitGame(g => g.state === 'dribbling', null, 9000 * SLOW);
  g = await h.game();
  report.practice = { walked, collectedOnFoot: g.pickups > pickupsBefore && g.passes === passesBefore, viaPass: g.passes > passesBefore, maxBallStep: +g.maxBallStep.toFixed(3), at: g.maxBallStepState };
  assert(g.maxBallStep < 15, 'no teleport in practice mode');

  // 3-PT contest: 15 rack balls to a game over, then Play Again.
  await clickMode('3pt');
  for (let i = 0; i < 15; i++) {
    if ((await page.locator('#modal button').count()) > 0) break;
    await shoot(0.74);
    if ((await page.locator('#modal button').count()) > 0) break;
  }
  await page.waitForSelector('#modal button', { timeout: 10000 * SLOW });
  const save = page.getByRole('button', { name: /save/i });
  if (await save.isVisible().catch(() => false)) { await save.click(); await page.waitForTimeout(600); }
  await h.shot('hoops-contest-results.png');
  report.contest.buttons = await page.locator('#modal button').allTextContents();
  await page.locator('#modal button').filter({ hasText: /again/i }).first().click();
  await h.waitGame(g => g.shotsFired === 0 && g.score === 0, null, 8000 * SLOW);
  report.contest.restart = 'play again resets the session';
  await h.toLobby();
  assert((await h.st()).mode === 'lobby', 'back at the hub');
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
