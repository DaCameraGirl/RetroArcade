import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree, pbr } from '../core/assets.js';

import { Save } from '../core/save.js';
import { avatarBone, loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const POINTS = ['0', '15', '30', '40'];

function tennisCourtTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#144234';
    g.fillRect(0, 0, w, h);
    // Blue inner court
    g.fillStyle = '#326f99';
    g.fillRect(w * 0.14, h * 0.08, w * 0.72, h * 0.84);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 8;
    // Doubles & singles lines
    g.strokeRect(w * 0.14, h * 0.08, w * 0.72, h * 0.84);
    g.strokeRect(w * 0.21, h * 0.08, w * 0.58, h * 0.84);
    // Service lines & center line
    g.beginPath();
    g.moveTo(w * 0.21, h * 0.28); g.lineTo(w * 0.79, h * 0.28);
    g.moveTo(w * 0.21, h * 0.72); g.lineTo(w * 0.79, h * 0.72);
    g.moveTo(w * 0.5, h * 0.28); g.lineTo(w * 0.5, h * 0.72);
    g.moveTo(w * 0.5, h * 0.08); g.lineTo(w * 0.5, h * 0.11);
    g.moveTo(w * 0.5, h * 0.89); g.lineTo(w * 0.5, h * 0.92);
    g.stroke();
  });
}

function buildTennisPlayer(config, racketColor, isDisposed) {
  const player = new THREE.Group();
  const racket = new THREE.Group();
  racket.position.set(.38, 1.0, -.21);
  player.add(racket);
  player.userData.arm = racket;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.027, .031, .29, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b3730, roughness: .86 }));
  grip.rotation.x = Math.PI / 2; grip.position.z = -.12; racket.add(grip);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .023, .24, 12),
    new THREE.MeshStandardMaterial({ color: racketColor, metalness: .55, roughness: .36 }));
  shaft.rotation.x = Math.PI / 2; shaft.position.z = -.34; racket.add(shaft);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(.196, .019, 10, 36), shaft.material);
  hoop.scale.y = 1.20; hoop.rotation.x = Math.PI / 2; hoop.position.z = -.65; racket.add(hoop);
  const lines = [];
  for (let i = -5; i <= 5; i++) {
    const t = i / 6;
    const edge = Math.sqrt(1 - t * t);
    lines.push(t * .18, 0, -.65 - edge * .216, t * .18, 0, -.65 + edge * .216,
      -edge * .18, 0, -.65 + t * .216, edge * .18, 0, -.65 + t * .216);
  }
  const strings = new THREE.BufferGeometry();
  strings.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  racket.add(new THREE.LineSegments(strings, new THREE.LineBasicMaterial({ color: 0xe1ceb2 })));
  loadCustomAvatar(config).then(avatar => {
    if (isDisposed()) return;
    avatar.root.rotation.y = Math.PI;
    player.add(avatar.root);
    player.userData.figure = avatar;
    player.userData.grip = avatarBone(avatar.root, 'RightHand', 'MiddleHand.R');
  }).catch(error => console.warn('Tennis player unavailable', error));
  return player;
}

const gripPosition = new THREE.Vector3();
function updateAthlete(player, dt, running, swing) {
  const { figure, grip, arm } = player.userData;
  if (figure) {
    figure.animator.play(swing > 0 ? 'Punch' : running ? 'Running' : 'Idle', { fade: .09, once: swing > 0 });
    figure.animator.update(dt);
    if (grip) arm.position.copy(player.worldToLocal(grip.getWorldPosition(gripPosition)));
  }
  arm.rotation.x = -Math.sin(swing * Math.PI) * 1.4;
}

