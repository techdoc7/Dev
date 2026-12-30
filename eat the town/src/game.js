import * as T from 'three';
import { TAU, clamp } from './models.js';
import { BOUNDARY, makeWorld } from './world.js';
import { makeMonster, starTexture } from './monster.js';
import { createSpace, skyDome } from './orbit.js';

const $=id=>document.getElementById(id);
const canvas=$('game');
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.065,500);
const haze=new T.FogExp2(0xaeebff,.0207);
scene.fog=haze;
const sky=skyDome(scene);
scene.add(new T.HemisphereLight(0xedefFF,0xffdcf9,1.56));
const sun=new T.DirectionalLight(0xfff4de,2.46);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
sun.shadow.bias=-.00017;sun.shadow.normalBias=.031;
scene.add(sun,sun.target);
const back=new T.DirectionalLight(0xb1edff,.69);back.position.set(3,4,-5);scene.add(back);
const world=makeWorld(scene),monster=makeMonster(scene),space=createSpace(scene);

const player={x:0,z:0},velocity=new T.Vector2(),motion={x:0,z:0};
const orbitPos=new T.Vector2(),planetPos=new T.Vector2(),spoonPos=new T.Vector3();
const MAX_SIZE=24, SCOOP_SECONDS=.71;
let size,shownSize,time,elapsed,pace,phase,paused,foodCount,fuel,boosting,exhausted;
let noticeTime=0,noticePriority=0,ateTime=0,biteTime=0,moveTime=0,transition=0,lockedTimer=0;
const keys=new Set();
let boostPointer=null,drag=null,frame=0,drawOnce=true;
const sounds={enabled:true,context:null};
try { sounds.enabled=localStorage.getItem('eat-sound')!=='0'; } catch {}
function audioReady() {
  if(!sounds.enabled || !window.AudioContext)return;
  sounds.context??=new AudioContext();
  if(sounds.context.state==='suspended')sounds.context.resume();
}
function tone(freq,end,duration=.12,volume=.05,delay=0,type='sine') {
  const ctx=sounds.context;if(!sounds.enabled||!ctx)return;
  const t=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+duration+.02);
}
function chord() { [392,494,587,784].forEach((n,i)=>tone(n,n*1.05,.35,.084,.098*i,'triangle')); }
function soundUI() {
  $('sound').querySelector('use').setAttribute('href',sounds.enabled?'#soundIcon':'#muteIcon');
  const title=sounds.enabled?'Mute sounds':'Enable sounds';
  $('sound').ariaLabel=title;$('sound').title=title+' (M)';
}
function toggleSound() {
  sounds.enabled=!sounds.enabled;
  try {localStorage.setItem('eat-sound',sounds.enabled?'1':'0');} catch {}
  audioReady();tone(430,730);soundUI();
}
soundUI();

const sparkMap=starTexture(),particles=[];
function sparkle(x,y,z,s,kind=0) {
  let p=particles.find(p=>!p.visible);
  if(!p) {
    if(particles.length>74)return;
    p=new T.Sprite(new T.SpriteMaterial({map:sparkMap,depthWrite:false}));
    scene.add(p);particles.push(p);
  }
  p.visible=true;p.position.set(x,y,z);
  p.material.color.set(kind===0?(Math.random()>.47?0xffed53:0xffffff):0xb4faff);
  p.userData={age:0,s:s*(.18+Math.random()*.22),v:new T.Vector3(Math.random()-.5,Math.random()+.65,Math.random()-.5).multiplyScalar(s*2)};
}
function animateStars(dt) {
  for(const p of particles) if(p.visible) {
    const data=p.userData;data.age+=dt*1.8;
    p.visible=data.age<1;p.scale.setScalar(data.s*Math.sin(Math.PI*data.age));
    p.position.addScaledVector(data.v,dt);p.material.rotation=data.age*.71;
  }
}

