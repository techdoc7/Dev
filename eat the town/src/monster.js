import * as T from 'three';
import { TAU, clamp } from './models.js';
import { paintTexture, softShadow } from './world.js';

function glossy(color,shine=0x281c38) {
  return new T.MeshPhongMaterial({color,specular:shine,shininess:26});
}
function part(parent,geometry,material,x=0,y=0,z=0) {
  const mesh=new T.Mesh(geometry,material);
  mesh.castShadow=true;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
const sphere=new T.SphereGeometry(1,48,36);
function oval(parent,mat,pos,size) {
  const m=part(parent,sphere,mat,...pos);m.scale.set(...size);return m;
}

// Draw the face over a spherical patch so it wraps around the cheeks as the head turns.
function expression(blinking,bite) {
  return paintTexture(768,768,c=>{
    const ellipse=(x,y,w,h,style)=>{
      c.fillStyle=style;c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill();
    };
    for(const s of [-1,1]) {
      const x=384+s*154;
      if(blinking) {
        c.strokeStyle='#231137';c.lineWidth=19;c.lineCap='round';
        c.beginPath();c.moveTo(x-40,334);c.quadraticCurveTo(x,305,x+40,334);c.stroke();
      } else {
        ellipse(x,312,54,75,'#de95ff');
        ellipse(x,306,55,74,'#241033');
        ellipse(x,309,45,62,'#170e2b');
        ellipse(x+4,350,29,12,'#493457');
        ellipse(x-14,278,19,23,'white');ellipse(x+14,317,8,9,'#dccfff');
      }
      ellipse(384+s*224,409,54,26,'#f875c4');
      ellipse(378+s*225,402,31,12,'#ff9fda');
    }
    c.save();c.translate(384,439);
    const opening=1+bite*.35;
    c.scale(1,opening);
    c.beginPath();c.moveTo(-144,-21);
    c.bezierCurveTo(-148,-57,-77,-27,0,-27);c.bezierCurveTo(77,-27,148,-57,144,-21);
    c.bezierCurveTo(132,77,86,151,0,151);c.bezierCurveTo(-86,151,-132,77,-144,-21);
    c.closePath();c.strokeStyle='#602382';c.lineWidth=12;c.stroke();c.fillStyle='#240e2f';c.fill();c.clip();
    ellipse(0,117,107,70,'#68213f');ellipse(12,152,99,66,'#ff5686');ellipse(-13,110,38,12,'#ff8aa2');
    for(const s of [-1,1]) {
      c.beginPath();c.moveTo(s*118,-40);c.lineTo(s*54,-37);c.lineTo(s*79,17);
      c.quadraticCurveTo(s*87,33,s*96,15);c.closePath();c.fillStyle='#fffdf1';c.fill();
    }
    c.restore();
  });
}

function faceGeometry() {
  const g=new T.PlaneGeometry(2,2,48,48),pos=g.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const a=pos.getX(i)*1.1,b=pos.getY(i)*1.09;
    pos.setXYZ(i,Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
  }
  g.computeVertexNormals();return g;
}

function horn(side) {
  const points=[[.48,.52,.225],[.573,.733,.201],[.635,.877,.151],[.664,1.024,.097],[.65,1.136,.049],[.635,1.152,.004]];
  const p=[],idx=[],colors=[];
  for(let i=0;i<points.length;i++) {
    const [x,y,r]=points[i],c=new T.Color([0x6519b9,0x8434ef,0xaf55ff,0xd993ff,0xf4c4ff,0xffdefe][i]);
    for(let j=0;j<24;j++) {
      const t=TAU*j/24;
      p.push(side*x+r*Math.cos(t),y-side*.25*r*Math.cos(t),r*Math.sin(t));colors.push(c.r,c.g,c.b);
      const a=i*24+j,b=i*24+(j+1)%24;
      if(i>0) idx.push(a,b,a-24,b,b-24,a-24);
    }
  }
  const g=new T.BufferGeometry();g.setIndex(idx);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
}

// A concave silver bowl. The painted reflections keep the rim readable against sky and grass.
function makeSpoon(parent) {
  const handle=new T.Group();parent.add(handle);
  const metal=glossy(0xb2c8e3,0xffffff),gold=glossy(0xffaa13,0xffe998);
  part(handle,new T.CylinderGeometry(.047,.067,.91,24),metal,0,.494,0);
  oval(handle,gold,[0,.016,0],[.094,.481,.094]);
  part(handle,new T.CylinderGeometry(.073,.075,.061,24),metal,0,.396,0);
  const dish=new T.Group();dish.position.y=1.168;handle.add(dish);
  oval(dish,metal,[0,0,-.047],[.348,.46,.132]);
  const g=new T.CircleGeometry(1,72,0,TAU);
  const bowlTexture=paintTexture(256,256,c=>{
    const metal=c.createLinearGradient(49,44,185,223);
    for(const [stop,shade] of [[0,'#eefcff'],[.15,'#a4bacf'],[.34,'#697f9e'],[.53,'#96b3db'],[.8,'#efffff'],[1,'#91aacf']]) metal.addColorStop(stop,shade);
    c.fillStyle=metal;c.fillRect(0,0,256,256);
    c.beginPath();c.ellipse(128,128,102,108,-.25,3.73,5.44);c.strokeStyle='#ffffffcd';c.lineWidth=14;c.lineCap='round';c.stroke();
    c.beginPath();c.ellipse(128,128,92,87,0,.19,1.29);c.strokeStyle='#fff';c.lineWidth=8;c.stroke();
  });
  const inner=part(dish,g,new T.MeshBasicMaterial({map:bowlTexture}),0,0,.087);inner.scale.set(.325,.439,1);
  const edge=part(dish,new T.TorusGeometry(1,.066,12,64),new T.MeshBasicMaterial({color:0xf9ffff}),0,0,.09);
  edge.scale.set(.336,.445,.336);
  const shine=part(dish,new T.PlaneGeometry(.39,.39),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:starTexture()}),.213,.359,.14);
  shine.castShadow=false;
  return {handle,dish,shine};
}

