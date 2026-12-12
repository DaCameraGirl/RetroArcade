// One action map for keyboard, mouse, touch and gamepad. Games read
// Input.axis(), Input.down(action) and Input.pressed(action) (edge triggered,
// cleared by Input.endFrame()).
const KEYMAP = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  fire: ['Space', 'KeyZ', 'KeyJ'], alt: ['KeyX', 'ShiftLeft', 'ShiftRight', 'KeyK'], special: ['KeyX', 'KeyK', 'KeyQ'],
  pause: ['KeyP', 'Escape'], interact: ['KeyE', 'Enter'], view: ['KeyV'], camReset: ['KeyC'], fullscreen: ['KeyF'], run: ['ShiftLeft', 'ShiftRight'],
  zoomIn: ['Equal', 'NumpadAdd'], zoomOut: ['Minus', 'NumpadSubtract'],
};

const held = new Set();
const edge = new Set();
const touchHeld = new Set();
const touchEdge = new Set();
const stick = { x: 0, y: 0, active: false };
const look = { dx: 0, dy: 0, wheel: 0 };
const pointer = { x: 0, y: 0, ndcX: 0, ndcY: 0, down: false, clicked: false, moved: false };
const lookTap = { pending: false, x: 0, y: 0, ndcX: 0, ndcY: 0 };
let enabled = true;
let gamepadPrev = {};
let suppressSyntheticMouseUntil = 0;
let resetTouchControls = () => {};

window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code !== 'Escape' && e.target?.closest?.('#modal')) return;
  if (document.getElementById('doom-ui-root') &&
      (e.code === 'Tab' || (e.code === 'Space' || e.code === 'Enter') && e.target?.closest?.('#doom-ui-root button'))) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (!held.has(e.code)) edge.add(e.code);
  held.add(e.code);
});
window.addEventListener('keyup', e => held.delete(e.code));
window.addEventListener('blur', () => Input.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) Input.clear(); });

function updatePointer(e) {
  pointer.x = e.clientX; pointer.y = e.clientY;
  pointer.ndcX = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
  pointer.moved = true;
}
let dragLook = false, dragX = 0, dragY = 0;
window.addEventListener('mousemove', e => {
  updatePointer(e);
  if (document.pointerLockElement) { look.dx += e.movementX; look.dy += e.movementY; }
  else if (dragLook && (e.buttons & 1 || e.buttons & 2)) {
    const dx = Number.isFinite(e.movementX) && e.movementX !== 0 ? e.movementX : e.clientX - dragX;
    const dy = Number.isFinite(e.movementY) && e.movementY !== 0 ? e.movementY : e.clientY - dragY;
    look.dx += dx * 1.4; look.dy += dy * 1.4;
  }
  dragX = e.clientX; dragY = e.clientY;
});
window.addEventListener('mousedown', e => {
  if (performance.now() < suppressSyntheticMouseUntil) return;
  if (e.button === 0) {
    updatePointer(e);
    if (!e.target.closest('button, a, input, select, #modal, .doom-dock, .doom-top, .doom-tut, .doom-modal')) {
      pointer.down = true; pointer.clicked = true;
    }
  }
  const walkMode = document.body.classList.contains('lobby-mode') || document.body.classList.contains('lounge-page');
  if (walkMode && (e.button === 0 || e.button === 2) && !e.target.closest('button, a, input, select, #modal, #lounge-play')) {
    dragLook = true; dragX = e.clientX; dragY = e.clientY;
  }
});
window.addEventListener('mouseup', e => { if (e.button === 0) pointer.down = false; if (!(e.buttons & 3)) dragLook = false; });

