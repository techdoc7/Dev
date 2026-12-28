import { el } from './hud.js';

export function setupTouch(sound,active,canRoll){
  const root=el('game'),switcher=el('touchSwitch'),buttons=[...document.querySelectorAll('#touch button')];
  const pointers=new Map(),keys=new Set();
  let queuedRoll=false;
  const pref='apexRush.touch';
  let saved;
  try{saved=localStorage.getItem(pref);}catch{}
  function refresh(){
    keys.clear();
    for(const b of pointers.values())if(b)keys.add(b.dataset.key);
    for(const b of buttons)b.classList.toggle('pressed',keys.has(b.dataset.key));
    // One thumb can move straight from the throttle to nitro without coasting.
    if(keys.has('ShiftLeft'))keys.add('KeyW');
  }
  function clear(){pointers.clear();queuedRoll=false;refresh();}
  function enable(enabled){
    clear();root.classList.toggle('touch-mode',enabled);switcher.setAttribute('aria-checked',String(enabled));
    el('guide').querySelector('use').setAttribute('href',enabled?'#gamepad':'#keys');
  }
  enable(saved!=null?saved==='true':navigator.maxTouchPoints>0||matchMedia('(any-pointer:coarse)').matches||innerWidth<600);
  switcher.onclick=()=>{
    const enabled=!root.classList.contains('touch-mode');enable(enabled);saved=String(enabled);
    try{localStorage.setItem(pref,saved);}catch{}
  };
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&saved==null&&!root.classList.contains('touch-mode'))enable(true);
  },true);
  const select=(id,button)=>{
    if(button?.dataset.key==='Space'&&canRoll())queuedRoll=true;
    pointers.set(id,button);refresh();
  };
  const release=e=>{if(pointers.delete(e.pointerId))refresh();};
  el('touch').oncontextmenu=e=>e.preventDefault();
  for(const button of buttons){
    button.onpointerdown=e=>{
      if(!active())return;
      e.preventDefault();sound.start();button.setPointerCapture(e.pointerId);select(e.pointerId,button);
    };
    button.onpointermove=e=>{
      if(!pointers.has(e.pointerId))return;
      const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('#touch button');
      if(hit&&hit!==pointers.get(e.pointerId))select(e.pointerId,hit);
    };
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=release;
  }
  return {
    clear,
    has:key=>keys.has(key)||(key==='Space'&&queuedRoll),
    update(car){
      if(!car.canRoll)queuedRoll=false;
      el('rollBtn').classList.toggle('ready',car.canRoll);
      el('respawnBtn').disabled=car.time===0;
    }
  };
}
