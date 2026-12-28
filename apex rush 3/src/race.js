import { clamp, TAU, roadHalf } from './course.js';

export function newRun(stats=[90,90,90]) {
  return {s:0,x:0,lateral:0,slide:0,velocity:0,braking:false,gear:0,rpm:0,nitro:1,
    boosting:false,padTimer:0,checkpoint:0,time:0,roll:0,pitch:0,air:null,airHeight:0,canRoll:false,
    collision:0,land:0,tricks:0,topSpeed:0,respawns:0,finished:false,falling:0,stats};
}

export function recover(car,course) {
  const {time,checkpoint,topSpeed,tricks,respawns}=car;
  Object.assign(car,newRun(car.stats),{time:time+2,checkpoint,topSpeed,tricks,respawns:respawns+1,
    s:checkpoint?course.gates[checkpoint-1]+.15:0});
}

export function step(car,course,keys,dt,notify) {
  if(car.finished)return;
  const throttle=keys.has('KeyW')||keys.has('ArrowUp');
  const brake=keys.has('KeyS')||keys.has('ArrowDown');
  const steer=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  if(!throttle&&car.time===0)return;
  car.time+=dt;
  if(car.falling>0) {
    car.falling+=dt;car.airHeight-=dt*car.falling*22; car.pitch-=dt*1.45;car.roll+=dt*.9;
    if(car.falling>.74){recover(car,course);notify('Respawn  +2s');}
    return;
  }
  const segment=course.section(car.s),curvature=segment.curvature;
  const [speedRating,acceleration,grip]=car.stats;
  const pad=course.pads.find(p=>Math.abs(car.s-p.s)<4.8&&Math.abs(p.x-car.x)<p.width*.5+.4);
  if(pad&&throttle) car.padTimer=.58;
  car.padTimer=Math.max(0,car.padTimer-dt);
  const nitro=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&car.nitro>.001&&throttle&&!brake;
  car.boosting=(nitro||car.padTimer>0)&&!brake;
  car.braking=brake&&!car.air;
  const prev=car.s;
  if(!car.air){
    const drive=throttle?16.2+(acceleration-90)*.186:0;
    const accel=drive+(car.boosting?22:0)-(car.braking?33:0)-1.85-.00369*(90/speedRating)**2*car.velocity**2;
    car.velocity=clamp(car.velocity+accel*dt,0,car.boosting?86+(speedRating-90)*.45:Math.max(speedRating*.7,car.velocity-dt*9));
    // Magnetic sections carry a minimum speed through full inversions.
    if(segment.type==='loop'||segment.type==='twist')car.velocity=Math.max(26,car.velocity);
  }
  car.nitro=clamp(car.nitro+dt*(nitro?-.265:keys.has('ShiftLeft')||keys.has('ShiftRight')?0:.065),0,1);
  car.topSpeed=Math.max(car.velocity,car.topSpeed);
  car.gear=car.velocity<.2?0:Math.min(7,Math.ceil(car.velocity/12.4));
  car.rpm=car.gear===0?0:clamp(.41+(car.velocity-(car.gear-1)*12.4)*.043,.09,.995);
  car.s+=dt*car.velocity/clamp(1-car.x*curvature,.91,1.09);
  const jump=course.jumps.find(j=>prev<j.start&&car.s>=j.start);
  if(jump) {
    const speed=car.velocity;
    const vY=speed*jump.slope*.77;
    const limit=jump.runway;
    const duration=Math.min(limit/Math.max(1,speed),(vY+Math.sqrt(vY*vY+34*(jump.height-jump.landing)))/17);
    const gravity=(jump.height-jump.landing+vY*duration)/(duration*duration);
    car.air={jump,duration,gravity,elapsed:0,vY,spinStart:null,direction:1};
  }
  const air=car.air;
  const turnForce=curvature*car.velocity**2*.44*(90/grip)**2;
  const steering=steer*Math.min(1,car.velocity*.19)*(air?6:12);
  car.lateral+=((steering-car.lateral)*(air?2.9:6.25)-turnForce)*dt;
  car.slide+=(clamp(car.lateral*.018+steer*.043+curvature*2.4,-.31,.31)-car.slide)*dt*7.8;
  car.x+=dt*car.lateral;
  car.collision=Math.max(0,car.collision-dt);
  car.land=Math.max(0,car.land-dt*3.3);
  const limit=roadHalf-1.28;
  if (!air&&Math.abs(car.x)>limit){
    if(car.collision<=0&&car.velocity>5) {
      car.velocity*=.79;car.collision=.4;
    }
    car.x=Math.sign(car.x)*limit;car.lateral=-Math.sign(car.x)*Math.max(2,Math.abs(car.lateral)*.43);
  }
  if(air){
    const {jump:j,duration,vY}=air;
    air.elapsed+=dt;
    const t=air.elapsed;
    car.canRoll=duration-t>.48&&air.spinStart===null;
    if(car.canRoll&&keys.has('Space')){air.spinStart=t;air.direction=steer||1;car.canRoll=false;}
    if(air.spinStart!==null){
      const p=clamp((t-air.spinStart)/Math.min(1.18,duration-air.spinStart-.025),0,1);
      car.roll=-TAU*air.direction*p*p*(3-2*p);
    }
    car.airHeight=j.height+t*vY-air.gravity*t*t-course.sample(car.s).y;
    car.pitch=Math.atan2(vY-2*air.gravity*t,car.velocity)*.47;
    if(t>=duration) {
      car.canRoll=false;
      if(car.s<j.end-1||Math.abs(car.x)>roadHalf-.38){
        car.falling=.001;car.boosting=false;notify('Missed landing');return;
      }
      car.air=null;car.pitch=0;car.roll=0;car.airHeight=0;car.land=1;
      if(air.spinStart!==null){car.tricks++;car.nitro=1;notify('Barrel roll • Nitro full');}
      else{car.nitro=clamp(car.nitro+.17,0,1);notify(`${duration.toFixed(1)}s air time`);}
    }
  }else {
    car.canRoll=segment.type==='ramp'&&car.velocity>12&&segment.end-car.s<car.velocity*.58;
    car.roll=car.lateral*.0035;car.pitch=0;
  }
  if(car.s>=course.gates[car.checkpoint]){
    car.checkpoint++;car.nitro=Math.min(1,car.nitro+.15);
    notify(`Checkpoint ${car.checkpoint} / ${course.gates.length}`);
  }
  if(car.s>=course.finish){car.finished=true;car.s=course.finish;car.boosting=false;}
}

// Across gaps the camera follows the ballistic flight, never the invisible
// connector between the two decks. The car can spin independently of the view.
export function carFrame(course,car) {
  const f=course.frame(car.s);
  if(car.air){f.u.set(0,1,0);f.f.copy(f.u).cross(f.r);}
  return f;
}
