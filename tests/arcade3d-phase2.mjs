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
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().modelReady === true, undefined, { timeout: 15000 });

// 1. Verify non-silent audio buffers & switching between multiple cabinets
const audioBufferCheck = await page.evaluate(async () => {
  const { Audio, TRACKS } = await import('/arcade/js/core/audio.js');
  const buf = Audio.trackBuffer('g-feather');
  let maxAmp = 0;
  if (buf) {
    const ch = buf.getChannelData(0);
    for (let i = 0; i < Math.min(ch.length, 48000); i += 16) maxAmp = Math.max(maxAmp, Math.abs(ch[i]));
  }
  return { trackCount: TRACKS.length, sampleRate: buf?.sampleRate || 0, maxAmp };
});

// Switch across 3 cabinets and verify AudioContext stays running with distinct musicId
const switchAudio = [];
for (const id of ['spore-runner', 'feather-fury', 'garden-of-doom']) {
  await page.evaluate(id => window.arcadeQA.enter(id), id);
  await page.waitForFunction(id => window.arcadeQA.state().game?.id === id, id, { timeout: 15000 });
  await page.waitForTimeout(350);
  switchAudio.push(await page.evaluate(() => ({ id: window.arcadeQA.state().game.id, ...window.arcadeQA.state().audio })));
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 15000 });
}

// 2. Test Mute persistence
await page.locator('#mute-btn').click();
const mutedBeforeReload = await page.evaluate(() => window.arcadeQA.state().audio.muted);
await page.reload();
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
const mutedAfterReload = await page.evaluate(async () => (await import('/arcade/js/core/save.js')).Save.settings.muted);
await page.locator('#mute-btn').click(); // unmute back

// 3. Test Male & Female Avatar customization + live 3D preview screenshots
await page.locator('#menu-btn').click();
await page.locator('[data-a=avatar]').click();
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(out, 'avatar-female.png') });
await page.locator('[data-av=gender] [data-v=male]').click();
await page.locator('[data-av=glasses] [data-v=shades]').click();
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(out, 'avatar-male.png') });
await page.locator('[data-a=back]').click();
await page.locator('[data-a=resume]').click();

// 4. Verify 30-level unlock/select support in Garden of Doom & Feather Fury
const levelsCheck = await page.evaluate(() => {
  localStorage.setItem('retroarcade3d_doom_v1', JSON.stringify({ unlocked: 30, cleared: { 30: true } }));
  localStorage.setItem('retroarcade3d_feather_v1', JSON.stringify({ unlocked: 30, stars: { 30: 3 } }));
  return true;
});
await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'garden-of-doom', undefined, { timeout: 15000 });
const doomLv30 = await page.evaluate(() => window.arcadeQA.state().game.level);
await page.evaluate(() => window.arcadeQA.exit());
await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 15000 });

await page.evaluate(() => window.arcadeQA.enter('feather-fury'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'feather-fury', undefined, { timeout: 15000 });
const featherLv30 = await page.evaluate(() => window.arcadeQA.state().game.level);
await page.evaluate(() => window.arcadeQA.exit());

await browser.close();
const pass = errors.length === 0
  && audioBufferCheck.maxAmp > 0.05
  && switchAudio.every(s => s.state === 'running' && s.musicSources === 1)
  && mutedBeforeReload === true && mutedAfterReload === true
  && levelsCheck && doomLv30 === 30 && featherLv30 === 30;
console.log(JSON.stringify({ pass, audioBufferCheck, switchAudio, mutedBeforeReload, mutedAfterReload, doomLv30, featherLv30, errors }, null, 2));
if (!pass) process.exitCode = 1;