function buildCourtSurround(scene) {
  const stone = pbr('plaster', { color: 0xae9c83, repeat: 2, roughness: .88, normalScale: .4 });
  const timber = pbr('wood', { color: 0x71523a, repeat: 2, roughness: .63 });
  const metal = pbr('brushed', { color: 0x626b60, metal: true, roughness: .58 });
  const glazing = new THREE.MeshStandardMaterial({ color: 0x849ca2, metalness: .24, roughness: .24 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x464e48, roughness: .92 });
  const add = (geometry, material, x, y, z) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    scene.add(object);
    return object;
  };
  const floor = add(new THREE.PlaneGeometry(46, 59), stone, 0, -.026, 0);
  floor.rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(33, .28, 1.4), timber, 0, 6.45, -16);
  add(new THREE.BoxGeometry(33, .20, 1.4), stone, 0, .11, -16);
  add(new THREE.BoxGeometry(33, 2.1, .52), stone, 0, 1.05, -16.3);
  const windowPane = new THREE.BoxGeometry(3.72, 4.22, .1);
  const mullion = new THREE.BoxGeometry(.19, 5.48, .39);
  for (let i = -4; i <= 4; i++) {
    const x = i * 3.9;
    add(windowPane, glazing, x, 4.26, -16.14);
    add(mullion, timber, x - 1.95, 3.7, -15.98);
  }
  add(mullion, timber, 17.55, 3.7, -15.98);
  add(new THREE.BoxGeometry(35, .12, .32), metal, 0, 4.45, -16);
  const banner = canvasTexture(768, 160, (g, w, h) => {
    g.fillStyle = '#283e37';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#bda981';
    g.lineWidth = 3;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f1e7d4';
    g.font = '45px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('GRAND SLAM TENNIS', w / 2, h / 2);
  });
  add(new THREE.PlaneGeometry(6.2, 1.3), new THREE.MeshStandardMaterial({ map: banner }), 0, 3.4, -15.86);
  const seatSlat = new THREE.BoxGeometry(.72, .08, .58);
  const seatBack = new THREE.BoxGeometry(.10, .47, .58);
  const seats = new THREE.InstancedMesh(seatSlat, timber, 90);
  const backs = new THREE.InstancedMesh(seatBack, pad, 90);
  const matrix = new THREE.Matrix4();
  let index = 0;
  for (const sign of [-1, 1]) {
    for (let tier = 0; tier < 3; tier++) {
      const x = sign * (9.3 + tier * 1.14);
      const riser = .22 + tier * .36;
      add(new THREE.BoxGeometry(1.12, riser, 24), stone, x, riser * .5, 0);
      for (let row = -7; row <= 7; row++) {
        const z = row * 1.47;
        seats.setMatrixAt(index, matrix.makeTranslation(x, riser + .43, z));
        backs.setMatrixAt(index, matrix.makeTranslation(x + sign * .35, riser + .66, z));
        index++;
      }
    }
    for (const z of [-10, -5, 5, 10]) {
      add(new THREE.CylinderGeometry(.035, .035, 1.12, 10), metal, sign * 8.55, .58, z);
    }
    add(new THREE.CylinderGeometry(.043, .043, 21, 12), metal, sign * 8.55, 1.14, 0).rotation.x = Math.PI / 2;
  }
  scene.add(seats, backs);
  for (const x of [-6.28, -5.73]) {
    add(new THREE.CylinderGeometry(.029, .029, 2.25, 10), metal, x, 1.10, -.37);
    add(new THREE.CylinderGeometry(.029, .029, 1.69, 10), metal, x, .77, .18).rotation.x = -.42;
  }
  for (let i = 1; i < 6; i++) {
    add(new THREE.BoxGeometry(.58, .045, .16), timber, -6, i * .26, .50 - i * .115);
  }
  add(new THREE.BoxGeometry(.66, .10, .62), timber, -6, 1.65, -.22);
  add(new THREE.BoxGeometry(.66, .46, .10), pad, -6, 1.90, -.55);
  for (const x of [-5.52, 5.52]) {
    add(new THREE.CylinderGeometry(.07, .087, 1.04, 16), metal, x, .52, 0);
  }
}

