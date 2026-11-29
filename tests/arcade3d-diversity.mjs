import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.env.ARCADE_URL || 'http://127.0.0.1:8765';
const out = path.resolve('qa/arcade3d');
await fs.mkdir(out, { recursive: true });
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

await page.goto(`${base}/arcade/?qa=1`);
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

const thumbs = [];
async function captureThumb(label) {
  await page.waitForTimeout(220);
  const buf = await page.screenshot({ type: 'png' });
  thumbs.push({ label, dataUrl: 'data:image/png;base64,' + buf.toString('base64') });
}

// 1. Feather Fury: check all 30 unique signatures + capture 7 representative levels
await page.evaluate(() => localStorage.setItem('retroarcade3d_feather_v1', JSON.stringify({ unlocked: 30, stars: {} })));
await page.evaluate(() => window.arcadeQA.enter('feather-fury'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'feather-fury');
const featherSigs = [];
for (let lv = 1; lv <= 30; lv++) {
  await page.locator('#feather-dock #ff-lvls').click();
  await page.locator(`#feather-levels [data-lv="${lv}"]`).click();
  await page.waitForFunction(l => window.arcadeQA.state().game?.level === l, lv, { timeout: 5000 });
  const sig = await page.evaluate(() => window.arcadeQA.state().game.sig);
  featherSigs.push(sig);
  if ([1, 5, 10, 15, 20, 25, 30].includes(lv)) await captureThumb(`Feather Fury L${lv}`);
}
await page.evaluate(() => window.arcadeQA.exit());
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

// 2. Garden of Doom: check all 30 unique signatures + capture 7 representative levels
await page.evaluate(() => localStorage.setItem('retroarcade3d_doom_v1', JSON.stringify({ unlocked: 30, cleared: {} })));
await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'garden-of-doom');
const doomSigs = [];
for (let lv = 1; lv <= 30; lv++) {
  await page.locator('#doom-dock [data-lvl]').click();
  await page.locator(`#doom-levels [data-lv="${lv}"]`).click();
  await page.waitForFunction(l => window.arcadeQA.state().game?.level === l, lv, { timeout: 5000 });
  const sig = await page.evaluate(() => window.arcadeQA.state().game.sig);
  doomSigs.push(sig);
  if ([1, 5, 10, 15, 20, 25, 30].includes(lv)) await captureThumb(`Garden of Doom L${lv}`);
}
await page.evaluate(() => window.arcadeQA.exit());
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

// 3. Girder Gauntlet: check 4 distinct floor layouts + capture all 4
await page.evaluate(() => window.arcadeQA.enter('girder-gauntlet'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'girder-gauntlet');
const girderLayouts = [];
for (let fl = 1; fl <= 4; fl++) {
  await page.evaluate(f => window.arcadeQA.state().game && (window.arcadeQA.setGirderFloor?.(f) ?? true), fl);
  // Use qaSetFloor exposed via main or game
  await page.evaluate(f => {
    const g = window.arcadeQA;
    if (g.girderFloor) g.girderFloor(f);
  }, fl);
  await page.waitForTimeout(200);
  const st = await page.evaluate(() => window.arcadeQA.state().game);
  girderLayouts.push(`${st.layout}:${st.gaps}:${st.elevators}:${st.sparks}:${st.ladders}`);
  await captureThumb(`Girder Floor ${fl}`);
}
await page.evaluate(() => window.arcadeQA.exit());

// Composite contact sheet (4 columns x N rows)
const sheet = await browser.newPage({ viewport: { width: 1400, height: 1500 } });
await sheet.setContent(`
  <html><body style="margin:0;padding:16px;background:#0a0a14;color:#fff;font-family:monospace">
    <h2 style="margin:0 0 12px">RetroArcade 3D · Level Diversity Contact Sheet</h2>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
      ${thumbs.map(t => `<div style="background:#161626;border:1px solid #334;border-radius:6px;padding:6px">
        <img src="${t.dataUrl}" style="width:100%;display:block;border-radius:4px">
        <div style="margin-top:4px;font-size:12px;text-align:center;color:#78ff9a">${t.label}</div>
      </div>`).join('')}
    </div>
  </body></html>
`);
await sheet.screenshot({ path: path.join(out, 'level-diversity-contact-sheet.png'), fullPage: true });
await browser.close();

const featherUnique = new Set(featherSigs).size;
const doomUnique = new Set(doomSigs).size;
const girderUnique = new Set(girderLayouts).size;
const pass = errors.length === 0 && featherUnique === 30 && doomUnique === 30 && girderUnique === 4;
console.log(JSON.stringify({ pass, featherUnique, doomUnique, girderUnique, thumbs: thumbs.length, errors }, null, 2));
if (!pass) process.exitCode = 1;
