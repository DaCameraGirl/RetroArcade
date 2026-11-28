import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp=THREE.MathUtils.clamp;
export function createGardenWyrm(ctx){
  const id='garden-wyrm',scene=new THREE.Scene();scene.background=new THREE.Color('#0a1830');scene.fog=new THREE.Fog('#0a1830',18,38);
  scene.add(new THREE.HemisphereLight(0x9dc4ed,0x224628,2.2));
  const moon=new THREE.DirectionalLight(0xdde8ff,1.9);moon.position.set(-6,10,-5);scene.add(moon);
  const camera=new THREE.PerspectiveCamera(51,innerWidth/innerHeight,.1,70);camera.position.set(0,9.2,14.2);camera.lookAt(0,0,0);
  const ground=new THREE.Mesh(new THREE.BoxGeometry(15,.22,15),pbr('moss',{repeat:5,color:0x5e9566}));ground.position.y=-.16;scene.add(ground);
  const path=new THREE.Mesh(new THREE.BoxGeometry(14,.025,2.5),pbr('soil',{repeat:3,color:0x775747}));path.position.set(0,-.035,5.3);scene.add(path);
  const fx=new Fx(scene,ctx.renderer.preset.particles,600);
  for(const x of [-6.95,6.95]){const edge=new THREE.Mesh(new THREE.BoxGeometry(.12,.3,14),new THREE.MeshStandardMaterial({color:0x5d8c74,emissive:0x0c3c31,emissiveIntensity:.5}));edge.position.set(x,.08,0);scene.add(edge);}
  const moonDisc=new THREE.Mesh(new THREE.SphereGeometry(2.2,24,16),new THREE.MeshBasicMaterial({color:0x9dc4e8}));moonDisc.position.set(9,9,-23);scene.add(moonDisc);
  const player=new THREE.Group();player.position.set(0,.2,5.7);scene.add(player);
  const fallback=new THREE.Mesh(new THREE.ConeGeometry(.3,.8,12),new THREE.MeshStandardMaterial({color:0xb382da}));player.add(fallback);
  let disposed=false;model('gnome',{height:.95}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.2;player.add(figure);fallback.visible=false;}).catch(()=>{});
  const launcher=new THREE.Mesh(new THREE.CylinderGeometry(.09,.16,.5,10),new THREE.MeshStandardMaterial({color:0x92cfff,metalness:.65,roughness:.25}));launcher.rotation.x=Math.PI/2;launcher.position.set(0,.34,-.35);player.add(launcher);
  const boltGeo=new THREE.SphereGeometry(.1,10,8),boltMat=new THREE.MeshBasicMaterial({color:0xe8ffad,toneMapped:false});
  const bodyGeo=new THREE.CapsuleGeometry(.23,.17,4,8),bodyMat=new THREE.MeshPhysicalMaterial({color:0xb454a1,emissive:0x4f1456,emissiveIntensity:.55,metalness:.25,roughness:.25,clearcoat:1});
  const headMat=new THREE.MeshPhysicalMaterial({color:0xffdc74,emissive:0x70400a,emissiveIntensity:.5,metalness:.25,roughness:.26,clearcoat:1});
  const mushroomStem=new THREE.CylinderGeometry(.09,.14,.28,8),mushroomCap=new THREE.SphereGeometry(.27,10,8),mushroomStemMat=new THREE.MeshStandardMaterial({color:0xe1d1b0,roughness:.65}),mushroomCapMat=new THREE.MeshStandardMaterial({color:0x9e58c8,emissive:0x3a186a,emissiveIntensity:.35,roughness:.36});
  let mushrooms=[],worms=[],shots=[],spider=null,score=0,lives=3,level=1,state='ready',elapsed=0,stepTimer=0,shotTimer=0,spiderTimer=8,invuln=0,shotsFired=0,splits=0;
  function hud(){ctx.hud({score,hi:Save.hi(id),level:`PATCH ${level}`,lives:'♥'.repeat(Math.max(0,lives)),title:'GARDEN WYRM'});}
  function makeMushroom(x,z){const group=new THREE.Group();group.position.set(x,0,z);const stem=new THREE.Mesh(mushroomStem,mushroomStemMat);stem.position.y=.16;group.add(stem);const cap=new THREE.Mesh(mushroomCap,mushroomCapMat);cap.scale.y=.48;cap.position.y=.34;group.add(cap);scene.add(group);mushrooms.push({mesh:group,x,z,hp:2});
    if(mushrooms.length<=8)model('mushroom',{height:.55}).then(figure=>{if(disposed||!group.parent)return;figure.traverse(o=>{o.userData.sharedAsset=true;});group.add(figure);stem.visible=cap.visible=false;}).catch(()=>{});
  }
  function makePiece(x,z,head=false){
    const mesh=new THREE.Mesh(bodyGeo,head?headMat:bodyMat);mesh.position.set(x,.35,z);mesh.rotation.z=Math.PI/2;scene.add(mesh);
    if(head){model('worm',{height:.48}).then(figure=>{if(disposed||!mesh.parent)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.24;figure.rotation.z=-Math.PI/2;mesh.add(figure);}).catch(()=>{});}
    return mesh;
  }
  function makeWorm(length,x,z,dir=1){const pieces=[];for(let i=0;i<length;i++)pieces.push(makePiece(x-i*.52*dir,z,i===0));worms.push({pieces,dir});}
  function clearLevel(){for(const w of worms)for(const mesh of w.pieces)scene.remove(mesh);worms=[];for(const m of mushrooms)scene.remove(m.mesh);mushrooms=[];for(const s of shots)scene.remove(s.mesh);shots=[];if(spider){scene.remove(spider.mesh);spider=null;}}
  function build(){clearLevel();player.position.set(0,.2,5.7);for(let i=0;i<24+level*2;i++){const x=Math.round((Math.random()*12-6)*2)/2,z=Math.round((Math.random()*9-5)*2)/2;if(z>3.6&&Math.abs(x)<1.2)continue;makeMushroom(x,z);}
    for(let i=0;i<2+Math.min(2,Math.floor(level/3));i++)makeWorm(6+Math.min(3,level),i%2?-5.3:5.3,-5.8+i*.65,i%2?1:-1);
    spiderTimer=8;stepTimer=.25;hud();Audio.sfx('levelup');
  }
  function fire(){if(shotTimer>0)return;shotTimer=.16;shotsFired++;const mesh=new THREE.Mesh(boltGeo,boltMat);mesh.position.set(player.position.x,.48,player.position.z-.4);scene.add(mesh);shots.push({mesh});Audio.sfx('pew');}
  function hurt(){if(invuln>0)return;lives--;invuln=2;fx.explosion(player.position,0xc688ea,.6);Audio.sfx('die');player.position.x=0;hud();if(lives<=0){state='over';ctx.gameOver(score);}}
  function splitWorm(worm,index){
    const hit=worm.pieces[index],p=hit.position.clone();scene.remove(hit);worm.pieces.splice(index,1);splits++;score+=100;ctx.hud({score});fx.burst(p,0xffa9d9,18);Audio.sfx('hit');makeMushroom(p.x,p.z);
    if(index>0&&index<worm.pieces.length){const tail=worm.pieces.splice(index);worms.push({pieces:tail,dir:-worm.dir});}
    if(!worm.pieces.length)worms.splice(worms.indexOf(worm),1);
    else if(index===0){const head=worm.pieces[0];head.material=headMat;model('worm',{height:.48}).then(figure=>{if(disposed||!head.parent)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.24;head.add(figure);}).catch(()=>{});}
    if(score>=8000)ctx.achieve(`${id}:score`);
  }
  function march(){for(const w of worms){if(!w.pieces.length)continue;const head=w.pieces[0],nextX=head.position.x+w.dir*.52;
      const blocked=Math.abs(nextX)>6.4||mushrooms.some(m=>Math.abs(m.x-nextX)<.4&&Math.abs(m.z-head.position.z)<.42);
      const old=w.pieces.map(p=>p.position.clone());if(blocked){w.dir*=-1;head.position.z+=.52;}else head.position.x=nextX;
      if(head.position.z>5.8){head.position.z=-5.8;head.position.x=clamp(head.position.x,-6,6);}
      for(let i=1;i<w.pieces.length;i++)w.pieces[i].position.copy(old[i-1]);
      head.rotation.y+=.2;
    }}
  function update(dt){if(state!=='playing')return;dt=Math.min(dt,.05);elapsed+=dt;stepTimer-=dt;shotTimer-=dt;spiderTimer-=dt;invuln-=dt;
    player.position.x=clamp(player.position.x+Input.axis().x*dt*6,-6.3,6.3);player.visible=invuln<=0||Math.floor(elapsed*12)%2===0;
    if(Input.down('fire')||Input.pressed('fire'))fire();
    if(stepTimer<=0){march();stepTimer=Math.max(.1,.34-level*.018);}
    if(spiderTimer<=0&&!spider){const mesh=new THREE.Group();mesh.position.set(-6.7,.32,4.3);scene.add(mesh);const base=new THREE.Mesh(new THREE.OctahedronGeometry(.3,1),new THREE.MeshStandardMaterial({color:0x522d71,emissive:0x271146,emissiveIntensity:.6}));mesh.add(base);spider={mesh,dir:1};model('spider_static',{height:.65}).then(figure=>{if(disposed||spider?.mesh!==mesh)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.3;mesh.add(figure);}).catch(()=>{});spiderTimer=11;}
    if(spider){spider.mesh.position.x+=spider.dir*dt*2.7;spider.mesh.position.z=4.35+Math.sin(elapsed*3)*.6;if(Math.abs(spider.mesh.position.x)>6.4){spider.dir*=-1;if(spider.dir>0){scene.remove(spider.mesh);spider=null;}}if(spider&&spider.mesh.position.distanceTo(player.position)<.6)hurt();}
    for(let i=shots.length-1;i>=0;i--){const shot=shots[i];shot.mesh.position.z-=dt*12;if(shot.mesh.position.z< -7){scene.remove(shot.mesh);shots.splice(i,1);continue;}
      const mushroom=mushrooms.find(m=>Math.abs(m.x-shot.mesh.position.x)<.35&&Math.abs(m.z-shot.mesh.position.z)<.35);if(mushroom){mushroom.hp--;fx.burst(shot.mesh.position,0xc48ef0,5);if(mushroom.hp<=0){scene.remove(mushroom.mesh);mushrooms.splice(mushrooms.indexOf(mushroom),1);score+=10;ctx.hud({score});}scene.remove(shot.mesh);shots.splice(i,1);continue;}
      let hit=false;for(const worm of [...worms]){const index=worm.pieces.findIndex(p=>p.position.distanceTo(shot.mesh.position)<.35);if(index>=0){splitWorm(worm,index);hit=true;break;}}if(hit){scene.remove(shot.mesh);shots.splice(i,1);}
    }
    for(const w of worms)if(w.pieces.some(p=>p.position.distanceTo(player.position)<.42))hurt();
    if(!worms.length){level++;build();}
    fx.update(dt,camera);
  }
  return{id,title:'GARDEN WYRM',scene,camera,
    start(){state='playing';Save.countPlay(id);ctx.achieve(`${id}:play`);build();},update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;elapsed=0;shotsFired=splits=0;state='playing';build();},
    dispose(){disposed=true;fx.dispose();disposeTree(scene);boltGeo.dispose();boltMat.dispose();bodyGeo.dispose();bodyMat.dispose();headMat.dispose();mushroomStem.dispose();mushroomCap.dispose();},
    qa(){return{id,score,lives,level,state,player:player.position.toArray(),shotsFired,splits,worms:worms.length,segments:worms.reduce((n,w)=>n+w.pieces.length,0),mushrooms:mushrooms.length,elapsed};},
  };
}
