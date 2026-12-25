// Plays every one of the 30 attractions through real browser input against a
// deployed build (default: the live GitHub Pages site) or a local server.
//
// For each game: enter from the lobby, play ~10 s with real keyboard, mouse
// and pointer input, record whether the game state responds to the controls
// and whether the score moves, capture a mid-play screenshot, end the round,
// use the results screen's PLAY AGAIN button and confirm the round reset,
// then use the results screen's exit button and confirm the lobby returns.
//
//   ARCADE_URL=https://dacameragirl.github.io/RetroArcade/ node tests/live-30-gameplay-qa.mjs
//   ARCADE_URL=local node tests/live-30-gameplay-qa.mjs   (serves this checkout)
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { openArcade } from './lib/arcade-harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const LIVE = 'https://dacameragirl.github.io/RetroArcade/';
const target = process.env.ARCADE_URL || LIVE;
const OUT = path.resolve(process.env.ARCADE_QA_OUT || 'qa/live-30');
const ONLY = (process.env.ARCADE_QA_GAMES || '').split(',').filter(Boolean);
const SLOW = process.env.CI ? 4 : 1;
const PLAY_MS = +(process.env.ARCADE_QA_PLAY_MS || 10000);
await fs.mkdir(OUT, { recursive: true });

const ALL_30 = [
  'neon-hoops', 'grand-slam-tennis', 'neon-bowling', 'rhythm-beatdown', 'claw-crane-mania',
  'royal-greens-golf', 'neon-pool', 'neon-air-hockey', 'neon-pong', 'neon-shuffleboard',
  'skee-roll-blitz', 'cosmic-pinball', 'memory-matrix', 'apex-gp', 'target-gallery',
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
];
const games = ONLY.length ? ALL_30.filter(g => ONLY.includes(g)) : ALL_30;

let h, page, browser, context;
if (target === 'local') {
  h = await openArcade({ outDir: OUT, video: true });
  page = h.page;
} else {
  browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: path.join(OUT, 'videos'), size: { width: 1280, height: 720 } } });
  page = await context.newPage();
  page.setDefaultTimeout(30000 * SLOW);
  await page.goto(new URL('arcade/?qa=1', target).href, { waitUntil: 'domcontentloaded' });
}
const errors = h?.errors || [];
if (!h) {
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|favicon/.test(m.text())) errors.push('console: ' + m.text()); });
}
const st = () => page.evaluate(() => window.arcadeQA.state());

await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar')?.disabled, undefined, { timeout: 90000 * SLOW });
await page.evaluate(() => window.arcadeQA.start());
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 * SLOW });

// Numbers inside the game's QA snapshot, flattened, to see whether input moved anything.
const flat = (o, p = '', out = {}) => {
  if (o == null) return out;
  if (typeof o === 'number') out[p] = o;
  else if (typeof o === 'string' || typeof o === 'boolean') out[p] = String(o);
  else if (Array.isArray(o)) o.slice(0, 40).forEach((v, i) => flat(v, `${p}[${i}]`, out));
  else if (typeof o === 'object') for (const [k, v] of Object.entries(o)) flat(v, p ? `${p}.${k}` : k, out);
  return out;
};
const changed = (a, b) => Object.keys({ ...a, ...b }).filter(k => a[k] !== b[k]);

async function openSetup(id) {
  // Games that open on a setup panel: pick the first playable mode.
  const tries = { 'rhythm-beatdown': '[data-rb="start"]', 'neon-air-hockey': '[data-mode="bot"]' };
  if (tries[id]) { const b = await page.$(tries[id]); if (b) await b.click().catch(() => {}); }
  // Memory Matrix ignores input while it shows the sequence; play once it asks for input.
  if (id === 'memory-matrix') await page.waitForFunction(() => window.arcadeQA.state().game?.phase === 'input', undefined, { timeout: 60000 * SLOW });
  // Otherwise press the setup panel's main play button, if the game opened on one.
  const start = page.getByRole('button', { name: /^(play vs (bot|ai)|vs ai|solo|single race|quick (play|race)|start( (race|game|match|round))?|play|begin|tee off|race)$/i });
  for (let i = 0; i < await start.count(); i++) {
    const b = start.nth(i);
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(400); break; }
  }
}

