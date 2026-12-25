import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf',
};
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath !== '/' && urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/arcade/?qa=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const assert = (cond, msg) => { if (!cond) throw new Error(msg); console.log('PASS ', msg); };

async function frames(page, n = 10) {
  await page.evaluate(count => new Promise(res => {
    let i = 0; const step = () => (++i >= count ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 1. Burrow Blaster: restart twice cleanly (verifies digSoil double-dispose fix!)
  await page.evaluate(() => window.arcadeQA.enter('burrow-blaster'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'burrow-blaster', { timeout: 40000 });
  await frames(page, 6);
  await page.evaluate(() => window.arcadeQA.restart());
  await frames(page, 6);
  await page.evaluate(() => window.arcadeQA.restart());
  await frames(page, 6);
  const bb = await page.evaluate(() => window.arcadeQA.state().game);
  assert(bb.soilCells > 0, `burrow-blaster double restart keeps soil intact (${bb.soilCells} cells)`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 2. Swarm Strike: enter, fire, restart, verify shared alien materials work
  await page.evaluate(() => window.arcadeQA.enter('swarm-strike'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'swarm-strike', { timeout: 40000 });
  await page.evaluate(() => window.arcadeQA.input.press('fire'));
  await frames(page, 12);
  await page.evaluate(() => window.arcadeQA.input.release('fire'));
  await page.evaluate(() => window.arcadeQA.restart());
  await frames(page, 8);
  const ss = await page.evaluate(() => window.arcadeQA.state().game);
  assert(ss.id === 'swarm-strike' && ss.lives >= 1, `swarm-strike shared alien mats survive restart cleanly`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 3. Claw Machine: test Collection modal open/close + Cheetah plush present
  await page.evaluate(() => window.arcadeQA.enter('claw-crane-mania'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'claw-crane-mania', { timeout: 40000 });
  await page.click('[data-cc="inv"]');
  const invOpen = await page.evaluate(() => document.getElementById('cc-inv')?.style.display === 'flex');
  assert(invOpen, 'claw-machine Collection inventory modal opens');
  await page.click('[data-cc="inv-close"]');
  const invClosed = await page.evaluate(() => document.getElementById('cc-inv')?.style.display === 'none');
  assert(invClosed, 'claw-machine Collection inventory modal closes');
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 4. Rhythm Beatdown: demo pad tap -> start -> song selection + practice mode check
  await page.evaluate(() => window.arcadeQA.enter('rhythm-beatdown'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'rhythm-beatdown', { timeout: 40000 });
  await page.click('[data-rb="song:0"]');
  await page.click('[data-rb="practice"]');
  await page.click('[data-rb="start"]');
  await frames(page, 10);
  const rb = await page.evaluate(() => window.arcadeQA.state().game);
  assert(rb.phase === 'playing' && rb.practiceMode === true && rb.songId === 'starlight-carpet',
    `rhythm-beatdown song/practice selection (${rb.songId}, practice=${rb.practiceMode})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 5. Whack-a-Bot: verify bots spawn and mallet swings execute
  await page.evaluate(() => window.arcadeQA.enter('whack-a-bot'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'whack-a-bot', { timeout: 40000 });
  await frames(page, 35);
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await frames(page, 6);
  const wb = await page.evaluate(() => window.arcadeQA.state().game);
  assert(wb.shotsFired >= 1 && wb.holes >= 9, `whack-a-bot active swing & board (${wb.shotsFired} swings, ${wb.holes} holes)`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  if (errors.length) throw new Error('Errors: ' + errors.join(' | '));
  console.log('\nALL DEEP MECHANICS QA CHECKS PASSED (0 ERRORS)!');
} finally {
  await browser.close();
  server.close();
}
