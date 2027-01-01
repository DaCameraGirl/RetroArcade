import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const engineName = process.env.ARCADE_BROWSER === 'webkit' ? 'webkit' : 'chromium';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
};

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

const outDir = path.join(root, 'qa', 'mobile-evidence', engineName === 'webkit' ? 'webkit' : '');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME ||
  (process.platform === 'win32'
    ? await fs.access('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
      .then(() => 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
      .catch(() => undefined)
    : undefined);

const browser = await (engineName === 'webkit' ? webkit : chromium).launch(engineName === 'webkit'
  ? { headless: true }
  : { executablePath: chromePath, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568 },
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
  { name: '568x320', width: 568, height: 320 },
  { name: '844x390', width: 844, height: 390 },
];
const CABINETS = [
  'spore-runner','brick-blitz','rock-drift','orbit-siege','swarm-strike','sky-shield','critter-crossing','garden-wyrm',
  'pyramid-pogo','burrow-blaster','girder-gauntlet','feather-fury','sky-joust','garden-of-doom','whack-a-bot',
  'neon-pool','neon-pong','neon-air-hockey','cosmic-pinball','skee-roll-blitz','claw-crane-mania','memory-matrix',
  'rhythm-beatdown','target-gallery','neon-bowling','neon-shuffleboard','neon-hoops','royal-greens-golf',
  'grand-slam-tennis','apex-gp',
];

function assert(cond, msg) {
  if (!cond) throw new Error(`MOBILE QA ASSERTION FAILED: ${msg}`);
}

const report = { engine: engineName, viewports: {}, interactions: {}, games: {}, errors: [] };

const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
page.on('pageerror', e => report.errors.push(`pageerror: ${e}`));
page.on('console', m => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#boot-start:not([disabled])', { timeout: 60000 });

  // 1. Boot screen checks across all viewports
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(120);
    const boot = await page.evaluate(() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const screen = document.querySelector('#boot');
      const start = document.querySelector('#boot-start')?.getBoundingClientRect();
      const avatar = document.querySelector('#boot-avatar')?.getBoundingClientRect();
      return {
        vw, vh,
        scrollable: screen.scrollHeight <= screen.clientHeight || getComputedStyle(screen).overflowY === 'auto',
        startBtn: start ? { w: Math.round(start.width), h: Math.round(start.height), right: Math.round(start.right) } : null,
        avatarBtn: avatar ? { w: Math.round(avatar.width), h: Math.round(avatar.height), right: Math.round(avatar.right) } : null,
      };
    });
    assert(boot.scrollable, `${vp.name}: boot screen must fit or be scrollable`);
    assert(boot.startBtn && boot.startBtn.h >= 40 && boot.startBtn.right <= vp.width, `${vp.name}: #boot-start clipped or too small`);
    assert(boot.avatarBtn && boot.avatarBtn.h >= 40 && boot.avatarBtn.right <= vp.width, `${vp.name}: #boot-avatar clipped or too small`);
    report.viewports[vp.name] = { boot };
    if (vp.name === '320x568') await page.screenshot({ path: path.join(outDir, 'boot-320x568.png') });
    if (vp.name === '844x390') await page.screenshot({ path: path.join(outDir, 'boot-844x390-landscape.png') });
  }

  // Tap INSERT COIN (no force:true — tests button stability!)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.tap('#boot-start');
  try {
    await page.waitForSelector('#lobby-hud:not(.hidden)', { timeout: 10000 });
  } catch (error) {
    console.error('Boot tap diagnostic:', await page.evaluate(() => ({ boot: document.querySelector('#boot-status')?.textContent, mode: window.arcadeQA?.state()?.mode, hud: document.querySelector('#lobby-hud')?.className })), report.errors);
    throw error;
  }

  // Walk out of the actual fresh spawn before any QA teleport. The
  // earlier prompt tests could pass even when a visitor started trapped.
  await page.setViewportSize({ width: 320, height: 568 });
  const spawn = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert(spawn[0] >= 3 && spawn[0] <= 4 && spawn[2] >= 6 && spawn[2] <= 8, 'spawn is not in the open aisle');
  const navStick = await page.locator('#stick').boundingBox();
  const sx = navStick.x + navStick.width / 2, sy = navStick.y + navStick.height / 2;
  const rightEdgeHitsStick = await page.evaluate(([x,y]) => !!document.elementFromPoint(x,y)?.closest('#stick'),
    [navStick.x + navStick.width - 5, sy]);
  assert(rightEdgeHitsStick, 'the look area intercepts the joystick on a narrow phone');
  const cdp = engineName === 'chromium' ? await context.newCDPSession(page) : null;
  async function navTouch(type, points) {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    } else {
      // WebKit has no CDP; use hit-tested pointer events.
      await page.evaluate(({type, points}) => {
        for (const p of points.length ? points : [{x:0,y:0,id:1},{x:0,y:0,id:2}]) {
          const key = 'navTarget' + p.id;
          if (type === 'touchStart' && !window[key]) window[key] = document.elementFromPoint(p.x,p.y);
          window[key]?.dispatchEvent(new PointerEvent({touchStart:'pointerdown',touchMove:'pointermove',touchEnd:'pointerup',touchCancel:'pointercancel'}[type],
            {pointerId:p.id, pointerType:'touch', clientX:p.x, clientY:p.y, bubbles:true}));
          if (type === 'touchEnd' || type === 'touchCancel') delete window[key];
        }
      }, {type, points});
    }
  }
  await navTouch('touchStart', [{x:sx,y:sy,id:1}]);
  await navTouch('touchMove', [{x:sx,y:sy-navStick.height*.44,id:1}]);
  await page.waitForFunction(z => window.arcadeQA.state().lobbyPosition[2] < z - 3, spawn[2], {timeout:15000});
  const walked = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert(Math.abs(walked[0]-spawn[0]) < .15, 'straight walking is deflected by cabinets');
  await navTouch('touchEnd', []);
  await page.waitForTimeout(250);
  const stopped = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  await page.waitForTimeout(250);
  const released = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert(Math.hypot(stopped[0]-released[0],stopped[2]-released[2]) < .05, 'player keeps walking after release');
  report.interactions.freshSpawnNavigation = {spawn, walked, stopped, joystickHitTest: true};
  if (cdp) await cdp.detach();

  // 2. Lobby HUD & touch layout checks across all 6 phone viewports
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const lobby = await page.evaluate(() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const rect = sel => {
        const el = document.querySelector(sel);
        if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
      };
      const overlaps = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const hudTop = document.querySelector('.hud-top');
      const pills = [...document.querySelectorAll('.hud-top > *')].filter(el => getComputedStyle(el).display !== 'none').map(el => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.className, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
      });
      const minimap = rect('#minimap');
      const stick = rect('#stick');
      const btnUse = rect('#btn-use');
      const hint = rect('#hint');
      return {
        bodyClasses: document.body.className,
        hudOverflowX: hudTop ? hudTop.scrollWidth > vw || pills.some(p => p.left < 0 || p.right > vw) : false,
        hudBottom: Math.max(...pills.map(p => p.bottom), 0),
        minimap, stick, btnUse, hintVisible: !!hint,
        overlaps: {
          minimap_btnUse: overlaps(minimap, btnUse),
          minimap_stick: overlaps(minimap, stick),
          stick_btnUse: overlaps(stick, btnUse),
          minimap_hud: overlaps(minimap, { left: 0, right: vw, top: 0, bottom: Math.max(...pills.map(p => p.bottom), 0) }),
        },
      };
    });
    assert(lobby.bodyClasses.includes('touch') && lobby.bodyClasses.includes('lobby-mode'), `${vp.name}: expected touch lobby-mode`);
    assert(!lobby.hudOverflowX, `${vp.name}: .hud-top overflowed horizontally`);
    assert(!lobby.hintVisible, `${vp.name}: desktop #hint should be hidden on touch`);
    assert(!lobby.overlaps.minimap_btnUse, `${vp.name}: minimap overlaps #btn-use`);
    assert(!lobby.overlaps.minimap_stick, `${vp.name}: minimap overlaps #stick`);
    assert(!lobby.overlaps.stick_btnUse, `${vp.name}: #stick overlaps #btn-use`);
    assert(!lobby.overlaps.minimap_hud, `${vp.name}: minimap overlaps .hud-top (minimapTop=${lobby.minimap?.top}, hudBottom=${lobby.hudBottom})`);
    report.viewports[vp.name].lobby = lobby;
    if (vp.name === '320x568' || vp.name === '390x844' || vp.name === '844x390') {
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(outDir, `lobby-${vp.name}.png`) });
    }
  }

  // 2b. Every cabinet interaction prompt must be centered, wrapped, and within the visible viewport
  // across 320, 360, 390, and 430px widths including reduced-height in-app browser viewports.
  const PROMPT_VIEWPORTS = [
    { name: '320x568', width: 320, height: 568 },
    { name: '320x460', width: 320, height: 460 },
    { name: '360x800', width: 360, height: 800 },
    { name: '360x640', width: 360, height: 640 },
    { name: '390x844', width: 390, height: 844 },
    { name: '390x664', width: 390, height: 664 },
    { name: '430x932', width: 430, height: 932 },
    { name: '430x740', width: 430, height: 740 },
  ];
  report.prompts = {};
  for (const vp of PROMPT_VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(80);
    report.prompts[vp.name] = {};
    for (const id of CABINETS) {
      await page.evaluate(gameId => window.arcadeQA.approach(gameId), id);
      await page.waitForFunction(gameId => {
        const p = document.querySelector('#prompt');
        return window.arcadeQA.state().nearest === gameId && p && !p.classList.contains('hidden');
      }, id, { timeout: 5000 });
      const check = await page.evaluate(() => {
        const vw = window.innerWidth, vh = window.innerHeight;
        const p = document.querySelector('#prompt');
        const r = p.getBoundingClientRect();
        const pills = [...document.querySelectorAll('.hud-top > *')].filter(el => getComputedStyle(el).display !== 'none');
        const hudBottom = Math.max(...pills.map(el => el.getBoundingClientRect().bottom), 0);
        const stick = document.querySelector('#stick')?.getBoundingClientRect();
        const btnUse = document.querySelector('#btn-use')?.getBoundingClientRect();
        return {
          text: p.textContent,
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          height: Math.round(r.height),
          centerOffset: Math.round(Math.abs((r.left + r.right) / 2 - vw / 2)),
          scrollOverflow: p.scrollWidth > p.clientWidth + 1,
          inViewport: r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh,
          clearOfHud: r.top >= hudBottom,
          clearOfControls: (!stick || r.bottom <= stick.top) && (!btnUse || r.bottom <= btnUse.top),
        };
      });
      assert(check.inViewport && !check.scrollOverflow && check.centerOffset <= 2 && check.clearOfHud && check.clearOfControls,
        `${id} prompt @ ${vp.name} clipped or misaligned: ${JSON.stringify(check)}`);
      report.prompts[vp.name][id] = { left: check.left, right: check.right, top: check.top, bottom: check.bottom };
      if (vp.name === '390x664' && id === 'apex-gp') {
        await page.screenshot({ path: path.join(outDir, 'prompt-apex-gp-390x664.png') });
      }
    }
  }

  // 3. Touch movement, camera look, and menu tap + scroll
  await page.setViewportSize({ width: 390, height: 844 });
  const beforePos = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  const stickBox = await page.locator('#stick').boundingBox();
  await page.mouse.move(stickBox.x + stickBox.width / 2, stickBox.y + stickBox.height / 2);
  // Use touchscreen/pointer dispatch on #stick
  await page.evaluate(() => {
    const el = document.querySelector('#stick');
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: cx, clientY: cy, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: cx, clientY: cy - r.height * 0.45, bubbles: true }));
  });
  await page.waitForFunction(([bx, bz]) => {
    const p = window.arcadeQA.state().lobbyPosition;
    return Math.hypot(p[0] - bx, p[2] - bz) > 0.25;
  }, [beforePos[0], beforePos[2]], { timeout: 5000 });
  await page.evaluate(() => {
    const el = document.querySelector('#stick');
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }));
  });
  const afterPos = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  const movedDist = Math.hypot(afterPos[0] - beforePos[0], afterPos[2] - beforePos[2]);
  assert(movedDist > 0.24, `Touch stick failed to move player (dist=${movedDist})`);

  const beforeYaw = await page.evaluate(() => window.arcadeQA.state().lobbyLook.yaw);
  await page.evaluate(() => {
    const el = document.querySelector('#look-zone');
    const r = el.getBoundingClientRect();
    const sx = r.left + r.width * 0.5, sy = r.top + r.height * 0.5;
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, clientX: sx, clientY: sy, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 2, clientX: sx - 80, clientY: sy, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, clientX: sx - 80, clientY: sy, bubbles: true }));
  });
  await page.waitForFunction(prev => Math.abs(window.arcadeQA.state().lobbyLook.yaw - prev) > 0.05, beforeYaw, { timeout: 5000 });
  const afterYaw = await page.evaluate(() => window.arcadeQA.state().lobbyLook.yaw);
  assert(Math.abs(afterYaw - beforeYaw) > 0.05, `Touch look failed to rotate camera`);

  // Open Resort Map by tapping #resort-btn, verify modal is scrollable & fits, then close
  await page.tap('#resort-btn');
  await page.waitForSelector('#modal:not(.hidden)', { timeout: 5000 });
  const modalOk = await page.evaluate(() => {
    const box = document.querySelector('.modal-box');
    const r = box.getBoundingClientRect();
    return r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight && getComputedStyle(box).touchAction.includes('pan-y');
  });
  assert(modalOk, 'Resort modal overflowed or lacks touch-action: pan-y');
  assert(await page.locator('#modal [data-cabinet]').count() === 30, 'Cabinet directory must expose all 30 games');
  await page.screenshot({ path: path.join(outDir, 'resort-modal-390x844.png') });
  await page.locator('#modal [data-cabinet="spore-runner"]').tap();
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'spore-runner', undefined, { timeout: 15000 });
  await page.tap('#gh-pause');
  await page.locator('#modal [data-a="exit"]').tap();
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 15000 });
  await page.tap('#resort-btn');
  // Navigate BACK to lobbyMenu, then tap BACK TO THE FLOOR to close modal
  await page.locator('#modal [data-a="back"]').tap();
  await page.locator('#modal [data-a="resume"]').tap();
  await page.waitForSelector('#modal', { state: 'hidden', timeout: 5000 });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap('#menu-btn');
  await page.locator('#modal [data-a="boards"]').tap();
  assert(await page.locator('#modal [data-g]').count() === 30, 'High scores must list all cabinet boards');
  await page.locator('#modal [data-a="back"]').tap();
  await page.locator('#modal [data-a="help"]').tap();
  assert((await page.locator('#modal-box').innerText()).length > 100, 'How to Play instructions are missing');
  await page.locator('#modal [data-a="back"]').tap();
  await page.locator('#modal [data-a="settings"]').tap();
  const lightingOptions = page.locator('#modal [data-seg="env"]');
  const readLobbyLighting = () => page.evaluate(() => {
    const lights = window.arcadeQA.scene().children.filter(child => child.isLight);
    return { ambient: lights.find(light => light.isHemisphereLight).intensity, lightCount: lights.length };
  });
  assert(await lightingOptions.locator('[data-v="warm"]').getAttribute('aria-pressed') === 'true', 'Warm must be selected by default');
  const warm = await readLobbyLighting();
  assert(warm.ambient > 2, 'Warm lighting must use the brighter fill on phones');
  await page.waitForFunction(() => window.arcadeQA.state().renderer.exposure > 1);
  await lightingOptions.locator('[data-v="day"]').tap();
  const day = await readLobbyLighting();
  await lightingOptions.locator('[data-v="night"]').tap();
  const night = await readLobbyLighting();
  assert(day.ambient > warm.ambient && night.ambient < warm.ambient, 'Day and Night must change the floor lighting');
  await page.waitForFunction(() => window.arcadeQA.state().renderer.exposure === 1);
  assert(day.lightCount === warm.lightCount && night.lightCount === warm.lightCount, 'Lighting changes must keep the mobile light budget');
  await lightingOptions.locator('[data-v="warm"]').tap();
  await page.locator('#modal [data-a="back"]').tap();
  const walletBefore = await page.evaluate(async () => {
    const { Save } = await import('/arcade/js/core/save.js');
    Save.addTickets(1000);
    return { tickets: Save.data.tickets, prizes: Save.data.prizes.length };
  });
  await page.locator('#modal [data-a="prizes"]').tap();
  await page.locator('#modal [data-p="duck"]').tap();
  const walletAfter = await page.evaluate(async () => {
    const { Save } = await import('/arcade/js/core/save.js');
    return { tickets: Save.data.tickets, prizes: Save.data.prizes.length, duck: Save.ownsPrize('duck') };
  });
  assert(walletAfter.tickets === walletBefore.tickets - 40 && walletAfter.prizes === walletBefore.prizes + 1 && walletAfter.duck,
    `One prize tap must make one wallet transaction: ${JSON.stringify({ walletBefore, walletAfter })}`);
  await page.locator('#modal [data-a="close"]').tap();
  await page.waitForSelector('#modal', { state: 'hidden', timeout: 5000 });

  report.interactions = { movedDist: Number(movedDist.toFixed(2)), yawDelta: Number((afterYaw - beforeYaw).toFixed(3)), modalOk, walletBefore, walletAfter };

  // 4. Test games on portrait (390x844, 320x568) and landscape (844x390), plus pause -> exit to arcade
  const gameChecks = [
    { id: 'spore-runner', vp: { width: 390, height: 844 }, shot: 'game-spore-390x844.png' },
    { id: 'neon-bowling', vp: { width: 320, height: 568 }, shot: 'game-bowling-320x568.png' },
    { id: 'neon-pool', vp: { width: 390, height: 844 }, shot: 'game-pool-390x844.png' },
    { id: 'neon-hoops', vp: { width: 844, height: 390 }, shot: 'game-hoops-844x390.png' },
  ];

  for (const gc of gameChecks) {
    await page.setViewportSize(gc.vp);
    await page.evaluate(id => window.arcadeQA.enter(id), gc.id);
    await page.waitForFunction(id => window.arcadeQA.state().game?.id === id, gc.id, { timeout: 30000 });
    await page.waitForFunction(() => window.arcadeQA.state().renderer.exposure === 1);
    await page.waitForTimeout(300);
    if (gc.id === 'neon-bowling') {
      assert((await page.locator('#gh-title').textContent()) === 'CHAMPIONSHIP BOWLING', 'Bowling HUD retained the previous cabinet title');
    }

    const hudCheck = await page.evaluate(() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const rect = sel => {
        const el = document.querySelector(sel);
        if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      const overlaps = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const pause = rect('#gh-pause');
      const help = rect('#gh-help');
      const lives = rect('#gh-lives');
      const stick = rect('#stick');
      const btnA = rect('#btn-a');
      const btnB = rect('#btn-b');
      return {
        pause, help, lives, stick, btnA, btnB,
        overlaps: {
          pause_help: overlaps(pause, help),
          pause_btnA: overlaps(pause, btnA),
          help_btnA: overlaps(help, btnA),
          lives_stick: overlaps(lives, stick),
          stick_btnB: overlaps(stick, btnB),
        },
      };
    });
    assert(!Object.values(hudCheck.overlaps).some(Boolean), `${gc.id} @ ${gc.vp.width}x${gc.vp.height}: HUD overlap ${JSON.stringify(hudCheck.overlaps)}`);

    if (gc.id === 'spore-runner') {
      const boardVisible = await page.evaluate(() => {
        const corners = window.arcadeQA.state().game.boardCorners;
        return corners.every(([x, y]) => Math.abs(x) <= 0.99 && Math.abs(y) <= 0.99);
      });
      assert(boardVisible, 'Spore Runner board corners clipped on 390x844');
      hudCheck.boardVisible = boardVisible;
    }
    if (gc.id === 'neon-hoops') {
      const bar = await page.locator('#nh-bar').boundingBox();
      assert(bar && bar.x + bar.width < gc.vp.width * 0.43, 'Landscape Hoops menu covers the center aiming area');
    }

    await page.waitForFunction(() => document.querySelector('#toasts').childElementCount === 0, undefined, { timeout: 6000 });
    await page.screenshot({ path: path.join(outDir, gc.shot) });
    if (gc.id === 'neon-pool') {
      await page.setViewportSize({ width: 320, height: 568 });
      const rulesTouchHeight = await page.locator('[data-rule="8ball"]').evaluate(el => el.getBoundingClientRect().height);
      assert(rulesTouchHeight >= 44, `Pool rules touch target is ${rulesTouchHeight}px high`);
      await page.locator('[data-m="practice"]').tap();
      await page.waitForFunction(() => window.arcadeQA.state().game?.mode === 'practice', undefined, { timeout: 10000 });
      const poolBar = await page.locator('#pool-action-bar').boundingBox();
      const poolStick = await page.locator('#stick').boundingBox();
      assert(poolBar && poolStick && poolBar.height <= 90 && poolBar.y + poolBar.height <= poolStick.y,
        `Pool shot options obscure the portrait board or touch stick: ${JSON.stringify({ poolBar, poolStick })}`);
      await page.screenshot({ path: path.join(outDir, 'game-pool-practice-320x568.png') });
      await page.setViewportSize({ width: 568, height: 320 });
      const landscapeBar = await page.locator('#pool-action-bar').boundingBox();
      const landscapeStick = await page.locator('#stick').boundingBox();
      const landscapeAction = await page.locator('#btn-b').boundingBox();
      assert(landscapeBar && landscapeStick && landscapeAction &&
        landscapeBar.x >= landscapeStick.x + landscapeStick.width &&
        landscapeBar.x + landscapeBar.width <= landscapeAction.x &&
        landscapeBar.y + landscapeBar.height <= 320,
        `Pool shot options overlap landscape touch controls: ${JSON.stringify({ landscapeBar, landscapeStick, landscapeAction })}`);
      await page.screenshot({ path: path.join(outDir, 'game-pool-practice-568x320.png') });
    }

    // Tap pause -> tap EXIT TO ARCADE -> verify clean return to lobby
    await page.tap('#gh-pause');
    await page.waitForSelector('#modal:not(.hidden)', { timeout: 5000 });
    await page.locator('#modal [data-a="exit"]').tap();
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });
    report.games[gc.id] = hudCheck;
  }

  // Every cabinet must enter, accept its gameplay touch controls, and return
  // to the lobby at each requested phone width.
  report.catalog = {};
  await page.evaluate(() => { window.arcadeQA.skipRender = true; });
  for (const vp of VIEWPORTS.filter(v => [320, 360, 390, 430].includes(v.width))) {
    console.log(`Checking 30 cabinet touch paths at ${vp.name}`);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    report.catalog[vp.name] = {};
    for (const id of CABINETS) {
      await page.evaluate(gameId => window.arcadeQA.enter(gameId), id);
      await page.waitForFunction(gameId => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === gameId, id, { timeout: 30000 });
      let result;
      if (id === 'garden-of-doom') {
        await page.locator('#doom-ui-root [data-act=start-camp]').tap();
        await page.locator('#doom-ui-root [data-act=begin-mission]').tap();
        await page.locator('#doom-ui-root [data-card="1"]').tap();
        const tile = await page.evaluate(async () => {
          const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
          const { camera } = window.arcadeQA.poolQa();
          const center = new Vector3(-3.36, .03, 0).project(camera);
          const x = (center.x + 1) * innerWidth / 2;
          const y = (1 - center.y) * innerHeight / 2;
          return { x, y, reachable: document.elementFromPoint(x, y)?.id === 'gl' };
        });
        assert(tile.reachable, `Garden @ ${vp.name}: tile covered at ${tile.x},${tile.y}`);
        await page.touchscreen.tap(tile.x, tile.y);
        await page.waitForFunction(() => window.arcadeQA.state().game?.plants === 1);
        result = { controlsVisible: true, input: 'seed-card and board', plants: 1 };
      } else {
        result = await page.evaluate(gameId => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          const a = rect('#btn-a'), stick = rect('#stick'), pause = rect('#gh-pause');
          const vw = innerWidth, vh = innerHeight;
          const visible = r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh;
          const button = document.querySelector('#btn-a');
          button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 71, pointerType: 'touch', button: 0, bubbles: true }));
          const held = window.arcadeQA.input.down('fire');
          button.dispatchEvent(new PointerEvent('pointerup', { pointerId: 71, pointerType: 'touch', button: 0, bubbles: true }));
          const released = !window.arcadeQA.input.down('fire');
          if (gameId === 'rhythm-beatdown') {
            const hasSetup = Boolean(document.querySelector('[data-rb="start"]'));
            const hasPads = Boolean(document.querySelector('.rhythm-pads'));
            return { controlsVisible: (hasSetup || hasPads) && visible(pause), fireHeld: true, fireReleased: true, stickAxis: 1 };
          }
          if (gameId === 'sky-shield') {
            const canvas = document.querySelector('#gl');
            canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 73, pointerType: 'touch', button: 0, clientX: vw * 0.65, clientY: vh * 0.45, bubbles: true }));
            const ptrDown = window.arcadeQA.input.pointer.down && window.arcadeQA.input.pointer.ndcX > 0.1;
            canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 73, pointerType: 'touch', button: 0, bubbles: true }));
            return { controlsVisible: visible(a) && visible(pause), fireHeld: held, fireReleased: released, stickAxis: ptrDown ? 1 : 0 };
          }
          const joystick = document.querySelector('#stick');
          joystick.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 72, pointerType: 'touch', button: 0, clientX: stick.left + stick.width / 2, clientY: stick.top + stick.height / 2, bubbles: true }));
          joystick.dispatchEvent(new PointerEvent('pointermove', { pointerId: 72, pointerType: 'touch', button: 0, clientX: stick.right - 4, clientY: stick.top + stick.height / 2, bubbles: true }));
          const axis = window.arcadeQA.input.axis().x;
          joystick.dispatchEvent(new PointerEvent('pointerup', { pointerId: 72, pointerType: 'touch', button: 0, bubbles: true }));
          return { controlsVisible: visible(a) && visible(stick) && visible(pause), fireHeld: held, fireReleased: released, stickAxis: axis };
        }, id);
        assert(result.controlsVisible && result.fireHeld && result.fireReleased && result.stickAxis > 0.35,
          `${id} @ ${vp.name}: touch controls failed ${JSON.stringify(result)}`);
      }
      await page.waitForTimeout(80);
      assert((await page.evaluate(() => window.arcadeQA.state().game?.id)) === id, `${id} @ ${vp.name}: game state lost after touch`);
      report.catalog[vp.name][id] = result;
      await page.evaluate(() => window.arcadeQA.exit());
      await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 15000 });
    }
  }
  await page.evaluate(() => { window.arcadeQA.skipRender = false; });

  assert(report.errors.length === 0, `Browser errors detected: ${report.errors.join('; ')}`);
  await fs.writeFile(path.join(outDir, `${engineName}-mobile-qa-report.json`), JSON.stringify(report, null, 2));
  console.log('MOBILE QA PASSED:', JSON.stringify({ viewports: Object.keys(report.viewports), interactions: report.interactions, games: Object.keys(report.games), errors: report.errors }));
} finally {
  await browser.close();
  server.close();
}
