import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { optics, finish } from '../materials/shaders.js';
import { gallerySegments } from './geography.js';

export function buildOcean(world) {
  const m = world.materials;
  const ocean = new Reflector(new T.PlaneGeometry(2400, 2400, 100, 100), {
    textureWidth: 640,
    textureHeight: 360,
    multisample: 0,
    clipBias: 0.004,
    shader: {
      name: 'Vitreous tidal sheet',
      uniforms: Reflector.ReflectorShader.uniforms,
      vertexShader: `uniform mat4 textureMatrix;uniform float uTime;varying vec4 vUv;varying vec3 vP;
      void main(){vec3 p=position;vec4 w=modelMatrix*vec4(p,1.);p.z+=.052*sin(w.x*.14+w.z*.12+uTime*.58)+.033*sin(w.z*.31-uTime*.44);vP=(modelMatrix*vec4(p,1.)).xyz;vUv=textureMatrix*vec4(p,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uReflect;varying vec4 vUv;varying vec3 vP;${optics}
      bool galleryOpening(vec2 p,vec3 a,vec3 b){vec2 ab=b.xz-a.xz;float t=clamp(dot(p-a.xz,ab)/dot(ab,ab),0.,1.);float y=mix(a.y,b.y,t);return y<.12&&y+3.25>-.12&&length(p-mix(a.xz,b.xz,t))<2.09;}
      void main(){vec2 p=vP.xz;float t=uTime*.58;vec3 V=normalize(cameraPosition-vP);
      if(p.x> -49.&&p.x< -29.&&p.y> -63.&&p.y<40.){${gallerySegments.map((s) => `if(galleryOpening(p,vec3(${s.a.map((n) => n.toFixed(2)).join(',')}),vec3(${s.b.map((n) => n.toFixed(2)).join(',')})))discard;`).join('\n')}}
      float a=sin(p.y*.88+sin(p.x*.28+t)*1.55-t)+.57*sin(p.y*1.73+p.x*.45+t*.77);
      float b=sin(p.x*.33+p.y*.23+t)*.58+cos(p.y*.78+p.x*.47-t)*.31;
      float dist=length(cameraPosition-vP),atten=1./(1.+dist*.007);
      vec3 N=normalize(vec3(b*.07,1.,a*.065));vec3 R=reflect(-V,N);vec2 st=vUv.xy/vUv.w+vec2(b*.006,a*.009)*atten;
      vec3 reflection=mix(skySample(R),texture2D(tDiffuse,clamp(st,.002,.998),.52).rgb,uReflect);
      float caustic=pow(max(0.,1.-abs(sin(p.x*.64+b*2.)+cos(p.y*.76+a*.67))),10.);
      vec3 depth=mix(vec3(.032,.175,.18),vec3(.115,.33,.32),.5+.5*sin(p.x*.043+p.y*.027));
      depth+=caustic*.11*atten;float f=pow(1.-max(dot(V,N),0.),2.5);
      vec3 c=mix(depth*(1.-uNight*.86),reflection,.28+.56*f);float glint=pow(max(dot(reflect(-normalize(vec3(-.68,.24,.46)),N),V),0.),260.);c+=vec3(1.8,1.55,1.13)*glint*(1.-uNight);
      gl_FragColor=vec4(aerial(c,vP),.81+.18*f);${finish}}`,
    },
  });
  Object.assign(ocean.material.uniforms, m.shared, { uReflect: { value: 0 } });
  ocean.material.transparent = true;
  ocean.material.depthWrite = false;
  ocean.material.side = T.DoubleSide;
  ocean.rotation.x = -Math.PI / 2;
  ocean.name = 'The Glass Ocean';
  ocean.renderOrder = 1;
  ocean.updateMatrixWorld();
  return ocean;
}