export function createGrandSlamTennis(ctx) {
  const id = 'grand-slam-tennis';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5b6971');
  scene.fog = new THREE.Fog('#5b6971', 24, 65);
  scene.add(new THREE.HemisphereLight(0xf8f1df, 0x56594e, 1.8));
  const sun = new THREE.DirectionalLight(0xfffbeb, 2.1);
  sun.position.set(8, 18, 10);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 6.8, 17.4);
  camera.lookAt(0, 0.6, .35);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);

  // Court surface
  const courtW = 14, courtL = 24;
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(courtW, courtL),
    new THREE.MeshStandardMaterial({ map: tennisCourtTexture(), roughness: 0.62 })
  );
  court.rotation.x = -Math.PI / 2;
  scene.add(court);

  buildCourtSurround(scene);

  // Net
  const weave = [];
  for (let i = 0; i <= 108; i++) {
    const x = i / 10 - 5.4;
    weave.push(x, .05, 0, x, .91, 0);
  }
  for (let i = 0; i < 12; i++) {
    const y = .05 + i * .075;
    weave.push(-5.4, y, 0, 5.4, y, 0);
  }
  const netGeometry = new THREE.BufferGeometry();
  netGeometry.setAttribute('position', new THREE.Float32BufferAttribute(weave, 3));
  const net = new THREE.LineSegments(netGeometry, new THREE.LineBasicMaterial({ color: 0xada498, transparent: true, opacity: .74 }));
  scene.add(net);
  const netTape = new THREE.Mesh(new THREE.BoxGeometry(10.85, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  netTape.position.set(0, 0.92, 0);
  scene.add(netTape);

  // Players
  let disposed = false;
  const playerMesh = buildTennisPlayer(Save.settings.avatar, 0x315e78, () => disposed);
  const aiMesh = buildTennisPlayer({ gender: 'male', clothingColor: '#a9473b', shoesColor: '#f4f4f6' }, 0x8e483b, () => disposed);
  aiMesh.rotation.y = Math.PI;
  scene.add(playerMesh);
  scene.add(aiMesh);

  // Ball & shadow
  const BALL_R = 0.11;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd4ff2a, emissive: 0x3a4d00, roughness: 0.4 })
  );
  scene.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  // UI Overlay
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#fff';
  ui.innerHTML = `
    <div class="game-top-bar" style="position:fixed;top:56px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);pointer-events:auto;background:rgba(10,18,34,.9);padding:6px 10px;border-radius:12px;border:1px solid rgba(255,228,72,.45);align-items:center;font-size:12px">
      <button data-gt="mode:match" style="background:#ffe448;color:#0f172a;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:800;cursor:pointer">FULL MATCH</button>
      <button data-gt="mode:practice" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">PRACTICE</button>
      <span style="opacity:.4">|</span>
      <button data-gt="diff" style="background:#0f172a;color:#39ff9a;border:1px solid #39ff9a;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">AI: EASY</button>
    </div>
    <div id="gt-callout" style="position:fixed;top:116px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:24px;font-weight:900;color:#ffe448;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .2s"></div>
    <div id="gt-tut" class="game-tut-bar" style="position:fixed;bottom:84px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;background:rgba(10,18,34,.9);border:1px solid #ffe448;border-radius:10px;padding:8px 14px;font-size:13px">
      Move: <b>WASD / Arrows</b> · Serve / Forehand: <b>Space / Click</b> · Lob: <b>X</b>
    </div>
  `;
  document.body.appendChild(ui);

  let mode = 'match', difficulty = 'easy';
  let score = 0, shotsFired = 0, pPts = 0, aPts = 0, pGames = 0, aGames = 0, pSets = 0, aSets = 0, rally = 0;
  const setScores = [];
  let serving = true, server = 'player', inPlay = false, bounceCount = 0, lastHitter = 'player';
  let calloutTimer = 0, pSwing = 0, aSwing = 0, netPulse = 0, tiePoints = 0, tieStartServer = 'player';
  let matchComplete = false, matchWon = false;
  const pPos = new THREE.Vector3(0, 0, 9.2);
  const aPos = new THREE.Vector3(0, 0, -9.2);
  const ballPos = new THREE.Vector3(0, 1.2, 8.6);
  const ballVel = new THREE.Vector3();

  function setCallout(text, color = '#ffe448') {
    const el = ui.querySelector('#gt-callout');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    calloutTimer = 1.4;
  }

  function formatTennisScore() {
    if (mode === 'match' && pGames === 6 && aGames === 6) return `TIEBREAK ${pPts}-${aPts}`;
    if (pPts >= 3 && aPts >= 3) {
      if (pPts === aPts) return 'DEUCE';
      return pPts > aPts ? 'AD IN' : 'AD OUT';
    }
    return `${POINTS[pPts]} - ${POINTS[aPts]}`;
  }

  function resetPoint() {
    inPlay = false;
    serving = true;
    bounceCount = 0;
    rally = 0;
    pPos.set(server === 'player' ? 1.2 : 0, 0, 9.2);
    aPos.set(server === 'ai' ? -1.2 : 0, 0, -9.2);
    ballPos.set(pPos.x, 1.3, pPos.z - 0.5);
    ballVel.set(0, 0, 0);
    if (server === 'ai' && mode === 'match') {
      setTimeout(() => {
        if (!inPlay && serving && server === 'ai') serveBall('ai');
      }, 650);
    }
  }

  function startSession() {
    score = 0; shotsFired = 0; pPts = 0; aPts = 0; pGames = 0; aGames = 0; pSets = 0; aSets = 0;
    tiePoints = 0; tieStartServer = 'player'; matchComplete = false; matchWon = false;
    setScores.length = 0;
    server = 'player';
    resetPoint();
    ui.querySelectorAll('[data-gt^="mode:"]').forEach(b => {
      const m = b.dataset.gt.split(':')[1];
      b.style.background = m === mode ? '#ffe448' : '#1e293b';
      b.style.color = m === mode ? '#0f172a' : '#fff';
    });
    const dBtn = ui.querySelector('[data-gt="diff"]');
    if (dBtn) dBtn.textContent = `AI: ${difficulty.toUpperCase()}`;
  }

  ui.addEventListener('click', e => {
    const btn = e.target.closest('[data-gt]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.gt;
    if (act.startsWith('mode:')) {
      mode = act.split(':')[1];
      startSession();
    } else if (act === 'diff') {
      difficulty = difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy';
      startSession();
    }
    Audio.sfx('select');
  });

  function serveBall(who) {
    serving = false;
    inPlay = true;
    bounceCount = 0;
    lastHitter = who;
    const tut = ui.querySelector('#gt-tut');
    if (tut) tut.style.display = 'none';
    if (who === 'player') {
      shotsFired++;
      pSwing = 1;
      ballPos.set(pPos.x, 1.9, pPos.z - 0.5);
      ballVel.set(-pPos.x * 0.45 + Input.axis().x * 2.2, 3.6, -15.5);
      setCallout('SERVE!', '#39ff9a');
    } else {
      aSwing = 1;
      ballPos.set(aPos.x, 1.9, aPos.z + 0.5);
      const spd = difficulty === 'easy' ? 12.5 : difficulty === 'medium' ? 14.5 : 16.5;
      ballVel.set(-aPos.x * 0.4, 3.8, spd);
    }
    Audio.sfx('hit');
  }

  function awardPoint(winner) {
    inPlay = false;
    if (winner === 'player') {
      pPts++;
      score += 150 + rally * 25;
      Audio.sfx('cheer');
      setCallout('POINT PLAYER!', '#39ff9a');
      fx.burst(ballPos.clone(), 0x39ff9a, 18);
    } else {
      aPts++;
      Audio.sfx('lose');
      setCallout('POINT OPPONENT', '#ff4fd8');
    }

    if (mode === 'match') {
      const tiebreak = pGames === 6 && aGames === 6;
      if (tiebreak) {
        tiePoints++;
        if (pPts >= 7 && pPts - aPts >= 2) {
          finishSet('player', true);
          return;
        }
        if (aPts >= 7 && aPts - pPts >= 2) {
          finishSet('ai', true);
          return;
        }
        const serveChanges = Math.floor((tiePoints + 1) / 2);
        server = serveChanges % 2 ? (tieStartServer === 'player' ? 'ai' : 'player') : tieStartServer;
      } else if (pPts >= 4 && pPts - aPts >= 2) {
        pGames++;
        pPts = 0; aPts = 0;
        score += 400;
        server = server === 'player' ? 'ai' : 'player';
        setCallout('GAME PLAYER!', '#ffe448');
        if (pGames >= 6 && pGames - aGames >= 2) {
          finishSet('player');
          return;
        }
        if (pGames === 6 && aGames === 6) { tieStartServer = server; tiePoints = 0; }
      } else if (aPts >= 4 && aPts - pPts >= 2) {
        aGames++;
        pPts = 0; aPts = 0;
        server = server === 'player' ? 'ai' : 'player';
        setCallout('GAME OPPONENT', '#ff4fd8');
        if (aGames >= 6 && aGames - pGames >= 2) {
          finishSet('ai');
          return;
        }
        if (pGames === 6 && aGames === 6) { tieStartServer = server; tiePoints = 0; }
      }
    }
    resetPoint();
  }

  function finishSet(winner, tiebreak = false) {
    if (tiebreak) {
      if (winner === 'player') pGames = 7;
      else aGames = 7;
      server = tieStartServer;
    }
    setScores.push([pGames, aGames]);
    if (winner === 'player') pSets++;
    else aSets++;
    setCallout(winner === 'player' ? `SET PLAYER · ${pSets}-${aSets}` : `SET OPPONENT · ${pSets}-${aSets}`, winner === 'player' ? '#39ff9a' : '#ff4fd8');
    if (pSets === 2 || aSets === 2) {
      matchComplete = true;
      matchWon = pSets === 2;
      if (matchWon) {
        score += 600;
        ctx.achieve('grand-slam-tennis:win');
      }
      if (score >= 1400) ctx.achieve('grand-slam-tennis:score');
      updateHud();
      ctx.gameOver(score);
      return;
    }
    pGames = 0; aGames = 0; pPts = 0; aPts = 0; tiePoints = 0;
    resetPoint();
  }

  function updateHud() {
    ctx.hud({
      score,
      level: mode === 'match' ? `SETS ${pSets}-${aSets}` : 'PRACTICE',
      lives: mode === 'practice' ? `RALLY ${rally}` : `SET ${pGames}-${aGames} · ${formatTennisScore()}`,
      extra: `AI ${difficulty.toUpperCase()}`,
    });
  }

  return {
    id, scene, camera,
    start() { startSession(); updateHud(); },
    pause() {},
    resume() {},
    restart() { startSession(); updateHud(); },
    dispose() { disposed = true; ui.remove(); disposeTree(scene); },
    qaAwardPoint: awardPoint,
    qa: () => ({ id, score, level: pSets + aSets + 1, pSets, aSets, pGames, aGames, setScores: setScores.map(set => [...set]), pPts, aPts, tiePoints, server, shotsFired, rally, mode, difficulty, matchComplete, matchWon }),
    update(dt) {
      if (calloutTimer > 0) {
        calloutTimer -= dt;
        if (calloutTimer <= 0) {
          const el = ui.querySelector('#gt-callout');
          if (el) el.style.opacity = '0';
        }
      }
      pSwing = Math.max(0, pSwing - dt * 5);
      aSwing = Math.max(0, aSwing - dt * 5);
      if (netPulse > 0) { netPulse = Math.max(0, netPulse - dt * 4); net.position.z = Math.sin(netPulse * 12) * netPulse * .09; }

      // Player movement
      const ax = Input.axis();
      pPos.x = clamp(pPos.x + ax.x * dt * 7.2, -5.2, 5.2);
      pPos.z = clamp(pPos.z + ax.y * dt * 6.0, 1.4, 11.2);
      updateAthlete(playerMesh, dt, playerMesh.position.distanceToSquared(pPos) > .001, pSwing);
      updateAthlete(aiMesh, dt, aiMesh.position.distanceToSquared(aPos) > .001, aSwing);
      playerMesh.position.copy(pPos);

      const swingPressed = Input.pressed('fire') || Input.pointer.down;
      const lobPressed = Input.pressed('special');

      if (serving && server === 'player') {
        ballPos.set(pPos.x + 0.3, 1.35 + Math.sin(performance.now() * 0.005) * 0.08, pPos.z - 0.5);
        if (swingPressed || lobPressed) serveBall('player');
      } else if (inPlay) {
        // AI movement
        const aiSpeed = difficulty === 'easy' ? 4.4 : difficulty === 'medium' ? 6.2 : 8.2;
        const targetX = ballVel.z < 0 ? clamp(ballPos.x, -4.6, 4.6) : 0;
        aPos.x += clamp(targetX - aPos.x, -aiSpeed * dt, aiSpeed * dt);
        aPos.z = clamp(aPos.z + ((ballVel.z < 0 && ballPos.z > -7 ? -7.5 : -9.2) - aPos.z) * dt * 2.5, -11.2, -1.4);
        aiMesh.position.copy(aPos);

        // Ball flight
        ballVel.y -= 11.5 * dt;
        ballPos.addScaledVector(ballVel, dt);

        // Court bounce
        if (ballPos.y <= BALL_R) {
          ballPos.y = BALL_R;
          ballVel.y = Math.abs(ballVel.y) * 0.78;
          bounceCount++;
          Audio.sfx('hit');

          const inBounds = Math.abs(ballPos.x) <= 4.3 && Math.abs(ballPos.z) <= 10.6;
          if (bounceCount === 1 && !inBounds) {
            awardPoint(lastHitter === 'player' ? 'ai' : 'player');
            return;
          }
          if (bounceCount >= 2) {
            awardPoint(ballPos.z > 0 ? 'ai' : 'player');
            return;
          }
        }

        // Net collision
        if (Math.abs(ballPos.z) < 0.18 && ballPos.y < 0.96 && Math.abs(ballPos.x) < 5.4) {
          netPulse = 1;
          ballVel.z = -ballVel.z * 0.35;
          ballVel.y *= 0.4;
          Audio.sfx('hit');
        }

        // Player racket hit
        if (ballVel.z > 0 && ballPos.distanceTo(new THREE.Vector3(pPos.x, 1.0, pPos.z)) < 1.55) {
          if (swingPressed || lobPressed || difficulty === 'easy') {
            if (swingPressed || lobPressed) {
              pSwing = 1;
              shotsFired++;
              rally++;
              score += 35;
              lastHitter = 'player';
              bounceCount = 0;
              const isLob = lobPressed;
              const isSmash = ballPos.y > 1.7 && pPos.z < 5.0;
              const aimDir = ax.x * 3.8 + (Math.random() - 0.5) * 0.8;
              ballVel.set(
                clamp(aimDir, -4.5, 4.5),
                isLob ? 8.2 : isSmash ? 2.2 : 5.2,
                isLob ? -11.5 : isSmash ? -18.5 : -14.8
              );
              Audio.sfx('hit');
              fx.burst(ballPos.clone(), 0xffe448, 8);
              if (isSmash) setCallout('SMASH!', '#ffe448');
              else if (isLob) setCallout('LOB!', '#3ff6ff');
            }
          }
        }

        // AI racket hit
        if (ballVel.z < 0 && ballPos.distanceTo(new THREE.Vector3(aPos.x, 1.0, aPos.z)) < 1.55) {
          aSwing = 1;
          lastHitter = 'ai';
          bounceCount = 0;
          const returnSpeed = difficulty === 'easy' ? 11.8 : difficulty === 'medium' ? 14.0 : 16.4;
          ballVel.set(
            clamp((Math.random() - 0.5) * 6.5 - aPos.x * 0.3, -4.2, 4.2),
            5.0,
            returnSpeed
          );
          Audio.sfx('hit');
        }

        // Out of arena reset
        if (Math.abs(ballPos.z) > 13.5 || Math.abs(ballPos.x) > 8.0) {
          awardPoint(lastHitter === 'player' ? 'ai' : 'player');
          return;
        }
      }

      ball.position.copy(ballPos);
      shadow.position.set(ballPos.x, 0.02, ballPos.z);
      camera.position.lerp(new THREE.Vector3(pPos.x * .38, 6.8, 17.4), clamp(dt * 4, 0, 1));
      camera.lookAt(pPos.x * .22, .6, .35);
      fx.update(dt);
      updateHud();
    },
  };
}
