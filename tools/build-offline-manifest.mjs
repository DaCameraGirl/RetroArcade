// Writes offline-manifest.json: every file RetroArcade Grand needs to run
// offline, plus a hash of the file list used as the cache version.
//
//   node tools/build-offline-manifest.mjs          # write the manifest
//   node tools/build-offline-manifest.mjs --check  # fail if it is stale (CI)
//
// "core" is precached when the service worker installs (pages, styles, code,
// the three.js modules actually imported). "full" adds every model, texture
// and sound under arcade/assets and is downloaded only when the player
// chooses "Save for offline".
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const rel = p => path.relative(root, p).split(path.sep).join('/');
const walk = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]) : [];
const skip = f => /(^|\/)(\.|README|ASSET_MANIFEST)|\.md$|\.map$/.test(rel(f));

// Pages and app code.
const pages = ['index.html', 'classic.html', 'style.css', 'games.js', 'pulse.js', 'pwa.js', 'launch.json', 'manifest.webmanifest', 'product/index.html', 'product/product.css', 'arcade/index.html', 'arcade/lounge.html', 'arcade/pulse.js']
  .map(p => path.join(root, p)).filter(fs.existsSync);
const code = [...walk(path.join(root, 'arcade/js')), ...walk(path.join(root, 'arcade/css')), ...walk(path.join(root, 'arcade/lounge')), ...walk(path.join(root, 'js')), ...walk(path.join(root, 'icons')), ...walk(path.join(root, 'product/media'))].filter(f => !skip(f));

// three.js: follow static imports from what the arcade code imports.
const vendor = path.join(root, 'arcade/vendor/three');
const addonDir = path.join(vendor, 'examples/jsm');
const seen = new Set();
const importRe = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;
function follow(file) {
  if (seen.has(file) || !fs.existsSync(file)) return;
  seen.add(file);
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(importRe)) {
    const spec = m[1] || m[2] || m[3];
    if (spec === 'three') follow(path.join(vendor, 'build/three.module.js'));
    else if (spec.startsWith('three/addons/')) follow(path.join(addonDir, spec.slice('three/addons/'.length)));
    else if (spec.startsWith('.')) follow(path.resolve(path.dirname(file), spec));
  }
}
for (const f of code.filter(f => f.endsWith('.js'))) follow(f);
const vendorFiles = [...seen].filter(f => f.startsWith(vendor));
// three.module.js pulls in three.core.js in recent releases.
for (const extra of ['build/three.core.js']) { const f = path.join(vendor, extra); if (fs.existsSync(f)) vendorFiles.push(f); }
// Draco decoder files are fetched at runtime by DRACOLoader.
const draco = walk(path.join(root, 'arcade/vendor/draco')).concat(walk(path.join(vendor, 'examples/jsm/libs/draco/gltf')));

const core = [...new Set([...pages, ...code, ...vendorFiles, ...draco])].map(rel).sort();
const assets = walk(path.join(root, 'arcade/assets')).filter(f => !skip(f)).map(rel).sort();
const full = [...new Set([...core, ...assets])].sort();

const hash = crypto.createHash('sha256');
// The version follows the file list and asset sizes, so CI flags added,
// removed or resized assets; code is always fetched network-first.
// Text assets are measured without carriage returns so Windows and Linux
// checkouts agree.
const TEXT = /\.(json|gltf|svg|txt|md|csv|obj|mtl|xml|html|css|js)$/i;
const sizeOf = f => TEXT.test(f) ? fs.readFileSync(path.join(root, f), 'utf8').replace(/\r/g, '').length : fs.statSync(path.join(root, f)).size;
for (const f of full) hash.update(f + (assets.includes(f) ? ':' + sizeOf(f) : '') + '\n');
const bytes = full.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
const manifest = { version: hash.digest('hex').slice(0, 16), core, assets };
const out = path.join(root, 'offline-manifest.json');
const text = JSON.stringify(manifest, null, 1) + '\n';

if (process.argv.includes('--check')) {
  const current = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (current !== text) { console.error('offline-manifest.json is stale: run node tools/build-offline-manifest.mjs'); process.exit(1); }
  console.log(`offline-manifest.json is current (${core.length} core files, ${assets.length} assets, ${(bytes / 1048576).toFixed(1)} MB)`);
} else {
  fs.writeFileSync(out, text);
  console.log(`wrote offline-manifest.json · version ${manifest.version} · ${core.length} core files · ${assets.length} assets · ${(bytes / 1048576).toFixed(1)} MB`);
}
