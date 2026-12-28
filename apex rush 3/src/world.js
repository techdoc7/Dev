import * as T from 'three';
import { PI,TAU,V } from './course.js';
import { Batch, mesh, box, seeded, canvasMap } from './geometry.js';

export const sunDirection = V(-.62,.54,-.64).normalize();

function sky(scene,tex,theme) {
  const m=mesh(scene,new T.SphereGeometry(1300,40,24),new T.ShaderMaterial({
    uniforms:{sky:{value:tex},sun:{value:V(-.44,.24,-1).normalize()},theme:{value:theme}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sky; uniform vec3 sun; uniform int theme; varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec2 uv=vec2(0.5+atan(d.x,-d.z)/6.2831853, .443+asin(d.y)*.616);
        vec3 c=texture2D(sky,uv).rgb;
        c=mix(c,vec3(.011,.051,.164),smoothstep(.57,1.,d.y));
        float dist=length(d-sun);
        c*=mix(vec3(1.),vec3(.36,.76,1.32),smoothstep(.06,.35,d.y));
        c+=vec3(1.,.84,.58)*(.026/(dist+.046)+.3*exp(-10.*dist)+.93*exp(-33.*dist)+2.*exp(-110.*dist));
        if(theme>0){
          c=texture2D(sky,vec2(uv.x+.08,.532+asin(d.y)/3.14159)).rgb;
          if(theme==1){
            c=mix(vec3(.87,.38,.22),c,smoothstep(0.,.058,d.y));
            c+=vec3(1.,.45,.15)*.025/(.01+length(d-normalize(vec3(.38,.054,-1.))));
          }else c=mix(vec3(.069,.027,.125),c*vec3(.08,.14,.4),smoothstep(0.,.32,d.y));
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  m.renderOrder=-10;
  return m;
}

function makeTerrain(scene,tex,course) {
  const rnd=seeded(950), positions=[], colors=[], indices=[],uv=[];
  const trees=new Batch();
  const path=[];
  for(let s=-25;s<course.finish+85;s+=11) path.push(course.sample(s));
  const safeHeight=(x,z)=>{
    let limit=100;
    for(const p of path) {
      const d=(x-p.x)**2+(z-p.z)**2;
      if(d<120**2)limit=Math.min(limit,p.y-24+Math.max(0,Math.sqrt(d)-26)*.83);
    }
    return limit;
  };
  function fir(x,y,z,h) {
    const color=new T.Color(0x183831).multiplyScalar(.52+rnd()*.64);
    for(let j=0;j<3;j++) {
      const r=h*(.19-.04*j);
      const b=y+h*(.16+j*.24);
      for(let i=0;i<4;i++) {
        const p=a=>V(x+Math.sin(a)*r,b,z+Math.cos(a)*r);
        const t=V(x,b+h*(.51-.07*j),z);
        trees.quad(p(i*PI/2),p((i+1)*PI/2),t,t,color);
      }
    }
  }
  function hill(cx,cz,h,rx,rz,size) {
    const start=positions.length/3;
    for(let j=0;j<=size;j++)for(let i=0;i<=size;i++) {
      const u=i/size*2-1,v=j/size*2-1;
      const x=cx+rx*u, z=cz+rz*v;
      const r=Math.sqrt(u*u+v*v);
      const n=Math.sin(13*u+Math.sin(v*7)*1.4)*Math.sin(v*9)+.39*Math.sin(42*u-18*v)+.44*Math.cos(44*v);
      const y=Math.min(safeHeight(x,z),-94+h*(1-r*.89)+n*5+rnd()*3.6);
      const c=new T.Color(y>17 ? 0xb9bcc1 : (n>0 ? 0x8a9382 : 0x687e67)).multiplyScalar(.92+rnd()*.36);
      if(!course.index && y>-72 && y<16 && n<.35 && rnd()<.46) fir(x,y-2,z,6+rnd()*11);
      positions.push(x,y,z); colors.push(c.r,c.g,c.b);uv.push((x+y*.34)/34,(z+y*.65)/34);
      if(i&&j) {
        const k=start+j*(size+1)+i,t=k-size-1;
        indices.push(k-1,k,t,t,t-1,k-1);
      }
    }
  }
  for(const args of [[-118,-57,122,93,116,39],[141,-51,129,96,122,48],[-82,-284,94,71,106,34],[125,-363,114,100,95,36],[-250,-259,95,92,144,43],[-420,-140,143,147,154,45],[347,-159,106,164,136,47],[452,-425,165,183,191,45],[-522,-420,162,153,195,45],[-187,-542,137,132,156,41],[210,-620,164,192,183,45],[-364,-700,172,162,188,42]])hill(...args);
  if(course.index===1)for(let i=0;i<16;i++)hill(rnd()*1450-1030,rnd()*1420-1190,60+rnd()*98,105,147,33);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  mesh(scene,g,new T.MeshLambertMaterial({vertexColors:true,map:tex.rock,color:0xeeeeee,emissive:0x071319}));
  if(!course.index)trees.build(scene,new T.MeshLambertMaterial(),false,false);
  const water=mesh(scene,new T.PlaneGeometry(4000,4000),new T.ShaderMaterial({
    uniforms:{noise:{value:tex.asphalt_normal},sunset:{value:course.index===1}},
    vertexShader:`varying vec3 pos;
      void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`varying vec3 pos;uniform sampler2D noise;uniform bool sunset;
      void main(){vec3 d=normalize(pos-cameraPosition);
        float f=pow(1.-abs(d.y),4.);
        vec2 uv=pos.xz*vec2(.004,.011);
        vec3 n=normalize(texture2D(noise,uv).xzy*2.-1.+vec3(0.,2.,0.));
        float spec=pow(max(dot(reflect(d,n),normalize(vec3(-.6,.38,-1.))),0.),120.);
        vec3 c=mix(vec3(.016,.236,.287),vec3(.392,.658,.8),f)+spec*.8+n.z*.35;
        c=mix(c,vec3(.302,.537,.651),smoothstep(380.,900.,distance(cameraPosition,pos)));
        if(sunset){
          c=mix(vec3(.108,.112,.21),vec3(.76,.341,.29),pow(f,.62))+n.z*.8;
          c+=vec3(1.,.42,.08)*pow(max(0.,dot(normalize(d.xz+n.xz),normalize(vec2(.38,-1.)))),85.)*1.4;
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-PI/2;water.position.y=-74;
}

function turbines(scene) {
  const rotors=[];
  const shell=new T.MeshPhongMaterial({color:0xf2f4f5,specular:0x646464,shininess:20});
  const blade=new Batch();
  for(let i=0;i<3;i++){
    const p=(x,y,z)=>V(x,y,z).applyAxisAngle(V(0,0,1),TAU*i/3);
    const pts=[[0,.44,0],[3,.64,0],[6,1.18,.16],[11,.9,.3],[21,.38,.53],[24,.14,.71]];
    for(let j=1;j<pts.length;j++){
      const [y,w,z]=pts[j-1], [h,r,d]=pts[j];
      blade.quad(p(-w,y,z),p(w*.49,y,z+.3),p(r*.49,h,d+.23),p(-r,h,d),j===5?0xff771e:0xf6f6f6);
    }
  }
  const source=new T.Group();
  blade.build(source,new T.MeshLambertMaterial(),false,false);
  mesh(source,new T.SphereGeometry(1.23,12,10),shell).scale.z=1.65;
  for(const [x,y,z,angle,scale] of [[-107,22,-172,.47,1.15],[-171,37,-372,1.05,1.2],[210,14,-375,-.51,1],[395,37,-259,-1.2,1.25],[-346,26,-40,1,1.5],[-351,45,-544,.4,1.56],[-197,38,-735,.45,1.5]]) {
    const mast=mesh(scene,new T.CylinderGeometry(.91*scale,1.95*scale,y+80,14),shell);mast.position.set(x,(y-80)/2,z);
    const head=new T.Group();scene.add(head);head.position.set(x,y,z);head.scale.setScalar(scale);head.rotation.y=angle;
    box(head,shell,2.3,2.2,5.6,0,0,-.8);
    const blades=source.clone();head.add(blades);blades.position.z=2.9;blades.rotation.z=angle*3+1;
    rotors.push(blades);
  }
  return rotors;
}

function balloons(scene) {
  const balloons=[];
  for(const [x,y,z,r,c] of [[-48,38,-207,7.4,'#ffbd00'],[-39,29,-256,4.5,'#f5f7f8'],[221,50,-327,10,'#ffbd00'],[-280,53,-450,9,'#ffd000'],[146,60,-705,12,'#ffa800']]){
    const group=new T.Group();scene.add(group);
    group.position.set(x,y,z);group.scale.setScalar(r);
    const map=canvasMap(512,512,ctx=>{
      ctx.fillStyle=c;ctx.fillRect(0,0,512,512);ctx.fillStyle='#202127';
      for(let i=0;i<8;i++)ctx.fillRect(i*64,0,32,512);
      ctx.fillRect(0,375,512,20);ctx.fillRect(0,404,512,8);
    });
    const profile=[[.11,-1.42],[.24,-1.17],[.59,-.72],[.82,-.39],[.96,-.08],[1,.18],[.96,.46],[.83,.7],[.61,.89],[.34,.99],[.08,1.02],[0,1.03]];
    const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64);
    const pos=g.attributes.position;
    for(let j=0;j<pos.count;j++){
      const s=1-.018*Math.cos(Math.floor(j/profile.length)*PI/2);
      pos.setXYZ(j,pos.getX(j)*s,pos.getY(j),pos.getZ(j)*s);
    }
    g.computeVertexNormals();
    mesh(group,g,new T.MeshPhongMaterial({map,specular:0x141414}));
    box(group,new T.MeshLambertMaterial({color:0x3d2a1c}),.22,.23,.23,0,-1.61,0);
    balloons.push({group,y});
  }
  return balloons;
}

function skyline(scene,course){
  const rnd=seeded(167);
  const facade=canvasMap(256,512,c=>{
    c.fillStyle='#11142a';c.fillRect(0,0,256,512);
    for(let y=0;y<64;y++)for(let x=0;x<16;x++){
      c.fillStyle=rnd()<.7?'#1f2943':rnd()<.33?'#ffca93':rnd()<.56?'#8994e6':'#68bdee';
      c.fillRect(x*16+2,y*8+1,12,5);
    }
  });
  facade.wrapS=facade.wrapT=T.RepeatWrapping;
  const windows=new Batch(),lights=new Batch(),caps=new Batch();
  const samples=[];
  for(let d=0;d<=course.finish+50;d+=12)samples.push(course.sample(d));
  for(let x=-880;x<1120;x+=54)for(let z=-1500;z<510;z+=54){
    const p=V(x+rnd()*12,0,z+rnd()*12);
    if(samples.some(a=>Math.hypot(p.x-a.x,p.z-a.z)<52))continue;
    const h=240*rnd()**2-50,w=8+rnd()*11;
    const tint=[0xb7baff,0xe1e6ff,0xe7a4bb,0x9d95eb,0x789bde][Math.floor(rnd()*5)];
    const color=rnd()<.5?0xff257a:0x2df1ff;
    const corner=(a,y)=>p.clone().add(V(Math.cos(a*PI/2+PI/4)*w*1.41,y,Math.sin(a*PI/2+PI/4)*w*1.41));
    for(let i=0;i<4;i++){
      windows.quad(corner(i,-110),corner(i+1,-110),corner(i+1,h),corner(i,h),tint,0,0,w/13,(h+110)/109);
      lights.quad(corner(i,h),corner(i+1,h),corner(i+1,h+.78),corner(i,h+.78),color);
      if(h>45 && i%2===0)lights.beam(corner(i,-65),corner(i,h),.45,.45,color);
    }
    caps.quad(corner(0,h),corner(1,h),corner(2,h),corner(3,h),0x171833);
    if(rnd()<.5){
      caps.beam(p.clone().setY(h),p.clone().setY(h+9),w*1.39,w*1.39,0x1b1a34);
      lights.beam(p.clone().setY(h+9),p.clone().setY(h+23),.41,.41,color);
    }
  }
  windows.build(scene,new T.MeshBasicMaterial({map:facade}),false,false);
  lights.build(scene,new T.MeshBasicMaterial(),false,false);
  caps.build(scene,new T.MeshBasicMaterial(),false,false);
  const base=mesh(scene,new T.PlaneGeometry(4300,4300),new T.MeshBasicMaterial({color:0x110b23}));
  base.rotation.x=-PI/2;base.position.y=-105;
}

export function makeWorld(scene,tex,course) {
  const sunset=course.index===1,night=course.index===2;
  const background=sky(scene,tex[course.venue.id],course.index);
  const env=tex.reflection;env.mapping=T.EquirectangularReflectionMapping;
  scene.environment=env;scene.environmentIntensity=1.03;
  scene.environmentIntensity=night?.62:sunset?.84:1.03;
  scene.fog=new T.FogExp2(night?0x241848:sunset?0xf9a27c:0xb6d6eb,night?.0037:.0027);
  scene.add(new T.HemisphereLight(night?0x7284ff:sunset?0xffc4b5:0xe0edff,night?0x7c3490:0xafb4c5,night?.93:1.76));
  const fill=new T.DirectionalLight(night?0x48bbff:sunset?0xff9183:0xfff8eb,1.09);fill.position.set(2,.95,3.3);scene.add(fill);
  if(night){
    const rim=new T.DirectionalLight(0xff378a,1.56);rim.position.set(-2,.45,1);scene.add(rim);
  }
  const sun=new T.DirectionalLight(night?0xbc7afc:sunset?0xff925b:0xffecd5,night?1.5:2.51);
  sun.castShadow=true;
  const size=navigator.maxTouchPoints?1024:1536;
  sun.shadow.mapSize.set(size,size);
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:25,bottom:-25,near:1,far:125});
  sun.shadow.normalBias=.018;sun.shadow.bias=-.00015;
  scene.add(sun,sun.target);
  if(night)skyline(scene,course);else makeTerrain(scene,tex,course);
  const blades=course.index?[]:turbines(scene),air=night?[]:balloons(scene);
  return function update(view,focus,dt,time) {
    background.position.copy(view.position);
    sun.position.copy(focus).addScaledVector(sunDirection,68);
    sun.target.position.copy(focus);
    for(const b of blades)b.rotation.z+=dt*.49;
    air.forEach(({group,y},i)=>group.position.y=y+Math.sin(time*.29+i*3)*1.4);
  };
}
