import * as T from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Bake the colored parts of each toy into a single mesh, shared by all its instances.
const cube = new T.BoxGeometry();
const pebble = new T.DodecahedronGeometry(1);
const round = new T.IcosahedronGeometry(1, 1);
const ball = new T.SphereGeometry(1, 12, 8);
function bevelBox(w,h,d,r) {
  const geo=new T.BoxGeometry(w,h,d,3,3,3);
  const {position,normal}=geo.attributes;
  const p=new T.Vector3(),center=new T.Vector3();
  const edge=new T.Vector3(w/2-r,h/2-r,d/2-r);
  for(let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i);
    center.set(Math.sign(p.x),Math.sign(p.y),Math.sign(p.z)).multiply(edge);
    p.set(Math.abs(p.x)>.4*w?Math.sign(p.x):0,Math.abs(p.y)>.4*h?Math.sign(p.y):0,Math.abs(p.z)>.4*d?Math.sign(p.z):0).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    p.multiplyScalar(r).add(center);position.setXYZ(i,p.x,p.y,p.z);
  }
  return geo;
}
const v = new T.Vector3(), norm = new T.Matrix3(), mat = new T.Matrix4();
const orient = new T.Quaternion(), tint = new T.Color();
export class Model {
  p = []; n = []; c = []; index = [];
  add(geometry, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const { position, normal } = geometry.attributes;
    const first = this.p.length / 3;
    if (rx instanceof T.Quaternion) orient.copy(rx);
    else orient.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    mat.compose(new T.Vector3(x, y, z), orient, new T.Vector3(w, h, d));
    norm.getNormalMatrix(mat);
    tint.set(color);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mat);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(norm);
      this.n.push(v.x, v.y, v.z);
      this.c.push(tint.r, tint.g, tint.b);
    }
    if (geometry.index) {
      for (const i of geometry.index.array) this.index.push(first + i);
    } else for (let i = 0; i < position.count; i++) this.index.push(first + i);
  }
  box(color, ...params) { this.add(cube, color, ...params); }
  rock(color, ...params) { this.add(pebble, color, ...params); }
  orb(color, ...params) { this.add(round, color, ...params); }
  ball(color, ...params) { this.add(ball, color, ...params); }
  tube(color, x, y, z, top, bottom, height, sides = 8, ...angles) {
    this.add(new T.CylinderGeometry(top, bottom, height, sides), color, x, y, z, 1, 1, 1, ...angles);
  }
  beam(color, a, b, width, depth = width) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const delta = end.clone().sub(start);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), delta.clone().normalize());
    this.box(color, ...start.lerp(end,.5).toArray(), width, delta.length(), depth, q);
  }
  quad(color, a, b, c, d) {
    const i = this.p.length / 3;
    tint.set(color);
    const normal = new T.Triangle(...[a,b,c].map(p => new T.Vector3(...p))).getNormal(new T.Vector3());
    for (const p of [a,b,c,d]) {
      this.p.push(...p); this.c.push(tint.r,tint.g,tint.b); this.n.push(normal.x,normal.y,normal.z);
    }
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setIndex(this.index);
    for (const [key, data] of [['position',this.p],['normal',this.n],['color',this.c]]) {
      g.setAttribute(key, new T.Float32BufferAttribute(data, 3));
    }
    return g;
  }
}

const bark = 0x87452d, wood = 0xb36639, cream = 0xfff5db, navy = 0x29334a;

function oak(kind) {
  const m = new Model();
  const [dark, mid, light] = [[0x359445,0x6ec536,0x95d535],[0x147b53,0x27ac54,0x63cf45],[0xdaa023,0xffbf2b,0xffdb42]][kind];
  m.tube(bark,0,1.12,0,.16,.29,2.24,7);
  for (const side of [-1,1]) {
    m.tube(wood,.35*side,1.55,0,.115,.17,1.16,7,0,0,-.78*side);
    m.orb(dark,.68*side,2.36,-.14,1.05,1.03,1.06);
    m.orb(mid,.81*side,2.66,.29,.91,.95,.91);
  }
  m.orb(mid,.06,3.18,-.19,1.31,1.32,1.24);
  m.orb(light,-.22,3.65,.13,1.09,1,1.02);
  m.orb(mid,-.01,2.9,.87,.85,.8,.68);
  return m.finish();
}
function pine(blue) {
  const m = new Model();
  m.tube(bark,0,.69,0,.115,.19,1.38,7);
  const layers = blue ? [0x136462,0x118278,0x28a383] : [0x197343,0x269845,0x55b93c];
  layers.forEach((c,i) => m.tube(c,0,1.6+i*.83,0,.025,1.15-.19*i,1.96,9));
  return m.finish();
}
function shrub(kind) {
  const m = new Model();
  m.rock(0x309243,-.27,.3,0,.47,.4,.44);
  m.orb(kind ? 0x4db63b:0x79c637,.12,.47,-.08,.55,.55,.5);
  m.rock(kind ? 0x93ce29:0x62b92d,.48,.3,.11,.35,.37,.36);
  if (kind) for (const [x,y] of [[.04,.8],[.25,.64],[-.25,.53]]) m.rock(0xff3854,x,y,.31,.095,.094,.09);
  return m.finish();
}

