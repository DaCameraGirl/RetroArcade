import * as THREE from 'three';
import { pbr } from '../../core/assets.js';
import { glowSprite } from '../../core/fx.js';

function addFace(parent, x, y, zSpread, scale = 1, angry = false, shades = false) {
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x111420 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1a281a });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x101218, metalness: .8, roughness: .15 });
  for (const sz of [-1, 1]) {
    if (shades) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(.05 * scale, .08 * scale, .13 * scale), shadeMat);
      lens.position.set(x + .03 * scale, y, sz * zSpread); parent.add(lens);
    } else {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(.068 * scale, 10, 8), eyeWhite);
      ew.position.set(x, y, sz * zSpread); parent.add(ew);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(.036 * scale, 8, 6), pupil);
      pup.position.set(x + .044 * scale, y, sz * zSpread); parent.add(pup);
    }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.032 * scale, .024 * scale, .11 * scale), browMat);
    brow.position.set(x + .02 * scale, y + .078 * scale, sz * zSpread);
    brow.rotation.x = sz * (angry ? .35 : .16); parent.add(brow);
  }
  if (shades) {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(.03 * scale, .025 * scale, zSpread * 1.4), shadeMat);
    bridge.position.set(x + .04 * scale, y + .01 * scale, 0); parent.add(bridge);
  }
}

function addTeeth(parent, x, y, width, count = 4, scale = 1) {
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x260812 });
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(.08 * scale, .12 * scale, width), mouthMat);
  mouth.position.set(x, y, 0); parent.add(mouth);
  for (let i = 0; i < count; i++) {
    const z = ((i / Math.max(1, count - 1)) - .5) * (width * .78);
    const t = new THREE.Mesh(new THREE.ConeGeometry(.026 * scale, .065 * scale, 4), toothMat);
    t.position.set(x + .035 * scale, y + .035 * scale, z);
    t.rotation.x = Math.PI; parent.add(t);
  }
}

export function buildPlantModel(def) {
  const g = new THREE.Group();
  const potMat = pbr('rock', { color: 0x303c52, roughness: .78 });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(.28, .34, .1, 12), potMat);
  mound.position.y = .05; g.add(mound);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.305, .022, 6, 16), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .72, roughness: .28 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = .095; g.add(rim);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8f5c, roughness: .42, metalness: .06 });
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.24, 10, 8), leafMat);
    leaf.scale.set(1.65, .26, .88);
    const a = i * Math.PI * 2 / 5;
    leaf.position.set(Math.cos(a) * .26, .09, Math.sin(a) * .26);
    leaf.rotation.y = -a;
    g.add(leaf);
  }

  const tierCrown = new THREE.Mesh(new THREE.TorusGeometry(.24, .038, 6, 14), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .88, roughness: .18 }));
  tierCrown.rotation.x = Math.PI / 2; tierCrown.position.y = 1.04; tierCrown.visible = false;
  g.add(tierCrown);

  const headMat = new THREE.MeshPhysicalMaterial({ color: def.color, emissive: def.color, emissiveIntensity: .26, roughness: .28, clearcoat: .7 });

  if (def.id === 'savage_sun') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .095, .52, 10), leafMat);
    stem.position.y = .3; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.27, 14, 12), new THREE.MeshStandardMaterial({ color: 0x3c2e4a, roughness: .5 }));
    core.scale.x = .65; head.add(core);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI * 2 / 12;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(.125, 8, 6), headMat);
      petal.scale.set(.45, 1.45, .75); petal.position.set(0, Math.sin(a) * .31, Math.cos(a) * .31); petal.rotation.x = -a; head.add(petal);
    }
    addFace(head, .16, .08, .11, .95, true);
    addTeeth(head, .17, -.06, .22, 5, 1.1);
    const jaw = new THREE.Group(); jaw.position.set(.16, -.12, 0);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(.1, .06, .22), new THREE.MeshStandardMaterial({ color: 0x3b1218 }));
    jaw.add(lip); head.add(jaw);
    g.userData.jaw = jaw;
    g.userData.head = head;
  } else if (def.id === 'cactus') {
    const body = new THREE.Group(); body.position.y = .48; g.add(body);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22, .24, .78, 12), headMat);
    body.add(trunk);
    const topCap = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 8), headMat);
    topCap.position.y = .39; body.add(topCap);
    const arms = [];
    for (const sz of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, .34, 8), headMat);
      arm.position.set(0, .06, sz * .28); arm.rotation.x = sz * .8; body.add(arm);
      arms.push(arm);
    }
    addFace(body, .2, .18, .12, 1.05, true, true);
    g.userData.arms = arms;
    g.userData.head = body;
  } else if (def.id === 'doomtrap') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .48, 10), leafMat);
    stem.position.y = .26; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const upper = new THREE.Group();
    upper.add(new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * .52), headMat));
    addFace(upper, .18, .14, .14, 1.0, true);
    const lower = new THREE.Group();
    lower.add(new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10, 0, Math.PI * 2, Math.PI * .48, Math.PI * .52), headMat));
    head.add(upper); head.add(lower);
    addTeeth(upper, .26, .01, .28, 5, 1.2);
    g.userData.upperJaw = upper;
    g.userData.lowerJaw = lower;
    g.userData.head = head;
  } else if (def.id === 'jalapeno') {
    const body = new THREE.Group(); body.position.y = .45; g.add(body);
    const pepper = new THREE.Mesh(new THREE.CylinderGeometry(.14, .24, .76, 12), headMat);
    pepper.rotation.z = -.18; body.add(pepper);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 8), headMat);
    tip.position.set(-.06, -.34, 0); body.add(tip);
    addFace(body, .18, .08, .11, 1.05, true);
    body.add(glowSprite('#ff6820', 1.15, .65));
    g.userData.head = body;
  } else if (def.id === 'toxic') {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(.14, .18, .44, 10), new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: .6 }));
    stalk.position.y = .24; g.add(stalk);
    const head = new THREE.Group(); head.position.y = .56; g.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * .55), headMat);
    head.add(cap);
    for (let i = 0; i < 4; i++) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x4aa878 }));
      const a = i * Math.PI * .5 + .4;
      spot.position.set(Math.cos(a) * .25, .2, Math.sin(a) * .25); head.add(spot);
    }
    addFace(stalk, .14, .04, .09, .9, true);
    g.userData.cap = cap;
    g.userData.head = head;
  } else if (def.id === 'orchid') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .5, 10), leafMat);
    stem.position.y = .28; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.25, 14, 10), headMat);
    head.add(bulb);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI * 2 / 6;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(.12, .36, 5), headMat);
      petal.position.set(0, .14, 0); petal.rotation.z = Math.cos(a) * .68; petal.rotation.x = Math.sin(a) * .68; head.add(petal);
    }
    head.add(glowSprite('#68b4f0', 1.0, .52));
    addFace(head, .18, .08, .12, .95, true);
    g.userData.head = head;
  } else if (def.id === 'rose') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .52, 10), leafMat);
    stem.position.y = .28; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const bud = new THREE.Mesh(new THREE.SphereGeometry(.28, 14, 12), headMat);
    head.add(bud);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const petal = new THREE.Mesh(new THREE.BoxGeometry(.08, .28, .22), headMat);
      petal.position.set(Math.cos(a) * .2, .06, Math.sin(a) * .2); petal.rotation.y = -a; head.add(petal);
    }
    addFace(head, .22, .08, .12, .95, true);
    // Vampire fangs
    for (const sz of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(.032, .11, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      fang.position.set(.24, -.08, sz * .07); fang.rotation.x = Math.PI; head.add(fang);
    }
    g.userData.head = head;
  } else if (def.id === 'coconut' || def.id === 'pumpkin' || def.id === 'melon') {
    const base = new THREE.Mesh(new THREE.SphereGeometry(.34, 14, 10), new THREE.MeshStandardMaterial({ color: 0x2e6f34, roughness: .6 }));
    base.scale.y = .62; base.position.y = .24; g.add(base);
    const head = new THREE.Group(); head.position.y = .62; g.add(head);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(.33, 14, 12), headMat);
    if (def.id === 'pumpkin') orb.scale.set(1.05, .86, 1.05);
    head.add(orb);
    if (def.id === 'coconut') {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, .35, 10), pbr('rock', { color: 0x38465e, metalness: .45, roughness: .35 }));
      barrel.rotation.z = -Math.PI / 2; barrel.position.set(.25, .04, 0); head.add(barrel);
    }
    addFace(head, .26, .08, .13, 1.0, true);
    g.userData.head = head;
  } else if (def.id === 'ivy') {
    const head = new THREE.Group(); head.position.y = .42; g.add(head);
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(.24 - i * .03, .065, 8, 12), headMat);
      coil.rotation.x = Math.PI / 2; coil.position.y = (i - 1.5) * .12; head.add(coil);
    }
    addFace(head, .2, .12, .11, .95, true);
    g.userData.head = head;
  } else {
    // Frost Fern
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .095, .52, 10), leafMat);
    stem.position.y = .3; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.28, 16, 12), headMat);
    head.add(bulb);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(.14, .1, .28, 12), headMat);
    snout.rotation.z = -Math.PI / 2; snout.position.set(.24, -.02, 0); head.add(snout);
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.06, .24, 5), new THREE.MeshPhysicalMaterial({ color: 0x8fb3d9, roughness: .12, clearcoat: 1 }));
      spike.position.set(-.12, .24, (i - 2) * .08); spike.rotation.z = .55; head.add(spike);
    }
    addFace(head, .16, .12, .13, 1.0);
    g.userData.head = head;
  }
  g.userData.tierCrown = tierCrown;
  g.scale.setScalar(1.2);
  return g;
}

