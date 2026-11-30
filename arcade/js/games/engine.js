import { createSporeRunner } from './spore_runner.js';
import { createBrickBlitz } from './brick_blitz.js';
import { createRockDrift } from './rock_drift.js';
import { createOrbitSiege } from './orbit_siege.js';
import { createSwarmStrike } from './swarm_strike.js';
import { createSkyShield } from './sky_shield.js';
import { createCritterCrossing } from './critter_crossing.js';
import { createGardenWyrm } from './garden_wyrm.js';
import { createPyramidPogo } from './pyramid_pogo.js';
import { createBurrowBlaster } from './burrow_blaster.js';
import { createGirderGauntlet } from './girder_gauntlet.js';
import { createFeatherFury } from './feather_fury.js';
import { createSkyJoust } from './sky_joust.js';
import { createGardenOfDoom } from './garden_of_doom.js';
import { createWhackABot } from './whack_a_bot.js';
import { createNeonPool } from './neon_pool.js';
import { createNeonPong } from './neon_pong.js';
import { createNeonAirHockey } from './neon_air_hockey.js';
import { createCosmicPinball } from './cosmic_pinball.js';
import { createSkeeRollBlitz } from './skee_roll_blitz.js';
import { createClawCraneMania } from './claw_crane_mania.js';
import { createTurboDriftGP } from './turbo_drift_gp.js';
import { createRhythmBeatdown } from './rhythm_beatdown.js';
import { createTargetGallery } from './target_gallery.js';
import { createNeonBowling } from './neon_bowling.js';
import { createNeonShuffleboard } from './neon_shuffleboard.js';
import { createNeonHoops } from './neon_hoops.js';
import { createRoyalGreensGolf } from './royal_greens_golf.js';
import { createGrandSlamTennis } from './grand_slam_tennis.js';
import { createApexGP } from './apex_gp.js';

const REGISTRY = {
  'spore-runner': createSporeRunner,
  'brick-blitz': createBrickBlitz,
  'rock-drift': createRockDrift,
  'orbit-siege': createOrbitSiege,
  'swarm-strike': createSwarmStrike,
  'sky-shield': createSkyShield,
  'critter-crossing': createCritterCrossing,
  'garden-wyrm': createGardenWyrm,
  'pyramid-pogo': createPyramidPogo,
  'burrow-blaster': createBurrowBlaster,
  'girder-gauntlet': createGirderGauntlet,
  'feather-fury': createFeatherFury,
  'sky-joust': createSkyJoust,
  'garden-of-doom': createGardenOfDoom,
  'whack-a-bot': createWhackABot,
  'neon-pool': createNeonPool,
  'neon-pong': createNeonPong,
  'neon-air-hockey': createNeonAirHockey,
  'cosmic-pinball': createCosmicPinball,
  'skee-roll-blitz': createSkeeRollBlitz,
  'claw-crane-mania': createClawCraneMania,
  'turbo-drift-gp': createTurboDriftGP,
  'rhythm-beatdown': createRhythmBeatdown,
  'target-gallery': createTargetGallery,
  'neon-bowling': createNeonBowling,
  'neon-shuffleboard': createNeonShuffleboard,
  'neon-hoops': createNeonHoops,
  'royal-greens-golf': createRoyalGreensGolf,
  'grand-slam-tennis': createGrandSlamTennis,
  'apex-gp': createApexGP,
};

export function createGame(id, ctx) {
  const factory = REGISTRY[id];
  if (!factory) throw new Error(`Unknown cabinet ${id}`);
  return factory(ctx);
}
