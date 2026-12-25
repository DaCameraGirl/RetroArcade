// Web Audio engine. All music and effects are original and synthesized here.
// Music tracks are rendered once into a looping buffer and played by a single
// persistent source (After Dark lesson: no per-note node churn during play).
// Channels: master -> limiter, with music, sfx and ambience gains under it.

const TAU = Math.PI * 2;
let ctx = null, master, limiter, musicBus, sfxBus, ambBus, zoneGain;
const buffers = new Map();
const musicCache = new Map();
let music = { id: null, src: null, gain: null };
let ambSrc = null;

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

function osc(wave, phase) {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'square': return p < 0.5 ? 1 : -1;
    case 'pulse25': return p < 0.25 ? 1 : -1;
    case 'pulse12': return p < 0.125 ? 1 : -1;
    case 'saw': return 2 * p - 1;
    case 'tri': return 1 - 4 * Math.abs(p - 0.5);
    case 'sine': return Math.sin(TAU * p);
    default: return p < 0.5 ? 1 : -1;
  }
}

// ---------- Sound effects ----------
// Each effect: segments of { wave, f0, f1, dur, vol, noise, vib, slide:'exp'|'lin', arp:[semitones], decay }
const SFX = {
  coin:      [{ wave: 'square', f0: 988, f1: 988, dur: 0.07, vol: .35 }, { wave: 'square', f0: 1319, f1: 1319, dur: 0.28, vol: .35, decay: 3 }],
  start:     [{ wave: 'pulse25', f0: 523, f1: 523, dur: .09, vol: .3, arp: [0, 4, 7, 12, 16, 19, 24], arpRate: .045, }, { wave: 'pulse25', f0: 1046, f1: 1046, dur: .3, vol: .3, decay: 3 }],
  select:    [{ wave: 'square', f0: 660, f1: 880, dur: 0.06, vol: .22 }],
  back:      [{ wave: 'square', f0: 660, f1: 440, dur: 0.08, vol: .22 }],
  shoot:     [{ wave: 'square', f0: 1400, f1: 300, dur: 0.12, vol: .22, slide: 'exp' }],
  laser:     [{ wave: 'saw', f0: 2200, f1: 400, dur: 0.18, vol: .18, slide: 'exp' }],
  pew:       [{ wave: 'pulse25', f0: 1800, f1: 600, dur: 0.09, vol: .2, slide: 'exp' }],
  hit:       [{ wave: 'square', f0: 300, f1: 90, dur: 0.12, vol: .3, noise: .5, slide: 'exp' }],
  explode:   [{ wave: 'noise', f0: 1, f1: 1, dur: 0.55, vol: .55, decay: 4, lp: 0.25 }],
  bigExplode:[{ wave: 'noise', f0: 1, f1: 1, dur: 1.2, vol: .7, decay: 2.6, lp: 0.12 }, ],
  pop:       [{ wave: 'square', f0: 200, f1: 1200, dur: 0.05, vol: .3 }, { wave: 'noise', f0: 1, f1: 1, dur: .18, vol: .35, decay: 6, lp: .5 }],
  pickup:    [{ wave: 'square', f0: 880, f1: 880, dur: .05, vol: .25 }, { wave: 'square', f0: 1320, f1: 1760, dur: .12, vol: .25 }],
  power:     [{ wave: 'pulse25', f0: 300, f1: 1200, dur: .45, vol: .25, vib: 18, slide: 'lin' }],
  chomp:     [{ wave: 'tri', f0: 520, f1: 260, dur: .06, vol: .35 }],
  chomp2:    [{ wave: 'tri', f0: 300, f1: 560, dur: .06, vol: .35 }],
  jump:      [{ wave: 'square', f0: 300, f1: 900, dur: .16, vol: .22, slide: 'exp' }],
  bounce:    [{ wave: 'square', f0: 440, f1: 440, dur: .05, vol: .25, decay: 4 }],
  bounce2:   [{ wave: 'square', f0: 660, f1: 660, dur: .05, vol: .25, decay: 4 }],
  brick:     [{ wave: 'pulse25', f0: 1046, f1: 1046, dur: .07, vol: .22, decay: 5 }],
  thud:      [{ wave: 'sine', f0: 160, f1: 40, dur: .25, vol: .6, slide: 'exp' }, { wave: 'noise', f0: 1, f1: 1, dur: .1, vol: .2, decay: 8, lp: .2 }],
  die:       [{ wave: 'square', f0: 880, f1: 110, dur: .9, vol: .3, vib: 9, slide: 'lin' }],
  levelup:   [{ wave: 'pulse25', f0: 523, f1: 523, dur: .7, vol: .28, arp: [0, 4, 7, 12, 7, 12, 16, 19, 24], arpRate: .075 }],
  extra:     [{ wave: 'square', f0: 784, f1: 784, dur: .9, vol: .25, arp: [0, 12, 0, 12, 7, 19, 7, 19], arpRate: .1 }],
  warn:      [{ wave: 'square', f0: 220, f1: 220, dur: .5, vol: .22, vib: 6, vibDepth: .15 }],
  zap:       [{ wave: 'saw', f0: 120, f1: 1800, dur: .25, vol: .2, slide: 'exp' }],
  whoosh:    [{ wave: 'noise', f0: 1, f1: 1, dur: .5, vol: .25, attack: .25, lp: .08 }],
  ticket:    [{ wave: 'square', f0: 1568, f1: 1568, dur: .035, vol: .15, decay: 6 }],
  step:      [{ wave: 'noise', f0: 1, f1: 1, dur: .06, vol: .08, decay: 10, lp: .1 }],
  pump:      [{ wave: 'noise', f0: 1, f1: 1, dur: .14, vol: .25, attack: .08, lp: .35 }, { wave: 'sine', f0: 200, f1: 320, dur: .1, vol: .15 }],
  ufo:       [{ wave: 'tri', f0: 600, f1: 600, dur: .6, vol: .2, vib: 7, vibDepth: .25 }],
  thrust:    [{ wave: 'noise', f0: 1, f1: 1, dur: .12, vol: .14, lp: .06 }],
  hop:       [{ wave: 'square', f0: 500, f1: 760, dur: .07, vol: .2 }],
  splash:    [{ wave: 'noise', f0: 1, f1: 1, dur: .45, vol: .35, decay: 4, lp: .45 }],
  honk:      [{ wave: 'square', f0: 330, f1: 330, dur: .22, vol: .18 }, { wave: 'square', f0: 262, f1: 262, dur: .3, vol: .18 }],
  siren:     [{ wave: 'tri', f0: 700, f1: 1100, dur: .5, vol: .18, vib: 3, vibDepth: .2 }],
  march0:    [{ wave: 'square', f0: 98, f1: 92, dur: .1, vol: .35 }],
  march1:    [{ wave: 'square', f0: 87, f1: 82, dur: .1, vol: .35 }],
  march2:    [{ wave: 'square', f0: 78, f1: 73, dur: .1, vol: .35 }],
  march3:    [{ wave: 'square', f0: 73, f1: 69, dur: .1, vol: .35 }],
  dive:      [{ wave: 'square', f0: 1500, f1: 400, dur: .5, vol: .15, vib: 20, slide: 'lin' }],
  capture:   [{ wave: 'saw', f0: 200, f1: 600, dur: 1.0, vol: .18, vib: 12, vibDepth: .3 }],
  freeze:    [{ wave: 'tri', f0: 1800, f1: 2400, dur: .35, vol: .15, vib: 30, vibDepth: .1 }],
  tick:      [{ wave: 'square', f0: 2000, f1: 2000, dur: .02, vol: .12 }],
  denied:    [{ wave: 'square', f0: 180, f1: 160, dur: .25, vol: .25 }],
  cheer:     [{ wave: 'pulse25', f0: 784, f1: 784, dur: 1.2, vol: .22, arp: [0, 4, 7, 12, 16, 12, 7, 4, 0, 4, 7, 12, 19, 24], arpRate: .08 }],
  poolCue:   [{ wave: 'noise', f0: 1, f1: 1, dur: .028, vol: .32, decay: 16, lp: .45 }, { wave: 'tri', f0: 620, f1: 210, dur: .055, vol: .28, decay: 14 }],
  poolClack: [{ wave: 'sine', f0: 2100, f1: 980, dur: .042, vol: .34, decay: 18 }, { wave: 'tri', f0: 3100, f1: 1400, dur: .03, vol: .22, decay: 20 }],
  poolCushion:[{ wave: 'sine', f0: 165, f1: 62, dur: .085, vol: .34, decay: 11 }, { wave: 'noise', f0: 1, f1: 1, dur: .06, vol: .18, decay: 12, lp: .18 }],
  poolPocket:[{ wave: 'sine', f0: 260, f1: 95, dur: .12, vol: .32, decay: 8 }, { wave: 'noise', f0: 1, f1: 1, dur: .14, vol: .22, decay: 9, lp: .24 }],
  pongHit:   [{ wave: 'tri', f0: 820, f1: 310, dur: .042, vol: .32, decay: 15 }, { wave: 'noise', f0: 1, f1: 1, dur: .025, vol: .18, decay: 18, lp: .48 }],
  pongSmash: [{ wave: 'saw', f0: 1180, f1: 260, dur: .075, vol: .34, decay: 11 }, { wave: 'noise', f0: 1, f1: 1, dur: .05, vol: .28, decay: 14, lp: .62 }],
  pongBounce:[{ wave: 'sine', f0: 1680, f1: 1120, dur: .028, vol: .24, decay: 20 }],
  pongNet:   [{ wave: 'noise', f0: 1, f1: 1, dur: .048, vol: .22, decay: 14, lp: .3 }],
  // Grand Salon slots: soft mechanical reel thunks, glassy chimes and warm bells.
  salonSpin:      [{ wave: 'noise', f0: 1, f1: 1, dur: .18, vol: .16, attack: .06, lp: .12 }, { wave: 'tri', f0: 392, f1: 523, dur: .12, vol: .14, decay: 5 }],
  salonStop:      [{ wave: 'sine', f0: 190, f1: 70, dur: .07, vol: .38, decay: 10 }, { wave: 'noise', f0: 1, f1: 1, dur: .04, vol: .14, decay: 16, lp: .3 }],
  salonTeaseRise: [{ wave: 'tri', f0: 330, f1: 990, dur: .9, vol: .13, vib: 9, vibDepth: .03, slide: 'exp' }],
  salonTease:     [{ wave: 'sine', f0: 160, f1: 60, dur: .1, vol: .42, decay: 8 }, { wave: 'tri', f0: 1319, f1: 1319, dur: .35, vol: .16, decay: 5 }],
  salonWin:       [{ wave: 'sine', f0: 1047, f1: 1047, dur: .5, vol: .2, arp: [0, 4, 7, 12], arpRate: .07, decay: 2 }],
  salonCascadeWin:[{ wave: 'sine', f0: 1175, f1: 1175, dur: .42, vol: .2, arp: [0, 7, 12, 16], arpRate: .06, decay: 2.4 }],
  salonShatter:   [{ wave: 'noise', f0: 1, f1: 1, dur: .22, vol: .2, decay: 7, lp: .85 }, { wave: 'sine', f0: 2637, f1: 3520, dur: .16, vol: .1, decay: 6 }],
  salonLand:      [{ wave: 'sine', f0: 220, f1: 90, dur: .08, vol: .28, decay: 9 }],
  salonExpand:    [{ wave: 'tri', f0: 262, f1: 1047, dur: .5, vol: .17, slide: 'exp', vib: 14, vibDepth: .02 }, { wave: 'sine', f0: 1568, f1: 1568, dur: .3, vol: .12, decay: 4 }],
  salonFeature:   [{ wave: 'tri', f0: 523, f1: 523, dur: 1.0, vol: .2, arp: [0, 4, 7, 11, 12, 16, 19, 24], arpRate: .09, decay: 1.2 }],
  salonRespin:    [{ wave: 'noise', f0: 1, f1: 1, dur: .3, vol: .1, attack: .1, lp: .15 }],
  salonLock:      [{ wave: 'sine', f0: 880, f1: 880, dur: .06, vol: .26 }, { wave: 'sine', f0: 1320, f1: 1320, dur: .32, vol: .22, decay: 4 }],
  salonCollect:   [{ wave: 'sine', f0: 1760, f1: 1760, dur: .09, vol: .16, decay: 6 }],
  salonClick:     [{ wave: 'tri', f0: 2400, f1: 1800, dur: .018, vol: .2 }],
  salonResult:    [{ wave: 'sine', f0: 784, f1: 784, dur: .7, vol: .2, arp: [0, 4, 7, 12, 16], arpRate: .09, decay: 1.6 }],
  salonJackpot:   [{ wave: 'tri', f0: 523, f1: 523, dur: 1.8, vol: .24, arp: [0, 4, 7, 12, 16, 19, 24, 19, 16, 24, 28, 31, 36], arpRate: .11, decay: .9 }],
  // Grand Salon machine palettes: glass and starlight (Aurora), gongs and temple bells (Lantern),
  // band-organ pipes and brass (Carousel).
  auroraDrop:     [{ wave: 'sine', f0: 1568, f1: 2349, dur: .5, vol: .1, arp: [0, 7, 12, 19], arpRate: .08, decay: 3 }, { wave: 'noise', f0: 1, f1: 1, dur: .35, vol: .05, attack: .08, lp: .9 }],
  auroraLand:     [{ wave: 'sine', f0: 2093, f1: 1976, dur: .12, vol: .14, decay: 9 }, { wave: 'sine', f0: 3136, f1: 3136, dur: .08, vol: .05, decay: 12 }],
  auroraWin:      [{ wave: 'sine', f0: 1319, f1: 1319, dur: .7, vol: .18, arp: [0, 5, 9, 12, 17], arpRate: .07, decay: 1.8, vib: 6, vibDepth: .01 }],
  auroraCascade:  [{ wave: 'sine', f0: 1568, f1: 1568, dur: .55, vol: .17, arp: [0, 7, 12, 19], arpRate: .055, decay: 2.2 }],
  auroraShatter:  [{ wave: 'noise', f0: 1, f1: 1, dur: .3, vol: .16, decay: 6, lp: .95 }, { wave: 'sine', f0: 3520, f1: 4699, dur: .25, vol: .08, decay: 5 }],
  auroraStar:     [{ wave: 'sine', f0: 2637, f1: 2637, dur: .6, vol: .14, decay: 2.5, vib: 5, vibDepth: .02 }],
  auroraComets:   [{ wave: 'tri', f0: 392, f1: 1568, dur: 1.1, vol: .14, slide: 'exp', vib: 7, vibDepth: .03 }, { wave: 'sine', f0: 2093, f1: 2093, dur: .9, vol: .08, arp: [0, 4, 7, 11, 14], arpRate: .12, decay: 1.5 }],
  auroraWarp:     [{ wave: 'noise', f0: 1, f1: 1, dur: 1.3, vol: .14, attack: .7, lp: .5 }, { wave: 'saw', f0: 110, f1: 880, dur: 1.2, vol: .06, slide: 'exp', lp: .25 }],
  lanternStop:    [{ wave: 'sine', f0: 150, f1: 95, dur: .12, vol: .34, decay: 8 }, { wave: 'tri', f0: 587, f1: 587, dur: .08, vol: .06, decay: 12 }],
  lanternWin:     [{ wave: 'tri', f0: 587, f1: 587, dur: .8, vol: .18, arp: [0, 2, 4, 7, 9, 12], arpRate: .09, decay: 1.6 }],
  lanternGong:    [{ wave: 'sine', f0: 98, f1: 92, dur: 1.6, vol: .34, decay: 1.4, vib: 3, vibDepth: .01 }, { wave: 'sine', f0: 247, f1: 233, dur: 1.2, vol: .1, decay: 2 }, { wave: 'noise', f0: 1, f1: 1, dur: .12, vol: .1, decay: 10, lp: .4 }],
  lanternDragon:  [{ wave: 'saw', f0: 82, f1: 196, dur: 1.0, vol: .1, slide: 'exp', lp: .2, vib: 6, vibDepth: .04 }, { wave: 'tri', f0: 659, f1: 659, dur: 1.0, vol: .12, arp: [0, 2, 4, 7, 9, 12, 14, 16], arpRate: .11, decay: 1.2 }],
  lanternDoors:   [{ wave: 'noise', f0: 1, f1: 1, dur: .7, vol: .12, attack: .2, lp: .08 }, { wave: 'sine', f0: 73, f1: 65, dur: .9, vol: .3, decay: 2 }],
  lanternChest:   [{ wave: 'sine', f0: 1175, f1: 1175, dur: .45, vol: .16, arp: [0, 4, 7, 12], arpRate: .05, decay: 3 }, { wave: 'noise', f0: 1, f1: 1, dur: .15, vol: .08, decay: 9, lp: .6 }],
  carouselStop:   [{ wave: 'sine', f0: 240, f1: 120, dur: .07, vol: .34, decay: 10 }, { wave: 'square', f0: 1046, f1: 1046, dur: .05, vol: .04, decay: 14 }],
  carouselWin:    [{ wave: 'square', f0: 523, f1: 523, dur: .75, vol: .07, arp: [0, 4, 7, 12, 7, 12, 16], arpRate: .08, decay: 1.8, lp: .35 }, { wave: 'tri', f0: 1046, f1: 1046, dur: .6, vol: .1, arp: [0, 4, 7, 12], arpRate: .08, decay: 2 }],
  cardDeal:       [{ wave: 'noise', f0: 1, f1: 1, dur: .09, vol: .16, decay: 14, lp: .75 }, { wave: 'sine', f0: 1400, f1: 900, dur: .05, vol: .03, decay: 18 }],
  cardFlip:       [{ wave: 'noise', f0: 1, f1: 1, dur: .06, vol: .12, decay: 18, lp: .55 }, { wave: 'tri', f0: 880, f1: 1320, dur: .06, vol: .04, decay: 16 }],
  diceRattle:     [{ wave: 'noise', f0: 1, f1: 1, dur: .5, vol: .1, lp: .35, arp: [0, 5, 0, 7, 0, 3], arpRate: .06, decay: 3 }, { wave: 'sine', f0: 300, f1: 180, dur: .08, vol: .18, decay: 12 }],
  diceLand:       [{ wave: 'sine', f0: 210, f1: 120, dur: .1, vol: .3, decay: 11 }, { wave: 'noise', f0: 1, f1: 1, dur: .07, vol: .1, decay: 16, lp: .5 }],
  pegTick:        [{ wave: 'sine', f0: 2349, f1: 2200, dur: .07, vol: .09, decay: 22 }, { wave: 'tri', f0: 4698, f1: 4698, dur: .03, vol: .02, decay: 30 }],
  starPocket:     [{ wave: 'sine', f0: 784, f1: 784, dur: .7, vol: .16, arp: [0, 4, 7, 12, 16], arpRate: .07, decay: 2.2 }],
  pokerChips:     [{ wave: 'noise', f0: 1, f1: 1, dur: .14, vol: .14, decay: 12, lp: .9, arp: [0, 3, 0], arpRate: .04 }, { wave: 'sine', f0: 3136, f1: 3136, dur: .05, vol: .04, decay: 20 }],
  carouselOrgan:  [{ wave: 'square', f0: 392, f1: 392, dur: 1.2, vol: .06, arp: [0, 4, 7, 4, 0, 4, 7, 12], arpRate: .14, decay: 1, lp: .3, vib: 5, vibDepth: .01 }, { wave: 'tri', f0: 196, f1: 196, dur: 1.2, vol: .08, arp: [0, 0, 7, 7], arpRate: .28, decay: 1 }],
  // Exotic 3D Slot Salon synthesized chime signatures (unique scale & timbre per theme).
  slotGarden:     [{ wave: 'sine', f0: 523, f1: 523, dur: .42, vol: .14, arp: [0, 4, 7, 11, 14], arpRate: .07, decay: 2.8 }],
  slotParadise:   [{ wave: 'tri', f0: 587, f1: 587, dur: .38, vol: .14, arp: [0, 5, 9, 12, 17], arpRate: .065, decay: 2.6 }],
  slotSovereign:  [{ wave: 'sine', f0: 440, f1: 440, dur: .44, vol: .13, arp: [0, 7, 12, 19], arpRate: .08, decay: 2.4 }, { wave: 'tri', f0: 880, f1: 880, dur: .14, vol: .08, decay: 6 }],
  slotPharaoh:    [{ wave: 'tri', f0: 392, f1: 392, dur: .46, vol: .15, arp: [0, 1, 4, 5, 7, 8, 12], arpRate: .06, decay: 2.5 }],
  slotAtlantis:   [{ wave: 'sine', f0: 330, f1: 330, dur: .5, vol: .14, arp: [0, 3, 7, 10, 15], arpRate: .085, vib: 6, vibDepth: .02, decay: 2.2 }],
  slotNebula:     [{ wave: 'sine', f0: 659, f1: 659, dur: .52, vol: .12, arp: [0, 7, 14, 19, 24], arpRate: .08, vib: 4, vibDepth: .015, decay: 2.0 }],
  slotCaldera:    [{ wave: 'saw', f0: 196, f1: 196, dur: .42, vol: .09, arp: [0, 3, 6, 12], arpRate: .085, lp: .28, decay: 2.8 }, { wave: 'noise', f0: 1, f1: 1, dur: .18, vol: .09, decay: 5, lp: .2 }],
  slotImperial:   [{ wave: 'tri', f0: 523, f1: 523, dur: .48, vol: .15, arp: [0, 2, 4, 7, 9, 12], arpRate: .065, decay: 2.4 }],
  slotGlacier:    [{ wave: 'sine', f0: 1046, f1: 1046, dur: .45, vol: .11, arp: [0, 7, 12, 16, 19], arpRate: .075, decay: 3.0 }],
  slotRainforest: [{ wave: 'tri', f0: 440, f1: 440, dur: .42, vol: .14, arp: [0, 4, 5, 9, 12], arpRate: .065, decay: 2.8 }],
  slotCrown:      [{ wave: 'pulse25', f0: 392, f1: 392, dur: .5, vol: .10, arp: [0, 4, 7, 12, 16], arpRate: .08, decay: 2.4 }],
  slotDeco:       [{ wave: 'square', f0: 494, f1: 494, dur: .44, vol: .09, arp: [0, 3, 7, 10, 14], arpRate: .07, lp: .38, decay: 2.6 }],
};