export function buildGiantSunflower() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.56, .42, .55, 14), new THREE.MeshStandardMaterial({ color: 0x1e355e, roughness: .42, metalness: .25 }));
  pot.position.y = .28; g.add(pot);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(.56, .045, 8, 20), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .85, roughness: .22 }));
  potRim.rotation.x = Math.PI / 2; potRim.position.y = .55; g.add(potRim);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.15, 10), new THREE.MeshStandardMaterial({ color: 0x2f8f5c, roughness: .5 }));
  stem.position.y = 1.0; g.add(stem);
  const head = new THREE.Group(); head.position.set(0, 1.72, 0); head.rotation.y = -Math.PI * .32; g.add(head);
  const core = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 14), new THREE.MeshStandardMaterial({ color: 0x3c2e4a, roughness: .5 }));
  core.scale.x = .65; head.add(core);
  const petals = new THREE.Group(); head.add(petals);
  const petalMat = new THREE.MeshPhysicalMaterial({ color: 0xf2cb5c, emissive: 0xc9a467, emissiveIntensity: .3, roughness: .25, clearcoat: .7 });
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI * 2 / 14;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), petalMat);
    petal.scale.set(.45, 1.55, .78);
    petal.position.set(0, Math.sin(a) * .56, Math.cos(a) * .56);
    petal.rotation.x = -a;
    petals.add(petal);
  }
  addFace(head, .28, .15, .18, 1.55, true);
  addTeeth(head, .3, -.08, .36, 6, 1.6);
  const jaw = new THREE.Group(); jaw.position.set(.26, -.2, 0);
  const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(.16, .1, .36), new THREE.MeshStandardMaterial({ color: 0x4a1220, roughness: .4 }));
  jaw.add(lowerLip); head.add(jaw);
  const aura = glowSprite('#d7b77a', 2.4, .45); aura.position.y = 1.7; g.add(aura);
  g.userData.updateSing = (t, singing) => {
    head.rotation.z = Math.sin(t * (singing ? 6 : 2.2)) * (singing ? .18 : .06);
    petals.rotation.x = Math.sin(t * (singing ? 8 : 2)) * .12;
    jaw.position.y = singing ? -.2 - Math.abs(Math.sin(t * 14)) * .14 : -.2;
    aura.scale.setScalar(singing ? 2.8 + Math.sin(t * 12) * .4 : 1.8);
  };
  return g;
}

export function buildGnomeModel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, .46, 10), new THREE.MeshStandardMaterial({ color: 0x3b78d8, roughness: .6 }));
  body.position.y = .24; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf4c49c, roughness: .5 }));
  head.position.y = .58; g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(.2, .42, 10), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: .5 }));
  hat.position.y = .86; g.add(hat);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(.14, .22, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  beard.position.set(.12, .46, 0); beard.rotation.x = Math.PI; g.add(beard);
  return g;
}

