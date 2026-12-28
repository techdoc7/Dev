import * as T from 'three';
import { makeCourse, venues } from './course.js';
import { makeTrack } from './track.js';
import { makeWorld } from './world.js';
import { loadCar, setupCar, fleet } from './car.js';
import { el,initHud,formatTime } from './hud.js';
import { newRun,recover,step,carFrame } from './race.js';
import { audioEngine } from './audio.js';
import { createLobby,readSelection } from './lobby.js';
import { setupTouch } from './touch.js';

const manager=new T.LoadingManager();
if(window.embedded)manager.setURLModifier(url=>window.embedded[url]||url);
const textureLoader=new T.TextureLoader(manager);
async function loadTextures(compact) {
  const textures={};
  await Promise.all(['tarmac','asphalt_normal','alpine','sunset','night','reflection','car_ao','rock'].map(async name=>{
    const small=compact&&['alpine','sunset','night'].includes(name);
    const tex=await textureLoader.loadAsync('assets/'+name+(small?'-small':'')+(name==='car_ao'?'.png':'.jpg'));
    if(name!=='asphalt_normal')tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=T.RepeatWrapping;
    if(!['alpine','night','sunset','reflection','car_ao'].includes(name))tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=name==='tarmac'||name==='asphalt_normal'?4:1;
    textures[name]=tex;
  }));
  return textures;
}

