import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model } from '../core/assets.js';

const W = 15, H = 11, TILE = .86;
const idx = (x, y) => y * W + x;
const pos = (x, y) => new THREE.Vector3((x - 7) * TILE, .35, (y - 5) * TILE);
const dirs = { up: [0,-1], down: [0,1], left: [-1,0], right: [1,0] };
const neighbors = (map, x, y) => Object.entries(dirs).map(([d,[dx,dy]]) => {
  let nx = x + dx, ny = y + dy;
  if (y === 5 && nx < 0) nx = W - 1;
  if (y === 5 && nx >= W) nx = 0;
  return { d, x: nx, y: ny };
}).filter(n => n.x >= 0 && n.x < W && n.y >= 0 && n.y < H && map[idx(n.x,n.y)] === 1);

function lanternSpirit(color) {
  const root = new THREE.Group();
  const robe = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .48, roughness: .32, clearcoat: .65 });
  root.userData.robe = robe;
  root.userData.color = color;
  const body = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, .27), new THREE.Vector2(.14, .25), new THREE.Vector2(.24, .15),
    new THREE.Vector2(.26, -.02), new THREE.Vector2(.24, -.21), new THREE.Vector2(.21, -.24),
  ], 18), robe);
  root.add(body);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), robe);
    scallop.position.set(Math.cos(a) * .18, -.22, Math.sin(a) * .18);
    root.add(scallop);
  }
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x17204b });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), white);
    eye.scale.z = .55; eye.position.set(side * .09, .085, .218); root.add(eye);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.034, 10, 8), pupil);
    dot.position.set(side * .09, .085, .257); root.add(dot);
  }
  return root;
}

function bonusFruit() {
  const root = new THREE.Group();
  const red = new THREE.MeshPhysicalMaterial({ color: 0xe9224d, emissive: 0x681326, emissiveIntensity: .5, roughness: .24, clearcoat: 1 });
  const green = new THREE.MeshStandardMaterial({ color: 0x5be23d, roughness: .5, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), red);
    cherry.position.set(side * .11, -.08, 0); root.add(cherry);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .28, 7), green);
    stem.position.set(side * .06, .14, 0); stem.rotation.z = side * .37; root.add(stem);
  }
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 7), green);
  leaf.scale.set(1.7, .25, .7); leaf.position.set(.1, .29, 0); leaf.rotation.z = .45; root.add(leaf);
  return root;
}

function maze(seed) {
  let random = seed >>> 0;
  const rand = () => { random = (1664525 * random + 1013904223) >>> 0; return random / 4294967296; };
  const map = new Uint8Array(W * H), stack = [[7,5]];
  map[idx(7,5)] = 1;
  while (stack.length) {
    const [x,y] = stack[stack.length - 1];
    const options = [[2,0],[-2,0],[0,2],[0,-2]].map(([dx,dy]) => [x+dx,y+dy,x+dx/2,y+dy/2])
      .filter(([nx,ny]) => nx > 0 && nx < W-1 && ny > 0 && ny < H-1 && !map[idx(nx,ny)]);
    if (!options.length) { stack.pop(); continue; }
    const [nx,ny,mx,my] = options[Math.floor(rand() * options.length)];
    map[idx(mx,my)] = map[idx(nx,ny)] = 1; stack.push([nx,ny]);
  }
  // Extra passages connect existing corridors without creating isolated pellets.
  for (let y = 1; y < H-1; y++) for (let x = 1; x < W-1; x++) {
    if (map[idx(x,y)] || rand() >= .18) continue;
    if ((map[idx(x-1,y)] && map[idx(x+1,y)]) || (map[idx(x,y-1)] && map[idx(x,y+1)])) map[idx(x,y)] = 1;
  }
  for (let x of [0,W-1]) map[idx(x,5)] = 1;
  map[idx(1,5)] = map[idx(W-2,5)] = 1;
  map[idx(7,9)] = map[idx(7,8)] = map[idx(7,7)] = 1;
  return map;
}

