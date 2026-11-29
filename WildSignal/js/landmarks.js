import * as T from 'three';
import { surfaceTexture } from './relief.js';
import { height, ground, noise, rng } from './land.js';
import { mat, mesh, box, beam, bake, REFLECTION_LAYER } from './geometry.js';
import { RoundedBoxGeometry } from './vendor/geometries/RoundedBoxGeometry.js';
import { waterfall } from './waterfall.js';
import { skiffWake } from './skiff.js';
import {
  archiveGlyph,
  archiveSentinel,
  cottageJoinery,
  flutedColumn,
  skiffHull,
  surveyRelic,
} from './craft.js';

export function landmarks(scene, obstacles, nature, game) {
  const structures = new T.Group();
  const stonework = new T.Group(),
    cottages = new T.Group(),
    dock = new T.Group();
  const grotto = new T.Group(),
    reflectedStone = new T.Group();
  scene.add(structures);
  let random = rng(642);
  const wood = mat('#795b3e'),
    bark = mat('#483c30'),
    plank = mat('#a08359'),
    brass = mat('#c49f50', {
      metalness: 0.45,
      roughness: 0.34,
      flatShading: false,
    }),
    slate = mat('#48585a'),
    stone = mat('#acaa91'),
    moss = mat('#78916a'),
    dark = mat('#333d39'),
    paper = mat('#ecdca9'),
    amber = mat('#f9cf65', {
      emissive: 0xffb02f,
      emissiveIntensity: 0.8,
    });
  const swatches = ['#999b8a', '#a5a393', '#aeaa98', '#929685'].map((v) => mat(v));
  // Sample in metres after batching, so arch stones, cornices and the thin
  // faces of the chamber walls all have the same grain size.
  const limestone = surfaceTexture('rock_face_03');
  for (const masonry of [stone, ...swatches]) {
    masonry.map = limestone;
    masonry.flatShading = false;
    masonry.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec3 stonePos; varying vec3 stoneNormal;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstonePos = position; stoneNormal = normal;',
      );
      shader.fragmentShader = 'varying vec3 stonePos; varying vec3 stoneNormal;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 axis = abs(normalize(stoneNormal));
        vec2 surface = axis.y > max(axis.x,axis.z) ? stonePos.xz :
                       (axis.x > axis.z ? stonePos.zy : stonePos.xy);
        vec3 grain = texture2D(map, surface * .48).rgb;
        diffuseColor.rgb *= clamp(.46 + grain * 3.9, .46, 1.62);`,
      );
    };
  }
  const interactives = [],
    floaters = [],
    hinges = [];
  const deferred = [];
  const glowMaps = new Map();
  const woodGrain = surfaceTexture('weathered-wood');
  for (const timber of [plank, wood, bark]) {
    timber.map = woodGrain;
    timber.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 grain = texture2D(map, vec2(vMapUv.y * .13, vMapUv.x) + vec2(.31, .12)).rgb;
        diffuseColor.rgb *= .43 + grain * 4.7;`,
      );
    };
  }

  function action(obj, label, use) {
    interactives.push({
      obj,
      label,
      use,
    });
    return obj;
  }

  function glow(x, y, z, size, color = '#ffcf75') {
    if (!glowMaps.has(color)) {
      let canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      let ctx = canvas.getContext('2d'),
        g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, color);
      g.addColorStop(0.18, color + 'a0');
      g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      glowMaps.set(color, new T.CanvasTexture(canvas));
    }
    let m = new T.Sprite(
      new T.SpriteMaterial({
        map: glowMaps.get(color),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    m.position.set(x, y, z);
    m.scale.setScalar(size);
    scene.add(m);
    return m;
  }

  function relic(id, name, x, y, z) {
    const holder = new T.Group();
    scene.add(holder);
    holder.position.set(x, y, z);
    surveyRelic(id, holder, brass, amber, paper, dark);
    const aura = glow(x, y, z, 2);
    holder.visible = aura.visible = !game.has(id);
    floaters.push({
      holder,
      y,
      aura,
    });
    action(
      holder,
      () => `Collect ${name}`,
      () => {
        if (game.collect(id, name)) {
          holder.visible = aura.visible = false;
        }
      },
    );
    return holder;
  }

  function lantern(x, y, z) {
    beam(structures, [x, y, z], [x, y + 2.5, z], 0.09, bark);
    beam(structures, [x - 0.04, y + 2.48, z], [x + 0.65, y + 2.48, z], 0.065, wood);
    beam(structures, [x + 0.56, y + 2.48, z], [x + 0.56, y + 2.05, z], 0.026, brass);
    const lampX = x + 0.56,
      lampY = y + 1.94;
    mesh(structures, new T.SphereGeometry(0.15, 24, 16), amber, lampX, lampY, z).scale.set(1, 1.3, 1);
    mesh(structures, new T.ConeGeometry(0.24, 0.2, 20), dark, lampX, y + 2.21, z);
    for (const dy of [-0.15, 0.14])
      mesh(structures, new T.CylinderGeometry(0.168, 0.151, 0.054, 24), brass, lampX, lampY + dy, z);
    for (let i = 0; i < 4; i++) {
      const dx = 0.147 * Math.cos((i * Math.PI) / 2),
        dz = 0.147 * Math.sin((i * Math.PI) / 2);
      beam(structures, [lampX + dx, lampY - 0.14, z + dz], [lampX + dx, lampY + 0.14, z + dz], 0.012, dark);
    }
    glow(x + 0.56, y + 1.94, z, 1.2);
  }
  // Survey pier and a ribbed wooden skiff with raised bow and stern.
  for (let i = 0; i < 39; i++) box(structures, 3.3, 0.18, 0.47, i % 4 ? plank : wood, 7, 2.65, 53 + i * 0.49);
  for (let z = 53; z < 72; z += 4.5)
    for (let x of [5.55, 8.45]) beam(structures, [x, -2, z], [x, 3.2, z], 0.15, bark);
  const cord = mat('#af9971', { roughness: 0.96, flatShading: false });
  for (const x of [5.55, 8.45]) {
    for (let j = 0; j < 4; j++) {
      const z = 53 + j * 4.5;
      const line = new T.CatmullRomCurve3([
        new T.Vector3(x, 3.13, z),
        new T.Vector3(x + 0.055, 2.91, z + 2.25),
        new T.Vector3(x, 3.13, z + 4.5),
      ]);
      mesh(dock, new T.TubeGeometry(line, 24, 0.023, 8, false), cord);
      for (let n = 0; n < 3; n++)
        mesh(dock, new T.TorusGeometry(0.149, 0.022, 8, 28), cord, x, 3.08 + n * 0.032, z).rotation.x =
          Math.PI / 2;
    }
    for (let j = 0; j < 39; j++)
      mesh(dock, new T.CylinderGeometry(0.023, 0.025, 0.011, 10), dark, x, 2.745, 53 + j * 0.49);
  }
  lantern(5.6, 2.75, 53.6);
  for (let i = 0; i < 4; i++) {
    const coil = mesh(
      structures,
      new T.TorusGeometry(0.28 + i * 0.045, 0.033, 5, 24),
      plank,
      7.9,
      2.77 + i * 0.014,
      55.2,
    );
    coil.rotation.x = Math.PI * 0.5;
  }
  relic('lens', 'Survey lens', 7, 3.65, 54.4);
  const boat = new T.Group();
  scene.add(boat);
  boat.position.set(11, 0.05, 53);
  boat.rotation.y = 0.23;
  const pp = [];
  for (let j = 0; j < 12; j++) {
    let u = j / 12,
      v = (j + 1) / 12;

    function hull(t, side, upper) {
      let q = Math.sin(t * Math.PI);
      return [side * (upper ? 0.97 : 0.36) * q, (upper ? 0.57 : 0.04) + 0.29 * (1 - q) ** 3, (t - 0.5) * 5.2];
    }
    for (let side of [-1, 1]) {
      let a = hull(u, side, true),
        b = hull(v, side, true),
        c = hull(u, side, false),
        d = hull(v, side, false);
      pp.push(...a, ...b, ...c, ...b, ...d, ...c);
      beam(boat, a, b, 0.046, wood);
    }
  }
  let bg = new T.BufferGeometry();
  bg.setAttribute('position', new T.Float32BufferAttribute(pp, 3));
  bg.computeVertexNormals();
  mesh(
    boat,
    bg,
    mat('#89674a', {
      side: T.DoubleSide,
    }),
  );
  for (let z of [-0.8, 0.8]) box(boat, 1.5, 0.1, 0.32, plank, 0, 0.42, z);
  bake(boat);
  action(boat, () => 'Board survey skiff', game.board);
  // Trestle bridge connects the island to the east bank.
  const ba = new T.Vector3(36, 8.8, 8),
    bb = new T.Vector3(59, height(59, 16), 16),
    v = bb.clone().sub(ba);
  for (let i = 0; i <= 44; i++) {
    let q = ba.clone().lerp(bb, i / 44);
    const m = box(structures, 3.1, 0.22, 0.58, i % 5 ? plank : wood, q.x, q.y - 0.1, q.z);
    m.rotation.y = Math.atan2(v.x, v.z);
    if (i % 11 === 0) {
      for (let side of [-1, 1]) {
        let x = q.x + side * 0.46,
          z = q.z - side * 1.32;
        beam(structures, [x, height(x, z) - 1, z], [x, q.y + 1.05, z], 0.12, bark);
        obstacles.add(x, z, 0.12, 0.12, undefined, height(x, z) - 1, q.y + 0.9);
        if (i < 44)
          beam(structures, [x, q.y + 0.91, z], [x + v.x / 4, q.y + 0.91 + v.y / 4, z + v.z / 4], 0.073, wood);
      }
    }
  }
  // The archive: weathered masonry, individual voussoirs, broken colonnade.
  const ax = 32,
    az = 3,
    ay = height(ax, az);
  const block = (x, y, z, w, h, d) => {
    const material = swatches[Math.floor(random() * 4)];
    const m = mesh(
      stonework,
      new RoundedBoxGeometry(w, h, d, 2, Math.min(0.094, h * 0.12)),
      material,
      x,
      y,
      z,
    );
    m.rotation.y = (random() - 0.5) * 0.035;
    box(reflectedStone, w, h, d, material, x, y, z).rotation.y = m.rotation.y;
    return m;
  };
  for (let side of [-1, 1]) {
    let x = ax + side * 3.1;
    for (let j = 0; j < 7; j++) {
      block(x, ay + 0.4 + j * 0.8, az, 1.47 + (j === 0 ? 0.6 : 0), 0.77, 1.85);
    }
    obstacles.add(x, az, 0.79, 0.92);
    block(x, ay + 5.64, az, 1.9, 0.46, 2.15);
  }
  for (let i = 0; i < 15; i++) {
    let a = (i * Math.PI) / 15,
      b = ((i + 1) * Math.PI) / 15 - 0.012;
    let shape = new T.Shape();
    shape.moveTo(2.4 * Math.cos(a), 2.4 * Math.sin(a));
    shape.lineTo(3.79 * Math.cos(a), 3.79 * Math.sin(a));
    shape.lineTo(3.79 * Math.cos(b), 3.79 * Math.sin(b));
    shape.lineTo(2.4 * Math.cos(b), 2.4 * Math.sin(b));
    shape.closePath();
    mesh(
      structures,
      new T.ExtrudeGeometry(shape, {
        depth: 1.8,
        bevelEnabled: true,
        bevelSize: 0.045,
        bevelThickness: 0.04,
        bevelSegments: 1,
      }),
      swatches[i % 4],
      ax,
      ay + 5.8,
      az - 0.9,
    );
  }
  for (let [x, z, h] of [
    [25, 6, 4],
    [39, 7, 3],
    [25, -4, 5],
    [38, -6, 6],
    [32, -8, 1.8],
  ]) {
    let y = height(x, z);
    block(x, y + 0.28, z, 2.3, 0.56, 2.3);
    mesh(stonework, flutedColumn(h), stone, x, y + 0.55, z);
    mesh(reflectedStone, new T.CylinderGeometry(0.61, 0.74, h, 12), stone, x, y + h / 2 + 0.55, z);
    block(x, y + h + 0.56, z, 1.65, 0.4, 1.65);
    obstacles.add(x, z, 0.78);
  }
  for (let i = 0; i < 45; i++) {
    let x = 24 + random() * 17,
      z = -6 + random() * 15;
    if (Math.abs(x - 32) < 2.3) continue;
    let m = block(x, height(x, z) + 0.18, z, 0.35 + random() * 0.75, 0.3 + random() * 0.45, 0.65);
    m.rotation.z = random() * 0.27;
  }
  // This chamber has a single entrance behind the working seal.
  for (let side of [-1, 1]) {
    const x = ax + side * 2.58;
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 5; k++) block(x, ay - 1.72 + j * 0.83, 2.1 - k * 1.36, 0.95, 0.81, 1.34);
    obstacles.add(x, -0.6, 0.5, 3.35);
  }
  for (let k = 0; k < 4; k++) block(29.9 + k * 1.4, ay + 0.46, -4.1, 1.38, 4.2, 0.95);
  obstacles.add(32, -4.1, 2.8, 0.5);
  block(ax, ay + 2.75, -0.6, 5.9, 0.6, 6.3);
  box(structures, 5.7, 0.1, 6, moss, ax, ay + 3.1, -0.6);
  const statue = archiveSentinel(swatches[1], mat('#566e60', { roughness: 0.72, flatShading: false }), brass);
  statue.position.set(26, height(26, 4) + 1.75, 4);
  scene.add(statue);
  action(
    statue,
    () => 'Examine sentinel',
    () =>
      game.note(
        'Sentinel inscription',
        '“First came the leaf, then the water that nourished it, and last the sun that made it grow.”',
      ),
  );
  let sequence = 0;
  const glyphs = ['Leaf', 'Wave', 'Sun'];
  const gate = box(scene, 3.7, 3.3, 0.45, mat('#57675d'), 32, ay + 1.33, 3);
  gate.visible = !game.has('seal');
  mesh(gate, new T.TorusGeometry(0.69, 0.055, 5, 24), brass, 0, 0.12, 0.255);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    beam(
      gate,
      [Math.cos(a) * 0.79, 0.12 + Math.sin(a) * 0.79, 0.25],
      [Math.cos(a) * 1.08, 0.12 + Math.sin(a) * 1.08, 0.25],
      0.027,
      brass,
    );
  }
  obstacles.add(32, 3, 1.85, 0.25, () => gate.visible);
  for (let i = 0; i < 3; i++) {
    let x = 28 + i * 2.8,
      z = 8,
      y = height(x, z);
    block(x, y + 0.48, z, 0.92, 1, 0.92);
    const sw = archiveGlyph(i, brass, slate);
    sw.position.set(x, y + 1.18, z);
    scene.add(sw);
    action(
      sw,
      () => `Touch ${glyphs[i].toLowerCase()} glyph`,
      () => {
        if (!gate.visible) return game.tell('Archive open', 'The three glyphs are aligned.');
        if (i === sequence) {
          sequence++;
          game.tell('Glyph aligned', `${glyphs[i]} · ${sequence} of 3`);
          if (sequence === 3) {
            game.collect('seal', 'Archive seal');
            gate.visible = false;
          }
        } else {
          sequence = 0;
          game.tell('Sequence reset', 'The sentinel holds the inscription.');
        }
      },
    );
  }
  const treasure = relic('astrolabe', 'Gilded astrolabe', 32, ground(32, -1) + 1.1, -1);
  const ta = interactives.find((a) => a.obj === treasure),
    original = ta.use;
  ta.use = () =>
    gate.visible
      ? game.tell('Sealed treasure', 'Align the three glyphs to release the astrolabe.')
      : original();
  relic('seed', 'Amber seed', -60, height(-60, 48) + 1.02, 48);
  lantern(-58, height(-58, 50), 50);
  // House interiors retain working doors and shutters; wall segments have individual collisions.
  function cladding(name, tint) {
    const normalMap = surfaceTexture(name + '-normal');
    normalMap.colorSpace = T.NoColorSpace;
    return mat(tint, { map: surfaceTexture(name), normalMap, flatShading: false });
  }
  const plaster = cladding('plaster_stone_wall_02', '#f0e4cb');
  const roof = cladding('roof_slates_02', '#a9b2b5');
  const glass = mat('#66877e', { metalness: 0.62, roughness: 0.17, flatShading: false });

  function house(x, z, s, keeper = false) {
    const y = height(x, z),
      w = 6 * s,
      d = 5.2 * s,
      h = 3.8 * s;

    function wall(cx, cz, ww, dd, hgt = h, cy = y + hgt / 2) {
      const panel = box(structures, ww, hgt, dd, plaster, cx, cy, cz);
      const { position, normal, uv } = panel.geometry.attributes;
      for (let i = 0; i < uv.count; i++) {
        const u = Math.abs(normal.getX(i)) > 0.5 ? position.getZ(i) + cz : position.getX(i) + cx;
        uv.setXY(i, u * 0.32, (position.getY(i) + cy) * 0.32);
      }
      obstacles.add(cx, cz, ww / 2, dd / 2, undefined, cy - hgt / 2, cy + hgt / 2);
    }
    wall(x - w / 2, z, 0.28, d);
    wall(x + w / 2, z, 0.28, d);
    wall(x, z - d / 2, w, 0.3);
    let half = (w - 1.85) / 2;
    for (let side of [-1, 1]) wall(x + side * (w / 2 - half / 2), z + d / 2, half, 0.25);
    wall(x, z + d / 2, 1.85, 0.26, h - 2.85, y + 2.85 + (h - 2.85) / 2);
    for (const side of [-1, 1]) {
      let m = box(structures, w * 0.63, 0.24, d + 1.45, roof, x + side * w * 0.25, y + h + 0.77, z);
      m.rotation.z = -side * 0.47;
      const { position, uv } = m.geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getZ(i) * 0.37, side * position.getX(i) * 0.37);
      const slopeLength = w * 0.63,
        eave = slopeLength * 0.5;
      for (let f = -(d + 1.45) * 0.5 + 0.13; f < (d + 1.45) * 0.5; f += 0.27) {
        const tile = box(
          cottages,
          0.38,
          0.055,
          0.261,
          roof,
          m.position.x + side * eave * Math.cos(0.47),
          m.position.y - eave * Math.sin(0.47) + 0.115,
          z + f,
        );
        tile.rotation.z = m.rotation.z;
      }
      for (let zz of [z - d / 2, z + d / 2])
        box(structures, 0.25, h + 0.1, 0.28, bark, x + side * w * 0.5, y + h / 2, zz);
    }
    box(structures, w + 0.2, 0.22, d + 0.3, wood, x, y + h, z);
    box(structures, 0.9, 2.7, 0.95, stone, x + w * 0.27, y + h + 1.5, z - 1);
    cottageJoinery(cottages, x, y, z, w, h, d, wood, plank, glass, plaster, swatches[3]);
    let door = new T.Group();
    door.position.set(x - 0.92, y, z + d / 2 + 0.18);
    scene.add(door);
    box(door, 1.82, 2.84, 0.15, wood, 0.91, 1.42, 0);
    for (let j = 0; j < 5; j++) box(door, 0.03, 2.72, 0.02, bark, 0.17 + j * 0.35, 1.43, 0.09);
    mesh(door, new T.SphereGeometry(0.09, 20, 14), brass, 1.55, 1.35, 0.13);
    for (const dy of [0.53, 2.34]) {
      box(door, 0.68, 0.09, 0.045, dark, 0.35, dy, 0.099);
      for (const dx of [0.14, 0.42, 0.6])
        mesh(door, new T.SphereGeometry(0.028, 10, 6), brass, dx, dy, 0.126);
    }
    bake(door);
    let ds = {
      group: door,
      open: false,
    };
    hinges.push(ds);
    obstacles.add(x, z + d / 2, 0.92, 0.2, () => !ds.open);
    action(
      door,
      () => (ds.open ? 'Close cottage door' : 'Open cottage door'),
      () => {
        ds.open = !ds.open;
        game.sound();
      },
    );
    let win = new T.Group();
    win.position.set(x + w / 2 + 0.17, y + 1.75, z - 0.6);
    scene.add(win);
    box(win, 0.12, 1.4, 1.2, slate, 0, 0.35, 0.6);
    box(win, 0.17, 1.5, 0.08, wood, 0, 0.35, 0.6);
    for (let j = 0; j < 8; j++)
      box(win, 0.07, 0.117, 1.1, plank, 0.082, -0.24 + j * 0.168, 0.6).rotation.z = -0.23;
    bake(win);
    let ws = {
      group: win,
      open: false,
    };
    hinges.push(ws);
    action(
      win,
      () => (ws.open ? 'Close shutter' : 'Open shutter'),
      () => {
        ws.open = !ws.open;
        game.sound();
      },
    );
    box(structures, 0.1, 1.34, 1.14, dark, x + w / 2 + 0.16, y + 2.1, z);
    deferred.push({
      x,
      z,
      build() {
        box(structures, w - 0.2, 0.09, d - 0.2, plank, x, y + 0.015, z);
        const barrel = mesh(
          structures,
          new T.CylinderGeometry(0.42, 0.39, 0.95, 12),
          wood,
          x + w * 0.27,
          y + 0.48,
          z - d * 0.3,
        );
        for (let by of [-0.27, 0.27])
          mesh(barrel, new T.CylinderGeometry(0.435, 0.43, 0.07, 12), dark, 0, by, 0);
        box(structures, 1.8, 0.12, 0.55, plank, x - w * 0.25, y + 1.55, z - d * 0.43);
        if (keeper) {
          box(structures, 2.1, 0.15, 1, plank, x, y + 0.95, z - 0.85);
          for (let sx of [-0.85, 0.85])
            for (let sz of [-0.33, 0.33])
              box(structures, 0.14, 1, 0.14, wood, x + sx, y + 0.48, z - 0.85 + sz);
          const note = box(scene, 0.72, 0.05, 0.52, paper, x, y + 1.05, z - 0.85);
          action(
            note,
            () => 'Read keeper’s log',
            () => {
              game.collect('log', 'Keeper’s log');
              game.note(
                'The keeper’s log',
                'Day 38. We hid the star chart by the waterfall. If the archive falls silent, ask the sentinel how the world began. — E. Alder',
              );
            },
          );
        }
      },
    });
  }
  house(76, -42, 1, true);
  house(86, -55, 0.9);
  house(67, -56, 0.88);
  house(91, -35, 1.1);
  lantern(78, height(78, -37), -37);
  // A real open grotto is formed by overlapping rock piers and a lintel.
  const crag = mat('#a1a299', { map: surfaceTexture('rock_face_03'), flatShading: false });
  crag.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 cliffPoint; varying vec3 cliffNormal;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      cliffPoint = (modelMatrix * vec4(position,1.)).xyz;
      cliffNormal = normalize(normalMatrix * normal);`,
    );
    s.fragmentShader = 'varying vec3 cliffPoint; varying vec3 cliffNormal;\n' + s.fragmentShader;
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 axis = pow(abs(inverseTransformDirection(normalize(cliffNormal), viewMatrix)), vec3(4.));
       axis /= max(.001,axis.x + axis.y + axis.z);
       vec3 p = cliffPoint * .29;
       vec3 grain = texture2D(map,p.zy).rgb*axis.x + texture2D(map,p.xz).rgb*axis.y + texture2D(map,p.xy).rgb*axis.z;
       float banks = abs(cliffPoint.x + 38.4 + .32*sin(cliffPoint.y*.54));
       float wet = (1.-smoothstep(2.5,4.3,banks)) * smoothstep(-79.5,-76.5,cliffPoint.z);
       diffuseColor.rgb *= (.34 + 3.9 * grain) * mix(vec3(1.),vec3(.43,.52,.51),wet);`,
    );
  };

  function cragRock(x, y, z, sx, sy, sz, collide = true) {
    // The outcrop is a closed volume; anchor its talus foot in the sloping
    // bank. The roof alone stays clear underneath for the walk-in chamber.
    for (const [parent, detail] of [
      [grotto, 32],
      [reflectedStone, 4],
    ]) {
      const geometry = new T.SphereGeometry(1, detail * 3, detail * 2);
      const vertices = geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const px = vertices.getX(i),
          py = vertices.getY(i),
          pz = vertices.getZ(i);
        const block = Math.pow(1 / Math.max(0.01, px ** 4 + py ** 4 + pz ** 4), 0.22);
        const strata = 0.043 * Math.sin(py * 19 + px * 3.5 + x) + 0.044 * Math.sin(py * 8 + pz * 2);
        const scale = block * (0.96 + strata + 0.22 * (noise(px * 4 + x, pz * 5 + py * 2 + z) - 0.5));
        const dx = (px * scale + 0.09 * py) * sx,
          dz = pz * scale * sz;
        let dy = (py * scale + px * 0.065) * sy;
        if (collide && py < 0) dy -= Math.max(0, y - sy - height(x + dx, z + dz) + 1) * -py;
        vertices.setXYZ(i, dx, dy, dz);
      }
      geometry.computeVertexNormals();
      mesh(parent, geometry, crag, x, y, z);
    }
    if (collide) {
      const face = mesh(grotto, nature.Cliff.geometry, nature.Cliff.material, x, y, z + sz * 0.87);
      face.name = 'Grotto cliff';
      face.scale.set(sx * 0.7, sy * 0.63, sz * 0.25);
    }
    if (collide) obstacles.add(x, z, sx * 0.7, sz * 0.7, undefined, y - sy, y + sy);
  }
  const cy = height(-51, -69);
  cragRock(-58.5, cy + 2, -72, 5.3, 7.5, 6);
  cragRock(-43.8, cy + 2, -72, 5, 7.5, 6);
  cragRock(-51, cy + 8.1, -73, 10.2, 3, 7, false);
  cragRock(-51, cy + 2, -82, 9.8, 8.3, 4);
  cragRock(-64, cy + 1, -78, 8, 9, 10);
  cragRock(-67, cy - 1, -70, 8, 6, 8);
  lantern(-54, ground(-54, -67), -67);
  relic('chart', 'Star chart', -51, ground(-51, -74) + 1.1, -74);
  let wx = -39,
    wz = -77,
    wy = height(wx, wz);
  cragRock(wx - 3, wy + 4, wz - 1, 7, 12, 5);
  waterfall(scene, grotto, game.sky);
  bake(structures);
  for (const object of [structures, boat, gate])
    object.traverse((part) => part.layers.enable(REFLECTION_LAYER));
  for (const part of boat.children) part.layers.set(REFLECTION_LAYER);
  boat.add(skiffHull(wood, plank, brass));
  const updateWake = skiffWake(scene, game.sky);
  const oars = [-1, 1].map((side) => {
    const pivot = new T.Group();
    boat.add(pivot);
    pivot.position.set(side * 0.96, 0.645, 0.19);
    beam(pivot, [-side * 0.64, 0, 0], [side * 1.46, 0, 0], 0.032, wood, 0.028, 14);
    const blade = mesh(pivot, new T.SphereGeometry(1, 20, 12), plank, side * 1.57, 0, 0);
    blade.scale.set(0.34, 0.112, 0.028);
    return pivot;
  });
  bake(reflectedStone);
  reflectedStone.traverse((part) => {
    part.layers.set(REFLECTION_LAYER);
    part.castShadow = false;
  });
  scene.add(reflectedStone);
  structures.add(grotto);
  for (const detail of [stonework, cottages, dock]) {
    bake(detail);
    structures.add(detail);
  }
  return {
    boat,
    interactives,
    solid: structures,
    update(t, dt, position, skiff) {
      for (let i = deferred.length - 1; i >= 0; i--) {
        const asset = deferred[i];
        if (Math.hypot(asset.x - position.x, asset.z - position.z) < 65) {
          asset.build();
          deferred.splice(i, 1);
        }
      }
      for (let f of floaters) {
        f.holder.position.y = f.y + Math.sin(t * 1.8 + f.y) * 0.13;
        f.holder.rotation.y = t * 0.56;
      }
      for (let h of hinges)
        h.group.rotation.y = T.MathUtils.damp(h.group.rotation.y, h.open ? -1.5 : 0, 9, dt);
      boat.position.y = -0.045 + Math.sin(t * 0.73) * 0.032;
      boat.rotation.z = Math.sin(t * 0.56) * 0.019;
      const effort = skiff?.effort ?? 0,
        phase = skiff?.stroke ?? 0;
      updateWake(boat, skiff?.speed ?? 0);
      for (const [i, oar] of oars.entries()) {
        const side = i * 2 - 1;
        oar.rotation.y = -side * (0.57 * (1 - effort) + effort * 0.68 * Math.sin(phase));
        oar.rotation.z = -side * (0.09 + effort * (0.12 + 0.19 * Math.cos(phase)));
      }
    },
  };
}
