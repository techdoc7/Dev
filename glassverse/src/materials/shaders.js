export const optics = /* glsl */ `
uniform sampler2D uSky;
uniform float uTime,uNight,uWarm,uTurn;
uniform vec3 uFog;
const float PI=3.14159265;
vec3 skySample(vec3 d){
  float a=uTurn;d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz;
  vec2 st=vec2(atan(d.z,d.x)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5);
  vec3 c=texture2D(uSky,st).rgb;
  c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.91)*vec3(.66,.77,.84);
  c=mix(c,c*vec3(1.22,.73,.57)+vec3(.13,.042,.015)*pow(1.-abs(d.y),3.),uWarm);
  return mix(c,c*vec3(.043,.069,.14)+vec3(.007,.013,.026),uNight);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float lineGrid(float x,float w){float fw=max(fwidth(x),.0001);return (1.-smoothstep(w,w+fw,abs(fract(x+.5)-.5)))*clamp(.55/fw,0.,1.);}
vec3 aerial(vec3 c,vec3 p){float d=length(cameraPosition-p);return mix(c,uFog,1.-exp(-d*d*.00000087));}
`;
export const surfaceVert = /* glsl */ `
varying vec3 vP,vN,vCol;varying vec2 vUv;
void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);vCol=color;vUv=uv;gl_Position=projectionMatrix*viewMatrix*p;}`;
export const finish = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
export const facadeFrag = /* glsl */ `
varying vec3 vP,vN,vCol;varying vec2 vUv;uniform float uAlpha,uProbeReady;uniform samplerCube uCityProbe;
${optics}
void main(){
 vec3 V=normalize(cameraPosition-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;
 vec2 panel=floor(vUv/vec2(1.48,2.65));float seed=hash(panel+floor(vP.y*.001));
 N.xz+=.006*vec2(sin(vUv.y*.27+seed*2.),cos(vUv.x*.42+seed));N=normalize(N);
 vec3 R=reflect(-V,N); float f=pow(1.-clamp(dot(V,N),0.,1.),3.5);
 vec3 refl=skySample(R);vec3 trans=skySample(normalize(-V*.94+N*.24));
 float az=atan(R.z,R.x), ridge=.14+.11*sin(az*16.)+.12*hash(vec2(floor(az*29.),1.));
 float city=1.-smoothstep(ridge-.018,ridge+.008,R.y);
 vec3 reflectedCity=vec3(.045,.125,.145)+refl*.19;
 reflectedCity+=pow(.5+.5*sin(az*360.),8.)*.12+pow(.5+.5*sin(R.y*390.),12.)*.07;
 refl=mix(refl,reflectedCity,city*.83);
 float cut=smoothstep(1.2,1.85,vCol.b);vec3 probe=textureCube(uCityProbe,R).rgb;
 vec3 through=refract(-V,N,.665);vec3 interior=textureCube(uCityProbe,through).rgb;
 probe*=mix(vec3(1.),vec3(.10,.16,.3),uNight);interior*=1.-uNight*.87;
 refl=mix(refl,probe,uProbeReady*.87);
 vec2 back=vUv+vec2(dot(V,vec3(N.z,0.,-N.x)),V.y)*3.6;
 float floors=lineGrid(back.y/2.65,.085), vertical=lineGrid(back.x/1.48,.02);
 vec3 inside=mix(trans,interior,uProbeReady*.75)*vec3(.23,.55,.58);
 inside=mix(inside,vec3(.018,.065,.076)*(1.-uNight*.75),.20+floors*.47*(1.-cut));
 inside+=vec3(.19,.28,.29)*vertical*.18*(1.-cut);
 float lattice=max(lineGrid((back.x+back.y*.39)/6.6,.014),lineGrid((back.x-back.y*.39)/6.6,.014));
 inside*=1.-lattice*.29*(1.-cut);
 vec3 glass=mix(inside,refl*min(vCol,vec3(1.18)),.42+f*.41+cut*.13);glass*=.79+seed*.21;
 float pane=lineGrid(vUv.x/1.48,.014),floorEdge=lineGrid(vUv.y/2.65,.021);
 float lip=lineGrid((vUv.y-.11)/2.65,.019);
 glass=mix(glass,vec3(.055,.105,.112),max(pane*.55,floorEdge*.56)*(1.-cut));glass+=lip*vec3(.066,.094,.095)*(1.-uNight*.8)*(1.-cut);
 float sunFace=smoothstep(-.69,.81,dot(N,normalize(vec3(.81,.28,-.62))));
 glass*=mix(vec3(.28,.48,.56),vec3(1.30,1.16,1.02),sunFace);
 glass+=pow(max(0.,1.-abs(dot(N,V))),5.)*vec3(.12,.19,.18);
 glass+=vec3(.86,.64,.28)*step(.92,seed)*uNight*.44;
 glass+=pow(max(dot(reflect(-normalize(vec3(-.63,.42,.57)),N),V),0.),100.)*vec3(2.8,2.1,1.5);
 gl_FragColor=vec4(aerial(glass,vP),uAlpha);${finish}}
`;
export const skyVert = `varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`;
export const quartzVert = `varying vec3 vP,vN,vLocal;varying float vSeed;
void main(){mat4 basis=modelMatrix;
#ifdef USE_INSTANCING
  basis*=instanceMatrix;
#endif
  vec4 p=basis*vec4(position,1.);vP=p.xyz;vLocal=position;vN=normalize(transpose(inverse(mat3(basis)))*normal);vSeed=fract(sin(dot(basis[3].xz,vec2(12.1,37.5)))*4375.545);gl_Position=projectionMatrix*viewMatrix*p;}`;
