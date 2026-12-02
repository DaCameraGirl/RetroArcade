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
const outDir = path.join(root, 'qa', 'gameplay-evidence', 'final', 'credits');
await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(path.join(outDir, 'videos'), { recursive: true });

const chromePath = process.env.ARCADE_CHROME ||
  (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: path.join(outDir, 'videos'), size: { width: 960, height: 600 } },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
await page.addInitScript(() => {
  if (!sessionStorage.getItem('qa-lounge-credit-seed')) {
    localStorage.setItem('retroarcade3d_lounge_v1', JSON.stringify({ credits: 1234, jackpot: 'corrupt' }));
    sessionStorage.setItem('qa-lounge-credit-seed', '1');
  }
});
let contextClosed = false;

try {
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 45000 });
  await page.locator('#lounge-start').dispatchEvent('click');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk');
  await page.evaluate(() => window.loungeQA.enter('fruit'));
  await page.waitForFunction(() => window.loungeQA.state().mode === 'seated');

  const initialBank = await page.evaluate(() => window.loungeQA.state().game.bank);
  if (initialBank.credits !== 1234 || initialBank.jackpot !== 5000) {
    throw new Error(`Lounge save recovery did not preserve the valid balance: ${JSON.stringify(initialBank)}`);
  }
  const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
  await page.evaluate(() => window.loungeQA.click('spin'));
  const wagered = await page.evaluate(() => window.loungeQA.state().game);
  if (!wagered.busy || wagered.bank.credits !== before - wagered.bet) throw new Error('Slot spin did not debit the wager before resolving');

  await page.waitForFunction(() => !window.loungeQA.state().game.busy, undefined, { timeout: 20000 });
  if (await page.evaluate(() => !!window.loungeQA.state().game.bonus)) {
    await page.evaluate(() => window.loungeQA.click('bonus-0'));
  }
  const settled = await page.evaluate(() => window.loungeQA.state().game);
  await page.screenshot({ path: path.join(outDir, 'lounge-credit-spin.png') });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 45000 });
  const restored = await page.evaluate(() => window.loungeQA.state().game.bank);
  const report = { initialBank, before, bet: wagered.bet, settled: settled.bank, restored, errors };
  await fs.writeFile(path.join(outDir, 'lounge-credits-report.json'), JSON.stringify(report, null, 2));
  if (restored.credits !== settled.bank.credits || restored.jackpot !== settled.bank.jackpot || errors.length) {
    throw new Error(`Practice credits did not persist cleanly: ${JSON.stringify(report)}`);
  }
  const video = page.video();
  await context.close();
  contextClosed = true;
  await video.saveAs(path.join(outDir, 'videos', 'lounge-credit-spin.webm'));
  console.log(JSON.stringify({ pass: true, report }, null, 2));
} finally {
  if (!contextClosed) await context.close();
  await browser.close();
  server.close();
}
