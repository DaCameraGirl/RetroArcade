// Cabinet registry, achievements and prize counter stock. All names, characters
// and art are original to RetroArcade.
export const GAMES = [
  { id: 'spore-runner', title: 'SPORE RUNNER', tag: 'Glow through the mushroom maze', a: '#39ff9a', b: '#ff4fd8', ticketRate: 400, music: 'g-spore',
    controls: 'Move: arrows, WASD or stick. Eat every spore. Glow seeds let you chase the beetles.',
    ctrl: { kb: 'WASD / Arrow Keys to steer', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Left Stick' } },
  { id: 'brick-blitz', title: 'BRICK BLITZ', tag: 'Synthwave paddle smash', a: '#ff3fb4', b: '#3ff6ff', ticketRate: 500, music: 'g-brick',
    controls: 'Move: left and right or stick. Launch and lasers: Space or A.',
    ctrl: { kb: 'A/D or Left/Right · Space: Launch/Laser', mouse: 'Move paddle horizontally · Click: Launch', touch: 'Virtual Stick · A: Launch/Laser' } },
  { id: 'rock-drift', title: 'ROCK DRIFT', tag: 'Nebula asteroid run', a: '#ffb43f', b: '#7a5cff', ticketRate: 500, music: 'g-rock',
    controls: 'Rotate: left and right. Thrust: up. Fire: Space or A. Warp: X or B.',
    ctrl: { kb: 'A/D Rotate · W Thrust · Space Fire · X Warp', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire · B: Warp' } },
  { id: 'orbit-siege', title: 'ORBIT SIEGE', tag: 'Hold the lunar line', a: '#3fffd2', b: '#ff5a3f', ticketRate: 450, music: 'g-orbit',
    controls: 'Move: left and right. Fire: Space or A.',
    ctrl: { kb: 'A/D or Left/Right · Space: Fire', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire' } },
  { id: 'swarm-strike', title: 'SWARM STRIKE', tag: 'Beetle mechs dive from orbit', a: '#ffe23f', b: '#ff3f6a', ticketRate: 600, music: 'g-swarm',
    controls: 'Move: left and right. Fire: Space or A. Rescue a captured fighter to fly twin ships.',
    ctrl: { kb: 'A/D or Left/Right · Space: Fire', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire' } },
  { id: 'sky-shield', title: 'SKY SHIELD', tag: 'Guard the harbor city', a: '#3fb4ff', b: '#ffcf3f', ticketRate: 450, music: 'g-sky',
    controls: 'Aim: mouse, touch or stick. Fire from the nearest battery: click, tap or Space.',
    ctrl: { kb: 'WASD/Arrows Aim · Space: Fire', mouse: 'Move crosshair · Click: Fire', touch: 'Drag Look Zone / Stick · A: Fire' } },
  { id: 'critter-crossing', title: 'CRITTER CROSSING', tag: 'One frog, rainy neon streets', a: '#ff8a3f', b: '#3fff6a', ticketRate: 350, music: 'g-critter',
    controls: 'Hop: arrows, WASD, stick or swipe. Fill all five dens before the timer runs out.',
    ctrl: { kb: 'WASD / Arrow Keys to hop', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick / Swipe to hop' } },
  { id: 'garden-wyrm', title: 'GARDEN WYRM', tag: 'Moonlit veggie patch defense', a: '#9aff3f', b: '#c13fff', ticketRate: 450, music: 'g-wyrm',
    controls: 'Move: arrows, WASD or stick. Fire seeds: Space or A.',
    ctrl: { kb: 'WASD / Arrow Keys · Space: Fire', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire' } },
  { id: 'pyramid-pogo', title: 'PYRAMID POGO', tag: 'Bounce the sky pyramid', a: '#ff6af0', b: '#3fe1ff', ticketRate: 400, music: 'g-pogo',
    controls: 'Hop diagonally: arrows or WASD (up is up right, left is up left). Touch: tap a corner of the stick.',
    ctrl: { kb: 'WASD / Arrow Keys (Diagonal hop)', mouse: 'N/A (Keyboard or Touch)', touch: 'Tap corner of Virtual Stick' } },
  { id: 'burrow-blaster', title: 'BURROW BLASTER', tag: 'Dig deep, pump them up', a: '#ffa13f', b: '#3f9aff', ticketRate: 450, music: 'g-burrow',
    controls: 'Dig: arrows, WASD or stick. Pump: hold Space or A.',
    ctrl: { kb: 'WASD / Arrow Keys Dig · Hold Space: Pump', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · Hold A: Pump' } },
  { id: 'girder-gauntlet', title: 'GIRDER GAUNTLET', tag: 'Climb the crane tower', a: '#ff4a3f', b: '#ffe23f', ticketRate: 400, music: 'g-girder',
    controls: 'Move and climb: arrows, WASD or stick. Jump: Space or A.',
    ctrl: { kb: 'A/D Move · W/S Climb · Space: Jump', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Jump' } },
  { id: 'feather-fury', title: 'FEATHER FURY', tag: 'Slingshot physics siege', a: '#ff3b52', b: '#ffe478', ticketRate: 450, music: 'g-feather',
    controls: 'Aim: arrows, WASD or touch. Launch & bird ability: Space or A.',
    ctrl: { kb: 'W/S Angle · A/D Power · Space: Launch/Ability', mouse: 'Hold & Aim · Click: Launch/Ability', touch: 'Virtual Stick · A: Launch/Ability' } },
  { id: 'sky-joust', title: 'SKY JOUST', tag: 'Flap & lance above lava', a: '#62c8ff', b: '#ff6a8a', ticketRate: 450, music: 'g-joust',
    controls: 'Move: left and right. Flap: Space or A. Lance enemies from above, collect eggs.',
    ctrl: { kb: 'A/D or Left/Right · Space: Flap', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Flap' } },
  { id: 'garden-of-doom', title: 'GARDEN OF DOOM', tag: 'Plant, defend, survive', a: '#78ff9a', b: '#c858ff', ticketRate: 400, music: 'g-doom',
    controls: 'Cursor: arrows or WASD. Plant: Space or A. Switch card: X or B.',
    ctrl: { kb: 'WASD/Arrows · Space: Plant · X: Next Card', mouse: 'Click lawn tile to plant/upgrade · Click cards', touch: 'Tap lawn tile & portrait cards' } },
  { id: 'whack-a-bot', title: 'WHACK-A-BOT', tag: 'Bash the rogue bots', a: '#ff4fd8', b: '#3ff6ff', ticketRate: 380, music: 'g-whack',
    controls: 'Aim: mouse, touch or arrows. Whack: click, tap or Space.',
    ctrl: { kb: 'WASD/Arrows Aim · Space: Whack', mouse: 'Hover target · Click: Whack', touch: 'Virtual Stick / Tap · A: Whack' } },
  { id: 'neon-pool', title: '3D NEON POOL', tag: '2-Player or Bot billiards', a: '#3ff6ff', b: '#ffe448', ticketRate: 350, music: 'neon-drive',
    controls: 'Aim: mouse or A/D. Power: W/S. Shoot: Space or click. Switch VS BOT / 2 PLAYERS anytime.',
    ctrl: { kb: 'A/D Aim · W/S Power · Q/E/R/F Spin · C Cam · Space Shoot', mouse: 'Aim/Drag · Spin Pad · Power Slider · Click Shoot', touch: 'Stick Aim · A: Shoot/Place · HUD Buttons' } },
  { id: 'neon-pong', title: '3D PING PONG', tag: '2-Player or Bot table tennis', a: '#ff4fd8', b: '#3ff6ff', ticketRate: 350, music: 'g-brick',
    controls: 'VS BOT: Mouse or WASD/Arrows. 2 PLAYERS: P1 WASD, P2 Arrow Keys.',
    ctrl: { kb: 'Bot: WASD/Arrows+Space · 2P: P1 WASD+Space, P2 Arrows+Enter', mouse: 'Move paddle · Click: Serve & Smash', touch: 'Virtual Stick · A: Serve & Smash' } },
];

export const gameById = id => GAMES.find(g => g.id === id);

// Per game: first play, score milestone, and one skill achievement reported
// by the game through ctx.achieve(key).
const perGame = {
  'spore-runner': [['score', 10000, 'Spore Hoarder', 'Score 10,000 in Spore Runner'], ['chain', null, 'Beetle Banquet', 'Eat all four beetles on one glow seed']],
  'brick-blitz': [['score', 15000, 'Brick Breaker', 'Score 15,000 in Brick Blitz'], ['clear', null, 'Wall Down', 'Clear a full Brick Blitz wall']],
  'rock-drift': [['score', 20000, 'Space Miner', 'Score 20,000 in Rock Drift'], ['saucer', null, 'Saucer Sniper', 'Destroy a saucer in Rock Drift']],
  'orbit-siege': [['score', 8000, 'Lunar Guardian', 'Score 8,000 in Orbit Siege'], ['mystery', null, 'Mystery Solved', 'Shoot down the mystery cruiser']],
  'swarm-strike': [['score', 25000, 'Swarm Breaker', 'Score 25,000 in Swarm Strike'], ['twin', null, 'Twin Fighters', 'Rescue a captured fighter']],
  'sky-shield': [['score', 12000, 'City Defender', 'Score 12,000 in Sky Shield'], ['perfect', null, 'Not One Lost', 'Finish a Sky Shield wave with every city standing']],
  'critter-crossing': [['score', 5000, 'Night Crawler', 'Score 5,000 in Critter Crossing'], ['dens', null, 'Full House', 'Fill all five dens in one round']],
  'garden-wyrm': [['score', 12000, 'Pest Control', 'Score 12,000 in Garden Wyrm'], ['spider', null, 'Spider Swatter', 'Shoot a spider up close']],
  'pyramid-pogo': [['score', 10000, 'Pogo Pro', 'Score 10,000 in Pyramid Pogo'], ['disc', null, 'Disc Jockey', 'Lure the coil chaser off the edge']],
  'burrow-blaster': [['score', 10000, 'Deep Digger', 'Score 10,000 in Burrow Blaster'], ['rock', null, 'Rock Bottom', 'Crush an enemy with a falling rock']],
  'girder-gauntlet': [['score', 8000, 'Steel Climber', 'Score 8,000 in Girder Gauntlet'], ['rescue', null, 'Kitten Rescued', 'Reach the top of the crane tower']],
  'feather-fury': [['score', 15000, 'Slingshot Ace', 'Score 15,000 in Feather Fury'], ['stars', null, 'Three-Star Siege', 'Earn 3 stars on a Feather Fury level']],
  'sky-joust': [['score', 15000, 'Sky Lancer', 'Score 15,000 in Sky Joust'], ['egg', null, 'Egg Collector', 'Collect 10 eggs in one run']],
  'garden-of-doom': [['score', 10000, 'Garden Guardian', 'Score 10,000 in Garden of Doom'], ['wave', null, 'Doom Repelled', 'Survive a full wave']],
  'whack-a-bot': [['score', 12000, 'Mallet Master', 'Score 12,000 in Whack-A-Bot'], ['combo', null, 'Bot Basher', 'Reach a 10-whack combo']],
  'neon-pool': [['score', 1200, 'Pool Shark', 'Score 1,200 in 3D Neon Pool'], ['clear', null, 'Table Run', 'Clear a rack in 3D Neon Pool']],
  'neon-pong': [['score', 1000, 'Paddle Pro', 'Score 1,000 in 3D Ping Pong'], ['win', null, 'Match Point', 'Win a 3D Ping Pong match']],
};

export const ACHIEVEMENTS = [];
for (const g of GAMES) {
  ACHIEVEMENTS.push({ id: `${g.id}:play`, game: g.id, name: `${g.title.split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')} Rookie`, desc: `Play ${g.title}` });
  for (const [kind, val, name, desc] of perGame[g.id]) ACHIEVEMENTS.push({ id: `${g.id}:${kind}`, game: g.id, kind, val, name, desc });
}
ACHIEVEMENTS.push(
  { id: 'lobby:all', name: 'Floor Walker', desc: 'Play all 17 cabinets' },
  { id: 'lobby:dj', name: 'House DJ', desc: 'Pick a song on the jukebox' },
  { id: 'lobby:prize', name: 'Prize Winner', desc: 'Redeem your first prize' },
  { id: 'lobby:collector', name: 'Collector', desc: 'Own five prizes' },
  { id: 'lobby:tickets', name: 'Ticket Tycoon', desc: 'Earn 1,000 tickets in total' },
  { id: 'lobby:fame', name: 'Hall of Fame', desc: 'Get a top score on any leaderboard' },
);

// Prizes appear on the counter shelves, trophy room, or unlock avatar gear & music.
export const PRIZES = [
  { id: 'duck', name: 'Rubber Duck', desc: 'A squeaky sidekick for the shelf', cost: 40, model: 'duck', h: 0.22, cat: 'collectible' },
  { id: 'rabbit', name: 'Bunny Mascot', desc: 'Waves at you from the counter', cost: 90, model: 'rabbit', h: 0.38, cat: 'collectible' },
  { id: 'chicken', name: 'Clucky Figure', desc: 'Pecks when you walk by', cost: 120, model: 'chicken', h: 0.3, cat: 'collectible' },
  { id: 'cat', name: 'Arcade Cat', desc: 'Naps beside the jukebox', cost: 160, model: 'cat', h: 0.3, spot: 'jukebox', cat: 'collectible' },
  { id: 'birb', name: 'Birb Plush', desc: 'Round, fluffy and judgmental', cost: 200, model: 'birb', h: 0.3, cat: 'collectible' },
  { id: 'shoes-neon', name: 'Neon Kicks', desc: 'Glowing cyan & magenta arcade sneakers', cost: 110, cat: 'gear', gear: { shoesColor: '#3ff6ff' } },
  { id: 'glasses-vr', name: 'Cyber Visor', desc: 'Exclusive glowing VR arcade visor', cost: 180, cat: 'gear', gear: { glasses: 'vr' } },
  { id: 'hair-crown', name: 'Champion Crown', desc: 'Golden arcade crown hairstyle accessory', cost: 260, cat: 'gear', gear: { hairStyle: 'crown' } },
  { id: 'jewelry-star', name: 'Starlight Medallion', desc: 'Glowing neon star necklace', cost: 140, cat: 'gear', gear: { jewelry: 'star' } },
  { id: 'outfit-cyber', name: 'Cyber Neon Jacket', desc: 'Exclusive glowing neon-trimmed outfit', cost: 220, cat: 'gear', gear: { outfit: 'cyber' } },
  { id: 'track-heart', name: 'Song: High Score Heart', desc: 'Unlocks a jukebox song', cost: 150, track: 'high-score-heart', cat: 'music' },
  { id: 'track-midnight', name: 'Song: Midnight Joystick', desc: 'Unlocks a jukebox song', cost: 250, track: 'midnight-joystick', cat: 'music' },
  { id: 'trophy-garden', name: 'Garden Guardian Trophy', desc: 'Golden sunflower trophy for your Trophy Room', cost: 300, cat: 'trophy', model: 'plant', h: 0.45 },
  { id: 'trophy-bot', name: 'Bot Basher Trophy', desc: 'Golden mech trophy for your Trophy Room', cost: 320, cat: 'trophy', model: 'robot', h: 0.45 },
  { id: 'trophy-pool', name: '8-Ball Champion Trophy', desc: 'Golden billiards trophy for your Trophy Room', cost: 280, cat: 'trophy', model: 'pool', h: 0.42 },
  { id: 'trophy-pong', name: 'Table Tennis Cup', desc: 'Golden ping pong cup for your Trophy Room', cost: 280, cat: 'trophy', model: 'pong', h: 0.42 },
  { id: 'dragon', name: 'Dragon Trophy', desc: 'The grand prize. Hovers over the counter', cost: 600, model: 'dragon', h: 0.6, spot: 'top', cat: 'trophy' },
  { id: 'neon-gold', name: 'Gold Neon Trim', desc: 'Turns every cabinet edge gold', cost: 400, trim: '#ffd23f', cat: 'music' },
];

export const DAILY_CHALLENGES = [
  { id: 'dc-spore', game: 'spore-runner', title: 'Spore Dash', desc: 'Score 2,500+ in Spore Runner', targetScore: 2500, reward: 120 },
  { id: 'dc-doom', game: 'garden-of-doom', title: 'Lawn Defender', desc: 'Score 800+ in Garden of Doom', targetScore: 800, reward: 150 },
  { id: 'dc-feather', game: 'feather-fury', title: 'Siege Ace', desc: 'Score 1,500+ in Feather Fury', targetScore: 1500, reward: 140 },
  { id: 'dc-whack', game: 'whack-a-bot', title: 'Mallet Blitz', desc: 'Score 1,800+ in Whack-A-Bot', targetScore: 1800, reward: 130 },
  { id: 'dc-brick', game: 'brick-blitz', title: 'Neon Smash', desc: 'Score 2,000+ in Brick Blitz', targetScore: 2000, reward: 120 },
  { id: 'dc-pool', game: 'neon-pool', title: 'Pool Shark', desc: 'Score 600+ in 3D Neon Pool', targetScore: 600, reward: 140 },
  { id: 'dc-pong', game: 'neon-pong', title: 'Paddle Ace', desc: 'Score 500+ in 3D Ping Pong', targetScore: 500, reward: 140 },
];

export function getDailyChallenge() {
  const day = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < day.length; i++) hash = (hash * 31 + day.charCodeAt(i)) >>> 0;
  const ch = DAILY_CHALLENGES[hash % DAILY_CHALLENGES.length];
  return { ...ch, date: day };
}
