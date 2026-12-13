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
const outDir = path.join(root, 'qa', 'exotic-slots');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME ||
  (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const report = { slots: {}, games: {}, errors: [] };

try {
  // 1. Verify the 3 new exotic 3D slot machines in Grand Casino
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const loungeErrors = [];
  page.on('pageerror', e => loungeErrors.push(`lounge pageerror: ${e}`));
  page.on('console', m => { if (m.type() === 'error') loungeErrors.push(`lounge console: ${m.text()}`); });

  await page.addInitScript(() => {
    localStorage.setItem('retroarcade3d_lounge_v1', JSON.stringify({ credits: 2500, jackpot: 5000 }));
  });

  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 45000 });
  await page.locator('#lounge-start').dispatchEvent('click');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');

  // Verify directory lists all 3 exotic machines
  const dirHtml = await page.evaluate(() => document.getElementById('lounge-directory-stations')?.innerHTML || '');
  for (const id of ['garden', 'paradise', 'sovereign']) {
    if (!dirHtml.includes(`data-lounge-station="${id}"`)) {
      throw new Error(`Directory missing exotic slot machine: ${id}`);
    }
  }

  for (const id of ['garden', 'paradise', 'sovereign']) {
    await page.evaluate((slotId) => window.loungeQA.enter(slotId), id);
    await page.waitForFunction(() => window.loungeQA.state().mode === 'seated');
    await page.waitForTimeout(350);

    const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
    await page.evaluate(() => window.loungeQA.click('spin'));
    const wagered = await page.evaluate(() => window.loungeQA.state().game);
    if (!wagered.busy || wagered.bank.credits !== before - wagered.bet) {
      throw new Error(`${id}: spin did not debit wager (${before} -> ${wagered.bank.credits}, bet=${wagered.bet})`);
    }
    await page.waitForFunction(() => !window.loungeQA.state().game.busy, undefined, { timeout: 20000 });
    if (await page.evaluate(() => !!window.loungeQA.state().game.bonus)) {
      await page.evaluate(() => window.loungeQA.click('bonus-0'));
      await page.waitForTimeout(250);
    }
    const settled = await page.evaluate(() => window.loungeQA.state().game);
    await page.screenshot({ path: path.join(outDir, `${id}-settled.png`) });
    report.slots[id] = { before, bet: wagered.bet, after: settled.bank.credits, lastWin: settled.lastWin || 0 };
    console.log(`EXOTIC SLOT ${id}: PASS (before=${before} bet=${wagered.bet} after=${settled.bank.credits})`);
    await page.locator('#lounge-leave').click();
    await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');
  }

  await page.evaluate(() => window.loungeQA.leave?.());
  report.errors.push(...loungeErrors);
  await context.close();

  // 2. Verify upgraded arcade games (Skee-Roll & Ping Pong) with zero errors
  const arcadeCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const arcadePage = await arcadeCtx.newPage();
  const arcadeErrors = [];
  arcadePage.on('pageerror', e => arcadeErrors.push(`arcade pageerror: ${e}`));
  arcadePage.on('console', m => { if (m.type() === 'error') arcadeErrors.push(`arcade console: ${m.text()}`); });

  await arcadePage.goto(`${base}/arcade/index.html?qa=1&game=skee-roll-blitz`, { waitUntil: 'domcontentloaded' });
  await arcadePage.waitForFunction(() => Boolean(window.arcadeQA?.state?.()), undefined, { timeout: 45000 });
  await arcadePage.waitForTimeout(600);
  const skeeState = await arcadePage.evaluate(() => window.arcadeQA.state());
  await arcadePage.screenshot({ path: path.join(outDir, 'skee-roll-check.png') });
  report.games['skee-roll-blitz'] = { state: skeeState?.state, score: skeeState?.score };
  console.log('ARCADE skee-roll-blitz: PASS', JSON.stringify(report.games['skee-roll-blitz']));

  await arcadePage.goto(`${base}/arcade/index.html?qa=1&game=neon-pong`, { waitUntil: 'domcontentloaded' });
  await arcadePage.waitForFunction(() => Boolean(window.arcadeQA?.state?.()), undefined, { timeout: 45000 });
  await arcadePage.waitForTimeout(600);
  const pongState = await arcadePage.evaluate(() => window.arcadeQA.state());
  await arcadePage.screenshot({ path: path.join(outDir, 'neon-pong-check.png') });
  report.games['neon-pong'] = { state: pongState?.state, score: pongState?.score };
  console.log('ARCADE neon-pong: PASS', JSON.stringify(report.games['neon-pong']));

  report.errors.push(...arcadeErrors);
  await arcadeCtx.close();

  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  if (report.errors.length > 0) {
    console.error('ERRORS:', report.errors);
    process.exitCode = 1;
  } else {
    console.log('EXOTIC SLOTS & AVATAR QA: ALL PASS (errs=0)');
  }
} finally {
  await browser.close();
  server.close();
}
