'use strict';
(() => {
const T = THREE, $ = id => document.getElementById(id), canvas = $('tank');
let renderer;
try {
  renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'});
} catch (e) { $('error').hidden = false; return; }
const scene = new T.Scene(), camera = new T.PerspectiveCamera(41, 1, .08, 90);
const {sin,cos,PI,abs,min,max,pow,sqrt} = Math, TAU = PI*2;
const clamp = (n,a,b)=>max(a,min(n,b)), mix = (a,b,t)=>a+(b-a)*t;
let seed = 24976;
function rand(a=0,b=1){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return mix(a,b,seed/4294967296)}
const pick = a=>a[Math.floor(rand(0,a.length))];
const rgb = h=>[(h>>16)/255,((h>>8)&255)/255,(h&255)/255];
const tint = (c,v)=>[c[0]*v,c[1]*v,c[2]*v];
const blend = (a,b,v)=>a.map((x,i)=>mix(x,b[i],v));
const vec = (x,y,z)=>new T.Vector3(x,y,z);
const uniforms = {time:{value:0},aspect:{value:1},sunset:{value:0},night:{value:0},inside:{value:0},
  gaze:{value:new T.Vector2()},detail:{value:null},heightPx:{value:1}};

// Tileable value noise, fine grain, and a light map made by refracting rays
// through a periodic height field. The same wave patterns light the whole reef.
function waterMap(){
  const n=512, size=n*n, pixels=new Uint8Array(size*4), field=new Float32Array(size);
  const energy=new Float32Array(size), noise=new Float32Array(size);
  const id=(x,y)=>(x&511)+((y&511)<<9), smooth=x=>x*x*(3-2*x);
  for(let i=0;i<size;i++) noise[i]=rand();
  function value(x,y,f){
    x*=f/n; y*=f/n;
    const X=x|0,Y=y|0, u=smooth(x-X),v=smooth(y-Y), a=(x,y)=>noise[(x%f)+(y%f)*f];
    return mix(mix(a(X,Y),a(X+1,Y),u),mix(a(X,Y+1),a(X+1,Y+1),u),v);
  }
  const waves=Array.from({length:30},()=>[Math.round(rand(-6,6)),Math.round(rand(1,6)),rand(0,TAU)]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=id(x,y);
    pixels[i*4]=255*noise[i];
    pixels[i*4+1]=255*(.45*value(x,y,8)+.27*value(x,y,16)+.16*value(x,y,32)+.08*value(x,y,64)+.04*value(x,y,128));
    pixels[i*4+3]=255;
    let v=0;
    for(const [u,w,p] of waves) v+=sin(TAU*(u*x+w*y)/n+p);
    field[i]=v;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=id(x,y), dx=78*(field[id(x+1,y)]-field[i]), dy=78*(field[id(x,y+1)]-field[i]);
    const X=Math.floor(x+dx),Y=Math.floor(y+dy),u=x+dx-X,v=y+dy-Y;
    energy[id(X,Y)]+=(1-u)*(1-v);energy[id(X+1,Y)]+=u*(1-v);
    energy[id(X,Y+1)]+=(1-u)*v;energy[id(X+1,Y+1)]+=u*v;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let a=0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)a+=energy[id(x+i,y+j)]*(3-abs(i))*(3-abs(j));
    pixels[id(x,y)*4+2]=clamp((a/81-.38)*50,0,255);
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
uniforms.detail.value=waterMap();
const common=`
  uniform float time,aspect,sunset,night,inside;
  uniform sampler2D detail;
  uniform vec2 gaze;
  float noise2(vec2 p){return texture2D(detail,p).g;}
  vec3 mood(vec3 c,float y){
    vec3 warm=c*vec3(1.23,.73,.71)+vec3(.67,.21,.08)*pow(max(y,0.),2.2);
    vec3 moon=c*vec3(.43,.46,.81)+vec3(.045,.012,.12)*y;
    return mix(mix(c,warm,sunset),moon,night);
  }
  vec3 fogColor(float y){return mood(mix(vec3(.012,.135,.32),vec3(.025,.62,.76),smoothstep(-3.,14.,y)),clamp(y*.075,0.,1.));}
  vec3 water(vec3 c,vec3 p,float d){
    float f=max(d-11.+inside*8.,0.);
    float haze=1.-exp(-.0039*f*f-.012*f);
    vec3 lit=c*vec3(1.-.18*min(f*.14,1.),1.,1.);
    lit=mix(lit,lit*vec3(1.13,.76,.78)+vec3(.09,.025,.02),sunset);
    lit=mix(lit,lit*vec3(.47,.55,.95)+vec3(.01,.01,.06),night);
    return mix(lit,fogColor(p.y),haze);
  }
  float caustic(vec2 p){
    vec2 q=p*.123+vec2(.012,-.008)*time;
    q+=.067*vec2(noise2(q*.43+time*.013),noise2(q.yx*.41-time*.018));
    return texture2D(detail,q).b+.54*texture2D(detail,q*1.32-time*.018).b;
  }
`;
function addMesh(geometry,vs,fs,opts={},unif=uniforms){
  const material=new T.ShaderMaterial({uniforms:unif,vertexShader:vs,fragmentShader:fs,...opts});
  const mesh=new T.Mesh(geometry,material);scene.add(mesh);return mesh;
}
const sky=addMesh(new T.PlaneGeometry(2,2),`
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,.99999,1.);}`,common+`
  varying vec2 st;
  void main(){
    float x=(st.x-.5)*aspect+gaze.x,y=min(1.36,st.y+gaze.y);
    float up=smoothstep(.08,1.12,y);
    float sun=exp(-2.4*(x+.16)*(x+.16)-3.5*(y-1.)*(y-1.));
    vec3 c=mix(vec3(.008,.097,.265),vec3(.006,.52,.68),up);
    c+=sun*vec3(.025,.32,.31);
    c+=vec3(.15,.13,.10)*pow(sun,4.);
    float z=1./max(.12,y-.45);
    vec2 p=vec2(x*.39*z,z*.84);
    float n=noise2(p*.45+time*.012);
    vec2 wave=p+vec2(n*.12+time*.013,n*.23-time*.024);
    float rip=noise2(wave)*.6+noise2(wave*1.94+time*.023)*.4;
    float mask=smoothstep(.74,1.055,y);
    float cap=smoothstep(.52,.81,rip);
    c+=mask*((rip-.54)*.82+cap*.45+texture2D(detail,wave).b*.48)*vec3(.75,1.,.98)*(.28+sun);
    c+=vec3(.64,.83,.85)*pow(sun,9.)*(.28+cap*.6);
    float a=(x+.16)/(1.66-y);
    float ray=noise2(vec2(a*.94+time*.008,.14+time*.005));
    ray+=.55*noise2(vec2(a*2.13-time*.012,.57+time*.004));
    ray+=.26*noise2(vec2(a*6.+time*.024,.9));
    c+=vec3(.54,.99,.96)*(max(ray-.78,0.)*.47+.18*pow(max(0.,sin(a*18.+.6+time*.1)),6.))*sun*smoothstep(.18,.9,y);
    c+=.025*(noise2(st*.4+time*.003)-.5);
    c*=1.-.26*pow(abs(st.x-.5)*2.,2.)-.12*pow(1.-st.y,2.);
    c=mood(c,up*(.5+.5*sun));
    gl_FragColor=vec4(c+(texture2D(detail,gl_FragCoord.xy/512.).r-.5)*.009,1.);
  }`,{depthTest:false,depthWrite:false});
sky.frustumCulled=false;sky.renderOrder=-10;

// Geometry batches keep even small individual branches and pebbles to a few draw calls.
class Batch {
  constructor(){this.p=[];this.c=[];this.f=[];this.a=[];}
  v(x,y,z,c,u=0,v=0){this.p.push(x,y,z);this.c.push(...c);this.a.push(u,v);return this.p.length/3-1;}
  quad(a,b,c,d){this.f.push(a,b,d,b,c,d)}
  rings(a,b,count){for(let j=0;j<count;j++)this.quad(a+j,a+(j+1)%count,b+(j+1)%count,b+j)}
  geo(){
    const g=new T.BufferGeometry();
    for(const [name,arr,len] of [['position',this.p,3],['pigment',this.c,3],['attr',this.a,2]])g.setAttribute(name,new T.Float32BufferAttribute(arr,len));
    g.setIndex(this.f);g.computeVertexNormals();return g;
  }
}
let reef=new Batch(), ground=new Batch();
const terrainVS=`
  attribute vec3 pigment;attribute vec2 attr;
  uniform float time;varying vec3 col,P,N;varying float depth;
  void main(){
    P=position;N=normal;col=pigment;
    P.x+=attr.x*(sin(P.y*1.6+time*1.24+attr.y)*.16+sin(P.z+time*.69)*.21);
    P.z+=attr.x*cos(P.y*.91+attr.y+time)*.1;
    vec4 v=modelViewMatrix*vec4(P,1.);depth=-v.z;gl_Position=projectionMatrix*v;
  }`;
const terrainFS=common+`
  varying vec3 col,P,N;varying float depth;
  void main(){
    vec3 n=normalize(N),eye=normalize(cameraPosition-P);
    if(dot(n,eye)<0.)n=-n;
    float diff=dot(n,normalize(vec3(-.32,.93,.28)));
    float ca=caustic(P.xz+P.y*vec2(.27,-.16));
    float rim=pow(1.-max(0.,dot(n,eye)),3.);
    vec3 c=col*(vec3(.59,.61,.71)+max(.0,diff)*vec3(.52,.51,.45)+min(0.,diff)*.23);
    c+=col*(.18*rim+.44*ca)*smoothstep(-.3,.75,diff);
    c+=vec3(.01,.093,.14)*rim*(.4+max(0.,diff));
    c*=.95+noise2(P.xy*.86+P.z*.4)*.1;
    gl_FragColor=vec4(water(c,P,depth),1.);
  }`;
function floor(x,z){return .07*sin(x*1.21+z*.54)+.09*sin(z*1.44-x*.27)+.15*cos(x*.63+z*.53)+.15;}
const shadows=[],obstacles=[];
const stones=[0x435572,0x3b4e68,0x50647d,0x535473,0x304866,0x49657c];
const shapes=[0,1,2].map(i=>new T.IcosahedronGeometry(1,i).attributes.position);
function stone(x,y,z,w,h,d,color,rough=.15,detail=1){
  if(rough>.1&&abs(x)<14&&abs(z)<14)obstacles.push({x,y,z,w:w*1.08,h:h*1.08,d:d*1.08});
  const pos=shapes[detail],base=rgb(color),angle=rand(0,6),ca=cos(angle),sa=sin(angle);
  const moss=rgb(pick([0x478f88,0x608787,0x38857d,0x3aa485]));
  for(let i=0;i<pos.count;i++){
    let u=pos.getX(i),v=pos.getY(i),q=pos.getZ(i);
    const k=1+rough*(.7*sin(u*4+v*6+angle)*cos(q*5-u*2)+.4*sin(q*9+v*2));
    const X=(u*ca-q*sa)*k,Z=(u*sa+q*ca)*k;
    const Y=v*k*(1.13-.18*abs(v))+.11*X*rough*4;
    const color=rough>.1?blend(base,moss,clamp((Y-.53+sin(Z*8)*.1)*1.45,0,.85)):base;
    let idx=reef.v(x+w*X,y+h*Y,z+d*Z,tint(color,(.78+.36*Y)*rand(.94,1.06)));
    if(i%3===2)reef.f.push(idx-2,idx-1,idx);
  }
  if(y-h<floor(x,z)+.25 && z>-9)shadows.push([x,z,w*1.42+.06,d*1.55+.08]);
}
function rock(x,y,z,w,h,d){stone(x,y,z,w,h,d,pick(stones),rand(.15,.255),w>1.4&&z>-8?2:1)}

// A tube follows an arbitrary centerline. Parallel transport keeps its rings aligned.
function tube(nodes,sides=7,sway=0){
  let side=vec(0,0,1),prev,phase=rand(0,TAU);
  for(let i=0;i<nodes.length;i++){
    const [p,r,c]=nodes[i],t=i/(nodes.length-1);
    const dir=nodes[min(i+1,nodes.length-1)][0].clone().sub(nodes[max(0,i-1)][0]).normalize();
    const across=vec().crossVectors(dir,side).normalize();side.crossVectors(across,dir).normalize();
    const start=reef.p.length/3;
    for(let j=0;j<sides;j++){
      const a=j*TAU/sides,pt=p.clone().addScaledVector(side,cos(a)*r).addScaledVector(across,sin(a)*r);
      reef.v(pt.x,pt.y,pt.z,c,sway*t*t,phase);
    }
    if(i)reef.rings(prev,start,sides);
    prev=start;
  }
}
function fan(x,y,z,s,hex,levels=4){
  const color=rgb(hex),tip=blend(color,rgb(0xffe7b5),.48);
  function twig(p,ang,len,r,n){
    const dir=vec(sin(ang),cos(ang),rand(-.43,.43)).normalize();
    const mid=p.clone().addScaledVector(dir,len*.52);
    const end=p.clone().addScaledVector(dir,len);end.y+=len*.18;
    mid.x+=rand(-.15,.15)*len;
    const c=tint(color,1.02-n*.117),lit=n===0?tip:tint(color,1.12-n*.09);
    const pts=[[p,r,c],[mid,r*.85,c],[end,r*.72,lit],[end.clone().addScaledVector(dir,.63*r),.02*r,lit]];
    tube(pts,n<2?5:7);
    if(n>0){
      twig(end,ang*.68+rand(-.27,.33),len*rand(.62,.92),r*.73,n-1);
      const sign=rand()<.5?1:-1;
      twig(mid,ang*.67+sign*rand(.48,1.2),len*rand(.61,.98),r*.68,n-1);
      if(n>1&&rand()<.73)twig(end,ang*.5-sign*rand(.52,1.15),len*rand(.6,.8),r*.59,n-1);
    }
  }
  for(let i=-1;i<=1;i++)twig(vec(x,y,z),i*.98+rand(-.26,.26),s*rand(.27,.41),.073*s,levels);
}
function grass(x,y,z,s,count=13,wide=.13,hue=0){
  const palette=[[0x35d382,0x8ada66,0x15bd8c,0x54d875],[0x0cbfa7,0x14dfbf,0x16aea0],[0x9adc34,0x5ecc46,0xbce95b],[0x238795,0x26a68c,0x129589]];
  for(let k=0;k<count;k++){
    const a=rand(0,TAU),b=rand(-1.4,1.4),h=rand(.44,1.05)*s,lean=rand(.14,.65)*s;
    const col=rgb(pick(palette[hue])),w=wide*rand(.52,1.32),wave=rand(0,TAU);
    const ox=x+cos(a)*s*.1,oz=z+sin(a)*s*.09;
    for(let j=0;j<=10;j++){
      const t=j/10,l=lean*pow(t,1.45),turn=b+t*1.25*sin(wave);
      const width=w*(.015+pow(sin(PI*pow(t,.76)),.68));
      const X=ox+cos(a)*l+h*.088*sin(t*7+wave)*t,Y=y+h*t,Z=oz+sin(a)*l;
      for(let e=-1;e<=1;e++){
        const id=reef.v(X+cos(turn)*width*e,Y,Z+sin(turn)*width*e+(!e?width*.34:0),tint(col,(.29+.78*t)*(e===0?1.12:.9)),t*t*min(1,s*.41),x+z+k*.13);
        if(j&&e>-1)reef.quad(id-4,id-3,id,id-1);
      }
    }
  }
}
function sponge(x,y,z,s,hex=0xb45bfc){
  for(let i=0;i<9;i++){
    const a=i*2.4,r=s*rand(.115,.19),h=s*rand(.47,1.15),l=s*sqrt(i)*.185;
    const base=rgb(hex),rim=blend(base,rgb(0xffddff),.57);
    const nodes=[[0,.78,.31],[.51,.87,.78],[.94,1,1],[1,1.05,1.15],[1.03,.87,1.2],[1,.67,.86],[.89,.66,.4],[.65,.42,.12],[.64,0,.1]];
    let prev;
    for(let j=0;j<nodes.length;j++){
      const [t,w,v]=nodes[j],start=reef.p.length/3;
      for(let u=0;u<12;u++){
        const b=u*TAU/12,spread=l*(.57+.57*t);
        reef.v(x+cos(a)*spread+r*w*cos(b),y+t*h+(.07*cos(b*3+a)-.44*sin(b))*r*w,z+sin(a)*spread+r*w*sin(b),tint(j===3||j===4?rim:base,v));
      }
      if(j)reef.rings(prev,start,12);prev=start;
    }
  }
}
function plates(x,y,z,s,hex=0xff8833){
  for(let i=0;i<10;i++){
    const a=i*2.4,w=rand(.36,.76)*s,h=rand(.08,.26)*s,l=rand(.16,.57)*s;
    let prev;
    for(const [r,t,v] of [[.01,0,.32],[.83,.48,.63],[1,1,1],[.94,.98,1],[.63,.46,1],[.01,.28,.74]]){
      const start=reef.p.length/3;
      for(let j=0;j<25;j++){
        const b=j*TAU/25,d=r*w*(1+.09*sin(b*6+a)+.055*sin(b*9));
        reef.v(x+cos(a)*l+cos(b)*d,y+i*.065*s+h*t+d*(.09*sin(4*b+a)-.19*sin(b)),z+sin(a)*l+sin(b)*d,tint(r===1||r===.94?blend(rgb(hex),rgb(0xffeb94),.59):rgb(hex),v));
      }
      if(prev!==undefined)reef.rings(prev,start,25);prev=start;
    }
  }
}
function anemone(x,y,z,s,hex){
  for(let i=0;i<64;i++){
    const a=i*2.4,f=sqrt(i/64),l=f*s*.67,h=s*rand(.46,.73)*(1-.42*f),r=rand(.035,.057)*s;
    const c=rgb(hex),end=blend(c,rgb(0xfff6bc),.49),pts=[];
    for(const [t,w,v] of [[0,1,.27],[.5,.84,.78],[.88,.86,1],[1,1.12,1],[1.1,.04,1]]){
      pts.push([vec(x+l*cos(a)*t+.072*s*sin(t*7+a),y+h*t,z+l*sin(a)*t),r*w,t>=1?end:tint(c,v)]);
    }
    tube(pts,6,.19);
  }
}

// Layered reef walls fade into open water beyond the tank's main inhabitants.
for(let i=0;i<77;i++){
  const x=rand(-27,27),z=rand(-23,-11),h=rand(1.1,3.2)+abs(x)*.18;
  rock(x,0,z,rand(1,3.5),h,rand(1,3));
  if(i%2===0)grass(x,h*.68,z,rand(1.5,3.3),7,.16,3);
  if(i%3===0)fan(x,h*.85,z,rand(1,2),0x20567c,2);
}
for(const side of [-1,1])for(let i=0;i<23;i++){
  const x=side*rand(9,18),z=rand(-9,5),h=rand(1.6,5);
  rock(x,0,z,rand(1.5,3),h,rand(1,2));
  grass(x,h*.66,z,rand(2,5),9,.16,3);
}
// Weathered arch on the right
for(let i=0;i<=14;i++){
  const a=PI*i/14,x=6.25+3.23*cos(a),y=.18+4.41*sin(a),z=-3.72+.36*sin(3*a);
  rock(x,y,z,rand(1.06,1.43),rand(.79,1.1),rand(1.15,1.58));
  for(let j=0;j<4;j++)rock(x+rand(-.69,.69),y+rand(-.55,.68),z+1.07,rand(.33,.73),rand(.27,.6),rand(.31,.59));
  if(i%2===0)grass(x,y+.63,z,rand(.6,1.55),13,.07,1);
}
fan(7.55,4.78,-3.25,1.35,0xff6342);fan(5,4.46,-3.4,1.05,0xff7aa2,3);
plates(3.56,2.6,-2.5,.82);plates(8.49,3.6,-2.32,.78,0xf65568);
grass(9.66,1.6,-2.1,5.5,18,.2);grass(7.9,0,-6,2.6,17,.12,3);
rock(3.08,.43,-2.38,1.65,1.58,1.44);rock(2.11,.23,-1.9,1.12,.87,1.22);
grass(2.14,.83,-2.26,1.56,13,.1,2);sponge(3.05,1.08,-1.73,.96);
fan(3.82,.69,-1.23,1.03,0xff577d,3);anemone(2.55,.55,-.84,.97,0x43e4c1);
// Left reef and sea grass
for(let i=0;i<29;i++){
  const x=rand(-11,-4.2),z=rand(-6,.9),h=(-x-2.55)*rand(.35,.72);
  rock(x,0,z,rand(1.2,2.26),h,rand(.8,1.6));
}
grass(-8.7,1.1,-1.1,6.9,22,.21);grass(-9.6,1.4,-2.5,7.75,16,.19,1);
grass(-6.8,2.1,-2.2,4.66,16,.18,1);grass(-5.2,1.13,-3.7,3.3,17,.14);
fan(-7.2,2.7,.12,2.22,0xff475f);fan(-5.06,1.12,.52,1.55,0xff8052);
plates(-6.13,1.92,1.26,1.21);sponge(-4.31,.12,1.24,1.42,0x9b51ee);
grass(-3.67,.22,.44,1.98,13,.09,1);anemone(-3.32,.22,1.28,.99,0xff709a);
for(let i=0;i<32;i++){
  const x=rand(-10,10),z=rand(-8,-4.6),s=rand(.4,1.46);
  rock(x,0,z,s,s*rand(.52,1.15),s*.89);
  grass(x,.25,z,rand(1,2.42),9,.083,pick([0,1,3]));
}
// Near bank: scattered boulders, sea fans and soft corals
for(const side of [-1,1]){
  for(let i=0;i<32;i++){
    const z=rand(1,6),x=side*(rand(5.1,9.35)-z*.39),w=rand(.3,1.22);
    rock(x,.12,z,w,w*rand(.44,1.32),w*.93);
    if(i%2)grass(x,.41,z,rand(.65,1.25),11,.071,pick([1,2,0]));
  }
}
grass(-7,.45,2,5,18,.17,2);grass(-6,.6,2.4,3.1,14,.14,0);
rock(-5.27,.46,2.6,1.26,1.25,1.16);sponge(-5.3,1.04,2.74,1.29,0xd755f6);
grass(-4.35,.46,3.09,1.39,19,.09,2);plates(-4.08,.62,3.66,.72,0xff633d);
anemone(-6.1,.88,3.77,1.75,0x22deb7);fan(-5.97,.48,4.89,1.47,0xff4069,3);
grass(8.23,.51,-.46,6.76,19,.19,1);grass(7.4,.5,.9,4.62,19,.15,0);
grass(6.64,.5,1.32,3.75,16,.14,2);rock(6.53,.72,1.22,1.7,1.68,1.15);
fan(6.18,1.74,1.95,2.34,0xff435b);fan(5.14,.65,1.51,1.49,0xff8d49);
plates(6.74,1.23,2.64,1.2);sponge(5.15,.75,3.23,1.42,0x9258ff);
anemone(4.06,.62,3.16,1.09,0xf253b1);grass(3.37,.28,3.6,1.14,14,.08,1);
grass(6.02,.16,4.04,2,15,.096,2);fan(6.08,.55,4.43,1.65,0xff8350,3);
for(let i=0;i<660;i++){
  let z=rand(-5,6),x=rand(-11,11);const edge=abs(x)>.0+3.4-z*.18;
  if(!edge&&rand()<.57)continue;
  const s=rand(.024,edge?.26:.12);
  stone(x,floor(x,z),z,s,s*rand(.36,.86),s*rand(.75,1.23),pick([0xa39c98,0x607785,0xffdbc1,0x79858f,0xe3bf95,0xc1a99e]),.07,0);
}
function starfish(x,z,s,angle){
  for(let i=0;i<5;i++){
    const a=i*TAU/5+angle,pts=[];
    for(let j=0;j<=8;j++){
      const t=j/8,X=x+s*t*cos(a+t*.18),Z=z+s*t*sin(a+t*.18),r=s*(.165-.146*t),Y=floor(X,Z)+.64*r;
      pts.push([vec(X,Y,Z),r,rgb(0xff602c)]);
      if(j>0&&j<8)stone(X,Y+r,Z,r*.22,r*.19,r*.22,0xffd684,.04,0);
    }
    tube(pts,9);
  }
  shadows.push([x,z,s*.72,s*.72]);
}
starfish(-2.37,2.75,.55,1.41);starfish(1.34,.28,.38,.3);starfish(3.04,4.36,.42,.26);
addMesh(reef.geo(),terrainVS,terrainFS,{side:T.DoubleSide});reef=null;
// The opposite bank is behind the aquarium camera, visible when swimming back.
const reefSeed=seed;
reef=new Batch();
for(let i=0;i<48;i++){
  const x=rand(-18,18),z=rand(10.5,16.7),h=rand(1.58,4.66);
  rock(x,0,z,rand(1.27,3.12),h,rand(1,2.27));
  if(i%3===0)grass(x,h*.74,z,rand(1.95,3.1),10,.15,1);
  if(i%4===1)fan(x,h*.86,z,rand(1.08,2.3),pick([0xff7859,0xef4099,0xfaa339]),3);
}
for(const sign of [-1,1])for(let i=0;i<13;i++){
  const x=sign*rand(9.8,13),z=rand(4,11),h=rand(1.4,3.55);
  rock(x,0,z,rand(1.52,2.2),h,1.75);grass(x,h*.71,z,2.74,10,.145,0);
}
for(let i=0;i<11;i++){
  const x=i*1.53-7.9,z=rand(8.45,9.62);
  rock(x,.12,z,1.2,.87,1.16);
  if(i%3===0)sponge(x,.58,z-.58,1.2);
  else if(i%3===1)fan(x,.71,z-.55,1.5,0xff5839,3);
  else grass(x,.38,z-.94,1.89,12,.11,2);
}
const farBank=addMesh(reef.geo(),terrainVS,terrainFS,{side:T.DoubleSide});
farBank.visible=false;reef=null;seed=reefSeed;
const cols=301,rows=261;
for(let i=0;i<rows;i++){
  const z=i*.14-18,rowShadows=shadows.filter(s=>abs(s[1]-z)<s[3]*1.5);
  for(let j=0;j<cols;j++){
    const x=(j-150)*.14;
    let shade=1;
    for(const [X,Z,w,d] of rowShadows){
      const r=((x-X)/w)**2+((z-Z)/d)**2;
      if(r<2.25)shade*=1-.65*(1-r/2.25)**2;
    }
    const id=ground.v(x,floor(x,z),z,blend(rgb(0x264160),rgb(0xe2d7b8),max(.04,shade)));
    if(i&&j)ground.quad(id-cols-1,id-1,id,id-cols);
  }
}
addMesh(ground.geo(),terrainVS,common+`
  varying vec3 col,P,N;varying float depth;
  void main(){
    float ripples=sin(17.*P.z+sin(P.x*2.3+P.z)*1.8+sin(P.x*.83-P.z)*2.);
    float grit=texture2D(detail,P.xz*.23).r;
    vec3 c=col*(.85+.055*ripples+.18*(grit-.5)+.21*(noise2(P.xz*.5)-.5));
    c+=caustic(P.xz)*col*vec3(.46,.55,.67);
    c+=vec3(.01,.046,.082);
    gl_FragColor=vec4(water(c,P,depth),1.);
  }`,{side:T.DoubleSide});ground=null;

// Each species has a body profile, fin shapes and a continuous pigment pattern.
// Body coordinates run from the tail joint (0) to the lips (1).
const species=[
  {h:.245,w:.155,body:0xff7820,fin:0xff7021}, // clownfish
  {h:.318,w:.12,body:0x1876ff,fin:0x2368ef},  // blue tang
  {h:.35,w:.117,body:0xffd829,fin:0xffc618}, // butterflyfish
  {h:.34,w:.117,body:0xfffaf1,fin:0xffda28}, // bannerfish
  {h:.158,w:.098,body:0xff754d,fin:0xff6747}, // anthias
  {h:.16,w:.09,body:0x56bcd9,fin:0x2295ac},  // chromis
];
function fishGeometry(type){
  const g=new Batch(),{h,w,body,fin}=species[type];
  const orange=type===0, blue=type===1, banner=type===3, small=type>=4;
  const dark=rgb(0x12132a),white=rgb(0xfff7de),gold=rgb(0xffdf36);
  function profile(t){
    const shape=pow(max(0,sin(t*PI)),.64)*(.54+.84*t);
    return [h*(shape+.21*pow(1-t,4)),w*(shape+.17*pow(1-t,3)),.018*sin(t*PI)-.056*pow(t,6)];
  }
  const lengthSteps=small?12:36,girthSteps=small?8:24;
  for(let i=0;i<=lengthSteps;i++){
    const t=i/lengthSteps,[ry,rz,y]=profile(t),start=g.p.length/3;
    for(let j=0;j<girthSteps;j++){
      const a=TAU*j/girthSteps;
      g.v(t-.49,y+ry*sin(a),rz*cos(a),rgb(body),1,0);
    }
    if(i)g.rings(start-girthSteps,start,girthSteps);
  }
  // Fins are thin curved surfaces with radial striations and contrasting edges.
  function web(start,end,color,border,side=0,segments=28){
    if(small)segments=6;
    const rows=small?[0,1]:[0,.27,.57,.75,.78,.9,.93,1];
    for(let i=0;i<=segments;i++){
      const t=i/segments,a=start(t),b=end(t),rib=i%2?.95:1.08;
      for(const u of rows){
        let c=border&&u>=.78?(u>=.93&&orange?white:border):color;
        if(blue&&side)c=u>=.78?gold:tint(rgb(fin),.87);
        const id=g.v(mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)+side*sin(PI*u)*.048,tint(c,rib*(.8+u*.22)),side?2:0,u);
        if(i&&u)g.quad(id-rows.length-1,id-rows.length,id,id-1);
      }
    }
  }
  const rim=orange||blue?dark:null;
  web(t=>[-.433,(t-.5)*.099,0],t=>{
    const a=t*2-1;
    return [orange?-.831+.094*a*a:-.683-(small?.21:.14)*a*a,(small?.165:.225)*a,.012*cos(t*PI)];
  },blue?gold:rgb(fin),rim);
  for(const flip of [-1,1]){
    web(t=>[.315-.705*t,flip*.074,0],t=>{
      const x=.308-.77*t,a=profile(x+.49),d=sin(PI*t);
      let len=(.072+.036*sin(t*PI*3))*pow(max(0,d),.53);
      if(!orange)len=(small?.054:.124)*pow(max(0,d),.58);
      if(flip===1&&banner)len+=.535*pow(max(0,sin(PI*t)),2.4);
      return [x-len*(banner?1.26:.56),a[2]+flip*(a[0]*.9+len),0];
    },banner&&flip===1?white:rgb(fin),rim);
    if(small)continue;
    web(t=>[.148-t*.11,-h*.59,flip*.034],t=>[-.027-t*.154,-h*(1.12+.2*sin(PI*t)),flip*.074],banner?dark:rgb(fin),orange?dark:null);
    web(t=>[.152-.062*t,-.022-.08*t,flip*w*.89],t=>[-.089-.111*sin(PI*t),.015-t*.226,flip*(w+.072+.043*sin(PI*t))],rgb(fin),rim,flip,18);
  }
  function oval(x,y,z,rx,ry,rz,c){
    for(let i=0;i<=8;i++){
      const a=PI*i/8,start=g.p.length/3;
      for(let j=0;j<14;j++){
        const b=TAU*j/14;
        g.v(x+rx*sin(a)*cos(b),y+ry*cos(a),z+rz*sin(a)*sin(b),c,3,0);
      }
      if(i)g.rings(start-14,start,14);
    }
  }
  if(small)return g.geo();
  for(const s of [-1,1]){
    const x=small?.34:.317,y=small?.024:.047,r=small?.04:.052,z=profile(.49+x)[1]*.88;
    oval(x,y,z*s,r*1.13,r*1.14,r*.73,dark);
    oval(x,y,(z+r*.2)*s,r,r,r*.75,blue?rgb(0xf5af58):gold);
    oval(x+.005,y,(z+r*.41)*s,r*.81,r*.82,r*.66,rgb(0x070d1a));
    oval(x+.018,y+.017,(z+r*1.04)*s,r*.24,r*.24,.006,[1.4,1.4,1.4]);
  }
  return g.geo();
}
const fishVS=`
  attribute vec3 pigment;attribute vec2 attr;
  uniform float time,phase,beat;
  varying vec3 col,P,N,local;varying float depth,part;
  void main(){
    float t=time*beat+phase;
    vec3 p=position;
    float bend=pow(max(0.,.23-p.x),2.);
    p.z+=.207*sin(t+3.6*p.x)*bend;
    if(attr.x==2.)p.z+=.062*attr.y*sign(position.z)*cos(t*1.34);
    col=pigment;part=attr.x;local=position;
    P=(modelMatrix*vec4(p,1.)).xyz;N=normalize(mat3(modelMatrix)*normal);
    vec4 v=viewMatrix*vec4(P,1.);depth=-v.z;gl_Position=projectionMatrix*v;
  }`;
const fishFS=common+`
  uniform float kind;
  varying vec3 col,P,N,local;varying float depth,part;
  void main(){
    float x=local.x,y=local.y;
    vec3 c=col;
    vec3 ink=vec3(.038,.049,.103), white=vec3(1.,.996,.94);
    if(part>.9&&part<1.1){
      float belly=smoothstep(.01,.31,-y);
      if(kind==0.){
        float band=min(abs(x-.202+y*.1+.037*cos(13.*y))-.057,abs(x+.127-.083*exp(-105.*y*y))-.07);
        band=min(band,abs(x+.421+.13*y)-.033);
        c=mix(vec3(1.,.285,.014),vec3(1.,.68,.11),smoothstep(-.04,.23,y));
        c=mix(c,ink,1.-smoothstep(.017,.026,band));
        c=mix(c,white,1.-smoothstep(-.004,.004,band));
      }else if(kind==1.){
        float curve=y-.105+.095*sin((x+.23)*6.4);
        float mark=abs(curve+.046)-.074+.13*x;
        float dot1=length(vec2((x+.094)*.82,y-.022))-.113;
        c=mix(vec3(.055,.245,.91),vec3(.09,.73,1.),smoothstep(.06,.37,y));
        float pattern=min(mark,y<.22?abs(y-.149-.17*x)-.044:1.);
        pattern=max(pattern,-dot1);
        c=mix(c,ink,(1.-smoothstep(-.01,.007,pattern))*(1.-smoothstep(.26,.37,x)));
        if(x<-.306&&abs(y)<(-.298-x)*.38)c=vec3(1.,.84,.05);
      }else if(kind==2.){
        c=mix(vec3(1.,.62,.018),vec3(1.,.96,.13),smoothstep(-.27,.19,y));
        float bar=abs(x-.326+.27*y);
        c=mix(c,white,1.-smoothstep(.077,.09,bar));
        c=mix(c,ink,1.-smoothstep(.046,.053,bar));
        c=mix(c,vec3(.99,.49,.02),.18*pow(abs(cos(62.*x+6.*y)),9.));
        c=mix(c,ink,1.-smoothstep(.046,.056,length(vec2(x+.256,y-.13))));
      }else if(kind==3.){
        float b=min(abs(x-.27+.46*y)-.078,abs(x+.097+.71*y)-.102);
        if(x<-.13-y*.71)c=vec3(1.,.79,.07);
        c=mix(c,ink,1.-smoothstep(-.006,.005,b));
      }else if(kind==4.){
        c=mix(vec3(.96,.14,.36),vec3(1.,.66,.14),smoothstep(-.09,.11,y));
        c+=.17*exp(-800.*y*y);
      }else{c+=vec3(.37,.31,.26)*exp(-500.*y*y);}
      c=mix(c,white,.53*belly);
      if(kind>=4.)c=mix(c,ink,1.-smoothstep(.027,.041,length(vec2(x-.34,y-.021))));
      if(x>.43&&abs(y+.048+(x-.49)*.21)<.006)c*=.46;
    }
    vec3 n=normalize(N),eye=normalize(cameraPosition-P);
    if(dot(n,eye)<0.)n=-n;
    float light=dot(n,normalize(vec3(-.24,.81,.51)));
    float edge=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    float spec=pow(max(0.,dot(n,normalize(eye+vec3(-.32,.81,.37)))),18.);
    c*=vec3(.91,.92,.99)+.25*light;
    if(part<2.5)c+=vec3(.14,.22,.29)*max(0.,n.y)*edge+spec*.16;
    gl_FragColor=vec4(water(c,P,depth),1.);
  }`;
const bodies=species.map((s,i)=>fishGeometry(i)),fish=[];
function spawn(kind,x,y,z,size,speed,range,vertical=.39){
  const phase=rand(0,TAU),beat=rand(5.4,7.9)/sqrt(size);
  const mesh=addMesh(bodies[kind],fishVS,fishFS,{side:T.DoubleSide},
    {...uniforms,kind:{value:kind},phase:{value:phase},beat:{value:beat}});
  mesh.scale.setScalar(size);mesh.position.set(x,y,z);
  mesh.rotation.y=speed<0?PI:0;
  fish.push({mesh,kind,x,y,z,size,speed,range,phase,vertical,angle:mesh.rotation.y,tilt:0});
}
spawn(0,-2.85,4.66,2.27,1.57,.38,4.65);
spawn(0,-4.32,3.89,1.65,1.03,.345,4.8);
spawn(1,3.24,5.99,1.53,1.52,-.45,6.75);
spawn(2,1.79,3.24,1.72,1.24,-.34,4.57);
spawn(3,-3.22,6.57,-1.56,1.17,.28,6.96);
spawn(3,-4.89,6.01,-2.34,.81,.31,7);
spawn(1,-.87,2.21,-1.26,.89,.33,2.14,.21);
spawn(2,6.59,6.8,-2.07,.91,-.39,8.12);
spawn(0,5.56,3.75,.44,.87,-.3,7.35);
spawn(2,-7.31,4.2,1.49,.88,.33,7.62);
for(let i=0;i<8;i++)spawn(4,rand(-1,4.5),rand(4,5.65),rand(-4.7,-2.5),rand(.38,.7),.51,7,.26);
for(let i=0;i<6;i++)spawn(4,rand(-8,-4.7),rand(6.77,8.2),rand(-4,-.81),rand(.33,.59),.45,9,.24);
for(let i=0;i<39;i++)spawn(5,rand(-12,12),rand(3.4,8.8),rand(-12,-6.2),rand(.24,.65),i%3?.58:-.43,14,.3);

// Transparent point sprites for suspended particles and rising air bubbles.
function particles(count,isAir){
  const geo=new T.BufferGeometry(),positions=[],props=[];
  const outlets=[[-4.21,1.21,1.37],[4.89,1.58,3.07],[1.26,.32,-3.1],[-7.43,1.67,-.21],[7.16,2.06,.54]];
  for(let i=0;i<count;i++){
    const [x,y,z]=outlets[i%outlets.length];
    if(isAir){
      positions.push(x+rand(-.15,.15),y,z+rand(-.12,.12));
      props.push(rand(),rand(.32,.74),.041+.21*rand()**3,rand(0,TAU));
    }else{
      positions.push(rand(-15,15),rand(.14,11),rand(-8,6));
      props.push(rand(),rand(.025,.11),rand(.008,.051),rand(0,TAU));
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('props',new T.Float32BufferAttribute(props,4));
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`
    uniform float time,heightPx;
    attribute vec4 props;varying float alpha;
    void main(){
      vec3 p=position;
      float t=props.w+time*.86;
      ${isAir?`
        float f=fract(props.x+time*props.y*.104);
        p.y+=f*10.;p.x+=(.09+.55*f)*sin(t+f*6.)+.21*sin(f*11.);
        p.z+=.25*cos(t+props.w);
        alpha=smoothstep(.0,.09,f)*(1.-smoothstep(.82,1.,f));`:`
        p.x+=sin(t*.4+p.y)*.58;p.y=mod(p.y+time*props.y,11.);
        p.z+=.26*cos(t*.34);
        alpha=(.45+.25*sin(t))*props.x;`}
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(props.z*heightPx*projectionMatrix[1][1]*.5/-mv.z,1.,54.);
      gl_Position=projectionMatrix*mv;
    }`,fragmentShader:`
    varying float alpha;
    void main(){
      vec2 uv=gl_PointCoord*2.-1.;float r=length(uv);
      if(r>1.)discard;
      ${isAir?`
        float rim=smoothstep(.57,.94,r)*(.55+.29*abs(uv.y));
        float dot1=1.-smoothstep(.09,.31,length(uv-vec2(-.31,-.55)));
        float dot2=1.-smoothstep(.02,.13,length(uv-vec2(.48,.41)));
        vec3 c=mix(vec3(.03,.38,.68),vec3(.69,.95,1.),rim+.26-uv.y*.21);
        gl_FragColor=vec4(c+dot1+dot2,(.13+rim+dot1+dot2)*(1.-smoothstep(.83,1.,r))*alpha);`:`
        gl_FragColor=vec4(.72,.99,1.,(1.-smoothstep(.14,1.,r))*alpha);`}
    }`});
  const points=new T.Points(geo,mat);points.frustumCulled=false;scene.add(points);return points;
}
particles(840,false);
const air=particles(192,true);

let time=0,paused=false,lighting=0,view=0;
const food=[],crumb=new T.IcosahedronGeometry(1,1),snack=new T.MeshBasicMaterial({color:0xffbf50});
const cursor=new T.Raycaster();
function feed(x=innerWidth/2,y=innerHeight*.19){
  if(paused)togglePause();
  cursor.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);
  const center=cursor.ray.intersectPlane(new T.Plane(vec(0,0,1),-2.4),vec());
  if(!center)return;
  center.y=clamp(center.y,2.2,8.6);center.x=clamp(center.x,-5.2,5.2);
  while(food.length>40)scene.remove(food.shift().mesh);
  for(let i=0;i<21;i++){
    const mesh=new T.Mesh(crumb,snack),a=rand(0,TAU),r=rand(.02,1.05);
    mesh.position.set(center.x+r*cos(a),center.y+rand(-.24,.29),center.z+r*sin(a));
    mesh.scale.setScalar(rand(.026,.061));scene.add(mesh);
    food.push({mesh,sink:rand(.33,.64),phase:a,birth:time});
  }
  $('feed').classList.remove('pulse');requestAnimationFrame(()=>$('feed').classList.add('pulse'));
  if(soundOn)bubbleSound(480);
}
function swim(dt){
  for(let i=food.length-1;i>=0;i--){
    const f=food[i],p=f.mesh.position;
    p.y-=dt*f.sink;p.x+=dt*.23*sin(f.phase+time*2.2);f.mesh.rotation.x+=dt;
    if(p.y<floor(p.x,p.z)+.18||time-f.birth>9){scene.remove(f.mesh);food.splice(i,1)}
  }
  const claimed=new Set();
  for(const f of fish){
    const {mesh,phase,range:r,speed}=f,p=mesh.position;
    // Ease the turns at either end of a swimming lane.
    const turn=.44;
    f.x+=speed*dt;
    if(abs(f.x)>r){f.speed*=-1;f.x=clamp(f.x,-r,r)}
    const travel=clamp((r-abs(f.x))/turn,0,1);
    const tx=f.x-Math.sign(f.x)*turn*(1-travel)**2*.5;
    const ty=f.y+f.vertical*(.71*sin(time*.65+phase)+.56*sin(time*.39+phase*2));
    const tz=f.z+.37*sin(time*.47+phase);
    const target=vec(tx,ty,tz);
    let meal,nearest=8.7;
    if(f.kind!==5){
      for(const flake of food){
        if(claimed.has(flake))continue;
        const d=flake.mesh.position.distanceTo(p);
        if(d<nearest){meal=flake;nearest=d}
      }
    }
    if(meal){
      claimed.add(meal);target.copy(meal.mesh.position);
      if(nearest<f.size*.55){
        scene.remove(meal.mesh);food.splice(food.indexOf(meal),1);f.fullUntil=time+1.1;
      }
    }
    if(f.fullUntil>time){target.set(p.x+cos(f.angle),p.y+.52,p.z-sin(f.angle));meal=null;}
    // Yield to nearby fish, including when the school gathers around food.
    if(f.kind!==5)for(const other of fish){
      if(other===f||other.kind===5)continue;
      const q=other.mesh.position,scale=(f.size+other.size)*.5;
      const overlap=1-Math.hypot((q.x-p.x)*.61,(q.y-p.y)*1.27,(q.z-p.z)*.73)/scale;
      if(overlap>0){
        target.y+=overlap*(p.y>=q.y?.85:-.85);
        target.z+=overlap*(p.z>=q.z?.83:-.83);
      }
    }
    const delta=target.sub(p),length=delta.length();
    let yaw=speed>0?0:PI;
    if(meal||length>.72)yaw=Math.atan2(-delta.z,delta.x);
    else yaw+=.14*sin(time*.64+phase)*Math.sign(speed);
    const da=Math.atan2(sin(yaw-f.angle),cos(yaw-f.angle));
    f.angle+=da*(1-Math.exp(-dt*(meal?5.8:3.8)));
    const tilt=clamp(delta.y*(meal?.54:.47),-.43,.43)+.048*cos(time*1.4+phase);
    f.tilt=mix(f.tilt,tilt,1-Math.exp(-dt*3));
    mesh.rotation.set(0,f.angle,f.tilt,'YXZ');
    const rate=meal?1.98:1.39;
    if(length>.0001)p.addScaledVector(delta,min(1-Math.exp(-dt*(meal?5:2.62)),dt*rate/length));
  }
}

// Free swimming: the player and follow camera collide with the boulders' ellipsoids.
const player=addMesh(bodies[0],fishVS,fishFS,{side:T.DoubleSide},
  {...uniforms,kind:{value:0},phase:{value:0},beat:{value:6.1}});
player.scale.setScalar(.92);player.visible=false;
const keys=new Set(),joystick={x:0,y:0},velocity=vec(),forward=vec(),swimPos=vec();
let roaming=false,firstPerson=false,yaw=0,pitch=0,heading=0,tailPhase=0,followDistance=3;
function releaseControls(){
  keys.clear();joystick.x=joystick.y=0;$('knob').style.transform='';velocity.set(0,0,0);
}
function setSwim(enabled){
  closeMenus();releaseControls();roaming=enabled;dirty=true;
  document.body.classList.toggle('swimming',enabled);
  uniforms.inside.value=enabled?1:0;
  farBank.visible=enabled;player.visible=enabled;
  if(enabled){
    if(paused)togglePause();
    firstPerson=false;swimPos.set(-.9,3.18,5.8);heading=yaw=.57;pitch=-.045;followDistance=3;
    $('pov').lastElementChild.textContent='First person';
    camera.fov=67;camera.zoom=1;
  }else{camera.fov=41;camera.zoom=zoom;}
  camera.updateProjectionMatrix();canvas.focus({preventScroll:true});
}
function changePOV(){
  firstPerson=!firstPerson;
  $('pov').lastElementChild.textContent=firstPerson?'Follow fish':'First person';
  canvas.focus({preventScroll:true});
}
$('swim').onclick=()=>setSwim(true);$('leave').onclick=()=>setSwim(false);$('pov').onclick=changePOV;
$('guide').addEventListener('close',()=>canvas.focus({preventScroll:true}));
window.addEventListener('blur',releaseControls);
function keepInTank(p){
  for(let pass=0;pass<2;pass++){
    for(const b of obstacles){
      const dx=p.x-b.x,dy=p.y-b.y,dz=p.z-b.z;
      if(abs(dx)>b.w+.4||abs(dz)>b.d+.4||abs(dy)>b.h+.4)continue;
      const dist=Math.hypot(dx/(b.w+.4),dy/(b.h+.4),dz/(b.d+.4));
      if(dist<1&&dist>0)p.set(b.x+dx/dist,b.y+dy/dist,b.z+dz/dist);
    }
    p.x=clamp(p.x,-8.72,8.72);p.z=clamp(p.z,-7.82,7.44);
    p.y=clamp(p.y,floor(p.x,p.z)+.61,8.65);
  }
}
function clearDistance(origin,dir,maxDist){
  let dist=maxDist;
  for(const b of obstacles){
    const X=b.w+.17,Y=b.h+.17,Z=b.d+.17;
    const x=(origin.x-b.x)/X,y=(origin.y-b.y)/Y,z=(origin.z-b.z)/Z;
    const u=dir.x/X,v=dir.y/Y,w=dir.z/Z;
    const a=u*u+v*v+w*w,d=x*u+y*v+z*w;
    if(d>=0)continue;
    const disc=d*d-a*(x*x+y*y+z*z-1);
    if(disc>0)dist=min(dist,max(0,(-d-sqrt(disc))/a));
  }
  return dist;
}
const pressed=(...codes)=>codes.some(code=>keys.has(code))?1:0;
function pilot(dt){
  const turn=clamp(pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')+joystick.x,-1,1);
  const drive=clamp(pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')-joystick.y,-1,1);
  const lift=pressed('Space','KeyE','rise')-pressed('ShiftLeft','ShiftRight','KeyQ','dive');
  yaw+=turn*dt*1.86;
  heading+=Math.atan2(sin(yaw-heading),cos(yaw-heading))*(1-Math.exp(-dt*6));
  forward.set(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch));
  const target=forward.clone().multiplyScalar(drive*(drive>0?3.05:1.9));target.y+=lift*2.25;
  velocity.lerp(target,1-Math.exp(-dt*5.15));
  swimPos.addScaledVector(velocity,dt);keepInTank(swimPos);
  const speed=velocity.length();tailPhase+=dt*speed*2.9;
  player.material.uniforms.phase.value=tailPhase;
  player.position.copy(swimPos);player.position.y+=.046*sin(time*2.4);
  player.rotation.set(-turn*.2,PI/2-heading+.081*sin(time*2.8),pitch+.109*velocity.y+.032*cos(time*2.5),'YXZ');
  if(firstPerson){
    camera.position.copy(player.position);player.visible=false;
    camera.lookAt(camera.position.clone().add(forward));
  }else{
    const behind=forward.clone().negate();behind.y+=.32;behind.normalize();
    const clear=clearDistance(swimPos,behind,3.08);
    followDistance=min(clear,followDistance+dt*3.8);
    camera.position.copy(swimPos).addScaledVector(behind,followDistance);
    camera.position.y=max(camera.position.y,floor(camera.position.x,camera.position.z)+.26);
    player.visible=followDistance>1.03;
    const aim=swimPos.clone().addScaledVector(forward,2.47);aim.y+=.52;
    camera.lookAt(aim);
  }
  uniforms.gaze.value.set(.23*sin(yaw),pitch*.49+(swimPos.y-4.1)*.034);
}
function stickMove(e){
  const b=$('stick').getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
  const r=max(32,Math.hypot(dx,dy));
  joystick.x=dx/r;joystick.y=dy/r;
  $('knob').style.transform=`translate(${joystick.x*28}px,${joystick.y*28}px)`;
}
$('stick').onpointerdown=e=>{$('stick').setPointerCapture(e.pointerId);stickMove(e)};
$('stick').onpointermove=e=>{if($('stick').hasPointerCapture(e.pointerId))stickMove(e)};
$('stick').onlostpointercapture=()=>{joystick.x=joystick.y=0;$('knob').style.transform=''};
for(const name of ['rise','dive']){
  $(name).onpointerdown=e=>{$(name).setPointerCapture(e.pointerId);keys.add(name)};
  $(name).onlostpointercapture=()=>keys.delete(name);
}

const destinations=[[0,4.4,15,0,4.18,0],[-2.1,3.6,10.4,-4.72,2.93,1.1],
  [2.85,3.28,10.17,5.96,3.32,-2.12],[0,4.4,15,0,4.18,0]];
let panX=0,panY=0,zoom=1;
const camPos=vec(0,4.4,15),look=vec(0,4.18,0);
function moveCamera(dt){
  const [x,y,z,tx,ty,tz]=destinations[view],drift=view===3;
  const a=1-Math.exp(-dt*3.8);
  for(const [mode,id] of [[1,'sunset'],[2,'night']]){
    uniforms[id].value=mix(uniforms[id].value,lighting===mode?1:0,a);
  }
  if(roaming){pilot(dt);return;}
  camPos.lerp(vec(x+panX*.39+(drift?sin(time*.15)*3.77:0),y+panY*.26,z-(drift?2+cos(time*.19):0)),a);
  look.lerp(vec(tx+panX+(drift?sin(time*.15)*4:0),ty+panY+(drift?.98*sin(time*.21)-.47:0),tz),a);
  camera.position.copy(camPos);camera.lookAt(look);
  camera.zoom=mix(camera.zoom,zoom,a);camera.updateProjectionMatrix();
  uniforms.gaze.value.set((look.x-camPos.x)*.054,(look.y-camPos.y+.22)*.06);
}
function selectView(id){view=id;zoom=1;panX=panY=0;}
function closeMenus(){
  for(const id of ['light','view']){
    $(id+'s').hidden=true;$(id).setAttribute('aria-expanded','false');
  }
}
for(const id of ['light','view']){
  const menu=$(id+'s');
  $(id).onclick=()=>{
    const open=menu.hidden;closeMenus();menu.hidden=!open;$(id).setAttribute('aria-expanded',String(open));
  };
  Array.from(menu.children).forEach((button,i)=>button.onclick=()=>{
    menu.querySelector('.selected').classList.remove('selected');button.classList.add('selected');
    if(id==='view')selectView(i);else lighting=i;
    closeMenus();$(id).focus({preventScroll:true});
  });
}
function label(id,text){$(id).title=text;$(id).setAttribute('aria-label',text)}
function togglePause(){
  paused=!paused;label('pause',paused?'Play':'Pause');
  $('playIcon').setAttribute('d',paused?'M6 4 20 12 6 20z':'M6 5h4v14H6zM14 5h4v14h-4z');
}
$('feed').onclick=()=>feed();$('pause').onclick=togglePause;
$('bubbles').onclick=()=>{$('bubbles').setAttribute('aria-pressed',String(air.visible=!air.visible))};
$('help').onclick=()=>{releaseControls();$('guide').showModal()};
$('guide').onclick=e=>{if(e.target===$('guide'))$('guide').close()};
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{toggleImmersive();}
};
document.addEventListener('fullscreenchange',()=>{
  label('full',document.fullscreenElement?'Exit fullscreen':'Fullscreen');
  $('corners').setAttribute('d',document.fullscreenElement?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');
});
function toggleImmersive(){
  document.body.classList.toggle('immersive');
  label('full',document.body.classList.contains('immersive')?'Show controls':'Hide controls');
}
if(!document.fullscreenEnabled)label('full','Hide controls');

// Synthesized underwater ambience, started only by a direct user gesture.
let audio,volume,soundOn=false;
function bubbleSound(base){
  const t=audio.currentTime,osc=audio.createOscillator(),env=audio.createGain();
  osc.frequency.setValueAtTime(base,t);osc.frequency.exponentialRampToValueAtTime(base*1.65,t+.096);
  env.gain.setValueAtTime(.0001,t);env.gain.exponentialRampToValueAtTime(.037,t+.015);
  env.gain.exponentialRampToValueAtTime(.0001,t+.18);
  osc.connect(env).connect(volume);osc.start(t);osc.stop(t+.2);
}
function startAudio(){
  audio=new AudioContext();volume=audio.createGain();volume.gain.value=0;volume.connect(audio.destination);
  const source=audio.createBufferSource(),filter=audio.createBiquadFilter();
  const b=audio.createBuffer(1,audio.sampleRate*6,audio.sampleRate),data=b.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=rand(-1,1);
  source.buffer=b;source.loop=true;filter.type='lowpass';filter.frequency.value=265;filter.Q.value=1.37;
  source.connect(filter).connect(volume);source.start();
  const lfo=audio.createOscillator(),mod=audio.createGain();mod.gain.value=87;lfo.frequency.value=.12;
  lfo.connect(mod).connect(filter.frequency);lfo.start();
  setInterval(()=>{if(soundOn&&air.visible&&!paused&&rand()<.38)bubbleSound(rand(285,860))},356);
}
$('sound').onclick=()=>{
  if(!audio)startAudio();audio.resume();soundOn=!soundOn;
  volume.gain.setTargetAtTime(soundOn?.44:0,audio.currentTime,.16);
  $('waves').setAttribute('d',soundOn?'M16 9q3 3 0 6m3-9q6 6 0 12':'m17 10 5 5m0-5-5 5');
  label('sound',soundOn?'Mute':'Turn sound on');
};

const pointers=new Map();let moved=false,pinch=0,lastX,lastY;
function pan(dx,dy){panX=clamp(panX+dx,-5.5,5.5);panY=clamp(panY+dy,-2.9,2.12)}
function magnify(factor){zoom=clamp(zoom*factor,.86,2.45)}
function distance(){const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('footer')){
    moved=!$('views').hidden||!$('lights').hidden;closeMenus();
  }
},true);
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
  lastX=e.x;lastY=e.y;
  if(pointers.size===2){pinch=distance();moved=true;}
};
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,e);
  if(pointers.size===2&&!roaming){
    const d=distance();if(pinch>0)magnify(d/pinch);pinch=d;return;
  }
  const dx=e.x-lastX,dy=e.y-lastY;
  if(moved||Math.hypot(dx,dy)>4){
    moved=true;
    if(roaming){yaw+=dx*.006;pitch=clamp(pitch-dy*.005,-.96,.96);}
    else pan(-dx*14/innerHeight/zoom,dy*14/innerHeight/zoom);
    lastX=e.x;lastY=e.y;
  }
};
canvas.onpointerup=canvas.onpointercancel=e=>{
  if(!pointers.delete(e.pointerId))return;
  if(!roaming&&!moved&&e.type==='pointerup')feed(e.x,e.y);
  if(pointers.size){const [point]=pointers.values();lastX=point.x;lastY=point.y;}
};
canvas.onwheel=e=>{e.preventDefault();if(!roaming)magnify(Math.exp(-e.deltaY*.001))};
document.addEventListener('keyup',e=>keys.delete(e.code));
document.addEventListener('keydown',e=>{
  if($('guide').open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape'){
    closeMenus();if(document.body.classList.contains('immersive'))toggleImmersive();
    else if(roaming)setSwim(false);return;
  }
  if(roaming){
    if(e.code==='KeyC'&&!e.repeat)changePOV();
    if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
    keys.add(e.code);return;
  }
  if(e.key==='ArrowUp')pan(0,.34);if(e.key==='ArrowDown')pan(0,-.34);
  if(e.key==='ArrowLeft')pan(-.34,0);if(e.key==='ArrowRight')pan(.34,0);
  if(e.key==='+'||e.key==='=')magnify(1.1);if(e.key==='-')magnify(1/1.1);
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)togglePause();}
});

