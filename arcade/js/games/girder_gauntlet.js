import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp=THREE.MathUtils.clamp;
const floors=[.15,1.65,3.15,4.65,6.15];
export function createGirderGauntlet(ctx){
  const id='girder-gauntlet',scene=new THREE.Scene();scene.background=new THREE.Color('#0c1028');scene.fog=new THREE.Fog('#0c1028',18,42);
  scene.add(new THREE.HemisphereLight(0xb4c1d9,0x2d1b28,2.1));
  const key=new THREE.DirectionalLight(0xffc27b,2.2);key.position.set(-5,12,8);scene.add(key);
  const camera=new THREE.PerspectiveCamera(51,innerWidth/innerHeight,.1,70);camera.position.set(0,7.7,15.5);camera.lookAt(0,3,0);
  const back=new THREE.Mesh(new THREE.BoxGeometry(15,9,.2),pbr('bricks',{repeat:3,color:0x66506b}));back.position.set(0,4.1,-3.2);scene.add(back);
  const ground=new THREE.Mesh(new THREE.BoxGeometry(16,.3,8),pbr('asphalt',{repeat:4,color:0x4e4c62}));ground.position.set(0,-.17,0);scene.add(ground);
  const fx=new Fx(scene,ctx.renderer.preset.particles,650);
  const girderMat=new THREE.MeshStandardMaterial({color:0xb64a35,metalness:.68,roughness:.35}),edgeMat=new THREE.MeshStandardMaterial({color:0xf8a65e,metalness:.55,roughness:.3}),ladderMat=new THREE.MeshStandardMaterial({color:0x87bbce,metalness:.7,roughness:.28});
  for(let i=0;i<floors.length;i++){
    const y=floors[i],beam=new THREE.Mesh(new THREE.BoxGeometry(13.4,.25,1.55),girderMat);beam.position.set(0,y-.125,0);scene.add(beam);
    for(const z of [-.78,.78]){const trim=new THREE.Mesh(new THREE.BoxGeometry(13.5,.08,.08),edgeMat);trim.position.set(0,y-.06,z);scene.add(trim);}
    for(let x=-5.7;x<6;x+=1.2){const brace=new THREE.Mesh(new THREE.BoxGeometry(.08,.5,.1),edgeMat);brace.position.set(x,y-.38,.72);brace.rotation.z=(Math.round(x*10)%2?1:-1)*.5;scene.add(brace);}
  }
  const ladders=[];
  for(let i=0;i<floors.length-1;i++){
    const x=[-4.9,4.9,-4.9,4.9][i],bottom=floors[i],top=floors[i+1],group=new THREE.Group();group.position.set(x,0,.72);scene.add(group);
    for(const side of [-.34,.34]){const rail=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,top-bottom,8),ladderMat);rail.position.set(side,(top+bottom)/2,0);group.add(rail);}
    for(let y=bottom+.22;y<top;y+=.29){const rung=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.7,8),ladderMat);rung.rotation.z=Math.PI/2;rung.position.y=y;group.add(rung);}
    ladders.push({x,bottom,top});
  }
  for(const x of [-6.4,6.4])for(let y=.5;y<7;y+=1.5){const light=glowSprite('#ff9b53',1.3,.3);light.position.set(x,y,-1.8);scene.add(light);}
  const player=new THREE.Group();player.position.set(-5.3,floors[0],.55);scene.add(player);
  const fallback=new THREE.Mesh(new THREE.BoxGeometry(.4,.8,.35),new THREE.MeshStandardMaterial({color:0xffda72}));fallback.position.y=.4;player.add(fallback);
  let disposed=false;model('robot_static',{height:.92}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});player.add(figure);fallback.visible=false;}).catch(()=>{});
  const rescue=new THREE.Group();rescue.position.set(-5.6,floors[4]+.05,0);scene.add(rescue);
  const capsule=new THREE.Mesh(new THREE.OctahedronGeometry(.47,1),new THREE.MeshPhysicalMaterial({color:0x84f7ff,emissive:0x147cb2,emissiveIntensity:1,metalness:.4,roughness:.2,clearcoat:1}));rescue.add(capsule);const rescueGlow=glowSprite('#84f7ff',1.5,.35);rescue.add(rescueGlow);
  model('cat_static',{height:1.1}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});rescue.add(figure);capsule.visible=false;}).catch(()=>{});
  const hammerPickup=new THREE.Group();hammerPickup.position.set(-2.3,floors[1]+.08,.45);scene.add(hammerPickup);
  const pickupGlow=glowSprite('#ffd36b',1.2,.5);pickupGlow.position.y=.35;hammerPickup.add(pickupGlow);
  const hammerHeld=new THREE.Group();hammerHeld.position.set(.28,.56,.08);player.add(hammerHeld);hammerHeld.visible=false;
  function fitHammer(figure,size){
    const bounds=new THREE.Box3().setFromObject(figure),extent=bounds.getSize(new THREE.Vector3());
    figure.scale.setScalar(size/Math.max(extent.x,extent.y,extent.z));
    const fitted=new THREE.Box3().setFromObject(figure);figure.position.sub(fitted.getCenter(new THREE.Vector3()));figure.position.y+=size*.5;
    figure.traverse(o=>{o.userData.sharedAsset=true;});
  }
  model('hammer').then(figure=>{if(disposed)return;fitHammer(figure,1.15);hammerPickup.add(figure);}).catch(()=>{});
  model('hammer').then(figure=>{if(disposed)return;fitHammer(figure,.58);hammerHeld.add(figure);}).catch(()=>{});
  const barrelGeo=new THREE.CylinderGeometry(.32,.32,.53,14),barrelMat=pbr('wood',{color:0xaa765e,metalness:.2});
  let barrels=[],score=0,lives=3,level=1,state='ready',elapsed=0,vy=0,onGround=true,climbing=false,jumpCount=0,climbDistance=0,spawnTimer=2,invuln=0,shotsFired=0,hammerTime=0,hammerHits=0;
  function hud(){ctx.hud({score,hi:Save.hi(id),level:`FLOOR ${level}`,lives:'♥'.repeat(Math.max(lives,0)),title:'GIRDER GAUNTLET'});}
  function resetPlayer(){player.position.set(-5.3,floors[0],.55);vy=0;onGround=true;climbing=false;invuln=1.2;hammerTime=0;hammerHeld.visible=false;}
  function hurt(){if(invuln>0)return;lives--;Audio.sfx('die');fx.explosion(player.position,0xff924f,.65);hud();if(lives<=0){state='over';ctx.gameOver(score);}else resetPlayer();}
  function spawnBarrel(){const mesh=new THREE.Mesh(barrelGeo,barrelMat);mesh.rotation.z=Math.PI/2;mesh.position.set(6.15,floors[4]+.34,.25);scene.add(mesh);barrels.push({mesh,floor:4,dir:-1});Audio.sfx('bounce',{vol:.3});}
  function collectHammer(){if(!hammerPickup.visible)return false;hammerPickup.visible=false;hammerTime=8;hammerHeld.visible=true;Audio.sfx('power');fx.ring(player.position,0xffd36b,1);ctx.achieve(`${id}:hammer`);return true;}
  function update(dt){if(state!=='playing')return;dt=Math.min(dt,.05);elapsed+=dt;spawnTimer-=dt;invuln-=dt;hammerTime=Math.max(0,hammerTime-dt);hammerHeld.visible=hammerTime>0;
    const a=Input.axis(),oldY=player.position.y,ladder=ladders.find(l=>Math.abs(player.position.x-l.x)<.55&&player.position.y>=l.bottom-.08&&player.position.y<=l.top+.12);
    if(ladder&&Math.abs(a.y)>.25){climbing=true;onGround=false;vy=0;player.position.x=THREE.MathUtils.lerp(player.position.x,ladder.x,Math.min(1,dt*9));const step=a.y*dt*2.35,beforeY=player.position.y;player.position.y=clamp(player.position.y+step,ladder.bottom,ladder.top);climbDistance+=Math.abs(player.position.y-beforeY);
      if(player.position.y===ladder.top||player.position.y===ladder.bottom){onGround=true;climbing=false;}Audio.sfx('march0',{vol:.05});
    }else if(climbing&&ladder){vy=0;}else{climbing=false;player.position.x=clamp(player.position.x+a.x*dt*5.4,-6.15,6.15);
      if((Input.pressed('fire')||Input.pressed('up'))&&onGround){vy=6.8;onGround=false;jumpCount++;shotsFired++;Audio.sfx('jump');}
      if(!onGround){vy-=dt*15.5;player.position.y+=vy*dt;
        if(vy<=0){for(let i=floors.length-1;i>=0;i--)if(oldY>=floors[i]-.04&&player.position.y<=floors[i]&&Math.abs(player.position.x)<6.6){player.position.y=floors[i];vy=0;onGround=true;break;}}
        if(player.position.y<-.4)hurt();
      }
    }
    player.rotation.y=a.x<-.1?-Math.PI/2:a.x>.1?Math.PI/2:0;
    hammerHeld.rotation.z=hammerTime>0?Math.sin(elapsed*13)*.55:0;
    player.visible=invuln<=0||Math.floor(elapsed*12)%2===0;
    if(hammerPickup.visible&&Math.abs(player.position.x-hammerPickup.position.x)<.55&&Math.abs(player.position.y-floors[1])<.55)collectHammer();
    if(spawnTimer<=0){spawnBarrel();spawnTimer=Math.max(1.2,3.5-level*.2);}
    for(let i=barrels.length-1;i>=0;i--){const b=barrels[i];b.mesh.position.x+=b.dir*dt*(2.2+level*.2);b.mesh.rotation.x+=b.dir*dt*5;
      if(Math.abs(b.mesh.position.x)>6.3){if(b.floor===0){scene.remove(b.mesh);barrels.splice(i,1);continue;}b.floor--;b.dir*=-1;b.mesh.position.x=clamp(b.mesh.position.x,-6.25,6.25);b.mesh.position.y=floors[b.floor]+.34;}
      if(Math.abs(b.mesh.position.x-player.position.x)<.52&&Math.abs(b.mesh.position.y-player.position.y)<.67){
        if(hammerTime>0){fx.explosion(b.mesh.position,0xffbb62,.5);Audio.sfx('explode');scene.remove(b.mesh);barrels.splice(i,1);hammerHits++;score+=250;hud();continue;}
        hurt();
      }
    }
    capsule.rotation.y+=dt*2;rescue.position.y=floors[4]+.05+Math.sin(elapsed*3)*.04;
    if(player.position.y>=floors[4]-.05&&Math.abs(player.position.x-rescue.position.x)<.8){score+=1500;ctx.achieve(`${id}:rescue`);Audio.sfx('cheer');fx.explosion(rescue.position,0x87edff,.7);level++;for(const b of barrels)scene.remove(b.mesh);barrels=[];resetPlayer();hammerPickup.visible=true;hud();}
    fx.update(dt,camera);
  }
  return{id,title:'GIRDER GAUNTLET',scene,camera,
    start(){state='playing';Save.countPlay(id);ctx.achieve(`${id}:play`);hud();},update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;elapsed=0;shotsFired=jumpCount=climbDistance=hammerHits=0;for(const b of barrels)scene.remove(b.mesh);barrels=[];state='playing';resetPlayer();hammerPickup.visible=true;hud();},
    dispose(){disposed=true;fx.dispose();disposeTree(scene);barrelGeo.dispose();barrelMat.dispose();},
    qaHammer(){return collectHammer();},
    qaBarrel(){const mesh=new THREE.Mesh(barrelGeo,barrelMat);mesh.position.set(player.position.x,player.position.y+.34,player.position.z);scene.add(mesh);barrels.push({mesh,floor:0,dir:0});},
    qa(){return{id,score,lives,level,state,player:player.position.toArray(),shotsFired,jumpCount,climbDistance,onGround,climbing,barrels:barrels.length,hammerTime,hammerHits,catVisible:rescue.children.some(c=>c.userData.sharedAsset),elapsed};},
  };
}