function renderSfx(segments) {
  const sr = ctx.sampleRate;
  const total = segments.reduce((a, s) => a + s.dur, 0);
  const out = new Float32Array(Math.ceil(total * sr) + 64);
  let offset = 0, phase = 0, lp = 0, noiseVal = 0, noiseCount = 0;
  const r = rng(7);
  for (const s of segments) {
    const n = Math.floor(s.dur * sr);
    for (let i = 0; i < n; i++) {
      const t = i / n, sec = i / sr;
      let f = s.slide === 'exp' ? s.f0 * Math.pow(s.f1 / s.f0, t) : s.f0 + (s.f1 - s.f0) * t;
      if (s.arp) { const step = Math.floor(sec / (s.arpRate || .05)) % s.arp.length; f = s.f0 * Math.pow(2, s.arp[step] / 12); }
      if (s.vib) f *= 1 + Math.sin(TAU * s.vib * sec) * (s.vibDepth || 0.04);
      let v;
      if (s.wave === 'noise') {
        if (noiseCount-- <= 0) { noiseVal = r() * 2 - 1; noiseCount = 1; }
        const k = s.lp || 1; lp += (noiseVal - lp) * k; v = lp * (1 / Math.sqrt(k)) * 0.6;
      } else {
        phase += f / sr; v = osc(s.wave, phase);
        if (s.noise) v = v * (1 - s.noise) + (r() * 2 - 1) * s.noise;
      }
      let env = 1;
      const atk = s.attack || 0.004;
      if (sec < atk) env = sec / atk;
      if (s.decay) env *= Math.exp(-s.decay * t * 2);
      env *= Math.min(1, (n - i) / (sr * 0.008));
      out[offset + i] += v * env * s.vol;
    }
    offset += n;
  }
  const buf = ctx.createBuffer(1, out.length, sr);
  buf.copyToChannel(out, 0);
  return buf;
}