function notice(text,duration=1.3,priority=1) {
  if(noticeTime>0&&noticePriority>priority)return;
  const label=$('message');noticePriority=priority;noticeTime=duration;
  if(label.textContent!==text) {
    label.textContent=text;label.classList.remove('pop');void label.offsetWidth;label.classList.add('pop');
  }
}
function stats() {
  const pct=phase==='won'?100:phase==='orbit'?95:phase==='finish'?95+Math.min(4,Math.floor(transition*4)):Math.min(95,95*(size-1)/(MAX_SIZE-1));
  const display=(pct>0&&pct<10?Math.max(.1,pct).toFixed(1):Math.floor(pct))+'%';
  $('percent').textContent=display;$('progress').style.width=pct+'%';
  $('meters').textContent=phase==='won'?'∞':phase==='town'?size.toFixed(1)+' m':'Giant';
}
function clearInput() {
  keys.clear();drag=boostPointer=null;velocity.set(0,0);$('stick').style.display='';boosting=false;
  $('boost').classList.remove('active');
}
function start() {
  clearInput();phase='town';paused=false;size=shownSize=1;time=elapsed=foodCount=pace=0;
  moveTime=transition=biteTime=ateTime=lockedTimer=noticeTime=0;fuel=1;exhausted=false;
  player.x=player.z=motion.x=motion.z=0;
  for(const p of particles)p.visible=false;
  world.reset();space.root.visible=false;sky.visible=true;scene.fog=haze;monster.root.rotation.x=0;
  $('hud').hidden=false;$('overlay').hidden=true;$('help').classList.remove('fade');$('message').textContent='';
  stats();updateBoost(0,false);drawOnce=true;
}
function popup(win) {
  paused=true;clearInput();
  $('hud').hidden=true;$('overlay').hidden=false;
  $('heading').textContent=win?'Earth eaten!':'Paused';
  $('instructions').hidden=$('restart').hidden=win;
  $('resume').textContent=win?'Play again':'Resume';
  const clock=Math.floor(elapsed/60)+':'+String(Math.floor(elapsed)%60).padStart(2,'0');
  $('summary').textContent=win?`100% eaten  •  ${foodCount.toLocaleString()} bites  •  ${clock}`:`${$('percent').textContent} eaten  •  ${$('meters').textContent}`;
  $('resume').focus({preventScroll:true});
}
function resume() {
  if(phase==='won'){start();return;}
  $('overlay').hidden=true;$('hud').hidden=false;paused=false;drawOnce=true;
}
function togglePause() {
  if(phase==='won')return;
  if(paused)resume();else popup(false);
}
$('pause').onclick=togglePause;$('sound').onclick=toggleSound;
$('resume').onclick=resume;$('restart').onclick=start;
window.addEventListener('keydown',e=>{
  const code=e.code;
  if(code==='Escape'||code==='KeyP') {if(!e.repeat)togglePause();return;}
  if(code==='KeyM'&&!e.repeat)toggleSound();
  if(paused || e.metaKey || e.ctrlKey || e.altKey)return;
  if(code==='Space'||code.startsWith('Arrow'))e.preventDefault();
  if(!e.repeat)audioReady();keys.add(code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{if(!paused && moveTime>.1)popup(false);else clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden && !paused && moveTime>.1)popup(false);});
window.addEventListener('contextmenu',e=>e.preventDefault());
canvas.onpointerdown=e=>{
  if(paused||drag||e.button!==0)return;
  audioReady();canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
  const stick=$('stick');stick.style.display='grid';stick.style.left=(drag.x-54)+'px';stick.style.top=(drag.y-54)+'px';
  stick.firstElementChild.style.transform='';
};
canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,len=Math.max(43,Math.hypot(dx,dy));
  drag.dx=dx/len;drag.dy=dy/len;
  $('stick').firstElementChild.style.transform=`translate(${drag.dx*33}px,${drag.dy*33}px)`;
};
canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;$('stick').style.display='';}};
$('boost').onpointerdown=e=>{audioReady();boostPointer=e.pointerId;$('boost').setPointerCapture(e.pointerId);};
$('boost').onlostpointercapture=()=>{boostPointer=null;};
function movement(dt) {
  const hit=(...list)=>list.some(k=>keys.has(k))?1:0;
  const x=hit('KeyD','ArrowRight')-hit('KeyA','ArrowLeft')+(drag?.dx||0);
  const z=hit('KeyS','ArrowDown')-hit('KeyW','ArrowUp')+(drag?.dy||0);
  const mag=Math.max(1,Math.hypot(x,z));
  const delta=1-Math.exp(-dt*15);
  velocity.x+=(x/mag-velocity.x)*delta;velocity.y+=(z/mag-velocity.y)*delta;
  motion.x=velocity.x;motion.z=velocity.y;
  updateBoost(dt,(boostPointer!==null||hit('Space','ShiftLeft','ShiftRight'))&&velocity.length()>.08);
  if(velocity.length()>.05) {
    moveTime+=dt;pace+=dt*(boosting?22:13);
    if(moveTime>1.7)$('help').classList.add('fade');
  }
}
function updateBoost(dt,request) {
  if(!request&&fuel>.12 || fuel>.75)exhausted=false;
  if(request&&!exhausted&&!boosting)tone(180,630,.23,.039);
  boosting=request&&!exhausted;
  fuel=clamp(fuel+dt*(boosting?-.37:.22));if(fuel===0)exhausted=true;
  $('fuel').style.strokeDashoffset=100*(1-fuel);
  $('boost').classList.toggle('active',!!boosting);$('boost').classList.toggle('empty',exhausted);
}

