import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = process.cwd();
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.hdr': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  try {
    res.writeHead(200, { 'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(await fs.readFile(filePath));
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const outDir = path.join(root, 'qa', 'exotic-salon');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME ||
  (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const ALL_24_SLOTS = [
  'fruit', 'egypt', 'ocean', 'wild', 'cosmic', 'dragon', 'diamond', 'neon', 'haunt',
  'garden', 'paradise', 'sovereign',
  'aurora', 'lantern', 'carousel',
  'pharaoh', 'atlantis', 'nebula', 'caldera', 'imperial', 'glacier', 'rainforest', 'crown', 'deco',
];
const NEW_9_EXOTIC = ['pharaoh', 'atlantis', 'nebula', 'caldera', 'imperial', 'glacier', 'rainforest', 'crown', 'deco'];

const report = { totalSlotsVerified: 0, headerFix: null, exoticSlots: {}, frameTimingMs: null, errors: [] };

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', e => report.errors.push(`pageerror: ${e}`));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });

  await page.addInitScript(() => {
    localStorage.setItem('retroarcade3d_lounge_v1', JSON.stringify({ credits: 5000, jackpot: 5000 }));
  });

  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 60000 });
  await page.locator('#lounge-start').dispatchEvent('click');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');

  // Check directory lists all 24 slots + Exotic Slot Salon area
  const dirHtml = await page.evaluate(() => document.getElementById('lounge-directory-stations')?.innerHTML || '');
  for (const id of ALL_24_SLOTS) {
    if (!dirHtml.includes(`data-lounge-station="${id}"`)) {
      throw new Error(`Directory missing slot machine: ${id}`);
    }
  }
  if (!dirHtml.includes('data-lounge-area="casino-exotic"')) {
    throw new Error('Directory missing casino-exotic room area link');
  }
  report.totalSlotsVerified = ALL_24_SLOTS.length;
  console.log(`DIRECTORY CHECK: ALL ${ALL_24_SLOTS.length} SLOTS + EXOTIC SALON AREA PRESENT`);

  // Re-verify Emerald Conservatory header spacing fix
  await page.evaluate(() => window.loungeQA.enter('garden'));
  await page.waitForFunction(() => window.loungeQA.state().mode === 'seated');
  await page.waitForTimeout(350);
  const headerRects = await page.evaluate(() => {
    const h1 = document.querySelector('#lounge-play h1')?.getBoundingClientRect();
    const btn = document.querySelector('#lounge-leave')?.getBoundingClientRect();
    return h1 && btn ? { h1Right: h1.right, btnLeft: btn.left, gap: btn.left - h1.right } : null;
  });
  report.headerFix = headerRects;
  await page.screenshot({ path: path.join(outDir, 'garden-header-fix.png') });
  console.log('GARDEN HEADER CHECK:', JSON.stringify(headerRects));
  await page.locator('#lounge-leave').click();
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');

  // Navigate to Dedicated Exotic 3D Slot Salon wing via ?area= / directory click
  await page.locator('#lounge-directory-btn').click();
  await page.locator('[data-lounge-area="casino-exotic"]').click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'salon-overview.png') });

  // Measure basic frame timing inside the Exotic Slot Salon
  report.frameTimingMs = await page.evaluate(() => new Promise(resolve => {
    const deltas = [];
    let last = performance.now();
    let count = 0;
    function tick(now) {
      deltas.push(now - last);
      last = now;
      if (++count >= 25) {
        deltas.sort((a, b) => a - b);
        const avg = deltas.reduce((s, v) => s + v, 0) / deltas.length;
        resolve({ avg: +avg.toFixed(1), p95: +deltas[Math.floor(deltas.length * 0.95)].toFixed(1), samples: deltas.length });
        return;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }));
  console.log('EXOTIC SALON FRAME TIMING:', JSON.stringify(report.frameTimingMs));

  // Verify all 9 new exotic slot machines individually
  for (const id of NEW_9_EXOTIC) {
    await page.evaluate(slotId => window.loungeQA.enter(slotId), id);
    await page.waitForFunction(() => window.loungeQA.state().mode === 'seated');
    await page.waitForTimeout(id === 'pharaoh' ? 950 : 300);
    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await page.evaluate(() => window.loungeQA.click('spin'));
    const wagered = await page.evaluate(() => window.loungeQA.state().game);
    if (!wagered.busy || wagered.bank.credits !== before - wagered.bet) {
      throw new Error(`${id}: spin did not debit wager (${before} -> ${wagered.bank.credits}, bet=${wagered.bet})`);
    }
    await page.waitForFunction(() => !window.loungeQA.state().game.busy, undefined, { timeout: 20000 });
    if (await page.evaluate(() => !!window.loungeQA.state().game.bonus)) {
      await page.evaluate(() => window.loungeQA.click('bonus-0'));
      await page.waitForTimeout(200);
    }
    const settled = await page.evaluate(() => window.loungeQA.state().game);
    if (['pharaoh', 'imperial', 'glacier', 'deco'].includes(id)) {
      await page.screenshot({ path: path.join(outDir, `${id}-settled.png`) });
    }
    report.exoticSlots[id] = { before, bet: wagered.bet, after: settled.bank.credits };
    console.log(`EXOTIC SALON ${id}: PASS (before=${before} bet=${wagered.bet} after=${settled.bank.credits})`);
    await page.locator('#lounge-leave').click();
    await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');
  }

  await context.close();
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  if (report.errors.length > 0) {
    console.error('ERRORS:', report.errors);
    process.exitCode = 1;
  } else {
    console.log('EXOTIC 3D SLOT SALON (24 SLOTS) QA: ALL PASS (errs=0)');
  }
} finally {
  await browser.close();
  server.close();
}