// ---------- Music ----------
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

// Original compositions described as generator settings. Melodies come from a
// seeded phrase builder (AABA phrasing over the progression), so each is unique.
export const TRACKS = [
  { id: 'neon-drive', title: 'Grand Drive', bpm: 118, root: 45, scale: 'minor', prog: [0, 5, 2, 6], lead: 'pulse25', bass: 'octave', drum: 'four', seed: 11, jukebox: true },
  { id: 'arcade-after-hours', title: 'Arcade After Hours', bpm: 96, root: 43, scale: 'dorian', prog: [0, 3, 0, 4], lead: 'tri', bass: 'walk', drum: 'half', seed: 23, jukebox: true },
  { id: 'token-rush', title: 'Token Rush', bpm: 150, root: 48, scale: 'major', prog: [0, 4, 5, 3], lead: 'square', bass: 'driving', drum: 'fast', seed: 37, jukebox: true },
  { id: 'starlight-carpet', title: 'Starlight Carpet', bpm: 104, root: 41, scale: 'lydian', prog: [0, 1, 4, 0], lead: 'pulse12', bass: 'octave', drum: 'four', seed: 51, jukebox: true },
  { id: 'high-score-heart', title: 'High Score Heart', bpm: 132, root: 46, scale: 'mixolydian', prog: [0, 6, 3, 4], lead: 'pulse25', bass: 'driving', drum: 'four', seed: 67, jukebox: true, prize: 'track-heart' },
  { id: 'midnight-joystick', title: 'Midnight Joystick', bpm: 88, root: 40, scale: 'harmonic', prog: [0, 5, 3, 4], lead: 'saw', bass: 'walk', drum: 'half', seed: 79, jukebox: true, prize: 'track-midnight' },
  { id: 'pixel-sunset', title: 'Pixel Sunset', bpm: 112, root: 44, scale: 'major', prog: [0, 5, 3, 4], lead: 'tri', bass: 'octave', drum: 'four', seed: 83, jukebox: true },
  { id: 'laser-lounge', title: 'Laser Lounge', bpm: 124, root: 42, scale: 'dorian', prog: [0, 3, 6, 4], lead: 'pulse12', bass: 'walk', drum: 'four', seed: 89, jukebox: true },
  // Game themes
  { id: 'g-spore', bpm: 128, root: 50, scale: 'dorian', prog: [0, 3, 4, 3], lead: 'pulse25', bass: 'octave', drum: 'four', seed: 101 },
  { id: 'g-brick', bpm: 140, root: 45, scale: 'minor', prog: [0, 5, 6, 4], lead: 'saw', bass: 'driving', drum: 'fast', seed: 103 },
  { id: 'g-rock', bpm: 100, root: 38, scale: 'phrygian', prog: [0, 1, 0, 6], lead: 'tri', bass: 'octave', drum: 'half', seed: 107 },
  { id: 'g-orbit', bpm: 112, root: 41, scale: 'minor', prog: [0, 6, 5, 4], lead: 'square', bass: 'driving', drum: 'four', seed: 109 },
  { id: 'g-swarm', bpm: 144, root: 47, scale: 'harmonic', prog: [0, 3, 4, 0], lead: 'pulse25', bass: 'driving', drum: 'fast', seed: 113 },
  { id: 'g-sky', bpm: 124, root: 43, scale: 'minor', prog: [0, 2, 5, 4], lead: 'saw', bass: 'octave', drum: 'four', seed: 127 },
  { id: 'g-critter', bpm: 136, root: 48, scale: 'major', prog: [0, 3, 4, 4], lead: 'square', bass: 'walk', drum: 'four', seed: 131 },
  { id: 'g-wyrm', bpm: 120, root: 44, scale: 'dorian', prog: [0, 6, 3, 4], lead: 'pulse12', bass: 'driving', drum: 'four', seed: 137 },
  { id: 'g-pogo', bpm: 132, root: 52, scale: 'major', prog: [0, 5, 3, 4], lead: 'pulse25', bass: 'octave', drum: 'four', seed: 139 },
  { id: 'g-burrow', bpm: 116, root: 42, scale: 'mixolydian', prog: [0, 6, 0, 4], lead: 'square', bass: 'walk', drum: 'half', seed: 149 },
  { id: 'g-girder', bpm: 126, root: 46, scale: 'minor', prog: [0, 3, 6, 4], lead: 'pulse25', bass: 'driving', drum: 'four', seed: 151 },
  { id: 'g-feather', bpm: 138, root: 49, scale: 'mixolydian', prog: [0, 5, 3, 4], lead: 'saw', bass: 'driving', drum: 'fast', seed: 157 },
  { id: 'g-joust', bpm: 142, root: 45, scale: 'minor', prog: [0, 3, 5, 4], lead: 'square', bass: 'driving', drum: 'fast', seed: 161 },
  { id: 'g-doom', bpm: 118, root: 42, scale: 'harmonic', prog: [0, 3, 4, 0], lead: 'pulse12', bass: 'octave', drum: 'four', seed: 163 },
  { id: 'g-doom-boss', bpm: 152, root: 38, scale: 'phrygian', prog: [0, 1, 4, 0], lead: 'saw', bass: 'driving', drum: 'fast', seed: 167 },
  { id: 'g-whack', bpm: 146, root: 48, scale: 'mixolydian', prog: [0, 4, 5, 3], lead: 'square', bass: 'walk', drum: 'fast', seed: 169 },
  { id: 'lounge-jazz', title: 'Velvet Chip Lounge', bpm: 92, root: 41, scale: 'dorian', prog: [0, 3, 5, 2], lead: 'tri', bass: 'walk', drum: 'half', seed: 173 },
  { id: 'g-hockey', bpm: 144, root: 47, scale: 'minor', prog: [0, 5, 6, 4], lead: 'saw', bass: 'driving', drum: 'fast', seed: 179 },
  { id: 'g-pinball', bpm: 138, root: 48, scale: 'mixolydian', prog: [0, 4, 5, 3], lead: 'pulse25', bass: 'driving', drum: 'fast', seed: 181 },
  { id: 'g-skee', bpm: 122, root: 45, scale: 'major', prog: [0, 3, 4, 0], lead: 'square', bass: 'walk', drum: 'four', seed: 191 },
  { id: 'g-claw', bpm: 108, root: 43, scale: 'lydian', prog: [0, 1, 4, 0], lead: 'tri', bass: 'octave', drum: 'four', seed: 193 },
  { id: 'g-drift', bpm: 152, root: 40, scale: 'minor', prog: [0, 5, 3, 4], lead: 'saw', bass: 'driving', drum: 'fast', seed: 197 },
  { id: 'g-rhythm', bpm: 128, root: 46, scale: 'dorian', prog: [0, 3, 0, 4], lead: 'pulse25', bass: 'octave', drum: 'four', seed: 199 },
  { id: 'g-gallery', bpm: 134, root: 44, scale: 'harmonic', prog: [0, 5, 3, 4], lead: 'square', bass: 'driving', drum: 'four', seed: 211 },
  { id: 'g-bowl', bpm: 114, root: 41, scale: 'major', prog: [0, 4, 5, 4], lead: 'pulse12', bass: 'walk', drum: 'four', seed: 223 },
  { id: 'g-shuffle', bpm: 108, root: 43, scale: 'dorian', prog: [0, 3, 4, 0], lead: 'tri', bass: 'walk', drum: 'half', seed: 227 },
  { id: 'g-hoops', bpm: 132, root: 45, scale: 'minor', prog: [0, 3, 5, 4], lead: 'square', bass: 'driving', drum: 'fast', seed: 229 },
  { id: 'g-golf', bpm: 102, root: 48, scale: 'lydian', prog: [0, 4, 5, 3], lead: 'tri', bass: 'walk', drum: 'half', seed: 233 },
  { id: 'g-tennis', bpm: 138, root: 46, scale: 'mixolydian', prog: [0, 5, 3, 4], lead: 'pulse25', bass: 'driving', drum: 'fast', seed: 239 },
];

