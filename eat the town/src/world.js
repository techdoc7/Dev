import * as T from 'three';
import { Model, TAU, clamp, random, prototypes } from './models.js';

const RADIUS = 61;
export const BOUNDARY = RADIUS - 1;
const ROAD = z => -3.6 - 2.45*Math.sin(z*.192+.79) - .047*z;
const RIVER = z => 6.85 + 2.4*Math.sin(z*.205-.28) - .034*z;
const bank = z => 2.1 + .2*Math.sin(z*.69);

export function paintTexture(w,h,draw) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace;
  return t;
}

function grassMap() {
  const r=random(284);
  const tex=paintTexture(1024,1024,ctx=>{
    ctx.fillStyle='#89d343'; ctx.fillRect(0,0,1024,1024);
    for(let i=0;i<3800;i++) {
      const x=r()*1024,y=r()*1024,s=r()*(i<500?59:9)+1;
      ctx.fillStyle=r()<.5?'#53ad4429':'#dafe612b';
      for(const ax of [x,x<512?x+1024:x-1024]) for(const ay of [y,y<512?y+1024:y-1024]) {
        ctx.beginPath();ctx.ellipse(ax,ay,s,s*.67,0,0,TAU);ctx.fill();
      }
    }
  });
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(7,7); tex.anisotropy=4;
  return tex;
}

