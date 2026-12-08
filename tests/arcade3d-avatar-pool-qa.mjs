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
const outDir = path.resolve('qa/arcade3d');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

try {
  // 1. Boot screen & CHOOSE MY AVATAR
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar').disabled, undefined, { timeout: 30000 });
  const bootAvatarVisible = await page.locator('#boot-avatar').isVisible();
  assert(bootAvatarVisible, 'CHOOSE MY AVATAR button must be visible on boot screen');

  // Open CHOOSE MY AVATAR screen
  await page.locator('#boot-avatar').click();
  await page.waitForSelector('#av-preview', { timeout: 10000 });

  // Customize male -> female, hair, outfit, skin, shoes, glasses, jewelry
  await page.locator('[data-av="gender"] button[data-v="male"]').click();
  await page.locator('[data-av="gender"] button[data-v="female"]').click();
  await page.locator('[data-av="hairStyle"] button[data-v="ponytail"]').click();
  await page.locator('[data-av="outfit"] button[data-v="sport"]').click();
  await page.locator('[data-av="glasses"] button[data-v="vr"]').click();
  await page.locator('[data-av="jewelry"] button[data-v="star"]').click();
  await page.locator('[data-av="skinColor"] button[data-v="#9c6446"]').click();
  await page.locator('[data-av="shoesColor"] button[data-v="#f2f2f0"]').click();
  await page.locator('#av-pose-seg button[data-pose="Walking"]').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, 'avatar-choose-screen.png') });

  // Click SAVE & PLAY
  await page.locator('[data-a="save-play"]').click();
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby' && window.arcadeQA.state().modelReady === true, undefined, { timeout: 15000 });
  await page.waitForTimeout(300);

  const afterSpawn = await page.evaluate(() => window.arcadeQA.state());
  assert(afterSpawn.avatarVisible === true, 'Player avatar must be visible in 3rd person after SAVE & PLAY');
  assert(await page.locator('#avatar-btn').isVisible(), 'CHOOSE MY AVATAR button must be visible in Lobby HUD');

  // Walk with WASD (KeyW) and verify position, camera follow, and Walking animation
  const pos0 = afterSpawn.lobbyPosition;
  const cam0 = afterSpawn.cameraPosition;
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(450);
  const midWalk = await page.evaluate(() => window.arcadeQA.state());
  await page.keyboard.up('KeyW');
  assert(midWalk.animState === 'Walking', `Expected Walking animState, got ${midWalk.animState}`);
  const walkDist = Math.hypot(midWalk.lobbyPosition[0] - pos0[0], midWalk.lobbyPosition[2] - pos0[2]);
  const camDist = Math.hypot(midWalk.cameraPosition[0] - cam0[0], midWalk.cameraPosition[2] - cam0[2]);
  assert(walkDist > 0.5, `WASD must move avatar, moved ${walkDist}`);
  assert(camDist > 0.3, `3rd-person camera must follow avatar, moved ${camDist}`);

  // Run with ShiftLeft + KeyW and verify Running animation
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(450);
  const midRun = await page.evaluate(() => window.arcadeQA.state());
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  assert(midRun.animState === 'Running', `Expected Running animState, got ${midRun.animState}`);
  await page.screenshot({ path: path.join(outDir, 'avatar-lobby-third-person.png') });

  // Refresh and verify persistence
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 30000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby' && window.arcadeQA.state().modelReady === true, undefined, { timeout: 15000 });
  const savedAvatar = await page.evaluate(() => JSON.parse(localStorage.getItem('retroarcade3d_v1')).settings.avatar);
  assert(savedAvatar.gender === 'female' && savedAvatar.hairStyle === 'ponytail' && savedAvatar.shoesColor === '#f2f2f0' && savedAvatar.outfit === 'sport' && savedAvatar.skinColor === '#9c6446' && savedAvatar.glasses === 'vr' && savedAvatar.jewelry === 'star', 'Avatar customization must persist across refresh');

  // Helper to run a deterministic pool shot using real physics & SHOOT button
  async function waitPoolSettled() {
    await page.waitForFunction(() => {
      const q = window.arcadeQA.state().game;
      return q && (q.state === 'over' || (!q.ballInHand && !document.querySelector('[data-shoot]')?.disabled));
    }, undefined, { timeout: 15000 }).catch(() => {});
    // Wait until balls stop moving
    for (let i = 0; i < 60; i++) {
      const s = await page.evaluate(() => {
        const g = window.arcadeQA.poolQa();
        const q = g.qa();
        return { shotsFired: q.shotsFired, turn: q.turn, state: q.state, winner: q.winner, ballInHand: q.ballInHand, foulReason: q.foulReason, p1Group: q.p1Group, statusMsg: q.statusMsg, balls: q.balls };
      });
      await page.waitForTimeout(120);
      const s2 = await page.evaluate(() => window.arcadeQA.poolQa().qa().balls);
      const moved = s.balls.some((b, idx) => Math.hypot(b.x - s2[idx].x, b.z - s2[idx].z) > 0.002);
      if (!moved && i > 2) return s;
    }
    return page.evaluate(() => window.arcadeQA.poolQa().qa());
  }

  async function shootTargetBall(ballId, pocketX, pocketZ) {
    await page.evaluate(({ ballId, pocketX, pocketZ }) => {
      const g = window.arcadeQA.poolQa();
      // Place cue ball lined up behind target ball toward pocket
      const dx = pocketX - 0;
      const dz = pocketZ - 0;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      const bx = pocketX - ux * 0.55;
      const bz = pocketZ - uz * 0.55;
      const cx = bx - ux * 0.9;
      const cz = bz - uz * 0.9;
      g.qaPlaceBall(ballId, bx, bz, true);
      g.qaPlaceBall(0, cx, cz, true);
      const angle = Math.atan2(-(bx - cx), -(bz - cz));
      g.qaAim(angle, 0.22);
    }, { ballId, pocketX, pocketZ });
    await page.keyboard.press('Space');
    return waitPoolSettled();
  }

  async function verifyPoolMode(modeBtn, enterCall, label) {
    await page.evaluate(fn => fn === 'enterRecPool' ? window.arcadeQA.enterRecPool() : window.arcadeQA.enter('neon-pool'), enterCall);
    await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pool', undefined, { timeout: 10000 });
    await page.locator(`[data-m="${modeBtn}"]`).click();
    await page.waitForFunction(() => window.arcadeQA.poolQa().qa().state === 'playing');
    await page.waitForTimeout(120);

    // 1. Break shot pockets ball 1 -> P1 must continue (turn === 1)
    let st = await shootTargetBall(1, -2.13, 4.03);
    assert(st.turn === 1, `[${label}] Break pocket should keep turn=1, got ${st.turn} (${st.statusMsg})`);

    // 2. Open table pockets ball 2 (solid) -> assigns P1=solids, P1 must continue (turn === 1)
    st = await shootTargetBall(2, 2.13, 4.03);
    assert(st.p1Group === 'solids', `[${label}] Expected p1Group=solids, got ${st.p1Group}`);
    assert(st.turn === 1, `[${label}] Open table pocket should keep turn=1, got ${st.turn} (${st.statusMsg})`);

    // 3. Consecutive shot on own group (ball 3) -> P1 continues (turn === 1)
    st = await shootTargetBall(3, -2.19, 0);
    assert(st.turn === 1, `[${label}] Consecutive solid pocket should keep turn=1, got ${st.turn} (${st.statusMsg})`);

    // 4. Clear remaining solids 4, 5, 6 and pocket LAST solid 7 -> P1 MUST STILL CONTINUE (turn === 1)!
    await page.evaluate(() => {
      const g = window.arcadeQA.poolQa();
      [4, 5, 6].forEach(id => g.qaPlaceBall(id, 0, 0, false));
    });
    st = await shootTargetBall(7, 2.19, 0);
    assert(st.turn === 1 && !st.ballInHand, `[${label}] Pocketing LAST solid must NOT foul or switch turn, got turn=${st.turn} foul=${st.foulReason} msg=${st.statusMsg}`);
    await page.screenshot({ path: path.join(outDir, 'pool-consecutive-turn.png') });

    // 5. Legal 8-ball after clearing solids -> P1 wins!
    st = await shootTargetBall(8, -2.19, 0);
    assert(st.state === 'over' && st.winner === 1, `[${label}] Legal 8-ball must win for P1, got state=${st.state} winner=${st.winner} (${st.statusMsg})`);

    // 6. Restart & test miss without foul -> switches turn to 2
    await page.locator('[data-again]').click();
    await page.waitForFunction(() => window.arcadeQA.poolQa().qa().state === 'playing');
    await page.waitForTimeout(120);
    await page.evaluate(() => {
      const g = window.arcadeQA.poolQa();
      for (let id = 2; id <= 15; id++) g.qaPlaceBall(id, 0, 0, id === 8);
      g.qaPlaceBall(0, 0, 1.5, true);
      g.qaPlaceBall(1, -0.8, 0.2, true);
      const angle = Math.atan2(-(-0.8 - 0), -(0.2 - 1.5));
      g.qaAim(angle, 0.45);
    });
    await page.keyboard.press('Space');
    st = await waitPoolSettled();
    assert(st.turn === 2 && !st.ballInHand, `[${label}] Clean miss must switch to turn=2 without ballInHand, got turn=${st.turn} bih=${st.ballInHand} msg=${st.statusMsg}`);

    // 7. Foul (no object ball hit) -> switches turn to 1 with ballInHand=true
    if (modeBtn === '2p') {
      await page.evaluate(() => {
        const g = window.arcadeQA.poolQa();
        g.qaPlaceBall(0, 0, 2.0, true);
        g.qaPlaceBall(1, -1.5, -2.0, true);
        g.qaAim(Math.PI, 0.3); // shoot straight down away from balls
      });
      await page.keyboard.press('Space');
      st = await waitPoolSettled();
      assert(st.turn === 1 && st.ballInHand === true, `[${label}] Foul must switch turn and award ballInHand, got turn=${st.turn} bih=${st.ballInHand}`);
    }

    // Exit pool
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  }

  // Test both Arcade Cabinet AND Recreation Room pool table, in both VS BOT and 2 PLAYERS!
  await verifyPoolMode('2p', 'enter', 'Cabinet-2P');
  await verifyPoolMode('bot', 'enter', 'Cabinet-BOT');
  await verifyPoolMode('2p', 'enterRecPool', 'RecRoom-2P');
  await verifyPoolMode('bot', 'enterRecPool', 'RecRoom-BOT');

  // Test all 8 new games + Garden of Doom enter/play/exit + screenshot
  const newGames = ['neon-air-hockey', 'cosmic-pinball', 'skee-roll-blitz', 'claw-crane-mania', 'turbo-drift-gp', 'rhythm-beatdown', 'target-gallery', 'neon-bowling', 'neon-shuffleboard'];
  for (const gid of ['garden-of-doom', ...newGames]) {
    await page.evaluate(id => window.arcadeQA.enter(id), gid);
    await page.waitForFunction(id => window.arcadeQA.state().game?.id === id, gid, { timeout: 10000 });
    if (gid === 'garden-of-doom') {
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(outDir, 'doom-upgraded.png') });
    } else {
      await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });
  }

  assert(errors.length === 0, `Page errors detected: ${errors.join('; ')}`);
  console.log(JSON.stringify({ ok: true, errors, checks: ['avatar-boot', 'avatar-customize', 'avatar-save-play', 'wasd-walk', 'shift-run', 'refresh-persist', 'pool-cabinet-2p', 'pool-cabinet-bot', 'pool-recroom-2p', 'pool-recroom-bot', 'garden-of-doom-upgraded', ...newGames] }, null, 2));
} catch (err) {
  if (errors.length) console.error('CONSOLE/PAGE ERRORS:', errors);
  throw err;
} finally {
  await browser.close();
  server.close();
}
