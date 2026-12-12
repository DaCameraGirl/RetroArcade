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

const GAMES = [
  // Batch 2
  { id: 'skee-roll-blitz', a: 'ROLL', b: 'FINE' },
  { id: 'cosmic-pinball', a: 'LAUNCH', b: 'NUDGE' },
  { id: 'turbo-drift-gp', a: 'BOOST', b: '' },
  { id: 'apex-gp', a: 'GAS', b: 'BRAKE' },
  { id: 'target-gallery', a: 'FIRE', b: '' },
  // Batch 3
  { id: 'spore-runner', a: 'DASH', b: '' },
  { id: 'brick-blitz', a: 'LAUNCH', b: '' },
  { id: 'rock-drift', a: 'FIRE', b: 'HYPR' },
  { id: 'orbit-siege', a: 'FIRE', b: '' },
  { id: 'swarm-strike', a: 'FIRE', b: '' },
  { id: 'sky-shield', a: 'FIRE', b: 'BOMB' },
  // Batch 4
  { id: 'critter-crossing', a: 'HOP', b: '' },
  { id: 'garden-wyrm', a: 'FIRE', b: '' },
  { id: 'pyramid-pogo', a: 'HOP', b: 'PAUSE' },
  { id: 'burrow-blaster', a: 'PUMP', b: '' },
  { id: 'girder-gauntlet', a: 'JUMP', b: '' },
  // Batch 5
  { id: 'feather-fury', a: 'FIRE', b: '' },
  { id: 'sky-joust', a: 'FLAP', b: '' },
  { id: 'garden-of-doom', a: 'FIRE', b: 'SHOVEL' },
  { id: 'whack-a-bot', a: 'WHACK', b: '' },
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
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/arcade/?qa=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const errors = [];
let passed = 0;

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()); });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  for (const g of GAMES) {
    await page.evaluate(id => window.arcadeQA.enter(id), g.id);
    await page.waitForFunction(id => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === id, g.id, { timeout: 40000 });
    const labels = await page.evaluate(() => ({
      a: document.getElementById('btn-a')?.textContent?.trim() || '',
      b: document.getElementById('btn-b')?.textContent?.trim() || '',
      bHidden: document.getElementById('btn-b')?.style.display === 'none',
    }));
    const okA = labels.a === g.a;
    const okB = g.b ? (labels.b === g.b && !labels.bHidden) : labels.bHidden;
    if (!okA || !okB) throw new Error(`${g.id} touch label mismatch: got ${JSON.stringify(labels)}, expected A=${g.a} B=${g.b || '(hidden)'}`);
    passed++;
    console.log(`PASS  ${g.id} (${g.a}${g.b ? ' / ' + g.b : ''})`);
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });
  }

  if (errors.length) throw new Error(`Console/page errors: ${errors.join(' | ')}`);
  console.log(`\nALL ${passed}/${GAMES.length} REMAINING GAMES PASSED MOBILE QA (0 ERRORS)!`);
} finally {
  await browser.close();
  server.close();
}