function renderTrack(def) {
  const sr = ctx.sampleRate;
  const bars = 16, beatsPerBar = 4;
  const beat = 60 / def.bpm, sixteenth = beat / 4;
  const len = Math.round(bars * beatsPerBar * beat * sr);
  const L = new Float32Array(len), R = new Float32Array(len);
  const scale = SCALES[def.scale] || SCALES.minor;
  const r = rng(def.seed);
  const deg = (d, oct = 0) => def.root + 12 * (oct + Math.floor(d / 7)) + scale[((d % 7) + 7) % 7];

  function note(midi, start, dur, wave, vol, pan = 0, opt = {}) {
    const f = midiHz(midi);
    const s0 = Math.floor(start * sr), n = Math.floor(dur * sr);
    const rel = Math.floor(0.03 * sr);
    let ph = r();
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < n + rel; i++) {
      const idx = (s0 + i) % len; // wrap tails to the loop start for a seamless loop
      const sec = i / sr;
      const vib = opt.vib && sec > 0.12 ? 1 + Math.sin(TAU * 5.5 * sec) * 0.006 : 1;
      ph += f * vib / sr;
      let env = Math.min(1, i / (sr * 0.005));
      if (opt.decay) env *= Math.exp(-opt.decay * sec);
      if (i > n) env *= 1 - (i - n) / rel;
      const v = osc(wave, ph) * env * vol;
      L[idx] += v * gl; R[idx] += v * gr;
    }
  }
  function drum(kind, start, vol) {
    const s0 = Math.floor(start * sr);
    const n = Math.floor((kind === 'kick' ? 0.22 : kind === 'snare' ? 0.18 : 0.05) * sr);
    let ph = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      const idx = (s0 + i) % len, t = i / sr;
      let v;
      if (kind === 'kick') { ph += (50 + 120 * Math.exp(-t * 30)) / sr; v = Math.sin(TAU * ph) * Math.exp(-t * 14); }
      else if (kind === 'snare') { const nz = Math.random() * 2 - 1; lp += (nz - lp) * 0.6; v = (lp * 0.8 + Math.sin(TAU * 190 * t) * 0.3) * Math.exp(-t * 20); }
      else { const nz = Math.random() * 2 - 1; v = (nz - lp) * Math.exp(-t * 70); lp = nz; }
      v *= vol; L[idx] += v; R[idx] += v;
    }
  }

  // Phrase builder: motif A (2 bars), variant A', contrast B, return A.
  const motif = () => {
    const out = []; let pos = 0;
    while (pos < 32) {
      const dur = [2, 2, 4, 1, 1, 2, 3, 6][Math.floor(r() * 8)];
      const rest = r() < 0.18;
      out.push({ pos, dur: Math.min(dur, 32 - pos), step: Math.floor(r() * 5) - 2, rest });
      pos += dur;
    }
    return out;
  };
  const A = motif(), B = motif();
  const phrase = [A, A, B, A, A, B, B, A];

  for (let bar = 0; bar < bars; bar++) {
    const chord = def.prog[bar % def.prog.length];
    const t0 = bar * beatsPerBar * beat;
    // Bass
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * sixteenth;
      if (def.bass === 'octave' && s % 2 === 0) note(deg(chord, -1) + (s % 4 === 2 ? 12 : 0), t, sixteenth * 1.6, 'tri', 0.32);
      if (def.bass === 'driving' && s % 2 === 0) note(deg(chord, -1), t, sixteenth * 1.4, 'square', 0.12);
      if (def.bass === 'walk' && s % 4 === 0) note(deg(chord + [0, 2, 4, 5][s / 4], -1), t, beat * 0.9, 'tri', 0.36);
    }
    // Arpeggio
    for (let s = 0; s < 16; s++) {
      const tone = [0, 2, 4, 7][s % 4];
      note(deg(chord + tone, 1), t0 + s * sixteenth, sixteenth * 0.8, 'pulse12', 0.045, -0.45, { decay: 9 });
    }
    // Pad chord on long tracks
    if (def.bpm < 110) [0, 2, 4].forEach(k => note(deg(chord + k, 0), t0, beat * 4, 'tri', 0.05, 0.3));
    // Drums
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * sixteenth;
      if (def.drum === 'four' && s % 4 === 0) drum('kick', t, 0.55);
      if (def.drum === 'fast' && (s % 4 === 0 || s === 10)) drum('kick', t, 0.5);
      if (def.drum === 'half' && (s === 0 || s === 10)) drum('kick', t, 0.55);
      if ((def.drum === 'half' ? s === 8 : s % 8 === 4)) drum('snare', t, 0.32);
      if (s % 2 === 1 || def.drum === 'fast') drum('hat', t, 0.11);
    }
  }
  // Lead melody, two bars per motif (32 sixteenths).
  let cur = 4;
  for (let p = 0; p < 8; p++) {
    const m = phrase[p];
    for (const n of m) {
      if (n.rest && p !== 0) continue;
      const bar = p * 2 + Math.floor(n.pos / 16);
      const chord = def.prog[bar % def.prog.length];
      const strong = n.pos % 4 === 0;
      cur += n.step;
      if (cur < 0) cur += 3; if (cur > 9) cur -= 4;
      let d = cur;
      if (strong) { const ct = [0, 2, 4, 7]; d = chord + ct.reduce((a, b) => Math.abs(b - (cur - chord)) < Math.abs(a - (cur - chord)) ? b : a, 0); }
      const variation = (p === 1 || p === 4) && n.pos >= 24 ? 2 : 0;
      note(deg(d + variation, 1), (p * 32 + n.pos) * sixteenth, n.dur * sixteenth * 0.92, def.lead, def.lead === 'saw' ? 0.07 : 0.085, 0.25, { vib: n.dur >= 3 });
    }
  }
  // Soft limit and normalize to a calm peak.
  let peak = 0;
  for (let i = 0; i < len; i++) { L[i] = Math.tanh(L[i] * 1.2); R[i] = Math.tanh(R[i] * 1.2); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const g = peak > 0 ? 0.55 / peak : 1;
  for (let i = 0; i < len; i++) { L[i] *= g; R[i] *= g; }
  const buf = ctx.createBuffer(2, len, sr);
  buf.copyToChannel(L, 0); buf.copyToChannel(R, 1);
  return buf;
}