export function starTexture() {
  return paintTexture(128,128,c=>{
    c.fillStyle='#fff';c.beginPath();c.moveTo(64,0);
    c.quadraticCurveTo(71,57,128,64);c.quadraticCurveTo(71,71,64,128);
    c.quadraticCurveTo(57,71,0,64);c.quadraticCurveTo(57,57,64,0);c.fill();
  });
}

export function makeMonster(scene) {
  const root=new T.Group(), body=new T.Group(), head=new T.Group();
  scene.add(root);root.add(body);body.add(head);
  const skin=glossy(0x9a39ef,0x422150),feetMat=glossy(0x7523c7);
  const g=sphere.clone(),colors=[];
  for(let i=0;i<g.attributes.position.count;i++) {
    const y=g.attributes.position.getY(i);
    const c=new T.Color(0x6115cf).lerp(new T.Color(0xbe55ff),clamp(.3+.68*y));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const material=glossy(0xffffff,0x402352);material.vertexColors=true;material.shininess=18;
  const skinMesh=part(head,g,material);skinMesh.scale.set(1,.965,.95);
  const faces=[expression(false,0),expression(true,0),expression(false,1)];
  const face=part(head,faceGeometry(),new T.MeshBasicMaterial({map:faces[0],transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  face.castShadow=false;face.scale.set(1.003,.969,.954);
  const feet=[];
  for(const s of [-1,1]) {
    part(head,horn(s),new T.MeshPhongMaterial({vertexColors:true,specular:0x4d3052,side:T.DoubleSide}));
    const foot=oval(body,feetMat,[s*.462,-.825,.153],[.311,.223,.369]);foot.rotation.y=s*.31;feet.push(foot);
  }
  const left=oval(head,skin,[-.947,-.24,.23],[.219,.315,.243]);left.rotation.z=-.65;
  const right=oval(head,skin,[1.005,-.13,.32],[.245,.26,.281]);
  const arm=oval(head,skin,[0,0,0],[.161,.161,.2]);
  const shoulder=new T.Vector3(.81,-.15,.29),armAxis=new T.Vector3(0,0,1),delta=new T.Vector3();
  const {handle,dish,shine}=makeSpoon(head);
  const highlight=new T.MeshBasicMaterial({color:0xf2b4ff});
  const dot=oval(head,highlight,[-.31,.697,.592],[.115,.048,.023]);dot.rotation.set(-.76,-.27,.39);
  oval(head,highlight,[-.125,.737,.607],[.041,.027,.016]);
  const shadow=part(root,new T.PlaneGeometry(3.34,2.58),new T.MeshBasicMaterial({map:softShadow(),color:0x211236,opacity:.54,depthWrite:false,transparent:true}),0,.078,0);
  shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
  let yaw=0;
  function update(t,dt,x,y,z,r,motion,pace,boost,bite,space,dip=0) {
    root.position.set(x,y,z);root.scale.setScalar(r);
    const walk=clamp(Math.hypot(motion.x,motion.z)),step=Math.sin(pace),breath=Math.sin(t*3.3);
    const bob=.024*breath+walk*(.065-.085*Math.cos(pace*2));
    const target=motion.x*.86*(1-bite*.78);
    yaw+=(target-yaw)*(1-Math.exp(-12*dt));
    body.position.y=1.051+bob;body.rotation.set(-.21+motion.z*.1,-.018+yaw,-.07*motion.x+.054*step*walk);
    head.rotation.x=space?0:-clamp((r-.87)*.092,0,.59);
    head.scale.set(1-.018*breath+bite*.045,1+.027*breath-.045*bite,1);
    left.rotation.z=-.78+breath*.14+walk*step*.51;
    for(const [i,foot] of feet.entries()) {
      const lift=step*(i?1:-1)*walk;
      foot.position.y=-.794+Math.max(0,lift)*.31;foot.position.z=.268+lift*.29;
    }
    face.material.map=faces[bite>.45?2:(t%4.25>4.09?1:0)];
    const reach=Math.sin(bite*Math.PI);
    right.position.set(1.002+.11*bite+.17*reach,-.133-.36*bite-.37*reach-.46*dip,.35+.69*bite+.16*dip);
    arm.position.copy(shoulder).lerp(right.position,.5);delta.subVectors(right.position,shoulder);
    arm.scale.z=delta.length()*.56;arm.quaternion.setFromUnitVectors(armAxis,delta.normalize());
    handle.position.copy(right.position);handle.position.z+=.067;
    handle.rotation.set(-.21+.18*bite+.34*dip,-.32+.38*bite,-.339+.064*breath+1.824*bite-.86*dip+.05*walk*step);
    dish.rotation.x=.07+.47*bite+.45*dip;
    shine.scale.setScalar(.35+.75*Math.max(0,Math.sin(4*t))**4);shine.rotation.z=t*.47;
    shadow.visible=!space;
    if(boost) head.scale.z*=1.1;
    root.updateMatrixWorld();
  }
  return {root,update,dish,head};
}
