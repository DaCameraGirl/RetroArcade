// 6 distinct worlds x 5 levels = 30 unique Garden of Doom levels + 12 Killer Garden plants + 8 mission types.

export const WORLDS = [
  { id: 'backyard', name: 'Suburban Backyard', sky: '#2d70b3', fog: '#2d70b3', lawnA: 0x4cc456, lawnB: 0x3ca446, soil: 0x5c4430, bossName: 'Lawn-Mower Baron', bossColor: 0xe63946 },
  { id: 'cemetery', name: 'Haunted Cemetery', sky: '#111633', fog: '#161b3d', lawnA: 0x2f5e48, lawnB: 0x254c3a, soil: 0x353240, bossName: 'Crypt Necromancer', bossColor: 0x9b5de5 },
  { id: 'farm', name: 'Abandoned Farm', sky: '#8a4836', fog: '#8a4836', lawnA: 0x859a38, lawnB: 0x6f822d, soil: 0x6b4a2b, bossName: 'Scarecrow Colossus', bossColor: 0xff9f1c },
  { id: 'swamp', name: 'Toxic Swamp', sky: '#14382a', fog: '#184432', lawnA: 0x357a4c, lawnB: 0x28623b, soil: 0x2a3b2c, bossName: 'Sludge Gator King', bossColor: 0x52eb64 },
  { id: 'carnival', name: 'Midnight Carnival', sky: '#220b38', fog: '#2a0e44', lawnA: 0x4c2e7a, lawnB: 0x3a2260, soil: 0x281838, bossName: 'Ringmaster Doom', bossColor: 0xff4fd8 },
  { id: 'apocalypse', name: 'Zombie Apocalypse', sky: '#361218', fog: '#44161e', lawnA: 0x4c4a3a, lawnB: 0x3b392c, soil: 0x2a2422, bossName: 'Omega Titan', bossColor: 0xff3b52 },
];

export const PLANTS = [
  { id: 'savage_sun', name: 'Savage Sunflower', cost: 50, cd: 3.0, hp: 7, rate: 5.0, unlock: 1, color: 0xffdc48, desc: 'Produces +25 sun & bites nearby zombies!' },
  { id: 'cactus', name: 'Killer Cactus', cost: 75, cd: 2.5, hp: 8, rate: 1.15, unlock: 1, color: 0x42d858, desc: 'Cactus with attitude: fires piercing spikes' },
  { id: 'frost', name: 'Frost Fern', cost: 100, cd: 3.5, hp: 6, rate: 1.25, unlock: 1, color: 0x58e4ff, desc: 'Freezes & slows approaching zombies 55%' },
  { id: 'doomtrap', name: 'Venus Doomtrap', cost: 125, cd: 5.5, hp: 11, rate: 4.5, unlock: 2, color: 0xff4898, desc: 'Swallows non-boss zombies whole!' },
  { id: 'toxic', name: 'Toxic Mushroom', cost: 75, cd: 3.5, hp: 6, rate: 1.5, unlock: 4, color: 0xb058ff, desc: 'Releases lingering poisonous clouds' },
  { id: 'orchid', name: 'Electric Orchid', cost: 150, cd: 4.5, hp: 6, rate: 1.55, unlock: 6, color: 0x48f0ff, desc: 'Electrocutes multiple zombies with chain lightning' },
  { id: 'rose', name: 'Vampire Rose', cost: 125, cd: 4.5, hp: 8, rate: 1.4, unlock: 8, color: 0xd81e5b, desc: 'Steals enemy health & heals nearby plants' },
  { id: 'coconut', name: 'Coconut Crusher', cost: 150, cd: 5.0, hp: 9, rate: 2.2, unlock: 10, color: 0x8c5828, desc: 'Launches heavy rolling bowling coconuts' },
  { id: 'ivy', name: 'Thorn Ivy', cost: 100, cd: 4.0, hp: 14, rate: 2.0, unlock: 13, color: 0x2a9d48, desc: 'Grabs & immobilizes enemies in thorny vines' },
  { id: 'jalapeno', name: 'Jalapeno Inferno', cost: 125, cd: 6.5, hp: 99, rate: 0.75, unlock: 16, color: 0xff3818, desc: 'Engulfs an entire lane in roaring flames!' },
  { id: 'pumpkin', name: 'Pumpkin Cannon', cost: 175, cd: 5.5, hp: 10, rate: 2.1, unlock: 19, color: 0xff7818, desc: 'Launches explosive pumpkins for total carnage!' },
  { id: 'melon', name: 'Angry Watermelon', cost: 200, cd: 6.0, hp: 9, rate: 1.95, unlock: 22, color: 0x38c848, desc: 'Hurls explosive fruit with massive splash' },
];

