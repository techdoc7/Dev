import { PI, clamp } from './course.js';

export const el=id=>document.getElementById(id);
export const two=n=>String(n).padStart(2,'0');
export function formatTime(seconds,small=false){
  if (!Number.isFinite(seconds)) return '--:--.---';
  const ms=Math.round(seconds*1000);
  const t=two(Math.floor(ms/60000))+':'+two(Math.floor(ms/1000)%60);
  const frac='.'+String(ms%1000).padStart(3,'0');
  return t+(small?'<span>'+frac+'</span>':frac);
}

function speedometer() {
  const pos=(n,r)=>{
    const a=(141+n*32.25)*PI/180;
    return [107+r*Math.cos(a),107+r*Math.sin(a)];
  };
  const arc=r=>`M${pos(0,r)} A${r} ${r} 0 1 1 ${pos(8,r)}`;
  let code=`<defs><radialGradient id="dial"><stop stop-color="#000818" stop-opacity=".4"/><stop offset="1" stop-color="#050915" stop-opacity="0"/></radialGradient></defs><circle cx="107" cy="107" r="104" fill="url(#dial)" stroke="none"/>`;
  code+=`<path d="${arc(103)}" stroke="#ffffff45" stroke-width="2"/><path id="rev" d="${arc(103)}" pathLength="100" stroke-width="4" stroke="var(--yellow)"/>`;
  for(let i=0;i<=64;i++) {
    const main=i%8===0, color=i>=50?'var(--yellow)':'white';
    code+=`<path d="M${pos(i/8,97)} L${pos(i/8,main?84:i%2?92:89)}" stroke="${color}" stroke-width="${main?3.7:1.65}" stroke-linecap="butt"/>`;
    if(main){
      const [x,y]=pos(i/8,72);
      code+=`<text x="${x}" y="${y+4}" style="font:italic 700 14px Condensed" text-anchor="middle" stroke="none" fill="${color}">${i/8}</text>`;
    }
  }
  el('tach').innerHTML=code;
}

function minimap(course) {
  const points=[];
  for(let s=0;s<=course.finish;s+=5)points.push(course.sample(s));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.z);
  const left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const k=Math.min(166/w,126/h);
  const xy=p=>[94+(p.x-left-w/2)*k,70+(p.z-top-h/2)*k];
  const path=points.map((p,i)=>(i?'L':'M')+xy(p).map(v=>v.toFixed(2)).join(' ')).join('');
  for(const id of ['route','travelled','underlay'])el(id).setAttribute('d',path);
  el('dots').innerHTML=course.gates.map(d=>{
    const [x,y]=xy(course.sample(d));return `<circle cx="${x}" cy="${y}" r="3.7"/>`;
  }).join('');
  const [x,y]=xy(course.sample(course.finish));
  el('dots').innerHTML+=`<g transform="translate(${x} ${y})"><path d="M0 0V-13" stroke="#fff" stroke-width="2"/><path d="M1 -13h11v8H1z" fill="#fff" stroke="#fff" stroke-width="1.2"/><path fill="#171d26" stroke="none" d="M1-13h4v4H1zm7 0h4v4H8zM5-9h3v4H5z"/></g>`;
  let last=-1;
  return (s,f)=>{
    const pos=xy(f.p),angle=Math.atan2(f.f.x,-f.f.z)*180/PI;
    el('cursor').setAttribute('transform',`translate(${pos}) rotate(${angle})`);
    const ix=Math.floor(s/5);
    if(last!==ix){el('travelled').setAttribute('d',path.split('L').slice(0,ix+1).join('L')+'L'+pos.join(' '));last=ix;}
  };
}

export function initHud(course) {
  speedometer();const updateMap=minimap(course);
  const gates=course.gates;
  el('markers').innerHTML=gates.map(s=>`<i style="left:${s/course.finish*100}%"></i>`).join('');
  let previousSpeed=-1,previousTime=-1;
  return (car,f)=>{
    const speed=Math.round(car.velocity*3.6);
    if(speed!==previousSpeed){
      el('speed').innerHTML=`<span>${'0'.repeat(Math.max(0,3-String(speed).length))}</span>${speed}`;
      previousSpeed=speed;
    }
    el('gear').textContent=car.gear||'N';
    el('rev').setAttribute('stroke-dasharray',`${car.rpm*100} 101`);
    el('fuel').style.width=car.nitro*100+'%';
    el('count').textContent=car.checkpoint;
    el('distance').style.width=clamp(car.s/course.finish*100,0,100)+'%';
    for(const [i,node] of [...el('markers').children].entries())node.classList.toggle('hit',i<car.checkpoint);
    if(car.time!==previousTime){el('time').innerHTML=formatTime(car.time,true);previousTime=car.time;}
    el('hint').style.opacity=car.time<2||car.velocity<1?1:0;
    el('trick').hidden=!car.canRoll;
    el('game').classList.toggle('boost',car.boosting);
    updateMap(car.s,f);
  };
}
