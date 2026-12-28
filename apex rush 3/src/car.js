import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/loaders/DRACOLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { PI,V } from './course.js';
import { box,mesh,canvasMap,Batch } from './geometry.js';

// The three ratings adjust speed, acceleration and lateral grip in race.js.
export const fleet=[
  {brand:'Lamborghini',name:'Aventador SVJ',file:'lamborghini-aventador-svj',color:0xffb400,paint:['CARROSSERIE','Material.004'],stats:[93,90,83]},
  {brand:'BMW',name:'M4 Competition',file:'bmw-competition',color:0x17addb,paint:['Meshesbody151Mtl','Mesheszx1Mtl'],stats:[80,85,97]},
  {brand:'Bugatti',name:'Chiron Profilée',file:'bugatti-chiron',color:0x296afa,paint:['Meshpart128Mtl','Meshpart70Mtl'],stats:[100,95,74]},
  {brand:'Porsche',name:'911 Carrera 4S',file:'porsche-911-c4s',color:0xeeeeee,paint:[],stats:[85,88,99]},
  {brand:'Nissan',name:'Skyline GT-R',file:'nissan-gt-r',color:0x294ae2,paint:['Material.001'],stats:[82,96,95]},
  {brand:'Ferrari',name:'458 Italia',file:'car',color:0xffb400,stats:[89,93,91]},
  {brand:'McLaren',name:'P1 GTR',file:'mclaren-p1-gtr',color:0xff5000,paint:['main_body'],stats:[97,98,80]}
];

export async function loadCar(manager,spec) {
  if(spec.file!=='car'){
    const {scene}=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(`assets/${spec.file}.glb`);
    const model=new T.Group();model.add(scene);
    scene.rotation.y+=spec.brand==='Bugatti'?-PI/2:PI;
    scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(scene,true),center=bounds.getCenter(V());
    model.scale.setScalar(4.62/bounds.getSize(V()).z);
    scene.position.sub(V(center.x,bounds.min.y,center.z));
    return model;
  }
  const draco=new DRACOLoader(manager).setDecoderPath('vendor/libs/draco/gltf/').setWorkerLimit(2);
  const loader=new GLTFLoader(manager).setDRACOLoader(draco);
  const gltf=await loader.loadAsync('assets/car.glb');
  draco.dispose();
  return gltf.scene.children[0];
}

function plateMaterial() {
  const map=canvasMap(512,140,(c,w,h)=>{
    c.fillStyle='#090a0c';c.fillRect(0,0,w,h);
    c.lineWidth=5;c.strokeStyle='#9d9d9d';c.strokeRect(6,6,w-12,h-12);
    c.font='italic 900 91px Barlow';c.textAlign='center';c.fillStyle='#ffffff';
    c.fillText('APEX',w*.31,102,197);c.fillStyle='#ffcf00';c.fillText('RUSH',w*.704,102,202);
    for(const k of [20,w-20]) {c.fillStyle='#dadada';c.beginPath();c.arc(k,h/2,4,0,2*PI);c.fill();}
  });
  return new T.MeshBasicMaterial({map});
}

