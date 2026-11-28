import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp=THREE.MathUtils.clamp;
export function createOrbitSiege(ctx,id='orbit-siege'){
  const swarm=id==='swarm-strike';
  const scene=new THREE.Scene();scene.background=new THREE.Color(swarm?'#150925':'#060b19');scene.fog=new THREE.Fog(swarm?'#150925':'#060b19',17,42);
  scene.add(new THREE.HemisphereLight(0x98bcff,0x211d45,2.1));
  const moon=new THREE.DirectionalLight(0xc5e8ff,2.1);moon.position.set(-6,10,4);scene.add(moon);
  const camera=new THREE.PerspectiveCamera(53,innerWidth/innerHeight,.1,80);camera.position.set(0,9.8,16);camera.lookAt(0,0,0);
  const ground=new THREE.Mesh(new THREE.BoxGeometry(16,.25,15),pbr(swarm?'brushed':'rock',{repeat:5,color:swarm?0x494178:0x6876a2,metal:swarm}));ground.position.y=-.18;scene.add(ground);
  const grid=new THREE.GridHelper(15,15,0x5d8db9,0x33415e);grid.position.y=-.025;scene.add(grid);
  const stars=new Float32Array(1200);for(let i=0;i<stars.length;i+=3){stars[i]=Math.random()*38-19;stars[i+1]=Math.random()*14+2;stars[i+2]=Math.random()*42-20;}
  const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.BufferAttribute(stars,3));scene.add(new THREE.Points(starGeo,new THREE.PointsMaterial({color:0x9dd8ff,size:.045})));
  if(swarm){
    const planet=new THREE.Mesh(new THREE.SphereGeometry(5,32,20),new THREE.MeshStandardMaterial({color:0x7151a8,emissive:0x291257,emissiveIntensity:.5,roughness:1}));planet.position.set(0,-4,-20);scene.add(planet);
    const ring=new THREE.Mesh(new THREE.RingGeometry(5.7,7,64),new THREE.MeshBasicMaterial({color:0xdd98f4,side:THREE.DoubleSide,transparent:true,opacity:.32}));ring.position.copy(planet.position);ring.rotation.x=-.6;scene.add(ring);
  }
  const fx=new Fx(scene,ctx.renderer.preset.particles,650);
  const tank=new THREE.Group();tank.position.set(0,.36,5.8);scene.add(tank);
  const hull=new THREE.Mesh(new THREE.BoxGeometry(.8,.3,.62),new THREE.MeshStandardMaterial({color:0x388d9e,metalness:.7,roughness:.25}));tank.add(hull);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,.72,12),new THREE.MeshStandardMaterial({color:0x9cecff,metalness:.7,roughness:.2}));barrel.rotation.x=Math.PI/2;barrel.position.z=-.5;tank.add(barrel);
  const tankGlow=glowSprite('#39ffe0',1.2,.35);tankGlow.position.y=.15;tank.add(tankGlow);
  let disposed=false;model(swarm?'ship_b':'speeder',{height:.65}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.36;tank.add(figure);hull.visible=false;}).catch(()=>{});
  const droneGeo=new THREE.OctahedronGeometry(.32,1),droneMat=new THREE.MeshPhysicalMaterial({color:0x67e8ff,emissive:0x18baf0,emissiveIntensity:.95,metalness:.55,roughness:.15,clearcoat:1});
  const bunkerGeo=new THREE.BoxGeometry(.28,.28,.28),bunkerMat=new THREE.MeshStandardMaterial({color:0x5aefcf,emissive:0x126f66,emissiveIntensity:.5,metalness:.3,roughness:.28});
  const boltGeo=new THREE.SphereGeometry(.09,10,8),boltMat=new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const enemyBoltMat=new THREE.MeshBasicMaterial({color:0xff8869,toneMapped:false});
  const beamGeo=new THREE.ConeGeometry(.72,2.8,20),beamMat=new THREE.MeshBasicMaterial({color:0x8cf8ff,transparent:true,opacity:.25,depthWrite:false,side:THREE.DoubleSide});
  let drones=[],bunkers=[],shots=[],enemyShots=[],mystery=null;
  let waveToken=0;
  let score=0,lives=3,level=1,state='ready',elapsed=0,fireCooldown=0,enemyCooldown=1.2,formationX=0,formationZ=0,formationDir=1,mysteryTimer=12,invulnerable=0,shotsFired=0,diveTimer=4,twin=false,captured=false;
  function clearArray(array){for(const item of array)scene.remove(item.mesh);array.length=0;}
  function addBunkers(){
    clearArray(bunkers);
    for(const cx of [-4.8,-1.6,1.6,4.8])for(let row=0;row<3;row++)for(let col=0;col<7;col++){
      if(row===0&&(col===0||col===6))continue;
      if(row===2&&col>=2&&col<=4)continue;
      const mesh=new THREE.Mesh(bunkerGeo,bunkerMat);mesh.position.set(cx+(col-3)*.31,.2+row*.3,3.7);scene.add(mesh);
      bunkers.push({mesh,hp:2});
    }
  }
  function newWave(){
    const token=++waveToken;
    for(const drone of drones)drone.mesh.material.dispose();
    clearArray(drones);clearArray(shots);clearArray(enemyShots);
    if(mystery){scene.remove(mystery.mesh);mystery=null;}
    formationX=0;formationZ=0;formationDir=1;mysteryTimer=11;enemyCooldown=1;diveTimer=3;captured=false;
    const rows=swarm?4:5,cols=swarm?8:9;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const mesh=new THREE.Mesh(droneGeo,droneMat.clone());
      mesh.material.color.set(swarm?['#ffe45c','#ff689f','#b76fff','#68dfff'][row]:['#ff7b95','#ffad68','#ffe66d','#82f8d4','#6ac6ff'][row]);
      mesh.material.emissive.copy(mesh.material.color).multiplyScalar(.4);
      const baseX=(col-(cols-1)/2)*1.12;
      mesh.position.set(baseX,.5,-5.6+row*.77);scene.add(mesh);
      const captor=swarm&&row===0&&col===3;
      const drone={mesh,x:baseX,z:-5.6+row*.77,row,alive:true,diving:0,captor,beam:null};
      if(captor){const beam=new THREE.Mesh(beamGeo,beamMat);beam.rotation.x=Math.PI/2;beam.position.z=1.4;beam.visible=false;mesh.add(beam);drone.beam=beam;}
      drones.push(drone);
      if(swarm&&row===0){
        model('spider_static',{height:.62}).then(figure=>{
          if(disposed||token!==waveToken)return;
          figure.traverse(o=>{o.userData.sharedAsset=true;if(o.isSkinnedMesh)o.frustumCulled=false;});
          figure.position.y=-.3;
          mesh.add(figure);
        }).catch(()=>{});
      }
    }
    if(swarm)clearArray(bunkers);else addBunkers();
    Audio.sfx('levelup');ctx.hud({score,hi:Save.hi(id),level:`WAVE ${level}${swarm&&level%4===0?' · BONUS':''}`,lives:'♥'.repeat(lives),title:swarm?'SWARM STRIKE':'ORBIT SIEGE'});
  }
  function fire(){
    if(fireCooldown>0||shots.length>=3)return;
    fireCooldown=.2;shotsFired++;Audio.sfx('laser');
    for(const offset of twin?[-.27,.27]:[0]){
      const mesh=new THREE.Mesh(boltGeo,boltMat);mesh.position.copy(tank.position);mesh.position.x+=offset;mesh.position.z-=.55;scene.add(mesh);shots.push({mesh});
    }
  }
  function enemyFire(){
    const alive=drones.filter(d=>d.alive);if(!alive.length)return;
    const drone=alive[Math.floor(Math.random()*alive.length)];
    const mesh=new THREE.Mesh(boltGeo,enemyBoltMat);mesh.position.copy(drone.mesh.position);scene.add(mesh);enemyShots.push({mesh});
    Audio.sfx('pew',{vol:.38});
  }
  function damagedBunker(shot,fromEnemy){
    for(let j=bunkers.length-1;j>=0;j--){const bunker=bunkers[j];
      if(Math.abs(shot.mesh.position.x-bunker.mesh.position.x)<.22&&Math.abs(shot.mesh.position.z-bunker.mesh.position.z)<.26){
        bunker.hp--;fx.burst(bunker.mesh.position,0x74ffe0,6,{speed:1.6});
        if(bunker.hp<=0){scene.remove(bunker.mesh);bunkers.splice(j,1);}else bunker.mesh.material=bunkerMat;
        return true;
      }
    }return false;
  }
  function hurt(){
    if(invulnerable>0)return;
    lives--;invulnerable=2;fx.explosion(tank.position,0x75fce5,.8);Audio.sfx('die');
    ctx.hud({lives:'♥'.repeat(Math.max(lives,0))});
    if(lives<=0){state='over';ctx.gameOver(score);}
  }
  function capture(drone){
    if(!swarm||captured||!drone?.alive||state!=='playing')return false;
    if(lives<=1){hurt();return false;}
    lives--;captured=true;twin=false;invulnerable=2;Audio.sfx('ufo');fx.ring(tank.position,0x8cf8ff,1.2);
    ctx.hud({lives:'♥'.repeat(lives)});ctx.achieve('swarm-strike:captured');
    const captive=new THREE.Group();captive.position.set(0,.05,.6);drone.mesh.add(captive);drone.captive=captive;
    const token=waveToken;
    model('ship_b',{height:.35}).then(figure=>{if(disposed||token!==waveToken||!drone.alive||!captured)return;figure.traverse(o=>{o.userData.sharedAsset=true;});captive.add(figure);}).catch(()=>{});
    return true;
  }
  function update(dt){
    if(state!=='playing')return;
    dt=Math.min(dt,.05);elapsed+=dt;fireCooldown-=dt;enemyCooldown-=dt;mysteryTimer-=dt;invulnerable-=dt;diveTimer-=dt;
    tank.position.x=clamp(tank.position.x+Input.axis().x*dt*6.3,-6.4,6.4);
    tank.visible=invulnerable<=0||Math.floor(elapsed*12)%2===0;
    if(Input.down('fire')||Input.pointer.clicked)fire();
    const alive=drones.filter(d=>d.alive);
    const speed=.38+level*.08+((swarm?32:45)-alive.length)*.035;
    formationX+=formationDir*speed*dt;
    if(Math.abs(formationX)>Math.max(.5,6-(alive.length?Math.max(...alive.map(d=>Math.abs(d.x))):0))){formationDir*=-1;formationZ+=.15;Audio.sfx('march0',{vol:.28});}
    if(swarm&&diveTimer<=0&&alive.length){
      const diver=!captured&&alive.find(d=>d.captor)||alive[Math.floor(Math.random()*alive.length)];diver.diving=2.6;diver.diveX=diver.mesh.position.x;diver.divePhase=0;
      diveTimer=level%4===0?.75:2.2-Math.min(1,level*.08);Audio.sfx('dive');
    }
    for(const d of alive){
      if(swarm&&d.diving>0){d.diving-=dt;d.divePhase+=dt*2.6;
        d.mesh.position.x=d.diveX+Math.sin(d.divePhase*2.4)*2.1+Math.sin(d.divePhase*.9)*(tank.position.x-d.diveX)*.35;
        d.mesh.position.z=-5.6+d.divePhase*4.5;
        if(d.mesh.position.z>5.2){if(Math.abs(d.mesh.position.x-tank.position.x)<.6){if(d.captor&&!captured)capture(d);else hurt();}d.diving=0;d.mesh.position.z=d.z+formationZ;}
      }else{d.mesh.position.x=d.x+formationX;d.mesh.position.z=d.z+formationZ;}
      if(d.beam)d.beam.visible=d.diving>0&&d.mesh.position.z>1&&!captured;
      d.mesh.rotation.y+=dt*(swarm?3:.6+d.row*.1);
      d.mesh.position.y=.5+Math.sin(elapsed*3+d.x)*.07;
      if(!swarm&&d.mesh.position.z>3.25){state='over';ctx.gameOver(score);return;}
    }
    if(enemyCooldown<=0&&alive.length&&(!swarm||level%4!==0)){enemyFire();enemyCooldown=Math.max(.3,1.6-level*.1-alive.length*.004)*(Math.random()*.8+.65);}
    if(!swarm&&mysteryTimer<=0&&!mystery){
      const mesh=new THREE.Group();const disc=new THREE.Mesh(new THREE.CylinderGeometry(.55,.65,.16,16),new THREE.MeshStandardMaterial({color:0xffb95c,emissive:0xff6b1a,emissiveIntensity:.8,metalness:.4}));mesh.add(disc);
      const glow=glowSprite('#ffd66c',1.4,.55);mesh.add(glow);mesh.position.set(-7,.7,-6.4);scene.add(mesh);mystery={mesh};Audio.sfx('ufo');
    }
    if(mystery){mystery.mesh.position.x+=dt*3.6;mystery.mesh.rotation.y+=dt*4;if(mystery.mesh.position.x>7){scene.remove(mystery.mesh);mystery=null;mysteryTimer=10+Math.random()*8;}}
    for(let i=shots.length-1;i>=0;i--){const shot=shots[i];shot.mesh.position.z-=dt*12;
      if(shot.mesh.position.z< -7||(!swarm&&damagedBunker(shot,false))){scene.remove(shot.mesh);shots.splice(i,1);continue;}
      if(mystery&&shot.mesh.position.distanceTo(mystery.mesh.position)<.68){score+=500;ctx.achieve('orbit-siege:mystery');fx.explosion(mystery.mesh.position,0xffd45a,.7);scene.remove(mystery.mesh);mystery=null;mysteryTimer=12;scene.remove(shot.mesh);shots.splice(i,1);Audio.sfx('explode');continue;}
      const hit=alive.find(d=>d.alive&&shot.mesh.position.distanceTo(d.mesh.position)<.43);
      if(hit){hit.alive=false;hit.mesh.visible=false;score+=swarm?100+(3-hit.row)*30:50+(4-hit.row)*10;
        if(swarm&&hit.captor){if(captured){captured=false;ctx.achieve('swarm-strike:rescue');}twin=true;ctx.achieve('swarm-strike:twin');Audio.sfx('cheer');}
        fx.burst(hit.mesh.position,hit.mesh.material.color,16,{speed:3});Audio.sfx('hit');ctx.hud({score});
        if(score>=(swarm?25000:8000))ctx.achieve(`${id}:score`);
        scene.remove(shot.mesh);shots.splice(i,1);}
    }
    for(let i=enemyShots.length-1;i>=0;i--){const shot=enemyShots[i];shot.mesh.position.z+=dt*(4+level*.4);
      if(shot.mesh.position.z>7||(!swarm&&damagedBunker(shot,true))){scene.remove(shot.mesh);enemyShots.splice(i,1);continue;}
      if(shot.mesh.position.distanceTo(tank.position)<.48){hurt();scene.remove(shot.mesh);enemyShots.splice(i,1);}
    }
    if(drones.every(d=>!d.alive)){level++;newWave();}
    fx.update(dt,camera);
  }
  return{id,title:swarm?'SWARM STRIKE':'ORBIT SIEGE',scene,camera,
    start(){state='playing';Save.countPlay(id);ctx.achieve(`${id}:play`);newWave();},
    update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;shotsFired=0;twin=false;captured=false;state='playing';newWave();},
    dispose(){disposed=true;waveToken++;fx.dispose();disposeTree(scene);clearArray(drones);clearArray(shots);clearArray(enemyShots);clearArray(bunkers);if(mystery)scene.remove(mystery.mesh);droneGeo.dispose();droneMat.dispose();bunkerGeo.dispose();boltGeo.dispose();beamGeo.dispose();beamMat.dispose();},
    qaCapture(){return capture(drones.find(d=>d.captor&&d.alive));},
    qa(){return{id,score,lives,level,state,enemies:drones.filter(d=>d.alive).length,bunkers:bunkers.length,bullets:shots.length,enemyBullets:enemyShots.length,shotsFired,twin,captured,captiveVisible:drones.some(d=>d.captive?.children.length>0),diving:drones.filter(d=>d.alive&&d.diving>0).length,leadModels:swarm?drones.filter(d=>d.row===0&&d.mesh.children.some(c=>c.userData.sharedAsset)).length:0,player:tank.position.toArray(),elapsed};},
  };
}
