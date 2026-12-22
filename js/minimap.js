// The small round map in the corner: it turns with you, shows the trails and the lot line, and marks the places worth finding.
import { LITE, clamp, mix } from './core.js';
import { PATHS, LOT, MARSH, POOLS, YARDS, VAN, state } from './land.js';

const HALF = 350, PX = 1120, K = PX / (HALF * 2);
function sheet() {   // drawn once, north up; the round window then slides and turns over it
  const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'), x = (v) => (v + HALF) * K; g.lineJoin = g.lineCap = 'round';
  const trace = (p, shut) => { g.beginPath(); p.forEach((q, i) => { const [a, b] = Array.isArray(q) ? q : [q.x, q.z]; g[i ? 'lineTo' : 'moveTo'](x(a), x(b)); }); if (shut) g.closePath(); }, line = (p, col, w, dash = [], shut) => { trace(p, shut); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
  g.fillStyle = '#22382a'; g.fillRect(0, 0, PX, PX); trace(LOT, true); g.fillStyle = '#2e4a35'; g.fill();
  g.fillStyle = '#4d5f3b'; for (const [a, b, d, e] of YARDS) g.fillRect(x(a), x(d), (b - a) * K, (e - d) * K);
  trace(MARSH, true); g.fillStyle = '#5b6a3a'; g.fill(); line(PATHS.creek, '#4f8299', 3); for (const p of POOLS) { trace(p.p, true); g.fillStyle = '#4f8299'; g.fill(); }
  for (const k of ['west', 'east', 'cross']) line(PATHS[k], '#b99f78', 3.4, [7, 6]); line(PATHS.drive, '#e2d3ae', 5.5); line(PATHS.hwy, '#8d8a83', 14); line(PATHS.hwy, '#d9b64a', 1.4); line(LOT, '#d4566a', 2.6, [], true);
  return c;
}
export class MiniMap {
  /** points: { id, x, z, mark } where mark is one of the hovering markers, or nothing for the quieter places */
  constructor(canvas, points) { this.c = canvas; this.g = canvas.getContext('2d'); this.points = points; this.base = sheet(); this.on = true; this.range = 75; this.was = ''; }
  draw(x, z, yaw, up, found, dt, who) {
    this.range = mix(this.range, clamp(75 + up * 2.4, 75, 320), 1 - Math.exp(-dt * 3));
    const css = this.c.clientWidth; if (!this.on || !css) return; const key = [x.toFixed(1), z.toFixed(1), yaw.toFixed(3), this.range.toFixed(1), css, found.size, state.house, who ? who.x.toFixed(1) + who.z.toFixed(1) : '', this.points.map((p) => (p.mark && p.mark.done ? 1 : 0)).join('')].join(); if (key === this.was) return; this.was = key;
    const r = Math.min(devicePixelRatio || 1, LITE ? 2 : 2.5), n = Math.round(css * r); if (this.c.width !== n) this.c.width = this.c.height = n;
    const g = this.g, h = css / 2, R = h - 2, k = R / this.range, s = Math.sin(yaw), c = Math.cos(yaw), at = (a, b) => { const dx = (a - x) * k, dz = (b - z) * k; return [dx * c - dz * s, dx * s + dz * c]; };
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, css, css); g.save(); g.translate(h, h); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip(); g.fillStyle = '#22382a'; g.fill();
    g.save(); g.rotate(yaw); g.scale(k / K, k / K); g.drawImage(this.base, -(x + HALF) * K, -(z + HALF) * K); if (state.house) { g.fillStyle = '#c05a45'; g.fillRect((119 - x) * K, (-80.5 - z) * K, 9 * K, 6 * K); } { g.save(); g.translate((VAN.x) * K + HALF * K - (x + HALF) * K, (VAN.z - z) * K); g.rotate(-VAN.turn); const e = Math.max(1, 1.5 * K / k * .6); g.fillStyle = '#e6e9ec'; g.strokeStyle = '#22281c'; g.lineWidth = .7 * K / k; g.fillRect(-3.4 * K * e / 1.5, -1.5 * K * e / 1.5, 6.8 * K * e / 1.5, 3 * K * e / 1.5); g.strokeRect(-3.4 * K * e / 1.5, -1.5 * K * e / 1.5, 6.8 * K * e / 1.5, 3 * K * e / 1.5); g.restore(); } g.restore();
    for (const p of this.points) if (!p.mark) { const [a, b] = at(p.x, p.z); if (Math.hypot(a, b) > R - 3) continue; const f = found.has(p.id); g.globalAlpha = f ? .95 : .6; g.beginPath(); g.arc(a, b, 2.6, 0, 7); g.lineWidth = 1.3; g.strokeStyle = '#f6ecd2'; g.stroke(); if (f) { g.fillStyle = '#f6ecd2'; g.fill(); } }
    if (who) { const [a, b] = at(who.x, who.z); if (Math.hypot(a, b) < R - 3) { g.globalAlpha = 1; g.beginPath(); g.arc(a, b, 3.1, 0, 7); g.fillStyle = '#8fd0ff'; g.strokeStyle = '#14202a'; g.lineWidth = 1.3; g.fill(); g.stroke(); } }   // James
    g.globalAlpha = 1; for (const p of this.points) if (p.mark) {   // the marked places hold on to the rim until they have been reached
      let [a, b] = at(p.x, p.z); const l = Math.hypot(a, b), rim = R - 7, done = p.mark.done; if (l > rim) { if (done) continue; a *= rim / l; b *= rim / l; }
      g.beginPath(); g.moveTo(a, b + 5); g.lineTo(a - 5, b - 4); g.lineTo(a + 5, b - 4); g.closePath(); g.lineWidth = 1.4; g.lineJoin = 'round'; g.strokeStyle = done ? '#f0c65a' : '#22281c'; g.fillStyle = done ? 'rgba(20,30,22,.6)' : '#f0c65a'; g.fill(); g.stroke();
    }
    g.beginPath(); g.moveTo(0, -7.5); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#1b241d'; g.lineWidth = 1.5; g.stroke(); g.fill(); g.restore();
    g.beginPath(); g.arc(h, h, R, 0, 7); g.lineWidth = 2; g.strokeStyle = 'rgba(246,236,210,.5)'; g.stroke();
    const nx = h + Math.sin(yaw) * (R - 8), ny = h - Math.cos(yaw) * (R - 8); g.font = '700 11px "National Park", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(20,30,22,.85)'; g.strokeText('N', nx, ny); g.fillStyle = '#f6ecd2'; g.fillText('N', nx, ny);
  }
}
