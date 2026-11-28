import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp=THREE.MathUtils.clamp;
export function createCritterCrossing(ctx){
  const id='critter-crossing',scene=new THREE.Scene();scene.background=new THREE.Color('#0b1630');scene.fog=new THREE.Fog('#0b1630',15,36);
  scene.add(new THREE.HemisphereLight(0x8db8dd,0x16355d,2.2));
  const moon=new THREE.DirectionalLight(0xc8dfff,1.8);moon.position.set(-5,10,4);scene.add(moon);
  const camera=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.1,70);camera.position.set(0,10.5,14.7);camera.lookAt(0,0,0);
  const fx=new Fx(scene,ctx.renderer.preset.particles,500);
  const roadMat=pbr('asphalt',{repeat:3,color:0x697c9c}),waterMat=new THREE.MeshPhysicalMaterial({color:0x0c446d,metalness:.4,roughness:.2,clearcoat:1}),woodMat=pbr('wood',{repeat:2,color:0x938076});
  const ground=new THREE.Mesh(new THREE.BoxGeometry(15,.23,15),pbr('moss',{repeat:5,color:0x4a7a68}));ground.position.y=-.17;scene.add(ground);
  const road=new THREE.Mesh(new THREE.BoxGeometry(14.5,.04,5.4),roadMat);road.position.set(0,-.04,2.25);scene.add(road);
  const river=new THREE.Mesh(new THREE.BoxGeometry(14.5,.08,4.7),waterMat);river.position.set(0,-.05,-3.08);scene.add(river);
  const laneLines=[];for(const z of [.3,1.5,2.7,3.9])for(let x=-6;x<7;x+=2.1){const mark=new THREE.Mesh(new THREE.BoxGeometry(.8,.008,.045),new THREE.MeshBasicMaterial({color:0xe2d29b}));mark.position.set(x,-.015,z);scene.add(mark);laneLines.push(mark);}
  for(const x of [-7,7]){const curb=new THREE.Mesh(new THREE.BoxGeometry(.08,.16,13),new THREE.MeshStandardMaterial({color:0x56dfff,emissive:0x236b88,emissiveIntensity:.8}));curb.position.set(x,.08,0);scene.add(curb);}
  const hero=new THREE.Group();hero.position.set(0,.25,5.7);scene.add(hero);
  const heroRing=new THREE.Mesh(new THREE.TorusGeometry(.5,.045,8,24),new THREE.MeshBasicMaterial({color:0xffe47a,toneMapped:false}));heroRing.rotation.x=Math.PI/2;heroRing.position.y=-.17;hero.add(heroRing);
  const heroGlow=glowSprite('#ffe57e',1.1,.18);heroGlow.position.y=-.08;hero.add(heroGlow);
  const heroLight=new THREE.PointLight(0xffe8bd,2.5,3.5);heroLight.position.set(0,1.1,.7);hero.add(heroLight);
  const fallback=new THREE.Mesh(new THREE.SphereGeometry(.33,14,10),new THREE.MeshStandardMaterial({color:0x9d8a7a,roughness:.6}));hero.add(fallback);
  let disposed=false;
  model('raccoon_static',{height:1.2}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.position.y=-.25;hero.add(figure);fallback.visible=false;}).catch(()=>{});
  const traffic=[],logs=[],dens=[];
  const carNames=['car','taxi','sports','truck'];
  for(let lane=0;lane<4;lane++){
    const z=.65+lane*1.15,dir=lane%2?-1:1;
    for(let n=0;n<3;n++){
      const mesh=new THREE.Group();mesh.position.set(-5.5+n*4.6+(lane%2)*1.2,.26,z);scene.add(mesh);
      const shell=new THREE.Mesh(new THREE.BoxGeometry(1.2,.38,.65),new THREE.MeshPhysicalMaterial({color:[0xff655a,0xfec35b,0x6cd8ff,0xc9a7ef][lane],metalness:.5,roughness:.3,clearcoat:1}));mesh.add(shell);
      const light=glowSprite(dir>0?'#ffeaaa':'#ff6868',.55,.5);light.position.set(dir*.62,.1,0);mesh.add(light);
      const item={mesh,z,dir,speed:1.9+lane*.42,width:.95};traffic.push(item);
      model(carNames[(lane+n)%4],{height:.58}).then(figure=>{if(disposed)return;figure.traverse(o=>{o.userData.sharedAsset=true;});figure.rotation.y=dir>0?Math.PI/2:-Math.PI/2;figure.position.y=-.27;mesh.add(figure);shell.visible=false;}).catch(()=>{});
    }
  }
  for(let lane=0;lane<3;lane++){
    const z=-1.65-lane*1.25,dir=lane%2?-1:1;
    for(let n=0;n<4;n++){
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.29,.34,2.45,12),woodMat);mesh.rotation.z=Math.PI/2;mesh.position.set(-6+n*3.8+(lane%2)*1.3,.19,z);scene.add(mesh);
      const wake=glowSprite('#6dcaff',.9,.13);wake.position.y=-.15;mesh.add(wake);
      logs.push({mesh,z,dir,speed:1+lane*.23,width:1.3});
    }
  }
  for(let i=0;i<5;i++){
    const x=-5.6+i*2.8,mesh=new THREE.Group();mesh.position.set(x,.07,-5.8);scene.add(mesh);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.54,.08,10,20),new THREE.MeshStandardMaterial({color:0x6bffbd,emissive:0x145d43,emissiveIntensity:.8,metalness:.2}));ring.rotation.x=Math.PI/2;mesh.add(ring);
    const light=glowSprite('#70ffb0',1.2,.23);light.position.y=.1;mesh.add(light);dens.push({mesh,x,occupied:false});
  }
  const rainCount=ctx.renderer.preset.particles>1?250:110,rainPos=new Float32Array(rainCount*3);
  for(let i=0;i<rainCount;i++){rainPos[i*3]=Math.random()*18-9;rainPos[i*3+1]=Math.random()*9;rainPos[i*3+2]=Math.random()*18-9;}
  const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xa8d8ff,size:.035,transparent:true,opacity:.55}));scene.add(rain);
  let score=0,lives=3,level=1,state='ready',elapsed=0,roundTimer=45,invuln=0,homes=0,hopCooldown=0,shotsFired=0,rides=0;
  function hud(){ctx.hud({score,hi:Save.hi(id),level:`ROUND ${level} · ${Math.ceil(roundTimer)}s`,lives:'♥'.repeat(Math.max(lives,0)),title:'CRITTER CROSSING'});}
  function resetHero(){hero.position.set(0,.25,5.7);hero.rotation.y=0;roundTimer=45;invuln=1.2;hud();}
  function hurt(){if(invuln>0)return;lives--;Audio.sfx('die');fx.explosion(hero.position,0xa8dfff,.55);if(lives<=0){state='over';ctx.gameOver(score);return;}resetHero();}
  function home(){
    const den=dens.find(d=>Math.abs(d.x-hero.position.x)<.7);
    if(!den||den.occupied){hurt();return;}
    den.occupied=true;den.mesh.children[0].material.color.set('#ffe178');den.mesh.children[1].material.color.set('#ffe178');homes++;score+=500+Math.ceil(roundTimer)*10;fx.burst(den.mesh.position,0xffe27e,35);Audio.sfx('cheer');ctx.hud({score});
    if(homes===5){ctx.achieve(`${id}:dens`);level++;homes=0;dens.forEach(d=>{d.occupied=false;d.mesh.children[0].material.color.set('#6bffbd');d.mesh.children[1].material.color.set('#70ffb0');});traffic.forEach(t=>t.speed*=1.12);logs.forEach(l=>l.speed*=1.08);}
    resetHero();
  }
  function update(dt){
    if(state!=='playing')return;dt=Math.min(dt,.05);elapsed+=dt;roundTimer-=dt;invuln-=dt;hopCooldown-=dt;
    const axis=Input.axis();const dir=Input.dir4();
    if(dir&&hopCooldown<=0){hero.position.x+=dir==='left'?-1.1:dir==='right'?1.1:0;hero.position.z+=dir==='up'?-1.12:dir==='down'?1.12:0;hero.position.x=clamp(hero.position.x,-6.5,6.5);hero.position.z=clamp(hero.position.z,-6.3,6.25);hero.rotation.y=dir==='left'?-Math.PI/2:dir==='right'?Math.PI/2:dir==='down'?Math.PI:0;hopCooldown=.17;Audio.sfx('hop');}
    hero.position.y=.25+Math.sin(elapsed*18)*Math.min(.13,Math.max(0,.17-hopCooldown));
    for(const t of traffic){t.mesh.position.x+=t.dir*t.speed*dt;if(t.mesh.position.x>8)t.mesh.position.x=-8;if(t.mesh.position.x< -8)t.mesh.position.x=8;}
    for(const l of logs){l.mesh.position.x+=l.dir*l.speed*dt;if(l.mesh.position.x>8.8)l.mesh.position.x=-8.8;if(l.mesh.position.x< -8.8)l.mesh.position.x=8.8;}
    for(let i=0;i<rainCount;i++){rainPos[i*3+1]-=dt*6;if(rainPos[i*3+1]<.15){rainPos[i*3+1]=8.5;rainPos[i*3]=Math.random()*18-9;}}rainGeo.attributes.position.needsUpdate=true;
    if(hero.position.z< -1.15&&hero.position.z> -5.15){
      const riding=logs.find(l=>Math.abs(hero.position.z-l.z)<.5&&Math.abs(hero.position.x-l.mesh.position.x)<l.width);
      if(riding){hero.position.x+=riding.dir*riding.speed*dt;rides++;if(Math.abs(hero.position.x)>6.7)hurt();}
      else hurt();
    }
    if(hero.position.z>.25&&hero.position.z<4.9){if(traffic.some(t=>Math.abs(hero.position.z-t.z)<.48&&Math.abs(hero.position.x-t.mesh.position.x)<t.width))hurt();}
    if(hero.position.z< -5.35)home();
    if(roundTimer<=0)hurt();
    fx.update(dt,camera);hud();
  }
  return{id,title:'CRITTER CROSSING',scene,camera,
    start(){state='playing';Save.countPlay(id);ctx.achieve(`${id}:play`);hud();},update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;elapsed=0;homes=0;rides=0;dens.forEach(d=>{d.occupied=false;d.mesh.children[0].material.color.set('#6bffbd');});state='playing';resetHero();},
    dispose(){disposed=true;fx.dispose();disposeTree(scene);},
    qa(){const figure=hero.children.find(c=>c.isGroup);const box=figure?new THREE.Box3().setFromObject(figure):null;return{id,score,lives,level,state,player:hero.position.toArray(),modelLoaded:!fallback.visible,modelBounds:box?[box.min.toArray(),box.max.toArray()]:null,homes,roundTimer,rides,shotsFired,occupiedDens:dens.filter(d=>d.occupied).length,traffic:traffic.length,logs:logs.length,elapsed};},
  };
}
