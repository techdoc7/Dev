import * as T from 'three';
import { height, rng } from './land.js';
import { REFLECTION_LAYER } from './geometry.js';

// Project the actual grotto triangles onto the streambed once. Sampling just
// the terrain would send the water through both the lip and the lower ledge.
function streambed(rocks, x0, z0, dx, dz, columns, rows) {
  const bed = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) bed[j * columns + i] = height(x0 + i * dx, z0 + j * dz);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  rocks.updateWorldMatrix(true, true);
  for (const rock of rocks.children) {
    const g = rock.geometry,
      pos = g.attributes.position,
      index = g.index?.array;
    for (let k = 0; k < (index?.length ?? pos.count); k += 3) {
      a.fromBufferAttribute(pos, index ? index[k] : k).applyMatrix4(rock.matrixWorld);
      b.fromBufferAttribute(pos, index ? index[k + 1] : k + 1).applyMatrix4(rock.matrixWorld);
      c.fromBufferAttribute(pos, index ? index[k + 2] : k + 2).applyMatrix4(rock.matrixWorld);
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / dx));
      const i1 = Math.min(columns - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / dx));
      const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - z0) / dz));
      const j1 = Math.min(rows - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / dz));
      const det = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
      if (Math.abs(det) < 1e-8) continue;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = x0 + i * dx - a.x,
            z = z0 + j * dz - a.z;
          const u = (x * (c.z - a.z) - z * (c.x - a.x)) / det,
            v = ((b.x - a.x) * z - (b.z - a.z) * x) / det;
          if (u >= 0 && v >= 0 && u + v <= 1)
            bed[j * columns + i] = Math.max(bed[j * columns + i], a.y + u * (b.y - a.y) + v * (c.y - a.y));
        }
    }
  }
  return bed;
}

const turbulence = `
  float hash(vec2 p) { return fract(sin(dot(mod(p, 289.),vec2(127.1,311.7)))*43758.5453); }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }`;