function car(paint) {
  const m = new Model();
  m.box(navy,0,.35,0,1.23,.34,2.22);
  m.add(bevelBox(1.36,.522,2.36,.091),paint,0,.601,0,1,1,1);
  m.add(bevelBox(1.305,.116,2.23,.05),paint,0,.811,0,1,1,1);
  m.box(0x225174,0,1,-.12,1.16,.46,1.28);
  m.box(0x91e2ff,0,1.04,.59,1.12,.49,.08,-.49);
  m.add(bevelBox(1.22,.144,1.27,.066),paint,0,1.29,-.12,1,1,1);
  m.add(bevelBox(1.31,.15,2.44,.054),0xcce0e6,0,.36,0,1,1,1);
  m.box(navy,0,.54,1.18,.54,.12,.02);
  m.quad(0xc4f3ff,[-.42,.88,.729],[-.26,.88,.729],[.12,1.244,.535],[-.04,1.244,.535]);
  for(let i=-2;i<=2;i++)m.box(0x666885,i*.086,.54,1.197,.019,.08,.012);
  for (const s of [-1,1]) {
    m.box(paint,.57*s,1.05,.59,.082,.55,.085,-.49);
    m.box(paint,.57*s,1.04,-.75,.095,.5,.1);
    m.box(paint,.584*s,1.05,-.1,.045,.5,.08);
    m.box(0xffb731,.45*s,.64,1.185,.3,.19,.036);
    m.box(0xfff7c4,.45*s,.66,1.208,.267,.149,.018);
    m.box(0xff2736,.45*s,.64,-1.19,.29,.19,.035);
    m.box(0xffae25,.45*s,.698,-1.212,.28,.059,.014);
    m.box(navy,.684*s,.75,.059,.016,.036,.156);
    m.box(0x4384a9,.586*s,1.179,-.083,.02,.067,1.16);
    m.box(paint,.71*s,.93,.44,.2,.12,.145);
    for (const t of [-1,1]) {
      m.tube(0x252539,.645*s,.3,.73*t,.29,.29,.2,12,0,0,Math.PI/2);
      m.tube(0xdbe2ed,.75*s,.3,.73*t,.14,.14,.022,10,0,0,Math.PI/2);
      m.tube(0x6a7b9d,.768*s,.3,.73*t,.058,.058,.022,8,0,0,Math.PI/2);
    }
  }
  return m.finish();
}

