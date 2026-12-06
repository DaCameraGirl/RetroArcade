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
  const potMat = pbr('soil', { color: 0x6b442a });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(.28, .34, .1, 12), potMat);
  mound.position.y = .05; g.add(mound);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ec44d, roughness: .42, metalness: .05 });
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.24, 10, 8), leafMat);
    leaf.scale.set(1.65, .26, .88);
    const a = i * Math.PI * 2 / 5;
    leaf.position.set(Math.cos(a) * .26, .09, Math.sin(a) * .26);
    leaf.rotation.y = -a;
    g.add(leaf);
  }

  const tierCrown = new THREE.Mesh(new THREE.TorusGeometry(.24, .038, 6, 14), new THREE.MeshStandardMaterial({ color: 0xffe048, metalness: .88, roughness: .18 }));
  tierCrown.rotation.x = Math.PI / 2; tierCrown.position.y = 1.04; tierCrown.visible = false;
  g.add(tierCrown);

  const headMat = new THREE.MeshPhysicalMaterial({ color: def.color, emissive: def.color, emissiveIntensity: .3, roughness: .28, clearcoat: .7 });

  if (def.id === 'savage_sun') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .095, .52, 10), leafMat);
    stem.position.y = .3; g.add(stem);
    const head = new THREE.Group(); head.position.y = .68; g.add(head);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.27, 14, 12), new THREE.MeshStandardMaterial({ color: 0x6e3814, roughness: .5 }));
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
      const spot = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x62f568 }));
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
    head.add(glowSprite('#48f0ff', 1.0, .55));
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
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, .35, 10), pbr('wood', { color: 0x6b4222 }));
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
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.06, .24, 5), new THREE.MeshPhysicalMaterial({ color: 0xb0f6ff, roughness: .1, clearcoat: 1 }));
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
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.56, .42, .55, 12), new THREE.MeshStandardMaterial({ color: 0xb8522e, roughness: .7 }));
  pot.position.y = .28; g.add(pot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.15, 10), new THREE.MeshStandardMaterial({ color: 0x2ec44d, roughness: .5 }));
  stem.position.y = 1.0; g.add(stem);
  const head = new THREE.Group(); head.position.set(0, 1.72, 0); head.rotation.y = -Math.PI * .32; g.add(head);
  const core = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 14), new THREE.MeshStandardMaterial({ color: 0x6e3814, roughness: .5 }));
  core.scale.x = .65; head.add(core);
  const petals = new THREE.Group(); head.add(petals);
  const petalMat = new THREE.MeshPhysicalMaterial({ color: 0xffdc48, emissive: 0xffb820, emissiveIntensity: .35, roughness: .25, clearcoat: .7 });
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
  const aura = glowSprite('#ffe048', 2.4, .45); aura.position.y = 1.7; g.add(aura);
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
  const skinMat = new THREE.MeshStandardMaterial({ color: type.skin || 0x70b868, roughness: .65 });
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

  const eyeColor = type.boss ? 0xff3b52 : 0xffe448;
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
    const club = new THREE.Mesh(new THREE.CylinderGeometry(.06, .12, .85, 8), pbr('wood', { color: 0x6b4428 }));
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
  const barkMat = pbr('wood', { color: worldIdx === 1 ? 0x2c2a35 : worldIdx === 5 ? 0x262226 : 0x593a22, roughness: 0.88 });
  const folPalettes = [
    [0x2b8a3e, 0x37b24d, 0x206a2e], // 0 Backyard lush oak
    [0x263240, 0x334155, 0x1e293b], // 1 Haunted Cemetery
    [0xc96a22, 0xe08a2e, 0x9c4618], // 2 Abandoned Farm autumn
    [0x1f6842, 0x2d8654, 0x164a30], // 3 Toxic Swamp
    [0x7e22ce, 0xa855f7, 0x581c87], // 4 Midnight Carnival
    [0x3a3236, 0x4b4246, 0x2a2226], // 5 Apocalypse
  ][worldIdx] || [0x2b8a3e, 0x37b24d, 0x206a2e];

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
  const ground = new THREE.Mesh(new THREE.BoxGeometry(22, .24, 15), pbr('soil', { repeat: 6, color: w.soil }));
  ground.position.y = -.15; group.add(ground);

  // Rolling horizon hills + clouds
  const hillColor = [0x2a6f3a, 0x1b2232, 0x705428, 0x1e4d32, 0x2c1448, 0x262228][worldIdx];
  const hillMat = new THREE.MeshStandardMaterial({ color: hillColor, roughness: 0.9 });
  for (const [hx, hz, rx, ry, rz] of [[-9, -11, 7, 2.4, 4], [0, -12.5, 9, 2.8, 4.5], [9.5, -11, 7, 2.2, 4]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), hillMat);
    hill.scale.set(rx, ry, rz); hill.position.set(hx, -.6, hz); group.add(hill);
  }
  if (worldIdx !== 1 && worldIdx !== 4) {
    const cloudMat = new THREE.MeshStandardMaterial({ color: worldIdx === 5 ? 0x64748b : 0xf8fafc, roughness: 0.95 });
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
    color: worldIdx === 1 ? 0x2a2c38 : worldIdx === 2 ? 0x8b5a34 : worldIdx === 4 ? 0xff4fd8 : 0xf0eadc,
    roughness: .62,
  });
  for (let x = -5.8; x <= 6.2; x += .58) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, .88, .08), fenceMat);
    post.position.set(x, .44, -3.35); group.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.1, .16, 4), fenceMat);
    cap.rotation.y = Math.PI / 4; cap.position.set(x, .95, -3.35); group.add(cap);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(12.5, .1, .06), fenceMat);
  rail.position.set(.2, .54, -3.38); group.add(rail);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(11.4, .08, .22), pbr('rock', { repeat: 4, color: 0x707480 }));
  curb.position.set(.35, .02, -3.18); group.add(curb);
  const edgingColors = [0xaaa38a, 0x666373, 0xad8c63, 0x657065, 0x806785, 0x796d5c];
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
  const groundcovers = [0x568244, 0x38484a, 0x958343, 0x4a8757, 0x6c527a, 0x65754a];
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
  const wallColor = [0xa86e42, 0x454858, 0xa83232, 0x3b5842, 0x5c2478, 0x3a383a][worldIdx];
  const roofColor = [0xc83e3e, 0x222536, 0x6b2020, 0x24402b, 0xff4fd8, 0x5a2428][worldIdx];
  const shed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 7.2), pbr('wood', { repeat: 2, color: wallColor }));
  shed.position.set(-7.0, .92, 0); group.add(shed);
  // Porch overhang + support posts + front door
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(.75, .12, 3.2), new THREE.MeshStandardMaterial({ color: roofColor, roughness: .5 }));
  porchRoof.position.set(-5.75, 1.48, 0); porchRoof.rotation.z = -.18; group.add(porchRoof);
  for (const pz of [-1.4, 1.4]) {
    const pPost = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.45, 8), fenceMat);
    pPost.position.set(-5.5, .72, pz); group.add(pPost);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.15, .72), new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: .6 }));
  door.position.set(-6.02, .58, 0); group.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd24c, metalness: .9, roughness: .2 }));
  knob.position.set(-5.95, .56, .22); group.add(knob);
  // Framed windows with shutters
  for (const wz of [-2.1, 2.1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.1, .68, .88), fenceMat);
    frame.position.set(-6.02, 1.12, wz); group.add(frame);
    const win = new THREE.Mesh(new THREE.BoxGeometry(.12, .52, .72), new THREE.MeshBasicMaterial({ color: 0xffe69a }));
    win.position.set(-6.01, 1.12, wz); group.add(win);
  }
  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.45, 1.2, .45), pbr('rock', { color: 0x7f1d1d }));
  chimney.position.set(-7.3, 2.55, -1.9); group.add(chimney);

  for (const lz of [-3.1, 3.1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x222630 }));
    post.position.set(-5.7, .6, lz); group.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe488 }));
    lamp.position.set(-5.7, 1.26, lz); group.add(lamp);
  }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 7.6, 3), new THREE.MeshStandardMaterial({ color: roofColor, roughness: .55 }));
  roof.rotation.x = Math.PI / 2; roof.rotation.y = Math.PI; roof.scale.set(1.18, 1, .68); roof.position.set(-7.0, 2.25, 0); group.add(roof);

  // Garden road / stepping-stone path on right
  const path = new THREE.Mesh(new THREE.BoxGeometry(2.8, .05, 7.8), pbr('rock', { repeat: 3, color: worldIdx === 3 ? 0x245838 : 0x5c5e6a }));
  path.position.set(7.2, .01, 0); group.add(path);
  for (let pz = -3.0; pz <= 3.0; pz += 1.0) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(.26, .28, .04, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: .85 }));
    stone.position.set(6.45 + (pz % 2) * .25, .04, pz); group.add(stone);
  }

  // Detailed multi-branched trees
  for (const [tx, tz, sc] of [[-7.2, -5.2, 1.1], [-2.5, -5.5, 1.0], [3.5, -5.4, 1.05], [7.8, -5.0, 0.95]]) {
    group.add(buildDetailedTree(worldIdx, tx, tz, sc));
  }

  // Distant background neighborhood houses / world landmarks
  for (const [bx, bz, bw, bh, bd, col, rcol] of [
    [-5.5, -8.5, 2.4, 1.8, 2.0, 0xe2d4b7, 0x993838],
    [1.2, -9.2, 2.8, 2.1, 2.2, 0xcbd5e1, 0x334155],
    [6.8, -8.4, 2.2, 1.7, 1.8, 0xfde68a, 0x7c2d12],
  ]) {
    const bgWall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color: worldIdx === 1 ? 0x2d3240 : col, roughness: .8 }));
    bgWall.position.set(bx, bh / 2 - .1, bz); group.add(bgWall);
    const bgRoof = new THREE.Mesh(new THREE.ConeGeometry(bw * .78, 1.1, 4), new THREE.MeshStandardMaterial({ color: worldIdx === 4 ? 0xff4fd8 : rcol, roughness: .6 }));
    bgRoof.rotation.y = Math.PI / 4; bgRoof.position.set(bx, bh + .42, bz); group.add(bgRoof);
  }

  // World-specific atmospheric props behind the fence
  if (worldIdx === 0) {
    for (let x = -4.5; x <= 5.5; x += 2.0) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.32, 1), new THREE.MeshStandardMaterial({ color: 0x2b8a3e, roughness: .8, flatShading: true }));
      bush.position.set(x, .22, -3.75); group.add(bush);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshStandardMaterial({ color: x % 4 ? 0xff4fd8 : 0xffe448, roughness: .5 }));
      fl.position.set(x, .42, -3.65); group.add(fl);
    }
  } else if (worldIdx === 1) {
    for (const gx of [-3.5, 0.5, 4.2]) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(.48, .72, .16), pbr('rock', { color: 0x5a606e }));
      stone.position.set(gx, .36, -4.1); stone.rotation.z = (gx % 2) * .08; group.add(stone);
    }
  } else if (worldIdx === 2) {
    for (const hx of [-3.2, 3.8]) {
      const hay = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .62, 12), new THREE.MeshStandardMaterial({ color: 0xd9a838, roughness: .9 }));
      hay.rotation.z = Math.PI / 2; hay.position.set(hx, .38, -4.0); group.add(hay);
    }
  } else if (worldIdx === 3) {
    for (const sx of [-3.0, 1.8, 5.0]) {
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(.65, .65, .04, 14), new THREE.MeshBasicMaterial({ color: 0x39ff9a }));
      pool.position.set(sx, .02, -4.1); group.add(pool);
    }
  } else if (worldIdx === 4) {
    for (let x = -5; x <= 5; x += 1.6) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: x % 3 ? 0xff4fd8 : 0x3ff6ff }));
      bulb.position.set(x, 1.05, -3.35); group.add(bulb);
    }
  } else if (worldIdx === 5) {
    for (const bx of [-3.5, 2.5]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, .52, .24), pbr('brushed', { color: 0x475569, metal: true }));
      bar.position.set(bx, .26, -3.9); group.add(bar);
    }
  }
}
