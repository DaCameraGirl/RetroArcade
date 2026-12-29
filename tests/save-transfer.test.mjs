// node --test tests/save-transfer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as T from '../transfer/save-transfer.mjs';

class Store {
  constructor(o = {}, failOn) { this.m = new Map(Object.entries(o)); this.failOn = failOn; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (k === this.failOn) { this.failOn = null; throw new Error('quota'); } this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  all() { return Object.fromEntries([...this.m].sort()); }
}
const main = { version: 2, boards: { apex: [{ n: 'ANG', s: 9100, d: '2026-12-01' }] }, ach: { first: 1 }, tickets: 420, ticketsEarned: 900, prizes: ['bear'], profile: { name: "Zoë O'B", title: 'VIP', joined: '2026-01-01' }, settings: { crt: false, master: 0.4 } };
const FULL = Object.fromEntries(T.KEYS.map(k => [k, JSON.stringify({ balance: 1234, k })]));
Object.assign(FULL, { retroarcade3d_v1: JSON.stringify(main), retroarcade3d_initials: 'ANG', retroArcadeSnakeHi: '77', retroArcadeFrogHi: '88', 'pulse:optout': '1' });
const trip = s => T.unpack(T.fromLink(T.toLink(T.pack(s))));

test('every save arrives byte for byte and the old address is untouched', () => {
  const old = new Store({ ...FULL, 'another-project': 'private' }), before = old.all(), now = new Store();
  T.apply(now, trip(T.collect(old)));
  assert.deepEqual(now.all(), Object.fromEntries(Object.entries(FULL).sort()));
  assert.deepEqual(old.all(), before);
});
test('the key list covers every key the games use', () => {
  const src = execFileSync('git', ['grep', '-hIE', 'KEY *= *.retro|(get|set)Item\\(.retro|getItem\\(KEY', 'HEAD', '--', '*.js', ':!*vendor*', ':!tests', ':!qa', ':!tools'], { encoding: 'utf8' });
  const used = new Set([...src.matchAll(/'(retro[A-Za-z0-9_]+)'/g)].map(m => m[1]));
  assert.ok(used.size >= 13, `found only ${used.size}`);
  assert.deepEqual([...used].filter(k => !T.KEYS.includes(k)), []);
});
test('existing progress is backed up and undo brings it back exactly', () => {
  const now = new Store({ retroarcade3d_v1: JSON.stringify({ tickets: 5 }), retroArcadeSnakeHi: '3' }), before = now.all();
  T.apply(now, trip(FULL));
  assert.ok(now.getItem(T.BACKUP_KEY));
  assert.equal(T.undo(now), true);
  assert.deepEqual(now.all(), before);
});
test('a full or blocked browser store leaves everything as it was', () => {
  const now = new Store({ retroArcadeSnakeHi: '3' }, 'retroArcadeSlotStateV1');
  assert.throws(() => T.apply(now, trip(FULL)), /Nothing was changed/);
  assert.deepEqual(T.collect(now), { retroArcadeSnakeHi: '3' });
});
test('damaged, cut off and foreign data is refused', () => {
  const link = T.toLink(T.pack(FULL));
  assert.throws(() => T.unpack(T.fromLink(link.slice(0, -40))));
  assert.throws(() => T.unpack('{"hello":1}'), /not a RetroArcade/);
  const changed = JSON.parse(T.pack(FULL)); changed.saves.retroArcadeSnakeHi = '999';
  assert.throws(() => T.unpack(JSON.stringify(changed)), /incomplete/);
});
test('a crafted link cannot add keys, markup or prototype changes', () => {
  const evil = { evil_key: 'x', retroarcade3d_initials: '<b>', retroarcade3d_v1: '{"__proto__":{"admin":1},"prizes":["\\"><img src=x onerror=alert(1)>"],"profile":{"name":"<script>"}}' };
  const got = trip(evil);
  assert.deepEqual(Object.keys(got).sort(), ['retroarcade3d_initials', 'retroarcade3d_v1']);
  assert.doesNotMatch(JSON.stringify(Object.values(got).map(v => { try { return JSON.parse(v); } catch { return v; } })), /<|>|__proto__/);
  assert.equal({}.admin, undefined);
});
test('a blank save made by just opening the arcade does not count as progress', () => {
  assert.equal(T.hasProgress({ retroarcade3d_v1: JSON.stringify({ tickets: 0, boards: {}, ach: {}, profile: { name: 'GUEST' }, stats: { totalTimeSec: 0 } }) }), false);
  assert.equal(T.hasProgress(FULL), true);
});
test('a privacy opt-out is never dropped', () => {
  const now = new Store({ 'pulse:optout': '1' });
  T.apply(now, trip({ retroArcadeSnakeHi: '5' }));
  assert.equal(now.getItem('pulse:optout'), '1');
});