// Expressive articulated 3D zombie / boss characters with droppable trousers!
export function buildZombieModel(type) {
  const g = new THREE.Group();
  const s = type.scale || 1.0;
  const skinMat = new THREE.MeshStandardMaterial({ color: type.skin || 0x649478, roughness: .65 });
  const clothMat = new THREE.MeshStandardMaterial({ color: type.cloth || 0x48587a, roughness: .75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b2d3b, roughness: .8 });
  const boxerMat = new THREE.MeshStandardMaterial({ color: 0xffeff6, roughness: .6 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xff3b78 });

  const rig = new THREE.Group();
  rig.scale.setScalar(s * 1.16);
  g.add(rig);

  if (type.crawl) {
    rig.position.y = .22;
    rig.rotation.z = 1.25;
  }

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.21, .18, .52, 12), clothMat);
  torso.scale.set(.88, 1, 1.15);
  torso.position.y = .72; rig.add(torso);
  const tie = new THREE.Mesh(new THREE.ConeGeometry(.055, .28, 4), new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: .5 }));
  tie.rotation.x = Math.PI; tie.position.set(.18, .72, 0); rig.add(tie);

  // Ridiculous polka-dot boxers hidden under trousers!
  const boxers = new THREE.Group();
  boxers.position.y = .46;
  const bxMain = new THREE.Mesh(new THREE.BoxGeometry(.34, .2, .4), boxerMat);
  boxers.add(bxMain);
  for (const sz of [-.14, .14]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.045, 6, 6), dotMat);
    dot.position.set(.17, 0, sz); boxers.add(dot);
  }
  rig.add(boxers);

  const headPivot = new THREE.Group(); headPivot.position.set(0, 1.12, 0); rig.add(headPivot);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), skinMat);
  headPivot.add(head);

  const eyeColor = type.boss ? 0xff3b52 : 0xd8bd72;
  for (const sz of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(.058, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    sclera.position.set(.175, .045, sz * .088); headPivot.add(sclera);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.032, 8, 6), new THREE.MeshBasicMaterial({ color: eyeColor }));
    eye.position.set(.215, .045, sz * .088); headPivot.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.03, .026, .105), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    brow.position.set(.19, .11, sz * .088); brow.rotation.x = sz * 0.28; headPivot.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(.055, .075, .16), new THREE.MeshBasicMaterial({ color: 0x1a0810 }));
  mouth.position.set(.19, -.08, 0); headPivot.add(mouth);
  for (const tz of [-.045, 0, .045]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(.016, .035, 4), new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
    tooth.rotation.x = Math.PI; tooth.position.set(.21, -.055, tz); headPivot.add(tooth);
  }

  let helmet = null;
  if (type.armor === 'cone') {
    helmet = new THREE.Group();
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff7828, roughness: .42 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.2, .42, 12), coneMat);
    cone.position.y = .32; helmet.add(cone);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .04, 12), coneMat);
    brim.position.y = .12; helmet.add(brim);
    headPivot.add(helmet);
  } else if (type.armor === 'bucket') {
    helmet = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: 0x8e98a8, metalness: .85, roughness: .22 });
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(.22, .24, .32, 14), bMat);
    bBody.position.y = .24; helmet.add(bBody);
    const bHandle = new THREE.Mesh(new THREE.TorusGeometry(.24, .018, 6, 14, Math.PI), bMat);
    bHandle.position.y = .22; bHandle.rotation.z = .5; helmet.add(bHandle);
    headPivot.add(helmet);
  } else if (type.fast) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(.21, .035, 6, 14), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
    band.rotation.x = Math.PI / 2; band.position.y = .1; headPivot.add(band);
  } else if (type.boss) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.25, .2, .26, 8), new THREE.MeshStandardMaterial({ color: 0xffe048, metalness: .9, roughness: .2 }));
    crown.position.y = .28; headPivot.add(crown);
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(.22, .38, .85, 8, 1, true, Math.PI * .65, Math.PI * .7), new THREE.MeshStandardMaterial({ color: 0x7a1228, roughness: .6, side: THREE.DoubleSide }));
    cape.position.set(-.12, .56, 0); rig.add(cape);
    if (type.worldIdx === 2) {
      head.material = new THREE.MeshStandardMaterial({ color: 0xff7b1c, emissive: 0x622004, roughness: .5 });
    } else if (type.worldIdx === 4) {
      crown.material = new THREE.MeshStandardMaterial({ color: 0x1a1426 });
      crown.scale.set(1.1, 1.8, 1.1);
    }
  }

  const makeLimb = (r, h, mat, x, y, z, shoeColor = null) => {
    const p = new THREE.Group(); p.position.set(x, y, z);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 8, 6), mat);
    p.add(joint);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .88, h, 8), mat);
    m.position.y = -h * .48; p.add(m);
    if (shoeColor) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(r * 2.4, r * 1.1, r * 1.9), new THREE.MeshStandardMaterial({ color: shoeColor, roughness: .7 }));
      shoe.position.set(r * .35, -h * .95, 0); p.add(shoe);
    }
    rig.add(p); return p;
  };
  const armL = makeLimb(.075, .44, skinMat, .14, .92, -.28);
  const armR = makeLimb(.075, .44, skinMat, .14, .92, .28);
  armL.rotation.z = 1.2; armR.rotation.z = 1.2;
  const legL = makeLimb(.085, .46, skinMat, 0, .46, -.12, 0x1e2028);
  const legR = makeLimb(.085, .46, skinMat, 0, .46, .12, 0x1e2028);

  // Removable trousers!
  const pantsGroup = new THREE.Group();
  const waist = new THREE.Mesh(new THREE.BoxGeometry(.36, .16, .42), pantsMat);
  waist.position.y = .46; pantsGroup.add(waist);
  for (const sz of [-.12, .12]) {
    const pantLeg = new THREE.Mesh(new THREE.BoxGeometry(.18, .34, .18), pantsMat);
    pantLeg.position.set(0, .24, sz); pantsGroup.add(pantLeg);
  }
  rig.add(pantsGroup);

  if (type.giant || type.boss) {
    const club = new THREE.Mesh(new THREE.CylinderGeometry(.06, .12, .85, 8), pbr('rock', { color: 0x465268, metalness: .4, roughness: .4 }));
    club.position.set(.2, -.35, 0); club.rotation.z = .5; armR.add(club);
  }

  g.userData.helmet = helmet;
  g.userData.pantsDropped = false;
  g.userData.dropPants = () => {
    if (g.userData.pantsDropped) return;
    g.userData.pantsDropped = true;
    pantsGroup.position.y = -.28;
    pantsGroup.scale.set(1.1, .35, 1.1);
  };
  g.userData.updateAnim = (t, attacking) => {
    const spd = type.fast ? 12 : 6;
    legL.rotation.z = Math.sin(t * spd) * .45;
    legR.rotation.z = -Math.sin(t * spd) * .45;
    armL.rotation.z = 1.2 + Math.sin(t * (attacking ? 16 : 4)) * (attacking ? .45 : .15);
    armR.rotation.z = 1.2 - Math.sin(t * (attacking ? 16 : 4)) * (attacking ? .45 : .15);
    headPivot.rotation.z = Math.sin(t * 3) * .12;
  };
  return g;
}

function buildDetailedTree(worldIdx, tx, tz, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(tx, 0, tz);
  tree.scale.setScalar(scale);
  const barkMat = pbr('rock', { color: worldIdx === 1 ? 0x252c3d : worldIdx === 5 ? 0x202634 : 0x364156, roughness: 0.85 });
  const folPalettes = [
    [0x246e4c, 0x30885e, 0x1b543a], // 0 Backyard rich emerald sage
    [0x1e2c48, 0x2a3c5e, 0x162038], // 1 Haunted Cemetery sapphire slate
    [0x4c7858, 0xc9a467, 0x365842], // 2 Abandoned Farm sage & champagne gold
    [0x1e5c4a, 0x2b745e, 0x154236], // 3 Toxic Swamp deep emerald
    [0x3a326e, 0x4a78c2, 0x26204e], // 4 Midnight Carnival sapphire twilight
    [0x2c3642, 0x3c4856, 0x1e2630], // 5 Apocalypse silver slate
  ][worldIdx] || [0x246e4c, 0x30885e, 0x1b543a];

  // Root flare + tapered trunk
  const roots = new THREE.Mesh(new THREE.CylinderGeometry(.22, .42, .35, 7), barkMat);
  roots.position.y = .17; tree.add(roots);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.14, .24, 1.55, 8), barkMat);
  trunk.position.y = .95; tree.add(trunk);

  // Angled branches
  for (const [bx, by, bz, rz, rx] of [[-.28, 1.38, .08, .65, .15], [.3, 1.48, -.08, -.6, -.15], [0, 1.55, .28, 0, .55]]) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(.06, .1, .75, 6), barkMat);
    branch.position.set(bx, by, bz); branch.rotation.set(rx, 0, rz); tree.add(branch);
  }

  // Sculpted layered foliage clusters (icosahedron canopies, no balloon spheres)
  const clusters = worldIdx === 1 || worldIdx === 5
    ? [[0, 2.05, 0, .62, .72], [-.52, 1.72, .18, .48, .52], [.55, 1.8, -.16, .5, .55]]
    : [[0, 2.25, 0, .86, .68], [-.58, 1.86, .24, .64, .56], [.62, 1.92, -.18, .66, .58], [0, 1.95, .48, .55, .52], [0, 2.68, -.08, .56, .52]];
  clusters.forEach(([cx, cy, cz, rx, ry], idx) => {
    const mat = new THREE.MeshStandardMaterial({ color: folPalettes[idx % folPalettes.length], roughness: 0.78, flatShading: true });
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(rx, 1), mat);
    leaf.scale.set(1.05, ry / rx, 1.0);
    leaf.position.set(cx, cy, cz);
    leaf.rotation.y = idx * 0.9;
    tree.add(leaf);
  });
  return tree;
}

