// 6 distinct worlds x 5 levels = 30 unique Garden of Doom levels + 12 Killer Garden plants + 8 mission types.

export const WORLDS = [
  { id: 'backyard', name: 'Suburban Backyard', sky: '#1d4a7e', fog: '#235288', lawnA: 0x3b8f64, lawnB: 0x2e7552, soil: 0x2a3548, bossName: 'Lawn-Mower Baron', bossColor: 0xd94862 },
  { id: 'cemetery', name: 'Haunted Cemetery', sky: '#0d1324', fog: '#15203c', lawnA: 0x2a5a4e, lawnB: 0x21473e, soil: 0x22283a, bossName: 'Crypt Necromancer', bossColor: 0x8b6ce0 },
  { id: 'farm', name: 'Abandoned Farm', sky: '#3c5886', fog: '#4c6896', lawnA: 0x568658, lawnB: 0x446d46, soil: 0x364254, bossName: 'Scarecrow Colossus', bossColor: 0xd7b77a },
  { id: 'swamp', name: 'Toxic Swamp', sky: '#10282c', fog: '#16343a', lawnA: 0x2d6b56, lawnB: 0x225444, soil: 0x1e2c34, bossName: 'Sludge Gator King', bossColor: 0x3ca870 },
  { id: 'carnival', name: 'Midnight Carnival', sky: '#151c42', fog: '#1c2552', lawnA: 0x35786c, lawnB: 0x285e54, soil: 0x20263e, bossName: 'Ringmaster Doom', bossColor: 0xc48b9f },
  { id: 'apocalypse', name: 'Zombie Apocalypse', sky: '#261424', fog: '#321a2e', lawnA: 0x3e4d4a, lawnB: 0x303c3a, soil: 0x1e222c, bossName: 'Omega Titan', bossColor: 0xe04862 },
];

export const PLANTS = [
  { id: 'savage_sun', name: 'Savage Sunflower', cost: 50, cd: 3.0, hp: 7, rate: 5.0, unlock: 1, color: 0xf2cb5c, desc: 'Produces +25 sun & bites nearby zombies!' },
  { id: 'cactus', name: 'Killer Cactus', cost: 75, cd: 2.5, hp: 8, rate: 1.15, unlock: 1, color: 0x2f9e66, desc: 'Cactus with attitude: fires piercing spikes' },
  { id: 'frost', name: 'Frost Fern', cost: 100, cd: 3.5, hp: 6, rate: 1.25, unlock: 1, color: 0x68b4e8, desc: 'Freezes & slows approaching zombies 55%' },
  { id: 'doomtrap', name: 'Venus Doomtrap', cost: 125, cd: 5.5, hp: 11, rate: 4.5, unlock: 2, color: 0xd9568c, desc: 'Swallows non-boss zombies whole!' },
  { id: 'toxic', name: 'Toxic Mushroom', cost: 75, cd: 3.5, hp: 6, rate: 1.5, unlock: 4, color: 0x9c6ce0, desc: 'Releases lingering poisonous clouds' },
  { id: 'orchid', name: 'Electric Orchid', cost: 150, cd: 4.5, hp: 6, rate: 1.55, unlock: 6, color: 0x72b6f0, desc: 'Electrocutes multiple zombies with chain lightning' },
  { id: 'rose', name: 'Vampire Rose', cost: 125, cd: 4.5, hp: 8, rate: 1.4, unlock: 8, color: 0xc82e5c, desc: 'Steals enemy health & heals nearby plants' },
  { id: 'coconut', name: 'Coconut Crusher', cost: 150, cd: 5.0, hp: 9, rate: 2.2, unlock: 10, color: 0x6e7d94, desc: 'Launches heavy rolling iron-shell coconuts' },
  { id: 'ivy', name: 'Thorn Ivy', cost: 100, cd: 4.0, hp: 14, rate: 2.0, unlock: 13, color: 0x297d56, desc: 'Grabs & immobilizes enemies in thorny vines' },
  { id: 'jalapeno', name: 'Jalapeno Inferno', cost: 125, cd: 6.5, hp: 99, rate: 0.75, unlock: 16, color: 0xe84a2c, desc: 'Engulfs an entire lane in roaring flames!' },
  { id: 'pumpkin', name: 'Pumpkin Cannon', cost: 175, cd: 5.5, hp: 10, rate: 2.1, unlock: 19, color: 0xe88a32, desc: 'Launches explosive pumpkins for total carnage!' },
  { id: 'melon', name: 'Angry Watermelon', cost: 200, cd: 6.0, hp: 9, rate: 1.95, unlock: 22, color: 0x369a62, desc: 'Hurls explosive fruit with massive splash' },
];

