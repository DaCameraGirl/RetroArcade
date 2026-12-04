import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = (process.argv[2] || 'https://dacameragirl.github.io/RetroArcade').replace(/\/$/, '');
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const report = { base, checkedAt: new Date().toISOString(), errors: [] };
page.on('pageerror', error => report.errors.push(`pageerror: ${error.message}`));
page.on('console', message => { if (message.type() === 'error') report.errors.push(`console: ${message.text()}`); });

try {
  const landing = await page.request.get(`${base}/`);
  const arcade = await page.goto(`${base}/arcade/?qa=1&release=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  report.http = { landing: landing.status(), arcade: arcade.status() };
  if (landing.status() !== 200 || arcade.status() !== 200) throw new Error('Public routes did not return 200');
  await page.waitForSelector('#boot-start:not([disabled])', { timeout: 60000 });
  await page.tap('#boot-start');
  await page.waitForFunction(() => window.arcadeQA?.state()?.mode === 'lobby', undefined, { timeout: 15000 });
  await page.tap('#resort-btn');
  report.cabinets = await page.locator('#modal [data-cabinet]').count();
  if (report.cabinets !== 30) throw new Error(`Public cabinet directory has ${report.cabinets} entries`);
  await page.locator('#modal [data-cabinet="spore-runner"]').tap();
  await page.waitForFunction(() => window.arcadeQA?.state()?.game?.id === 'spore-runner', undefined, { timeout: 15000 });
  await page.tap('#btn-a');
  await page.tap('#gh-pause');
  await page.locator('#modal [data-a="exit"]').tap();
  await page.waitForFunction(() => window.arcadeQA?.state()?.mode === 'lobby', undefined, { timeout: 15000 });
  report.returnedToLobby = true;
  if (report.errors.length) throw new Error(report.errors.join('; '));
  const out = path.join(process.cwd(), 'qa', 'mobile-evidence', 'live-production-report.json');
  await fs.writeFile(out, JSON.stringify(report, null, 2));
  console.log('LIVE MOBILE SMOKE PASSED:', JSON.stringify(report));
} finally {
  await browser.close();
}