let activeTouchPointerId = null;
window.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || e.button !== 0) return;
  suppressSyntheticMouseUntil = performance.now() + 700;
  if (e.target.id !== 'gl' || activeTouchPointerId !== null) return;
  if (document.body.classList.contains('game-mode')) e.preventDefault();
  activeTouchPointerId = e.pointerId;
  try { e.target.setPointerCapture(e.pointerId); } catch {}
  updatePointer(e);
  pointer.down = true; pointer.clicked = true;
});
window.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' || e.pointerId !== activeTouchPointerId) return;
  if (document.body.classList.contains('game-mode')) e.preventDefault();
  updatePointer(e);
});
window.addEventListener('touchmove', e => {
  if (document.body.classList.contains('game-mode') && e.target?.id === 'gl') e.preventDefault();
}, { passive: false });
const endTouchPointer = e => {
  if (e.pointerType === 'mouse' || e.pointerId !== activeTouchPointerId) return;
  activeTouchPointerId = null;
  pointer.down = false;
};
window.addEventListener('pointerup', endTouchPointer);
window.addEventListener('pointercancel', endTouchPointer);
window.addEventListener('wheel', e => {
  if (e.target && e.target.closest?.('#modal, .doom-modal')) return;
  const walkMode = document.body.classList.contains('lobby-mode') || document.body.classList.contains('lounge-page');
  if (!walkMode) return;
  look.wheel += Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 120);
}, { passive: true });

function gamepadState() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && [...pads].find(Boolean);
  if (!p) return null;
  const b = i => !!(p.buttons[i] && p.buttons[i].pressed);
  const s = {
    x: Math.abs(p.axes[0]) > 0.2 ? p.axes[0] : 0, y: Math.abs(p.axes[1]) > 0.2 ? -p.axes[1] : 0,
    lx: Math.abs(p.axes[2] || 0) > 0.2 ? p.axes[2] : 0, ly: Math.abs(p.axes[3] || 0) > 0.2 ? p.axes[3] : 0,
    fire: b(0), alt: b(1) || b(2), interact: b(0), pause: b(9), up: b(12), down: b(13), left: b(14), right: b(15),
  };
  return s;
}

