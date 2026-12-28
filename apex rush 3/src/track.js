import * as T from 'three';
import { PI, TAU, V, roadHalf as W } from './course.js';
import { Batch,canvasMap,seeded } from './geometry.js';

const yellow=0xffc400, black=0x151923, white=0xeef2ef, steel=0x838b95;

function flagGraphic(ctx,w,h,night) {
  ctx.fillStyle=night?'#36ecff':'#ffcb00';ctx.fillRect(0,0,w,h);
  ctx.save(); ctx.translate(w/2,h*.6); ctx.rotate(-PI/2);
  ctx.transform(1,0,-.18,1,0,0);
  ctx.fillStyle='#12151a';ctx.textAlign='center';ctx.font='italic 900 109px Barlow';
  ctx.fillText('APEX RUSH',0,36,665);ctx.restore();
  for(let i=0;i<3;i++){
    ctx.fillStyle='#11151c'; const y=43+49*i;
    ctx.beginPath();ctx.moveTo(38,y+67);ctx.lineTo(w/2,y+12);ctx.lineTo(w-38,y+67);ctx.lineTo(w-38,y+28);ctx.lineTo(w/2,y-27);ctx.lineTo(38,y+28);ctx.fill();
  }
  ctx.fillStyle='#131820';ctx.fillRect(0,h-43,w,43);
}

function gateGraphic(ctx,w,h) {
  ctx.fillStyle='#10141a';ctx.fillRect(0,0,w,h);
  ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='italic 900 145px Barlow';
  ctx.fillText('FINISH',w/2,h*.69);
  for(let i=0;i<16;i++)for(let j=0;j<4;j++){
    if((i+j)%2 || (i>3&&i<12))continue;
    ctx.fillStyle='#ffcf00';ctx.fillRect(i*64,j*64,64,64);
  }
}