export const MISSIONS = {
  classic: { id: 'classic', label: 'Garden Defense', desc: 'Hold the lawn against advancing zombie waves.' },
  rescue: { id: 'rescue', label: 'Rescue Mission', desc: 'Protect trapped garden gnomes from zombie hordes!' },
  stampede: { id: 'stampede', label: 'Zombie Stampede', desc: 'Fast-moving zombie rush — brace for speed!' },
  survival: { id: 'survival', label: 'Survival Onslaught', desc: 'Survive an enormous multi-wave zombie siege!' },
  boss: { id: 'boss', label: 'Boss Battle', desc: 'Defeat the giant mutant world boss!' },
  takeover: { id: 'takeover', label: 'Garden Takeover', desc: 'Smash zombie outposts & reclaim the yard!' },
  limited: { id: 'limited', label: 'Limited Resources', desc: 'No sky sun! Manage your tight sun budget wisely.' },
  midnight: { id: 'midnight', label: 'Midnight Massacre', desc: 'Pitch-black night! Use your cursor spotlight.' },
  mystery: { id: 'mystery', label: 'Mystery Seeds', desc: 'Randomized seed selection — adapt your strategy!' },
};

const MISSION_BY_STAGE = [
  'classic',   // lv 1
  'rescue',    // lv 2
  'stampede',  // lv 3
  'survival',  // lv 4
  'boss',      // lv 5
  'takeover',  // lv 6
  'limited',   // lv 7
  'midnight',  // lv 8
  'mystery',   // lv 9
  'boss',      // lv 10
];

export function levelConfig(lv) {
  const worldIdx = Math.min(5, Math.floor((lv - 1) / 5));
  const world = WORLDS[worldIdx];
  const stageInWorld = ((lv - 1) % 5) + 1;
  const isBoss = stageInWorld === 5;
  const missionId = isBoss ? 'boss' : MISSION_BY_STAGE[(lv - 1) % MISSION_BY_STAGE.length];
  const mission = MISSIONS[missionId];

  const obs = [];
  const obsCount = lv === 1 ? 0 : (missionId === 'takeover' ? 4 : 1 + ((lv + stageInWorld) % 4));
  const obsKinds = [
    ['boulder', 'hose'],
    ['grave', 'urn'],
    ['hay', 'scarecrow'],
    ['toxic', 'log'],
    ['balloon', 'crate'],
    ['barrel', 'crater'],
  ][worldIdx];

  for (let i = 0; i < obsCount; i++) {
    const col = missionId === 'takeover' ? 5 + (i % 3) : 3 + ((lv * 2 + i * 3) % 5);
    const lane = (lv + i * 2) % 5;
    if (!obs.some(o => o.col === col && o.lane === lane)) {
      obs.push({ col, lane, kind: missionId === 'takeover' ? 'outpost' : obsKinds[i % obsKinds.length], hp: missionId === 'takeover' ? 10 : 999 });
    }
  }

  let waveCount = 6 + lv * 2;
  let spawnInterval = Math.max(.65, 2.8 - lv * .06);
  let startSun = 150 + ((lv % 3) * 25) + worldIdx * 20;

  if (missionId === 'survival') waveCount = Math.round(waveCount * 1.65);
  if (missionId === 'stampede') {
    const perfScale = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ? 1.15 : 1.5;
    waveCount = Math.round(waveCount * perfScale);
    spawnInterval = Math.max(.42, spawnInterval * .58);
  }
  if (missionId === 'limited') startSun = 200 + worldIdx * 25;

  return {
    lv,
    worldIdx,
    world,
    stageInWorld,
    isBoss,
    missionId,
    mission,
    obstacles: obs,
    startSun,
    waveCount,
    spawnInterval,
  };
}
