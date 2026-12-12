// Persistent state in localStorage. Every read is validated so a corrupt or
// hand-edited save never stops the arcade from booting.
const KEY = 'retroarcade3d_v1';
const SCHEMA_VERSION = 2;
const MAX_TICKETS = 999999;
const MAX_TICKETS_EARNED = 9999999;

const DEFAULT = () => ({
  version: SCHEMA_VERSION,
  boards: {}, ach: {}, tickets: 0, ticketsEarned: 0, prizes: [], clawInventory: {}, plays: {}, dailyDone: {}, weeklyDone: {}, gameUnlocks: {},
  profile: { name: 'GUEST', title: 'Resort Guest', joined: new Date().toISOString().slice(0, 10) },
  stats: { totalTimeSec: 0, tourneyWins: 0, winsByGame: {} },
  settings: {
    preset: null, cam: 'third', crt: true, view: null, sens: 1, envMode: 'warm', reducedMotion: false,
    volumes: {}, master: 0.9, muted: false, difficulty: 'arcade', track: 'neon-drive', jukeboxOn: true,
    poolCue: 'classic', poolTable: 'emerald', pongPaddle: 'neon-cyan', pongArena: 'neon-arena',
    avatar: { gender: 'female', outfit: 'casual', hairStyle: 'default', skinColor: '#d39f7c', hairColor: '#33241b', eyeColor: '#4a3022', clothingColor: '#1f2a44', pantsColor: '#1a2033', shoesColor: '#121214', glasses: 'none', jewelry: 'none' },
  },
});

function migrate(raw) {
  const d = DEFAULT();
  if (!raw || typeof raw !== 'object') return d;
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const num = (v, f = 0) => Number.isFinite(v) ? v : f;
  d.version = SCHEMA_VERSION;
  d.boards = {};
  for (const [k, entries] of Object.entries(obj(raw.boards))) {
    d.boards[k] = Array.isArray(entries) ? entries
      .filter(e => e && Number.isFinite(e.s))
      .map(e => ({
        n: typeof e.n === 'string' ? e.n.slice(0, 3).toUpperCase() : 'YOU',
        s: Math.min(MAX_TICKETS, Math.max(0, Math.floor(e.s))),
        d: typeof e.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.d) ? e.d : d.profile.joined,
      }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 10) : [];
  }
  d.ach = {};
  for (const [k, value] of Object.entries(obj(raw.ach))) {
    if (typeof k === 'string' && k.length > 0 && (typeof value === 'number' || typeof value === 'string')) d.ach[k] = value;
  }
  d.tickets = Math.min(999999, Math.max(0, Math.floor(num(raw.tickets))));
  d.ticketsEarned = Math.min(9999999, Math.max(d.tickets, Math.floor(num(raw.ticketsEarned))));
  d.prizes = [...new Set(Array.isArray(raw.prizes) ? raw.prizes.filter(p => typeof p === 'string') : [])];
  d.clawInventory = {};
  for (const [k, v] of Object.entries(obj(raw.clawInventory))) {
    if (typeof k === 'string' && Number.isFinite(v) && v > 0) d.clawInventory[k] = Math.floor(v);
  }
  d.plays = {};
  for (const [k, value] of Object.entries(obj(raw.plays))) d.plays[k] = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  d.dailyDone = obj(raw.dailyDone);
  d.weeklyDone = obj(raw.weeklyDone);
  d.gameUnlocks = obj(raw.gameUnlocks);
  const pr = obj(raw.profile);
  d.profile = {
    name: typeof pr.name === 'string' && pr.name.trim() ? pr.name.trim().slice(0, 16) : 'GUEST',
    title: typeof pr.title === 'string' ? pr.title.slice(0, 28) : 'Resort Guest',
    joined: typeof pr.joined === 'string' ? pr.joined : d.profile.joined,
  };
  const st = obj(raw.stats);
  d.stats = {
    totalTimeSec: Math.max(0, Math.floor(num(st.totalTimeSec))),
    tourneyWins: Math.max(0, Math.floor(num(st.tourneyWins))),
    winsByGame: {},
  };
  for (const [k, value] of Object.entries(obj(st.winsByGame))) d.stats.winsByGame[k] = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const s = obj(raw.settings);
  const sv = obj(s.volumes);
  for (const [gameId, value] of Object.entries(sv)) {
    if (!value || typeof value !== 'object') continue;
    d.settings.volumes[gameId] = {
      music: Number.isFinite(value.music) ? Math.min(1, Math.max(0, value.music)) : 0.6,
      sfx: Number.isFinite(value.sfx) ? Math.min(1, Math.max(0, value.sfx)) : 0.8,
    };
  }
  const av = obj(s.avatar);
  const color = (v, fallback) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
  d.settings.avatar = {
    ...d.settings.avatar,
    gender: av.gender === 'male' ? 'male' : 'female',
    outfit: typeof av.outfit === 'string' ? av.outfit.slice(0, 24) : d.settings.avatar.outfit,
    hairStyle: typeof av.hairStyle === 'string' ? av.hairStyle.slice(0, 24) : d.settings.avatar.hairStyle,
    skinColor: color(av.skinColor, d.settings.avatar.skinColor),
    hairColor: color(av.hairColor, d.settings.avatar.hairColor),
    eyeColor: color(av.eyeColor, d.settings.avatar.eyeColor),
    clothingColor: color(av.clothingColor, d.settings.avatar.clothingColor),
    pantsColor: color(av.pantsColor, d.settings.avatar.pantsColor),
    shoesColor: color(av.shoesColor, d.settings.avatar.shoesColor),
    glasses: typeof av.glasses === 'string' ? av.glasses.slice(0, 24) : 'none',
    jewelry: typeof av.jewelry === 'string' ? av.jewelry.slice(0, 24) : 'none',
  };
  Object.assign(d.settings, {
    preset: typeof s.preset === 'string' ? s.preset : null,
    cam: s.cam === 'first' ? 'first' : 'third',
    crt: s.crt !== false,
    view: s.view === 'full' || s.view === 'cabinet' ? s.view : null,
    sens: Math.min(3, Math.max(0.2, num(s.sens, 1))),
    envMode: ['warm', 'day', 'night'].includes(s.envMode) ? s.envMode : 'warm',
    reducedMotion: s.reducedMotion === true,
    master: Math.min(1, Math.max(0, num(s.master, 0.9))),
    muted: s.muted === true,
    difficulty: ['normal', 'arcade', 'hard'].includes(s.difficulty) ? s.difficulty : 'arcade',
    track: typeof s.track === 'string' ? s.track : 'neon-drive',
    jukeboxOn: s.jukeboxOn !== false,
    poolCue: typeof s.poolCue === 'string' ? s.poolCue : 'classic',
    poolTable: typeof s.poolTable === 'string' ? s.poolTable : 'emerald',
    pongPaddle: typeof s.pongPaddle === 'string' ? s.pongPaddle : 'neon-cyan',
    pongArena: typeof s.pongArena === 'string' ? s.pongArena : 'neon-arena',
    avatar: d.settings.avatar,
  });
  return d;
}