const milestones=[[1.7,'Fences'],[2.1,'Cars'],[2.8,'Trees'],[4.3,'Roads'],[5.6,'Houses & rivers'],[9,'Skyscrapers'],[14,'Mountains']];
function eat(o,radius) {
  o.swallow=.001;
  // Successive metres take more food, so a single block cannot skip a whole stage.
  const old=size, gain=1.48*o.food/(1+.31*(size-1));
  size=Math.min(MAX_SIZE,Math.sqrt(size*size+gain));foodCount++;
  for(const [mark,label] of milestones) if(old<mark&&size>=mark) {
    notice(label+' on the menu!',1.65,2);chord();
  }
  if(biteTime<=0)biteTime=SCOOP_SECONDS;
  if(o.height>.3 || o.height===0) {
    if(time-ateTime>.11){tone(230+Math.random()*55,640+Math.random()*130,.131,.051);ateTime=time;}
    if(o.radius>radius*.05)for(let i=0;i<2;i++)sparkle(o.x,.5*radius,o.z,radius*.76);
  }
}
function town(dt) {
  shownSize+=(size-shownSize)*(1-Math.exp(-dt*6));
  const r=.87*shownSize;
  const speed=dt*(4.55+.95*(shownSize-1))*(boosting?1.94:1);
  player.x+=motion.x*speed;player.z+=motion.z*speed;
  const limit=BOUNDARY-r*.32, distance=Math.hypot(player.x,player.z);
  if(distance>limit){player.x*=limit/distance;player.z*=limit/distance;}
  let closest=null,closestD=Infinity;
  const before=foodCount;
  for(const o of world.objects) {
    if(o.eaten||o.swallow)continue;
    const dx=player.x-o.x,dz=player.z-o.z,d2=dx*dx+dz*dz;
    const reach=r*1.14+o.radius*.82;
    if(d2>reach*reach)continue;
    if(size>=o.need && moveTime>0) {eat(o,r);continue;}
    if(o.height===0||o.y>r*2||o.key==='bridge')continue;
    const d=Math.sqrt(d2)||.001,solid=o.radius*.84+r*.72;
    if(d<solid) {
      player.x+=dx/d*(solid-d);player.z+=dz/d*(solid-d);
      if(d<closestD && motion.x*dx+motion.z*dz<-.09) {closestD=d;closest=o;}
    }
  }
  if(before!==foodCount)stats();
  lockedTimer=closest?lockedTimer+dt:0;
  if(lockedTimer>.3)notice(`Grow to ${(Math.ceil(closest.need*10)/10).toFixed(1)} m`,.69,0);
  const lastBite=biteTime;
  biteTime=Math.max(0,biteTime-dt);
  const phaseT=1-biteTime/SCOOP_SECONDS;
  const bite=T.MathUtils.smoothstep(phaseT,.19,.59)*(1-T.MathUtils.smoothstep(phaseT,.66,1));
  const dip=Math.sin(Math.PI*clamp(phaseT/.54));
  monster.update(time,dt,player.x,0,player.z,r,motion,pace,boosting,bite,false,dip);
  spoonPos.set(0,0,.172);monster.dish.localToWorld(spoonPos);
  if(biteTime<.28 && lastBite>=.28) {
    for(let i=0;i<3;i++)sparkle(spoonPos.x,spoonPos.y,spoonPos.z,r*.67);
    tone(498,275,.16,.036);
  }
  for(const o of world.objects) if(o.swallow && !o.eaten) {
    o.swallow+=dt*2.08;
    if(o.swallow>=1){o.eaten=true;continue;}
    const t=o.swallow,blend=T.MathUtils.smoothstep(t,0,.61);
    o.x=T.MathUtils.lerp(o.baseX,spoonPos.x,blend);o.z=T.MathUtils.lerp(o.baseZ,spoonPos.z,blend);
    const morsel=Math.min(.75,.29*r/Math.max(o.height,o.radius*2));
    o.y=T.MathUtils.lerp(o.baseY,spoonPos.y-o.height*.35*morsel,blend)+Math.sin(blend*Math.PI)*r*.26;
    o.yaw=o.baseYaw+1.85*t;
    o.stretch=T.MathUtils.lerp(1,morsel,Math.sqrt(blend))*(1-T.MathUtils.smoothstep(t,.72,1));
  }
  if(boosting || Math.random()<dt*.94) {
    const a=Math.random()*TAU;
    sparkle(player.x+r*Math.cos(a),.17*r,player.z+r*Math.sin(a),r*.65,boosting?1:0);
  }
  const narrow=clamp((1.38-camera.aspect)/.95),zoom=1+narrow*.46;
  const pull=clamp((shownSize-1)/12);
  const lift=clamp((shownSize-1)/4);
  const scale=shownSize**.87*zoom;
  const pitch=.189+lift*.32+pull*.366+narrow*.026;
  const dist=8.12*scale,angle=pitch+.145-pull*.087;
  camera.position.set(player.x,1.01*r+Math.sin(angle)*dist,player.z+Math.cos(angle)*dist);
  camera.rotation.set(-pitch,0,0);camera.updateMatrixWorld();sky.position.copy(camera.position);
  haze.density=.0207/(scale**.721);
  sun.target.position.set(player.x,0,player.z);sun.position.set(player.x-18*scale,27*scale,player.z+21*scale);
  const wide=Math.min(98,15*scale),shadowCam=sun.shadow.camera;
  Object.assign(shadowCam,{left:-wide,right:wide,bottom:-wide,top:wide,near:.5,far:65*scale});
  shadowCam.updateProjectionMatrix();sun.shadow.normalBias=.029*scale;
  world.render(time,camera,player,r);
  if(size>=MAX_SIZE) {
    transition+=dt;
    if(transition>.6)enterSpace();
  }
}