export const Input = {
  stick, look, pointer, lookTap,
  get enabled() { return enabled; },
  set enabled(v) { enabled = v; if (!v) this.clear(); },
  down(action) {
    if (!enabled) return false;
    if (touchHeld.has(action)) return true;
    const gp = this._gp; if (gp && gp[action]) return true;
    return (KEYMAP[action] || []).some(c => held.has(c));
  },
  pressed(action) {
    if (!enabled) return false;
    if (touchEdge.has(action)) return true;
    const gp = this._gp; if (gp && gp[action] && !gamepadPrev[action]) return true;
    return (KEYMAP[action] || []).some(c => edge.has(c));
  },
  axis() {
    if (!enabled) return { x: 0, y: 0 };
    let x = 0, y = 0;
    if (this.down('left')) x -= 1;
    if (this.down('right')) x += 1;
    if (this.down('up')) y += 1;
    if (this.down('down')) y -= 1;
    if (stick.active) { x += stick.x; y += stick.y; }
    const gp = this._gp; if (gp) { x += gp.x; y += gp.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  },
  // Four way direction with the strongest axis winning, for grid games.
  dir4() {
    const a = this.axis();
    if (Math.abs(a.x) < 0.35 && Math.abs(a.y) < 0.35) return null;
    return Math.abs(a.x) > Math.abs(a.y) ? (a.x > 0 ? 'right' : 'left') : (a.y > 0 ? 'up' : 'down');
  },
  // Simulated touch or test input.
  press(action) { touchHeld.add(action); touchEdge.add(action); },
  release(action) { touchHeld.delete(action); },
  tap(action) { touchEdge.add(action); },
  poll() { this._gp = gamepadState(); if (this._gp) { look.dx += this._gp.lx * 9; look.dy += this._gp.ly * 9; } },
  endFrame() {
    edge.clear(); touchEdge.clear(); pointer.clicked = false; pointer.moved = false; lookTap.pending = false;
    look.dx = 0; look.dy = 0; look.wheel = 0;
    gamepadPrev = this._gp ? { ...this._gp } : {};
  },
  clear() {
    resetTouchControls(); dragLook = false; activeTouchPointerId = null;
    held.clear(); edge.clear(); touchHeld.clear(); touchEdge.clear();
    stick.x = stick.y = 0; stick.active = false;
    pointer.down = false; pointer.clicked = false; pointer.moved = false;
    pointer.x = 0; pointer.y = 0; pointer.ndcX = 0; pointer.ndcY = 0;
    lookTap.pending = false;
    look.dx = 0; look.dy = 0; look.wheel = 0;
    gamepadPrev = {}; this._gp = null;
  },
};

// Touch overlay wiring.
export function bindTouch(root) {
  const stickEl = root.querySelector('#stick');
  const knob = root.querySelector('#stick-knob');
  const lookZone = root.querySelector('#look-zone');
  let stickId = null, lookId = null, lx = 0, ly = 0;

  const setKnob = (x, y) => {
    const travel = (stickEl.clientWidth || 140) * 0.3;
    knob.style.transform = `translate(${x * travel}px, ${-y * travel}px)`;
  };
  stickEl.addEventListener('pointerdown', e => {
    if (!enabled || stickId !== null) return;
    stickId = e.pointerId; try { stickEl.setPointerCapture(e.pointerId); } catch {} stick.active = true; moveStick(e);
  });
  function moveStick(e) {
    const r = stickEl.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = -(e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    if (document.body.classList.contains('lobby-mode')) {
      const radius = Math.hypot(x, y);
      const strength = Math.min(1, Math.max(0, (radius - .10) / .68));
      stick.x = radius ? x / radius * strength : 0;
      stick.y = radius ? y / radius * strength : 0;
    } else {
      stick.x = Math.abs(x) < 0.12 ? 0 : x; stick.y = Math.abs(y) < 0.12 ? 0 : y;
    }
    setKnob(x, y);
  }
  stickEl.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
  const endStick = e => { if (e.pointerId !== stickId) return; stickId = null; stick.active = false; stick.x = stick.y = 0; setKnob(0, 0); };
  stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick); stickEl.addEventListener('lostpointercapture', endStick);

  let lookStartX = 0, lookStartY = 0, lookStartT = 0, lookTravel = 0;
  lookZone.addEventListener('pointerdown', e => {
    if (!enabled || lookId !== null) return;
    lookTravel = 0; lookId = e.pointerId; lx = lookStartX = e.clientX; ly = lookStartY = e.clientY; lookStartT = performance.now();
    try { lookZone.setPointerCapture(e.pointerId); } catch {}
  });
  lookZone.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    lookTravel = Math.max(lookTravel, Math.hypot(e.clientX - lookStartX, e.clientY - lookStartY));
    const gain = document.body.classList.contains('lobby-mode') ? 3 : 2.2;
    look.dx += (e.clientX - lx) * gain; look.dy += (e.clientY - ly) * gain; lx = e.clientX; ly = e.clientY;
  });
  const endLook = e => {
    if (e.pointerId !== lookId) return;
    if (e.type === 'pointerup' && lookTravel < 12 && Math.hypot(e.clientX - lookStartX, e.clientY - lookStartY) < 12 && performance.now() - lookStartT < 320) {
      lookTap.pending = true;
      lookTap.x = e.clientX; lookTap.y = e.clientY;
      lookTap.ndcX = (e.clientX / window.innerWidth) * 2 - 1;
      lookTap.ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
    }
    lookId = null;
  };
  lookZone.addEventListener('pointerup', endLook); lookZone.addEventListener('pointercancel', endLook); lookZone.addEventListener('lostpointercapture', endLook);
  resetTouchControls = () => {
    const sid = stickId, lid = lookId;
    stickId = lookId = null;
    for (const [el, id] of [[stickEl, sid], [lookZone, lid]]) {
      if (id !== null && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    }
    setKnob(0, 0);
    root.querySelectorAll('.tbtn.down').forEach(el => el.classList.remove('down'));
  };

  const btn = (id, action) => {
    const el = root.querySelector(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); Input.press(action); el.classList.add('down'); });
    const up = () => { Input.release(action); el.classList.remove('down'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
  };
  btn('#btn-a', 'fire'); btn('#btn-b', 'alt'); btn('#btn-use', 'interact');
}

export const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
