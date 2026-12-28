import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const evidence = resolve(root, process.env.ARCADE_QA_EVIDENCE || 'qa/luxury-production');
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
const fullGardenRun = process.env.ARCADE_QA_GARDEN_FULL;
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
      recordVideo: process.env.ARCADE_QA_RECORD ? { dir: resolve(evidence, 'recording'), size: { width: 640, height: 480 } } : undefined,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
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

  async function screenshot(page, name, frames = 2) {
    await page.evaluate(drawFrames => new Promise(ready => {
      window.arcadeQA.skipRender = false;
      const finish = count => requestAnimationFrame(() => {
        if (count > 1) return finish(count - 1);
        ready();
      });
      finish(drawFrames);
    }), frames);
    try {
      await page.screenshot({ path: resolve(evidence, name + '.png'), timeout: 60_000 });
    } finally {
      await page.evaluate(() => { window.arcadeQA.skipRender = true; });
    }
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

  async function verifySkeeAim(page, touch) {
    await enter(page, 'skee-roll-blitz');
    const selector = page.locator('[data-skee-target]');
    const roll = page.locator('[data-skee-roll]');
    const trials = [];
    const deliveries = [
      ['center', 0, 0, 38, 300], ['left', -65, 0, 55, 400], ['right', 65, 0, 55, 400],
      ['weak', 0, 0, 0, 0], ['bullseye', 0, 0, 61, 1000], ['wide', 95, 30, 55, 0],
      ['strong', 0, 0, 100, 0], ['center-repeat', 0, 0, 38, 300], ['wide-repeat', -95, -30, 55, 0],
      ...Array.from({ length: 6 }, () => ['second-round', 0, 0, 38, 300]),
    ];
    let expectedScore = 0;
    for (const [index, [side, target, release, power, points]] of deliveries.entries()) {
      await setSlider(selector, target);
      await setSlider(page.locator('[data-skee-release]'), release);
      await setSlider(page.locator('[data-skee-power]'), power);
      const realTime = process.env.ARCADE_QA_RECORD && index < 6;
      if (realTime) await page.evaluate(() => { window.arcadeQA.skipRender = false; });
      if (touch) await roll.tap();
      else await roll.click();
      await page.waitForFunction(shots => window.arcadeQA.state().game.shotsFired === shots, index + 1);
      if (realTime) await page.waitForFunction(() => window.arcadeQA.state().game.state === 'aim', null, { timeout: 30_000 });
      const trial = await page.evaluate(realtime => {
        window.arcadeQA.skipRender = true;
        const game = window.arcadeQA.poolQa();
        let lipX = null;
        for (let i = 0; i < 960 && !['aim', 'over'].includes(game.qa().state); i++) {
          game.update(1 / 120);
          const [x, , z] = game.qa().player;
          if (lipX === null && z < -3.15) lipX = x;
        }
        const { lastRelease, lastPocket, lastResult, score, shotsFired, level, lives } = game.qa();
        return { lastRelease, lastPocket, lastResult, lipX: realtime ? lastRelease.lipX : lipX, score, shotsFired, level, lives };
      }, realTime);
      assert.equal(trial.shotsFired, index + 1);
      assert.equal(trial.lastPocket?.points ?? 0, points, JSON.stringify({ side, ...trial }));
      expectedScore += points * (index >= 9 ? 2 : 1);
      assert.equal(trial.score, expectedScore);
      if (index === 8) assert.deepEqual([trial.level, trial.lives], [2, 6]);
      if (index === 14) assert.deepEqual([trial.level, trial.lives], [3, 6]);
      trials.push({ side, ...trial });
    }
    // The rewritten release curves less at launch; the lip and pocket checks below still prove direction.
    assert.ok(trials[1].lastRelease.velocity[0] < -.4, JSON.stringify(trials));
    assert.ok(trials[2].lastRelease.velocity[0] > .4, JSON.stringify(trials));
    assert.ok(trials[1].lipX < -.4 && trials[2].lipX > .4, JSON.stringify(trials));
    await screenshot(page, `skee-roll-directed-${touch ? 'phone' : 'desktop'}`, 6);
    await exit(page);
    return trials;
  }

  async function setSlider(slider, value) {
    await slider.evaluate((input, next) => {
      input.value = next;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, String(value));
  }

  async function verifySporeCampaign(page) {
    await enter(page, 'spore-runner');
    const runs = [];
    for (let level = 1; level <= 3; level++) {
      const run = await page.evaluate(() => {
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        game.camera.updateMatrixWorld();
        const initial = game.qa();
        const [width, height] = initial.mazeSize;
        const map = initial.mapSignature;
        const routes = [...map].map((tile, cell) => {
          if (tile === '0') return [];
          const x = cell % width, y = Math.floor(cell / width);
          return [
            [x, y - 1, 'ArrowUp'], [x, y + 1, 'ArrowDown'],
            [y === 5 ? (x + width - 1) % width : x - 1, y, 'ArrowLeft'],
            [y === 5 ? (x + 1) % width : x + 1, y, 'ArrowRight'],
          ].filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height && map[ny * width + nx] === '1')
            .map(([nx, ny, key]) => ({ cell: ny * width + nx, key }));
        });
        function nextInput(board) {
          const origin = board.cell[1] * width + board.cell[0];
          const rivals = board.rivals.filter(rival => !rival.eaten).map(rival => rival.cell);
          const proximity = new Map(rivals.map(cell => [cell, 0]));
          let edge = rivals;
          for (let distance = 1; distance < 4; distance++) {
            const nextEdge = [];
            for (const cell of edge) for (const option of routes[cell]) {
              if (proximity.has(option.cell)) continue;
              proximity.set(option.cell, distance);
              nextEdge.push(option.cell);
            }
            edge = nextEdge;
          }
          const queue = [{ cell: origin, cost: 0, first: null }];
          const distances = new Map([[origin, 0]]);
          while (queue.length) {
            queue.sort((a, b) => b.cost - a.cost);
            const current = queue.pop();
            if (current.cost !== distances.get(current.cell)) continue;
            if (current.first && board.pellets.some(pellet => pellet.cell === current.cell)) return current.first;
            for (const option of routes[current.cell]) {
              const proximityCost = board.power > .65 ? 0 : [210, 24, 6, 1][proximity.get(option.cell)] ?? 0;
              const cost = current.cost + 1 + proximityCost;
              if (cost >= (distances.get(option.cell) ?? Infinity)) continue;
              distances.set(option.cell, cost);
              queue.push({ cell: option.cell, cost, first: current.first || option.key });
            }
          }
          return null;
        }
        let steps = 0;
        for (; steps < 1400 && game.qa().state === 'playing'; steps++) {
          const board = game.qa();
          const code = nextInput(board);
          if (!code) break;
          window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
          for (let frame = 0; frame < 10; frame++) {
            game.update(1 / 120);
            input.endFrame();
            const next = game.qa();
            if (next.cell[0] !== board.cell[0] || next.cell[1] !== board.cell[1]) break;
          }
        }
        const end = game.qa();
        return { level: end.level, course: initial.course, map: initial.mapSignature, startingRivals: initial.rivals,
          startingPellets: initial.remaining, startingScore: initial.score, remaining: end.remaining,
          state: end.state, score: end.score, lives: end.lives, steps, corners: initial.boardCorners };
      });
      assert.equal(run.state, 'levelcomplete', JSON.stringify(run));
      assert.equal(run.level, level);
      assert.equal(run.remaining, 0);
      assert.ok(run.score - run.startingScore >= run.startingPellets * 10 + level * 250);
      assert.ok(run.corners.every(([x, y]) => Math.abs(x) < 1 && Math.abs(y) < 1), JSON.stringify(run.corners));
      if (runs.length) assert.equal(run.startingScore, runs.at(-1).score);
      runs.push(run);
      await screenshot(page, `spore-course-${level}-complete`);
      await page.locator('[data-next-lvl]').click();
      await page.waitForFunction(next => window.arcadeQA.state().game.level === next, level + 1);
      await screenshot(page, `spore-course-${level + 1}`);
    }
    assert.equal(new Set(runs.map(run => run.map)).size, runs.length);
    assert.equal(new Set(runs.map(run => JSON.stringify(run.startingRivals))).size, runs.length);
    await exit(page);
    return runs;
  }

  async function verifyResortCamera(page) {
    await page.evaluate(() => { window.arcadeQA.skipRender = false; });
    const snapshot = () => page.evaluate(() => {
      const { lobbyPosition, lobbyLook, cameraPosition, avatarVisible } = window.arcadeQA.state();
      return { lobbyPosition, lobbyLook, cameraPosition, avatarVisible };
    });
    const spawn = await snapshot();
    assert.ok(spawn.avatarVisible && spawn.lobbyLook.clearDistance > 1);
    const drag = async (start, end) => {
      await page.mouse.move(530, start);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(530, end, { steps: 8 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(350);
      return snapshot();
    };
    const low = await drag(180, 680);
    const high = await drag(680, 180);
    for (const sample of [low, high]) {
      assert.ok(sample.lobbyLook.pitch >= -.481 && sample.lobbyLook.pitch <= .056, JSON.stringify(sample));
      assert.ok(sample.cameraPosition[1] >= .9 && sample.cameraPosition[1] <= 3.66, JSON.stringify(sample));
    }
    assert.ok(Math.abs(low.lobbyLook.pitch - high.lobbyLook.pitch) > .35);
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => Math.abs(window.arcadeQA.state().lobbyLook.pitch + .18) < .02);
    await page.keyboard.down('KeyS');
    await page.waitForFunction(start => window.arcadeQA.state().lobbyPosition[2] > start + .95, spawn.lobbyPosition[2]);
    await page.keyboard.up('KeyS');
    const besideSeat = await snapshot();
    assert.ok(besideSeat.lobbyLook.clearDistance < spawn.lobbyLook.clearDistance - .4, JSON.stringify(besideSeat));
    await screenshot(page, 'resort-camera-collision');
    await page.locator('#cam-btn').click();
    await page.waitForFunction(() => {
      const { avatarVisible, cameraPosition } = window.arcadeQA.state();
      return !avatarVisible && Math.abs(cameraPosition[1] - 1.65) < .08;
    });
    await page.locator('#cam-btn').click();
    await enter(page, 'skee-roll-blitz');
    await exit(page);
    const returned = await snapshot();
    assert.ok(returned.cameraPosition.every(Number.isFinite));
    return { spawn, low, high, besideSeat, returned };
  }

  async function verifyTouchCamera(page) {
    const read = () => page.evaluate(() => {
      const { lobbyLook, cameraPosition, lobbyPosition, avatarVisible } = window.arcadeQA.state();
      return { lobbyLook, cameraPosition, lobbyPosition, avatarVisible };
    });
    const session = await page.context().newCDPSession(page);
    const zone = await page.locator('#look-zone').boundingBox();
    assert.ok(zone);
    const x = Math.round(zone.x + zone.width * .67);
    const ys = [.30, .70].map(fraction => Math.round(zone.y + zone.height * fraction));
    const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    const samples = [];
    try {
      for (const [start, end] of [ys, [...ys].reverse()]) {
        await touch('touchStart', { x, y: start });
        await touch('touchMove', { x, y: end });
        await touch('touchEnd');
        await page.waitForTimeout(350);
        samples.push(await read());
      }
      assert.ok(Math.abs(samples[0].lobbyLook.pitch - samples[1].lobbyLook.pitch) > .35, JSON.stringify(samples));
      for (const sample of samples) assert.ok(sample.cameraPosition[1] >= .9 && sample.cameraPosition[1] <= 3.66);
      const stick = await page.locator('#stick').boundingBox();
      assert.ok(stick);
      const original = (await read()).lobbyPosition;
      await touch('touchStart', { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 });
      await touch('touchMove', { x: stick.x + stick.width / 2, y: stick.y + stick.height * .15 });
      await page.waitForFunction(start => window.arcadeQA.state().lobbyPosition[2] < start - .5, original[2]);
      await touch('touchEnd');
      await page.locator('#cam-btn').tap();
      await page.waitForFunction(() => !window.arcadeQA.state().avatarVisible);
      const firstPerson = await read();
      assert.ok(Math.abs(firstPerson.cameraPosition[1] - 1.65) < .08);
      await page.locator('#cam-btn').tap();
      await screenshot(page, 'resort-camera-touch');
      return { samples, firstPerson, final: await read() };
    } finally {
      await touch('touchEnd').catch(() => {});
      await session.detach();
    }
  }

  async function saveVideo(page, name) {
    if (!process.env.ARCADE_QA_RECORD) return;
    const video = page.video();
    await page.context().close();
    await video.saveAs(resolve(evidence, name + '.webm'));
    await video.delete();
  }

  async function verifyGallery(page, touch) {
    await enter(page, 'target-gallery');
    const { width, height } = page.viewportSize();
    const shot = touch ? (x, y) => page.touchscreen.tap(x, y) : (x, y) => page.mouse.click(x, y);
    const state = () => page.evaluate(() => window.arcadeQA.state().game);
    await shot(width * .12, height * .19);
    await page.waitForFunction(() => window.arcadeQA.state().game.shotsFired === 1);
    assert.equal(await page.locator('.gallery-shot-status').textContent(), 'Miss');
    assert.equal((await state()).score, 0);
    const goal = touch ? 8 : 16;
    let hits = 0, attempts = 1, score = 0;
    while (hits < goal && attempts < goal + 14) {
      await page.waitForFunction(() => !!window.arcadeQA.state().game.targets[0]);
      const before = await state();
      const [x, y] = before.targets[0].screen;
      await shot(width * (1 + x) / 2, height * (1 - y) / 2);
      await page.waitForFunction(expected => window.arcadeQA.state().game.shotsFired === expected, ++attempts);
      const result = await state();
      if (result.lastShot.points > 0) {
        assert.equal(result.lastShot.points, (result.lastShot.gold ? 400 : 150) * before.level);
        score += result.lastShot.points;
        hits++;
      }
      assert.equal(result.score, score);
    }
    assert.equal(hits, goal);
    const expectedProfile = touch ? 'crosser' : 'lift';
    await page.waitForFunction(profile => window.arcadeQA.state().game.targets.some(target => target.profile === profile), expectedProfile);
    const game = await state();
    assert.equal(game.shotsFired, attempts);
    assert.equal(game.level, touch ? 2 : 3);
    await screenshot(page, `laser-gallery-${touch ? 'phone' : 'desktop'}`, 6);
    await exit(page);
    return { shots: game.shotsFired, hits, score: game.score, wave: game.level, expectedProfile, lastShot: game.lastShot };
  }

  async function verifyMazeTurn(page, touch) {
    await enter(page, 'spore-runner');
    const sample = () => page.evaluate(() => window.arcadeQA.state().game);
    const game = await sample();
    const W = 15;
    const moves = { up: [0,-1], down: [0,1], left: [-1,0], right: [1,0] };
    const key = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
    const open = (x, y) => game.mapSignature[y * W + x] === '1';
    let route;
    for (const [first, [dx, dy]] of Object.entries(moves)) {
      const [x, y] = game.cell;
      if (!open(x + dx, y + dy) || !open(x + 2 * dx, y + 2 * dy)) continue;
      for (const [next, [nx, ny]] of Object.entries(moves)) {
        if (dx * nx + dy * ny || open(x + dx + nx, y + dy + ny) || !open(x + 2 * dx + nx, y + 2 * dy + ny)) continue;
        route = { first, next, before: [x + dx, y + dy] };
        break;
      }
      if (route) break;
    }
    assert.ok(route, 'Find a corner where an early turn is temporarily blocked.');
    const atCell = ([x, y]) => page.waitForFunction(([x, y]) => {
      const cell = window.arcadeQA.state().game.cell;
      return cell[0] === x && cell[1] === y;
    }, [x, y]);
    if (touch) {
      const stick = await page.locator('#stick').boundingBox();
      const center = [stick.x + stick.width / 2, stick.y + stick.height / 2];
      const client = await page.context().newCDPSession(page);
      const touchAt = (type, x, y) => client.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
      });
      const steer = name => touchAt('touchMove', center[0] + moves[name][0] * 32, center[1] + moves[name][1] * 32);
      await touchAt('touchStart', ...center);
      await steer(route.first);
      await atCell(route.before);
      await steer(route.next);
      await page.waitForFunction(direction => window.arcadeQA.state().game.direction === direction, route.next);
      await touchAt('touchEnd');
    } else {
      await page.keyboard.down(key[route.first]);
      await atCell(route.before);
      await page.keyboard.down(key[route.next]);
      await page.keyboard.up(key[route.first]);
      await page.waitForFunction(direction => window.arcadeQA.state().game.direction === direction, route.next);
      await page.keyboard.up(key[route.next]);
    }
    const finished = await sample();
    // Two pellets past the corner proves the buffered turn carried on; course layouts vary.
    assert.ok(finished.score >= 20, JSON.stringify(finished));
    await screenshot(page, `spore-buffered-turn-${touch ? 'phone' : 'desktop'}`, 6);
    await exit(page);
    return { ...route, resultingCell: finished.cell, score: finished.score };
  }

  async function verifyMallet(page) {
    await page.evaluate(() => {
      window.arcadeQA.originalRandom = Math.random;
      Math.random = () => .55;
    });
    await enter(page, 'whack-a-bot');
    await page.waitForFunction(() => window.arcadeQA.state().game.activeBots > 0);
    const aim = async offset => page.evaluate(async x => {
      const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
      const point = new Vector3(x, 0, 0).project(window.arcadeQA.poolQa().camera);
      return [innerWidth * (1 + point.x) / 2, innerHeight * (1 - point.y) / 2];
    }, offset);
    await page.mouse.click(...await aim(1.03));
    await page.waitForFunction(() => window.arcadeQA.state().game.lastSwing === 'miss');
    assert.equal(await page.evaluate(() => window.arcadeQA.state().game.score), 0);
    await page.waitForFunction(() => window.arcadeQA.state().game.swingReady);
    await page.mouse.click(...await aim(0));
    await page.waitForFunction(() => window.arcadeQA.state().game.score === 100);
    const impact = await page.evaluate(() => window.arcadeQA.state().game);
    assert.equal(impact.holes, 9);
    assert.equal(impact.whacks, 1);
    assert.equal(impact.shotsFired, 2);
    assert.equal(impact.lastSwing, 'std');
    await screenshot(page, 'whack-grand-mallet', 6);
    await page.waitForFunction(() => window.arcadeQA.state().game.retracting === 0);
    await exit(page);
    await page.evaluate(() => {
      Math.random = window.arcadeQA.originalRandom;
      delete window.arcadeQA.originalRandom;
    });
    return { holes: impact.holes, score: impact.score, oneHit: impact.whacks === 1 };
  }

  const pinballOnly = process.env.ARCADE_QA_PINBALL_ONLY;
  const gardenOnly = process.env.ARCADE_QA_GARDEN_ONLY;
  const avatarOnly = process.env.ARCADE_QA_AVATAR_ONLY;
  const skeeAimOnly = process.env.ARCADE_QA_SKEE_AIM_ONLY;
  const arcadeInputOnly = process.env.ARCADE_QA_ARCADE_INPUT_ONLY;
  const sportsAvatarOnly = process.env.ARCADE_QA_SPORTS_AVATAR_ONLY;
  const bowlingOnly = process.env.ARCADE_QA_BOWLING_ONLY;
  const rhythmOnly = process.env.ARCADE_QA_RHYTHM_ONLY;
  const showroomOnly = process.env.ARCADE_QA_SHOWROOM_ONLY;
  const artSelection = process.env.ARCADE_QA_ART_GAMES?.split(',').map(id => id.trim());
  const artOnly = process.env.ARCADE_QA_ART_ONLY;
  if (bowlingOnly && process.env.ARCADE_QA_BOWLING_REPRO) {
    const desktop = await openArcade(1280, 800);
    await enter(desktop, 'neon-bowling');
    const finishDelivery = () => desktop.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      for (let frame = 0; frame < 180; frame++) {
        game.update(.04);
        input.endFrame();
      }
      return game.qa();
    });
    const actions = [];
    for (let i = 0; i < 2; i++) {
      const before = await desktop.evaluate(() => window.arcadeQA.state().game.shotsFired);
      await desktop.keyboard.down('Space');
      await desktop.waitForTimeout(120);
      await desktop.keyboard.up('Space');
      await desktop.waitForFunction(count => window.arcadeQA.state().game.shotsFired === count + 1, before);
      const result = await finishDelivery();
      actions.push({ before, released: result.shotsFired, rolls: result.rolls, mode: result.mode });
      if (result.shotsFired > before + 1) break;
    }
    assert.ok(actions.some(action => action.released > action.before + 1), JSON.stringify(actions));
    report.gameplay.bowlingReproduction = actions;
    await screenshot(desktop, 'bowling-hosted-extra-release');
  } else if (bowlingOnly) {
    const results = [];
    for (const mobile of [false, true]) {
      const page = await openArcade(mobile ? 390 : 1280, mobile ? 844 : 800, mobile);
      await enter(page, 'neon-bowling');
      const state = () => page.evaluate(() => window.arcadeQA.state().game);
      const advance = () => page.evaluate(() => {
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        for (let frame = 0; frame < 182; frame++) {
          game.update(.04);
          input.endFrame();
        }
        return game.qa();
      });
      const deliveries = [];
      const skillShots = [
        { release: 12, angle: 0, power: 90, kind: 'pocket' },
        { release: 52, angle: 0, power: 82, kind: 'partial' },
        { release: -16, angle: 0, power: 90, kind: 'spare' },
        { release: 92, angle: 14, power: 100, kind: 'gutter' },
        { release: 0, angle: 0, power: 0, kind: 'weak' },
        { release: 72, angle: 0, power: 82, kind: 'hook', spin: -2 },
        { release: 92, angle: 14, power: 100, kind: 'gutter' },
        { release: 72, angle: 0, power: 82, kind: 'straight', spin: 0 },
      ];
      const outcomes = [];
      assert.equal((await state()).mode, 'solo');
      for (let shot = 1; shot <= 21; shot++) {
        const before = await state();
        const trial = skillShots[shot - 1] || (before.currentFrame === 9 ? skillShots[before.rollInFrame] : null);
        const realTime = process.env.ARCADE_QA_RECORD && shot <= 6;
        if (realTime) await page.evaluate(() => { window.arcadeQA.skipRender = false; });
        if (trial) {
          for (const key of ['release', 'angle', 'power']) await setSlider(page.locator(`[data-bowl="${key}"]`), trial[key]);
          if (trial.kind === 'hook' || trial.kind === 'straight') {
            const control = page.locator(`[data-act="s${trial.kind === 'hook' ? '-' : '+'}"]`);
            for (let i = 0; i < 2; i++) await (mobile ? control.tap() : control.click());
          }
          const bowl = page.locator('[data-bowl-release]');
          await (mobile ? bowl.tap() : bowl.click());
        } else if (mobile) await page.locator('#btn-a').tap();
        else if (shot % 2) {
          await page.keyboard.down('Space');
          await page.waitForTimeout(100);
          await page.keyboard.up('Space');
        } else {
          const { x, y, width, height } = await page.locator('#gl').boundingBox();
          await page.mouse.click(x + width * .52, y + height * .43);
        }
        await page.waitForFunction(n => {
          const game = window.arcadeQA.state().game;
          return game.playerDeliveries === n && game.rolling;
        }, shot);
        if (shot === 1) {
          if (mobile) await page.locator('#btn-a').tap();
          else await page.keyboard.down('Space');
          assert.equal((await state()).rolling, true);
          await screenshot(page, mobile ? 'bowling-single-touch-delivery' : 'bowling-single-desktop-delivery');
        }
        if (realTime) {
          await page.evaluate(() => { window.arcadeQA.skipRender = false; });
          await page.waitForFunction(() => {
            const game = window.arcadeQA.state().game;
            return !game.rolling && game.pinsetterTimer <= 0;
          }, null, { timeout: 35_000 });
          await page.evaluate(() => { window.arcadeQA.skipRender = true; });
        }
        const settled = realTime ? await state() : await advance();
        if (shot === 1 && !mobile) {
          await page.keyboard.up('Space');
          assert.equal((await advance()).playerDeliveries, 1);
        }
        assert.equal(settled.playerDeliveries, shot);
        assert.equal(settled.opponentDeliveries, 0);
        assert.equal(settled.rolls.length, shot);
        deliveries.push(settled.rolls.at(-1));
        if (trial) {
          const result = settled.lastDelivery;
          assert.equal(result.knocked, deliveries.at(-1));
          assert.equal(result.standing - result.knocked, result.remaining.length);
          outcomes.push({ kind: trial.kind, ...result });
          if (trial.kind === 'pocket') assert.equal(result.knocked, 10);
          if (trial.kind === 'partial') assert.ok(result.knocked > 0 && result.knocked < 10);
          if (trial.kind === 'spare') {
            assert.equal(result.standing, outcomes[1].remaining.length);
            assert.equal(result.knocked, result.standing);
          }
          if (trial.kind === 'gutter' || trial.kind === 'weak') {
            assert.equal(result.knocked, 0);
            assert.equal(result.gutter, trial.kind === 'gutter');
          }
          if (trial.kind === 'hook' || trial.kind === 'straight') {
            assert.equal(result.spin, trial.spin);
            assert.equal(result.standing, 10);
            if (trial.kind === 'straight') assert.notEqual(result.knocked, outcomes.find(item => item.kind === 'hook').knocked);
          }
        }
        if (settled.over) {
          assert.equal(settled.currentFrame, 10);
          let index = 0, score = 0;
          for (let frame = 0; frame < 9; frame++) {
            const [first, second, third] = deliveries.slice(index, index + 3);
            assert.ok(first >= 0 && first <= 10 && second >= 0 && second <= 10);
            if (first === 10) { score += first + second + third; index++; }
            else {
              assert.ok(first + second <= 10);
              score += first + second + (first + second === 10 ? third : 0);
              index += 2;
            }
          }
          assert.deepEqual(deliveries.slice(index), [10, outcomes[1].knocked, outcomes[2].knocked]);
          assert.equal(outcomes[1].knocked + outcomes[2].knocked, 10);
          score += deliveries.slice(index).reduce((total, pins) => total + pins, 0);
          assert.equal(settled.pinfall, score);
          await screenshot(page, mobile ? 'bowling-complete-mobile' : 'bowling-complete-desktop');
          results.push({ mobile, deliveries, outcomes, score, frame: settled.currentFrame, playerDeliveries: settled.playerDeliveries });
          break;
        }
      }
      await saveVideo(page, `bowling-${mobile ? 'phone' : 'desktop'}`);
      if (!page.isClosed()) await page.close();
    }
    assert.equal(results.length, 2);
    report.gameplay.bowling = results;
  } else if (process.env.ARCADE_QA_APEX_GARAGE_ONLY) {
    const layouts = [];
    for (const [width, height] of [[844, 390], [390, 844]]) {
      const phone = await openArcade(width, height, true);
      await enter(phone, 'apex-gp');
      await phone.waitForFunction(() => window.arcadeQA.state().game.previewLoaded);
      const buttons = await phone.locator('[data-start]').evaluateAll(nodes => nodes.map(button => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return { label: button.textContent, x, y, width, height,
          hits: document.elementFromPoint(x + width / 2, y + height / 2) === button };
      }));
      assert.equal(buttons.length, 3);
      assert.ok(buttons.every(button => button.hits && button.height >= 44 && button.y + button.height < height), JSON.stringify(buttons));
      await screenshot(phone, `garage-${width}x${height}`);
      layouts.push({ width, height, buttons });
      await exit(phone);
    }
    report.gameplay.apexGarage = layouts;
  } else if (process.env.ARCADE_QA_APEX_ONLY) {
    const desktop = await openArcade(1280, 820);
    await enter(desktop, 'apex-gp');
    const vehicleBalance = {};
    for (let selection = 0; selection < 8; selection++) {
      await desktop.locator(`[data-veh="${selection}"]`).click();
      await desktop.waitForFunction(() => window.arcadeQA.state().game.previewLoaded);
      if (process.env.ARCADE_QA_APEX_ART) {
        const vehicle = await desktop.evaluate(() => window.arcadeQA.state().game.vehicle);
        await screenshot(desktop, `apex-garage-${vehicle}`, 5);
      }
      const sample = await desktop.evaluate(() => {
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        const drive = (action, frames) => {
          input.press(action);
          for (let tick = 0; tick < frames; tick++) {
            game.update(1 / 60);
            input.endFrame();
          }
          input.release(action);
          return game.qa().speed;
        };
        input.clear();
        try {
          game.qaStartRace('timetrial');
          const launch = drive('up', 60);
          const braking = launch - drive('down', 20);
          return { id: game.qa().vehicle, launch, braking };
        } finally {
          input.clear();
          game.start();
        }
      });
      vehicleBalance[sample.id] = sample;
    }
    assert.equal(Object.keys(vehicleBalance).length, 8);
    assert.equal(Object.values(vehicleBalance).sort((a, b) => b.launch - a.launch)[0].id, 'hellfire');
    assert.equal(Object.values(vehicleBalance).sort((a, b) => b.braking - a.braking)[0].id, 'formula');
    report.gameplay.apexVehicleBalance = vehicleBalance;
    await desktop.locator('[data-veh="0"]').click();
    await desktop.locator('[data-start=timetrial]').click();
    await desktop.waitForFunction(() => {
      const state = window.arcadeQA.state().game;
      return state.state === 'racing' && state.rigLoaded;
    });
    await screenshot(desktop, 'apex-grand-chase');
    assert.ok(await desktop.evaluate(() => !!window.arcadeQA.poolQa().scene.getObjectByName('Apex start straight facilities')));
    const driveRace = () => desktop.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      const track = game.qaTrack();
      const lapTimes = [];
      let fastest = 0;
      let state = game.qa();
      const axis = (action, enabled) => enabled ? input.press(action) : input.release(action);
      input.clear();
      try {
        for (let tick = 0; tick < 14_000 && state.state === 'racing'; tick++) {
          const [x, , z] = state.player;
          const [aimX, aimZ] = track[(state.sampleIndex + 6) % track.length];
          const heading = Math.atan2(x - aimX, z - aimZ) - state.heading;
          const turn = Math.atan2(Math.sin(heading), Math.cos(heading));
          axis('left', turn > .095);
          axis('right', turn < -.095);
          axis('up', state.speed < (Math.abs(turn) > .24 ? 9 : 15));
          game.update(1 / 60);
          input.endFrame();
          const next = game.qa();
          if (next.level > state.level) lapTimes.push(next.elapsed);
          fastest = Math.max(fastest, next.speed);
          state = next;
        }
      } finally {
        input.clear();
      }
      return { state, lapTimes, fastest };
    });
    const race = await driveRace();
    assert.equal(race.state.state, 'over', JSON.stringify(race));
    assert.equal(race.state.finishPlace, 1);
    assert.equal(race.lapTimes.length, race.state.lives);
    assert.ok(race.state.bestLap > 0 && race.fastest > 10);
    await desktop.locator('[data-a=ok]').click();
    await screenshot(desktop, 'apex-grand-finish');
    report.gameplay.apexTimeTrial = race;
    await desktop.locator('[data-a=exit]').click();
    await desktop.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
    await enter(desktop, 'apex-gp');
    await desktop.locator('[data-circ="3"]').click();
    await desktop.locator('[data-start=championship]').click();
    const championship = [];
    let points = 0;
    for (const [round, circuit] of ['harbor', 'canyon', 'speedway', 'alpine'].entries()) {
      await desktop.waitForFunction(() => window.arcadeQA.state().game.state === 'racing');
      const before = await desktop.evaluate(() => window.arcadeQA.state().game);
      assert.equal(before.circuit, circuit);
      assert.equal(before.champRound, round);
      if (process.env.ARCADE_QA_APEX_ART) await screenshot(desktop, `apex-circuit-${circuit}`);
      const finish = await driveRace();
      const earned = finish.state.champPoints - points;
      assert.ok([10, 20, 30, 40].includes(earned), JSON.stringify(finish));
      points = finish.state.champPoints;
      assert.equal(finish.state.state, round === 3 ? 'over' : 'boarding');
      championship.push({ circuit, place: 5 - earned / 10, points });
    }
    report.gameplay.apexChampionship = championship;
    await desktop.locator('[data-a=ok]').click();
    await screenshot(desktop, 'apex-grand-championship-finish');
    await desktop.locator('[data-a=again]').click();
    await desktop.waitForFunction(() => {
      const state = window.arcadeQA.state().game;
      return state.state === 'racing' && state.circuit === 'harbor' && state.champRound === 0 && state.champPoints === 0;
    });
    await desktop.close();
    const phone = await openArcade(844, 390, true);
    await enter(phone, 'apex-gp');
    await phone.waitForFunction(() => window.arcadeQA.state().game.previewLoaded);
    const startButtons = await phone.locator('[data-start]').evaluateAll(buttons => buttons.map(button => {
      const { top, bottom, height } = button.getBoundingClientRect();
      return { top, bottom, height };
    }));
    assert.equal(startButtons.length, 3);
    assert.ok(startButtons.every(({ top, bottom, height }) => top > 96 && bottom < 390 && height >= 44), JSON.stringify(startButtons));
    if (process.env.ARCADE_QA_APEX_ART) await screenshot(phone, 'apex-garage-landscape');
    await phone.locator('[data-start=timetrial]').tap();
    await phone.waitForFunction(() => window.arcadeQA.state().game.state === 'racing');
    const throttle = await phone.locator('#btn-a').boundingBox();
    assert.ok(throttle);
    const session = await phone.context().newCDPSession(phone);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: throttle.x + throttle.width / 2, y: throttle.y + throttle.height / 2 }],
    });
    try {
      await phone.waitForFunction(() => window.arcadeQA.state().game.speed >= 5);
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
    }
    await phone.locator('[data-cam]').tap();
    await phone.waitForFunction(() => window.arcadeQA.state().game.camMode === 'cockpit');
    const bar = await phone.locator('#apex-race-bar').boundingBox();
    const controls = await phone.locator('#gh-help').boundingBox();
    assert.ok(bar.x + bar.width < controls.x && bar.y + bar.height < 117, JSON.stringify({ bar, controls }));
    await screenshot(phone, 'apex-grand-mobile-cockpit');
    report.gameplay.apexMobile = { acceleratedByTouch: true, camera: 'cockpit' };
    await phone.close();
  } else if (gardenOnly) {
    const phone = await openArcade(320, 568, true);
    const tap = action => phone.locator(`#doom-ui-root [data-act=${action}]:visible`).tap();
    const gameState = () => phone.evaluate(() => window.arcadeQA.state().game);
    await enter(phone, 'garden-of-doom');
    await tap('open-map');
    assert.equal(await phone.locator('.doom-modal [data-lv]:enabled').count(), 1);
    await tap('close-modal');
    await tap('start-camp');
    await tap('open-map');
    await tap('close-modal');
    assert.equal((await gameState()).state, 'mission-intro');
    await tap('begin-mission');
    await tap('map');
    assert.equal((await gameState()).state, 'paused');
    await tap('close-modal');
    assert.equal((await gameState()).state, 'playing');
    async function checkBoard() {
      const obstructed = await phone.evaluate(async () => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        const { camera } = window.arcadeQA.poolQa();
        const blocked = [];
        for (let lane = 0; lane < 5; lane++) for (let col = 0; col < 9; col++) {
          const point = new Vector3(-4.6 + col * 1.24, .03, -2.48 + lane * 1.24).project(camera);
          const x = (point.x + 1) * innerWidth / 2, y = (1 - point.y) * innerHeight / 2;
          const target = document.elementFromPoint(x, y);
          if (target?.id !== 'gl') blocked.push({ col, lane, x: Math.round(x), y: Math.round(y), target: target?.id || target?.className });
        }
        return blocked;
      });
      assert.deepEqual(obstructed, []);
    }
    await checkBoard();
    await phone.locator('[data-card="1"]').tap();
    const tapBoard = async (col, lane) => {
      const [x, y] = await phone.evaluate(async ([c, r]) => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        const game = window.arcadeQA.poolQa();
        const point = new Vector3(-4.6 + c * 1.24, .03, -2.48 + r * 1.24).project(game.camera);
        const x = (point.x + 1) * innerWidth / 2;
        const y = (1 - point.y) * innerHeight / 2;
        if (document.elementFromPoint(x, y)?.id !== 'gl') throw new Error(`Tile ${c},${r} obstructed at ${x},${y}`);
        return [x, y];
      }, [col, lane]);
      await phone.touchscreen.tap(x, y);
    };
    await tapBoard(2, 4);
    await phone.waitForFunction(() => window.arcadeQA.state().game.plants === 1);
    await phone.waitForFunction(() => document.querySelector('[data-card="1"] .doom-card-cd').style.height === '0%', null, { timeout: 10_000 });
    assert.equal((await gameState()).plants, 1);
    await screenshot(phone, 'garden-campaign-portrait');
    await phone.setViewportSize({ width: 568, height: 320 });
    await phone.waitForFunction(() => window.arcadeQA.poolQa().camera.aspect > 1);
    await checkBoard();
    await tapBoard(2, 0);
    await phone.waitForFunction(() => window.arcadeQA.state().game.plants === 2);
    await screenshot(phone, 'garden-campaign-landscape');

    // Advance the regular mission flow with settled-wave fixtures. Takeover
    // still requires real projectiles to clear its remaining objective.
    const victories = [];
    report.gameplay.garden = { victories, settledWaveFixtures: !fullGardenRun, touch: ['portrait', 'landscape'] };
    for (let level = 1; level <= 30; level++) {
      const initial = await gameState();
      assert.equal(initial.level, level);
      assert.equal(initial.state, 'playing');
      if (level > 1) {
        assert.equal(initial.score, victories.at(-1).score);
        assert.notDeepEqual(initial.layout, victories.at(-1).layout);
      }
      const result = fullGardenRun ? await phone.evaluate(async mission => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        const qa = window.arcadeQA;
        const game = qa.poolQa();
        const point = new Vector3();
        const pointer = qa.input.pointer;
        const rescue = game.qa().mission === 'rescue';
        const stampede = game.qa().mission === 'stampede';
        const originalRandom = Math.random;
        // Steer ordinary spawns into known lanes while retaining enemy AI,
        // reinforcements, projectile collisions, resources and boss logic.
        const stableLane = rescue ? .21 : stampede ? .67 : .04;
        const rallyLane = Math.floor(stableLane * 5);
        Math.random = () => stableLane;
        const openingSeen = game.qaBoard().enemies.map(enemy => enemy.lane);
        const step = () => {
          game.update(.05);
          qa.input.endFrame();
          if (openingSeen.length >= 5) return;
          const { spawnedCount } = game.qa();
          if (spawnedCount === openingSeen.length + 1) openingSeen.push(game.qaBoard().enemies.at(-1).lane);
        };
        const click = (x, y, z) => {
          point.set(x, y, z).project(game.camera);
          pointer.ndcX = point.x;
          pointer.ndcY = point.y;
          pointer.clicked = true;
          step();
        };
        const tile = (col, lane) => click(-4.6 + col * 1.24, .035, -2.48 + lane * 1.24);
        const plant = (id, col, lane, board) => {
          const card = board.seeds.findIndex(item => item.id === id && item.ready && item.cost <= game.qa().sun);
          if (card < 0) return false;
          document.querySelector(`#doom-ui-root [data-card="${card}"]`).click();
          tile(col, lane);
          return true;
        };
        try {
          for (let tick = 0; tick < 6_800 && game.qa().state === 'playing'; tick++) {
            step();
            if (tick % 8) continue;
            for (let collected = 0; collected < 12; collected++) {
              const { orbs } = game.qaBoard();
              if (!orbs.length) break;
              click(...orbs[0]);
              if (game.qaBoard().orbs.length >= orbs.length) break;
            }
            if (game.qa().state !== 'playing') break;
            const board = game.qaBoard();
            const { enemies, blocked, plants, defended } = board;
            const open = (col, lane) => ![...plants, ...blocked].some(cell => cell.col === col && cell.lane === lane);
            const lanes = defended.map((mower, lane) => {
              const threats = enemies.filter(e => e.lane === lane).sort((a, b) => a.x - b.x);
              const lineup = plants.filter(p => p.lane === lane && p.seed !== 'savage_sun');
              const foremost = threats[0]?.x ?? 7;
              const strength = lineup.reduce((sum, p) => sum + p.tier, 0);
              const protectedLane = rescue && (lane === 1 || lane === 3);
              const urgency = Math.max(0, 6 - foremost) * 3 + threats.length * 2 + (mower ? 0 : 3)
                + (threats.some(e => e.boss) ? 14 : 0) + (protectedLane ? threats.length ? 12 : 4 : 0)
                + (lane === rallyLane && foremost > .5 && strength < 4 ? (stampede ? 30 : 11) : 0)
                - strength * 7;
              return { lane, foremost, lineup, urgency };
            }).sort((a, b) => b.urgency - a.urgency);
            const income = plants.filter(p => p.seed === 'savage_sun');
            const budget = game.qa().sun;
            const defendedRally = lanes.find(({ lane }) => lane === rallyLane).lineup.length > 0;
            if (income.length < 5 && (income.length < 1 || (!stampede || defendedRally) &&
                (lanes[0].foremost > 2.5 || lanes[0].lineup.length >= 2))) {
              const farm = lanes.slice().reverse().find(({ lane }) => open(0, lane) || open(1, lane));
              if (farm && plant('savage_sun', open(0, farm.lane) ? 0 : 1, farm.lane, board)) continue;
            }
            if (tick > 360 && enemies.some(e => e.x < -.5) && enemies.length >= 7 && budget >= 250) {
              document.querySelector('#doom-ui-root [data-act=special]').click();
            }
            for (const { lane, foremost, lineup } of lanes) {
              if (mission === 30 && lane !== rallyLane && !enemies.some(e => e.lane === lane)) continue;
              const columns = mission === 30 ? [1, 2, 3, 0, 4, 5, 6, 7] : [1, 2, 3, 0, 4];
              const candidate = columns.find(col => open(col, lane) && -4.6 + col * 1.24 < foremost - .6);
              const crowd = enemies.filter(e => e.lane === lane && e.x < 5.7).length;
              const fireTile = [4, 5, 6, 7, 8].find(col => open(col, lane));
              if (crowd >= 7 && fireTile !== undefined && foremost < -2 && plant('jalapeno', fireTile, lane, board)) break;
              if (candidate === undefined) continue;
              if (!lineup.length && plant('cactus', candidate, lane, board)) break;
              if (crowd >= 5 && !lineup.some(p => p.seed === 'pumpkin') && plant('pumpkin', candidate, lane, board)) break;
              const upgrade = lineup.find(p => p.seed === 'cactus' && p.tier < 3 && budget >= p.tier * 75
                && -4.6 + p.col * 1.24 < foremost - .2);
              if (upgrade) { tile(upgrade.col, lane); break; }
              if (lineup.length >= 1 && foremost > -1 && !lineup.some(p => p.seed === 'frost') && plant('frost', candidate, lane, board)) break;
              if (lineup.length < (mission === 30 ? 5 : 3) && plant('cactus', candidate, lane, board)) break;
            }
          }
          return { ...game.qa(), openingSeen, ...(game.qa().state !== 'complete' ? { board: game.qaBoard() } : {}) };
        } finally {
          Math.random = originalRandom;
        }
      }, level) : await phone.evaluate(() => {
        const qa = window.arcadeQA;
        const game = qa.poolQa();
        game.qaCompleteWave();
        game.update(.05);
        if (game.qa().mission !== 'takeover') return game.qa();
        if (game.qa().state !== 'playing') throw new Error('Takeover cleared with outposts standing');
        const step = () => { game.update(.05); qa.input.endFrame(); };
        const act = key => { qa.input.tap(key); step(); };
        // Buy one cactus behind each occupied lane. Gather sun from the
        // first seed when the starting supply cannot fund the whole row.
        for (let i = 0; i < 9; i++) act('left');
        for (let i = 0; i < 5; i++) act('up');
        act('fire');
        for (let i = 0; i < 950; i++) step();
        act('alt');
        act('right');
        for (let lane = 0; lane < 5; lane++) {
          const plants = game.qa().plants;
          act('fire');
          if (game.qa().plants === plants) act('fire');
          for (let i = 0; i < 260 && game.qa().state === 'playing'; i++) step();
          act('down');
        }
        return game.qa();
      });
      assert.equal(result.state, 'complete', JSON.stringify(result));
      if (fullGardenRun) assert.deepEqual(result.openingSeen.slice(0, 5), result.openingLanes);
      victories.push({ level, world: result.world, mission: result.mission, score: result.score,
        layout: initial.layout, opening: result.openingSeen });
      if (level === 6) await screenshot(phone, 'garden-takeover-victory');
      if (level === 30) {
        await phone.getByRole('heading', { name: 'CAMPAIGN COMPLETE!' }).waitFor();
        await tap('open-map');
        assert.equal(await phone.locator('.doom-modal [data-lv]:enabled').count(), 30);
        await screenshot(phone, 'garden-campaign-map-complete');
        await tap('close-modal');
        await phone.getByRole('heading', { name: 'CAMPAIGN COMPLETE!' }).waitFor();
      } else {
        await tap('next-mission');
        await tap('begin-mission');
      }
    }
    const save = await phone.evaluate(() => JSON.parse(localStorage.getItem('retroarcade3d_doom_v2')));
    assert.equal(save.unlocked, 30);
    assert.equal(Object.keys(save.stars).length, 30);
    await phone.reload();
    await phone.locator('#boot-start:not([disabled])').evaluate(button => { window.arcadeQA.skipRender = true; button.click(); });
    await phone.waitForFunction(() => window.arcadeQA.state().mode === 'lobby');
    await enter(phone, 'garden-of-doom');
    await phone.getByRole('button', { name: /REPLAY FINALE/ }).waitFor();
    report.gameplay.garden.savedStars = save.stars;
    report.gameplay.garden.reloaded = true;
  } else if (arcadeInputOnly) {
    const desktop = await openArcade(1280, 800);
    report.gameplay.galleryDesktop = await verifyGallery(desktop, false);
    report.gameplay.mazeDesktop = await verifyMazeTurn(desktop, false);
    report.gameplay.mallet = await verifyMallet(desktop);
    await desktop.close();
    const phone = await openArcade(390, 844, true);
    report.gameplay.galleryPhone = await verifyGallery(phone, true);
    report.gameplay.mazePhone = await verifyMazeTurn(phone, true);
    await phone.close();
  } else if (process.env.ARCADE_QA_RESORT_CAMERA) {
    const desktop = await openArcade(1280, 800);
    report.gameplay.resortCamera = await verifyResortCamera(desktop);
    const phone = await openArcade(390, 844, true);
    report.gameplay.resortTouchCamera = await verifyTouchCamera(phone);
  } else if (process.env.ARCADE_QA_SPORE_CAMPAIGN) {
    const phone = await openArcade(390, 844, true);
    report.gameplay.sporeCampaign = await verifySporeCampaign(phone);
  } else if (skeeAimOnly) {
    const desktop = await openArcade(1280, 800);
    report.gameplay.skeeAimDesktop = await verifySkeeAim(desktop, false);
    await saveVideo(desktop, 'skee-roll-desktop');
    await desktop.close();
    const phone = await openArcade(390, 844, true);
    report.gameplay.skeeAimPhone = await verifySkeeAim(phone, true);
    await saveVideo(phone, 'skee-roll-phone');
    await phone.close();
  } else if (avatarOnly) {
    const desktop = await openArcade(1280, 800);
    const phone = await openArcade(390, 844, true);
    const profiles = [];
    for (const gender of ['female', 'male']) {
      await desktop.locator('#avatar-btn').click();
      await desktop.locator(`[data-av=gender] [data-v=${gender}]`).click();
      await desktop.locator('[data-av=outfit] [data-v=smart]').click();
      await desktop.locator(`#av-preview[data-avatar=${gender}][data-outfit=smart]`).waitFor();
      await desktop.locator('[data-av=outfit] [data-v=jacket]').click();
      await desktop.locator(`#av-preview[data-avatar=${gender}][data-outfit=jacket]`).waitFor();
      await desktop.locator('#av-pose-seg [data-pose=Walking]').click();
      await desktop.waitForTimeout(450);
      await desktop.locator('#av-preview').screenshot({ path: resolve(evidence, `avatar-${gender}-walking.png`) });
      await desktop.locator('#av-pose-seg [data-pose=Idle]').click();
      await desktop.locator('[data-view=face]').click();
      await desktop.waitForTimeout(300);
      await desktop.locator('#av-preview').screenshot({ path: resolve(evidence, `avatar-${gender}-anatomy.png`) });

      await phone.locator('#menu-btn').tap();
      await phone.locator('[data-a=avatar]').tap();
      await phone.locator(`[data-av=gender] [data-v=${gender}]`).tap();
      await phone.locator(`#av-preview[data-avatar=${gender}]`).waitFor();
      await phone.locator('[data-view=body]').tap();
      await phone.locator('#av-preview').scrollIntoViewIfNeeded();
      await phone.screenshot({ path: resolve(evidence, `avatar-${gender}-phone.png`) });
      await phone.locator('[data-a=save-play]').tap();
      await phone.waitForFunction(() => window.arcadeQA.state().modelReady && window.arcadeQA.state().mode === 'lobby');

      await desktop.locator('#modal-box [data-a=save-play]').click();
      await enter(desktop, 'neon-pool');
      await desktop.locator('[data-m=practice]').click();
      const participant = () => {
        const game = window.arcadeQA.poolQa();
        const figure = game.scene.getObjectByName('Billiards participant');
        return figure?.visible && !!figure.getObjectByName('Body') && !!figure.getObjectByName('avatar-head-acc');
      };
      await desktop.waitForFunction(participant);
      const avatar = await desktop.evaluate(async currentGender => {
        const figure = window.arcadeQA.poolQa().scene.getObjectByName('Billiards participant');
        const fitted = new Set();
        figure.traverse(node => {
          if (node.userData.avatarPart && node.isSkinnedMesh && node.geometry.getAttribute('skinWeight')) fitted.add(node.userData.avatarPart);
        });
        const { avatarArm, loadCustomAvatar, poseAvatarFingers } = await import('/arcade/js/lobby/avatar.js');
        const { root, animator } = await loadCustomAvatar({ gender: currentGender, outfit: 'jacket' });
        animator.mixer.setTime(1.0);
        const blink = ['Body', 'Lashes'].map(name => {
          const mesh = root.getObjectByName(name);
          return mesh?.morphTargetInfluences[mesh.morphTargetDictionary.Blink];
        });
        const eyeMeshes = [];
        root.traverse(node => { const name = node.name.replace(/_\d+$/, ''); if (node.isMesh && node.visible && ['Eyes', 'Brows', 'Lashes'].includes(name) && !eyeMeshes.includes(name)) eyeMeshes.push(name); });
        const fingers = ['Left', 'Right'].map(side => {
          const arm = avatarArm(root, side);
          const complete = arm.digits.every(digit => digit.every(({ bone }) => bone?.isBone));
          if (!complete) return false;
          poseAvatarFingers(arm, [0, 0, 0, 0, 0]);
          const index = arm.digits[1][2].bone;
          const middle = arm.digits[2][2].bone;
          const indexOpen = index.getWorldPosition(index.position.clone());
          const middleOpen = middle.getWorldPosition(middle.position.clone());
          poseAvatarFingers(arm, [0, .75, 0, 0, 0]);
          return index.getWorldPosition(index.position.clone()).distanceTo(indexOpen) > .01
            && middle.getWorldPosition(middle.position.clone()).distanceTo(middleOpen) < .00001;
        });
        const body = root.getObjectByName('Body');
        const covered = body.geometry.index.count < body.geometry.getAttribute('position').count * 6 * .9;
        animator.mixer.setTime(0);
        const rests = ['Left', 'Right'].map(side => root.getObjectByName(side + 'Eye').quaternion.clone());
        animator.mixer.setTime(1.9);
        const gaze = ['Left', 'Right'].map((side, i) => {
          const pivot = root.getObjectByName(side + 'Eye');
          return rests[i].clone().invert().multiply(pivot.quaternion).toArray().map(v => Number(v.toFixed(4)));
        });
        return { parts: [...fitted].sort(), fittedHair: !!figure.getObjectByName('Hair'), blink, eyeMeshes: eyeMeshes.sort(), gaze, fingers, covered };
      }, gender);
      assert.deepEqual(avatar.parts, ['Hair', 'Outfit']);
      assert.deepEqual(avatar.fingers, [true, true], `${gender} finger chains must curl independently`);
      assert.ok(avatar.covered, `${gender} body must hide skin under the outfit`);
      assert.ok(avatar.fittedHair);
      assert.ok(avatar.blink.every(influence => influence > .95), JSON.stringify(avatar.blink));
      assert.deepEqual(avatar.eyeMeshes, ['Brows', 'Eyes', 'Lashes']);
      assert.deepEqual(avatar.gaze[0], avatar.gaze[1]);
      assert.ok(Math.hypot(...avatar.gaze[0].slice(0, 3)) > .01, `${gender} gaze did not move`);
      const hands = await desktop.evaluate(async () => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        const { avatarBone } = await import('/arcade/js/lobby/avatar.js');
        const game = window.arcadeQA.poolQa();
        const figure = game.scene.getObjectByName('Billiards participant');
        const cue = game.scene.getObjectByName('Pool cue');
        return [['LeftHand', 'Palm.L'], ['RightHand', 'Palm.R']].map(names => {
          const hand = avatarBone(figure, ...names);
          return cue.worldToLocal(hand.getWorldPosition(new Vector3())).toArray().map(value => Number(value.toFixed(3)));
        });
      });
      assert.ok(hands.every(([x, y]) => Math.hypot(x, y) < .25), JSON.stringify(hands));
      assert.ok(hands[0][2] < hands[1][2], JSON.stringify(hands));
      await screenshot(desktop, `pool-${gender}-cue-stance`, 8);
      await desktop.evaluate(async () => {
        const { Vector3, PerspectiveCamera, WebGLRenderer } = await import('/arcade/vendor/three/build/three.module.js');
        const game = window.arcadeQA.poolQa();
        const figure = game.scene.getObjectByName('Billiards participant');
        const head = figure.getObjectByName('Head').getWorldPosition(new Vector3());
        const canvas = document.createElement('canvas');
        canvas.id = 'qa-equipment-closeup';
        canvas.style.cssText = 'position:fixed;inset:0;z-index:100;pointer-events:none';
        document.body.append(canvas);
        const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
        renderer.setSize(900, 600);
        const camera = new PerspectiveCamera(34, 1.5, .05, 20);
        camera.position.copy(head).add(new Vector3(1.14, .36, -1.48));
        camera.lookAt(head.clone().add(new Vector3(.03, -.24, -.25)));
        renderer.render(game.scene, camera);
        renderer.dispose();
      });
      await desktop.locator('#qa-equipment-closeup').screenshot({ path: resolve(evidence, `pool-${gender}-equipment-closeup.png`) });
      await desktop.locator('#qa-equipment-closeup').evaluate(canvas => canvas.remove());
      await desktop.keyboard.press('Space');
      await desktop.waitForFunction(() => window.arcadeQA.state().game.shotsFired === 1);
      await exit(desktop);
      await enter(desktop, 'neon-bowling');
      await desktop.waitForFunction(() => !!window.arcadeQA.poolQa().scene.getObjectByName('Bowling participant'));
      const delivery = await desktop.evaluate(async () => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        const { avatarBone } = await import('/arcade/js/lobby/avatar.js');
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        const hand = avatarBone(game.scene.getObjectByName('Bowling participant'), 'RightHand', 'MiddleHand.R');
        const ball = game.scene.getObjectByName('Bowling ball');
        input.press('fire');
        for (let i = 0; i < 20; i++) { game.update(.016); input.endFrame(); }
        const holdDistance = ball.getWorldPosition(new Vector3()).distanceTo(hand.getWorldPosition(new Vector3()));
        const held = game.qa().shotsFired;
        input.release('fire');
        for (let i = 0; i < 8; i++) { game.update(.016); input.endFrame(); }
        return { holdDistance, held, released: game.qa().shotsFired };
      });
      assert.ok(delivery.holdDistance <= .23, JSON.stringify(delivery));
      assert.equal(delivery.held, 0);
      assert.equal(delivery.released, 1);
      await screenshot(desktop, `bowling-${gender}-delivery`);
      await exit(desktop);
      await enter(desktop, 'grand-slam-tennis');
      const gripDistance = await desktop.evaluate(async () => {
        const { Vector3 } = await import('/arcade/vendor/three/build/three.module.js');
        return new Promise((resolve, reject) => {
          const deadline = performance.now() + 6000;
          const locate = () => {
            const players = window.arcadeQA.poolQa().scene.children.filter(object => object.userData.figure);
            if (players.length < 2 && performance.now() < deadline) return requestAnimationFrame(locate);
            if (players.length < 2) return reject(new Error('Tennis avatars did not load'));
            resolve(players.map(({ userData: { grip, arm } }) =>
              grip.getWorldPosition(new Vector3()).distanceTo(arm.getWorldPosition(new Vector3()))));
          };
          requestAnimationFrame(locate);
        });
      });
      assert.ok(gripDistance.every(distance => distance < .2), JSON.stringify(gripDistance));
      await exit(desktop);
      await enter(desktop, 'skee-roll-blitz');
      await desktop.waitForFunction(() => !!window.arcadeQA.poolQa().scene.getObjectByName('Skee-Roll participant'));
      const capture = async (afterRoll = false) => desktop.evaluate(rolled => {
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        if (!rolled) input.tap('fire');
        for (let i = 0; i < (rolled ? 700 : 9); i++) {
          game.update(1 / 120);
          input.endFrame();
          if (rolled && game.qa().score > 0) break;
        }
        const { score, shotsFired, lives, player } = game.qa();
        return { score, shotsFired, ballsRemaining: lives, ball: player };
      }, afterRoll);
      assert.equal((await capture()).shotsFired, 1);
      await screenshot(desktop, `skee-roll-${gender}-delivery`);
      const skeeRoll = await capture(true);
      assert.equal(skeeRoll.shotsFired, 1);
      assert.equal(skeeRoll.ballsRemaining, 8);
      assert.equal(skeeRoll.score, 300);
      const round = await desktop.evaluate(() => {
        const { poolQa, input } = window.arcadeQA;
        const game = poolQa();
        for (let roll = 1; roll < 9; roll++) {
          const before = game.qa().score;
          input.tap('fire');
          for (let frame = 0; frame < 700 && game.qa().score === before; frame++) {
            game.update(1 / 120);
            input.endFrame();
          }
        }
        const { level, lives, score, shotsFired } = game.qa();
        return { level, lives, score, shotsFired };
      });
      assert.deepEqual(round, { level: 2, lives: 6, score: 2700, shotsFired: 9 });
      await exit(desktop);
      profiles.push({ gender, avatar, cueLocalHands: hands, poolShots: 1, bowling: delivery, tennisGripDistances: gripDistance, skeeRoll, skeeRollRound: round });
    }
    report.gameplay.avatarProfiles = profiles;
    report.gameplay.skeeAimDesktop = await verifySkeeAim(desktop, false);
    report.gameplay.skeeAimPhone = await verifySkeeAim(phone, true);
    report.gameplay.galleryDesktop = await verifyGallery(desktop, false);
    report.gameplay.galleryPhone = await verifyGallery(phone, true);
    report.gameplay.mazeDesktop = await verifyMazeTurn(desktop, false);
    report.gameplay.mazePhone = await verifyMazeTurn(phone, true);
    report.gameplay.mallet = await verifyMallet(desktop);
    await desktop.close();
    await phone.close();
  } else if (rhythmOnly) {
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
  // The stage opens on song and difficulty setup; START PERFORMANCE begins the chart.
  await phone.locator('[data-rb=start]').click({ force: true });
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
  // The stage opens on song and difficulty setup; START PERFORMANCE begins the chart.
  await desktop.locator('[data-rb=start]').click({ force: true });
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
    const mobilePinball = phone;
    await enter(mobilePinball, 'cosmic-pinball');
    await mobilePinball.locator('#btn-a').tap();
    await mobilePinball.waitForFunction(() => window.arcadeQA.state().game.shotsFired === 1);
    const touchSession = await mobilePinball.context().newCDPSession(mobilePinball);
    const left = { x: 98, y: 450, id: 1 }, right = { x: 292, y: 450, id: 2 };
    const sendTouch = (type, touchPoints) => touchSession.send('Input.dispatchTouchEvent', { type, touchPoints });
    try {
      await sendTouch('touchStart', [left]);
      await mobilePinball.waitForFunction(() => {
        const [l, r] = window.arcadeQA.state().game.flippers;
        return l > .18 && r > .28;
      });
      await sendTouch('touchEnd', []);
      await sendTouch('touchStart', [left, right]);
      await mobilePinball.waitForFunction(() => {
        const [l, r] = window.arcadeQA.state().game.flippers;
        return l > .18 && r < -.18;
      });
      report.gameplay.pinballTouch = await mobilePinball.evaluate(() => window.arcadeQA.state().game);
      await screenshot(mobilePinball, 'pinball-two-finger-flippers');
      await sendTouch('touchEnd', []);
      await mobilePinball.waitForFunction(() => {
        const [l, r] = window.arcadeQA.state().game.flippers;
        return l < -.28 && r > .28;
      });
    } finally {
      await sendTouch('touchEnd', []).catch(() => {});
      await touchSession.detach();
    }
    await exit(mobilePinball);

    if (!pinballOnly) {
    await enter(phone, 'rhythm-beatdown');
  // The stage opens on song and difficulty setup; START PERFORMANCE begins the chart.
  await phone.locator('[data-rb=start]').click({ force: true });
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
  if (!process.env.ARCADE_QA_TABLES_ONLY && !sportsAvatarOnly) {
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
  // The stage opens on song and difficulty setup; START PERFORMANCE begins the chart.
  await phone.locator('[data-rb=start]').click({ force: true });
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
  // The beginner chart has ten lives, so end the run here and check the results screen.
  await phone.evaluate(() => { window.arcadeQA.finish(); }); // resolves only after a results choice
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
  const hasPlayer = name => arcade.waitForFunction(name =>
    window.arcadeQA.poolQa().scene.getObjectByName(name)?.visible, name);
  await enter(arcade, 'neon-pong');
  await arcade.locator('[data-m="2p"]').click();
  if (sportsAvatarOnly) await hasPlayer('Ping Pong player');
  await arcade.keyboard.press('Escape');
  await arcade.locator('[data-a=resume]').click();
  const serve = await arcade.evaluate(() => window.arcadeQA.state().game);
  assert.equal(serve.state, 'serve');
  await arcade.evaluate(() => { Math.random = () => .5; });
  const rally = await arcade.evaluate(() => {
    const game = window.arcadeQA.poolQa();
    document.querySelector('[data-smash]').click();
    const trace = [];
    // The serve now has a visible toss before the ball is in play.
    for (let i = 0; i < 900 && ['serve', 'playing'].includes(game.qa().state); i++) {
      game.update(.01);
      if (i % 25 === 0) trace.push(game.qa());
      if (game.qa().rally >= 2) break;
    }
    return { ...game.qa(), trace: trace.map(({ bounces, ball, rally }) => ({ bounces, ball, rally })) };
  });
  await screenshot(arcade, sportsAvatarOnly ? 'ping-pong-avatar-rally' : 'ping-pong-rally');
  report.gameplay.pingPong = rally;
  assert.ok(rally.rally >= 2, JSON.stringify(rally));
  await exit(arcade);

  await enter(arcade, 'neon-shuffleboard');
  if (sportsAvatarOnly) {
    await hasPlayer('Shuffleboard player');
    await screenshot(arcade, 'shuffleboard-avatar-address');
  }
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
  await screenshot(arcade, sportsAvatarOnly ? 'shuffleboard-avatar-frame-two' : 'shuffleboard-frame-2');
  report.gameplay.shuffleboard = shuffle;
  if (sportsAvatarOnly) {
    await exit(arcade);
    await enter(arcade, 'neon-air-hockey');
    await arcade.locator('[data-mode=practice]').click();
    await hasPlayer('Air Hockey player');
    await screenshot(arcade, 'air-hockey-avatar-mallet', 5);
    const rally = await arcade.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      document.querySelector('[data-menu="1"]').click();
      const random = Math.random;
      try {
        Math.random = () => .5;
        document.querySelector('[data-mode=practice]').click();
      } finally {
        Math.random = random;
      }
      const initial = game.qa();
      input.tap('fire');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
      try {
        for (let frame = 0; frame < 50; frame++) {
          game.update(.016);
          input.endFrame();
          if (game.qa().puckSpeed >= 3.4) break;
        }
      } finally {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
      }
      return { initial, played: game.qa() };
    });
    assert.equal(rally.played.shotsFired - rally.initial.shotsFired, 2);
    assert.ok(rally.played.puckSpeed >= 3.4 && rally.played.puckSpeed > rally.initial.puckSpeed, JSON.stringify(rally));
    report.gameplay.airHockey = rally.played;
    await exit(arcade);
    await enter(arcade, 'royal-greens-golf');
    await hasPlayer('Royal Greens golfer');
    await screenshot(arcade, 'golf-avatar-address');
    const golfStroke = () => arcade.evaluate(() => {
      const { poolQa, input } = window.arcadeQA;
      const game = poolQa();
      input.press('fire');
      for (let frame = 0; frame < 31; frame++) { game.update(.016); input.endFrame(); }
      const before = game.qa();
      input.release('fire');
      for (let frame = 0; frame < 8; frame++) { game.update(.016); input.endFrame(); }
      return { before, played: game.qa() };
    });
    const stroke = await golfStroke();
    assert.equal(stroke.before.shotsFired, 0);
    assert.equal(stroke.played.shotsFired, 1);
    assert.equal(stroke.played.moving, true);
    await screenshot(arcade, 'golf-avatar-swing');
    await arcade.locator('[data-rg="mode:mini"]').click();
    const putt = await golfStroke();
    assert.equal(putt.played.club, 'PUTTER');
    assert.equal(putt.played.shotsFired, 1);
    assert.equal(putt.played.moving, true);
    await screenshot(arcade, 'golf-avatar-putt');
    report.gameplay.golf = { drive: stroke.played, putt: putt.played };
    await exit(arcade);
    await arcade.close();
  }
  }
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  const filename = process.env.ARCADE_QA_GARDEN_ONLY ? (fullGardenRun ? 'garden-combat-report.json' : 'garden-campaign-report.json')
    : process.env.ARCADE_QA_APEX_ONLY ? 'apex-grand-race-report.json'
    : process.env.ARCADE_QA_APEX_GARAGE_ONLY ? 'apex-garage-report.json'
    : process.env.ARCADE_QA_AVATAR_ONLY ? 'avatar-participation-report.json'
    : process.env.ARCADE_QA_SKEE_AIM_ONLY ? 'skee-aim-report.json'
    : process.env.ARCADE_QA_SPORE_CAMPAIGN ? 'spore-campaign-report.json'
    : process.env.ARCADE_QA_RESORT_CAMERA ? 'resort-camera-report.json'
    : process.env.ARCADE_QA_ARCADE_INPUT_ONLY ? 'arcade-input-report.json'
    : process.env.ARCADE_QA_BOWLING_ONLY ? (process.env.ARCADE_QA_BOWLING_REPRO ? 'bowling-hosted-reproduction.json' : 'bowling-input-report.json')
    : process.env.ARCADE_QA_SPORTS_AVATAR_ONLY ? 'sports-participation-report.json'
    : process.env.ARCADE_QA_RHYTHM_ONLY ? 'rhythm-report.json'
    : process.env.ARCADE_QA_SHOWROOM_ONLY ? 'showroom-report.json'
    : process.env.ARCADE_QA_ART_ONLY ? (process.env.ARCADE_QA_ART_GAMES ? 'catalog-followup-report.json' : 'catalog-report.json')
    : process.env.ARCADE_QA_PINBALL_ONLY ? 'pinball-report.json'
    : process.env.ARCADE_QA_CONTROLS_ONLY ? 'controls-report.json'
    : process.env.ARCADE_QA_TABLES_ONLY ? 'tables-report.json' : 'report.json';
  await writeFile(resolve(evidence, filename), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  server.close();
}