async function play(id, ms) {
  const box = await page.locator('#gl').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  const t0 = Date.now(); let k = 0, maxScore = 0, samples = [];
  const first = flat((await st()).game);
  while (Date.now() - t0 < ms) {
    const key = keys[k % keys.length];
    await page.keyboard.down(key);
    await page.mouse.move(cx + Math.sin(k) * box.width * .25, cy + Math.cos(k * .7) * box.height * .2, { steps: 4 });
    if (k % 2 === 0) { await page.keyboard.down('Space'); await page.waitForTimeout(k % 4 === 0 ? 650 : 140); await page.keyboard.up('Space'); }
    if (k % 3 === 0) { await page.mouse.down(); await page.mouse.move(cx + 40, cy - 160, { steps: 6 }); await page.mouse.up(); }
    if (k % 5 === 0) await page.mouse.click(cx + Math.cos(k) * 120, cy + Math.sin(k) * 90);
    if (k % 7 === 0) await page.keyboard.press('KeyE');
    await page.waitForTimeout(160);
    await page.keyboard.up(key);
    const g = (await st()).game;
    if (!g || (await st()).mode !== 'playing') break;
    maxScore = Math.max(maxScore, +g.score || 0);
    samples.push(flat(g));
    k++;
  }
  const last = samples.at(-1) || first;
  return { responded: changed(first, last).filter(k => !/time|clock|elapsed|frame|fps/i.test(k)), maxScore, firstScore: +first.score || 0 };
}

// The results screen may first ask to save a high score.
async function results(which) {
  const want = page.locator(`button[data-a="${which}"]:visible`), save = page.locator('button[data-a="ok"]:visible');
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 * SLOW) {
    if (await want.count()) return want.first();
    if (await save.count()) await save.first().click().catch(() => {});
    await page.waitForTimeout(250);
  }
  throw new Error(`results screen without ${which}`);
}
const report = { target, started: new Date().toISOString(), games: {}, errors };
for (const id of games) {
  const r = report.games[id] = { pass: false };
  const before = errors.length;
  try {
    await page.evaluate(g => window.arcadeQA.enter(g), id);
    await page.waitForFunction(g => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === g, id, { timeout: 40000 * SLOW });
    await page.waitForTimeout(600);
    await openSetup(id);
    const p = await play(id, PLAY_MS * (process.env.CI ? 1.5 : 1));
    r.controlsChanged = p.responded.length; r.sampleChanges = p.responded.slice(0, 6);
    r.scoreDuringPlay = p.maxScore; r.scored = p.maxScore > p.firstScore;
    await page.screenshot({ path: path.join(OUT, `${id}-play.png`) });
    // Finish the round and use the results screen like a player would.
    const scoreAtFinish = (await st()).game?.score ?? 0;
    await page.evaluate(() => { window.arcadeQA.finish(); });
    const again = await results('again');
    r.resultsShown = true;
    await page.screenshot({ path: path.join(OUT, `${id}-results.png`) });
    await again.click();
    await page.waitForFunction(g => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === g, id, { timeout: 20000 * SLOW });
    await page.waitForTimeout(500);
    const after = (await st()).game;
    r.restarted = (+after.score || 0) <= (scoreAtFinish || 0) && (+after.score || 0) <= p.maxScore;
    r.scoreAfterRestart = +after.score || 0;
    await page.evaluate(() => { window.arcadeQA.finish(); });
    await (await results('exit')).click();
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 20000 * SLOW });
    r.backInLobby = true;
    r.errors = errors.slice(before);
    r.pass = r.controlsChanged > 0 && r.resultsShown && r.restarted && r.backInLobby && r.errors.length === 0;
  } catch (e) {
    r.failure = String(e.message || e).split('\n')[0];
    r.errors = errors.slice(before);
    await page.screenshot({ path: path.join(OUT, `${id}-failure.png`) }).catch(() => {});
    await page.evaluate(() => window.arcadeQA.exit?.()).catch(() => {});
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 15000 * SLOW }).catch(() => {});
  }
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${id.padEnd(20)} controls=${r.controlsChanged ?? '-'} score=${r.scoreDuringPlay ?? '-'}${r.scored ? '' : ' (no score in random play)'} results=${!!r.resultsShown} restart=${!!r.restarted} lobby=${!!r.backInLobby}${r.failure ? ' :: ' + r.failure : ''}`);
}
const failed = Object.entries(report.games).filter(([, r]) => !r.pass).map(([id]) => id);
report.pass = failed.length === 0;
report.scored = Object.entries(report.games).filter(([, r]) => r.scored).map(([id]) => id);
await fs.writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\n${games.length - failed.length}/${games.length} games passed on ${target}${failed.length ? ' · failed: ' + failed.join(', ') : ''}`);
console.log(`${report.scored.length}/${games.length} scored during random real-input play`);
if (h) await h.close(); else { await context.close(); await browser.close(); }
if (!report.pass) process.exitCode = 1;