export function softShadow() {
  return paintTexture(64,64,c=>{
    const g=c.createRadialGradient(32,32,4,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.47,'#ffffffaf');g.addColorStop(1,'#fff0');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
}

function makeIsland(root) {
  // A single shoreline mask lets the giant scoop out the ground along its path.
  const mask=paintTexture(512,512,()=>{});
  mask.colorSpace=T.NoColorSpace;
  mask.generateMipmaps=false;mask.minFilter=T.LinearFilter;
  const ink=mask.image.getContext('2d');
  const land=new T.CircleGeometry(RADIUS,144);
  const lawn=new T.Mesh(land,new T.MeshLambertMaterial({map:grassMap(),alphaMap:mask,alphaTest:.88}));
  const sand=new T.Mesh(land,new T.MeshLambertMaterial({color:0xffdd88,alphaMap:mask,alphaTest:.12}));
  lawn.rotation.x=sand.rotation.x=-Math.PI/2;
  sand.position.y=-.048;lawn.receiveShadow=sand.receiveShadow=true;
  const oceanMap=paintTexture(2048,2048,(ctx,w,h)=>{
    const rand=random(890);
    const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,947);
    g.addColorStop(0,'#1ad4e3');g.addColorStop(.35,'#1acbe5');g.addColorStop(.55,'#1394e5');g.addColorStop(1,'#246ac7');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    for(let i=0;i<4300;i++) {
      ctx.fillStyle=i%3?'#a7ffff36':'#ffffff6e';
      ctx.beginPath();ctx.ellipse(rand()*w,rand()*h,3+rand()*13,.7+rand()*1.4,0,0,TAU);ctx.fill();
    }
  });
  const water=new T.Mesh(new T.PlaneGeometry(380,380),new T.MeshLambertMaterial({map:oceanMap}));
  water.rotation.x=-Math.PI/2;water.position.y=-.17;water.receiveShadow=true;
  root.add(water,sand,lawn);
  let lastX,lastZ,lastR;
  function reset() {
    ink.fillStyle='black';ink.fillRect(0,0,512,512);
    ink.fillStyle='#aaa';ink.beginPath();ink.arc(256,256,256,0,TAU);ink.fill();
    ink.fillStyle='white';ink.beginPath();ink.arc(256,256,249,0,TAU);ink.fill();
    lastX=lastZ=lastR=0;mask.needsUpdate=true;
  }
  function erode(x,z,r) {
    if(r<9 || (Math.hypot(x-lastX,z-lastZ)<.13*r && Math.abs(r-lastR)<.2))return;
    lastX=x;lastZ=z;lastR=r;
    const units=256/RADIUS,px=x*units+256,py=z*units+256,rad=r*units*1.01;
    const g=ink.createRadialGradient(px,py,rad-6,px,py,rad);
    g.addColorStop(0,'black');g.addColorStop(1,'#fff');
    ink.globalCompositeOperation='darken';ink.fillStyle=g;
    ink.beginPath();ink.arc(px,py,rad,0,TAU);ink.fill();
    ink.globalCompositeOperation='source-over';mask.needsUpdate=true;
  }
  return {reset,erode};
}

// Roads and water are made of individually edible spans with matching edges.
function strip(water, z, span, r) {
  const path=water?RIVER:ROAD, m=new Model();
  function band(c, left, right, height, lo=-span/2, hi=span/2) {
    const points=(t,offset)=>[
      path(z+t)-path(z)+offset*(water?bank(z+t):1),height,t
    ];
    for(let a=lo;a<hi-.0001;a+=.5) {
      const b=Math.min(hi,a+.5);
      m.quad(c,points(a,left),points(b,left),points(b,right),points(a,right));
    }
  }
  if(water) {
    band(0xf5d389,-1.18,1.18,.013);
    band(0x93eeeb,-1,1,.024);
    band(0x33d9e5,-.94,.94,.029);
    band(0x18bdef,-.74,.74,.034);
    for(let i=0;i<14;i++) {
      const x=r()*1.82-.91, t=(r()-.5)*span;
      band(i%3 ? 0x7be8f5:0xf3ffff,x-.05,x+r()*.18,.042,t,t+r()*.09+.02);
    }
  } else {
    band(0xbfc4c9,-2.49,2.49,.012);
    band(0x596078,-2.02,2.02,.024);
    for(const s of [-1,1]) {
      band(0xfbf4ce,1.82*s-.041,1.82*s+.041,.032);
      band(0xf5eee2,2.09*s-.072,2.09*s+.072,.034);
    }
    band(0xffd43c,-.063,.063,.032,-.78,.78);
    if (z===-10.5 || z===19.5) {
      for(let x=-1.72;x<1.72;x+=.46) band(0xfffbee,x,x+.255,.043,-1.1,1.1);
    }
  }
  return m.finish();
}

export function makeWorld(scene) {
  const root=new T.Group(); scene.add(root);
  const r=random(4491), between=(a,b)=>a+r()*(b-a);
  const choice=arr=>arr[Math.floor(r()*arr.length)];
  const geometry=prototypes(), objects=[], batches={};
  const island=makeIsland(root);
  const surface=new T.MeshLambertMaterial({vertexColors:true});
  const clouds=new T.MeshLambertMaterial({color:0xe0f6ff,emissive:0x9baaca,fog:false});
  const clock={value:0};
  const flowing=new T.MeshLambertMaterial({vertexColors:true});
  flowing.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(position.y>.04){
        transformed.z+=.14*sin(clock*1.27+position.x*.35);
        transformed.x+=.086*cos(clock*1.85+position.z);
      }`);
  };
  const shadow=new T.MeshBasicMaterial({map:softShadow(),color:0x26194e,opacity:.43,transparent:true,depthWrite:false});

  // need is the minimum size in metres. Food value is added to the player's area.
  function place(key,x,z,s,yaw,need,radius,food,height,shade=radius*3,y=0) {
    const list=batches[key]??=[];
    const obj={key,x,z,s,yaw,need:need*s,radius:radius*s,food:food*s*s,height:height*s,
      shade:shade*s,y,eaten:false,stretch:1,baseX:x,baseZ:z,baseY:y,baseYaw:yaw};
    objects.push(obj);list.push(obj);return obj;
  }
  for(let j=-20;j<20;j++) {
    const z=j*3+1.5;
    for(const water of [false,true]) {
      const key=(water?'river':'road')+j;
      geometry[key]=strip(water,z,3,r);
      place(key,(water?RIVER:ROAD)(z),z,1,0,water?5.6:4.3,1.72,water?1.95:1.18,0,0);
    }
  }
  for(const z of [-34,-11.85,14,37]) place('bridge',RIVER(z),z,1,-.065,6.5,2.24,3.4,1.5,0);
  function auto(i,z,lane,s=1) {
    const obj=place('car'+i,ROAD(z)+lane,z,s,Math.atan((ROAD(z+.1)-ROAD(z-.1))*5)+(lane>0?Math.PI:0),1.85,.93,.85,1.37,2.8,.04);
    return obj;
  }
  auto(0,-1.68,-.92,1.07);auto(1,-12.3,.87,.91);auto(2,-17.85,-.92);auto(4,-24,.96);
  for(const z of [9,15,23,28,39,48,-30,-35,-42,-48]) auto(Math.floor(r()*5),z,r()>.5?-.92:.92);
  for(const z of [-52,-43,-34,-25,-16,-8.4,1.7,11,21,30,39,48]) {
    const side=(z===1.7||z===-8.4||r()<.52)?-1:1;
    place('lamp',ROAD(z)+side*2.34,z,1,-side*Math.PI/2,2.05,.23,.67,3.73,1);
  }
  const home=(key,x,z,a,s=1)=>place(key,x,z,s,a,5.1,2.04,3.6,4.6,7.6);
  const fence=(x,z,a=0)=>place('fence',x,z,1,a,1.65,.68,.35,.98,1.8);
  const tree=(key,x,z,s=1)=>place(key,x,z,s,r()*TAU,2.72,.69,1.24,4.5,3.75);
  const bush=(x,z,s=1)=>place(choice(['bush','berries']),x,z,s,r()*TAU,.93,.49,.24,1,1.95);
  const small=(key,x,z,s=1)=>place(key,x,z,s,r()*TAU,.61,.22,.096,.52,.85);

  home('cottage',-9.21,-6.91,.46,1.04);home('blue',-7.89,-14.8,.55,.98);
  home('orange',10.1,-7.76,-.65,1.01);home('pink',13.7,-15,-.5,.95);
  home('cottage',-6.9,-21.5,.2,.81);
  for(const [x,z,a] of [[-8.9,-2.83,.38],[-6.7,-3.72,.38],[-5.89,-5.84,1.23],[8.36,-3.1,-.34],[10.62,-2.27,-.34],[8,-5.08,1.67],[-5.21,-12.88,1.44],[-5.55,-15.22,1.44]]) fence(x,z,a);
  for(const entry of [ ['oak',-6.4,-8.75,1.02],['maple',-9.05,-1.28,1.18],['oak',-11.6,-3,1.25],
    ['oak',9.71,-3.57,1.14],['maple',9.9,-10.7,1.03],['pine',8.2,-10.4,.72],['oak',-4.48,-12.6,.82],
    ['pine',-3.72,-15.7,.93],['maple',2.87,-14.78,1.13],['pine',4.9,-16,1.12],['spruce',10.4,-16.2,1.4],
    ['oak',-11.86,-11,1.3],['spruce',-4.6,-18.6,1.17],['pine',-8,-18,.83],['oak',2.84,-22,.87],
    ['pine',9.2,1.64,1.32],['gold',-12.3,-15.4,1.05],['oak',-9.6,3.5,1.06]]) tree(...entry);
  for(const entry of [[-5.97,-5.98],[-6.65,-3.11,1.35],[-8,-2.37],[-4.95,-8.83,.93],[2.37,-9.51,.97],
    [2.27,-6.94,.68],[7.43,-5.08,1.34],[8.78,-2.26,.94],[5.13,2.73,1.24],[-5.19,3.86,1.35],[-1.56,-2.21,.6]]) bush(...entry);
  for (const [key,x,z,s] of [['mushroom',-2.27,.57,1.18],['mushroom',-2.71,.36,.74],['apple',1.91,-.93,1.03],
    ['mushroom',2.53,1.48,1.19],['apple',-1.78,-.86,.89],['stone',1.52,-3.65,.66],['stone',-3.23,1.54,.75],
    ['apple',-1.86,2.53,1.1],['mushroom',.55,-4.4,1.16],['mushroom',.29,-4.37,.67],['stone',3.45,.6,.57]]) small(key,x,z,s);
  for(const z of [-4.6,-3.68,-3.01]) place('duck',RIVER(z)+r()*.7-.35,z,z===-4.6?1.31:.83,-2.45,.55,.29,.12,.5,.81,.04);

  // Build the neighborhoods and a downtown district, leaving the starting lawn open.
  for(let row=0;row<12;row++) for(let col=0;col<14;col++) {
    const x=-46.5+col*7.15+between(-.68,.68),z=-44.5+row*8.11+between(-.54,.54);
    if(Math.hypot(x,z)>51 || Math.abs(x-ROAD(z))<5.25 || Math.abs(x-RIVER(z))<5.1 ||
        (z>-25&&z<6&&x>-16&&x<18)) continue;
    if(z<-29 || (x>26&&z<15) || (x<-30&&z>10)) {
      const style=Math.floor(r()*6),s=between(.59,.85);
      place('tower'+style,x,z,s,0,8.65,1.91,8.45,[9,12,7,16,10,6][style],6.2);
    } else if(r()<.77) {
      home(choice(['cottage','blue','pink','orange']),x,z,between(-.67,.67),between(.85,1.12));
      if(r()<.57) fence(x-1,z+2.8);
    }
  }
  for (const [x,z,s,i] of [[-4.5,-40,.67,3],[.44,-33,.76,2],[3.77,-39,.84,1],[-9,-32,.71,4],[12,-38,.87,0]])
    place('tower'+i,x,z,s,0,8.65,1.91,8.45,[9,12,7,16,10,6][i],6.2);
  const occupied=(x,z,b)=>objects.some(o=>o.height>1 && (o.x-x)**2+(o.z-z)**2<(o.radius+b)**2);
  for(let i=0;i<540;i++) {
    const x=between(-56,56),z=between(-56,56);
    if(Math.hypot(x,z)>56 || (z>-22&&z<6&&Math.abs(x)<12) ||
      Math.abs(x-ROAD(z))<2.95 || Math.abs(x-RIVER(z))<2.78 || occupied(x,z,1.51)) continue;
    tree(choice(['pine','spruce','oak','maple','pine','oak','gold']),x,z,between(.67,1.43));
  }
  for(let i=0;i<350;i++) {
    const x=between(-49,49),z=between(-49,49);
    if(Math.hypot(x,z)>50 || (z>-10&&z<5&&Math.abs(x)<9) ||
        Math.abs(x-ROAD(z))<2.78 || Math.abs(x-RIVER(z))<2.4 || occupied(x,z,.42)) continue;
    if(r()<.36) bush(x,z,between(.57,1.27));
    else small(choice(['apple','mushroom','stone']),x,z,between(.74,1.42));
  }
  for(let z=-56;z<56;z+=between(.83,1.86)) {
    const side=r()<.5?-1:1,x=RIVER(z)+side*bank(z);
    if(Math.abs(z+11.85)<1.4) continue;
    if(r()<.59) {
      small('stone',x,z,between(.5,1.31));small('stone',x-side*.25,z+.36,between(.4,.71));
    } else small('reeds',x,z,between(.75,1.2));
  }
  for(let i=0;i<1600;i++) {
    const range=i<470?11:49;
    const x=between(-range,range),z=between(-range,range);
    if(Math.hypot(x,z)>51 || Math.hypot(x,z)<1.45 || Math.abs(x-ROAD(z))<2.67 || Math.abs(x-RIVER(z))<bank(z)*1.23) continue;
    const flower=r()<.22;
    const key=flower?choice(['buttercup','daisy','daisy','pinkFlower']):'grass';
    for(let k=0;k<(flower?3:1);k++) {
      place(key,x+k*.23,z+between(-.18,.18),between(.48,1.08),between(-.6,.6),.34,.095,flower?.025:.008,.29,flower?.38:0);
    }
  }
  for(let i=0;i<32;i++) {
    const a=TAU*i/32, x=Math.sin(a),z=Math.cos(a);
    place('hill',x*56,z*56,between(.98,1.65),a,10.2,5,13,7,0);
    const size=between(.68,1.14)*(Math.abs(x)<.27?.69:1);
    place('mountain',x*64,z*64,size,a,15,7,25,15,0);
  }
  for(let i=0;i<24;i++) {
    const a=TAU*(i+r()*.45)/24;
    const x=Math.sin(a)*52,z=Math.cos(a)*52;
    place('cloud',x,z,between(.93,1.93),a,7.4,3,7,2.6,0,between(9.5,15)-(z<0&&x>17&&x<27?5.6:0));
  }
  for(const [x,z,y,s] of [[14.01,-27,8.48,.85],[-26,-19,8.2,1.16],[12,29,9,1.13]])
    place('balloon',x,z,s,.3,9,2.2,11,4,0,y);

  const groups=[];
  for(const [key,list] of Object.entries(batches)) {
    const mesh=new T.InstancedMesh(geometry[key],key==='cloud'?clouds:key.startsWith('river')?flowing:surface,list.length);
    mesh.castShadow=list[0].height>.32 && !['hill','mountain','balloon','cloud'].includes(key);
    mesh.receiveShadow=key!=='cloud';
    mesh.frustumCulled=false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);groups.push({mesh,list});
  }
  const blobs=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shadow,objects.length);
  blobs.frustumCulled=false;blobs.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(blobs);
  const dummy=new T.Object3D(), point=new T.Vector3(), frustum=new T.Frustum(), projection=new T.Matrix4();
  function render(time, camera, player, radius) {
    const {x,z}=player;
    island.erode(x,z,radius);clock.value=time;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let shadows=0;
    for(const {mesh,list} of groups) {
      let count=0;
      for(const o of list) {
        if(o.eaten) continue;
        const dx=o.x-x,dz=o.z-z, dist2=dx*dx+dz*dz;
        if(o.height<.59 && o.height>0 && dist2>520) continue;
        if(o.height<1.9 && o.height>0 && dist2>1900) continue;
        point.set(o.x,o.y+o.height*.5,o.z);
        const bound=o.height?Math.max(o.height,2*o.radius):4.3;
        if(frustum.planes.some(p=>p.distanceToPoint(point)<-bound)) continue;
        let s=o.s*o.stretch;
        // Fold tall props down when they would hide the player from the camera.
        const ahead=dz/(camera.position.z-z);
        if(o.height>radius*.75 && ahead>0 && ahead<1.07 && !o.swallow && o.y<radius*1.3) {
          const side=clamp((Math.abs(dx)-o.radius*.6-radius*.5)/(radius*.9));
          const clear=clamp((radius*.55+ahead*(camera.position.y-radius)-o.height)/radius);
          s*=.1+.9*Math.max(side,clear,clamp(1-dz/(radius*.88)));
        }
        let y=o.y;
        if(o.key==='balloon') y+=.27*Math.sin(time*1.4+o.z);
        if(o.key==='duck') y+=.026*Math.sin(time*4.25+o.z);
        dummy.position.set(o.x,y,o.z);dummy.rotation.set(0,o.yaw,0);dummy.scale.setScalar(s);
        dummy.updateMatrix();mesh.setMatrixAt(count++,dummy.matrix);
        if(o.shade && dist2<1350 && !o.swallow) {
          dummy.position.y=Math.min(.065,o.y+.016);dummy.scale.setScalar(o.shade*s/o.s);
          dummy.updateMatrix();blobs.setMatrixAt(shadows++,dummy.matrix);
        }
      }
      mesh.count=count;mesh.visible=count>0;if(count) mesh.instanceMatrix.needsUpdate=true;
    }
    blobs.count=shadows;blobs.instanceMatrix.needsUpdate=true;
  }
  function reset() {
    island.reset();
    for(const o of objects) Object.assign(o,{x:o.baseX,z:o.baseZ,y:o.baseY,yaw:o.baseYaw,eaten:false,swallow:0,stretch:1});
    root.visible=true;
  }
  return {root,objects,render,reset};
}
