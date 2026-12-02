import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.env.ARCADE_URL || 'http://127.0.0.1:8765';
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(`${base}/arcade/?qa=1`);
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

// Test all 30 levels of Garden of Doom
await page.evaluate(() => localStorage.setItem('retroarcade3d_doom_v1', JSON.stringify({ unlocked: 30, cleared: {} })));
await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'garden-of-doom');

const doomLevels = [];
for (let lv = 1; lv <= 30; lv++) {
  await page.locator('#doom-dock [data-lvl]').click();
  await page.locator(`#doom-levels [data-lv="${lv}"]`).click();
  await page.waitForFunction(l => window.arcadeQA.state().game?.level === l, lv, { timeout: 5000 });
  // Plant a Pea-Pod on the lawn
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await page.waitForTimeout(60);
  const st = await page.evaluate(() => window.arcadeQA.state().game);
  doomLevels.push({ lv: st.level, plants: st.plants, sun: st.sun, mowers: st.mowersLeft });
}
await page.evaluate(() => window.arcadeQA.exit());
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

// Test all 30 levels of Feather Fury
await page.evaluate(() => localStorage.setItem('retroarcade3d_feather_v1', JSON.stringify({ unlocked: 30, stars: {} })));
await page.evaluate(() => window.arcadeQA.enter('feather-fury'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'feather-fury');

const featherLevels = [];
for (let lv = 1; lv <= 30; lv++) {
  await page.locator('#feather-dock #ff-lvls').click();
  await page.locator(`#feather-levels [data-lv="${lv}"]`).click();
  await page.waitForFunction(l => window.arcadeQA.state().game?.level === l, lv, { timeout: 5000 });
  // Launch a bird
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await page.waitForTimeout(80);
  const st = await page.evaluate(() => window.arcadeQA.state().game);
  featherLevels.push({ lv: st.level, blocks: st.blocks, enemies: st.enemies, shotsFired: st.shotsFired });
}
await page.evaluate(() => window.arcadeQA.exit());

await browser.close();
const doomOk = doomLevels.length === 30 && doomLevels.every(x => x.plants >= 1 && x.mowers === 5);
const featherOk = featherLevels.length === 30 && featherLevels.every(x => x.blocks >= 3 && x.enemies >= 1 && x.shotsFired >= 1);
const pass = errors.length === 0 && doomOk && featherOk;
console.log(JSON.stringify({ pass, doomCount: doomLevels.length, doomOk, featherCount: featherLevels.length, featherOk, errors }, null, 2));
if (!pass) process.exitCode = 1;
