import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const GAMES = [
  'spore-runner','brick-blitz','rock-drift','orbit-siege','swarm-strike','sky-shield','critter-crossing','garden-wyrm',
  'pyramid-pogo','burrow-blaster','girder-gauntlet','feather-fury','sky-joust','garden-of-doom','whack-a-bot',
  'neon-pool','neon-pong','neon-air-hockey','cosmic-pinball','skee-roll-blitz','claw-crane-mania','turbo-drift-gp',
  'rhythm-beatdown','target-gallery','neon-bowling','neon-shuffleboard','neon-hoops','royal-greens-golf',
  'grand-slam-tennis','apex-gp',
];

const root = process.cwd();
const mime = { '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.hdr':'application/octet-stream' };
const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  let file = path.join(root, url === '/' ? 'index.html' : url);
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  try { res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream' }); res.end(await fs.readFile(file)); }
  catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const chrome = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chrome, headless: true, args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport:{ width:1280, height:800 } });
const page = await context.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
const report = { cabinets:{}, sessionEnds:0, errors };

try {
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout:30000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

  await page.evaluate(() => localStorage.setItem('retroarcade3d_v1', JSON.stringify({
    version: 1, tickets: 25, ticketsEarned: 25, boards:{}, ach:{}, prizes:[], plays:{}, dailyDone:{}, weeklyDone:{},
    gameUnlocks:{}, profile:{name:'QA',title:'Guest'}, stats:{totalTimeSec:'bad',tourneyWins:-4,winsByGame:{x:'bad'}},
    settings:{ sens:'bad', cam:'invalid', crt:'bad', envMode:'invalid', avatar:{gender:'other',skinColor:'javascript',outfit:{}} },
  })));
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout:30000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');

  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('retroarcade3d_v1')));
  if (save.version !== 2 || save.stats.totalTimeSec !== 0 || save.settings.cam !== 'third') throw new Error('Save migration did not sanitize corrupt state');

  for (const id of GAMES) {
    console.log('Testing', id);
    await page.evaluate(gid => window.arcadeQA.enter(gid), id);
    await page.waitForFunction(gid => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === gid, id, { timeout:30000 });
    await page.keyboard.press('Space');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(80);
    await page.keyboard.up('KeyD');
    const state = await page.evaluate(() => window.arcadeQA.state().game);
    report.cabinets[id] = { id:state.id, level:state.level ?? 1, score:state.score ?? 0 };
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout:30000 });
    report.sessionEnds++;
  }

  const outDir = path.join(root,'qa','gameplay-evidence','final');
  await fs.mkdir(outDir, { recursive:true });
  await fs.writeFile(path.join(outDir,'production-catalog-report.json'), JSON.stringify(report,null,2));
  if (report.sessionEnds !== 30 || errors.length) throw new Error(`Production catalog QA failed: ${JSON.stringify(report)}`);
  console.log(JSON.stringify({ pass:true, cabinets:report.sessionEnds, errors }, null, 2));
} finally {
  await context.close();
  await browser.close();
  server.close();
}
