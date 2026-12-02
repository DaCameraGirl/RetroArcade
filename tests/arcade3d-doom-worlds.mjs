import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = 'http://127.0.0.1:8765/arcade/?qa=1';
const OUT = 'qa/arcade3d';
fs.mkdirSync(OUT, { recursive: true });

const WORLD_BOSS_LEVELS = [
  { lv: 5, name: '1. Suburban Backyard (Mega-Cone Boss)' },
  { lv: 10, name: '2. Haunted Cemetery (Necro-Lord Boss)' },
  { lv: 15, name: '3. Abandoned Farm (Scare-Gargantuar)' },
  { lv: 20, name: '4. Toxic Swamp (Sludge-Titan Boss)' },
  { lv: 25, name: '5. Midnight Carnival (Ringmaster Boss)' },
  { lv: 30, name: '6. Zombie Apocalypse (Doom-Emperor)' },
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();

const errors = [];
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.setItem('retroarcade3d_doom_v2', JSON.stringify({ unlocked: 30, stars: {} }));
});
try {
  await page.waitForFunction(() => Boolean(window.arcadeQA), null, { timeout: 20000 });
} catch (err) {
  console.error('Boot errors:', errors);
  throw err;
}

await page.waitForSelector('#boot-start:not([disabled])', { timeout: 15000 });
await page.click('#boot-start', { force: true });
await page.waitForTimeout(400);
await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
await page.waitForFunction(() => window.arcadeQA.state().game?.state === 'playing', null, { timeout: 10000 });
await page.waitForTimeout(300);

const results = [];
const shots = [];

for (let i = 0; i < WORLD_BOSS_LEVELS.length; i++) {
  const { lv, name } = WORLD_BOSS_LEVELS[i];
  await page.evaluate(l => window.arcadeQA.doomLevel(l), lv);
  await page.waitForTimeout(250);

  // Plant 3 distinct plants across lanes using dock cards + cursor keys + Space
  const cardCount = await page.locator('#doom-dock [data-card]').count();
  const picks = [0, Math.min(4, cardCount - 1), Math.min(cardCount - 1, 9)];
  for (let p = 0; p < picks.length; p++) {
    await page.locator(`#doom-dock [data-card="${picks[p]}"]`).click();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100);
  }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');

  // Spawn the world's unique boss and let combat/projectiles play out
  await page.evaluate(() => window.arcadeQA.doomBoss());
  await page.waitForTimeout(1600);

  const st = await page.evaluate(() => window.arcadeQA.state().game);
  results.push({ lv, name, world: st.world, unlockedPlants: st.unlockedPlants, plants: st.plants, enemies: st.enemies, shotsFired: st.shotsFired, sig: st.sig });

  const file = path.join(OUT, `doom-world-${i + 1}.png`);
  const buf = await page.screenshot({ path: file });
  shots.push({ label: name, dataUrl: 'data:image/png;base64,' + buf.toString('base64') });
}

// Build 3x2 contact sheet of all 6 worlds + bosses
await page.setContent(`<!doctype html><html><body style="margin:0;background:#0a0e16;color:#fff;font-family:monospace">
<canvas id="c" width="1920" height="760"></canvas>
<script>
const shots = ${JSON.stringify(shots)};
const c = document.getElementById('c');
const ctx = c.getContext('2d');
ctx.fillStyle = '#0a0e16'; ctx.fillRect(0, 0, c.width, c.height);
ctx.fillStyle = '#78ff9a'; ctx.font = 'bold 22px monospace';
ctx.fillText('GARDEN OF DOOM — ALL 6 WORLDS & 6 BOSSES', 20, 30);
Promise.all(shots.map(s => new Promise(res => {
  const img = new Image(); img.onload = () => res({ img, label: s.label }); img.src = s.dataUrl;
}))).then(list => {
  const cols = 3, w = 620, h = 340, pad = 16;
  list.forEach((it, idx) => {
    const col = idx % cols, row = Math.floor(idx / cols);
    const x = 16 + col * (w + pad), y = 48 + row * (h + 18);
    ctx.drawImage(it.img, x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(x, y, w, 26);
    ctx.fillStyle = '#ffe448'; ctx.font = 'bold 14px monospace';
    ctx.fillText(it.label, x + 8, y + 18);
  });
  window.__sheetDone = true;
});
</script></body></html>`);
await page.waitForFunction(() => window.__sheetDone === true, null, { timeout: 15000 });
await page.locator('#c').screenshot({ path: path.join(OUT, 'doom-worlds-contact-sheet.png') });

const videoPath = await page.video()?.path();
await context.close();
await browser.close();

if (videoPath && fs.existsSync(videoPath)) {
  const dest = path.join(OUT, 'doom-gameplay.webm');
  if (fs.existsSync(dest)) fs.unlinkSync(dest);
  fs.renameSync(videoPath, dest);
}

const uniqueWorlds = new Set(results.map(r => r.world)).size;
const uniqueSigs = new Set(results.map(r => r.sig)).size;
console.log(JSON.stringify({ ok: errors.length === 0 && uniqueWorlds === 6 && uniqueSigs === 6, errors, uniqueWorlds, uniqueSigs, results }, null, 2));
if (errors.length > 0 || uniqueWorlds < 6 || uniqueSigs < 6) process.exit(1);
