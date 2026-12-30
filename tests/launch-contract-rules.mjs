// Release-readiness rules for the web build: the Command Center launch
// contract, the PWA manifest, the service worker and the offline file list.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let fails = 0;
const ok = (name, cond, detail = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + detail}`); };
const SITE = 'https://arcade.dacameragirlstudios.com/';
const local = url => url.startsWith(SITE) ? url.slice(SITE.length).split(/[?#]/)[0] || 'index.html' : null;
const exists = p => { const f = path.join(root, p.endsWith('/') || p === '' ? p + 'index.html' : p); return fs.existsSync(f); };

// Launch contract.
const c = JSON.parse(read('launch.json'));
ok('contract version', c.contract === 'retroarcade-launch/v1');
ok('id matches the Command Center catalog', c.id === 'retroarcade');
ok('launch opens the arcade past the entrance', /\/arcade\/\?enter=1&source=command-center$/.test(c.launch));
for (const [name, url] of Object.entries({ launch: c.launch, home: c.home, artwork: c.artwork, health: c.health.url, ...c.entryPoints })) {
  ok(`${name} is on the published site and exists in this build`, url.startsWith(SITE) && exists(local(url)), url);
}
ok('health check expects the contract', c.health.expect.status === 200 && c.health.expect.contract === c.contract);
ok('virtual credits only', c.virtualCreditsOnly === true);
ok('30 attractions', c.attractions === 30);

ok('CNAME matches the published address', `https://${read('CNAME').trim()}/` === SITE);

// Web app manifest.
const m = JSON.parse(read('manifest.webmanifest'));
ok('manifest has name, start_url and scope', m.name && m.start_url && m.scope === './');
ok('manifest icons exist, including maskable 512', m.icons.every(i => exists(i.src)) && m.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
ok('manifest start_url exists', exists(m.start_url.replace(/^\.\//, '').split('?')[0]));
for (const page of ['index.html', 'arcade/index.html', 'arcade/lounge.html', 'product/index.html']) {
  const html = read(page);
  ok(`${page} links the manifest and registers the worker`, /rel="manifest"/.test(html) && /pwa\.js/.test(html));
}

// Service worker and offline list.
const sw = read('sw.js');
ok('worker precaches the core list and serves offline', /m\.core/.test(sw) && /addEventListener\('fetch'/.test(sw) && /cache-all/.test(sw));
ok('worker ignores other origins and non-GET requests', /req\.method !== 'GET'/.test(sw) && /url\.origin !== scopeUrl\.origin/.test(sw));
const offline = JSON.parse(read('offline-manifest.json'));
ok('offline list covers pages, game code and three.js', ['index.html', 'arcade/index.html', 'arcade/js/main.js', 'arcade/vendor/three/build/three.module.js', 'pwa.js', 'product/index.html'].every(f => offline.core.includes(f)), JSON.stringify(offline.core.slice(0, 5)));
ok('every listed file exists', [...offline.core, ...offline.assets].every(exists));
try { execFileSync(process.execPath, [path.join(root, 'tools/build-offline-manifest.mjs'), '--check'], { stdio: 'pipe' }); ok('offline-manifest.json is current', true); }
catch (e) { ok('offline-manifest.json is current', false, String(e.stderr || e.message)); }

if (fails) { console.log(`${fails} FAILURES`); process.exit(1); }
console.log('ALL LAUNCH CONTRACT AND PWA RULES PASS');