let quality=1,frameTime=0,samples=0,dirty=true;
function resize(){
  camera.aspect=uniforms.aspect.value=innerWidth/innerHeight;
  camera.updateProjectionMatrix();renderer.setPixelRatio(quality*min(devicePixelRatio,1.5,Math.sqrt(2400000/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight,false);uniforms.heightPx.value=canvas.height;
  dirty=true;
}
resize();addEventListener('resize',resize);
let last=performance.now();
const priorCamera=vec(),priorLook=vec();
function frame(now){
  const dt=clamp((now-last)*.001,0,.1);last=now;
  if(!paused&&dt>0&&!document.hidden){
    frameTime+=dt;
    if(++samples===50){
      const prev=quality;
      if(frameTime>2.1)quality=max(.65,quality-.15);
      if(frameTime<.95)quality=min(1,quality+.05);
      if(prev!==quality)resize();
      frameTime=samples=0;
    }
  }
  if(!paused){time+=dt;uniforms.time.value=time;swim(dt);}
  const oldZoom=camera.zoom,oldLight=uniforms.night.value-uniforms.sunset.value;
  moveCamera(dt);
  if(!paused||dirty||priorCamera.distanceTo(camPos)>.0001||priorLook.distanceTo(look)>.0001||
     abs(oldZoom-camera.zoom)>.00001||abs(oldLight-uniforms.night.value+uniforms.sunset.value)>.00001){
    renderer.render(scene,camera);priorCamera.copy(camPos);priorLook.copy(look);dirty=false;
  }
  requestAnimationFrame(frame);
}
document.addEventListener('click',()=>{dirty=true});
frame(last);
})();
