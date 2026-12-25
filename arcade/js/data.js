// Cabinet registry, achievements and prize counter stock. All names, characters
// and art are original to RetroArcade.
export const GAMES = [
  { id: 'spore-runner', title: 'SPORE RUNNER', tag: 'Glow through the mushroom maze', a: '#6fae8c', b: '#c48b9f', ticketRate: 400, music: 'g-spore',
    controls: 'Move: arrows, WASD or stick. Eat every spore. Glow seeds let you chase the beetles.',
    ctrl: { kb: 'WASD / Arrow Keys to steer', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Left Stick' } },
  { id: 'brick-blitz', title: 'BRICK BLITZ', tag: 'Synthwave paddle smash', a: '#b86a82', b: '#8fb3d9', ticketRate: 500, music: 'g-brick',
    controls: 'Move: left and right or stick. Launch and lasers: Space or A.',
    ctrl: { kb: 'A/D or Left/Right · Space: Launch/Laser', mouse: 'Move paddle horizontally · Click: Launch', touch: 'Virtual Stick · A: Launch/Laser' } },
  { id: 'rock-drift', title: 'ROCK DRIFT', tag: 'Nebula asteroid run', a: '#ffb43f', b: '#8d88c9', ticketRate: 500, music: 'g-rock',
    controls: 'Rotate: left and right. Thrust: up. Fire: Space or A. Warp: X or B.',
    ctrl: { kb: 'A/D Rotate · W Thrust · Space Fire · X Warp', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire · B: Warp' } },
  { id: 'orbit-siege', title: 'ORBIT SIEGE', tag: 'Hold the lunar line', a: '#74b3a5', b: '#ff5a3f', ticketRate: 450, music: 'g-orbit',
    controls: 'Move: left and right. Fire: Space or A.',
    ctrl: { kb: 'A/D or Left/Right · Space: Fire', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire' } },
  { id: 'swarm-strike', title: 'SWARM STRIKE', tag: 'Beetle mechs dive from orbit', a: '#ffe23f', b: '#ff3f6a', ticketRate: 600, music: 'g-swarm',
    controls: 'Move: left and right. Fire: Space or A. Rescue a captured fighter to fly twin ships.',
    ctrl: { kb: 'A/D or Left/Right · Space: Fire', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Fire' } },
  { id: 'sky-shield', title: 'SKY SHIELD', tag: 'Guard the harbor city', a: '#3fb4ff', b: '#ffcf3f', ticketRate: 450, music: 'g-sky',
    controls: 'Aim: mouse, touch or stick. Fire from the nearest battery: click, tap or Space.',
    ctrl: { kb: 'WASD/Arrows Aim · Space: Fire', mouse: 'Move crosshair · Click: Fire', touch: 'Drag Look Zone / Stick · A: Fire' } },
  { id: 'critter-crossing', title: 'CRITTER CROSSING', tag: 'One frog, rainy city streets', a: '#ff8a3f', b: '#6fae8c', ticketRate: 350, music: 'g-critter',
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
  { id: 'whack-a-bot', title: 'WHACK-A-BOT', tag: 'Bash the rogue bots', a: '#c48b9f', b: '#8fb3d9', ticketRate: 380, music: 'g-whack',
    controls: 'Aim: mouse, touch or arrows. Whack: click, tap or Space.',
    ctrl: { kb: 'WASD/Arrows Aim · Space: Whack', mouse: 'Hover target · Click: Whack', touch: 'Virtual Stick / Tap · A: Whack' } },
  { id: 'neon-pool', title: 'GRAND BILLIARDS', tag: '2-Player or Bot billiards', a: '#8fb3d9', b: '#d8bd72', ticketRate: 350, music: 'neon-drive',
    controls: 'Aim: mouse or A/D. Power: W/S. Shoot: Space or click. Switch VS BOT / 2 PLAYERS anytime.',
    ctrl: { kb: 'A/D Aim · W/S Power · Q/E/R/F Spin · C Cam · Space Shoot', mouse: 'Aim/Drag · Spin Pad · Power Slider · Click Shoot', touch: 'Stick Aim · A: Shoot/Place · HUD Buttons' } },
  { id: 'neon-pong', title: '3D PING PONG', tag: '2-Player or Bot table tennis', a: '#c48b9f', b: '#8fb3d9', ticketRate: 350, music: 'g-brick',
    controls: 'VS BOT: Mouse or WASD/Arrows. 2 PLAYERS: P1 WASD, P2 Arrow Keys.',
    ctrl: { kb: 'Bot: WASD/Arrows+Space · 2P: P1 WASD+Space, P2 Arrows+Enter', mouse: 'Move paddle · Click: Serve & Smash', touch: 'Virtual Stick · A: Serve & Smash' } },
  { id: 'neon-air-hockey', title: 'GRAND AIR HOCKEY', tag: '2-Player or Bot glowing puck duel', a: '#8fb3d9', b: '#c48b9f', ticketRate: 380, music: 'g-hockey',
    controls: 'Move mallet: Mouse or WASD/Arrows. First to 7 goals wins.',
    ctrl: { kb: 'WASD / Arrow Keys to glide · Space: Power Strike', mouse: 'Move mallet · Click: Power Strike', touch: 'Virtual Stick · A: Power Strike' } },
  { id: 'cosmic-pinball', title: 'COSMIC PINBALL', tag: '3D chrome bumpers & multiball', a: '#c48b9f', b: '#d8bd72', ticketRate: 420, music: 'g-pinball',
    controls: 'Left Flipper: A/Left. Right Flipper: D/Right. Plunger: Space.',
    ctrl: { kb: 'A/Left & D/Right Flippers · Space: Launch', mouse: 'Click Left/Right side for Flippers', touch: 'Stick Left/Right · A: Launch' } },
  { id: 'skee-roll-blitz', title: 'SKEE-ROLL BLITZ', tag: 'Roll for gilded multiplier rings', a: '#d8bd72', b: '#8fb3d9', ticketRate: 360, music: 'g-skee',
    controls: 'Aim at the rings. Adjust release position and power, then roll.',
    ctrl: { kb: 'A/D Aim · Shift+A/D Move release · W/S Power · Space Roll', mouse: 'Point at the rings · Click Roll', touch: 'Target, Release and Power sliders · Roll' } },
  { id: 'claw-crane-mania', title: 'CLAW CRANE MANIA', tag: 'Grab 3D plushies & rare trophies', a: '#ff6af0', b: '#6fae8c', ticketRate: 350, music: 'g-claw',
    controls: 'Move Claw: WASD/Arrows. Drop & Grab: Space or A.',
    ctrl: { kb: 'WASD / Arrows Move Claw · Space: Drop Claw', mouse: 'N/A (Keyboard or Touch)', touch: 'Virtual Stick · A: Drop Claw' } },
  { id: 'memory-matrix', title: 'MEMORY MATRIX', tag: 'Recall the crystal sequence', a: '#4f7df3', b: '#d8bd72', ticketRate: 420, music: 'g-orbit',
    controls: 'Watch the tiles light up, then repeat the sequence. Aim: mouse, touch or arrows. Select: click, tap or Space.',
    ctrl: { kb: 'WASD/Arrows Move Cursor · Space: Select Tile', mouse: 'Click a tile', touch: 'Tap a tile' } },
  { id: 'rhythm-beatdown', title: 'RHYTHM BEATDOWN', tag: 'Play the four-lane theater stage', a: '#6fae8c', b: '#c48b9f', ticketRate: 420, music: 'g-rhythm',
    controls: 'Hit Lanes 1-4: A, S, D, F or Arrow Keys.',
    ctrl: { kb: 'A / S / D / F (or Left/Down/Up/Right)', mouse: 'Use lane keys', touch: 'Tap the four lane pads as notes reach the rings' } },
  { id: 'target-gallery', title: 'LASER TARGET GALLERY', tag: 'Track the pop-up targets and beat the clock', a: '#8fb3d9', b: '#ff4a3f', ticketRate: 420, music: 'g-gallery',
    controls: 'Aim: Mouse or WASD. Fire Laser: Click or Space.',
    ctrl: { kb: 'WASD/Arrows Aim · Space: Fire', mouse: 'Aim Crosshair · Click: Fire', touch: 'Stick/Drag · A: Fire' } },
  { id: 'neon-bowling', title: 'CHAMPIONSHIP BOWLING', tag: 'Spin-controlled 3D strikes', a: '#d8bd72', b: '#c48b9f', ticketRate: 380, music: 'g-bowl',
    controls: 'Position & Spin: A/D. Bowl: Space or Click.',
    ctrl: { kb: 'A/D Aim & Spin · Space: Bowl', mouse: 'Aim · Click: Bowl', touch: 'Virtual Stick · A: Bowl' } },
  { id: 'neon-shuffleboard', title: 'GRAND SHUFFLEBOARD', tag: 'Salted wood puck precision', a: '#8fb3d9', b: '#d8bd72', ticketRate: 360, music: 'g-shuffle',
    controls: 'Aim: A/D or Mouse. Power: W/S. Slide: Space or Click.',
    ctrl: { kb: 'A/D Aim · W/S Power · Space: Slide', mouse: 'Aim · Click: Slide', touch: 'Virtual Stick · A: Slide' } },
  { id: 'neon-hoops', title: 'GRAND HOOPS BASKETBALL', tag: 'Arcade shooting & 3-point challenges', a: '#ff7a2f', b: '#8fb3d9', ticketRate: 320, music: 'g-hoops',
    controls: 'Aim: A/D or Mouse. Hold & Release Space/Click to shoot.',
    ctrl: { kb: 'A/D Aim · Hold/Release Space: Shoot · 1/2/3 Mode', mouse: 'Aim Hoop · Hold/Release Click: Shoot', touch: 'Virtual Stick · Hold/Release A: Shoot' } },
  { id: 'royal-greens-golf', title: 'ROYAL GREENS GOLF', tag: '9-hole championship 3D links & range', a: '#6fae8c', b: '#d8bd72', ticketRate: 300, music: 'g-golf',
    controls: 'Aim: A/D or Mouse. Club: Q/E. Swing: Hold/Release Space or Click.',
    ctrl: { kb: 'A/D Aim · Q/E Club · Hold/Release Space: Swing', mouse: 'Aim · Hold/Release Click: Swing', touch: 'Virtual Stick · Hold/Release A: Swing' } },
  { id: 'grand-slam-tennis', title: 'GRAND SLAM TENNIS', tag: '3D stadium court singles & tutorials', a: '#d8bd72', b: '#6fae8c', ticketRate: 320, music: 'g-tennis',
    controls: 'Move: WASD/Arrows or Mouse. Swing/Serve: Space/Click. Lob/Slice: X/Right-Click.',
    ctrl: { kb: 'WASD/Arrows Move · Space: Forehand/Serve · X: Lob/Slice', mouse: 'Move · Click: Swing · Right-Click: Lob', touch: 'Virtual Stick · A: Swing · B: Lob' } },
  { id: 'apex-gp', title: 'APEX GRAND PRIX', tag: '4-circuit 3D motorsport simulator', a: '#8fb3d9', b: '#ef4444', ticketRate: 400, music: 'g-drift',
    controls: 'Throttle/Brake: W/S or Up/Down. Steer: A/D or Left/Right. Boost: Space. Cam: C.',
    ctrl: { kb: 'W/S Throttle/Brake · A/D Steer · Space: Nitro · C: Cockpit/Chase', mouse: 'Hold Click: Nitro Boost', touch: 'Stick to steer/brake · A: Throttle · B: Nitro · Tap camera to switch' } },
];

// Grand art direction: cabinet accents are jewel tones, never neon. Saturation
// is capped, oranges move to champagne gold (muted orange reads as brown), and
// lightness stays in a range that reads on dark lacquer.
function refineAccent(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let h = 0, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h >= 12 && h < 48) h = 42;
  s = Math.min(s, h === 42 ? .52 : .42);
  const L = Math.min(.68, Math.max(.56, l));
  const c = (1 - Math.abs(2 * L - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = L - c / 2;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
for (const game of GAMES) { game.a = refineAccent(game.a); game.b = refineAccent(game.b); }

// Games with a dedicated room, court, table or pavilion. They are reached at
// their facility only, never duplicated as an ordinary cabinet.
export const FACILITY_GAME_IDS = new Set(['neon-pool', 'neon-pong', 'neon-bowling', 'neon-hoops', 'royal-greens-golf', 'grand-slam-tennis', 'apex-gp']);
for (const game of GAMES) game.facility = FACILITY_GAME_IDS.has(game.id);
export const CABINET_GAMES = GAMES.filter(g => !g.facility);
// Retired duplicate games. Their saved scores stay in storage untouched.
export const RETIRED_GAMES = { 'turbo-drift-gp': { reason: 'Duplicated the Apex Grand Prix motorsport pavilion', replacedBy: 'memory-matrix' } };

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
  'neon-pool': [['score', 1200, 'Pool Shark', 'Score 1,200 in Grand Billiards'], ['clear', null, 'Table Run', 'Clear a rack in Grand Billiards'], ['9ball', null, 'Nine-Ball Ace', 'Win a rack of 9-Ball'], ['break', null, 'Break & Run', 'Pocket a ball on the break']],
  'neon-pong': [['score', 1000, 'Paddle Pro', 'Score 1,000 in 3D Ping Pong'], ['win', null, 'Match Point', 'Win a 3D Ping Pong match']],
  'neon-air-hockey': [['score', 1400, 'Puck Master', 'Score 1,400 in Grand Air Hockey'], ['win', null, 'Hat Trick', 'Win a Grand Air Hockey match']],
  'cosmic-pinball': [['score', 8000, 'Pinball Wizard', 'Score 8,000 in Cosmic Pinball'], ['multiball', null, 'Multiball Mania', 'Trigger multiball in Cosmic Pinball']],
  'skee-roll-blitz': [['score', 3000, 'Ring Sniper', 'Score 3,000 in Skee-Roll Blitz'], ['bullseye', null, '100-Point Roll', 'Hit the top ring in Skee-Roll Blitz']],
  'claw-crane-mania': [['score', 1500, 'Claw Legend', 'Score 1,500 in Claw Crane Mania'], ['grab', null, 'Lucky Grab', 'Grab a rare prize in Claw Crane Mania']],
  'memory-matrix': [['score', 4000, 'Total Recall', 'Score 4,000 in Memory Matrix'], ['recall', null, 'Crystal Mind', 'Clear round 5 in Memory Matrix']],
  'rhythm-beatdown': [['score', 4000, 'Synth Maestro', 'Score 4,000 in Rhythm Beatdown'], ['combo', null, 'Beat Streak', 'Hit a 15-note combo in Rhythm Beatdown']],
  'target-gallery': [['score', 3500, 'Sharpshooter', 'Score 3,500 in Laser Target Gallery'], ['gold', null, 'Gold Mech Hit', 'Blast a golden target in Laser Target Gallery']],
  'neon-bowling': [['score', 1500, 'Kingpin', 'Score 1,500 in Championship Bowling'], ['strike', null, 'Perfect Strike', 'Bowl a strike in Championship Bowling'], ['turkey', null, 'Turkey Time', 'Bowl 3 strikes in a row'], ['champ', null, 'Alley Champion', 'Win the Bowling Tournament']],
  'neon-shuffleboard': [['score', 1200, 'Wax Master', 'Score 1,200 in Grand Shuffleboard'], ['hanger', null, 'Edge Hanger', 'Score 300+ in one Shuffleboard frame']],
  'neon-hoops': [['score', 1500, 'Swish Master', 'Score 1,500 in Grand Hoops Basketball'], ['streak', null, 'On Fire!', 'Drain 5 shots in a row in Grand Hoops']],
  'royal-greens-golf': [['score', 1200, 'Clubhouse Ace', 'Score 1,200 in Royal Greens Golf'], ['birdie', null, 'Under Par', 'Score a Birdie or Eagle in Royal Greens Golf']],
  'grand-slam-tennis': [['score', 1400, 'Court Champion', 'Score 1,400 in Grand Slam Tennis'], ['win', null, 'Grand Slam', 'Win a match in Grand Slam Tennis']],
  'apex-gp': [['score', 3000, 'Podium Finish', 'Score 3,000 in Apex Grand Prix'], ['win', null, 'Checkered Flag', 'Win a race in Apex Grand Prix']],
};

export const ACHIEVEMENTS = [];
for (const g of GAMES) {
  ACHIEVEMENTS.push({ id: `${g.id}:play`, game: g.id, name: `${g.title.split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')} Rookie`, desc: `Play ${g.title}` });
  for (const [kind, val, name, desc] of perGame[g.id]) ACHIEVEMENTS.push({ id: `${g.id}:${kind}`, game: g.id, kind, val, name, desc });
}
ACHIEVEMENTS.push(
  { id: 'lobby:all', name: 'Floor Walker', desc: 'Play all 30 games' },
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
  { id: 'shoes-neon', name: 'Ivory Court Sneakers', desc: 'Clean leather sneakers for the resort floor', cost: 110, cat: 'gear', gear: { shoesColor: '#f2f2f0' } },
  { id: 'glasses-vr', name: 'Smoked Glass Visor', desc: 'Sleek wraparound visor in smoked glass', cost: 180, cat: 'gear', gear: { glasses: 'vr' } },
  { id: 'hair-crown', name: 'Champion Crown', desc: 'Golden arcade crown hairstyle accessory', cost: 260, cat: 'gear', gear: { hairStyle: 'crown' } },
  { id: 'jewelry-star', name: 'Starlight Pendant', desc: 'Gold chain with a crystal pendant', cost: 140, cat: 'gear', gear: { jewelry: 'star' } },
  { id: 'outfit-cyber', name: 'Evening Suit', desc: 'Tailored suit for the Grand Salon', cost: 220, cat: 'gear', gear: { outfit: 'smart' } },
  { id: 'track-heart', name: 'Song: High Score Heart', desc: 'Unlocks a jukebox song', cost: 150, track: 'high-score-heart', cat: 'music' },
  { id: 'track-midnight', name: 'Song: Midnight Joystick', desc: 'Unlocks a jukebox song', cost: 250, track: 'midnight-joystick', cat: 'music' },
  { id: 'trophy-garden', name: 'Garden Guardian Trophy', desc: 'Golden sunflower trophy for your Trophy Room', cost: 300, cat: 'trophy', model: 'plant', h: 0.45 },
  { id: 'trophy-bot', name: 'Bot Basher Trophy', desc: 'Golden mech trophy for your Trophy Room', cost: 320, cat: 'trophy', model: 'robot', h: 0.45 },
  { id: 'trophy-pool', name: '8-Ball Champion Trophy', desc: 'Golden billiards trophy for your Trophy Room', cost: 280, cat: 'trophy', model: 'pool', h: 0.42 },
  { id: 'trophy-pong', name: 'Table Tennis Cup', desc: 'Golden ping pong cup for your Trophy Room', cost: 280, cat: 'trophy', model: 'pong', h: 0.42 },
  { id: 'trophy-hockey', name: 'Air Hockey Crown', desc: 'Polished championship puck trophy for your Trophy Room', cost: 300, cat: 'trophy', model: 'pool', h: 0.44 },
  { id: 'trophy-hoops', name: 'Grand Hoops MVP Trophy', desc: 'Golden basketball trophy for your Trophy Room', cost: 320, cat: 'trophy', model: 'pool', h: 0.44 },
  { id: 'trophy-golf', name: 'Royal Greens Claret Jug', desc: 'Championship golf trophy for your Trophy Room', cost: 340, cat: 'trophy', model: 'pong', h: 0.45 },
  { id: 'trophy-tennis', name: 'Grand Slam Silver Cup', desc: 'Championship tennis trophy for your Trophy Room', cost: 340, cat: 'trophy', model: 'pong', h: 0.45 },
  { id: 'trophy-bowling', name: 'Golden Kingpin Trophy', desc: 'Championship bowling trophy for your Trophy Room', cost: 320, cat: 'trophy', model: 'pong', h: 0.45 },
  { id: 'trophy-apex', name: 'Apex Grand Prix Cup', desc: 'Motorsport Pavilion championship trophy', cost: 360, cat: 'trophy', model: 'dragon', h: 0.48 },
  { id: 'trophy-resort', name: 'Grand Resort Crown', desc: 'Ultimate RetroArcade Resort Champion trophy', cost: 550, cat: 'trophy', model: 'dragon', h: 0.55 },
  { id: 'secret-token', name: 'Golden Master Token', desc: 'Rare arcade legend collectible', cost: 500, cat: 'trophy', model: 'dragon', h: 0.5 },
  { id: 'dragon', name: 'Dragon Trophy', desc: 'The grand prize. Hovers over the counter', cost: 600, model: 'dragon', h: 0.6, spot: 'top', cat: 'trophy' },
  { id: 'neon-gold', name: 'Gold Cabinet Trim', desc: 'Turns every cabinet edge gold', cost: 400, trim: '#ffd23f', cat: 'music' },
];

export const DAILY_CHALLENGES = [
  { id: 'dc-spore', game: 'spore-runner', title: 'Spore Dash', desc: 'Score 2,500+ in Spore Runner', targetScore: 2500, reward: 120 },
  { id: 'dc-brick', game: 'brick-blitz', title: 'Grand Smash', desc: 'Score 2,000+ in Brick Blitz', targetScore: 2000, reward: 120 },
  { id: 'dc-rock', game: 'rock-drift', title: 'Asteroid Ace', desc: 'Score 3,000+ in Rock Drift', targetScore: 3000, reward: 130 },
  { id: 'dc-orbit', game: 'orbit-siege', title: 'Lunar Hold', desc: 'Score 1,500+ in Orbit Siege', targetScore: 1500, reward: 125 },
  { id: 'dc-swarm', game: 'swarm-strike', title: 'Swarm Buster', desc: 'Score 3,000+ in Swarm Strike', targetScore: 3000, reward: 140 },
  { id: 'dc-sky', game: 'sky-shield', title: 'Harbor Guard', desc: 'Score 2,000+ in Sky Shield', targetScore: 2000, reward: 130 },
  { id: 'dc-critter', game: 'critter-crossing', title: 'Pond Hopper', desc: 'Score 1,000+ in Critter Crossing', targetScore: 1000, reward: 120 },
  { id: 'dc-wyrm', game: 'garden-wyrm', title: 'Patch Protector', desc: 'Score 2,000+ in Garden Wyrm', targetScore: 2000, reward: 130 },
  { id: 'dc-pogo', game: 'pyramid-pogo', title: 'Pyramid Hop', desc: 'Score 1,500+ in Pyramid Pogo', targetScore: 1500, reward: 120 },
  { id: 'dc-burrow', game: 'burrow-blaster', title: 'Deep Blaster', desc: 'Score 2,000+ in Burrow Blaster', targetScore: 2000, reward: 130 },
  { id: 'dc-girder', game: 'girder-gauntlet', title: 'Steel Climber', desc: 'Score 1,500+ in Girder Gauntlet', targetScore: 1500, reward: 125 },
  { id: 'dc-feather', game: 'feather-fury', title: 'Siege Ace', desc: 'Score 1,500+ in Feather Fury', targetScore: 1500, reward: 140 },
  { id: 'dc-joust', game: 'sky-joust', title: 'Sky Lancer', desc: 'Score 2,000+ in Sky Joust', targetScore: 2000, reward: 135 },
  { id: 'dc-doom', game: 'garden-of-doom', title: 'Lawn Defender', desc: 'Score 800+ in Garden of Doom', targetScore: 800, reward: 150 },
  { id: 'dc-whack', game: 'whack-a-bot', title: 'Mallet Blitz', desc: 'Score 1,800+ in Whack-A-Bot', targetScore: 1800, reward: 130 },
  { id: 'dc-pool', game: 'neon-pool', title: 'Pool Shark', desc: 'Score 600+ in Grand Billiards', targetScore: 600, reward: 140 },
  { id: 'dc-pong', game: 'neon-pong', title: 'Paddle Ace', desc: 'Score 500+ in 3D Ping Pong', targetScore: 500, reward: 140 },
  { id: 'dc-hockey', game: 'neon-air-hockey', title: 'Puck Blitz', desc: 'Score 800+ in Grand Air Hockey', targetScore: 800, reward: 145 },
  { id: 'dc-pinball', game: 'cosmic-pinball', title: 'Flipper Frenzy', desc: 'Score 2,500+ in Cosmic Pinball', targetScore: 2500, reward: 140 },
  { id: 'dc-skee', game: 'skee-roll-blitz', title: 'Ring Master', desc: 'Score 1,200+ in Skee-Roll Blitz', targetScore: 1200, reward: 130 },
  { id: 'dc-claw', game: 'claw-crane-mania', title: 'Claw Striker', desc: 'Score 600+ in Claw Crane Mania', targetScore: 600, reward: 135 },
  { id: 'dc-matrix', game: 'memory-matrix', title: 'Sharp Recall', desc: 'Score 1,500+ in Memory Matrix', targetScore: 1500, reward: 140 },
  { id: 'dc-rhythm', game: 'rhythm-beatdown', title: 'Synth Star', desc: 'Score 1,500+ in Rhythm Beatdown', targetScore: 1500, reward: 140 },
  { id: 'dc-gallery', game: 'target-gallery', title: 'Laser Ace', desc: 'Score 1,400+ in Laser Target Gallery', targetScore: 1400, reward: 140 },
  { id: 'dc-bowl', game: 'neon-bowling', title: 'Strike King', desc: 'Score 600+ in Championship Bowling', targetScore: 600, reward: 135 },
  { id: 'dc-shuffle', game: 'neon-shuffleboard', title: 'Wax Slider', desc: 'Score 500+ in Grand Shuffleboard', targetScore: 500, reward: 130 },
  { id: 'dc-hoops', game: 'neon-hoops', title: 'Downtown Swish', desc: 'Score 600+ in Grand Hoops Basketball', targetScore: 600, reward: 145 },
  { id: 'dc-golf', game: 'royal-greens-golf', title: 'Fairway Ace', desc: 'Score 500+ in Royal Greens Golf', targetScore: 500, reward: 150 },
  { id: 'dc-tennis', game: 'grand-slam-tennis', title: 'Match Winner', desc: 'Score 600+ in Grand Slam Tennis', targetScore: 600, reward: 145 },
  { id: 'dc-apex', game: 'apex-gp', title: 'Checkered Flag', desc: 'Score 2,500+ in Apex Grand Prix', targetScore: 2500, reward: 160 },
];

export const WEEKLY_CHALLENGES = [
  { id: 'wc-bowling', game: 'neon-bowling', title: 'Weekly Bowling Open', desc: 'Score 1,200+ in Championship Bowling', targetScore: 1200, reward: 350 },
  { id: 'wc-pool', game: 'neon-pool', title: 'Weekly Billiards Masters', desc: 'Score 1,000+ in 8-Ball or 9-Ball Pool', targetScore: 1000, reward: 350 },
  { id: 'wc-apex', game: 'apex-gp', title: 'Weekly Grand Prix', desc: 'Score 3,500+ in Apex Grand Prix', targetScore: 3500, reward: 400 },
  { id: 'wc-doom', game: 'garden-of-doom', title: 'Weekly Doom Siege', desc: 'Score 2,500+ in Garden of Doom', targetScore: 2500, reward: 380 },
];

export const TOURNAMENTS = [
  { id: 'tourney-pool', game: 'neon-pool', title: '8-BALL CHAMPIONSHIP', trophyId: 'trophy-pool', reward: 350,
    rounds: [
      { name: 'Quarterfinal', bot: 'Rookie Bot', difficulty: 'easy', targetScore: 400 },
      { name: 'Semifinal', bot: 'Pro Bot', difficulty: 'hard', targetScore: 750 },
      { name: 'Championship Final', bot: 'Grandmaster Bot', difficulty: 'expert', targetScore: 1000 },
    ] },
  { id: 'tourney-pong', game: 'neon-pong', title: 'TABLE TENNIS OPEN', trophyId: 'trophy-pong', reward: 350,
    rounds: [
      { name: 'Quarterfinal', bot: 'Club Bot', difficulty: 'easy', targetScore: 300 },
      { name: 'Semifinal', bot: 'Spin Bot', difficulty: 'hard', targetScore: 600 },
      { name: 'Championship Final', bot: 'Ace Bot', difficulty: 'expert', targetScore: 900 },
    ] },
  { id: 'tourney-hockey', game: 'neon-air-hockey', title: 'GRAND PUCK CUP', trophyId: 'trophy-hockey', reward: 380,
    rounds: [
      { name: 'Quarterfinal', bot: 'Rink Bot', difficulty: 'easy', targetScore: 500 },
      { name: 'Semifinal', bot: 'Turbo Bot', difficulty: 'hard', targetScore: 900 },
      { name: 'Championship Final', bot: 'Cyber Striker', difficulty: 'expert', targetScore: 1200 },
    ] },
  { id: 'tourney-bowling', game: 'neon-bowling', title: 'CHAMPIONSHIP BOWLING CLASSIC', trophyId: 'trophy-bowling', reward: 400,
    rounds: [
      { name: 'Quarterfinal', bot: 'Rookie Riley', difficulty: 'easy', targetScore: 800 },
      { name: 'Semifinal', bot: 'Pro Vance', difficulty: 'medium', targetScore: 1200 },
      { name: 'Championship Final', bot: 'Champ Sterling', difficulty: 'hard', targetScore: 1600 },
    ] },
  { id: 'tourney-apex', game: 'apex-gp', title: 'APEX MOTORSPORT SERIES', trophyId: 'trophy-apex', reward: 450,
    rounds: [
      { name: 'Qualifier Heat', bot: 'Harbor Grid', difficulty: 'rookie', targetScore: 1800 },
      { name: 'Grand Semifinal', bot: 'Canyon Grid', difficulty: 'pro', targetScore: 2600 },
      { name: 'Resort Grand Prix', bot: 'Speedway Masters', difficulty: 'master', targetScore: 3400 },
    ] },
  { id: 'tourney-tennis', game: 'grand-slam-tennis', title: 'GRAND SLAM INVITATIONAL', trophyId: 'trophy-tennis', reward: 400,
    rounds: [
      { name: 'Quarterfinal', bot: 'Club Challenger', difficulty: 'easy', targetScore: 500 },
      { name: 'Semifinal', bot: 'Baseline Ace', difficulty: 'medium', targetScore: 800 },
      { name: 'Championship Final', bot: 'Grand Slam Pro', difficulty: 'hard', targetScore: 1100 },
    ] },
];

export function getDailyChallenge() {
  const day = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < day.length; i++) hash = (hash * 31 + day.charCodeAt(i)) >>> 0;
  const ch = DAILY_CHALLENGES[hash % DAILY_CHALLENGES.length];
  return { ...ch, date: day };
}

export function getWeeklyChallenge() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((now - start) / 86400000) + start.getUTCDay() + 1) / 7);
  const key = `${now.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const ch = WEEKLY_CHALLENGES[hash % WEEKLY_CHALLENGES.length];
  return { ...ch, week: key };
}

// Every area of the resort across both pages, for the resort map, the casino directory and
// ?area= arrivals (lounge.html?area=casino-observatory, ./?area=bowling). Positions are floor
// points (x, y, z) on that area's page.
export const RESORT_AREAS = [
  { id: 'main', page: 'arcade', name: 'Main Arcade Hall', desc: '30 cabinets, the Prize Counter and the jukebox', pos: [3.5, 0, 7] },
  { id: 'bowling', page: 'arcade', name: 'Championship Bowling Alley', desc: 'Hardwood lanes, ten-frame scoring, AI and two-player', pos: [-6.5, 0, -13.6] },
  { id: 'motorsport', page: 'arcade', name: 'Motorsport Pavilion', desc: 'Apex Grand Prix circuits and racing cockpits', pos: [6.5, 0, -14.2] },
  { id: 'billiards', page: 'arcade', name: 'Executive Billiards Club', desc: '8-Ball and 9-Ball, table tennis and the lounge', pos: [12.5, 0, 1.5] },
  { id: 'sports', page: 'arcade', name: 'Sports Pavilion', desc: 'Grand Hoops, Royal Greens Golf and Grand Slam Tennis', pos: [-12.5, 0, 4.4] },
  { id: 'casino-atrium', page: 'casino', name: 'Casino Atrium and Grand Bar', desc: 'The marble atrium, the bar and the arcade doorway', pos: [0, 0, 8.2] },
  { id: 'casino-slots', page: 'casino', name: 'Grand Slot Lounge', desc: 'Twelve classic & exotic slot cabinets', pos: [-15, 0, -1.2] },
  { id: 'casino-exotic', page: 'casino', name: 'Exotic 3D Slot Salon', desc: 'Nine signature themed 3D slot worlds in the dedicated north wing', pos: [0, 0, -16.2] },
  { id: 'casino-salon', page: 'casino', name: 'The Grand Salon', desc: 'Aurora Cascade, Lantern Festival and Lucky Carousel', pos: [-14.4, 0, 5.3] },
  { id: 'casino-tables', page: 'casino', name: 'Card and Table Salon', desc: 'Video poker, draw poker, blackjack, sic bo and roulette', pos: [4.6, 0, 2.1] },
  { id: 'casino-observatory', page: 'casino', name: 'The Observatory', desc: "Grand Hold'em, Grand Craps and the Starfall Peg Board", pos: [14, 0, 0] },
];
// URL of an area on the other page, keeping the current query (qa, preset and so on).
export function areaHref(area) {
  const params = new URLSearchParams(location.search);
  params.delete('chooseAvatar'); params.delete('from');
  params.set('area', area.id);
  return (area.page === 'casino' ? 'lounge.html?' : './?') + params;
}