function renderAmbience() {
  const sr = ctx.sampleRate, len = sr * 6;
  const L = new Float32Array(len), R = new Float32Array(len);
  let bl = 0, br = 0;
  for (let i = 0; i < len; i++) {
    bl = (bl + (Math.random() * 2 - 1) * 0.02) * 0.995; br = (br + (Math.random() * 2 - 1) * 0.02) * 0.995;
    const hum = Math.sin(TAU * 60 * i / sr) * 0.012 + Math.sin(TAU * 120 * i / sr) * 0.006;
    L[i] = bl * 0.9 + hum; R[i] = br * 0.9 + hum;
  }
  const fade = sr * 0.5; // crossfade the ends so the loop has no seam
  for (let i = 0; i < fade; i++) { const k = i / fade; L[i] = L[i] * k + L[len - fade + i] * (1 - k); R[i] = R[i] * k + R[len - fade + i] * (1 - k); }
  const buf = ctx.createBuffer(2, len - fade, sr);
  buf.copyToChannel(L.subarray(0, len - fade), 0); buf.copyToChannel(R.subarray(0, len - fade), 1);
  return buf;
}

let masterVol = 0.9, musicVol = 0.6, sfxVol = 0.8, isMuted = false, sfxCount = 0;

export const Audio = {
  get ctx() { return ctx; },
  get musicId() { return music.id; },
  get muted() { return isMuted; },
  unlock() {
    if (!ctx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      try { ctx = new AudioContextClass(); } catch { return null; }
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.2;
      master = ctx.createGain(); master.gain.value = isMuted ? 0 : masterVol;
      musicBus = ctx.createGain(); musicBus.gain.value = musicVol;
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol;
      ambBus = ctx.createGain(); ambBus.gain.value = sfxVol * 0.8;
      zoneGain = ctx.createGain(); zoneGain.gain.value = 1;
      musicBus.connect(zoneGain); zoneGain.connect(master); sfxBus.connect(master); ambBus.connect(master);
      master.connect(limiter); limiter.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  },
  setVolumes({ music: m, sfx: s, master: ms, muted } = {}) {
    if (Number.isFinite(ms)) masterVol = Math.max(0, Math.min(1, ms));
    if (Number.isFinite(m)) musicVol = Math.max(0, Math.min(1, m));
    if (Number.isFinite(s)) sfxVol = Math.max(0, Math.min(1, s));
    if (typeof muted === 'boolean') isMuted = muted;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(isMuted ? 0 : masterVol, now, 0.03);
    musicBus.gain.setTargetAtTime(musicVol, now, 0.04);
    sfxBus.gain.setTargetAtTime(sfxVol, now, 0.04);
    ambBus.gain.setTargetAtTime(sfxVol * 0.8, now, 0.04);
  },
  setZone(v) { if (ctx) zoneGain.gain.setTargetAtTime(v, ctx.currentTime, 0.15); },
  suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
  resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
  sfx(name, { vol = 1, rate = 1, pan = 0, detune = 0 } = {}) {
    if (!ctx) this.unlock();
    if (!ctx || !SFX[name]) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    let buf = buffers.get(name);
    if (!buf) { buf = renderSfx(SFX[name]); buffers.set(name, buf); }
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate * (detune ? 1 + (Math.random() - .5) * detune : 1);
    const g = ctx.createGain(); g.gain.value = vol;
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    src.connect(g); node.connect(sfxBus); src.start();
    sfxCount++;
    src.onended = () => { src.disconnect(); g.disconnect(); if (node !== g) node.disconnect(); };
  },
  preload(names) { if (!ctx) return; names.forEach(n => { if (!buffers.has(n) && SFX[n]) buffers.set(n, renderSfx(SFX[n])); }); },
  trackBuffer(id) {
    if (!ctx) return null;
    if (!musicCache.has(id)) { const def = TRACKS.find(t => t.id === id); if (!def) return null; musicCache.set(id, renderTrack(def)); }
    return musicCache.get(id);
  },
  playMusic(id, fade = 0.5) {
    if (!ctx) this.unlock();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (music.id === id && music.src) return;
    this.stopMusic(Math.min(0.25, fade));
    if (!id) return;
    const buf = this.trackBuffer(id); if (!buf) return;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(1, now + Math.max(0.05, fade));
    src.connect(g); g.connect(musicBus); src.start();
    music = { id, src, gain: g, startedAt: now };
  },
  musicTime(id) {
    return ctx?.state === 'running' && music.src && music.id === id
      ? Math.max(0, ctx.currentTime - music.startedAt) : null;
  },
  stopMusic(fade = 0.3) {
    if (!music.src) { music.id = null; return; }
    const { src, gain } = music;
    music = { id: null, src: null, gain: null };
    if (ctx) {
      const now = ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fade);
        src.stop(now + fade + 0.05);
      } catch {}
    }
    setTimeout(() => { try { src.stop(); } catch {} try { src.disconnect(); gain.disconnect(); } catch {} }, fade * 1000 + 120);
  },
  ambience(on) {
    if (!ctx) return;
    if (on && !ambSrc) {
      ambSrc = ctx.createBufferSource(); ambSrc.buffer = renderAmbience(); ambSrc.loop = true; ambSrc.connect(ambBus); ambSrc.start();
    } else if (!on && ambSrc) { try { ambSrc.stop(); } catch {} ambSrc.disconnect(); ambSrc = null; }
  },
  // QA: number of live music sources (should never exceed one).
  qa() { return { musicSources: music.src ? 1 : 0, musicId: music.id, state: ctx?.state || 'none', masterVol, musicVol, sfxVol, muted: isMuted, sfxCount }; },
};
