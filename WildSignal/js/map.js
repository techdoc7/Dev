import { height, sites, paths } from './land.js';
export class SurveyMap {
  constructor() {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = 320;
    const ctx = this.base.getContext('2d'),
      im = ctx.createImageData(320, 320);
    for (let j = 0; j < 320; j++)
      for (let i = 0; i < 320; i++) {
        let h = height(i - 160, j - 160),
          k = (j * 320 + i) * 4,
          water = h < 0,
          contour = Math.floor(h / 1.7) !== Math.floor(height(i - 159, j - 160) / 1.7),
          col = water ? [37, 75, 76] : contour ? [109, 118, 88] : [61 + h * 0.8, 78 + h * 0.7, 63 + h * 0.45];
        for (let a = 0; a < 3; a++) im.data[k + a] = col[a];
        im.data[k + 3] = 255;
      }
    ctx.putImageData(im, 0, 0);
    ctx.strokeStyle = '#b29f6f';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([2, 2]);
    for (const path of paths) {
      ctx.beginPath();
      path.forEach(([x, z], i) => (i ? ctx.lineTo(x + 160, z + 160) : ctx.moveTo(x + 160, z + 160)));
      ctx.stroke();
    }
  }
  draw(canvas, player, record, full = false) {
    const c = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height,
      scale = full ? 2.3 : 1.65,
      cx = full ? 5 : player.p.x,
      cz = full ? -2 : player.p.z;
    const mx = (x) => (x - cx) * scale + w / 2,
      mz = (z) => (z - cz) * scale + h / 2;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#25372f';
    c.fillRect(0, 0, w, h);
    c.drawImage(this.base, mx(-160), mz(-160), 320 * scale, 320 * scale);
    for (const s of sites) {
      const x = mx(s.x),
        y = mz(s.z);
      c.strokeStyle = s.id === record.target ? '#ffda79' : '#dbcda6';
      c.fillStyle = record.discovered.has(s.id) ? '#ccbb7f' : '#3c5148';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y - 4);
      c.lineTo(x + 4, y);
      c.lineTo(x, y + 4);
      c.lineTo(x - 4, y);
      c.closePath();
      c.fill();
      c.stroke();
      if (full) {
        c.font = '15px sans-serif';
        c.fillStyle = '#f2ebce';
        c.shadowColor = '#172a23';
        c.shadowBlur = 3;
        c.fillText(s.name, x + 9, y + 5);
        c.shadowBlur = 0;
      }
    }
    c.save();
    c.translate(mx(player.p.x), mz(player.p.z));
    c.rotate(-player.yaw);
    c.fillStyle = '#f7dfa0';
    c.strokeStyle = '#22342d';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(6, 7);
    c.lineTo(0, 4);
    c.lineTo(-6, 7);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    c.fillStyle = '#f3e7ba';
    c.font = 'bold 12px monospace';
    c.textAlign = 'center';
    c.fillText('N', w / 2, 17);
    c.textAlign = 'left';
  }
}
