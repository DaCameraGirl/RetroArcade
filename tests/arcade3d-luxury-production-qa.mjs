import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const evidence = resolve(root, 'qa/luxury-production');
await mkdir(evidence, { recursive: true });
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(root + sep)) throw new Error('Outside arcade');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ready, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', ready);
});

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.ARCADE_CHROME || await access(chrome).then(() => chrome, () => undefined);
const report = { settings: {}, gameplay: {}, errors: [] };
let browser;
try {
  browser = await chromium.launch({
    executablePath,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const url = process.env.ARCADE_PREVIEW || `http://127.0.0.1:${server.address().port}`;

  async function openArcade(width, height, touch = false) {
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: touch, isMobile: touch,
    });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: 'Low', muted: true } })));
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        report.errors.push(message.text());
      }
    });
    await page.goto(new URL('/arcade/?qa=1', url).href, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    try {
      const start = page.locator('#boot-start:not([disabled])');
      await start.evaluate(button => { window.arcadeQA.skipRender = true; button.click(); }, null, { timeout: 45_000 });
    } catch (error) {
      throw new Error(await page.locator('#boot-status').textContent(), { cause: error });
    }
    await page.waitForFunction(() => window.arcadeQA?.state().mode === 'lobby'
      && window.arcadeQA.state().modelReady, null, { timeout: 60_000 });
    return page;
  }

  async function screenshot(page, name) {
    await page.evaluate(() => new Promise(ready => {
      window.arcadeQA.skipRender = false;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.arcadeQA.skipRender = true;
        ready();
      }));
    }));
    await page.screenshot({ path: resolve(evidence, name + '.png'), timeout: 60_000 });
  }

  async function openSettings(page, name) {
    await page.locator('#menu-btn').click();
    await page.locator('[data-a=settings]').click();
    const box = page.locator('#modal-box');
    const dimensions = await box.evaluate(el => ({
      width: el.clientWidth, scrollWidth: el.scrollWidth,
      top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom,
      height: innerHeight, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
    }));
    assert.ok(dimensions.top >= 0 && dimensions.bottom <= dimensions.height + 1);
    assert.ok(dimensions.scrollWidth <= dimensions.width + 1, JSON.stringify(dimensions));
    await screenshot(page, `settings-${name}`);
    await page.locator('[data-seg=env] [data-v=night]').click();
    assert.equal(await page.locator('[data-seg=env] [data-v=night]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-seg=env] [data-v=warm]').click();
    await page.locator('[data-a=back]').click();
    await page.locator('[data-a=resume]').click();
    report.settings[name] = dimensions;
  }

  async function enter(page, id) {
    await page.evaluate(value => window.arcadeQA.enter(value), id);
    await page.waitForFunction(value => window.arcadeQA.state().game?.id === value, id);
  }

  async function exit(page) {
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  }

  const pinballOnly = process.env.ARCADE_QA_PINBALL_ONLY;
  const rhythmOnly = process.env.ARCADE_QA_RHYTHM_ONLY;
  const showroomOnly = process.env.ARCADE_QA_SHOWROOM_ONLY;
  const artSelection = process.env.ARCADE_QA_ART_GAMES?.split(',').map(id => id.trim());
  const artOnly = process.env.ARCADE_QA_ART_ONLY;
  if (rhythmOnly) {
    async function holdAtFirstBeat(page) {
      await page.waitForFunction(async () => {
        const { Audio } = await import('/arcade/js/core/audio.js');
        return Audio.musicTime('g-rhythm') > 0;
      });
      await page.evaluate(async () => {
        const { Audio } = await import('/arcade/js/core/audio.js');
        const qa = window.arcadeQA;
        const game = qa.poolQa();
        const musicTime = Audio.musicTime;
        const update = game.update;
        Audio.musicTime = () => null;
        game.restart();
        for (let i = 0; i < 280; i++) {
          update(1 / 120);
          qa.input.endFrame();
        }
        game.update = () => {};
        qa.restoreRhythmClock = () => {
          Audio.musicTime = musicTime;
          game.update = update;
          delete qa.restoreRhythmClock;
        };
      });
    }

    const phone = await openArcade(320, 640, true);
    await enter(phone, 'rhythm-beatdown');
    await holdAtFirstBeat(phone);
    await phone.getByRole('button', { name: 'Play lane 1' }).tap({ force: true });
    const mobile = await phone.evaluate(async () => {
      const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
      const qa = window.arcadeQA;
      const { camera } = qa.poolQa();
      camera.updateMatrixWorld(true);
      const receivers = [-2.18, 2.18].map(x => new Vector3(x, 0, 2.2).project(camera))
        .map(point => ({ x: (point.x + 1) * innerWidth / 2, y: (1 - point.y) * innerHeight / 2 }));
      const receiverBottom = (1 - new Vector3(0, 0, 2.58).project(camera).y) * innerHeight / 2;
      const padsTop = document.querySelector('.rhythm-pads').getBoundingClientRect().top;
      return { ...qa.state().game, receivers, receiverBottom, padsTop };
    });
    assert.equal(mobile.shotsFired, 1);
    assert.ok(mobile.combo === 1 && mobile.score >= 115, JSON.stringify(mobile));
    assert.ok(mobile.receivers.every(p => p.x > 4 && p.x < 316 && p.y > 64 && p.y < 520), JSON.stringify(mobile.receivers));
    assert.ok(mobile.receiverBottom < mobile.padsTop - 4, JSON.stringify(mobile));
    await screenshot(phone, 'rhythm-synced-chart');
    await phone.evaluate(() => window.arcadeQA.restoreRhythmClock());
    await phone.close();

    const desktop = await openArcade(1120, 720);
    await enter(desktop, 'rhythm-beatdown');
    await desktop.waitForFunction(() => !!window.arcadeQA.poolQa().scene.getObjectByName('Rhythm performer'));
    await desktop.getByRole('button', { name: 'Play lane 1' }).focus();
    await holdAtFirstBeat(desktop);
    await desktop.keyboard.press('Space');
    const keyboard = await desktop.evaluate(() => window.arcadeQA.state().game);
    assert.equal(keyboard.shotsFired, 1);
    assert.ok(keyboard.combo === 1 && keyboard.score >= 115, JSON.stringify(keyboard));
    await desktop.evaluate(() => window.arcadeQA.restoreRhythmClock());
    const desktopFrame = await desktop.evaluate(async () => {
      const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
      const { scene, camera } = window.arcadeQA.poolQa();
      camera.updateMatrixWorld(true);
      const y = new Vector3(0, 0, 2.58).project(camera).y;
      return { receiverBottom: (1 - y) * innerHeight / 2, performer: !!scene.getObjectByName('Rhythm performer') };
    });
    assert.ok(desktopFrame.receiverBottom < 650, JSON.stringify(desktopFrame));
    const progression = await desktop.evaluate(async () => {
      const { Audio } = await import('/arcade/js/core/audio.js');
      const game = window.arcadeQA.poolQa();
      const original = Audio.musicTime;
      const keyboard = ['KeyA', 'KeyS', 'KeyD', 'KeyF'];
      Audio.musicTime = () => null;
      try {
        game.restart();
        for (let frame = 0; frame < 4_000; frame++) {
          game.update(1 / 120);
          const { elapsed, nextNote, nextLane } = game.qa();
          if (Math.abs(nextNote - elapsed) < .009) {
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code: keyboard[nextLane], bubbles: true }));
          }
          window.arcadeQA.input.endFrame();
        }
        return game.qa();
      } finally {
        Audio.musicTime = original;
      }
    });
    assert.ok(progression.level >= 3 && progression.combo >= 65 && progression.lives === 5, JSON.stringify(progression));
    await screenshot(desktop, 'rhythm-stage-three');
    report.gameplay.rhythm = { mobile, keyboard, desktopFrame, progression };
    await desktop.close();
  } else if (showroomOnly) {
    const desktop = await openArcade(1120, 720);
    await screenshot(desktop, 'showroom-materials');
    assert.ok(await desktop.locator('#prompt').evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const color = getComputedStyle(el).borderTopColor;
      return bounds.top > innerHeight * .75 && color === 'rgb(195, 160, 107)';
    }));
    await openSettings(desktop, 'desktop');
    await desktop.locator('#avatar-btn').click();
    await desktop.locator('[data-view=face]').click();
    const portrait = desktop.locator('#av-preview');
    const poses = [];
    for (const gender of ['female', 'male']) {
      await desktop.locator(`[data-av=gender] [data-v=${gender}]`).click();
      await desktop.waitForFunction(value => document.querySelector('#av-preview').dataset.avatar === value, gender);
      await desktop.waitForTimeout(550);
      await portrait.screenshot({ path: resolve(evidence, `avatar-${gender}-face.png`) });
      poses.push(gender);
    }
    assert.equal(await desktop.locator('[data-view=face]').getAttribute('aria-pressed'), 'true');
    await desktop.locator('[data-view=body]').click();
    assert.equal(await desktop.locator('[data-view=body]').getAttribute('aria-pressed'), 'true');
    report.gameplay.avatarPreviews = poses;
    await desktop.close();
    const phone = await openArcade(320, 640, true);
    await openSettings(phone, 'phone');
    await phone.setViewportSize({ width: 640, height: 320 });
    await openSettings(phone, 'landscape');
    await phone.close();
  } else if (artOnly) {
    const desktop = await openArcade(1120, 720);
    const catalog = resolve(evidence, 'catalog');
    await mkdir(catalog, { recursive: true });
    const cabinets = await desktop.evaluate(async () => (await import('/arcade/js/data.js')).GAMES.map(game => game.id));
    assert.equal(cabinets.length, 30);
    if (!artSelection) await screenshot(desktop, 'showroom-materials');
    const entrances = {
      'neon-pong': ['[data-m=bot]'],
      'garden-of-doom': ['[data-act=start-camp]', '[data-act=begin-mission]'],
      'apex-gp': ['[data-start=timetrial]'],
    };
    report.presentations = [];
    const selected = artSelection ?? cabinets;
    for (const id of selected) {
      assert.ok(cabinets.includes(id), `Unknown cabinet: ${id}`);
      await enter(desktop, id);
      for (const control of entrances[id] ?? []) await desktop.locator(control).click();
      if (id === 'apex-gp') await desktop.waitForFunction(() => window.arcadeQA.state().game.rigLoaded);
      if (id === 'spore-runner') await desktop.waitForFunction(() => window.arcadeQA.state().game.avatarReady);
      if (id === 'cosmic-pinball') await desktop.waitForFunction(() => window.arcadeQA.state().game.operatorReady);
      if (id === 'grand-slam-tennis') {
        await desktop.waitForFunction(() => window.arcadeQA.poolQa().scene.children.filter(object => object.userData.figure).length === 2);
      }
      if (id === 'turbo-drift-gp') {
        const racing = await desktop.evaluate(() => {
          const { poolQa, input } = window.arcadeQA;
          const game = poolQa();
          game.restart();
          input.press('up');
          for (let i = 0; i < 60; i++) { game.update(1 / 120); input.endFrame(); }
          input.release('up');
          game.update(1 / 120);
          input.endFrame();
          return game.qa();
        });
        assert.equal(racing.shotsFired, 1);
        assert.ok(racing.score > 25);
        report.gameplay.turboDrift = racing;
      }
      await screenshot(desktop, `catalog/${id}`);
      report.presentations.push({ cabinet: id, path: `catalog/${id}.png` });
      await exit(desktop);
    }
    await desktop.close();
  } else if (process.env.ARCADE_QA_CONTROLS_ONLY || pinballOnly) {
    const phone = await openArcade(390, 844, true);
    if (!pinballOnly) {
    await enter(phone, 'spore-runner');
    await phone.waitForFunction(() => window.arcadeQA.state().game.avatarReady);
    const traveled = await phone.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      const start = game.qa();
      input.tap('up');
      game.update(.016);
      input.endFrame();
      input.tap('up');
      game.update(.016);
      input.endFrame();
      for (let i = 0; i < 14; i++) game.update(.016);
      return { start, end: game.qa() };
    });
    assert.deepEqual(traveled.end.cell, [7, 7], JSON.stringify(traveled));
    assert.equal(traveled.end.remaining, traveled.start.remaining - 2);
    assert.ok(traveled.end.score > traveled.start.score);
    await screenshot(phone, 'runner-garden-touch');
    report.gameplay.runner = { cell: traveled.end.cell, score: traveled.end.score, avatar: traveled.end.avatarReady };
    await exit(phone);

    await enter(phone, 'neon-bowling');
    await phone.waitForFunction(() => !!window.arcadeQA.poolQa().scene.getObjectByName('Bowling participant'));
    const deliveries = await phone.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      const original = game.qa().shotsFired;
      input.press('fire');
      for (let i = 0; i < 20; i++) { game.update(.016); input.endFrame(); }
      const held = game.qa().shotsFired;
      input.release('fire');
      for (let i = 0; i < 8; i++) { game.update(.016); input.endFrame(); }
      return { original, held, released: game.qa().shotsFired };
    });
    assert.equal(deliveries.held, deliveries.original);
    assert.equal(deliveries.released, deliveries.original + 1);
    await screenshot(phone, 'bowling-avatar-delivery');
    report.gameplay.animatedBowler = deliveries;
    await exit(phone);
    }

    await enter(phone, 'cosmic-pinball');
    await phone.waitForFunction(() => window.arcadeQA.state().game.operatorReady);
    const pinball = await phone.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      const peaks = [0, 0];
      const routes = new Set();
      let attempts = 0;
      let held = 0;
      for (let i = 0; i < 5100; i++) {
        const current = game.qa();
        if (current.level > 1 || !current.lives) break;
        if (current.inPlunger) {
          if (held === 0) { input.press('fire'); attempts++; }
          held++;
          if (held >= 10 + attempts % 4 * 16) { input.release('fire'); held = 0; }
        } else {
          const [x, , z] = current.player;
          const flip = z > 1.75 && z < 2.86 && current.velocity[1] > 0;
          for (const [direction, on] of [['left', flip && x < 0], ['right', flip && x >= 0]]) {
            if (on && !input.down(direction)) input.press(direction);
            if (!on) input.release(direction);
          }
        }
        game.update(1 / 120);
        input.endFrame();
        const { flippers } = game.qa();
        peaks[0] = Math.max(peaks[0], flippers[0]);
        peaks[1] = Math.min(peaks[1], flippers[1]);
      }
      const unlocked = game.qa();
      input.press('fire');
      for (let i = 0; i < 160; i++) {
        game.update(1 / 120);
        input.endFrame();
        if (i === 18) input.release('fire');
        const { flippers, activeRoutes } = game.qa();
        peaks[0] = Math.max(peaks[0], flippers[0]);
        peaks[1] = Math.min(peaks[1], flippers[1]);
        activeRoutes.forEach(route => routes.add(route));
      }
      input.clear();
      return { ...game.qa(), attempts, peaks, routes: [...routes], unlocked };
    });
    report.gameplay.pinball = pinball;
    assert.ok(pinball.level > 1 && pinball.bumperHits >= 5, JSON.stringify(pinball));
    assert.ok(pinball.shotsFired > 0 && pinball.score > 2000);
    assert.equal(pinball.unlocked.ballsInPlay, 3);
    assert.ok(pinball.peaks[0] > .25 && pinball.peaks[1] < -.25);
    assert.ok(pinball.routes.includes('COMET RAMP') && pinball.routes.includes('ORBIT LOOP'));
    assert.ok(pinball.routeHits >= 2);
    await screenshot(phone, 'pinball-routes-and-multiball');
    await exit(phone);

    if (!pinballOnly) {
    await enter(phone, 'rhythm-beatdown');
    await phone.waitForFunction(() => {
      const game = window.arcadeQA.state().game;
      return game.elapsed >= game.nextNote - .085;
    });
    await phone.getByRole('button', { name: 'Play lane 1' }).tap({ force: true });
    const pulse = await phone.evaluate(() => window.arcadeQA.state().game);
    assert.equal(pulse.shotsFired, 1);
    assert.ok(pulse.combo === 1 && pulse.score >= 115, JSON.stringify(pulse));
    await screenshot(phone, 'rhythm-synced-chart');
    report.gameplay.rhythmSync = pulse;
    }
    await phone.close();
  } else {
  if (!process.env.ARCADE_QA_TABLES_ONLY) {
  const desktop = await openArcade(1120, 720);
  await screenshot(desktop, 'showroom-desktop');
  await openSettings(desktop, 'desktop');
  await desktop.close();
  const phone = await openArcade(320, 640, true);
  await openSettings(phone, 'phone');
  await phone.setViewportSize({ width: 640, height: 320 });
  await openSettings(phone, 'landscape');
  await phone.setViewportSize({ width: 320, height: 640 });

  await enter(phone, 'brick-blitz');
  await exit(phone);
  const chapterScore = id => phone.evaluate(gameId => {
    const save = JSON.parse(localStorage.getItem('retroarcade3d_v1'));
    return save.boards?.[gameId]?.[0]?.s ?? 0;
  }, id);
  assert.equal(await chapterScore('brick-blitz'), 0);

  await enter(phone, 'rhythm-beatdown');
  await phone.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game.elapsed >= game.nextNote - .09;
  });
  await phone.getByRole('button', { name: 'Play lane 1' }).tap({ force: true });
  const rhythm = await phone.evaluate(() => window.arcadeQA.state().game);
  assert.equal(rhythm.shotsFired, 1);
  assert.ok(rhythm.combo === 1 && rhythm.score >= 115, JSON.stringify(rhythm));
  await screenshot(phone, 'rhythm-touch-hit');
  report.gameplay.rhythm = rhythm;
  await phone.locator('[data-a=ok]').click({ timeout: 15_000 });
  await phone.locator('#modal-box [data-a=exit]').click();
  await phone.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
  assert.equal(await chapterScore('rhythm-beatdown'), rhythm.score);
  report.gameplay.neonNights = { enterAndExit: 0, completedRhythm: rhythm.score };

  await enter(phone, 'garden-of-doom');
  await phone.locator('[data-act=start-camp]').click();
  await phone.locator('[data-act=begin-mission]').click();
  const garden = await phone.evaluate(async () => {
    const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
    const { poolQa } = window.arcadeQA;
    const { camera } = poolQa();
    return [-5.65, 6.85].flatMap(x => [-3.1, 3.1].map(z => {
      const point = new Vector3(x, 0, z).project(camera);
      return [(point.x + 1) * innerWidth / 2, (1 - point.y) * innerHeight / 2];
    }));
  });
  assert.ok(garden.every(([x, y]) => x > 4 && x < 316 && y > 110 && y < 544), JSON.stringify(garden));
  await screenshot(phone, 'garden-mobile-board');
  const mission = await phone.evaluate(() => {
    const qa = window.arcadeQA;
    const game = qa.poolQa();
    const random = Math.random;
    // Put this test wave in lane one. The normal plant, spawn, hit and victory
    // paths determine whether the game clears the mission.
    Math.random = () => .01;
    qa.skipRender = true;
    const step = () => { game.update(.05); qa.input.endFrame(); };
    const act = action => { qa.input.tap(action); step(); };
    try {
      for (let i = 0; i < 4; i++) act('up');
      for (let i = 0; i < 8; i++) act('left');
      act('alt');
      act('fire');
      for (let i = 0; i < 56; i++) step();
      act('right');
      act('fire');
      for (let i = 0; i < 1_400 && game.qa().state === 'playing'; i++) step();
      return game.qa();
    } finally {
      Math.random = random;
      qa.skipRender = true;
    }
  });
  assert.equal(mission.state, 'complete', JSON.stringify(mission));
  assert.ok(mission.shotsFired > 0 && mission.score >= 550, JSON.stringify(mission));
  await screenshot(phone, 'garden-mission-clear');
  await phone.locator('[data-act=next-mission]').click();
  await phone.locator('[data-act=begin-mission]').click();
  await phone.waitForFunction(() => {
    const { level, state } = window.arcadeQA.state().game;
    return level === 2 && state === 'playing';
  });
  report.gameplay.garden = { corners: garden, completed: mission, next: 2 };
  await exit(phone);

  await enter(phone, 'apex-gp');
  await phone.locator('[data-start=timetrial]').tap();
  await phone.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game.state === 'boarding' && game.boardingAvatar && game.rigLoaded;
  }, null, { timeout: 15_000 });
  await screenshot(phone, 'apex-boarding');
  await phone.waitForFunction(() => window.arcadeQA.state().game.state === 'racing');
  await screenshot(phone, 'apex-chase-mobile');
  await phone.locator('[data-cam]').tap();
  await phone.waitForFunction(() => window.arcadeQA.state().game.camMode === 'cockpit');
  await phone.evaluate(() => {
    window.arcadeQA.input.press('fire');
    window.arcadeQA.input.press('right');
  });
  await phone.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game.speed > 3 && game.steering < -.35;
  });
  await phone.evaluate(() => {
    window.arcadeQA.input.release('fire');
    window.arcadeQA.input.release('right');
  });
  report.gameplay.apex = await phone.evaluate(() => window.arcadeQA.state().game);
  await screenshot(phone, 'apex-cockpit-mobile');
  await phone.close();
  }

  const arcade = await openArcade(1120, 720);
  await enter(arcade, 'neon-pong');
  await arcade.locator('[data-m="2p"]').click();
  await arcade.keyboard.press('Escape');
  await arcade.locator('[data-a=resume]').click();
  const serve = await arcade.evaluate(() => window.arcadeQA.state().game);
  assert.equal(serve.state, 'serve');
  await arcade.evaluate(() => { Math.random = () => .5; });
  const rally = await arcade.evaluate(() => {
    const game = window.arcadeQA.poolQa();
    document.querySelector('[data-smash]').click();
    const trace = [];
    for (let i = 0; i < 600 && game.qa().state === 'playing'; i++) {
      game.update(.01);
      if (i % 25 === 0) trace.push(game.qa());
      if (game.qa().rally >= 2) break;
    }
    return { ...game.qa(), trace: trace.map(({ bounces, ball, rally }) => ({ bounces, ball, rally })) };
  });
  await screenshot(arcade, 'ping-pong-rally');
  report.gameplay.pingPong = rally;
  assert.ok(rally.rally >= 2, JSON.stringify(rally));
  await exit(arcade);

  await enter(arcade, 'neon-shuffleboard');
  const aims = ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft'];
  for (const [index, key] of aims.entries()) {
    await arcade.waitForFunction(() => {
      const game = window.arcadeQA.state().game;
      return game.ready && game.turn === 1;
    }, null, { timeout: 15_000 });
    await arcade.keyboard.down(key);
    await arcade.waitForFunction(direction => window.arcadeQA.state().game.player[0] * direction > .65,
      key === 'ArrowLeft' ? -1 : 1);
    await arcade.keyboard.up(key);
    await arcade.keyboard.press('Space');
    await arcade.waitForFunction(count => window.arcadeQA.state().game.shotsFired >= count, index * 2 + 1);
  }
  await arcade.waitForFunction(() => window.arcadeQA.state().game.level === 2, null, { timeout: 15_000 });
  const shuffle = await arcade.evaluate(() => window.arcadeQA.state().game);
  assert.equal(shuffle.shotsFired, 8);
  assert.ok(shuffle.score > 0 || shuffle.botScore > 0, JSON.stringify(shuffle));
  await screenshot(arcade, 'shuffleboard-frame-2');
  report.gameplay.shuffleboard = shuffle;
  }
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  const filename = process.env.ARCADE_QA_RHYTHM_ONLY ? 'rhythm-report.json'
    : process.env.ARCADE_QA_SHOWROOM_ONLY ? 'showroom-report.json'
    : process.env.ARCADE_QA_ART_ONLY ? (process.env.ARCADE_QA_ART_GAMES ? 'catalog-followup-report.json' : 'catalog-report.json')
    : process.env.ARCADE_QA_PINBALL_ONLY ? 'pinball-report.json'
    : process.env.ARCADE_QA_CONTROLS_ONLY ? 'controls-report.json'
    : process.env.ARCADE_QA_TABLES_ONLY ? 'tables-report.json' : 'report.json';
  await writeFile(resolve(evidence, filename), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  server.close();
}
