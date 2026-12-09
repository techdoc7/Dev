import * as T from 'three';
import { Batch, TAU } from '../core/geometry.js';
import { optics, finish } from '../materials/shaders.js';

/** Lamination ribbons and a cut-glass lantern distinguish the Infinite Tower's crown. */
export function buildOpticalDetails(world) {
  const m = world.materials,
    g = new T.Group(),
    b = new Batch(g);
  for (let k = 0; k < 3; k++) {
    const curve = (t) => {
      const a = (k * TAU) / 3 + t * 3.68,
        r = 17.4 * (1 - t * 0.8);
      return [Math.cos(a) * r, 7 + 108 * t, -144 + Math.sin(a) * r];
    };
    for (let j = 0; j < 32; j++)
      b.beam(
        j % 7 === 0 ? m.amber : m.silver,
        curve(j / 32),
        curve((j + 1) / 32),
        1.2 - j * 0.025,
        'box',
      );
  }
  const crown = new T.Mesh(
    new T.OctahedronGeometry(1),
    new T.ShaderMaterial({
      uniforms: { ...m.shared, ...m.probe },
      vertexShader: `varying vec3 vP,vN;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(transpose(inverse(mat3(modelMatrix)))*normal);gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `varying vec3 vP,vN;uniform samplerCube uCityProbe;uniform float uProbeReady;${optics}
    void main(){vec3 V=normalize(cameraPosition-vP),N=normalize(vN),R=reflect(-V,N);float edge=pow(1.-abs(dot(N,V)),3.);vec3 refr=refract(-V,N,.658);vec3 c=mix(skySample(refr)*vec3(.29,.55,.59),textureCube(uCityProbe,R).rgb,.24*uProbeReady+.4*edge);float seam=pow(max(0.,sin(vP.y*.75+vP.x*.21-uTime*.09)),14.);c+=vec3(.22,.246,.14)*seam+.28*edge;gl_FragColor=vec4(aerial(c*(1.-uNight*.51),vP),.87);${finish}}`,
      transparent: true,
      depthWrite: false,
    }),
  );
  crown.position.set(3.7, 117, -144);
  crown.scale.set(2.3, 13.5, 2.5);
  g.add(crown);
  // A pair of optical instruments above the lagoon, built from real glass rings and leaning prisms.
  for (const [x, z, size] of [
    [-41, 18, 5.1],
    [67, 17, 3.4],
  ]) {
    b.put('disc', m.textured, x, 0.4, z, size * 1.06, 1.2, size * 1.06);
    b.put('ring', m.silver, x, size + 1, z, size, size, size, 0.24, 0.55, -0.39);
    b.put('ring', m.amber, x, size + 1, z, size * 0.8, size * 0.8, size * 0.8, -0.54, -0.48, 0.34);
    b.put('leaf', m.iridescent, x, size + 1, z, size * 0.27, size * 0.85, size * 0.21, 0, 0.28, -0.22);
  }
  b.flush();
  return g;
}

export function contactShadows(positions) {
  const geom = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material = new T.ShaderMaterial({
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.016,.037,.039,(1.-smoothstep(.12,1.,d))*.31);}`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  const mesh = new T.InstancedMesh(geom, material, positions.length),
    obj = new T.Object3D();
  positions.forEach(([x, y, z, rx, rz], i) => {
    obj.position.set(x, y + 0.022, z);
    obj.scale.set(rx * 2, 1, rz * 2);
    obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}
export function lightShafts(world, locations) {
  const m = world.materials,
    material = new T.ShaderMaterial({
      uniforms: m.shared,
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vUv;uniform float uNight,uTime;void main(){float v=sin(vUv.y*3.14159);float streak=.67+.33*sin(vUv.x*63.+uTime*.065);gl_FragColor=vec4(.78,.84,.65,v*v*streak*.024*(1.-uNight));}`,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
  const geo = new T.ConeGeometry(1, 1, 18, 1, true),
    mesh = new T.InstancedMesh(geo, material, locations.length),
    o = new T.Object3D();
  locations.forEach(([x, y, z, w, h], i) => {
    o.position.set(x, y, z);
    o.rotation.z = -0.32;
    o.scale.set(w, h, w * 0.48);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}
