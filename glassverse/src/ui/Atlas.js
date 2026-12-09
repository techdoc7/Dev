import { REGIONS, LANDMARKS, DISCOVERIES, regionById } from '../../shared/world.js';
import { ROUTES, bedHeight } from '../environments/geography.js';
import { walkingRoute } from '../systems/Navigation.js';
import { icon } from './icons.js';

const px = (x) => ((x + 405) * 0.765 + 8).toFixed(1),
  py = (z) => ((z + 485) * 0.531 + 10).toFixed(1),
  point = (x, z) => `${px(x)},${py(z)}`;
let relief = '';
function contours() {
  if (relief) return relief;
  const path = [],
    step = 7;
  for (const h of [-7, -6, -5, -2, 0, 2, 4, 5.5, 7, 9, 12, 16, 20, 25, 31, 37, 43, 49]) {
    let d = '';
    for (let x = -405; x < 397; x += step)
      for (let z = -485; z < 350; z += step) {
        const v = [
            [x, z],
            [x + step, z],
            [x + step, z + step],
            [x, z + step],
          ],
          samples = v.map(([x, z]) => bedHeight(x, z));
        const cross = [];
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if (samples[i] < h === samples[j] < h) continue;
          const f = (h - samples[i]) / (samples[j] - samples[i]);
          cross.push(point(v[i][0] + (v[j][0] - v[i][0]) * f, v[i][1] + (v[j][1] - v[i][1]) * f));
        }
        if (cross.length >= 2) d += `M${cross[0]}L${cross[1]}`;
        if (cross.length === 4) d += `M${cross[2]}L${cross[3]}`;
      }
    path.push(
      `<path d="${d}" fill="none" stroke="${h < 0 ? '#406b68' : '#7d9380'}" opacity="${h === 0 ? 0.75 : 0.26}" stroke-width="${h === 0 ? 1.4 : 0.8}"/>`,
    );
  }
  relief = path.join('');
  return relief;
}
export function atlas(ui) {
  const { app, body } = ui,
    p = app.player.position,
    nav = app.navigation;
  let selected = nav.target || LANDMARKS.find((l) => l.region === app.region);
  body.innerHTML = `<div class="atlas-layout"><div class="atlas-paper"><div class="chart-id">GV / TOPOGRAPHIC SURVEY <span>1 : 8 000</span></div><svg class="atlas-map" viewBox="0 0 630 470" role="group" aria-label="Connected world map"><defs><pattern id="grid" width="35" height="35" patternUnits="userSpaceOnUse"><path d="M35 0H0V35" fill="none" stroke="#ccdebc" stroke-opacity=".12" stroke-width=".7"/></pattern></defs><rect width="630" height="470" fill="url(#grid)"/>${contours()}<g fill="none" stroke="#bbd0b7" stroke-width="1.7" opacity=".6">${ROUTES.map((r) => `<polyline points="${r.points.map((q) => point(q[0], q[2])).join(' ')}"/>`).join('')}</g><polyline id="atlas-route" fill="none" stroke="#d9efab" stroke-width="2" stroke-dasharray="4 4"/>${LANDMARKS.map((l) => `<g class="map-pin" data-map-id="${l.id}" tabindex="0" role="button" aria-label="Select ${l.name}" transform="translate(${point(l.x, l.z)})"><circle class="pin-hit" r="17"/><path d="m0-6 6 6-6 6-6-6z"/><circle r="1.8"/><text x="${l.region === 'mountains' ? 6 : 11}" y="${l.region === 'mountains' ? -13 : -8}">${regionById(l.region).name}</text></g>`).join('')}${DISCOVERIES.filter(
    (d) => app.discoveries.found.has(d.id),
  )
    .map(
      (d) =>
        `<circle cx="${px(d.x)}" cy="${py(d.z)}" r="2.4" fill="#eed4a7"><title>${d.name}</title></circle>`,
    )
    .join(
      '',
    )}<g transform="translate(${point(p.x, p.z)})"><circle r="12" stroke="#e2edc055" fill="#cbdf9d1a"/><path d="m0-7 4.5 11L0 2l-4.5 2z" fill="#dcefad" transform="rotate(${(-app.player.yaw * 180) / Math.PI})"/><text x="13" y="3" class="you-label">YOU</text></g><g transform="translate(587,405)" stroke="#bbccb5" fill="none"><path d="m0-13 4 11-4-3-4 3z"/><text y="-20" class="north-label" text-anchor="middle">N</text></g></svg><div class="atlas-legend"><span><b></b>Your position</span><span><i></i>Landmark</span><span><em></em>Pathway</span></div></div><div class="atlas-detail"></div></div>`;
  function choose(l) {
    selected = l;
    body
      .querySelectorAll('.map-pin')
      .forEach((n) => n.classList.toggle('chosen', n.dataset.mapId === l.id));
    body.querySelector('#atlas-route').setAttribute(
      'points',
      walkingRoute(p, l)
        .map((n) => point(n.x, n.z))
        .join(' '),
    );
    const r = regionById(l.region),
      count = DISCOVERIES.filter((d) => d.region === r.id && app.discoveries.found.has(d.id)).length;
    body.querySelector('.atlas-detail').innerHTML =
      `<span class="eyebrow">REGION DIRECTORY</span><select aria-label="Select region">${REGIONS.map((v) => `<option value="${v.id}" ${r.id === v.id ? 'selected' : ''}>${v.number} · ${v.name}</option>`).join('')}</select><span class="atlas-sigil">${icon(['explore', 'leaf', 'sunset', 'layers', 'prism', 'moon'][Number(r.number) - 1], 36)}</span><span class="eyebrow">SECTOR ${r.number} / 06</span><h3>${r.name}</h3><p>${r.description}</p><dl><div><dt>Landmark</dt><dd>${l.name}</dd></div><div><dt>Distance</dt><dd>${Math.round(Math.hypot(p.x - l.x, p.z - l.z))} m</dd></div><div><dt>Field notes</dt><dd>${count} / 4</dd></div></dl><button class="accent-button" id="plot-route">${icon('route', 15)} ${nav.target === l ? 'Resume route' : 'Set waypoint'} ${icon('arrow', 14)}</button>`;
    body.querySelector('.atlas-detail select').onchange = (e) =>
      choose(LANDMARKS.find((v) => v.region === e.target.value));
    body.querySelector('#plot-route').onclick = () => {
      app.navigate(selected.id);
      ui.close();
    };
  }
  body.querySelectorAll('[data-map-id]').forEach((n) => {
    const select = () => choose(LANDMARKS.find((l) => l.id === n.dataset.mapId));
    n.onclick = select;
    n.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select();
      }
    };
  });
  choose(selected);
}