function nextStep(map, start, target, frightened) {
  const available = neighbors(map, start.x, start.y);
  if (!available.length) return start;
  if (frightened) return available.reduce((best,n) => {
    const dist = Math.abs(n.x-target.x) + Math.abs(n.y-target.y);
    return dist > best.dist ? { ...n, dist } : best;
  }, { ...available[0], dist: -1 });
  const queue = [start], seen = new Set([idx(start.x,start.y)]), parent = new Map();
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node.x === target.x && node.y === target.y) break;
    for (const n of neighbors(map,node.x,node.y)) {
      const key = idx(n.x,n.y); if (seen.has(key)) continue;
      seen.add(key); parent.set(key, idx(node.x,node.y)); queue.push(n);
    }
  }
  let key = idx(target.x,target.y), previous = parent.get(key);
  if (previous === undefined) return available[Math.floor(Math.random() * available.length)];
  while (previous !== idx(start.x,start.y) && previous !== undefined) { key = previous; previous = parent.get(key); }
  return { x: key % W, y: Math.floor(key / W) };
}

export function createSporeRunner(ctx) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#070e17');
  scene.fog = new THREE.FogExp2('#081422', .035);
  scene.add(new THREE.HemisphereLight(0x89e4cf, 0x07191a, 2.3));
  const moon = new THREE.DirectionalLight(0xb5ceff, 2.2); moon.position.set(-5,12,-6); scene.add(moon);
  for (const [x,z,c] of [[-5,-4,0x49ff9a],[5,-4,0xff4fd8],[-5,4,0x39d8ff],[5,4,0xffd86b]]) {
    const light = new THREE.PointLight(c, 8, 6, 2); light.position.set(x,2,z); scene.add(light);
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(15,.2,12), new THREE.MeshPhysicalMaterial({ color: 0x03070d, roughness: .23, metalness: .38, clearcoat: .7 }));
  floor.position.y = -.1; scene.add(floor);
  const camera = new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,60);
  camera.position.set(0,10.5,10.5); camera.lookAt(0,0,0);
  const fx = new Fx(scene,ctx.renderer.preset.particles,450);
  const firefly = new THREE.Group(); scene.add(firefly);
  const body = new THREE.Mesh(new THREE.SphereGeometry(.29,24,16,Math.PI*.18,Math.PI*1.64),new THREE.MeshPhysicalMaterial({ color:0xffce32,emissive:0x9b480a,emissiveIntensity:.55,roughness:.28,clearcoat:1 }));
  body.rotation.y = Math.PI / 2; firefly.add(body);
  const lamp = glowSprite('#ffdc60',.55,.55); lamp.position.z = .18; firefly.add(lamp);
  const wingMat = new THREE.MeshPhysicalMaterial({ color:0xcbffff,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false,metalness:.1,roughness:.1 });
  const wings = [];
  for (const side of [-1,1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(.2,12,7,0,Math.PI*2,0,Math.PI/2),wingMat);
    wing.scale.set(.5,.08,.8); wing.position.set(side*.16,.12,-.06); firefly.add(wing); wings.push(wing);
  }
  const trail = glowSprite('#ffd96c',.4,.5); trail.position.y = -.03; firefly.add(trail);
  const wallMat = new THREE.MeshPhysicalMaterial({ color:0x1654d9, emissive:0x06247a, emissiveIntensity:.7, metalness:.22, roughness:.3, clearcoat:.9 });
  const wallTopMat = new THREE.MeshBasicMaterial({ color:0x3d86ff,toneMapped:false });
  const pelletMat = new THREE.MeshBasicMaterial({ color:0xffffff,toneMapped:false });
  const powerMat = new THREE.MeshBasicMaterial({ color:0xffd5ec,toneMapped:false });
  let walls, caps, pellets, powers, pelletSlots = new Map(), map, remaining = 0;
  const beetles = [], decor = [];
  const fruit = bonusFruit(); scene.add(fruit); fruit.visible = false;
  let x = 7, y = 9, score = 0, lives = 3, level = 1, state = 'ready', time = 0, moveClock = 0, bugClock = 0, power = 0, invuln = 0, chain = 0, disposed = false, generation = 0, fruitNext = 7;
  const dummy = new THREE.Object3D();
  const place = (mesh,i,gx,gy,scale=1) => { dummy.position.copy(pos(gx,gy)); dummy.position.y = mesh===walls?.mesh ? .42 : mesh===caps?.mesh ? .81 : .15; dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix); };
  function removeLevel() {
    for (const part of [walls,caps,pellets,powers]) if (part) { scene.remove(part.mesh); part.mesh.geometry.dispose(); }
    for (const bug of beetles) scene.remove(bug.mesh); beetles.length = 0;
    for (const d of decor) scene.remove(d); decor.length = 0;
  }
  function build() {
    removeLevel(); generation++; const currentGeneration = generation;
    map = maze(1984+level*307); x=7; y=9; power=0; chain=0; moveClock=0; bugClock=0;
    const wallCells=[], pelletCells=[], powerCells=[];
    for (let gy=0;gy<H;gy++) for (let gx=0;gx<W;gx++) {
      if (!map[idx(gx,gy)]) wallCells.push([gx,gy]);
      else if (!(gx===7&&gy===9)) ((gx===1||gx===13)&&(gy===1||gy===9)?powerCells:pelletCells).push([gx,gy]);
    }
    const make = (geometry,material,cells) => ({ mesh:new THREE.InstancedMesh(geometry,material,cells.length),cells });
    walls=make(new THREE.BoxGeometry(TILE*.96,.72,TILE*.96),wallMat,wallCells);
    caps=make(new THREE.BoxGeometry(TILE*.97,.05,TILE*.97),wallTopMat,wallCells);
    pellets=make(new THREE.SphereGeometry(.055,8,6),pelletMat,pelletCells);
    powers=make(new THREE.SphereGeometry(.16,12,8),powerMat,powerCells);
    pelletSlots=new Map(); remaining=pelletCells.length+powerCells.length;
    for (const part of [walls,caps,pellets,powers]) {
      part.cells.forEach(([gx,gy],i) => { place(part.mesh,i,gx,gy); if (part===pellets||part===powers) pelletSlots.set(idx(gx,gy),{part,i,power:part===powers}); });
      part.mesh.instanceMatrix.needsUpdate=true; scene.add(part.mesh);
    }
    for (let i=0;i<4;i++) {
      const bx=[3,5,9,11][i],by=1;
      const root=lanternSpirit([0xff6480,0x69dfff,0xffad4d,0xd896ff][i]);
      root.position.copy(pos(bx,by)); scene.add(root);
      const bug={x:bx,y:by,mesh:root,home:[bx,by],active:true}; beetles.push(bug);
    }
    // Original forest scenery outside the maze footprint.
    for (const [dx,dz] of [[-7.1,-4.5],[7.1,-4.5],[-7.1,4.5],[7.1,4.5]]) {
      model('mushroom',{height:1.1}).then(figure=>{ if(disposed||generation!==currentGeneration) return; figure.position.set(dx,0,dz); scene.add(figure); decor.push(figure); }).catch(()=>{});
    }
    firefly.position.copy(pos(x,y));
    fruit.visible = false; fruitNext = time + 1; fruit.position.copy(pos(7,5)); fruit.position.y = .28;
    ctx.hud({score,hi:Save.hi('spore-runner'),level:`LEVEL ${level}`,lives:'♥'.repeat(lives),title:'SPORE RUNNER'});
  }
  function pickup() {
    const slot=pelletSlots.get(idx(x,y)); if(!slot) return;
    pelletSlots.delete(idx(x,y)); remaining--;
    place(slot.part.mesh,slot.i,x,y,.001); slot.part.mesh.instanceMatrix.needsUpdate=true;
    score+=slot.power?50:10; Audio.sfx(slot.power?'power':'chomp');
    if(slot.power) { power=7;chain=0; fx.ring(firefly.position,0xffdd77,.45); }
    if(score>=10000) ctx.achieve('spore-runner:score');
    ctx.hud({score});
    if(remaining===0) { level++; Audio.sfx('levelup'); build(); }
  }
  function hurt() {
    if(invuln>0) return;
    lives--; invuln=2; Audio.sfx('die'); fx.explosion(firefly.position,0x59ff9f,.7);
    x=7;y=9;firefly.position.copy(pos(x,y));
    ctx.hud({lives:'♥'.repeat(Math.max(lives,0))});
    if(lives<=0) { state='over';ctx.gameOver(score); }
  }
  function collision() {
    for(const bug of beetles) if(bug.active&&bug.x===x&&bug.y===y) {
      if(power>0) { bug.active=false;bug.mesh.visible=false;chain++;score+=200*2**(chain-1);Audio.sfx('pop');fx.burst(bug.mesh.position,0xff68e6,20);ctx.hud({score});if(chain===4)ctx.achieve('spore-runner:chain'); }
      else hurt();
    }
  }
  function update(dt) {
    if(state!=='playing')return;
    dt=Math.min(dt,.05);time+=dt;moveClock-=dt;bugClock-=dt;power-=dt;invuln-=dt;
    if (!fruit.visible && time >= fruitNext) fruit.visible = true;
    if (fruit.visible) { fruit.rotation.y += dt * 1.7; fruit.position.y = .28 + Math.sin(time * 5) * .055; }
    const direction=Input.dir4();
    if(direction&&moveClock<=0) {
      const n=neighbors(map,x,y).find(n=>n.d===direction);
      if(n) { x=n.x;y=n.y;moveClock=.13-Math.min(.04,level*.006);pickup();collision();
        if (fruit.visible && x === 7 && y === 5) { fruit.visible = false; fruitNext = time + 18; score += 500; Audio.sfx('pickup'); fx.burst(fruit.position, 0xff4062, 24); ctx.hud({score}); }
      }
    }
    const goal=pos(x,y);firefly.position.lerp(goal,Math.min(1,dt*15));
    firefly.position.y=.35+Math.sin(time*14)*.04;
    wings.forEach((wing,i)=>{wing.rotation.z=(i?1:-1)*(.25+Math.sin(time*36)*.38);});
    firefly.visible=invuln<=0||Math.floor(time*12)%2===0;
    if(bugClock<=0) {
      bugClock=.36-Math.min(.16,level*.02);
      for(const bug of beetles) if(bug.active) {
        const next=nextStep(map,bug,{x,y},power>0);
        bug.x=next.x;bug.y=next.y;collision();
      }
    }
    for(const bug of beetles) if(bug.active) {
      bug.mesh.position.lerp(pos(bug.x,bug.y),Math.min(1,dt*9));
      const robe = bug.mesh.userData.robe;
      const color = power > 0 ? 0x405dff : bug.mesh.userData.color;
      if (robe.color.getHex() !== color) { robe.color.setHex(color); robe.emissive.setHex(color); }
      bug.mesh.scale.setScalar(power>0?.86:1);
    }
    fx.update(dt,camera);
  }
  return {id:'spore-runner',title:'SPORE RUNNER',scene,camera,
    start(){state='playing';Save.countPlay('spore-runner');ctx.achieve('spore-runner:play');build();},
    update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;state='playing';build();},
    dispose(){disposed=true;fx.dispose();removeLevel();scene.remove(firefly);floor.geometry.dispose();},
    qa(){return {id:'spore-runner',score,lives,level,state,enemies:beetles.filter(b=>b.active).length,remaining,fruitVisible:fruit.visible,shotsFired:0,bullets:0,player:firefly.position.toArray(),elapsed:time,power};},
  };
}