function enterSpace() {
  phase='orbit';transition=0;space.root.visible=true;world.root.visible=sky.visible=false;scene.fog=null;
  for(const p of particles)p.visible=false;
  clearInput();sun.position.set(-15,24,17);sun.target.position.set(0,0,0);
  orbitPos.set(0,-2.4);planetPos.set(0,1.56);space.globe.scale.setScalar(1.72);
  space.globe.position.set(0,1.56,0);space.earth.rotation.y=-.51;
  notice('One last bite! Move to Earth',3.2,4);stats();chord();
  orbit(0);
}
function orbit(dt) {
  const distance=Math.max(10.8,4.57/camera.aspect);
  camera.position.set(0,0,distance);camera.rotation.set(0,0,0);
  space.earth.rotation.y+=dt*.28;
  if(phase==='orbit') {
    const speed=(boosting?5.7:3.43)*dt;
    orbitPos.x+=motion.x*speed;orbitPos.y-=motion.z*speed;
    const width=distance*camera.aspect*.48-.92,height=distance*.48-1.11;
    orbitPos.x=clamp(orbitPos.x,-width,width);orbitPos.y=clamp(orbitPos.y,-height,height);
    if(orbitPos.distanceTo(planetPos)<2.54) {
      phase='finish';transition=0;clearInput();notice('',0,4);tone(124,710,.88,.068);
    }
  } else transition+=dt;
  const t=clamp(transition/1.4);
  monster.update(time,dt,orbitPos.x,orbitPos.y-1,0,.96+.51*t,motion,pace,boosting,Math.sin(t*2.19),true);
  monster.root.rotation.x=.15;
  if(phase==='finish') {
    monster.dish.getWorldPosition(spoonPos);
    space.globe.position.lerpVectors(new T.Vector3(planetPos.x,planetPos.y,0),spoonPos,t);
    space.globe.scale.setScalar(1.72*(1-t));
    if(t<1)sparkle(space.globe.position.x,space.globe.position.y,2,1.73);
    stats();
    if(transition>1.95) {foodCount++;phase='won';stats();popup(true);chord();}
  }
}
function resize() {
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(3300000/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight,false);drawOnce=true;
}
window.addEventListener('resize',resize);
function loop(timestamp) {
  requestAnimationFrame(loop);
  const dt=paused?0:Math.min(.064,Math.max(0,(timestamp-frame)*.001));frame=timestamp;
  if(paused&&!drawOnce)return;
  drawOnce=false;
  time+=dt;if(moveTime>0)elapsed+=dt;
  if((noticeTime-=dt)<=0 && $('message').textContent)$('message').textContent='';
  if(!paused && phase!=='finish')movement(dt);
  if(phase==='town')town(dt);else orbit(dt);
  animateStars(dt);renderer.render(scene,camera);
}
resize();start();requestAnimationFrame(loop);