function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  const migrated = migrate(raw);
  try { localStorage.setItem(KEY, JSON.stringify(migrated)); } catch {}
  return migrated;
}

const data = load();
const listeners = new Set();
let writeTimer = null;

function persist() {
  clearTimeout(writeTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (error) {
    window.dispatchEvent(new CustomEvent('retroarcade3d:save-error', { detail: { message: error.message } }));
  }
  listeners.forEach(fn => fn(data));
}

export const Save = {
  data,
  onChange(fn) { listeners.add(fn); },
  get settings() { return data.settings; },
  setSetting(k, v) { data.settings[k] = v; persist(); },
  volume(gameId) {
    const v = data.settings.volumes[gameId];
    return { music: Number.isFinite(v?.music) ? v.music : 0.6, sfx: Number.isFinite(v?.sfx) ? v.sfx : 0.8 };
  },
  setVolume(gameId, channel, value) {
    const v = this.volume(gameId); v[channel] = value; data.settings.volumes[gameId] = v; persist();
  },
  board(gameId) { return (data.boards[gameId] || []).slice(); },
  hi(gameId) { return (data.boards[gameId] || [])[0]?.s || 0; },
  qualifies(gameId, score) {
    const b = data.boards[gameId] || [];
    return score > 0 && (b.length < 10 || score > b[b.length - 1].s);
  },
  submitScore(gameId, score, initials = 'YOU') {
    const b = data.boards[gameId] || [];
    const entry = { n: String(initials).slice(0, 3).toUpperCase(), s: Math.floor(score), d: new Date().toISOString().slice(0, 10) };
    b.push(entry); b.sort((a, z) => z.s - a.s);
    data.boards[gameId] = b.slice(0, 10);
    persist();
    return data.boards[gameId].indexOf(entry);
  },
  countPlay(gameId) { data.plays[gameId] = (data.plays[gameId] || 0) + 1; persist(); },
  hasAch(id) { return !!data.ach[id]; },
  unlockAch(id) { if (data.ach[id]) return false; data.ach[id] = Date.now(); persist(); return true; },
  hasUnlock(id) { return !!data.gameUnlocks[id]; },
  unlockItem(id) { if (data.gameUnlocks[id]) return false; data.gameUnlocks[id] = Date.now(); persist(); return true; },
  addTickets(n) {
    if (!Number.isSafeInteger(n) || n <= 0) return 0;
    const awarded = Math.min(n, MAX_TICKETS - data.tickets, MAX_TICKETS_EARNED - data.ticketsEarned);
    if (awarded <= 0) return 0;
    data.tickets += awarded;
    data.ticketsEarned += awarded;
    persist();
    return awarded;
  },
  spendTickets(n) {
    if (!Number.isSafeInteger(n) || n < 0 || data.tickets < n) return false;
    if (n === 0) return true;
    data.tickets -= n;
    persist();
    return true;
  },
  ownsPrize(id) { return data.prizes.includes(id); },
  addPrize(id) { if (!data.prizes.includes(id)) { data.prizes.push(id); persist(); } },
  addClawPrize(id) {
    if (!id || typeof id !== 'string') return 0;
    data.clawInventory = data.clawInventory || {};
    data.clawInventory[id] = (data.clawInventory[id] || 0) + 1;
    persist();
    return data.clawInventory[id];
  },
  getClawInventory() { return { ...(data.clawInventory || {}) }; },
  redeemPrize(prize) {
    if (!prize || typeof prize.id !== 'string' || !prize.id || this.ownsPrize(prize.id)) return false;
    const cost = prize.cost ?? 0;
    if (!Number.isSafeInteger(cost) || cost < 0) return false;
    if (data.tickets < cost) return false;
    data.tickets -= cost;
    data.prizes.push(prize.id);
    persist();
    return true;
  },
  isDailyDone(date) { return !!data.dailyDone[date]; },
  completeDaily(date, reward) {
    if (!date || data.dailyDone[date] || !Number.isSafeInteger(reward) || reward < 0) return 0;
    data.dailyDone[date] = Date.now();
    return this.addTickets(reward);
  },
  isWeeklyDone(week) { return !!data.weeklyDone[week]; },
  completeWeekly(week, reward) {
    if (!week || data.weeklyDone[week] || !Number.isSafeInteger(reward) || reward < 0) return 0;
    data.weeklyDone[week] = Date.now();
    return this.addTickets(reward);
  },
  setProfile(patch) { Object.assign(data.profile, patch); persist(); },
  recordTime(sec) { data.stats.totalTimeSec += Math.max(0, Math.floor(sec)); persist(); },
  recordWin(gameId) { data.stats.winsByGame[gameId] = (data.stats.winsByGame[gameId] || 0) + 1; persist(); },
  recordTourneyWin() { data.stats.tourneyWins = (data.stats.tourneyWins || 0) + 1; persist(); },
  resortRank() {
    const achCount = Object.keys(data.ach).length;
    const uniqueGames = Object.keys(data.plays).filter(k => !k.endsWith('_wins')).length;
    const xp = achCount * 50 + uniqueGames * 30 + Math.floor(data.ticketsEarned / 10) + (data.stats.tourneyWins || 0) * 200;
    const tiers = [
      [0, 'Resort Guest'], [300, 'Bronze Regular'], [800, 'Silver Challenger'],
      [1600, 'Gold VIP'], [3000, 'Platinum Legend'], [5000, 'Grand Resort Champion'],
    ];
    let title = tiers[0][1], nextXp = tiers[1][0];
    for (let i = 0; i < tiers.length; i++) {
      if (xp >= tiers[i][0]) { title = tiers[i][1]; nextXp = tiers[i + 1]?.[0] || xp; }
    }
    return { xp, title, nextXp, uniqueGames, achCount };
  },
  exportJSON() { return JSON.stringify(data, null, 2); },
  importJSON(str) {
    try {
      const parsed = JSON.parse(str);
      if (!parsed || typeof parsed !== 'object') return false;
      Object.assign(data, migrate(parsed));
      persist();
      return true;
    } catch { return false; }
  },
  reset() { Object.assign(data, DEFAULT()); persist(); },
};
