import * as T from 'three';

export const PI = Math.PI, TAU = PI * 2;
export const clamp = T.MathUtils.clamp;
export const V = (x, y, z) => new T.Vector3(x, y, z);
const ease = t => t*t*(3-2*t);
export const roadHalf = 7.4;

// Each station has its own right and up axes. They continue through inversion,
// so contact, steering, the camera and geometry all use the same road surface.
export const venues=[
  {name:'Alpine Pass',id:'alpine',level:'Sport',location:'Swiss Alps'},
  {name:'Sunset Bay',id:'sunset',level:'Easy',location:'Cape Coast'},
  {name:'Neon Heights',id:'night',level:'Expert',location:'Metro City'}
];
export function makeCourse(index=0) {
  const sections = [], jumps = [], gates = [], pads = [];
  let s = -32, x = 0, y = 0, z = 32, heading = 0;
  function add(length, type, point, bank = () => 0, curvature = 0) {
    const origin = V(x,y,z), angle = heading;
    const segment = {start:s, end:s+length, type, curvature, length, bank,angle,
      point(t) {
        const p = point(t);
        return V(p[0],p[1],-p[2]).applyAxisAngle(V(0,1,0),-angle).add(origin);
      }};
    s += length;
    ({x,y,z} = segment.point(1));
    sections.push(segment);
    return segment;
  }
  function straight(length, rise = 0, twist = false) {
    add(length,twist ? 'twist' : 'straight', t => [0,rise*ease(t),t*length],t => twist ? TAU*ease(t) : 0);
  }
  function bend(radius, degrees, rise = 0, bank = .34) {
    const angle = degrees*PI/180, sign = Math.sign(angle);
    const length = Math.abs(angle)*radius;
    add(length,'bend', t => [sign*radius*(1-Math.cos(angle*t)),rise*ease(t),sign*radius*Math.sin(angle*t)],
      t => -sign*bank*ease(Math.min(1,t*5,(1-t)*5)),sign/radius);
    heading += angle;
  }
  function launch(gap, rise, fall, length, runway=146) {
    pads.push({s:s-(jumps.length?5:16), x:0, width:9});
    add(length,'ramp',t => [0,rise*t*t,length*t]);
    jumps.push({start:s, end:s+gap, height:y, landing:y-fall, slope:2*rise/length,runway});
    add(gap,'gap',t => [0,-fall*ease(t),gap*t]);
  }
  function loop(radius) {
    pads.push({s:s-14, x:0, width:12});
    add(TAU*radius,'loop',t => [23*ease(t),radius*(1-Math.cos(TAU*t)),radius*Math.sin(TAU*t)]);
  }
  function checkpoint() { gates.push(s); }

  if(index===1){
    straight(32+52);launch(38,5,8,33,112);straight(92);checkpoint();
    bend(132,-110,19,.37);straight(24);checkpoint();straight(22);
    loop(44);straight(35);checkpoint();straight(65);
    bend(148,115,-24,.5);straight(44);launch(60,8,15,38);straight(126);checkpoint();
    bend(124,82,23);straight(36);checkpoint();straight(60);
    launch(50,7,14,32);straight(118);checkpoint();bend(150,-85,-6,.51);straight(97);
  }else if(index===2){
    straight(32+90);loop(31);straight(28);checkpoint();straight(40);
    launch(42,6,9,26,106);straight(90);bend(67,145,-12,.57);straight(19);checkpoint();
    straight(175,18,true);straight(39);bend(72,-115,21,.61);straight(22);checkpoint();
    straight(55);launch(59,8,15,35);straight(112);bend(73,-103,-25,.53);straight(25);checkpoint();
    straight(34);loop(46);straight(38);checkpoint();straight(145,12,true);
    straight(51);bend(87,128,15,.64);straight(21);checkpoint();straight(65);
    launch(72,10,21,39,187);straight(158);bend(86,-74,-17,.45);straight(101);
  }else{
  straight(32+37);
  launch(33,4,7,28,82);
  straight(60); checkpoint(); straight(8);
  bend(86,90,-10,.38);
  straight(19); loop(37); straight(34); checkpoint(); straight(31);
  launch(50,6,9,32,139); straight(102);
  bend(87,-180,7,.53); straight(26); checkpoint();
  straight(52); launch(56,7,12,36,177); straight(148);
  bend(122,-90,28,.36); straight(43); checkpoint(); straight(73);
  bend(93,180,-23,.62); straight(26); checkpoint(); straight(28);
  pads.push({s:s-13, x:0, width:12});
  straight(190,16,true); straight(66);
  bend(86,70,14,.34); straight(24); checkpoint(); straight(33);
  launch(62,8,13,38,173); straight(134); bend(100,-70,-28,.35);
  straight(156);
  }
  const finish = s;
  straight(90);

  function section(d) {
    let lo=0, hi=sections.length-1;
    while (lo<hi) {
      const mid = (lo+hi)>>1;
      if (sections[mid].end<=d) lo=mid+1; else hi=mid;
    }
    return sections[lo];
  }
  const sample = d => {
    const a=section(d);
    return a.point((d-a.start)/a.length);
  };
  function frame(d) {
    const a = section(d), t=clamp((d-a.start)/a.length,0,1);
    const p = sample(d), f=sample(d+.08).sub(sample(d-.08)).normalize();
    const r = a.type==='loop' ? V(Math.cos(a.angle),0,Math.sin(a.angle)) : V(-f.z,0,f.x).normalize();
    if(a.type==='loop')r.addScaledVector(f,-f.dot(r)).normalize();
    const bank = a.bank(t);
    r.applyAxisAngle(f,-bank);
    const u = r.clone().cross(f).normalize();
    return {p,f,r,u,bank,a,t,
      at(x=0,y=0,z=0) { return p.clone().addScaledVector(r,x).addScaledVector(u,y).addScaledVector(f,z); },
      quaternion() {return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(r,u,f.clone().negate()));}
    };
  }
  return {sections,jumps,pads,gates,finish,sample,section,frame,index,venue:venues[index]};
}