export function buildWorldScenery(group, worldIdx, w) {
  while (group.children.length) group.remove(group.children[0]);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(22, .24, 15), pbr('rock', { repeat: 6, color: w.soil }));
  ground.position.y = -.15; group.add(ground);

  // Rolling horizon hills + clouds
  const hillColor = [0x245a46, 0x172038, 0x3d5c52, 0x18423a, 0x1e2854, 0x202634][worldIdx];
  const hillMat = new THREE.MeshStandardMaterial({ color: hillColor, roughness: 0.9 });
  for (const [hx, hz, rx, ry, rz] of [[-9, -11, 7, 2.4, 4], [0, -12.5, 9, 2.8, 4.5], [9.5, -11, 7, 2.2, 4]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), hillMat);
    hill.scale.set(rx, ry, rz); hill.position.set(hx, -.6, hz); group.add(hill);
  }
  if (worldIdx !== 1 && worldIdx !== 4) {
    const cloudMat = new THREE.MeshStandardMaterial({ color: worldIdx === 5 ? 0x64748b : 0xe2e8f0, roughness: 0.95 });
    for (const [cx, cy, cz] of [[-7, 5.8, -11], [1.5, 6.4, -12], [8.5, 5.5, -10.5]]) {
      const cg = new THREE.Group(); cg.position.set(cx, cy, cz);
      for (const [ox, oy, r] of [[0, 0, .65], [-.55, -.12, .48], [.58, -.1, .5]]) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        puff.scale.set(1.25, .7, .8); puff.position.set(ox, oy, 0); cg.add(puff);
      }
      group.add(cg);
    }
  }

  // Picket fence + garden hedge bushes
  const fenceMat = new THREE.MeshStandardMaterial({
    color: worldIdx === 1 ? 0x283652 : worldIdx === 2 ? 0xdbe3ee : worldIdx === 4 ? 0xe2e8f0 : 0xe2e8f0,
    roughness: .55,
  });
  for (let x = -5.8; x <= 6.2; x += .58) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, .88, .08), fenceMat);
    post.position.set(x, .44, -3.35); group.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.1, .16, 4), fenceMat);
    cap.rotation.y = Math.PI / 4; cap.position.set(x, .95, -3.35); group.add(cap);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(12.5, .1, .06), fenceMat);
  rail.position.set(.2, .54, -3.38); group.add(rail);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(11.4, .08, .22), pbr('rock', { repeat: 4, color: 0x3b4d6b }));
  curb.position.set(.35, .02, -3.18); group.add(curb);
  const edgingColors = [0x64748b, 0x475569, 0x5c6f88, 0x3f5856, 0x525a7a, 0x4b5563];
  const edging = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.55, .16, .34),
    pbr('rock', { color: edgingColors[worldIdx], roughness: .88 }),
    21,
  );
  const stone = new THREE.Object3D();
  for (let i = 0; i < edging.count; i++) {
    stone.position.set(-5.15 + i * .56, -.035, 3.27);
    stone.rotation.set(Math.sin(i * 1.4) * .05, Math.cos(i * 2.1) * .035, 0);
    stone.updateMatrix();
    edging.setMatrixAt(i, stone.matrix);
    edging.setColorAt(i, new THREE.Color().setScalar(.76 + (i * 13 % 11) / 48));
  }
  group.add(edging);

  // Short groundcover behind the fence keeps the playable lawn unobstructed.
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    -.115, 0, 0, .115, 0, 0, .089, .23, -.10,
    -.115, 0, 0, .089, .23, -.10, -.07, .23, -.10,
    -.07, .23, -.10, .089, .23, -.10, 0, .41, -.28,
  ], 3));
  blade.computeVertexNormals();
  const groundcovers = [0x367258, 0x2c4658, 0x4e7c5a, 0x2e6854, 0x3e4c78, 0x385852];
  const foliage = new THREE.InstancedMesh(blade,
    new THREE.MeshStandardMaterial({ color: groundcovers[worldIdx], roughness: .86, side: THREE.DoubleSide }), 120);
  const leaf = new THREE.Object3D();
  const leafTint = new THREE.Color();
  for (let i = 0; i < foliage.count; i++) {
    const patch = Math.floor(i / 6);
    const yaw = (i * 2.399963) % (2 * Math.PI);
    leaf.position.set(-5.8 + patch * .63 + .14 * Math.cos(yaw), -.01, -3.76 - (patch % 3) * .12 + .11 * Math.sin(yaw));
    leaf.rotation.set(.13 * Math.sin(i), yaw, .12 * Math.cos(i));
    const height = .59 + (i * 9 % 13) * .035;
    leaf.scale.set(.68 + (i % 5) * .07, height, height);
    leaf.updateMatrix();
    foliage.setMatrixAt(i, leaf.matrix);
    foliage.setColorAt(i, leafTint.setScalar(.76 + ((i * 5) % 13) / 45));
  }
  group.add(foliage);

  // Detailed player cottage / world HQ on the left
  const wallColor = [0xcbd5e1, 0x28354e, 0x34486b, 0x264844, 0x22325e, 0x2b3240][worldIdx];
  const roofColor = [0x1d355e, 0x152238, 0x243b5e, 0x1a3634, 0x3a244e, 0x381e2c][worldIdx];
  const shed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 7.2), pbr('rock', { repeat: 2, color: wallColor }));
  shed.position.set(-7.0, .92, 0); group.add(shed);
  // Porch overhang + support posts + front door
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(.75, .12, 3.2), new THREE.MeshStandardMaterial({ color: roofColor, roughness: .5 }));
  porchRoof.position.set(-5.75, 1.48, 0); porchRoof.rotation.z = -.18; group.add(porchRoof);
  for (const pz of [-1.4, 1.4]) {
    const pPost = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.45, 8), fenceMat);
    pPost.position.set(-5.5, .72, pz); group.add(pPost);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.15, .72), new THREE.MeshStandardMaterial({ color: 0x24344d, roughness: .55 }));
  door.position.set(-6.02, .58, 0); group.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .9, roughness: .2 }));
  knob.position.set(-5.95, .56, .22); group.add(knob);
  // Framed windows with shutters
  for (const wz of [-2.1, 2.1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.1, .68, .88), fenceMat);
    frame.position.set(-6.02, 1.12, wz); group.add(frame);
    const win = new THREE.Mesh(new THREE.BoxGeometry(.12, .52, .72), new THREE.MeshBasicMaterial({ color: 0xf4dca0 }));
    win.position.set(-6.01, 1.12, wz); group.add(win);
  }
  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.45, 1.2, .45), pbr('rock', { color: 0x475569 }));
  chimney.position.set(-7.3, 2.55, -1.9); group.add(chimney);

  for (const lz of [-3.1, 3.1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    post.position.set(-5.7, .6, lz); group.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xeed7a1 }));
    lamp.position.set(-5.7, 1.26, lz); group.add(lamp);
  }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 7.6, 3), new THREE.MeshStandardMaterial({ color: roofColor, roughness: .55 }));
  roof.rotation.x = Math.PI / 2; roof.rotation.y = Math.PI; roof.scale.set(1.18, 1, .68); roof.position.set(-7.0, 2.25, 0); group.add(roof);

  // Garden road / stepping-stone path on right
  const path = new THREE.Mesh(new THREE.BoxGeometry(2.8, .05, 7.8), pbr('rock', { repeat: 3, color: worldIdx === 3 ? 0x244848 : 0x3b475c }));
  path.position.set(7.2, .01, 0); group.add(path);
  for (let pz = -3.0; pz <= 3.0; pz += 1.0) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(.26, .28, .04, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: .85 }));
    stone.position.set(6.45 + (pz % 2) * .25, .04, pz); group.add(stone);
  }

  // Detailed multi-branched trees
  for (const [tx, tz, sc] of [[-7.2, -5.2, 1.1], [-2.5, -5.5, 1.0], [3.5, -5.4, 1.05], [7.8, -5.0, 0.95]]) {
    group.add(buildDetailedTree(worldIdx, tx, tz, sc));
  }

  buildLandmarks(group, worldIdx);
}


