import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const palette = ['#ff3fb4','#ff6d8b','#ffa65f','#ffe65c','#6af6ff','#7979ff'];
export function createBrickBlitz(ctx) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#100525');
  scene.fog = new THREE.Fog('#100525',18,42);
  scene.add(new THREE.HemisphereLight(0xc9aaff,0x210829,2));
  const spot = new THREE.DirectionalLight(0xffd2ff,1.9); spot.position.set(0,8,5); scene.add(spot);
  const camera = new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,80);
  camera.position.set(0,9.5,17); camera.lookAt(0,0,0);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(15,.24,15),pbr('laminate',{repeat:4,color:0x533c77}));
  floor.position.y=-.15;scene.add(floor);
  const grid = new THREE.GridHelper(14,14,0x26eaff,0x4b2674);grid.position.y=-.02;scene.add(grid);
  const fx = new Fx(scene,ctx.renderer.preset.particles,500);
  const line = color => new THREE.MeshBasicMaterial({color,toneMapped:false});
  for(const x of [-6.9,6.9]) {
    const rail=new THREE.Mesh(new THREE.BoxGeometry(.09,.3,14),line('#ff47c8'));rail.position.set(x,.12,0);scene.add(rail);
    const glow=glowSprite('#ff47c8',2,.35);glow.position.set(x,.28,-1);scene.add(glow);
  }
  const goal=new THREE.Mesh(new THREE.BoxGeometry(14,.12,.08),line('#3ff6ff'));goal.position.set(0,.1,-6.7);scene.add(goal);
  const paddle=new THREE.Group();paddle.position.set(0,.29,5.7);scene.add(paddle);
  const paddleBody=new THREE.Mesh(new THREE.BoxGeometry(1.85,.42,.56),new THREE.MeshPhysicalMaterial({color:0x2b153d,metalness:.55,roughness:.2,clearcoat:1}));paddle.add(paddleBody);
  const paddleTrim=new THREE.Mesh(new THREE.BoxGeometry(1.9,.06,.58),line('#3ff6ff'));paddleTrim.position.y=.22;paddle.add(paddleTrim);
  const ballGeo=new THREE.SphereGeometry(.17,16,12),ballMat=new THREE.MeshPhysicalMaterial({color:0xffffff,emissive:0x7dedff,emissiveIntensity:1.5,metalness:.35,roughness:.1});
  let bricksMesh, bricks=[], balls=[], powerups=[], score=0,lives=3,level=1,state='ready',shotsFired=0,time=0,wide=0,slow=0,laser=0,laserCooldown=0,bricksBroken=0;
  const dummy=new THREE.Object3D();
  function newBall(stuck=true,x=paddle.position.x,z=5.18,vx=.31,vz=-1) {
    const mesh=new THREE.Mesh(ballGeo,ballMat);mesh.position.set(x,.42,z);scene.add(mesh);
    const glow=glowSprite('#b9faff',.6,.5);mesh.add(glow);
    const b={mesh,vx,vz,stuck};balls.push(b);return b;
  }
  function build() {
    if(bricksMesh){scene.remove(bricksMesh);bricksMesh.geometry.dispose();}
    bricks=[];bricksBroken=0;
    const rows=Math.min(9,5+level),cols=11;
    const geo=new THREE.BoxGeometry(1.08,.4,.56);
    bricksMesh=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({color:0xffffff,metalness:.35,roughness:.24,emissive:0x2b1544,emissiveIntensity:.35}),rows*cols);
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const i=row*cols+col,x=(col-5)*1.17,z=-5.75+row*.82;
      const hp=1+(row<2?1:0)+(level>3&&row===0?1:0);
      bricks.push({x,z,hp,alive:true});
      dummy.position.set(x,.32,z);dummy.scale.set(1,1,1);dummy.updateMatrix();bricksMesh.setMatrixAt(i,dummy.matrix);
      bricksMesh.setColorAt(i,new THREE.Color(palette[row%palette.length]));
    }
    bricksMesh.instanceMatrix.needsUpdate=true;bricksMesh.instanceColor.needsUpdate=true;scene.add(bricksMesh);
    for(const b of balls)scene.remove(b.mesh);balls=[];newBall();
    for(const p of powerups)scene.remove(p.mesh);powerups=[];
    wide=slow=laser=0;paddle.scale.x=1;
    ctx.hud({score,hi:Save.hi('brick-blitz'),level:`LEVEL ${level}`,lives:'♥'.repeat(lives),title:'BRICK BLITZ'});
  }
  function spawnPower(x,z) {
    const types=['wide','multi','slow','laser'];const type=types[Math.floor(Math.random()*types.length)];
    const colors={wide:'#63faff',multi:'#ff6cf5',slow:'#ffe567',laser:'#9bff69'};
    const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.28),new THREE.MeshStandardMaterial({color:colors[type],emissive:colors[type],emissiveIntensity:.9}));
    mesh.position.set(x,.43,z);scene.add(mesh);powerups.push({mesh,type});
  }
  function hitBrick(i,ball) {
    const brick=bricks[i];if(!brick.alive)return;
    brick.hp--;ball.vz*=-1;score+=brick.hp>0?20:100;Audio.sfx('brick');
    fx.burst(new THREE.Vector3(brick.x,.35,brick.z),palette[Math.floor(i/11)%palette.length],12,{speed:2.8});
    if(brick.hp<=0) {
      brick.alive=false;bricksBroken++;
      dummy.position.set(brick.x,-3,brick.z);dummy.scale.setScalar(.001);dummy.updateMatrix();bricksMesh.setMatrixAt(i,dummy.matrix);bricksMesh.instanceMatrix.needsUpdate=true;
      if(bricksBroken%9===0)spawnPower(brick.x,brick.z);
    }else{bricksMesh.setColorAt(i,new THREE.Color('#ffffff'));bricksMesh.instanceColor.needsUpdate=true;}
    if(score>=15000)ctx.achieve('brick-blitz:score');ctx.hud({score});
  }
  function collectPower(p) {
    Audio.sfx('power');fx.ring(p.mesh.position,0xffffff,.8);
    if(p.type==='wide'){wide=12;paddle.scale.x=1.6;}
    if(p.type==='slow')slow=12;
    if(p.type==='laser')laser=12;
    if(p.type==='multi'&&balls.length) {
      const b=balls[0];newBall(false,b.mesh.position.x,b.mesh.position.z,-.62,-.78);
      newBall(false,b.mesh.position.x,b.mesh.position.z,.62,-.78);
    }
  }
  function endLife() {
    lives--;Audio.sfx('die');ctx.hud({lives:'♥'.repeat(Math.max(lives,0))});
    if(lives<=0){state='over';ctx.gameOver(score);return;}
    newBall();
  }
  function update(dt) {
    if(state!=='playing')return;
    dt=Math.min(dt,.05);time+=dt;wide-=dt;slow-=dt;laser-=dt;laserCooldown-=dt;
    if(wide<=0)paddle.scale.x=1;
    paddle.position.x=clamp(paddle.position.x+Input.axis().x*dt*8,-5.8,5.8);
    if(Input.pointer.down&&!Input.pointer.moved)paddle.position.x=clamp(Input.pointer.ndcX*6,-5.8,5.8);
    if(Input.pressed('fire')||Input.down('fire'))for(const b of balls)if(b.stuck){b.stuck=false;shotsFired++;Audio.sfx('start');}
    if(laser>0&&Input.down('fire')&&laserCooldown<=0) {
      laserCooldown=.24;shotsFired++;Audio.sfx('laser');
      const x=paddle.position.x;
      const target=bricks.findIndex(b=>b.alive&&Math.abs(b.x-x)<.55);
      if(target>=0)hitBrick(target,{vz:1});
    }
    const speed=(7+level*.5)*(slow>0?.65:1);
    for(let i=balls.length-1;i>=0;i--){
      const b=balls[i];if(b.stuck){b.mesh.position.x=paddle.position.x;b.mesh.position.z=5.2;continue;}
      b.mesh.position.x+=b.vx*speed*dt;b.mesh.position.z+=b.vz*speed*dt;
      if(Math.abs(b.mesh.position.x)>6.5){b.vx*=-1;b.mesh.position.x=clamp(b.mesh.position.x,-6.5,6.5);Audio.sfx('bounce');}
      if(b.mesh.position.z< -6.45){b.vz=Math.abs(b.vz);Audio.sfx('bounce');}
      if(b.vz>0&&b.mesh.position.z>5.25&&b.mesh.position.z<5.8&&Math.abs(b.mesh.position.x-paddle.position.x)<1.02*paddle.scale.x){
        b.vz=-Math.abs(b.vz);b.vx=clamp(b.vx+(b.mesh.position.x-paddle.position.x)*.32,-.9,.9);Audio.sfx('bounce2');
      }
      if(b.mesh.position.z>7){scene.remove(b.mesh);balls.splice(i,1);continue;}
      for(let j=0;j<bricks.length;j++){const brick=bricks[j];if(brick.alive&&Math.abs(b.mesh.position.x-brick.x)<.64&&Math.abs(b.mesh.position.z-brick.z)<.42){hitBrick(j,b);break;}}
    }
    if(!balls.length)endLife();
    for(let i=powerups.length-1;i>=0;i--){const p=powerups[i];p.mesh.position.z+=dt*2.5;p.mesh.rotation.y+=dt*5;
      if(p.mesh.position.z>5.3&&Math.abs(p.mesh.position.x-paddle.position.x)<1.1*paddle.scale.x){collectPower(p);scene.remove(p.mesh);powerups.splice(i,1);}
      else if(p.mesh.position.z>7){scene.remove(p.mesh);powerups.splice(i,1);}
    }
    if(bricks.every(b=>!b.alive)){ctx.achieve('brick-blitz:clear');level++;Audio.sfx('levelup');build();}
    fx.update(dt,camera);
  }
  return{id:'brick-blitz',title:'BRICK BLITZ',scene,camera,
    start(){state='playing';Save.countPlay('brick-blitz');ctx.achieve('brick-blitz:play');build();},
    update,render(){},pause(){state='paused';},resume(){if(state==='paused')state='playing';},
    restart(){score=0;lives=3;level=1;shotsFired=0;state='playing';build();},
    dispose(){fx.dispose();if(bricksMesh)bricksMesh.geometry.dispose();scene.traverse(o=>{if(o.geometry&&o!==bricksMesh&&o!==floor)o.geometry.dispose();});},
    qa(){return{id:'brick-blitz',score,lives,level,state,bricks:bricks.filter(b=>b.alive).length,balls:balls.length,shotsFired,bullets:balls.length,player:paddle.position.toArray(),elapsed:time};},
  };
}