export const quartzFrag = `varying vec3 vP,vN,vLocal;varying float vSeed;uniform samplerCube uCityProbe;uniform float uProbeReady;${optics}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);float f=pow(1.-abs(dot(N,V)),2.7);vec3 R=reflect(-V,N),D=refract(-V,N,.657);
vec3 outside=mix(skySample(R),textureCube(uCityProbe,R).rgb,uProbeReady*.73);vec3 split=textureCube(uCityProbe,D).rgb;split.r=textureCube(uCityProbe,refract(-V,N,.646)).r;
vec3 hue=mix(vec3(.22,.53,.56),vec3(.50,.43,.61),smoothstep(.57,.94,vSeed));vec3 c=mix((split*.68+skySample(D)*.22)*hue,outside,.18+f*.64);
float stratum=vLocal.y*13.+vLocal.x*2.3+vLocal.z*.87+dot(V,N)*.22;float inclusion=lineGrid(stratum,.012)*smoothstep(.15,.55,vLocal.y)*(1.-smoothstep(.62,.77,vLocal.y));c+=vec3(.11,.17,.17)*inclusion;
float peak=smoothstep(.67,.98,vLocal.y);c+=skySample(R)*(.14*peak+.1*f);c*=1.-uNight*.83;gl_FragColor=vec4(aerial(c,vP),.89+.1*f);${finish}}`;
export const skyFrag = /* glsl */ `
varying vec3 vDir;${optics}
void main(){vec3 d=normalize(vDir);vec3 c=skySample(vec3(d.x,max(.008,d.y),d.z));
float haze=pow(1.-max(0.,d.y),11.);c=mix(c,uFog,haze*.32);float star=step(.9986,hash(floor(vec2(atan(d.x,d.z),d.y)*1530.)));c+=star*uNight*smoothstep(.04,.36,d.y)*.85;
gl_FragColor=vec4(c,1.);${finish}}
`;
export const terrainFrag = /* glsl */ `
varying vec3 vP,vN,vCol;varying vec2 vUv;${optics}
void main(){vec3 n=normalize(vN);vec3 V=normalize(cameraPosition-vP);float sun=clamp(dot(n,normalize(vec3(.73,.39,-.48))),0.,1.);float vein=pow(.5+.5*sin(vP.x*.51+vP.z*.83+sin(vP.z*.29)*2.+vP.y*.3),21.);
vec3 c=vCol*(.30+sun*.92);c+=skySample(reflect(-V,n))*(.043+.09*pow(1.-abs(dot(V,n)),3.));c+=vein*.012;c*=vec3(1.+uWarm*.22,1.-uWarm*.08,1.-uWarm*.16)*(1.-uNight*.89);gl_FragColor=vec4(aerial(c,vP),1.);${finish}}
`;
export const promenadeFrag = /* glsl */ `
varying vec3 vP,vN,vCol;varying vec2 vUv;uniform sampler2D tMirror;uniform mat4 uMirror;uniform float uReflect;
${optics}
void main(){vec3 V=normalize(cameraPosition-vP);vec3 N=normalize(vN);vec2 tile=floor(vec2((vUv.x+mod(floor(vUv.y/3.3),2.)*1.1)/2.2,vUv.y/3.3));float grain=hash(tile);
vec3 R=reflect(-V,N);vec3 refl=skySample(R);vec4 rp=uMirror*vec4(vP,1.);vec2 st=rp.xy/max(rp.w,.0001);
float frameEdge=smoothstep(0.,.025,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
refl=mix(refl,texture2D(tMirror,clamp(st,.001,.999),.68).rgb,uReflect*frameEdge*.94);
float f=pow(1.-abs(dot(V,N)),2.7);vec3 body=vec3(.047,.155,.16)*(.66+.42*grain);
float seam=max(lineGrid((vUv.x+mod(floor(vUv.y/3.3),2.)*1.1)/2.2,.006),lineGrid(vUv.y/3.3,.008));float internal=lineGrid((vUv.x+.2)/2.2,.017)*.3+lineGrid((vUv.y+.22)/3.3,.01)*.2;
vec3 c=mix(body*(1.-uNight*.8),refl,.33+f*.39);c=mix(c,vec3(.02,.068,.076),seam*.8);c+=internal*vec3(.085,.15,.15)+.025*pow(.5+.5*sin(vP.x*1.7+vP.z*.24),7.);
gl_FragColor=vec4(aerial(c,vP),1.);${finish}}
`;
