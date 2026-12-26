import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = process.cwd();
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const server = http.createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0];
  const file = path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
  try {
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(await fs.readFile(file));
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
const qa = () => page.evaluate(() => window.arcadeQA.state().game);
const assert = (value, message) => { if (!value) throw new Error(message); };
const evidence = path.join(root, 'qa', 'gameplay-evidence', 'pool-controls');
await fs.mkdir(evidence, { recursive: true });

try {
  await page.goto(`http://127.0.0.1:${server.address().port}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await page.evaluate(() => window.arcadeQA.enter('neon-pool'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pool');
  await page.locator('[data-m="practice"]').click();
  const box = await page.locator('#gl').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const initial = await qa();
  await page.mouse.move(x, y);
  await page.mouse.move(x + 80, y);
  const moved = await qa();
  assert(Math.abs(moved.aimAngle - initial.aimAngle) > 0.1,
    `Mouse motion did not adjust cue direction: ${JSON.stringify(initial)} -> ${JSON.stringify(moved)}; target=${await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.id, [x + 80, y])}`);
  await page.mouse.click(x + 80, y, { button: 'right' });
  const locked = await qa();
  assert(locked.aimLocked, 'Right-click did not lock aim');
  await page.mouse.move(x - 80, y);
  await page.mouse.wheel(0, -240);
  const adjusted = await qa();
  assert(Math.abs(adjusted.aimAngle - locked.aimAngle) < 0.001, 'Cue moved while locked');
  assert(adjusted.power > locked.power, 'Wheel did not adjust power');
  await page.locator('[data-pwr]').evaluate(el => {
    el.value = '55';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const slider = await qa();
  assert(Math.abs(slider.aimAngle - locked.aimAngle) < 0.001 && Math.abs(slider.power - 0.55) < 0.01,
    'Power slider changed locked aim or did not update power');
  // Shots are pull-back-and-release (a plain click only aims), matching the on-screen hint.
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + i * 18);
  await page.mouse.up();
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 1);
  await page.waitForTimeout(200);
  const shot = await qa();
  assert(shot.shotsFired === 1, 'One left-click fired multiple shots');
  await page.screenshot({ path: path.join(evidence, 'mouse-shot.png') });

  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  await page.evaluate(() => window.arcadeQA.enter('neon-pool'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pool');
  await page.locator('[data-m="practice"]').click();
  const beforeTouch = await qa();
  await page.locator('#gl').dispatchEvent('pointerdown', { pointerId: 21, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true });
  await page.locator('#gl').dispatchEvent('pointermove', { pointerId: 21, pointerType: 'touch', clientX: x + 60, clientY: y, isPrimary: true });
  await page.locator('#gl').dispatchEvent('pointerup', { pointerId: 21, pointerType: 'touch', clientX: x + 60, clientY: y, isPrimary: true });
  const touched = await qa();
  assert(Math.abs(touched.aimAngle - beforeTouch.aimAngle) > 0.1, 'Touch drag did not adjust aim');
  await page.locator('[data-shoot]').click();
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired === 1);
  await page.screenshot({ path: path.join(evidence, 'touch-shot.png') });
  assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
  const report = { mouseAim: moved.aimAngle, lockedAim: locked.aimAngle, wheelPower: adjusted.power,
    sliderPower: slider.power, mouseShots: shot.shotsFired, touchAim: touched.aimAngle, touchShots: (await qa()).shotsFired, errors };
  await fs.writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context.close();
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