const output = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function waterfall(scene, rocks, sky) {
  const columns = 53,
    rows = 108,
    dx = 0.108,
    dz = 0.177,
    x0 = -41.18,
    z0 = -78.1;
  const bed = streambed(rocks, x0, z0, dx, dz, columns, rows);
  const points = [],
    flow = [],
    indices = [],
    impacts = [];
  const uniforms = {
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    time: sky.time,
    day: sky.day,
    sunDir: sky.sunDir,
  };
  for (let i = 0; i < columns; i++) {
    const x = x0 + i * dx;
    // Let water back up a little upstream of ridges, then accelerate off them.
    for (let j = rows - 2; j >= 0; j--) {
      const k = j * columns + i;
      bed[k] = Math.max(bed[k], bed[k + columns] + 0.012);
    }
    let y = bed[i] + 0.1,
      slope = 0,
      age = 0,
      impact = null;
    const crest = y,
      speed = 2.65 + 0.34 * Math.cos(i * 0.17);
    for (let j = 0; j < rows; j++) {
      let z = z0 + j * dz;
      if (j && !impact) {
        const next = Math.max(bed[j * columns + i] + 0.105, y + slope * dz - 4.9 * (dz / speed) ** 2);
        age += Math.hypot(dz, next - y) / Math.sqrt(speed ** 2 + 19.6 * Math.max(crest - y, 0));
        slope = (next - y) / dz;
        if (next <= 0.015) {
          z -= (dz * (0.015 - next)) / Math.max(0.001, y - next);
          impact = new T.Vector3(x, 0.015, z);
        }
        y = next;
      }
      points.push(x, impact ? -0.025 : y, impact?.z ?? z);
      flow.push(i / (columns - 1), age);
      if (i && j) {
        const k = i * rows + j;
        indices.push(k - rows - 1, k - rows, k - 1, k - 1, k - rows, k);
      }
    }
    impacts.push(impact ?? new T.Vector3(x, 0, z0 + (rows - 1) * dz));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(flow, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  function material(vertex, fragment) {
    return new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: true,
      vertexShader: '#include <fog_pars_vertex>\n' + vertex,
      fragmentShader:
        '#include <fog_pars_fragment>\nuniform float time,day;\n' + turbulence + fragment + output,
    });
  }
  const sheet = new T.Mesh(
    geometry,
    material(
      `
    uniform float time; varying vec2 flow; varying vec3 world,n;
    void main(){ flow=uv; n=normal; world=position;
      float churn=smoothstep(.17,1.8,uv.y);float pulse=uv.y-time;
      world.z+=churn*(.051*sin(uv.x*32.+pulse*5.)+.037*sin(uv.x*49.-pulse*7.3));
      world.x+=churn*.041*sin(pulse*6.7+uv.x*16.);
      vec4 mvPosition=viewMatrix*vec4(world,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
      `
    uniform vec3 sunDir; varying vec2 flow; varying vec3 world,n;
    void main(){
      float x=flow.x, phase=flow.y-time;
      float billow=noise2(vec2(x*9.4,phase*2.3));
      float strand=noise2(vec2(x*61.+1.55*billow,phase*3.8));
      float grain=noise2(vec2(x*134.+2.8*strand,phase*9.5));
      float edge=smoothstep(.004,.065,min(x,1.-x)-.023*(billow-.4));
      float channel=smoothstep(.0,.078,abs(x-.172+.017*billow))*smoothstep(.001,.047,abs(x-.834-.018*billow));
      float air=smoothstep(.16,.96,.50*strand+.32*billow+.22*grain+.16*(1.-smoothstep(1.,17.,world.y)));
      vec3 norm=normalize(n+vec3((strand-.5)*.65,.04,(billow-.5)*.28));
      float shine=pow(max(dot(norm,normalize(sunDir+normalize(cameraPosition-world))),0.),32.);
      vec3 color=mix(vec3(.046,.16,.17),vec3(.82,.92,.90),air);
      color=color*(.075+.925*day)+vec3(.8,.79,.62)*shine*day;
      float thickness=.21+.33*billow+.44*air;
      gl_FragColor=vec4(color,edge*channel*thickness*smoothstep(0.,.24,flow.y));`,
    ),
  );
  sheet.name = 'Veilfall cascade';
  sheet.layers.enable(REFLECTION_LAYER);
  scene.add(sheet);

  // The impact line also anchors the foam and the ballistic splash droplets.
  const apron = [],
    poolUV = [],
    poolIndex = [];
  for (let i = 0; i < columns; i++) {
    const hit = impacts[i],
      across = i / (columns - 1);
    for (let j = 0; j <= 16; j++) {
      const q = j / 16;
      apron.push(hit.x + (across - 0.5) * q * 4.1, 0.028, hit.z - 0.68 + q * 5.9);
      poolUV.push(across, q);
      if (i && j) {
        const k = i * 17 + j;
        poolIndex.push(k - 18, k - 17, k - 1, k - 1, k - 17, k);
      }
    }
  }
  const pool = new T.BufferGeometry();
  pool.setAttribute('position', new T.Float32BufferAttribute(apron, 3));
  pool.setAttribute('uv', new T.Float32BufferAttribute(poolUV, 2));
  pool.setIndex(poolIndex);
  const foam = new T.Mesh(
    pool,
    material(
      `
    varying vec2 v; varying vec2 p; uniform float time;
    void main(){v=uv;p=position.xz;vec3 pt=position;
      pt.y+=.035*sin(p.y*.51+time*.71)+.023*sin(p.x*.39-p.y*.19+time*.57);
      vec4 mvPosition=viewMatrix*vec4(pt,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
      `
    varying vec2 v; varying vec2 p;
    void main(){
      vec2 drift=vec2(p.x*.91,p.y*.95-time*.74);
      float eddy=noise2(drift*.81);float cells=noise2(drift*4.+eddy*3.8);
      float lace=1.-smoothstep(.035,.175,abs(cells-.52));
      float front=v.y+.22*(eddy-.5);
      float fade=smoothstep(0.,.11,min(v.x,1.-v.x))*smoothstep(0.,.12,v.y)*(1.-smoothstep(.42,1.,front));
      float ripple=pow(.5+.5*cos(front*47.-time*2.),5.);
      vec3 col=mix(vec3(.31,.60,.56),vec3(.94,.97,.91),.25+.68*lace)*(.085+.915*day);
      gl_FragColor=vec4(col,fade*(.15+.67*lace+.13*ripple));`,
    ),
  );
  foam.renderOrder = 2;
  scene.add(foam);

  const random = rng(428),
    spray = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const origins = [],
    motion = [];
  for (let i = 0; i < 245; i++) {
    const hit = impacts[Math.floor(random() * columns)];
    origins.push(hit.x, 0.11, hit.z + 0.65 * (random() - 0.4));
    motion.push(random(), (random() - 0.5) * 1.9, 0.4 + random() * 1.9, random());
  }
  spray.setAttribute('origin', new T.InstancedBufferAttribute(new Float32Array(origins), 3));
  spray.setAttribute('motion', new T.InstancedBufferAttribute(new Float32Array(motion), 4));
  spray.instanceCount = motion.length / 4;
  const mist = new T.Mesh(
    spray,
    material(
      `
    attribute vec3 origin; attribute vec4 motion; uniform float time; varying vec2 v; varying float life,seed;
    void main(){ v=uv; seed=motion.w;life=fract(time*(.44+seed*.78)+motion.x);
      vec3 center=origin+vec3(motion.y*life,0.,motion.z*life);
      float foggy=step(.66,seed); center.y+=mix(4.*life*(1.-life)*(.4+seed*1.7), life*1.65,foggy);
      vec4 mvPosition=viewMatrix*vec4(center,1.);
      mvPosition.xy+=position.xy*mix(vec2(.032,.074)*(1.+seed),vec2(1.1+life*1.65),foggy);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
      `
    varying vec2 v; varying float life,seed;
    void main(){float r=length(v-.5)*2.;float soft=1.-smoothstep(.08,1.,r);
      float mask=soft*sin(life*3.14159)*mix(.72,.26,step(.66,seed));
      mask*=.33+.67*noise2(v*4.+vec2(seed*73.,life*1.6));
      gl_FragColor=vec4(vec3(.77,.89,.87)*(.08+.92*day),mask);`,
    ),
  );
  spray.boundingSphere = new T.Sphere(impacts[Math.floor(columns / 2)].clone(), 14);
  mist.renderOrder = 3;
  scene.add(mist);
}
