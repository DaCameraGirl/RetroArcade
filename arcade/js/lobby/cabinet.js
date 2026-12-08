import * as THREE from 'three';
import { pbr, canvasTexture } from '../core/assets.js';
import { marqueeTexture, sideArtTexture, panelTexture, bezelTexture } from './art.js';
import { glowSprite } from '../core/fx.js';

// Upright cabinet, original profile, built around a side outline in (z, y):
// z is toward the player. Width is 0.76 m, height 1.86 m.
const W = 0.76, HALF = W / 2, SIDE_T = 0.035;
const PROFILE = [
  [-0.42, 0], [0.30, 0], [0.30, 0.80], [0.44, 0.90], [0.42, 0.96], [0.20, 1.03],
  [0.13, 1.06], [0.02, 1.54], [0.17, 1.58], [0.17, 1.82], [0.08, 1.86], [-0.42, 1.86],
];
const P = Object.fromEntries(['backBot', 'frontBot', 'kneeTop', 'panelLip', 'panelLipTop', 'panelBack', 'screenBot', 'screenTop', 'marqBot', 'marqTop', 'capFront', 'backTop'].map((k, i) => [k, PROFILE[i]]));

// CRT screen shader: curvature, scanlines, shadow mask, vignette, power level
// for the cabinet entry and exit animation. Works with canvas textures (sRGB)
// and with game render targets (linear, tone mapped here).
export function screenMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, time: { value: 0 }, power: { value: 1 }, isRT: { value: 0 }, lines: { value: 240 }, glow: { value: 1.25 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float time, power, isRT, lines, glow; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      void main(){
        vec2 uv = vUv*2.0-1.0; vec2 o = abs(uv.yx)/vec2(6.0,5.0); uv = uv + uv*o*o; uv = uv*0.5+0.5;
        if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0){ gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
        // Power on and off: collapse to a bright horizontal line.
        float band = smoothstep(0.0, 0.02, power) * 1.0;
        float sy = abs(uv.y-0.5)*2.0; float open = clamp(power*1.4, 0.0, 1.0);
        if (sy > open + 0.002) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
        vec3 c = texture2D(map, uv).rgb;
        if (isRT > 0.5) c = aces(c * 1.05);
        float scan = 0.78 + 0.22*sin((uv.y*lines+time*0.5)*6.2831);
        float mask = 0.92 + 0.08*sin(uv.x*lines*1.333*6.2831*0.5);
        vec2 v = uv*(1.0-uv.yx); float vig = pow(max(v.x*v.y*16.0,0.0), 0.22);
        float flicker = 0.99 + 0.01*sin(time*20.0);
        c = c*scan*mask*vig*glow*flicker;
        c += vec3(0.02,0.03,0.04)*vig; // phosphor floor
        c += (1.0-open)*vec3(0.8,0.9,1.0)*band; // line flash
        c *= band;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
}

function planeBetween(a, b, width, mat, inset = 0) {
  const dz = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dz, dy);
  const geo = new THREE.PlaneGeometry(width, len);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
  // Plane normal starts at +z; tilt so it faces outward from the profile.
  const ang = Math.atan2(dy, dz); // angle of edge
  m.rotation.x = -(ang - Math.PI / 2);
  if (inset) m.translateZ(inset);
  return m;
}

const shared = {};
function sharedMats() {
  if (shared.ready) return shared;
  shared.laminate = pbr('laminate', { repeat: 1, color: 0x3a3440, roughness: 0.55 });
  shared.black = new THREE.MeshStandardMaterial({ color: 0x0d0b12, roughness: 0.35, metalness: 0.1 });
  shared.metal = pbr('brushed', { repeat: 1, color: 0xb8bcc8, metalness: 0.95, roughness: 0.35, metal: false });
  shared.coinGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.25, 0.2), toneMapped: false });
  shared.ballTops = {};
  shared.ready = true;
  return shared;
}

