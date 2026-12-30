import * as T from 'three';
import { paintTexture } from './world.js';
import { TAU, random } from './models.js';

export function skyDome(scene) {
  const sky = new T.Mesh(new T.SphereGeometry(320,48,32),new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 direction;
      void main(){
        vec3 d=normalize(direction);
        vec3 horizon=vec3(.77,.963,1.);
        vec3 zenith=vec3(.014,.37,1.);
        vec3 col=mix(horizon,zenith,smoothstep(-.06,.312,d.y));
        col+=vec3(.15,.08,.04)*pow(max(0.,dot(d,normalize(vec3(-.63,.3,-1.)))),8.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-20;scene.add(sky);return sky;
}

// Longitudes and latitudes for the storybook globe in the last stage.
const continents=[
  [[-167,66],[-139,71],[-126,69],[-105,74],[-74,69],[-87,57],[-73,62],[-52,49],[-81,32],[-80,26],[-89,30],[-96,24],[-90,18],[-85,20],[-77,8],[-85,8],[-103,18],[-115,30],[-124,41],[-124,50],[-140,61],[-158,56]],
  [[-81,9],[-73,11],[-62,10],[-49,2],[-35,-6],[-46,-23],[-52,-27],[-59,-40],[-68,-56],[-75,-43],[-70,-21],[-81,-5]],
  [[-55,60],[-72,78],[-47,83],[-20,79],[-25,68]],
  [[-17,14],[-12,29],[1,36],[11,37],[22,31],[32,31],[39,14],[51,11],[43,-2],[35,-12],[35,-21],[24,-35],[16,-34],[9,-6],[8,4],[-7,4]],
  [[-10,37],[-9,44],[0,45],[-4,49],[10,54],[7,60],[19,70],[34,68],[35,61],[65,69],[101,76],[126,70],[169,68],[168,54],[138,48],[124,40],[119,23],[108,17],[105,3],[99,9],[94,21],[88,20],[77,8],[69,25],[56,25],[48,15],[36,30],[29,41],[15,45],[17,38],[9,44],[1,42],[-2,36]],
  [[112,-21],[129,-13],[138,-15],[143,-10],[154,-26],[149,-39],[131,-32],[114,-35]],
  [[-8,51],[-5,59],[1,53]], [[45,-25],[43,-17],[51,-12],[48,-22]],[[132,32],[146,44],[141,35]],
  [[-180,-73],[-139,-72],[-106,-76],[-63,-65],[-56,-72],[4,-70],[103,-67],[180,-73],[180,-90],[-180,-90]]
];
function planetMap() {
  const rand=random(66);
  return paintTexture(2048,1024,(c,w,h)=>{
    const sea=c.createLinearGradient(0,0,0,h);
    sea.addColorStop(0,'#5fcefb');sea.addColorStop(.45,'#0096ea');sea.addColorStop(1,'#193da8');
    c.fillStyle=sea;c.fillRect(0,0,w,h);
    for(let i=0;i<3500;i++) {
      c.fillStyle='#b5faff53';c.fillRect(rand()*w,rand()*h,rand()*14,2);
    }
    for(const path of continents) {
      c.beginPath();for(const [x,y] of path)c.lineTo((180+x)/360*w,(90-y)/180*h);
      c.closePath();c.lineJoin='round';c.lineWidth=21;c.strokeStyle='#25dbea';c.stroke();
      c.lineWidth=10;c.strokeStyle='#ffdf79';c.stroke();c.fillStyle=path[0][1]<-60?'#fff':'#8ddb3c';c.fill();
      c.save();c.clip();c.fillStyle='#45bb4488';
      for(let i=0;i<130;i++) {
        c.beginPath();c.arc(rand()*w,rand()*h,18+rand()*52,0,TAU);c.fill();
      }
      c.restore();
    }
  });
}
export function createSpace(scene) {
  const root=new T.Group();scene.add(root);root.visible=false;
  const globe=new T.Group();root.add(globe);
  const earth=new T.Mesh(new T.SphereGeometry(1,64,48),new T.MeshPhongMaterial({map:planetMap(),specular:0x29507d,shininess:9}));
  globe.add(earth);
  const rand=random(9521);
  const cloud=new T.SphereGeometry(1,10,7),white=new T.MeshLambertMaterial({color:0xfffafa});
  for(let i=0;i<32;i++) {
    const group=new T.Group();group.rotation.set(rand()*2.6-1.3,rand()*TAU,.15,'YXZ');
    for(let j=-1;j<=1;j++) {
      const fluff=new T.Mesh(cloud,white);fluff.position.set(j*.069,rand()*.03,1.014);
      fluff.scale.set(.113,j?.025:.043,.028);group.add(fluff);
    }
    earth.add(group);
  }
  const stars=[];
  for(let i=0;i<4500;i++) stars.push((rand()-.5)*170,(rand()-.5)*100,-rand()*50-5);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(stars,3));
  root.add(new T.Points(g,new T.PointsMaterial({color:0xffffff,size:.062})));
  const backdrop=new T.Mesh(new T.PlaneGeometry(240,140),new T.MeshBasicMaterial({map:paintTexture(1024,512,c=>{
    const grad=c.createRadialGradient(540,230,0,540,230,240);grad.addColorStop(0,'#2954a7');grad.addColorStop(.55,'#311e67');grad.addColorStop(1,'#090e2f');
    c.fillStyle=grad;c.fillRect(0,0,1024,512);
  })}));
  backdrop.position.z=-59;root.add(backdrop);
  return {root,globe,earth};
}