export const STAR_UPGRADES = [
  { id: 'golden_fertilizer', name: 'Golden Fertilizer', stars: 20, badge: 'Lv 23+ Tier', desc: 'Upgrades cost -15 Sun & Tier 2/3 plants gain +3 bonus HP.' },
  { id: 'solar_overcharge', name: 'Solar Overcharge', stars: 36, badge: 'Lv 25+ Tier', desc: '+50 Starting Sun & Sunflowers yield +10 bonus Sun per pulse.' },
  { id: 'reinforced_mower', name: 'Reinforced Mowers', stars: 50, badge: 'Lv 27+ Tier', desc: 'Sapphire-plated mowers survive 1 extra lane sweep.' },
  { id: 'sovereign_chorus', name: 'Sovereign Chorus', stars: 62, badge: 'Lv 30 Tier', desc: 'Doom Chorus recharges 3s faster, full-heals plants & deals 14 dmg.' },
];

export const LATE_MILESTONES = {
  23: 'Elite Vanguard',
  24: 'Twilight Siege',
  25: 'Grand Boss Showdown',
  26: 'Royal Gauntlet',
  27: 'Iron Harvest',
  28: 'Midnight Storm',
  29: 'Omega Prelude',
  30: 'Grand Garden Finale',
};

export function countStars(starsMap = {}) {
  return Object.values(starsMap).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
}

export function getActiveUpgrades(progress = {}) {
  const totalStars = countStars(progress.stars);
  const ids = new Set(STAR_UPGRADES.filter(u => totalStars >= u.stars).map(u => u.id));
  return { totalStars, ids, has: id => ids.has(id) };
}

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
  'classic',
  'rescue',
  'stampede',
  'survival',
  'takeover',
  'limited',
  'midnight',
  'mystery',
];

const OPENING_LANES = {
  classic: [2, 2, 1, 3, 0],
  rescue: [1, 3, 1, 3, 2],
  stampede: [0, 4, 1, 3, 2],
  survival: [2, 1, 3, 0, 4],
  takeover: [0, 2, 4, 1, 3],
  limited: [1, 1, 3, 3, 2],
  midnight: [4, 0, 3, 1, 2],
  mystery: [3, 1, 4, 0, 2],
  boss: [2, 0, 4, 1, 3],
};

export function levelConfig(lv) {
  const worldIdx = Math.min(5, Math.floor((lv - 1) / 5));
  const world = WORLDS[worldIdx];
  const stageInWorld = ((lv - 1) % 5) + 1;
  const isBoss = stageInWorld === 5;
  const nonBossIndex = (lv - 1) - Math.floor((lv - 1) / 5);
  const missionId = isBoss ? 'boss' : MISSION_BY_STAGE[nonBossIndex % MISSION_BY_STAGE.length];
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
    openingLanes: OPENING_LANES[missionId].map(lane => worldIdx % 2 ? 4 - lane : lane),
    obstacles: obs,
    startSun,
    setupTime: missionId === 'stampede' ? 5 : 8,
    waveCount,
    spawnInterval,
    milestone: LATE_MILESTONES[lv] || null,
  };
}

export const TUTORIAL_STEPS = [
  { id: 'sun', title: '1. Collect Sunlight', text: 'Click a glowing Sun Orb (or move cursor & press Space) to gather +25 Sun!', arrow: 'sun', voice: 'Welcome to Garden of Doom! First, click a glowing sun orb or press Space over it to collect sunlight.' },
  { id: 'plant_sun', title: '2. Plant a Sunflower', text: 'Select Savage Sunflower (☀50) and click the highlighted GREEN tile to grow sun!', arrow: 'card0', tile: [1, 2], voice: 'Great! Now select Savage Sunflower and place it on the highlighted green tile. It produces sunlight and bites nearby zombies.' },
  { id: 'plant_atk', title: '3. Defend the Lane', text: 'Select Killer Cactus (☀75) and place it on the green tile in front to stop the zombie!', arrow: 'card1', tile: [3, 2], voice: 'A zombie is approaching! Select Killer Cactus and plant it on the green tile to fire piercing spikes.' },
  { id: 'upgrade', title: '4. Upgrade a Plant', text: 'Click your Killer Cactus again (or press Space on it) to upgrade it to Tier 2 (☀75)!', arrow: 'tile', tile: [3, 2], voice: 'Click your Killer Cactus again to upgrade it to Tier 2 for faster, stronger attacks.' },
  { id: 'special', title: '5. Special Ability', text: 'Click DOOM CHORUS (or press E/F) to unleash the Giant Singing Sunflower!', arrow: 'special', voice: 'Now activate Doom Chorus to unleash the Giant Singing Sunflower and blast zombies!' },
  { id: 'shovel', title: '6. Remove a Plant', text: 'Click SHOVEL (or press R), then click any plant to remove it and refund 50% Sun.', arrow: 'shovel', voice: 'Use the Shovel tool anytime to remove a plant and recover half its sun cost.' },
  { id: 'finish', title: '7. Complete the Mission', text: 'Defeat the remaining zombies to win the tutorial!', arrow: null, voice: 'You are ready! Defeat the remaining zombies to complete your training.' },
];

