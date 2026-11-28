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
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 960, height: 600 } } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(base + '/arcade/?qa=1');
await page.waitForFunction(() => !!window.arcadeQA, undefined, { timeout: 45000 });
await page.locator('#boot-start').dispatchEvent('click');
await page.waitForFunction(() => window.arcadeQA.state().modelReady === true, undefined, { timeout: 15000 });
await page.waitForTimeout(800);
const initial = await page.evaluate(() => window.arcadeQA.state());
await page.screenshot({ path: path.join(out, 'lobby-camera.png') });
await page.evaluate(() => { window.arcadeQA.input.look.dx = -2800; window.arcadeQA.input.look.dy = -180; });
await page.waitForTimeout(350);
const turned = await page.evaluate(() => window.arcadeQA.state());
await page.evaluate(() => window.arcadeQA.input.press('up'));
await page.waitForTimeout(450);
const walkingMid = await page.evaluate(() => window.arcadeQA.state());
await page.evaluate(() => window.arcadeQA.input.release('up'));
const walked = await page.evaluate(() => window.arcadeQA.state());
await page.evaluate(() => window.arcadeQA.enter('spore-runner'));
await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'spore-runner');
await page.evaluate(() => window.arcadeQA.input.press('up'));
await page.waitForTimeout(2000);
await page.evaluate(() => window.arcadeQA.input.release('up'));
await page.screenshot({ path: path.join(out, 'maze-checkpoint.png') });
const maze = await page.evaluate(() => window.arcadeQA.state().game);
const video = page.video();
await context.close();
await video.saveAs(path.join(out, 'camera-and-maze.webm'));
await browser.close();
const checks = {
  thirdPersonDefault: initial.avatarVisible,
  avatarModelLoaded: initial.modelReady === true,
  avatarIdleAnim: initial.animState === 'Idle',
  avatarWalkAnim: walkingMid.animState === 'Walking' || walkingMid.animState === 'Running',
  fullTurn: Math.abs(turned.lobbyLook.yaw) > Math.PI * 2,
  lookUpDown: Math.abs(turned.lobbyLook.pitch - initial.lobbyLook.pitch) > .1,
  walking: JSON.stringify(walked.lobbyPosition) !== JSON.stringify(turned.lobbyPosition),
  mazeEntered: maze?.id === 'spore-runner',
  noErrors: errors.length === 0,
};
console.log(JSON.stringify({ checks, initialAnim: initial.animState, walkAnim: walkingMid.animState, yaw: turned.lobbyLook.yaw, pitch: turned.lobbyLook.pitch, fps: initial.renderer.fps, gpuMs: initial.renderer.gpuMs, maze: { score: maze.score, remaining: maze.remaining, fruitVisible: maze.fruitVisible }, errors }, null, 2));
if (Object.values(checks).some(v => !v)) process.exitCode = 1;
