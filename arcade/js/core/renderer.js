import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Preset rules follow the After Dark lessons: every preset keeps the same light
// count (no shader recompiles while moving between areas), Low and Medium skip
// postprocessing and shadows, and pixel ratio adapts to measured frame time.
export const PRESETS = {
  Low:    { maxDpr: 1.0, minDpr: 0.55, post: false, shadows: false, particles: 0.5, reflect: false, screenRT: 512, glow: 1.0 },
  Medium: { maxDpr: 1.5, minDpr: 0.7,  post: false, shadows: false, particles: 0.8, reflect: true, screenRT: 768, glow: 1.0 },
  High:   { maxDpr: 2.0, minDpr: 0.8,  post: true,  shadows: false, particles: 1.0, reflect: true,  screenRT: 1024, glow: 0.55 },
  Ultra:  { maxDpr: 3.0, minDpr: 1.0,  post: true,  shadows: true,  particles: 1.0, reflect: true,  screenRT: 1280, glow: 0.55 },
};
export const PRESET_NAMES = Object.keys(PRESETS);

const CRTShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amount: { value: 1 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float amount; uniform vec2 res; varying vec2 vUv;
    vec2 curve(vec2 uv){ uv = uv*2.0-1.0; vec2 o = abs(uv.yx)/vec2(7.0,5.5); uv = uv + uv*o*o*amount; return uv*0.5+0.5; }
    void main(){
      vec2 uv = curve(vUv);
      if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0){ gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
      float ca = 0.0012*amount;
      vec3 c = vec3(texture2D(tDiffuse, uv+vec2(ca,0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv-vec2(ca,0.0)).b);
      float scan = 0.82 + 0.18*sin(uv.y*res.y*3.14159);
      float mask = 0.94 + 0.06*sin(uv.x*res.x*2.0943);
      vec2 v = uv*(1.0-uv.yx); float vig = pow(v.x*v.y*16.0, 0.18);
      c *= mix(1.0, scan*mask*vig*1.12, amount);
      c += 0.012*amount*sin(time*60.0+uv.y*400.0);
      gl_FragColor = vec4(c,1.0);
    }`,
};

export function createRenderer(canvas, initialPreset = 'Medium') {
  const preserveDrawingBuffer = new URLSearchParams(location.search).has('qa');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer });
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const R = {
    THREE, renderer, envMap, presetName: initialPreset, preset: PRESETS[initialPreset] || PRESETS.Medium,
    dpr: 1, crt: false, width: 1, height: 1,
    stats: { fps: 0, frameMs: 0, gpuMs: null, gpuRenderer: gpuInfo ? gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), gpuVendor: gpuInfo ? gl.getParameter(gpuInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR), gpuTimerSupported: !!timerExt, samples: [] },
    composer: null, bloom: null, crtPass: null, renderPass: null,
    listeners: new Set(),
  };

  function buildComposer() {
    if (R.composer) { R.composer.dispose(); R.composer = null; }
    if (!R.preset.post) return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    R.composer = new EffectComposer(renderer, rt);
    R.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    R.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .27, .38, .94);
    R.crtPass = new ShaderPass(CRTShader);
    R.composer.addPass(R.renderPass);
    R.composer.addPass(R.bloom);
    R.composer.addPass(R.crtPass);
    R.composer.addPass(new OutputPass());
    resize();
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    R.width = w; R.height = h;
    renderer.setPixelRatio(R.dpr);
    renderer.setSize(w, h, false);
    if (R.composer) {
      R.composer.setPixelRatio(R.dpr);
      R.composer.setSize(w, h);
      R.bloom.resolution.set(w * R.dpr * 0.5, h * R.dpr * 0.5);
      R.crtPass.uniforms.res.value.set(w, h);
    }
    R.listeners.forEach(fn => fn(w, h));
  }

  R.setPreset = (name) => {
    if (!PRESETS[name]) return;
    R.presetName = name; R.preset = PRESETS[name];
    R.dpr = Math.min(window.devicePixelRatio || 1, R.preset.maxDpr);
    const wantShadows = R.preset.shadows;
    if (renderer.shadowMap.enabled !== wantShadows) {
      renderer.shadowMap.enabled = wantShadows;
      R.forEachMaterial?.(m => { m.needsUpdate = true; });
    }
    buildComposer();
    resize();
    R.listeners.forEach(fn => fn(R.width, R.height, true));
  };

  R.onResize = fn => { R.listeners.add(fn); return () => R.listeners.delete(fn); };
  window.addEventListener('resize', resize);

  // Adaptive pixel ratio. Measured over half second windows with hysteresis so
  // the resolution does not oscillate frame to frame.
  let acc = 0, frames = 0, cooldown = 0;
  R.measure = (dtMs) => {
    acc += dtMs; frames++;
    R.stats.samples.push(dtMs); if (R.stats.samples.length > 240) R.stats.samples.shift();
    if (acc < 500) return;
    const avg = acc / frames; acc = 0; frames = 0;
    R.stats.frameMs = avg; R.stats.fps = Math.round(1000 / avg);
    if (cooldown > 0) { cooldown--; return; }
    const maxD = Math.min(window.devicePixelRatio || 1, R.preset.maxDpr);
    let next = R.dpr;
    if (avg > 22 && R.dpr > R.preset.minDpr) next = Math.max(R.preset.minDpr, R.dpr - 0.1);
    else if (avg < 15.5 && R.dpr < maxD) next = Math.min(maxD, R.dpr + 0.05);
    if (Math.abs(next - R.dpr) > 0.001) { R.dpr = next; resize(); cooldown = 2; }
  };

  // Draw a scene to the screen, through the composer when the preset has one.
  let pendingQuery = null;
  R.frame = (scene, camera, time = 0) => {
    if (pendingQuery && gl.getQueryParameter(pendingQuery, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timerExt.GPU_DISJOINT_EXT)) R.stats.gpuMs = gl.getQueryParameter(pendingQuery, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(pendingQuery); pendingQuery = null;
    }
    const query = timerExt && !pendingQuery ? gl.createQuery() : null;
    if (query) gl.beginQuery(timerExt.TIME_ELAPSED_EXT, query);
    if (R.composer) {
      R.renderPass.scene = scene; R.renderPass.camera = camera;
      R.crtPass.enabled = R.crt;
      R.crtPass.uniforms.time.value = time;
      R.composer.render();
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
    if (query) { gl.endQuery(timerExt.TIME_ELAPSED_EXT); pendingQuery = query; }
  };

  R.setPreset(R.presetName);
  return R;
}

// Fit a perspective camera so a rectangular playfield (w by h, centred on target)
// stays fully visible at any aspect ratio, from portrait phones to ultrawide.
export function fitCamera(camera, aspect, w, h, distance, fovMin = 35) {
  camera.aspect = aspect;
  const vfovForH = 2 * Math.atan((h / 2) / distance);
  const vfovForW = 2 * Math.atan((w / 2) / (distance * aspect));
  camera.fov = Math.max(fovMin, THREE.MathUtils.radToDeg(Math.max(vfovForH, vfovForW)));
  camera.updateProjectionMatrix();
}

// Preserve horizontal field of view on narrow portrait viewports without
// altering desktop landscape framing.
export function responsiveFov(baseFov, aspect, refAspect = 1.25, maxFov = 102) {
  if (!Number.isFinite(aspect) || aspect >= refAspect) return baseFov;
  const hFovHalf = Math.tan(THREE.MathUtils.degToRad(baseFov) * 0.5) * refAspect;
  const vFov = THREE.MathUtils.radToDeg(2 * Math.atan(hFovHalf / Math.max(0.35, aspect)));
  return Math.min(maxFov, Math.max(baseFov, vFov));
}