async function start(){
  const renderer=new T.WebGLRenderer({canvas:el('world'),antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const camera=new T.PerspectiveCamera(53,1,.12,2300);
  const selection=readSelection();
  let scene,updateWorld,hud,vehicle,course,bestKey,best,startFlags;
  const cars=new Map();
  const getModel=i=>{
    if(!cars.has(i))cars.set(i,loadCar(manager,fleet[i]).catch(err=>{cars.delete(i);throw err;}));
    return cars.get(i);
  };
  const compact=navigator.maxTouchPoints>0||renderer.capabilities.maxTextureSize<8192;
  const [textures,model]=await Promise.all([loadTextures(compact),getModel(selection.car),document.fonts.load('italic 900 32px Barlow'),document.fonts.ready]);
  const courses=venues.map((_,i)=>makeCourse(i)), shared=new Set(Object.values(textures));
  function setTrack(i){
    if(course===courses[i])return;
    if(scene){
      scene.remove(vehicle.rig,vehicle.contact);
      scene.traverse(m=>{
        m.shadow?.dispose();m.geometry?.dispose();
        if(m.material?.map&&!shared.has(m.material.map))m.material.map.dispose();
        m.material?.dispose();
      });
    }
    scene=new T.Scene();course=courses[i];
    updateWorld=makeWorld(scene,textures,course);
    makeTrack(scene,course,textures);hud=initHud(course);
    startFlags=scene.getObjectByName('startFlags');
    if(vehicle)scene.add(vehicle.rig,vehicle.contact);
    bestKey=`apexRush.${course.venue.id}.best.v1`;best=Infinity;
    try{best=Number(localStorage.getItem(bestKey))||Infinity;}catch{}
    el('best').textContent=formatTime(best);
    el('venueName').textContent=el('locationName').textContent=course.venue.name.toUpperCase();
  }
  setTrack(selection.track);
  vehicle=setupCar(scene,model,textures,fleet[selection.car]);
  const prepared=new Map([[selection.car,vehicle]]);
  let requested=0;
  async function setCar(i){
    const request=++requested;
    const model=await getModel(i);
    if(request!==requested)return;
    scene.remove(vehicle.rig,vehicle.contact);
    if(!prepared.has(i))prepared.set(i,setupCar(scene,model,textures,fleet[i]));
    vehicle=prepared.get(i);scene.add(vehicle.rig,vehicle.contact);
  }
  const keyboard=new Set(),sound=audioEngine();
  const touch=setupTouch(sound,()=>!paused&&!lobby.active,()=>car.canRoll);
  const keys={has:code=>keyboard.has(code)||touch.has(code)};
  let car=newRun(),paused=false,mode=0,messageTime=0,time=0,frameTime=0;
  let quality=1,frames=0,batchTime=0;
  function resize(){
    const {innerWidth:w,innerHeight:h}=window;
    camera.aspect=w/h;
    const pixelBudget=navigator.maxTouchPoints?1250000:2020000;
    renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(pixelBudget/(w*h)))*quality);
    renderer.setSize(w,h,false);camera.updateProjectionMatrix();
  }
  resize();window.addEventListener('resize',resize);
  function say(text){
    if(text.startsWith('Checkpoint')&&messageTime>1&&el('message').textContent.startsWith('Barrel roll'))return;
    messageTime=1.52;el('message').textContent=text;el('message').classList.add('active');
  }
  function clearInput(){keyboard.clear();touch.clear();}
  function menu(show){
    paused=show;el('menu').hidden=!show;el('hud').hidden=show||lobby.active;clearInput();
    el('resume').hidden=car.finished;el('controls').hidden=car.finished;el('results').hidden=!car.finished;
    if(!car.finished)el('heading').textContent=lobby.active?'CONTROLS':'PAUSED';
    el('toHome').hidden=lobby.active;el('restart').hidden=lobby.active;
    el('touchHelp').hidden=el('touchSwitch').hidden=car.finished;
    el('resume').lastChild.textContent=lobby.active?' Back':' Resume';
    document.querySelector('details').open=false;
    sound.update(car,paused);
  }
  function finish(){
    const record=car.time<best;
    if(record){
      best=car.time;el('best').textContent=formatTime(best);
      try{localStorage.setItem(bestKey,best);}catch{}
    }
    el('heading').textContent=record?'NEW BEST':'FINISH';
    el('results').innerHTML=`<div>Time<span>${formatTime(car.time)}</span></div><div>Best<span>${formatTime(best)}</span></div><div>Top speed<span>${Math.round(car.topSpeed*3.6)} km/h</span></div><div>Barrel rolls<span>${car.tricks}</span></div>`;
    menu(true);
  }
  function restart(){car=newRun(vehicle.spec.stats);messageTime=0;fovBoost=0;el('message').classList.remove('active');menu(false);}
  function pause(){if(!car.finished)menu(!paused);}
  function changeView(){mode=(mode+1)%3;say(['Chase','Wide chase','Hood'][mode]);}
  function toggleSound(){
    const mute=sound.toggle();
    for(const id of ['sound','lobbySound']){
      el(id).querySelector('use').setAttribute('href',mute?'#muted':'#volume');
      el(id).setAttribute('aria-label',mute?'Enable sound':'Mute sound');
    }
  }
  const lobby=createLobby(selection,courses,setCar,setTrack,()=>{
    camera.clearViewOffset();mode=0;restart();sound.start();
  });
  function home(){
    lobby.home();restart();quality=1;resize();el('game').classList.remove('boost');
  }
  function reset(){if(car.time){recover(car,course);say('Respawn  +2s');}}
  const actions={sound:toggleSound,lobbySound:toggleSound,guide:pause,toHome:home,view:changeView,pauseBtn:pause,resume:pause,restart,respawnBtn:reset};
  for (const [id,fn] of Object.entries(actions)) el(id).onclick=e=>{e.currentTarget.blur();fn();};
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(lobby.active&&!paused&&e.code!=='KeyM'){lobby.key(e);return;}
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)pause();return;}
    if(e.code==='KeyM'&&!e.repeat){toggleSound();return;}
    if(paused){if(e.code==='Enter'&&car.finished&&e.target.tagName!=='BUTTON')restart();return;}
    if(e.code==='KeyC'&&!e.repeat)changeView();
    if(e.code==='KeyR'&&!e.repeat)reset();
    if(e.code.startsWith('Arrow')||['KeyA','KeyD','KeyW','KeyS','Space','ShiftLeft','ShiftRight'].includes(e.code)){
      if(e.code==='Space'&&e.target.tagName==='BUTTON')return;
      e.preventDefault();sound.start();keyboard.add(e.code);
    }
  });
  document.addEventListener('keyup',e=>keyboard.delete(e.code));
  window.addEventListener('blur',()=>{clearInput();if(car.time&&!paused)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(car.time&&!paused)pause();}});

  let fovBoost=0;
  function positionCamera(f,dt){
    const speed=car.velocity/80;
    const narrow=Math.max(0,1.21-camera.aspect);
    const wide=mode===1,hood=mode===2;
    const shake=(car.collision*.088+car.land*.043+speed*.004)*(Math.random()-.5);
    fovBoost=T.MathUtils.damp(fovBoost,car.boosting?7:0,5,dt);
    camera.fov=(wide?61:hood?71:53)+speed*9+fovBoost+narrow*27;
    camera.updateProjectionMatrix();
    const distance=(wide?8.9:hood?-1.48:6.37)+(hood?0:narrow*2.2);
    const height=(wide?3.48:hood?1.07:2.39)+shake-(hood?0:car.land*.12);
    camera.position.copy(f.at(car.x-(hood?0:car.lateral*.043),height+car.airHeight,-distance));
    let rotation=f.quaternion();
    if(!car.air){
      const ahead=course.frame(car.s+(hood?5:6+speed*5));
      if(ahead.a.type!=='gap')rotation.slerp(ahead.quaternion(),.33);
    }
    camera.quaternion.copy(rotation);
    camera.rotateX((hood?-.071:wide?-.191:-.151)+shake*.12+(car.air?car.pitch*.34:0));
    if(hood){camera.rotateY(-car.slide*.45);camera.rotateZ(car.roll);}
    vehicle.rig.visible=!hood;
  }
  function animate(now){
    const elapsed=frameTime?(now-frameTime)/1000:0;frameTime=now;
    if(paused)return;
    const dt=Math.min(.1,elapsed);time+=dt;
    startFlags.visible=!lobby.active||el('home').hidden||camera.aspect<=1;
    if(lobby.active){
      lobby.display(camera,course,vehicle,time,dt);
      updateWorld(camera,vehicle.rig.position,dt,time);
      renderer.render(scene,camera);return;
    }
    for(let remaining=dt;remaining>1e-8;remaining-=1/120)step(car,course,keys,Math.min(1/120,remaining),say);
    if(car.finished){finish();return;}
    if(messageTime>0&&(messageTime-=dt)<=0)el('message').classList.remove('active');
    const f=carFrame(course,car);
    vehicle.update(f,car,dt,time);positionCamera(f,dt);
    updateWorld(camera,vehicle.rig.position,dt,time);hud(car,f);sound.update(car,false);touch.update(car);
    renderer.render(scene,camera);
    // Lower fill cost only during play when the GPU is falling behind.
    if(car.time>0&&elapsed>0&&elapsed<.25){
      frames++;batchTime+=elapsed;
      if(batchTime>2){
        const rate=frames/batchTime;
        if(rate<35&&quality>.65){quality=Math.max(.65,quality-.14);resize();}
        else if(rate>56&&quality<1){quality=Math.min(1,quality+.07);resize();}
        frames=0;batchTime=0;
      }
    }
  }
  animate(0);el('loading').hidden=true;renderer.setAnimationLoop(animate);
}
start().catch(error=>{
  console.error(error);el('loading-info').textContent='Unable to start. Check WebGL 2 and reload.';
  el('loading').querySelector('progress').hidden=true;
});
