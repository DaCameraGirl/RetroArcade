import * as THREE from 'three';

// Pooled GPU particles (one Points draw call per scene), shockwave rings,
// flashes and camera shake. Counts scale with the graphics preset.
const vert = `
  attribute float size; attribute vec3 color; attribute float alpha;
  varying vec3 vColor; varying float vAlpha;
  uniform float scale;
  void main(){
    vColor = color; vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position,1.0);
    gl_PointSize = size * scale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const frag = `
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec2 d = gl_PointCoord - 0.5; float r = length(d);
    if (r > 0.5) discard;
    float core = smoothstep(0.5, 0.0, r);
    gl_FragColor = vec4(vColor * (0.6 + core * 1.4), vAlpha * core);
  }`;

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, 'rgba(255,255,255,.55)');
  grd.addColorStop(0.5, 'rgba(255,255,255,.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.userData.shared = true;
  return glowTex;
}

export function glowSprite(color, size = 1, opacity = 0.8) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(size);
  return s;
}

export class Fx {
  constructor(scene, density = 1, max = 2400) {
    this.scene = scene; this.density = density;
    this.max = Math.floor(max * Math.max(0.4, density));
    const n = this.max;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.life = new Float32Array(n); this.maxLife = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    this.baseSize = new Float32Array(n);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 300 } }, vertexShader: vert, fragmentShader: frag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 10;
    scene.add(this.points);
    this.rings = [];
    this.shakeAmt = 0; this.shakeOffset = new THREE.Vector3();
    this.tmpColor = new THREE.Color();
  }
  setViewportHeight(h) { this.mat.uniforms.scale.value = h * 0.5; }
  emit(x, y, z, vx, vy, vz, color, size, life, { drag = 1.5, gravity = 0 } = {}) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.tmpColor.set(color);
    this.col[k] = this.tmpColor.r; this.col[k + 1] = this.tmpColor.g; this.col[k + 2] = this.tmpColor.b;
    this.baseSize[i] = size; this.size[i] = size; this.alpha[i] = 1;
    this.life[i] = life; this.maxLife[i] = life; this.drag[i] = drag; this.grav[i] = gravity;
  }
  burst(p, color = 0xffaa33, count = 30, { speed = 6, size = 0.5, life = 0.8, spread3d = true, gravity = 0, drag = 2, up = 0 } = {}) {
    const n = Math.ceil(count * this.density);
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = spread3d ? Math.acos(2 * Math.random() - 1) : Math.PI / 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      const cc = c.clone().offsetHSL((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.3) * 0.25);
      this.emit(p.x, p.y, p.z,
        Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s + up, Math.sin(ph) * Math.sin(th) * s,
        cc, size * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.6), { drag, gravity });
    }
  }
  explosion(p, color = 0xff8a2a, scale = 1) {
    this.burst(p, 0xffffff, 10 * scale, { speed: 3 * scale, size: 1.4 * scale, life: 0.25 });
    this.burst(p, color, 40 * scale, { speed: 9 * scale, size: 0.7 * scale, life: 0.9 });
    this.burst(p, 0x552211, 16 * scale, { speed: 2.5 * scale, size: 1.6 * scale, life: 1.3, drag: 1, up: 1.5 });
    this.ring(p, color, 3.5 * scale);
    this.shake(0.25 * scale);
  }
  trail(p, color, size = 0.35, life = 0.35) {
    if (Math.random() > this.density) return;
    this.emit(p.x + (Math.random() - .5) * .1, p.y + (Math.random() - .5) * .1, p.z + (Math.random() - .5) * .1, 0, 0, 0, color, size, life, { drag: 0 });
  }
  ring(p, color = 0xffffff, radius = 3, life = 0.45, axis = 'y') {
    const geo = new THREE.RingGeometry(0.85, 1, 48);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(p);
    if (axis === 'y') m.rotation.x = -Math.PI / 2;
    if (axis === 'camera') m.userData.billboard = true;
    m.scale.setScalar(0.01);
    this.scene.add(m);
    this.rings.push({ m, t: 0, life, radius });
  }
  shake(a) { this.shakeAmt = Math.min(1.2, this.shakeAmt + a); }
  update(dt, camera) {
    const n = this.max;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; } continue; }
      this.life[i] -= dt;
      const k = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= d; this.vel[k + 1] = this.vel[k + 1] * d - this.grav[i] * dt; this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = t; this.size[i] = this.baseSize[i] * (0.4 + 0.6 * t);
    }
    const g = this.points.geometry.attributes;
    g.position.needsUpdate = g.color.needsUpdate = g.size.needsUpdate = g.alpha.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const k = r.t / r.life;
      r.m.scale.setScalar(0.01 + r.radius * (1 - Math.pow(1 - k, 3)));
      r.m.material.opacity = 0.9 * (1 - k);
      if (r.m.userData.billboard && camera) r.m.quaternion.copy(camera.quaternion);
      if (k >= 1) { this.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    const s = this.shakeAmt * this.shakeAmt;
    this.shakeOffset.set((Math.random() - .5) * s, (Math.random() - .5) * s, (Math.random() - .5) * s * 0.5);
  }
  clear() { this.life.fill(0); this.alpha.fill(0); this.rings.forEach(r => { this.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); }); this.rings = []; this.shakeAmt = 0; }
  dispose() { this.clear(); this.scene.remove(this.points); this.points.geometry.dispose(); this.mat.dispose(); }
}
