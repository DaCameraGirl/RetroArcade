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

const ALL_30 = [
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
  'neon-pool', 'neon-pong', 'neon-air-hockey', 'cosmic-pinball', 'skee-roll-blitz',
  'claw-crane-mania', 'turbo-drift-gp', 'rhythm-beatdown', 'target-gallery',
  'neon-bowling', 'neon-shuffleboard',
  'neon-hoops', 'royal-greens-golf', 'grand-slam-tennis', 'apex-gp',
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

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const outDir = path.join(root, 'qa', 'resort-expansion');
if (!existsSync(outDir)) await fs.mkdir(outDir, { recursive: true });

const chromePath = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find(p => existsSync(p));
const browser = await chromium.launch({
  ...(chromePath ? { executablePath: chromePath } : {}),
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));

const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const report = { cabinets: {}, phases: {}, errors: [] };

async function enterGame(id) {
  await page.evaluate(gid => window.arcadeQA.enter(gid), id);
  await page.waitForFunction(gid => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === gid, id, { timeout: 30000 });
}

try {
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 30000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });

  // 1. Verify all 30 games enter, run, and exit cleanly
  for (const id of ALL_30) {
    console.log('Entering', id);
    await enterGame(id);
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => window.arcadeQA.state());
    assert(st.mode === 'playing' && st.game?.id === id, `Failed to enter ${id}`);
    report.cabinets[id] = { ok: true, fps: st.renderer.fps, geometries: st.renderer.info.geometries };
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 30000 });
  }

  // 2. Phase 6: Championship Bowling verification
  await enterGame('neon-bowling');
  await page.waitForTimeout(300);
  await page.locator('#bowling-overlay [data-act="w+"]').click();
  await page.locator('#bowling-overlay [data-act="s+"]').click();
  await page.evaluate(() => window.arcadeQA.input.press('fire'));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.arcadeQA.input.release('fire'));
  await page.waitForTimeout(1600);
  const bowlState = await page.evaluate(() => window.arcadeQA.state().game);
  assert(bowlState.shotsFired >= 1, 'Bowling did not register throw');
  report.phases.bowling = bowlState;
  await page.screenshot({ path: path.join(outDir, 'phase6-bowling.png') });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });

  // 3. Phase 7: Executive Billiards 9-Ball & Trajectory Assist verification
  await enterGame('neon-pool');
  await page.waitForTimeout(300);
  await page.locator('[data-rule="9ball"]').click();
  await page.locator('[data-m="bot"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-assist="1"]').click();
  await page.locator('[data-shoot="1"]').click();
  await page.waitForTimeout(900);
  const poolState = await page.evaluate(() => window.arcadeQA.state().game);
  assert(poolState.ruleset === '9ball' && poolState.shotsFired >= 1, 'Pool 9-ball shot failed');
  report.phases.billiards = poolState;
  await page.screenshot({ path: path.join(outDir, 'phase7-billiards-9ball.png') });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });

  // 4. Phase 8: Motorsport Pavilion & Game 30 (Apex Grand Prix) verification
  await enterGame('apex-gp');
  await page.waitForTimeout(300);
  await page.locator('[data-start="race"]').click();
  await page.waitForTimeout(350);
  await page.locator('[data-cam="1"]').click(); // Switch to cockpit cam
  await page.waitForTimeout(400);
  const apexState = await page.evaluate(() => window.arcadeQA.state().game);
  assert(apexState.camMode === 'cockpit', 'Apex GP cockpit cam failed');
  report.phases.motorsport = apexState;
  await page.screenshot({ path: path.join(outDir, 'phase8-apex-gp-cockpit.png') });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });

  // 5. Phase 9 & 10: Resort Directory Fast Travel & Minimap
  await page.locator('#resort-btn').click();
  await page.waitForTimeout(250);
  await page.locator('[data-tp="bowling"]').click();
  await page.waitForTimeout(300);
  const posBowl = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert(posBowl[2] < -11, 'Fast travel to Bowling Alley failed');
  await page.screenshot({ path: path.join(outDir, 'phase10-bowling-wing.png') });

  await page.locator('#resort-btn').click();
  await page.waitForTimeout(200);
  await page.locator('[data-tp="motorsport"]').click();
  await page.waitForTimeout(300);
  const posMotor = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert(posMotor[2] < -11 && posMotor[0] > 0, 'Fast travel to Motorsport Pavilion failed');
  await page.screenshot({ path: path.join(outDir, 'phase10-motorsport-wing.png') });

  report.phases.resort = { posBowl, posMotor };
  report.errors = errors;
  await fs.writeFile(path.join(outDir, 'resort-qa-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ totalCabinets: Object.keys(report.cabinets).length, phases: report.phases, errors }, null, 2));
  if (errors.length > 0 || Object.keys(report.cabinets).length !== 30) process.exitCode = 1;
} catch (err) {
  console.error('QA FAILED:', err, 'Errors:', errors);
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