// Each world gets its own skyline behind the fence, with a few animated
// pieces driven through group.userData.animate(time).
function buildLandmarks(group, worldIdx) {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, ...extra });
  const add = (geo, material, x, y, z) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); group.add(m); return m; };
  const animators = [];
  group.userData.animate = t => { for (const fn of animators) fn(t); };

  if (worldIdx === 0) {
    // Suburban street: gabled houses, a swing set and flowering hedges.
    for (const [bx, bz, bw, bh, col, roof] of [[-5.4, -8.6, 2.4, 1.6, 0xe2e8f0, 0x24426e], [-1.4, -9.4, 2.2, 1.9, 0xcbd5e1, 0x1d355e], [2.8, -9, 2.6, 1.7, 0xdce4ef, 0x3b4d6b], [6.9, -8.4, 2.2, 1.5, 0xd8e2ec, 0x245848]]) {
      add(new THREE.BoxGeometry(bw, bh, 1.8), mat(col), bx, bh / 2 - .1, bz);
      const roofGeo = new THREE.CylinderGeometry(.01, bw * .62, .9, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(1, 1, .75);
      add(roofGeo, mat(roof, { roughness: .55 }), bx, bh + .35, bz);
      for (const wx of [-.5, .5]) add(new THREE.PlaneGeometry(.34, .34), new THREE.MeshBasicMaterial({ color: 0xf4dca0 }), bx + wx * bw * .5, bh * .55, bz + .91);
    }
    const swingMat = mat(0x8fa3b8, { metalness: .6, roughness: .35 });
    for (const sx of [-1, 1]) {
      const leg = add(new THREE.CylinderGeometry(.04, .04, 1.9, 6), swingMat, 3.6 + sx * .9, .9, -6.1); leg.rotation.z = sx * .18;
    }
    add(new THREE.CylinderGeometry(.04, .04, 1.9, 6), swingMat, 3.6, 1.8, -6.1).rotation.z = Math.PI / 2;
    const seat = new THREE.Group(); seat.position.set(3.6, 1.8, -6.1); group.add(seat);
    for (const sx of [-.18, .18]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 1.2, 4), mat(0xdddddd)); rope.position.set(sx, -.6, 0); seat.add(rope); }
    const plank = new THREE.Mesh(new THREE.BoxGeometry(.45, .05, .2), mat(0x4a78c2)); plank.position.y = -1.2; seat.add(plank);
    animators.push(t => { seat.rotation.x = Math.sin(t * 1.4) * .35; });
    for (let x = -4.5; x <= 5.5; x += 2.0) {
      add(new THREE.IcosahedronGeometry(.32, 1), mat(0x287852, { flatShading: true }), x, .22, -3.75);
      add(new THREE.SphereGeometry(.12, 8, 6), mat(x % 4 ? 0xd7b77a : 0x8fb3d9, { roughness: .4 }), x, .42, -3.65);
    }
  } else if (worldIdx === 1) {
    // Cemetery: mausoleum with columns, rows of headstones, iron gate posts,
    // twisted bare trees and drifting ground mist under a big moon.
    const stone = mat(0x6c7182, { roughness: .9 });
    add(new THREE.BoxGeometry(3.2, 2.2, 2.2), stone, 0, 1.0, -9.2);
    const pediment = add(new THREE.CylinderGeometry(.01, 2.1, .9, 3), stone, 0, 2.5, -9.2); pediment.rotation.z = Math.PI / 2; pediment.rotation.y = Math.PI / 2; pediment.scale.set(1, 1, .6);
    for (const cx of [-1.2, -.4, .4, 1.2]) add(new THREE.CylinderGeometry(.11, .13, 1.9, 10), mat(0x8a90a0), cx, .95, -8.0);
    add(new THREE.BoxGeometry(.8, 1.3, .05), new THREE.MeshBasicMaterial({ color: 0x9fb4ff }), 0, .75, -8.08);
    for (let i = 0; i < 14; i++) {
      const x = -6 + (i % 7) * 2.0 + (i > 6 ? 1 : 0), z = -4.6 - Math.floor(i / 7) * 1.6;
      const slab = new THREE.Group(); slab.position.set(x, 0, z); slab.rotation.z = Math.sin(i * 3.1) * .12; slab.rotation.y = Math.sin(i) * .2; group.add(slab);
      const body = new THREE.Mesh(new THREE.BoxGeometry(.46, .6, .12), stone); body.position.y = .3; slab.add(body);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(.23, .23, .12, 14, 1, false, 0, Math.PI), stone); top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.y = .6; slab.add(top);
      if (i % 3 === 0) { const cross = new THREE.Mesh(new THREE.BoxGeometry(.06, .3, .06), stone); cross.position.y = .95; slab.add(cross); const bar = new THREE.Mesh(new THREE.BoxGeometry(.2, .06, .06), stone); bar.position.y = 1.0; slab.add(bar); }
    }
    const bark = mat(0x2a2630);
    for (const [tx, tz] of [[-7.6, -7.2], [6.8, -7.6]]) {
      const trunk = add(new THREE.CylinderGeometry(.08, .2, 2.6, 6), bark, tx, 1.3, tz); trunk.rotation.z = .12;
      for (let b = 0; b < 5; b++) { const branch = add(new THREE.CylinderGeometry(.02, .06, 1.1, 5), bark, tx + Math.cos(b * 1.3) * .35, 1.8 + b * .18, tz); branch.rotation.set(Math.sin(b) * .6, 0, (b % 2 ? 1 : -1) * (.8 + b * .1)); }
    }
    const moon = add(new THREE.SphereGeometry(1.3, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false }), 5.5, 6.5, -16);
    const halo = glowSprite('#9fb4ff', 7, .45); halo.position.copy(moon.position); halo.material.fog = false; group.add(halo);
    const mistTex = glowSprite('#c8d4ff', 3.4, .16);
    const mists = [-5, -1.5, 2, 5.5].map((x, i) => { const m = mistTex.clone(); m.material = mistTex.material.clone(); m.position.set(x, .35, -5 - (i % 2)); m.scale.set(4.2, 1.1, 1); group.add(m); return m; });
    animators.push(t => mists.forEach((m, i) => { m.position.x += Math.sin(t * .2 + i) * .004; m.material.opacity = .12 + Math.sin(t * .6 + i * 2) * .05; }));
  } else if (worldIdx === 2) {
    // Farm: a sapphire-trim slate barn with a gambrel roof, a silver silo, a turning windmill,
    // silver-slate fencing, golden hay bales and rows of sage stalks.
    const barnWall = mat(0x344a72, { roughness: .75 });
    const trim = mat(0xe2e8f0);
    add(new THREE.BoxGeometry(3.2, 1.9, 2.4), barnWall, -3.6, .95, -9);
    const roofShape = new THREE.Shape(); roofShape.moveTo(-1.75, 0); roofShape.lineTo(-1.3, .8); roofShape.lineTo(0, 1.25); roofShape.lineTo(1.3, .8); roofShape.lineTo(1.75, 0); roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 2.6, bevelEnabled: false }); roofGeo.translate(0, 0, -1.3);
    add(roofGeo, mat(0x1b263b, { roughness: .6 }), -3.6, 1.9, -9);
    add(new THREE.BoxGeometry(1.0, 1.1, .05), trim, -3.6, .6, -7.78);
    for (const d of [-1, 1]) { const brace = add(new THREE.BoxGeometry(.06, 1.45, .06), trim, -3.6, .6, -7.75); brace.rotation.z = d * .74; }
    add(new THREE.CylinderGeometry(.75, .75, 3.6, 18), mat(0xb9c0c9, { metalness: .5, roughness: .4 }), -1.5, 1.8, -9.4);
    add(new THREE.SphereGeometry(.75, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a93a0, { metalness: .6, roughness: .35 }), -1.5, 3.6, -9.4);
    add(new THREE.CylinderGeometry(.08, .16, 3.4, 6), trim, 4.6, 1.7, -8.4);
    const rotor = new THREE.Group(); rotor.position.set(4.6, 3.4, -8.15); group.add(rotor);
    for (let b = 0; b < 4; b++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(.18, 1.5, .03), trim); blade.position.y = .75; const arm = new THREE.Group(); arm.rotation.z = b * Math.PI / 2; arm.add(blade); rotor.add(arm); }
    animators.push(t => { rotor.rotation.z = t * 1.2; });
    const rails = mat(0x94a3b8);
    for (let x = -6; x <= 6.4; x += 1.6) add(new THREE.BoxGeometry(.1, .7, .1), rails, x, .35, -4.3);
    for (const y of [.25, .55]) add(new THREE.BoxGeometry(12.6, .07, .05), rails, .2, y, -4.3);
    const stalkGeo = new THREE.ConeGeometry(.08, .9, 5);
    const corn = new THREE.InstancedMesh(stalkGeo, mat(0x6e9c74), 60);
    const o = new THREE.Object3D();
    for (let i = 0; i < 60; i++) { o.position.set(1 + (i % 15) * .38, .45, -5.2 - Math.floor(i / 15) * .45); o.rotation.z = Math.sin(i) * .1; o.updateMatrix(); corn.setMatrixAt(i, o.matrix); }
    group.add(corn);
    for (const hx of [-5.2, -2.0]) { const hay = add(new THREE.CylinderGeometry(.38, .38, .62, 14), mat(0xd7b77a, { roughness: .9 }), hx, .38, -4.9); hay.rotation.z = Math.PI / 2; }
  } else if (worldIdx === 3) {
    // Swamp: dark glossy water, cypress trees draped in sage moss, a slate-shack on
    // stilts with a lit window, lily pads and drifting sage fireflies.
    const water = add(new THREE.PlaneGeometry(22, 8), new THREE.MeshStandardMaterial({ color: 0x0d2228, roughness: .08, metalness: .45 }), 0, -.02, -8);
    water.rotation.x = -Math.PI / 2;
    const bark = mat(0x283648);
    const moss = new THREE.MeshStandardMaterial({ color: 0x4f8a74, roughness: .88, side: THREE.DoubleSide });
    for (const [tx, tz, h] of [[-6.4, -6.5, 3.2], [-2.6, -8.2, 3.8], [2.2, -7, 3.0], [6.2, -8.6, 3.6]]) {
      add(new THREE.CylinderGeometry(.14, .4, h, 7), bark, tx, h / 2 - .1, tz);
      add(new THREE.ConeGeometry(1.1, 1.2, 8), mat(0x1d473e), tx, h, tz);
      for (let k = 0; k < 4; k++) add(new THREE.PlaneGeometry(.18, .9), moss, tx + Math.cos(k * 1.6) * .7, h - .6, tz + Math.sin(k * 1.6) * .7);
    }
    const shack = new THREE.Group(); shack.position.set(4.3, 0, -9.6); group.add(shack);
    for (const [sx, sz] of [[-.8, -.6], [.8, -.6], [-.8, .6], [.8, .6]]) { const stilt = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.1, 5), bark); stilt.position.set(sx, .55, sz); shack.add(stilt); }
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 1.5), mat(0x364458)); hut.position.y = 1.7; shack.add(hut);
    const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(1.6, .8, 4), mat(0x222c3c)); hutRoof.rotation.y = Math.PI / 4; hutRoof.position.y = 2.7; shack.add(hutRoof);
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(.4, .3), new THREE.MeshBasicMaterial({ color: 0xd7b77a })); lit.position.set(0, 1.8, .76); shack.add(lit);
    for (let i = 0; i < 10; i++) { const pad = add(new THREE.CircleGeometry(.22, 10), mat(0x32785c), -5 + i * 1.1, .0, -5.2 - (i % 3) * .6); pad.rotation.x = -Math.PI / 2; }
    const flies = Array.from({ length: 12 }, (_, i) => { const f = glowSprite('#9cd8b8', .32, .75); f.position.set(-6 + i, 1, -5.5); group.add(f); return f; });
    animators.push(t => flies.forEach((f, i) => { f.position.set(-6 + i * 1.1 + Math.sin(t * .7 + i) * .4, .8 + Math.sin(t * 1.3 + i * 2) * .3, -5.4 - (i % 3) * .8 + Math.cos(t * .5 + i) * .3); f.material.opacity = .4 + Math.sin(t * 4 + i * 3) * .4; }));
  } else if (worldIdx === 4) {
    // Carnival: a turning Ferris wheel, a striped big top, string lights and
    // a ticket booth.
    const steel = mat(0xd8dde6, { metalness: .7, roughness: .3 });
    const wheel = new THREE.Group(); wheel.position.set(3.8, 3.6, -9.4); group.add(wheel);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(2.6, .06, 8, 48), steel));
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(2.1, .04, 8, 48), steel));
    const cars = [];
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 2.6, 4), steel); spoke.position.set(Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0); spoke.rotation.z = a - Math.PI / 2; wheel.add(spoke);
      const car = new THREE.Mesh(new THREE.BoxGeometry(.38, .3, .38), mat([0xff6a8a, 0xffd36a, 0x6ad0ff][k % 3], { roughness: .4 }));
      car.userData.a = a; wheel.add(car); cars.push(car);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xfff1c0 : 0xffb0e0 })); bulb.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, .05); wheel.add(bulb);
    }
    for (const sx of [-1, 1]) { const leg = add(new THREE.CylinderGeometry(.07, .07, 4.2, 6), steel, 3.8 + sx * 1.1, 1.7, -9.4); leg.rotation.z = sx * .28; }
    animators.push(t => { wheel.rotation.z = t * .25; for (const car of cars) { car.position.set(Math.cos(car.userData.a) * 2.6, Math.sin(car.userData.a) * 2.6 - .25, 0); car.rotation.z = -wheel.rotation.z; } });
    const tentTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f4efe6' : '#c8304a'; g.fillRect(i * 16, 0, 16, 32); } const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex; })();
    add(new THREE.CylinderGeometry(2.2, 2.2, 1.5, 32, 1, true), new THREE.MeshStandardMaterial({ map: tentTex, roughness: .8, side: THREE.DoubleSide }), -3.8, .75, -9.2);
    add(new THREE.ConeGeometry(2.4, 1.8, 32, 1, true), new THREE.MeshStandardMaterial({ map: tentTex, roughness: .8, side: THREE.DoubleSide }), -3.8, 2.4, -9.2);
    add(new THREE.ConeGeometry(.12, .5, 6), mat(0xffd36a), -3.8, 3.5, -9.2);
    const strand = [];
    for (let i = 0; i < 26; i++) { const x = -6 + i * .5; const b = add(new THREE.SphereGeometry(.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xfff1c0 }), x, 1.6 - Math.sin((i % 13) / 12 * Math.PI) * .35, -4.0); strand.push(b.material); }
    animators.push(t => strand.forEach((m, i) => m.color.setHex((i + Math.floor(t * 4)) % 3 ? 0xfff1c0 : 0xff8ac8)));
    add(new THREE.BoxGeometry(.9, 1.2, .7), mat(0x2f5a9a), .6, .6, -6.6);
    add(new THREE.ConeGeometry(.75, .5, 4), mat(0xc8304a), .6, 1.45, -6.6).rotation.y = Math.PI / 4;
  } else {
    // Apocalypse: a broken skyline with scattered lit windows, a wrecked car,
    // barricades and rising smoke.
    const concrete = mat(0x4a4a50, { roughness: .95 });
    for (const [bx, bw, bh, bz] of [[-7, 2, 5.5, -11], [-4.2, 2.4, 3.8, -10.5], [-1.2, 1.8, 6.4, -11.5], [1.8, 2.6, 4.2, -10.8], [4.8, 2, 5.2, -11.2], [7.4, 2.2, 3.4, -10.4]]) {
      add(new THREE.BoxGeometry(bw, bh, 1.8), concrete, bx, bh / 2 - .1, bz);
      const jag = add(new THREE.ConeGeometry(bw * .5, .9, 3), concrete, bx + .3, bh - .1, bz); jag.rotation.z = .4;
      for (let k = 0; k < 6; k++) if ((k * 7 + bx * 3) % 3 < 1.4) add(new THREE.PlaneGeometry(.22, .28), new THREE.MeshBasicMaterial({ color: 0xffa860 }), bx - bw * .3 + (k % 3) * bw * .3, 1 + Math.floor(k / 3) * 1.2, bz + .91);
    }
    const car = new THREE.Group(); car.position.set(2.8, 0, -5.4); car.rotation.set(0, .5, .12); group.add(car);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, .45, .9), mat(0x38465e, { roughness: .85 })); body.position.y = .35; car.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(.9, .35, .8), mat(0x263142)); cab.position.set(-.1, .72, 0); car.add(cab);
    for (const [wx, wz] of [[-.6, .45], [.6, .45], [-.6, -.45], [.6, -.45]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .1, 10), mat(0x1a1a1a)); w.rotation.x = Math.PI / 2; w.position.set(wx, .18, wz); car.add(w); }
    for (const bx of [-4.4, -1.2]) { const bar = add(new THREE.BoxGeometry(1.2, .5, .2), mat(0xd8a838), bx, .3, -4.4); bar.rotation.y = .2; for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(.18, .5, .21), mat(0x222222), bx - .4 + k * .4, .3, -4.4); }
    const smoke = [-3.6, 4.2].map(x => Array.from({ length: 5 }, (_, i) => { const p = glowSprite('#5a5460', 1.6, .35); p.position.set(x, 1 + i, -9.5); group.add(p); return p; }));
    animators.push(t => smoke.flat().forEach((p, i) => { const k = ((t * .3 + i * .2) % 1); p.position.y = .8 + k * 5; p.scale.setScalar(1.2 + k * 2.4); p.material.opacity = .35 * (1 - k); }));
  }
}