export function plantPortrait(def) {
  const hex = '#' + def.color.toString(16).padStart(6, '0');
  const icons = {
    savage_sun: `<circle cx="32" cy="30" r="18" fill="${hex}" stroke="#fff" stroke-width="2"/><circle cx="32" cy="30" r="10" fill="#3c2e4a"/><circle cx="28" cy="27" r="2.2" fill="#fff"/><circle cx="36" cy="27" r="2.2" fill="#fff"/><path d="M25 34 Q32 40 39 34" stroke="#fff" stroke-width="2" fill="#260812"/>`,
    cactus: `<rect x="23" y="14" width="18" height="34" rx="9" fill="${hex}" stroke="#fff" stroke-width="2"/><rect x="13" y="22" width="10" height="12" rx="4" fill="${hex}"/><rect x="41" y="22" width="10" height="12" rx="4" fill="${hex}"/><rect x="24" y="22" width="7" height="5" fill="#111"/><rect x="33" y="22" width="7" height="5" fill="#111"/>`,
    frost: `<circle cx="32" cy="32" r="15" fill="${hex}" stroke="#fff" stroke-width="2"/><polygon points="24,18 28,8 32,18" fill="#cbd5e1"/><polygon points="32,16 36,6 40,16" fill="#cbd5e1"/><circle cx="28" cy="29" r="2.5" fill="#111"/><circle cx="37" cy="29" r="2.5" fill="#111"/>`,
    doomtrap: `<path d="M18 32 A14 14 0 0 1 46 32 Z" fill="${hex}" stroke="#fff" stroke-width="2"/><path d="M18 34 A14 14 0 0 0 46 34 Z" fill="${hex}" stroke="#fff" stroke-width="2"/><polygon points="23,32 26,37 29,32" fill="#fff"/><polygon points="31,32 34,37 37,32" fill="#fff"/><polygon points="39,32 42,37 45,32" fill="#fff"/>`,
    toxic: `<path d="M16 34 A16 16 0 0 1 48 34 Z" fill="${hex}" stroke="#fff" stroke-width="2"/><rect x="26" y="34" width="12" height="14" rx="4" fill="#cbd5e1"/><circle cx="26" cy="25" r="3" fill="#4aa878"/><circle cx="38" cy="27" r="2.5" fill="#4aa878"/>`,
    orchid: `<polygon points="32,10 46,24 40,44 24,44 18,24" fill="${hex}" stroke="#fff" stroke-width="2"/><circle cx="32" cy="28" r="7" fill="#fff"/>`,
    rose: `<circle cx="32" cy="28" r="14" fill="${hex}" stroke="#fff" stroke-width="2"/><polygon points="26,34 28,42 30,34" fill="#fff"/><polygon points="34,34 36,42 38,34" fill="#fff"/>`,
    coconut: `<circle cx="32" cy="32" r="16" fill="${hex}" stroke="#fff" stroke-width="2"/><circle cx="26" cy="28" r="2.5" fill="#111"/><circle cx="34" cy="28" r="2.5" fill="#111"/><circle cx="30" cy="35" r="3" fill="#260812"/>`,
    ivy: `<ellipse cx="32" cy="36" rx="16" ry="8" fill="${hex}" stroke="#fff" stroke-width="2"/><ellipse cx="32" cy="26" rx="12" ry="7" fill="${hex}" stroke="#fff" stroke-width="2"/>`,
    jalapeno: `<path d="M26 14 Q38 14 40 34 Q40 48 28 48 Q20 48 22 30 Z" fill="${hex}" stroke="#fff" stroke-width="2"/><circle cx="28" cy="28" r="2.2" fill="#fff"/><circle cx="35" cy="28" r="2.2" fill="#fff"/>`,
    pumpkin: `<ellipse cx="32" cy="33" rx="17" ry="14" fill="${hex}" stroke="#fff" stroke-width="2"/><polygon points="25,28 29,28 27,24" fill="#d8bd72"/><polygon points="35,28 39,28 37,24" fill="#d8bd72"/>`,
    melon: `<circle cx="32" cy="32" r="16" fill="${hex}" stroke="#fff" stroke-width="2"/><path d="M24 18 Q28 32 24 46" stroke="#184a20" stroke-width="3" fill="none"/><path d="M36 18 Q40 32 36 46" stroke="#184a20" stroke-width="3" fill="none"/>`,
  };
  return `<svg viewBox="0 0 64 56" width="44" height="38" style="display:block;margin:0 auto">${icons[def.id] || `<circle cx="32" cy="28" r="16" fill="${hex}"/>`}</svg>`;
}