export function makeTrack(scene,course,textures) {
  const asphalt=new Batch(), frame=new Batch(), trim=new Batch(), light=new Batch(), paint=new Batch(),
    posts=new Batch(), rubber=new Batch(), flags=new Batch(),nearFlags=new Batch(),nearPoles=new Batch(),finish=new Batch(), pads=new Batch();
  const rnd=seeded(5324);
  const F=course.frame;
  // Points on a transverse profile are swept along the road.
  function strip(target,a,b,x1,y1,x2,y2,c,v0=0,v1=1,u0=0,u1=1){
    target.quad(a.at(x1,y1),a.at(x2,y2),b.at(x2,y2),b.at(x1,y1),c,u0,v0,u1,v1);
  }
  function line(a,b,x,w,c,h=.018,batch=paint){ strip(batch,a,b,x-w/2,h,x+w/2,h,c); }
  function support(a) {
    const p=a.p.clone().add(V(0,-3,0));
    if(p.y < -64)return;
    const base=p.clone();base.y=-93;
    posts.beam(p,base,2.2,3.5,0x596270);
    const mid=p.clone().add(V(0,-6,0));
    for(const k of [-1,1]) {
      posts.beam(mid,a.at(k*5,-1),1.7,1.2,0x90979e);
      posts.beam(p.clone().addScaledVector(a.r,k*1.2),base.clone().addScaledVector(a.r,k*1.2),.4,1.5,0x39404b);
    }
    posts.beam(a.at(-6,-1.3),a.at(6,-1.3),1.8,.8,black);
    posts.beam(mid,mid.clone().add(V(0,-1,0)),2.7,3.85,yellow);
  }
  function flag(a,k,near) {
    const x=k*(W+.26);
    (near?nearPoles:frame).beam(a.at(x,-.55),a.at(x,5.21),.068,.068,black);
    const pt=(u,v)=>a.at(x+k*(1.07*u+.18*v),.96+v*4.18-u*(.22-.19*v),-u*.63+Math.sin(u*6+v*3)*.11);
    for(let j=0;j<7;j++)for(let i=0;i<8;i++){
      const u=i/8,v=j/7,t=(i+1)/8,w=(j+1)/7;
      (near?nearFlags:flags).quad(pt(u,v),pt(t,v),pt(t,w),pt(u,w),0xffffff,k>0?u:1-u,v,k>0?t:1-t,w);
    }
  }
  for (const seg of course.sections) {
    if(seg.type==='gap') continue;
    const n=Math.ceil(seg.length/(seg.type==='twist'?1:1.85));
    for(let i=0;i<n;i++) {
      const s=seg.start+seg.length*i/n,e=s+seg.length/n;
      const a=F(s+.0001), b=F(e-.0001);
      const special=['loop','twist','ramp'].includes(seg.type);
      strip(asphalt,a,b,-W,0,W,0,0xffffff,s/5,e/5,0,2.96);
      strip(frame,a,b,W,-.8,-W,-.8,0x444b54);
      for(const k of [-1,1]) {
        const edge=W*k;
        // Layered steel stringers, crash rail and striped rumble strips.
        strip(frame,a,b,edge,0,edge,-.93,black);
        strip(trim,a,b,edge,-.92,edge-k*1.8,-.92,special?yellow:steel);
        strip(trim,a,b,edge+k*.04,-.15,edge+k*.04,-.63,special||i%6<4?yellow:0x41454b);
        strip(frame,a,b,edge-.17*k,0,edge-.17*k,.56,0x262934);
        strip(frame,a,b,edge,.58,edge,0,0x353844);
        strip(trim,a,b,edge-.2*k,.36,edge-.2*k,.59, i%8<5?steel:0x3c3e44);
        strip(frame,a,b,edge-.23*k,.60,edge+.08*k,.60,0xb6bcc1);
        strip(trim,a,b,edge-.23*k,.54,edge-.23*k,.60,0xe2e3e2);
        strip(light,a,b,edge-.21*k,.25,edge-.21*k,.32,i%3===0?0xffcb00:0x393d40);
        if(i%3===0) {
          frame.beam(a.at(edge-.095*k,-.07),a.at(edge-.095*k,.64),.27,.17,0x242834);
          if(i%6===0) frame.beam(a.at(edge,-.89),a.at(k*2.5,-1.84),.42,.29,steel,a.u);
        }
        strip(paint,a,b,k*(W-1.34),.009,k*(W-.26),.009,i%2===0?yellow:0x191b20);
        line(a,b,k*(W-1.48),.13,white);
        line(a,b,k*(W-1.62),.046,white);
        if(i%5<2 && !special)line(a,b,k*2.04,.109,0xe5e6e1);
        if(special) {
          line(a,b,k*5.45,.22,yellow);
          line(a,b,k*5.22,.058,white);
        }
      }
      if(i%20===4 && !special && s>50) support(a);
      if (seg.type==='bend' && i%9===5) {
        const k=-Math.sign(seg.curvature), x=k*(W-.08);
        frame.beam(a.at(x,.3,-1),a.at(x,2.03,-1),.1,.1,black);
        frame.beam(a.at(x,.3,1),a.at(x,2.03,1),.1,.1,black);
        const pt=(u,v,offset=0)=>a.at(x-k*(.65*u+offset),1.56+v,u);
        frame.quad(pt(-2,-.72),pt(2,-.72),pt(2,.72),pt(-2,.72),black);
        for(let j=-1;j<=1;j++) for(const h of [-1,1]){
          const p=j*1.23;
          light.quad(pt(p+.08,0,.02),pt(p+.6,0,.02),pt(p,h*.59,.02),pt(p-.52,h*.59,.02),yellow);
        }
      }
    }
  }
  // Weathered starting boxes and rubber laid down on the racing line.
  for(const k of [-1,1]) {
    for(let j=0;j<4;j++) {
      const d=2+j*8.2;
      line(F(d-1.35),F(d),k*4.95,.12,white);
      line(F(d-1.35),F(d),k*2.83,.12,white);
      line(F(d-.13),F(d),k*3.89,2.24,white);
    }
    for(const d of [13.4,28,48,129,141,578,941,1450,2000,course.finish-30,course.finish-15]) {
      if(['straight','bend','ramp'].includes(course.section(d).type))flag(F(d),k,d<15);
    }
  }
  for(let j=0;j<15;j++){
    const start=-10+rnd()*12, len=13+rnd()*23, offset=(rnd()-.5)*8, curve=(rnd()-.5)*4;
    for(const k of [-1,1])for(let strip=0;strip<4;strip++) {
      const x=offset+k*.85+strip*.065;
      const col=new T.Color().setScalar(.003+rnd()*.009);
      const mark=(t,dx)=>F(start+len*t).at(x+t*t*curve+dx,.013);
      for(let i=0;i<6;i++) rubber.quad(mark(i/6,0),mark(i/6,.052),mark((i+1)/6,.052),mark((i+1)/6,0),col);
    }
  }
  for(const p of course.pads) {
    const w=p.width/2;
    for(let j=-5;j<=4;j++){
      const a=F(p.s+j),b=F(p.s+j+1);
      line(a,b,p.x,p.width,0x24262b,.038);
      for (const k of [-1,1]) {
        line(a,b,p.x+k*w,.14,yellow,.045,light);
        line(a,b,p.x+k*(w-.24),.04,white,.045);
      }
    }
    for(const k of [-1,1]) for(let j=-4;j<4;j+=2.5) {
      const x=p.x+k*(w-.47),d=p.s+j;
      pads.quad(F(d).at(x,.062),F(d+1.36).at(0,.062),F(d+2.42).at(0,.062),F(d+1.06).at(x,.062),0xffd207);
    }
  }

  // Segmented rings around each flight path.
  function ring(d,r,y,angle=0) {
    const f=F(d), center=f.p.clone();center.y=y;
    const forward=V(-f.r.z,0,f.r.x).negate();
    const pt=(a,radius,depth)=>center.clone().addScaledVector(f.r,Math.sin(a)*radius).add(V(0,Math.cos(a)*radius,0)).addScaledVector(forward,depth);
    const band=(target,a,b,r1,z1,r2,z2,col)=>target.quad(pt(a,r1,z1),pt(b,r1,z1),pt(b,r2,z2),pt(a,r2,z2),col);
    for(let i=0;i<96;i++) {
      const a=angle+i*TAU/96,b=a+TAU/96,c=i%12<9?yellow:black;
      for(const k of [-1,1]) {
        band(frame,a,b,r,k*.77,r+1.36,k*.77,black);
        band(trim,a,b,r+.25,k*.79,r+1.17,k*.79,c);
        band(light,a,b,r+.07,k*.8,r+.21,k*.8,0xffed82);
      }
      band(frame,a,b,r,-.77,r,.77,black);
      band(trim,a,b,r+1.35,-.77,r+1.35,.77,0x3b4149);
      band(light,a,b,r-.01,-.46,r-.01,.46,i%4===0?0x252a30:0xffcf07);
      if(i%12===10){
        band(frame,a-.05,b+.05,r+1.35,-.7,r+1.35,.7,steel);
        band(light,a,b,r+.38,-.81,r+1.01,-.81,white);
      }
    }
  }
  for(const [i,j] of course.jumps.entries()) {
    ring(j.start+(j.end-j.start)*.6,i===0?10.1:12,j.height+(i===0?4.6:6.5));
    if (i>0) ring(j.end-3,12,j.height+6.3,PI/8);
  }
  for (const d of [...course.gates,course.finish]) {
    const a=F(d),last=d===course.finish;
    for (const k of [-1,1]) {
      const x=k*7;
      frame.beam(a.at(x,0),a.at(x,5.65),.65,.73,black);
      frame.beam(a.at(x,5.65),a.at(x*.71,7.45),.7,.73,black,a.f);
      light.quad(a.at(x-.19,.7,-.38),a.at(x+.19,.7,-.38),a.at(x+.19,5.55,-.38),a.at(x-.19,5.55,-.38),yellow);
    }
    frame.beam(a.at(-5,7.42),a.at(5,7.42),.73,.72,black);
    light.beam(a.at(-5,7.44,-.37),a.at(5,7.44,-.37),.05,.35,yellow);
    if(last){
      finish.quad(a.at(-5,5.75,-.44),a.at(5,5.75,-.44),a.at(5,8.25,-.44),a.at(-5,8.25,-.44));
      for(let i=-12;i<12;i++) for(let j=0;j<3;j++)line(F(d+j*.48),F(d+(j+1)*.48),.48*i+.24,.48,(i+j)%2?white:black);
    }
  }
  const phong = options=> new T.MeshPhongMaterial(options);
  const basic = options=> new T.MeshBasicMaterial(options);
  if(course.index===2){
    for(let i=0;i<light.clr.length;i+=3){light.clr[i]=.03;light.clr[i+1]=.9;light.clr[i+2]=1;}
    for(const batch of [paint,trim])for(let i=0;i<batch.clr.length;i+=3)if(batch.clr[i]>.85&&batch.clr[i+2]<.1){batch.clr[i+1]=.012;batch.clr[i+2]=.25;}
  }
  const surface=phong({map:textures.tarmac,color:0xd3daed,normalMap:textures.asphalt_normal,normalScale:new T.Vector2(2.8,2.8),specular:0x637187,shininess:8});
  surface.customProgramCacheKey=()=>course.venue.id;
  surface.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float edge=abs(vMapUv.x-1.48);
      float groove=texture2D(map,vMapUv*vec2(3.35,.091)).r;
      diffuseColor.rgb*=.7+clamp(groove*3.1,.0,.8);
      diffuseColor.rgb*=1.-.43*smoothstep(1.12,1.48,edge);`);
    if(course.index===2)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float reflection=pow(smoothstep(.51,1.37,edge),2.)*(.06+.48*groove);
      vec3 neon=mix(vec3(.015,.5,1.),vec3(1.,.02,.43),.5+.46*sin(vMapUv.y*1.58));
      outgoingLight+=neon*reflection;
      #include <opaque_fragment>`);
  };
  asphalt.build(scene,surface);
  frame.build(scene,phong({specular:0x484850,shininess:35}),true);
  trim.build(scene,phong({specular:0x373738,shininess:22}));
  light.build(scene,basic(),false,false);
  paint.build(scene,phong({specular:0x282828,shininess:19}));
  posts.build(scene,phong({specular:0x222222}),false,false);
  rubber.build(scene,basic({transparent:true,opacity:.16,depthWrite:false}),false,false);
  const banner=canvasMap(256,1024,(ctx,w,h)=>flagGraphic(ctx,w,h,course.index===2));
  const fabric=phong({map:banner,emissiveMap:banner,emissive:0xdadada});
  flags.build(scene,fabric,true);
  const front=new T.Group();scene.add(front);front.name='startFlags';
  nearFlags.build(front,fabric,true);nearPoles.build(front,phong(),true);
  finish.build(scene,basic({map:canvasMap(1024,256,gateGraphic)}));
  pads.build(scene,basic());
}