// Bespoke multi-part 3D obstacle silhouettes in the Grand Botanical & Midnight Sapphire palette
export function buildObstacleModel(kind) {
  const g = new THREE.Group();
  const slate = new THREE.MeshStandardMaterial({ color: 0x303c52, roughness: .75, metalness: .15 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: .32, metalness: .72 });
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x3b66ad, roughness: .4, metalness: .3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd7b77a, roughness: .26, metalness: .82 });
  const moss = new THREE.MeshStandardMaterial({ color: 0x2f8f5c, roughness: .7 });

  if (kind === 'outpost') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.44, .5, .16, 8), slate);
    base.position.y = .08; g.add(base);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(.28, .36, .68, 8), new THREE.MeshStandardMaterial({ color: 0x2a1f3d, roughness: .55, metalness: .3 }));
    tower.position.y = .5; g.add(tower);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.31, .035, 6, 12), gold);
    collar.rotation.x = Math.PI / 2; collar.position.y = .84; g.add(collar);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.07, .2, 4), new THREE.MeshStandardMaterial({ color: 0x9e2a48, roughness: .4 }));
      spike.position.set(Math.cos(a) * .24, .94, Math.sin(a) * .24); g.add(spike);
    }
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.14, 0), new THREE.MeshStandardMaterial({ color: 0xe04868, emissive: 0x9e2240, emissiveIntensity: .8, roughness: .2 }));
    beacon.position.y = 1.06; g.add(beacon);
    g.userData.beacon = beacon;
  } else if (kind === 'urn') {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .14, 12), slate);
    foot.position.y = .07; g.add(foot);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 10), sapphire);
    belly.scale.set(1, 1.15, 1); belly.position.y = .42; g.add(belly);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.14, .18, .22, 12), sapphire);
    neck.position.y = .76; g.add(neck);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.18, .035, 8, 16), gold);
    lip.rotation.x = Math.PI / 2; lip.position.y = .88; g.add(lip);
    for (const sz of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 6, 12, Math.PI), gold);
      handle.position.set(0, .54, sz * .27); handle.rotation.y = Math.PI / 2; handle.rotation.z = sz * .3; g.add(handle);
    }
  } else if (kind === 'scarecrow') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, .96, 8), slate);
    post.position.y = .48; g.add(post);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .82, 8), slate);
    cross.rotation.x = Math.PI / 2; cross.position.y = .72; g.add(cross);
    const coat = new THREE.Mesh(new THREE.ConeGeometry(.24, .46, 8), sapphire);
    coat.position.y = .56; g.add(coat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), gold);
    head.position.y = .95; g.add(head);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .03, 12), new THREE.MeshStandardMaterial({ color: 0x182238, roughness: .7 }));
    brim.position.y = 1.07; g.add(brim);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(.16, .28, 10), new THREE.MeshStandardMaterial({ color: 0x182238, roughness: .7 }));
    crown.position.y = 1.21; g.add(crown);
  } else if (kind === 'log') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.24, .26, .92, 10), slate);
    trunk.rotation.x = Math.PI / 2; trunk.position.y = .24; g.add(trunk);
    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(.22, 10), silver);
      cap.position.set(0, .24, sz * .465); cap.rotation.y = sz > 0 ? 0 : Math.PI; g.add(cap);
    }
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, .28, 7), slate);
    stub.position.set(.16, .38, -.1); stub.rotation.z = -.7; g.add(stub);
    for (const [mx, my, mz, mr] of [[-.08, .44, .18, .15], [.08, .42, -.16, .13], [0, .47, .02, .16]]) {
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(mr, 1), moss);
      tuft.scale.set(1.1, .65, 1.1); tuft.position.set(mx, my, mz); g.add(tuft);
    }
  } else if (kind === 'barrel') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .76, 14), sapphire);
    drum.position.y = .38; g.add(drum);
    for (const hy of [.16, .6]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(.31, .025, 6, 16), silver);
      hoop.rotation.x = Math.PI / 2; hoop.position.y = hy; g.add(hoop);
    }
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(.305, .305, .14, 14), gold);
    stripe.position.y = .38; g.add(stripe);
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(.44, .46, .03, 12), moss);
    puddle.position.set(.08, .02, .1); g.add(puddle);
  } else if (kind === 'crater') {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(.48, .36, .06, 14), new THREE.MeshStandardMaterial({ color: 0x0d1324, roughness: .95 }));
    basin.position.y = .03; g.add(basin);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.44, .09, 6, 12), slate);
    rim.rotation.x = Math.PI / 2; rim.position.y = .06; g.add(rim);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + .2;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(.09, .24, 4), silver);
      shard.position.set(Math.cos(a) * .42, .14, Math.sin(a) * .42);
      shard.rotation.set(Math.sin(a) * .45, a, -Math.cos(a) * .45); g.add(shard);
    }
    const ember = new THREE.Mesh(new THREE.CircleGeometry(.22, 10), new THREE.MeshBasicMaterial({ color: 0xd7b77a, transparent: true, opacity: .55 }));
    ember.rotation.x = -Math.PI / 2; ember.position.y = .065; g.add(ember);
  } else if (kind === 'toxic' || kind === 'hose') {
    const poolColor = kind === 'toxic' ? 0x2d8a68 : 0x3b66ad;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(.5, .52, .06, 16), new THREE.MeshPhysicalMaterial({ color: poolColor, emissive: kind === 'toxic' ? 0x164a38 : 0x142c54, roughness: .18, clearcoat: 1 }));
    pool.position.y = .04; g.add(pool);
    if (kind === 'hose') {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(.26, .055, 8, 16), sapphire);
      coil.rotation.x = Math.PI / 2; coil.position.y = .1; g.add(coil);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, .22, 8), gold);
      nozzle.rotation.z = Math.PI / 2; nozzle.position.set(.26, .14, .16); g.add(nozzle);
    } else {
      for (const [bx, bz, r] of [[-.15, .1, .09], [.18, -.12, .07], [.05, .2, .06]]) {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), moss);
        bub.position.set(bx, .09, bz); g.add(bub);
      }
    }
  } else if (kind === 'grave') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(.64, .14, .4), slate);
    plinth.position.y = .07; g.add(plinth);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(.48, .62, .16), silver);
    slab.position.y = .45; g.add(slab);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .16, 12, 1, false, 0, Math.PI), silver);
    arch.rotation.set(Math.PI / 2, 0, Math.PI / 2); arch.position.y = .76; g.add(arch);
  } else if (kind === 'crate') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(.68, .68, .68), sapphire);
    box.position.y = .34; g.add(box);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.72, .12, .72), gold);
    frame.position.y = .62; g.add(frame);
    const band = new THREE.Mesh(new THREE.BoxGeometry(.72, .12, .72), silver);
    band.position.y = .1; g.add(band);
  } else if (kind === 'hay') {
    for (const [hx, hy, hz] of [[0, .2, -.16], [0, .2, .18], [0, .48, 0]]) {
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .68, 12), gold);
      bale.rotation.z = Math.PI / 2; bale.position.set(hx, hy, hz); g.add(bale);
    }
  } else if (kind === 'balloon') {
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .14, 10), silver);
    weight.position.y = .07; g.add(weight);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .78, 6), gold);
    pole.position.y = .46; g.add(pole);
    for (const [bx, by, bz, c] of [[0, .92, 0, 0x4a78c2], [-.14, .82, .1, 0xd7b77a], [.14, .84, -.1, 0xc83e5e]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshPhysicalMaterial({ color: c, roughness: .2, clearcoat: .8 }));
      b.scale.y = 1.2; b.position.set(bx, by, bz); g.add(b);
    }
  } else {
    // Boulder
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(.42, 1), slate);
    main.scale.set(1.1, .85, 1.0); main.position.y = .34; g.add(main);
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(.22, 0), silver);
    chip.position.set(.26, .18, .2); g.add(chip);
    const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(.14, 1), moss);
    tuft.position.set(-.18, .54, -.06); g.add(tuft);
  }
  return g;
}

// Sculpted champagne-gold & sapphire Garden Guardian staff/mallet held by the avatar
export function buildGuardianStaff() {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: .78, roughness: .22 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .88, roughness: .18 });
  const sapphireMat = new THREE.MeshPhysicalMaterial({ color: 0x4a78c2, emissive: 0x1d3f7a, emissiveIntensity: .65, roughness: .15, clearcoat: 1 });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, .88, 10), shaftMat);
  shaft.position.y = .14; g.add(shaft);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(.032, 8, 6), goldMat);
  pommel.position.y = -.3; g.add(pommel);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .08, 10), goldMat);
  collar.position.y = .48; g.add(collar);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(.058, .064, .24, 12), goldMat);
  head.rotation.z = Math.PI / 2; head.position.y = .58; g.add(head);
  for (const sx of [-.13, .13]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.062, 10, 8), sapphireMat);
    cap.position.set(sx, .58, 0); g.add(cap);
  }
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(.055, 0), sapphireMat);
  finial.position.y = .7; g.add(finial);
  g.userData.finial = finial;
  return g;
}