export function buildCabinet(game, { trim = null } = {}) {
  const S = sharedMats();
  const group = new THREE.Group();
  group.name = 'cabinet:' + game.id;
  const accent = new THREE.Color(trim || game.a);

  // Side panels: extruded profile with original side art.
  const shape = new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y)));
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: SIDE_T, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 });
  const art = sideArtTexture(game);
  art.repeat.set(1 / 0.88, 1 / 1.86); art.offset.set(0.42 / 0.88, 0);
  const artMat = new THREE.MeshStandardMaterial({ map: art, roughness: 0.45, metalness: 0.05, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.08 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: accent.clone().multiplyScalar(.58).lerp(new THREE.Color(0x2a2f3a), .45), roughness: .38, metalness: .32 });
  // Each side is split into its art faces and its trim edge, so the room's
  // static batching can draw both sides of a cabinet with one call per material.
  const sideParts = sideGeo.groups.map(gr => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(sideGeo.attributes)) g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize));
    return { g, mat: gr.materialIndex === 0 ? artMat : edgeMat };
  });
  sideGeo.dispose();
  for (const sx of [-1, 1]) {
    for (const part of sideParts) {
      const side = new THREE.Mesh(part.g, part.mat);
      side.rotation.y = -Math.PI / 2; // shape x (our z) maps onto world z
      side.position.x = sx > 0 ? HALF : -HALF + SIDE_T;
      group.add(side);
    }
  }

  const inner = W - SIDE_T * 2;
  // Front body pieces
  const front = new THREE.Mesh(new THREE.BoxGeometry(inner, P.kneeTop[1], 0.02), S.laminate);
  front.position.set(0, P.kneeTop[1] / 2, P.frontBot[0] - 0.01); group.add(front);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(inner, 0.08, 0.025), S.black);
  kick.position.set(0, 0.04, P.frontBot[0] + 0.003); group.add(kick);
  // Coin door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.02), S.metal);
  door.position.set(0, 0.42, P.frontBot[0] + 0.012); group.add(door);
  for (const cx of [-0.065, 0.065]) {
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.075), S.coinGlow);
    slot.position.set(cx, 0.5, P.frontBot[0] + 0.024); group.add(slot);
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.04), S.black);
    slit.position.set(cx, 0.5, P.frontBot[0] + 0.025); group.add(slit);
  }
  const ret = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), S.black);
  ret.position.set(0, 0.32, P.frontBot[0] + 0.02); group.add(ret);
  S.price ??= new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTexture(128, 32, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.font = "14px 'Pixel', monospace"; g.fillStyle = '#e8d6a8'; g.textAlign = 'center'; g.fillText('1 TOKEN', w / 2, 22); }) });
  const priceM = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), S.price);
  priceM.position.set(0, 0.58, P.frontBot[0] + 0.024); group.add(priceM);

  // Control panel: lip and angled top with art.
  const lip = planeBetween(P.kneeTop, P.panelLip, inner, S.black); group.add(lip);
  const lipFront = planeBetween(P.panelLip, P.panelLipTop, inner, edgeMat); group.add(lipFront);
  const panelMat = new THREE.MeshStandardMaterial({ map: panelTexture(game), roughness: 0.3, metalness: 0.1 });
  const panel = planeBetween(P.panelLipTop, P.panelBack, inner, panelMat); group.add(panel);
  const under = planeBetween(P.panelBack, P.screenBot, inner, S.black); group.add(under);

  // Joystick and buttons sit on the panel plane.
  const panelCenter = new THREE.Vector3(0, (P.panelLipTop[1] + P.panelBack[1]) / 2, (P.panelLipTop[0] + P.panelBack[0]) / 2);
  const panelNormal = new THREE.Vector3(0, P.panelLipTop[0] - P.panelBack[0], -(P.panelLipTop[1] - P.panelBack[1])).normalize();
  if (panelNormal.y < 0) panelNormal.negate();
  const controls = new THREE.Group();
  controls.position.copy(panelCenter);
  controls.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), panelNormal);
  group.add(controls);
  const stick = new THREE.Group(); stick.position.set(-0.15, 0, 0.01);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 10), S.metal); shaft.position.y = 0.04; stick.add(shaft);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), new THREE.MeshPhysicalMaterial({ color: game.b, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }));
  ball.position.y = 0.09; stick.add(ball);
  const dust = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.006, 20), S.black); stick.add(dust);
  controls.add(stick);
  const buttons = [];
  const btnColors = [game.a, game.b, '#ffffff'];
  for (let i = 0; i < 3; i++) {
    const bGroup = new THREE.Group(); bGroup.position.set(0.04 + i * 0.075, 0, -0.015 + (i === 1 ? -0.02 : 0));
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 22), S.black); bGroup.add(ring);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.021, 0.018, 22), new THREE.MeshStandardMaterial({ color: btnColors[i], emissive: btnColors[i], emissiveIntensity: 0.35, roughness: 0.25 }));
    cap.position.y = 0.012; bGroup.add(cap);
    controls.add(bGroup); buttons.push(cap);
  }

  // Bezel and CRT screen.
  const bezel = planeBetween(P.screenBot, P.screenTop, inner, new THREE.MeshStandardMaterial({ map: bezelTexture(game), roughness: 0.2, metalness: 0.0 }));
  group.add(bezel);
  const screenH = 0.36, screenW = screenH * 4 / 3;
  const attractCanvas = document.createElement('canvas'); attractCanvas.width = 256; attractCanvas.height = 192;
  const attractTex = new THREE.CanvasTexture(attractCanvas); attractTex.colorSpace = THREE.SRGBColorSpace;
  attractTex.minFilter = THREE.LinearFilter; attractTex.generateMipmaps = false;
  const screenMat = screenMaterial(attractTex);
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 16, 12);
  { // slight convex bulge like a real tube
    const pos = screenGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / (screenW / 2), y = pos.getY(i) / (screenH / 2); pos.setZ(i, 0.018 * (1 - x * x * 0.6 - y * y * 0.6)); }
    screenGeo.computeVertexNormals();
  }
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.copy(bezel.position); screen.rotation.copy(bezel.rotation); screen.translateZ(0.004); screen.translateY(0.01);
  group.add(screen);
  // Glass reflection layer
  const glass = new THREE.Mesh(screenGeo, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, envMapIntensity: 1.4, depthWrite: false }));
  glass.position.copy(screen.position); glass.rotation.copy(screen.rotation); glass.translateZ(0.003); group.add(glass);

  // Marquee: lit sign box.
  const marqTex = marqueeTexture(game);
  const marqMat = new THREE.MeshBasicMaterial({ map: marqTex, toneMapped: false });
  const marq = planeBetween(P.marqBot, P.marqTop, inner, marqMat, 0.002); group.add(marq);
  const marqTopPiece = planeBetween(P.screenTop, P.marqBot, inner, S.black); group.add(marqTopPiece);
  const cap = planeBetween(P.marqTop, P.capFront, inner, S.black); group.add(cap);
  const top = new THREE.Mesh(new THREE.BoxGeometry(inner, 0.02, P.capFront[0] - P.backTop[0]), S.laminate);
  top.position.set(0, P.backTop[1] - 0.01, (P.capFront[0] + P.backTop[0]) / 2); group.add(top);
  const back = new THREE.Mesh(new THREE.BoxGeometry(inner, P.backTop[1], 0.02), S.laminate);
  back.position.set(0, P.backTop[1] / 2, P.backBot[0] + 0.01); group.add(back);
  // A small glow at the marquee keeps its backlit appearance.
  const marqGlow = glowSprite(game.a, .72, .08); marqGlow.position.set(0, 1.7, .30); group.add(marqGlow);

  // Invisible hit box: taps still find the cabinet after its static panels
  // are merged into the room's batches.
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W, 1.86, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 0.93, 0); hit.name = 'cabinet-hit'; group.add(hit);
  // Animated or per-frame parts stay as their own meshes.
  const dynamic = new Set([hit, screen, glass]);
  // Close-up detail, hidden on cabinets far from the viewer.
  const detail = [controls, glass];
  controls.traverse(o => dynamic.add(o));

  // Screen pose helpers for camera transitions.
  const screenNormal = new THREE.Vector3(0, 0, 1).applyEuler(screen.rotation);
  return {
    group, game, screen, screenMat, attractCanvas, attractTex, stick, buttons, marqGlow, edgeMat, dynamic, detail,
    screenW, screenH, screenNormal,
    setTrim(color) { edgeMat.color.set(color); edgeMat.emissive.set(color); },
  };
}

export const CABINET_SIZE = { w: W, d: 0.88, h: 1.86 };
