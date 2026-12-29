// Moves saved progress from the old address to the new one.
//
// A browser keeps saves per address. Every project on dacameragirl.github.io shares one address, so a copy of this
// page in another project there can still read RetroArcade's saves after RetroArcade itself has moved. It opens the
// new page with the saves after the "#", which browsers never send to a server.
//
// Rules: the old address is only read. Only the keys below travel (other projects share the old address).
// The new address backs up what it has before writing, and treats incoming data as untrusted.

export const KEYS = [
  'retroarcade3d_v1',              // arcade: scores, achievements, tickets, prizes, profile, settings
  'retroarcade3d_initials',
  'retroarcade3d_feather_v1',
  'retroarcade3d_doom_v2',
  'retroarcade3d_lounge_v1',       // casino lounge credits
  'retroArcadeBlackjackStateV1', 'retroArcadeDrawPokerBankV1', 'retroArcadePokerRoomStateV1',
  'retroArcadeJacksOrBetterStateV1', 'retroArcadeSicBoStateV1', 'retroArcadeSlotStateV1',
  'retroArcadeSnakeHi', 'retroArcadeFrogHi',
  'retroarcade_scores_v1',         // classic games
  'pulse:optout',                  // a visitor's choice not to be counted
];
const PLAIN = new Set(['retroarcade3d_initials', 'retroArcadeSnakeHi', 'retroArcadeFrogHi', 'pulse:optout']);
const MAIN = 'retroarcade3d_v1';
export const BACKUP_KEY = 'retroarcade_backup_before_transfer';
export const MAX_LINK = 500_000;   // longer saves use the file instead of the link
const MAX_VALUE = 1_000_000;

function checksum(text) {          // catches a cut-off link; it is not a signature
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

export function collect(storage) {
  const saves = {};
  for (const k of KEYS) { const v = storage.getItem(k); if (v !== null) saves[k] = v; }
  return saves;
}

export function pack(saves) {
  const body = JSON.stringify(saves);
  return JSON.stringify({ format: 'retroarcade-progress', version: 1, sum: checksum(body), saves });
}

export function toLink(text) {
  let s = '';
  for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromLink(code) {
  const s = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0)));
}

// Markup characters never belong in a save. Removing them keeps a crafted link from reaching a page as HTML.
const clean = s => s.replace(/[<>"`]/g, '');
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
function cleanValue(v, depth = 0) {
  if (depth > 12) throw new Error('too deep');
  if (typeof v === 'string') return clean(v);
  if (Array.isArray(v)) return v.map(x => cleanValue(x, depth + 1));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) if (!UNSAFE.has(k)) out[clean(k)] = cleanValue(x, depth + 1);
    return out;
  }
  return v;
}

// Returns the saves, or throws an Error with a sentence for the player.
export function unpack(text) {
  let p;
  try { p = JSON.parse(text); } catch { throw new Error('This progress file or link is damaged.'); }
  if (!p || p.format !== 'retroarcade-progress' || !p.saves || typeof p.saves !== 'object') throw new Error('This is not a RetroArcade progress file.');
  if (p.version !== 1) throw new Error('This progress was saved by a newer version.');
  if (p.sum !== checksum(JSON.stringify(p.saves))) throw new Error('This progress file or link is incomplete.');
  const saves = {};
  for (const k of KEYS) {
    if (!Object.hasOwn(p.saves, k)) continue;
    const v = p.saves[k];
    if (typeof v !== 'string' || v.length > MAX_VALUE) throw new Error('This progress contains something unexpected.');
    if (PLAIN.has(k)) { saves[k] = clean(v).slice(0, 40); continue; }
    let parsed;
    try { parsed = JSON.parse(v); } catch { continue; }   // the games ignore an unreadable save too
    saves[k] = JSON.stringify(cleanValue(parsed));
  }
  return saves;
}

const count = o => o && typeof o === 'object' ? Object.keys(o).length : 0;
export function summary(saves) {
  let m = {};
  try { m = JSON.parse(saves[MAIN] || '{}') || {}; } catch {}
  return {
    name: typeof m.profile?.name === 'string' && m.profile.name !== 'GUEST' ? m.profile.name : '',
    tickets: Number(m.tickets) || 0, achievements: count(m.ach),
    scores: Object.values(m.boards || {}).reduce((n, b) => n + (Array.isArray(b) ? b.length : 0), 0),
    prizes: Array.isArray(m.prizes) ? m.prizes.length : 0, saves: Object.keys(saves).length,
  };
}

// The arcade writes a blank save the first time it opens, so a save existing does not mean anyone has played.
export function hasProgress(saves) {
  if (Object.keys(saves).some(k => k !== MAIN && k !== 'pulse:optout')) return true;
  if (!saves[MAIN]) return false;
  let m;
  try { m = JSON.parse(saves[MAIN]) || {}; } catch { return false; }
  const s = summary(saves);
  return !!(s.name || s.tickets || s.achievements || s.scores || s.prizes || Number(m.ticketsEarned) || count(m.plays) || Number(m.stats?.totalTimeSec));
}

// Backs up, writes, reads back. If anything fails, everything is put back as it was.
export function apply(storage, saves) {
  const before = collect(storage);
  if (Object.keys(before).length) storage.setItem(BACKUP_KEY, JSON.stringify({ at: new Date().toISOString(), saves: before }));
  try {
    for (const k of KEYS) {
      if (Object.hasOwn(saves, k)) storage.setItem(k, saves[k]);
      else if (k !== 'pulse:optout') storage.removeItem(k);     // never drop a privacy choice
    }
    for (const [k, v] of Object.entries(saves)) if (storage.getItem(k) !== v) throw new Error('read back differs');
  } catch {
    restore(storage, before);
    throw new Error('This browser could not store the progress. Nothing was changed.');
  }
}
export function restore(storage, before) {
  for (const k of KEYS) storage.removeItem(k);
  for (const k of KEYS) if (Object.hasOwn(before, k)) storage.setItem(k, before[k]);
}
export function undo(storage) {
  const b = JSON.parse(storage.getItem(BACKUP_KEY) || 'null');
  if (!b) return false;
  restore(storage, b.saves); storage.removeItem(BACKUP_KEY);
  return true;
}