function cottage(wall, roof, trim) {
  const m = new Model();
  m.box(0xb1a19a,0,.15,0,4.08,.32,3.6);
  m.box(wall,0,1.39,0,4,2.34,3.52);
  m.box(wall,0,2.4,0,2.77,2.77,3.51,0,0,Math.PI/4);
  for (const s of [-1,1]) {
    m.box(cream,1.15*s,3.19,0,2.95,.22,4.17,0,0,-s*.667);
    m.box(roof,1.15*s,3.33,0,2.98,.23,4.23,0,0,-s*.667);
    m.box(trim,2.3*s,2.38,0,.18,.2,4.25);
    for(let i=1;i<=4;i++)m.box(roof,s*i*.47,4.32-i*.37,0,.117,.095,4.28,0,0,-s*.667);
    m.box(cream,1.94*s,1.29,1.757,.15,2.26,.11);
    for (const face of [-1,1]) {
      const x = 1.25*s, z = face*1.78;
      m.box(cream,x,1.43,z,.95,1.13,.1);
      m.box(0x407aa0,x,1.43,z*1.035,.79,.97,.04);
      m.box(0x8acbe3,x,1.65,z*1.05,.77,.44,.02);
      m.box(cream,x,1.43,z*1.06,.064,.95,.04);
      m.box(cream,x,1.43,z*1.06,.8,.07,.055);
      m.box(cream,x,.875,z*1.04,1.11,.115,.22);
      if(face>0) {
        m.box(0xb75d40,x,.796,1.967,.94,.201,.208);
        for(let j=-2;j<=2;j++) {
          m.rock(0x5ca840,x+j*.183,.931,2,.168,.129,.134);
          m.rock(j%2?0xff5896:0xffd836,x+j*.183,1.03,2.051,.084,.085,.077);
        }
      }
      m.box(cream,2.01*s,1.43,.87*face,.14,1.15,.94);
      m.box(0x407aa0,2.09*s,1.43,.87*face,.05,.99,.8);
      m.box(cream,2.13*s,1.43,.87*face,.04,.99,.067);
      m.box(cream,2.13*s,1.43,.87*face,.04,.07,.8);
    }
    m.tube(cream,0,3.04,1.78*s,.39,.39,.13,12,Math.PI/2);
    m.tube(0x516b8f,0,3.04,1.86*s,.28,.28,.055,12,Math.PI/2);
    m.box(cream,0,3.04,1.9*s,.055,.56,.035);
  }
  m.box(cream,0,1.11,1.79,1.03,1.95,.18);
  m.box(trim,0,1.07,1.9,.84,1.79,.11);
  m.box(0xffc440,0,1.45,1.975,.45,.43,.055);
  m.box(cream,0,1.45,2.01,.038,.432,.021);m.box(cream,0,1.45,2.01,.46,.038,.021);
  m.box(trim,0,2.164,1.95,1.33,.144,.69,.21);
  m.ball(0xffd663,.29,.91,1.99,.071,.071,.07);
  m.box(0xd6c2ad,0,.13,2.02,1.35,.26,.72);
  m.box(0xb96048,1.31,3.69,-.75,.53,1.66,.51);
  m.box(0x8b4740,1.31,4.46,-.75,.68,.21,.68);
  return m.finish();
}

function tower(i) {
  const m = new Model();
  const paint=[0x99b6dc,0x83c5da,0xf2c895,0x81a1cf,0xbdaedf,0xf1b4a0][i];
  const h=[8,11.4,6,13.5,9.4,5.2][i];
  m.box(paint,0,h*.5,0,3.5,h,3.5);
  m.box(0xe9f4ff,0,h,0,3.66,.25,3.66);
  m.box(paint,0,h+.4,-.42,2.38,.82,1.53);
  for(let y=1.55;y<h-.3;y+=1.1) {
    const glass = i%2 ? 0x4e80ac : 0x618abe;
    for(let x=-1;x<=1;x++) {
      m.box(glass,x,y,0,.65,.61,3.54);
      m.box(glass,0,y,x,3.54,.61,.67);
    }
  }
  if(i===3) {
    m.box(paint,0,h+.94,0,2,1.91,2);
    m.tube(0x5778a6,0,h+3,0,.058,.22,3.6);
    m.ball(0xff3c31,0,h+4.8,0,.16,.16,.16);
  }
  return m.finish();
}

function bridge() {
  const m = new Model();
  for(let i=-8;i<=8;i++) {
    const x = i*.49, top = .54-.03*x*x, angle = -.06*x;
    m.box(i%2 ? 0xcd8550:0xe69b5d,x,top,0,.49,.18,2.53,0,0,angle);
    for(const s of [-1,1]) {
      m.box(0xdc4332,x,top+.93,1.22*s,.52,.14,.17,0,0,angle);
      m.box(0xab3922,x,top-.03,1.22*s,.52,.4,.18,0,0,angle);
      if(i%2===0) {
        m.box(0xda4328,x,top+.44,1.22*s,.15,1.17,.15);
        m.box(0xffc04b,x,top+1.06,1.22*s,.22,.16,.22);
      }
      if (Math.abs(i)===5) m.box(bark,x,.15,1.06*s,.31,.74,.28);
    }
  }
  return m.finish();
}

