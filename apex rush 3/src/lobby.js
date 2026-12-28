import { fleet } from './car.js';
import { venues, PI } from './course.js';
import { el,formatTime,two } from './hud.js';
import { newRun } from './race.js';

const store='apexRush.selection';
export function readSelection(){
  try{
    const saved=JSON.parse(localStorage.getItem(store));
    if(fleet[saved?.car]&&venues[saved?.track])return saved;
  }catch{}
  return {car:0,track:0};
}

export function createLobby(selection,courses,setCar,setTrack,race){
  const root=el('lobby'),options=el('options'),parked=newRun();
  let screen='home',pending=0,choice=0,rotation=0,drag=null;
  const setScreen=name=>{
    screen=root.dataset.screen=name;
    el('chooser').hidden=name==='home';el('home').hidden=name!=='home';
    el('status').textContent='';rotation=0;
  };
  function home(){
    setScreen('home');root.hidden=false;
    const spec=fleet[selection.car];
    el('carName').textContent=spec.brand+' '+spec.name;
    el('trackName').textContent=venues[selection.track].name;
  }
  function back(){
    pending++;setTrack(selection.track);setCar(selection.car);home();
  }
  function confirm(){
    if(el('useChoice').disabled)return;
    if(screen==='garage')selection.car=choice;else selection.track=choice;
    try{localStorage.setItem(store,JSON.stringify(selection));}catch{}
    home();
  }
  function start(){root.hidden=true;race();}
  async function preview(i){
    const serial=++pending;
    rotation=0;choice=i;el('status').textContent='';
    [...options.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    options.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
    const garage=screen==='garage',spec=garage?fleet[i]:venues[i];
    el('useChoice').disabled=true;
    el('category').textContent=garage?spec.brand:spec.location;
    el('modelName').textContent=spec.name;
    if(garage){
      el('stats').innerHTML=spec.stats.map((n,k)=>`<div>${['Top speed','Acceleration','Handling'][k]}<i aria-label="${n} out of 100" style="--progress:${n}%"></i></div>`).join('');
      el('status').textContent='Loading car';
      try{await setCar(i);}catch(error){
        console.error(error);if(serial===pending)el('status').textContent='Could not load car. Retry.';return;
      }
    }else{
      const course=courses[i];let best=Infinity;
      try{best=Number(localStorage.getItem(`apexRush.${spec.id}.best.v1`))||Infinity;}catch{}
      el('stats').innerHTML=`<div>Length<strong>${(course.finish/1000).toFixed(2)} km</strong></div><div>Jumps<strong>${course.jumps.length}</strong></div><div>Best time<strong>${formatTime(best)}</strong></div>`;
      setTrack(i);
    }
    if(serial!==pending)return;
    el('useChoice').disabled=false;el('status').textContent='';
  }
  function choose(name){
    setScreen(name);
    const garage=name==='garage';
    el('pickTitle').textContent=garage?'Garage':'Maps';
    el('useChoice').querySelector('b').textContent=garage?'Select car':'Select map';
    options.replaceChildren();
    (garage?fleet:venues).forEach((o,i)=>{
      const b=document.createElement('button');
      b.innerHTML=`<span class="num">${two(i+1)}</span><b><small>${garage?o.brand:o.level}</small>${o.name}</b><svg><use href="#arrow"/></svg>`;
      if(!garage){const url='assets/'+o.id+(navigator.maxTouchPoints?'-small':'')+'.jpg';b.style.setProperty('--thumb',`url('${window.embedded?.[url]||url}')`);}
      b.onclick=()=>preview(i);options.appendChild(b);
    });
    preview(garage?selection.car:selection.track);
  }
  el('raceNow').onclick=start;
  el('currentCar').onclick=el('openCars').onclick=()=>choose('garage');
  el('currentTrack').onclick=el('openMaps').onclick=()=>choose('maps');
  el('backHome').onclick=back;el('useChoice').onclick=confirm;
  el('expandView').hidden=!document.fullscreenEnabled;
  el('expandView').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{el('expandView').hidden=true;}
  };
  const orbit=el('orbit');
  orbit.onpointerdown=e=>{drag=e.clientX;orbit.setPointerCapture(e.pointerId);};
  orbit.onpointermove=e=>{if(drag!==null){rotation+=(e.clientX-drag)*.012;drag=e.clientX;}};
  orbit.onlostpointercapture=()=>drag=null;
  home();
  return {
    home,get active(){return !root.hidden;},
    key(e){
      if(screen==='home'){
        if(e.code==='Enter'&&e.target.tagName!=='BUTTON')start();
        return;
      }
      if(e.code==='Escape'){back();return;}
      if(e.code==='Enter'&&e.target.tagName!=='BUTTON')confirm();
      if(e.code.startsWith('Arrow')){
        e.preventDefault();const delta=['ArrowLeft','ArrowUp'].includes(e.code)?-1:1;
        const n=options.children.length;preview((choice+delta+n)%n);
      }
    },
    display(camera,course,vehicle,time,dt){
      const portrait=innerWidth<=innerHeight, garage=screen==='garage',maps=screen==='maps';
      const f=course.frame(0);
      const angle=maps?0:(garage?rotation:Math.sin(time*.25)*.035)+2.34;
      vehicle.rig.visible=true;vehicle.update(f,parked,0,time);
      vehicle.rig.rotateY(angle);vehicle.contact.rotation.order='YXZ';vehicle.contact.rotation.y=angle;
      const aspect=innerWidth/innerHeight;
      const span=portrait?5.68:Math.max(8,4.43*aspect);
      const distance=maps?7.4:6.3;
      const yaw=!portrait&&screen==='home'?-.139:0;
      camera.position.set(Math.sin(yaw)*distance,maps?2.54:garage?1.65:1.36,Math.cos(yaw)*distance);
      camera.rotation.order='YXZ';camera.rotation.set(maps?-.145:-.033,yaw,0);
      vehicle.rig.rotateY(yaw);vehicle.contact.rotation.y+=yaw;
      camera.fov=maps?portrait?74:55:360/PI*Math.atan(span/(2*distance*aspect));
      const centerX=portrait?.5:.693, centerY=portrait?(garage?.31:.394):garage?.35:.453;
      camera.setViewOffset(innerWidth,innerHeight,innerWidth*(.5-centerX),innerHeight*(.5-centerY),innerWidth,innerHeight);
    }
  };
}