function tuneFerrari(model) {
  const carbon=new T.MeshStandardMaterial({color:0x14171c,metalness:.45,roughness:.31});
  const paint=new T.MeshPhysicalMaterial({color:0xffb400,metalness:.24,roughness:.21,clearcoat:1,clearcoatRoughness:.065,envMapIntensity:1.58});
  // Longitudinal stripes in the original body mesh's local space.
  paint.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 pCar;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npCar=position;');
    shader.fragmentShader='varying vec3 pCar;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float x=abs(pCar.y);float a=max(fwidth(x),.0001);
      float s=smoothstep(.018-a,.018+a,x)*(1.-smoothstep(.153-a,.153+a,x));
      s+=smoothstep(.174-a,.174+a,x)*(1.-smoothstep(.188-a,.188+a,x));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.009,.012,.016),clamp(s,0.,1.)*smoothstep(.26,.27,pCar.z));`);
  };
  const glass=new T.MeshPhysicalMaterial({color:0x080f17,metalness:.38,roughness:.068,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.12});
  const lightGlass=new T.MeshPhysicalMaterial({color:0xa40007,emissive:0x85000a,transparent:true,opacity:.66,roughness:.19,metalness:.24,clearcoat:1});
  model.traverse(m=>{
    if(!m.isMesh)return;
    m.castShadow=['body','glass','tire'].includes(m.name);m.receiveShadow=true;
    if(/^(steering|interior_light|leather|carpet|trim|carbon_fibre_trim)/.test(m.name))m.visible=false;
    if(m.name==='body')m.material=paint;
    if(m.name==='glass')m.material=glass;
    if(m.name==='lights_red')m.material=lightGlass;
    if(m.name==='trim'||m.name.startsWith('rim_')||m.name==='plastic_gray'||m.name==='carbon_fibre_trim')m.material=carbon;
    if(m.name==='interior_light')m.material.color.set(0x212325);
    if(m.name==='chrome'){m.material.metalness=.93;m.material.roughness=.15;}
    if(m.name==='metal'){m.material.metalness=.8;m.material.roughness=.32;}
  });
  const wheels=['fl','fr','rl','rr'].map(n=>model.getObjectByName('wheel_'+n));
  const aero=new T.Group(); model.add(aero);
  const edge=new T.MeshStandardMaterial({color:0x353943,metalness:.62,roughness:.29});
  const yellow=new T.MeshStandardMaterial({color:0xffbd00,roughness:.36,metalness:.18});
  const roof=new Batch(),pane=new Batch();
  const crown=(x,z,h,w)=>V(x*w,h-.072*x*x,z);
  const profile=[[-.223,1.233,.537],[-.08,1.252,.564],[.28,1.258,.59],[.5,1.243,.615],[.6,1.223,.622],[.72,1.195,.629],[.97,1.116,.649],[1.25,1.025,.674],[1.37,.975,.68]];
  for(let i=1;i<profile.length;i++)for(let j=-10;j<10;j++){
    const target=(i<5||Math.abs(j+.5)>8)?roof:pane;
    const point=(k,n)=>crown(k/10,...profile[n]);
    target.quad(point(j,i),point(j+1,i),point(j+1,i-1),point(j,i-1));
    if(j===-10||j===9){
      const k=j<0?-10:10;
      const bottom=n=>V(Math.sign(k)*.722,.882,profile[n][0]);
      pane.quad(point(k,i),point(k,i-1),bottom(i-1),bottom(i));
    }
  }
  roof.build(aero,carbon.clone());pane.build(aero,glass.clone());
  for(let i=0;i<4;i++)box(aero,carbon,1.046,.024,.058,0,1.16-.046*i,.85+.139*i).rotation.x=.28;
  for(const k of [-1,1]) {
    box(aero,carbon,.044,.287,.117,k*.537,1.073,1.916).rotation.x=.32;
    box(aero,edge,.055,.042,.204,k*.537,.959,1.87);
    box(aero,carbon,.026,.152,.358,k*1.009,1.218,1.978).rotation.x=-.17;
    box(aero,yellow,.031,.015,.32,k*1.009,1.28,1.977).rotation.x=-.17;
  }
  box(aero,carbon,2.02,.046,.233,0,1.224,1.972).rotation.x=-.17;
  box(aero,edge,2,.021,.034,0,1.257,2.085).rotation.x=-.16;
  box(aero,carbon,.543,.162,.033,0,.552,2.268);
  const plate=mesh(aero,new T.PlaneGeometry(.526,.144),plateMaterial());
  plate.position.set(0,.55,2.286);
  aero.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  const glowing=new T.MeshBasicMaterial({color:0xff1517});
  const bloom=canvasMap(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.32,'rgba(255,255,255,.48)');g.addColorStop(.6,'rgba(255,255,255,.12)');g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const glow=new T.SpriteMaterial({color:0xff0000,map:bloom,blending:T.AdditiveBlending,opacity:.55,depthWrite:false});
  for(const k of [-1,1]) {
    const ring=mesh(model,new T.TorusGeometry(.066,.013,8,48),glowing);
    ring.position.set(.768*k,.876,2.05);
    const halo=new T.Sprite(glow);model.add(halo);halo.position.copy(ring.position);halo.position.z+=.03;
    halo.scale.set(.59,.51,1);
  }
  return (braking,velocity,dt)=>{
    wheels.forEach(m=>m.rotation.x-=velocity*dt/.351);
    glow.opacity=braking ? .94 : .49;
    glowing.color.set(braking ? 0xff7d64 : 0xff2126);
    lightGlass.emissive.set(braking ? 0xf8080a : 0x690005);
  };
}

function tuneModel(model,spec){
  const paint=new T.MeshPhysicalMaterial({color:spec.color,metalness:.26,roughness:.26,clearcoat:.88,clearcoatRoughness:.085,envMapIntensity:1.28});
  const glass=new T.MeshPhysicalMaterial({color:0x060b14,metalness:.64,roughness:.075,clearcoat:1,envMapIntensity:.9});
  const brakeLights=new Set();
  model.traverse(m=>{
    if(!m.isMesh)return;
    const mat=m.material,n=mat.name;
    if(spec.paint.includes(n))m.material=paint;
    if(['GLASS','windshieldwindows','Mesheswindows1Mtl','Material.006','Meshpart168Mtl'].includes(n)&&!(spec.brand==='Lamborghini'&&n==='Material.006'))m.material=glass;
    if(n==='Mesheslivery1Mtl'||n==='Meshespillars1Mtl')m.material=paint;
    if(n==='Meshesm8rim0011Mtl'){mat.color.set(0x191b1f);mat.roughness=.82;}
    if(n==='Meshesm8rim1Mtl'){mat.color.set(0x888b90);mat.roughness=.24;mat.metalness=.85;}
    if(n==='WheelTireBump')mat.color.set(0x25262a);
    if(n==='LightEmissiveWhite')m.material=new T.MeshBasicMaterial({color:0xf1ffff,side:T.DoubleSide});
    if(n==='GlassLights'){mat.transparent=true;mat.opacity=.18;mat.depthWrite=false;}
    if(n==='CARBONE'){mat.metalness=.23;mat.color.set(0x45474a);mat.roughness=.38;}
    if(mat.transmission)mat.transmission=0;
    if(/GlassRedLights|Meshesredlight1Mtl|Meshpart182Mtl|tail_light_light/.test(n))brakeLights.add(mat);
    m.castShadow=m.material===paint||m.material===glass||/body|tire|porsche|paint|Meshpart71Mtl/i.test(n);
    m.receiveShadow=true;
  });
  return braking=>{for(const mat of brakeLights){mat.emissive.set(braking?0xff4030:0xff0800);mat.emissiveIntensity=braking?2.7:1.4;}};
}

function runningLights(rig){
  const led=new T.MeshBasicMaterial({color:0xf3ffff});
  const fog=canvasMap(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fbffff');g.addColorStop(.17,'#eefaff8c');g.addColorStop(.55,'#b3e7ff23');g.addColorStop(1,'#76beff00');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const glare=new T.SpriteMaterial({color:0xa7dcff,map:fog,blending:T.AdditiveBlending,depthWrite:false,opacity:.86});
  for(const s of [-1,1]){
    const elbow=V(.62*s,.497,-1.953);
    for(const p of [V(.535*s,.514,-1.929),V(.722*s,.552,-1.792),V(.604*s,.464,-1.985)]){
      const strip=mesh(rig,new T.CylinderGeometry(.0068,.0093,p.distanceTo(elbow),8),led);
      strip.position.lerpVectors(p,elbow,.5);
      strip.quaternion.setFromUnitVectors(V(0,1,0),p.sub(elbow).normalize());
    }
    const light=new T.Sprite(glare);rig.add(light);light.position.set(.605*s,.514,-1.966);light.scale.set(.39,.29,1);
  }
}

export function setupCar(scene,model,tex,spec) {
  const rig=new T.Group(); scene.add(rig); rig.add(model);
  if(spec.brand==='Lamborghini')runningLights(rig);
  const updateDetails=spec.file==='car'?tuneFerrari(model):tuneModel(model,spec);
  const bloom=canvasMap(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'white');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const jet=new T.Group();rig.add(jet);
  const flame=new T.MeshBasicMaterial({color:0x5dcaff,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false});
  const exhaust=new T.SpriteMaterial({map:bloom,color:0x339aff,depthWrite:false,blending:T.AdditiveBlending});
  for(let k=-1;k<=1;k++){
    const m=mesh(jet,new T.ConeGeometry(.066,1,12),flame);m.rotation.x=PI/2;m.position.set(k*.132,0,.5);
    const sprite=new T.Sprite(exhaust);jet.add(sprite);sprite.position.set(k*.132,.08,.27);sprite.scale.setScalar(.78);
  }
  jet.position.set(0,.407,2.255);jet.visible=false;
  const contact=mesh(scene,new T.PlaneGeometry(2.78,5.42),new T.MeshBasicMaterial({map:tex.car_ao,transparent:true,blending:T.MultiplyBlending,depthWrite:false,premultipliedAlpha:true}));
  contact.renderOrder=3;
  return {rig,model,contact,spec,update(f,car,dt,time) {
    const {x,airHeight,roll,pitch,slide,velocity,boosting,braking}=car;
    rig.position.copy(f.at(x,airHeight+.03));
    rig.quaternion.copy(f.quaternion());
    rig.rotateY(-slide);rig.rotateX(pitch);rig.translateY(.53);rig.rotateZ(roll);rig.translateY(-.53);
    contact.position.copy(f.at(x,.045));contact.quaternion.copy(f.quaternion());contact.rotateY(-slide);contact.rotateX(-PI/2);
    contact.visible=airHeight<.7;
    updateDetails(braking,velocity,dt);
    jet.visible=boosting;jet.scale.z=1+.3*Math.sin(49*time)+.15*Math.sin(65*time);
  }};
}
