import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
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
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const ALL_30 = [
  'neon-hoops', 'grand-slam-tennis', 'neon-bowling', 'rhythm-beatdown', 'claw-crane-mania',
  'royal-greens-golf', 'neon-pool', 'neon-air-hockey', 'neon-pong', 'neon-shuffleboard',
  'skee-roll-blitz', 'cosmic-pinball', 'turbo-drift-gp', 'apex-gp', 'target-gallery',
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
];

const OUT_DIR = path.join(process.cwd(), 'qa', 'full-30-evidence');
await fs.mkdir(path.join(OUT_DIR, 'videos'), { recursive: true });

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
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/arcade/?qa=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const errors = [];
const report = { pass: true, timestamp: new Date().toISOString(), viewports: ['390x844', '844x390'], games: {}, errors };

async function waitFrames(page, n = 4) {
  await page.evaluate(count => new Promise(res => {
    let i = 0;
    const step = () => (++i >= count ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);
}

try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    recordVideo: { dir: path.join(OUT_DIR, 'videos'), size: { width: 390, height: 844 } },
  });
  const page = await ctx.newPage();
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()); });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  for (const id of ALL_30) {
    // Portrait test
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(g => window.arcadeQA.enter(g), id);
    await page.waitForFunction(g => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === g, id, { timeout: 40000 });
    await waitFrames(page, 3);

    // Optional menu start for games that open on a setup overlay
    if (id === 'rhythm-beatdown') {
      const btn = await page.$('[data-rb="start"]');
      if (btn) await btn.click();
    } else if (id === 'neon-air-hockey') {
      const btn = await page.$('[data-mode="bot"]');
      if (btn) await btn.click();
    }

    const startState = await page.evaluate(() => window.arcadeQA.state().game);
    const startMem = await page.evaluate(() => window.arcadeQA.renderInfo());

    // Simulate simultaneous stick + fire/alt input
    await page.evaluate(() => {
      window.arcadeQA.input.stick.active = true;
      window.arcadeQA.input.stick.x = 0.9;
      window.arcadeQA.input.stick.y = 0.5;
      window.arcadeQA.input.press('fire');
    });
    await waitFrames(page, 6);
    await page.evaluate(() => {
      window.arcadeQA.input.release('fire');
      window.arcadeQA.input.stick.x = -0.9;
      window.arcadeQA.input.stick.y = -0.5;
      window.arcadeQA.input.tap('alt');
    });
    await waitFrames(page, 5);
    await page.evaluate(() => {
      window.arcadeQA.input.stick.active = false;
      window.arcadeQA.input.stick.x = 0;
      window.arcadeQA.input.stick.y = 0;
    });

    // Switch to landscape mid-game and verify canvas adapts cleanly
    await page.setViewportSize({ width: 844, height: 390 });
    await waitFrames(page, 3);
    const landInfo = await page.evaluate(() => {
      const gl = document.getElementById('gl');
      const r = gl?.getBoundingClientRect();
      return { w: r?.width || 0, h: r?.height || 0, aspect: window.arcadeQA.camera?.().aspect || 0 };
    });

    // Test restart
    await page.evaluate(() => window.arcadeQA.restart?.());
    await waitFrames(page, 3);

    const endState = await page.evaluate(() => window.arcadeQA.state().game);
    const endMem = await page.evaluate(() => window.arcadeQA.renderInfo());

    const ok = Boolean(startState?.id === id && endState?.id === id && landInfo.w >= 800 && landInfo.h >= 350);
    if (!ok) report.pass = false;

    report.games[id] = {
      pass: ok,
      landscapeSize: `${Math.round(landInfo.w)}x${Math.round(landInfo.h)}`,
      startScore: startState?.score ?? 0,
      endScore: endState?.score ?? 0,
      calls: endMem?.calls ?? null,
      triangles: endMem?.triangles ?? null,
      geometries: endMem?.geometries ?? null,
      textures: endMem?.textures ?? null,
    };
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(20)} land=${Math.round(landInfo.w)}x${Math.round(landInfo.h)} calls=${endMem?.calls} tris=${endMem?.triangles} geos=${endMem?.geometries}`);

    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });
  }

  await ctx.close();
  if (errors.length) {
    report.pass = false;
    console.error('ERRORS:', errors);
  }
  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nFULL 30-GAME GAMEPLAY + ORIENTATION QA: ${report.pass ? 'PASS' : 'FAIL'} (${errors.length} errors)`);
  if (!report.pass) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
