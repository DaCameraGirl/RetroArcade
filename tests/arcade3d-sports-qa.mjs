import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const ALL_29 = [
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
  'neon-pool', 'neon-pong', 'neon-air-hockey', 'cosmic-pinball', 'skee-roll-blitz',
  'claw-crane-mania', 'turbo-drift-gp', 'rhythm-beatdown', 'target-gallery',
  'neon-bowling', 'neon-shuffleboard',
  'neon-hoops', 'royal-greens-golf', 'grand-slam-tennis',
];

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const outDir = path.resolve('C:/Users/enter/Downloads/GAME_ASSETS/sports-evidence');
const vidDir = path.join(outDir, 'videos');
await fs.mkdir(vidDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: vidDir, size: { width: 1280, height: 720 } } });
const page = await context.newPage();

const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function enterGame(id) {
  const curMode = await page.evaluate(() => window.arcadeQA.state().mode);
  if (curMode !== 'lobby') {
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 12000 });
  }
  await page.evaluate(gid => window.arcadeQA.enter(gid), id);
  await page.waitForFunction(gid => window.arcadeQA.state().game?.id === gid, id, { timeout: 12000 });
}

const report = { cabinets: {}, sports: {}, errors: [] };

try {
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 30000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });

  // Test all 29 cabinets for clean entry, update, and exit
  for (const id of ALL_29) {
    await enterGame(id);
    await page.waitForTimeout(350);
    const st = await page.evaluate(() => window.arcadeQA.state());
    assert(st.mode === 'playing' && st.game?.id === id, `Failed to enter ${id}`);
    report.cabinets[id] = { ok: true, fps: st.renderer.fps, geometries: st.renderer.info.geometries };
    if (id === 'neon-hoops' || id === 'royal-greens-golf' || id === 'grand-slam-tennis') {
      // Exercise gameplay input
      await page.evaluate(() => window.arcadeQA.input.press('fire'));
      await page.waitForTimeout(450);
      await page.evaluate(() => window.arcadeQA.input.release('fire'));
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(outDir, `${id}.png`) });
      const gState = await page.evaluate(() => window.arcadeQA.state().game);
      report.sports[id] = gState;
      assert(gState.shotsFired >= 1, `${id} did not register shot/swing`);
    }
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });
  }

  report.errors = errors;
  await fs.writeFile(path.join(outDir, 'sports-qa-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ totalCabinets: Object.keys(report.cabinets).length, sports: report.sports, errors }, null, 2));
  if (errors.length > 0 || Object.keys(report.cabinets).length !== 29) process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
  server.close();
}