export function prototypes() {
  const all = { pine:pine(false), spruce:pine(true), oak:oak(0), maple:oak(1), gold:oak(2),
    bush:shrub(0), berries:shrub(1), bridge:bridge(),
    cottage:cottage(0xffd992,0xf34e34,0xb93322), blue:cottage(0xdaf6ed,0x287bbe,0x1a517f),
    orange:cottage(0xfff1cf,0xff7332,0x1e9495), pink:cottage(0xffb7a2,0xa83f63,0x803850) };
  [0xf63330,0xffb315,0x2298ed,0xf3f5ff,0x38ce95].forEach((c,i)=>all['car'+i]=car(c));
  for(let i=0;i<6;i++) all['tower'+i]=tower(i);
  const add = (name,build) => { const m = new Model(); build(m); all[name]=m.finish(); };
  add('fence',m=>{
    for(const y of [.24,.61]) m.box(cream,0,y,-.04,2.4,.107,.09);
    for(let i=-3;i<=3;i++) {
      m.box(cream,i*.34,.415,0,.235,.83,.11);
      m.tube(cream,i*.34,.886,0,.002,.148,.128,4,0,.785);
    }
  });
  add('lamp',m=>{
    m.tube(navy,0,1.63,0,.054,.081,3.26);
    m.tube(navy,0,.31,0,.119,.173,.62);
    m.beam(navy,[0,3.2,0],[0,3.62,.45],.118);
    m.box(navy,0,3.62,.69,.34,.145,.78);
    m.box(0xfff2a7,0,3.525,.78,.27,.096,.51);
  });
  add('stone',m=>m.rock(0x9dabb3,0,.185,0,.49,.36,.4,.1,.2,.1));
  add('mushroom',m=>{
    m.tube(cream,0,.16,0,.092,.136,.32,9);
    m.orb(0xff3924,0,.319,0,.254,.169,.254);
    for(const [x,y,z] of [[.02,.47,0],[.14,.408,.135],[-.123,.4,.155],[-.15,.42,-.09],[.147,.4,-.127]])
      m.rock(cream,x,y,z,.056,.041,.052);
  });
  add('apple',m=>{
    m.ball(0xff2528,-.053,.228,0,.194,.222,.224);
    m.ball(0xf62a24,.062,.228,0,.194,.222,.224);
    m.tube(bark,0,.457,0,.019,.026,.182,6,0,0,.24);
    m.rock(0x46ae24,.08,.531,.01,.147,.051,.074,0,0,.41);
  });
  add('grass',m=>{
    for(let i=-1;i<=1;i++) m.tube(i ? 0x70bb2c:0x4ead31,.081*i,.092,0,.001,.056,i?.204:.269,3,0,0,-.52*i);
  });
  for(const [name,color] of [['daisy',0xfffefa],['buttercup',0xffe326],['pinkFlower',0xff78af]]) add(name,m=>{
    m.box(0x489932,0,.123,0,.023,.246,.022);
    m.rock(0x61b931,.056,.092,0,.103,.035,.038,.01,.04,.48);
    for(let i=0;i<5;i++) {
      const a=TAU*i/5;
      m.rock(color,Math.sin(a)*.086,.25+.059*Math.cos(a),-.055*Math.cos(a),.063,.057,.056);
    }
    m.rock(0xffa800,0,.267,.019,.071,.066,.061);
  });
  add('reeds',m=>{
    for (let i=-1;i<=1;i++) {
      const y=i ? .47:.69;
      m.tube(0x569e2a,i*.12,y*.5,0,.022,.034,y,5,0,0,-i*.23);
      m.tube(0xc36d2c,i*.176,y,0,.047,.048,.213,6,0,0,-i*.23);
    }
  });
  add('duck',m=>{
    m.ball(cream,0,.149,0,.18,.14,.31);
    m.ball(cream,0,.344,.17,.145,.145,.145);
    m.box(0xff962b,0,.32,.326,.155,.064,.127);
    for(const s of [-1,1]) m.rock(navy,.111*s,.381,.24,.026,.026,.026);
  });
  add('hill',m=>m.orb(0x39aa65,0,-.8,0,7,6.3,8));
  add('mountain',m=>{
    m.tube(0x557da7,0,7,0,.08,11,15,8);
    m.tube(0xe4faff,0,12.9,0,.075,2.83,3.65,8);
    m.tube(0xeffcff,-1.3,11.52,1.31,.2,1.4,2.55,6);
  });
  add('cloud',m=>{
    for(const [x,y,s] of [[-2,0,1.1],[-1,1,1.2],[.25,1.14,1.7],[1.91,.54,1.09],[3,0,.68],[0,0,1.48]])
      m.orb(0xffffff,x,y,0,s*1.4,s,s);
  });
  add('balloon',m=>{
    const colors=[0xff402e,0xfff4ca,0xff5934,0xffcf31];
    const rows=[[.64,.26],[1.39,.918],[2.26,1.34],[2.94,1.28],[3.57,.81],[3.81,.02]];
    for(let i=0;i<16;i++) for(let j=1;j<rows.length;j++) {
      const pt=(k,l)=>[Math.cos(k*TAU/16)*rows[l][1],rows[l][0],Math.sin(k*TAU/16)*rows[l][1]];
      m.quad(colors[i%4],pt(i,j-1),pt(i,j),pt(i+1,j),pt(i+1,j-1));
    }
    for(const s of [-1,1]) m.box(wood,.196*s,.4,0,.035,.62,.035);
    m.box(0x875334,0,0,0,.54,.34,.54);
  });
  return all;
}
