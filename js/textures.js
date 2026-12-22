// Every picture used in the scene is painted here at load time: ground, bark, boards, leaves.
import * as THREE from 'three';
import { rng, clamp, mix, smooth } from './core.js';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.round(clamp(v * k, 0, 255))).join()})`;
let ANISO = 8;

/** tiling value noise, fx by fy cells across the picture */
export function tileNoise(w, h, fx, fy, oct, seed) {
  const out = new Float32Array(w * h); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const r = rng(seed + o * 17), L = new Float32Array(fx * fy).map(() => r());
    for (let y = 0; y < h; y++) {
      const gy = y / h * fy, y0 = gy | 0, y1 = (y0 + 1) % fy; let ty = gy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const gx = x / w * fx, x0 = gx | 0, x1 = (x0 + 1) % fx; let tx = gx - x0; tx = tx * tx * (3 - 2 * tx);
        out[y * w + x] += amp * mix(mix(L[y0 * fx + x0], L[y0 * fx + x1], tx), mix(L[y1 * fx + x0], L[y1 * fx + x1], tx), ty);
      }
    }
    tot += amp; amp *= .5; fx *= 2; fy *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function tex(data, w, h, srgb) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true; return t;
}
function normals(H, w, h, k) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * k, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
    d[i * 4] = (-dx * l * .5 + .5) * 255; d[i * 4 + 1] = (-dy * l * .5 + .5) * 255; d[i * 4 + 2] = (l * .5 + .5) * 255; d[i * 4 + 3] = clamp(H[i]) * 255;
  }
  return tex(d, w, h, false);
}
/** a colour painting and a height painting made with the same strokes, wrapped at the edges */
class Tile {
  constructor(n) { this.n = n; this.c = canvas(n).getContext('2d', { willReadFrequently: true }); this.h = canvas(n).getContext('2d', { willReadFrequently: true }); for (const g of [this.c, this.h]) g.lineCap = 'round'; }
  noise(f) { const n = this.n, a = this.c.createImageData(n, n), b = this.h.createImageData(n, n); for (let i = 0; i < n * n; i++) { const [r, g, bl, h] = f(i); a.data.set([r, g, bl, 255], i * 4); b.data.set([h * 255, h * 255, h * 255, 255], i * 4); } this.c.putImageData(a, 0, 0); this.h.putImageData(b, 0, 0); }
  each(x, y, r, f) { const n = this.n; for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) { if (x + ox < -r || x + ox > n + r || y + oy < -r || y + oy > n + r) continue; for (const g of [this.c, this.h]) { g.save(); g.translate(x + ox, y + oy); f(g, g === this.h); g.restore(); } } }
  out(k) { const n = this.n, a = this.c.getImageData(0, 0, n, n).data, b = this.h.getImageData(0, 0, n, n).data, H = new Float32Array(n * n); for (let i = 0; i < n * n; i++) H[i] = b[i * 4] / 255; return { map: tex(new Uint8Array(a.buffer), n, n, true), normalMap: normals(H, n, n, k) }; }
}

function litter() {
  const n = 1024, T = new Tile(n), r = rng(3), A = tileNoise(n, n, 8, 8, 5, 1), B = tileNoise(n, n, 40, 40, 3, 2);
  T.noise((i) => { const k = .55 + A[i] * .55 + (B[i] - .5) * .5; return [70 * k, 50 * k, 34 * k, .25 + A[i] * .25]; });
  const cols = [[128, 92, 56], [96, 66, 40], [150, 116, 74], [66, 46, 30], [112, 70, 38], [84, 78, 44]];
  for (let i = 0; i < 9500; i++) {
    const a = r() * 6.28, l = 9 + r() * 13, c = cols[r() * cols.length | 0], k = .55 + r() * .7, z = .3 + i / 9500 * .5;
    T.each(r() * n, r() * n, 24, (g, h) => { g.rotate(a); g.strokeStyle = h ? rgb([255, 255, 255], z) : rgb(c, k); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, 2, l / 2, 0); g.stroke(); });
  }
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.28, l = 30 + r() * 90, w = 2 + r() * 4, k = .6 + r() * .6;
    T.each(r() * n, r() * n, 70, (g, h) => { g.rotate(a); g.strokeStyle = h ? '#fff' : rgb([92, 74, 58], k); g.lineWidth = w; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(0, l * .05); g.lineTo(l / 2, -l * .03); g.stroke(); if (!h) { g.strokeStyle = 'rgba(190,170,140,.35)'; g.lineWidth = w * .3; g.stroke(); } });
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    T.each(r() * n, r() * n, 30, (g, h) => { g.rotate(a); g.fillStyle = h ? '#fff' : '#6a452a'; g.beginPath(); g.ellipse(0, 0, 17, 9, 0, 0, 7); g.fill(); for (let y = -1; y < 2; y++) for (let x = -3; x < 4; x++) { g.fillStyle = h ? '#aaa' : (x + y) & 1 ? '#8a6038' : '#4b2f1b'; g.beginPath(); g.ellipse(x * 4.5 + (y & 1) * 2, y * 5, 2.6, 2.2, 0, 0, 7); g.fill(); } });
  }
  return T.out(4);
}
function gravel() {
  const n = 1024, T = new Tile(n), r = rng(9), A = tileNoise(n, n, 6, 6, 6, 5), B = tileNoise(n, n, 90, 90, 2, 6);
  T.noise((i) => { const k = .7 + A[i] * .5 + (B[i] - .5) * .35; return [112 * k, 90 * k, 68 * k, .2 + A[i] * .25 + B[i] * .1]; });
  for (let i = 0; i < 3200; i++) {
    const s = 2 + Math.pow(r(), 4) * 17, a = r() * 6.28, e = .6 + r() * .4, w = r(), c = [mix(118, 150, w), mix(108, 140, w), mix(94, 130, w)], k = .55 + r() * .6, pts = Array.from({ length: 8 }, () => .8 + r() * .35);
    T.each(r() * n, r() * n, 24, (g, h) => {
      g.rotate(a); const p = (m) => { g.beginPath(); pts.forEach((q, j) => { const t = j / 8 * 6.283; g[j ? 'lineTo' : 'moveTo'](Math.cos(t) * s * q * m, Math.sin(t) * s * e * q * m); }); g.closePath(); g.fill(); };
      if (h) { for (let m = 1; m > .2; m -= .2) { g.fillStyle = rgb([255, 255, 255], .4 + (1 - m) * .6); p(m); } } else { g.fillStyle = 'rgba(30,20,12,.55)'; p(1.18); g.fillStyle = rgb(c, k); p(1); g.fillStyle = rgb(c, k * 1.12); p(.6); }
    });
  }
  return T.out(5);
}
function turf() {
  const n = 1024, T = new Tile(n), r = rng(21), A = tileNoise(n, n, 7, 7, 5, 11);
  T.noise((i) => { const k = .5 + A[i] * .7; return [66 * k, 62 * k, 34 * k, .2 + A[i] * .2]; });
  for (let i = 0; i < 15000; i++) {
    const a = -1.57 + (r() - .5) * 2.6, l = 9 + r() * 22, w = r(), c = [mix(74, 156, w * w), mix(92, 138, w), mix(36, 72, w)], k = .5 + r() * .65, z = .25 + i / 15000 * .7;
    T.each(r() * n, r() * n, 34, (g, h) => { g.rotate(a); g.strokeStyle = h ? rgb([255, 255, 255], z) : rgb(c, k); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, 3, l, 0); g.stroke(); });
  }
  return T.out(3);
}
function bark(kind) {
  const w = 512, h = 1024, d = new Uint8Array(w * h * 4), H = new Float32Array(w * h);
  const S = { fir: [13, 3], cedar: [26, 2], alder: [5, 8] }[kind];
  const a = tileNoise(w, h, S[0], S[1], 5, 31), b = tileNoise(w, h, S[0] * 2, S[1] * 2, 4, 37), f = tileNoise(w, h, 60, 60, 3, 41), pz = tileNoise(w, h, 6, 9, 4, 43);
  for (let i = 0; i < w * h; i++) {
    let z, c;
    if (kind === 'alder') {
      const y = (i / w) | 0, len = f[(y * w + (i % w >> 3)) % (w * h)];
      z = .5 + (a[i] - .5) * .4 + (f[i] - .5) * .2 - (len > .72 ? .2 : 0);
      const p = smooth(.42, .58, pz[i]); c = [mix(112, 184, p), mix(108, 180, p), mix(98, 166, p)].map((v) => v * (.72 + z * .5));
    } else {
      const ridge = Math.min(1, Math.abs(a[i] * 2 - 1) * 3.2), r2 = Math.min(1, Math.abs(b[i] * 2 - 1) * 3);
      z = clamp(ridge * .55 + r2 * .3 + f[i] * .25);
      const hi = kind === 'fir' ? [124, 104, 86] : [142, 104, 78], lo = kind === 'fir' ? [66, 50, 40] : [82, 50, 36];
      c = hi.map((v, j) => mix(lo[j], v, smooth(-.05, .75, z)) * (.75 + pz[i] * .5));
    }
    H[i] = z; d.set([c[0], c[1], c[2], 255].map((v) => clamp(v, 0, 255)), i * 4);
  }
  return { map: tex(d, w, h, true), normalMap: normals(H, w, h, kind === 'alder' ? 2 : kind === 'fir' ? 5 : 4) };
}
/** boards running up the picture; `n` boards across 1 unit of u */
function boards(n, base, vary, grain, gap, seed, gray = 0) {
  const w = 512, h = 1024, d = new Uint8Array(w * h * 4), H = new Float32Array(w * h), r = rng(seed);
  const tone = Array.from({ length: n }, () => [1 + (r() - .5) * vary, r() * 999 | 0, r()]);
  const G = tileNoise(w, h, 64, 3, 4, seed), F = tileNoise(w, h, 12, 2, 4, seed + 1), P = tileNoise(w, h, 5, 5, 4, seed + 2);
  const knots = Array.from({ length: n * 2 }, () => [r() * w, r() * h, 4 + r() * 6]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = x / w * n, b = u | 0, fu = u - b, t = tone[b], j = ((y + t[1]) % h) * w + x;
    let kd = 9; for (const k of knots) { const q = Math.hypot((x - k[0]) * 1.5, (y - k[1]) * .7) / k[2]; if (q < kd) kd = q; }
    const ring = kd < 4 ? Math.sin(kd * 7) * .12 * (1 - kd / 4) - (kd < 1 ? .3 : 0) : 0;
    let k = t[0] * (1 - grain * .5 + grain * G[j] + grain * .8 * (F[j] - .5) + ring);
    const e = Math.min(fu, 1 - fu) * w / n, edge = smooth(gap * .3, gap, e); k *= mix(.28, 1, edge);
    const g = gray * smooth(.3, .7, P[i] + (t[2] - .5) * .4), l = (base[0] + base[1] + base[2]) / 3 * 1.05;
    d.set([mix(base[0], l, g) * k, mix(base[1], l, g) * k, mix(base[2], l * .97, g) * k, 255].map((v) => clamp(v, 0, 255)), i * 4);
    H[i] = edge * .7 + G[j] * .25;
  }
  return { map: tex(d, w, h, true), normalMap: normals(H, w, h, 2.5) };
}
function plain(base, vary, rough, seed, k = 2) {
  const n = 512, A = tileNoise(n, n, 5, 5, 6, seed), B = tileNoise(n, n, 64, 64, 2, seed + 3), d = new Uint8Array(n * n * 4), H = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { const t = 1 + (A[i] - .5) * vary + (B[i] - .5) * rough; d.set([...base.map((v) => clamp(v * t, 0, 255)), 255], i * 4); H[i] = A[i] * .6 + B[i] * .4; }
  return { map: tex(d, n, n, true), normalMap: normals(H, n, n, k) };
}

// --- cut-out leaf pictures: drawn once, then the empty part is filled with leaf colour so no dark rims show
function cutout(w, h, draw, fill) {
  const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = 'round'; draw(g, w, h);
  const im = g.getImageData(0, 0, w, h).data, d = new Uint8Array(im.length);
  for (let i = 0; i < im.length; i += 4) { const a = im[i + 3]; if (a < 8) { d[i] = fill[0]; d[i + 1] = fill[1]; d[i + 2] = fill[2]; d[i + 3] = 0; } else { d[i] = im[i]; d[i + 1] = im[i + 1]; d[i + 2] = im[i + 2]; d[i + 3] = a; } }
  const t = tex(d, w, h, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
const needles = (g, r, x, y, a, len, nl, cols) => {
  for (let s = 0; s < len; s += 2.6) for (const sd of [-1, 1]) {
    const b = a + sd * (.75 + r() * .35), l = nl * (.75 + r() * .4) * (1 - .35 * s / len), k = .65 + r() * .55, c = cols[r() * cols.length | 0];
    const px = x + Math.cos(a) * s, py = y + Math.sin(a) * s; g.strokeStyle = rgb(c, k + .25 * s / len); g.lineWidth = 2.1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); g.stroke();
  }
};
function firBough() {
  const r = rng(5), cols = [[66, 92, 50], [54, 80, 46], [82, 106, 56], [48, 70, 42]];
  return cutout(1024, 512, (g, w, h) => {
    const m = h / 2, twig = (x, y, a, l, d) => {
      g.strokeStyle = '#5a4632'; g.lineWidth = d ? 1.8 : 2.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      if (d < 1) for (let s = .22; s < .9; s += 36 / Math.max(l, 60)) for (const sd of [-1, 1]) if (r() < .86) twig(x + Math.cos(a) * l * s, y + Math.sin(a) * l * s, a + sd * (.6 + r() * .25), (22 + l * .26) * (1 - s * .5), d + 1);
      needles(g, r, x, y, a, l, 8.5, cols);
    };
    g.strokeStyle = '#4a3626'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, m); g.lineTo(w * .97, m); g.stroke();
    for (let x = 70; x < w * .93; x += 74) for (const sd of [-1, 1]) { const t = x / w, l = (h * .66) * Math.pow(Math.sin(Math.min(1, t * 1.7 + .2) * 1.57), 1.2) * (1 - Math.pow(t, 1.9)) * (.68 + r() * .42) + 26; twig(x + r() * 30, m, sd * (.86 - t * .25 + (r() - .5) * .22), l, 0); }
    needles(g, r, w * .15, m, 0, w * .83, 12, cols);
  }, [62, 86, 48]);
}
/** top half: a living fir bough. Bottom half: a dead one, bare twigs with a little moss */
function poleBough() {
  const r = rng(15), cols = [[70, 98, 50], [58, 86, 46], [90, 116, 58], [50, 74, 42]];
  return cutout(1024, 1024, (g, w) => {
    const h = 512, m = 256, twig = (x, y, a, l, d) => {
      g.strokeStyle = '#5a4632'; g.lineWidth = d ? 1.8 : 2.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      if (d < 1) for (let s = .22; s < .9; s += 38 / Math.max(l, 60)) for (const sd of [-1, 1]) if (r() < .84) twig(x + Math.cos(a) * l * s, y + Math.sin(a) * l * s, a + sd * (.6 + r() * .25), (22 + l * .26) * (1 - s * .5), d + 1);
      needles(g, r, x, y, a, l, 8.5, cols);
    };
    g.strokeStyle = '#4a3626'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, m); g.lineTo(w * .97, m); g.stroke();
    for (let x = 70; x < w * .93; x += 78) for (const sd of [-1, 1]) { const t = x / w, l = (h * .62) * Math.pow(Math.sin(Math.min(1, t * 1.7 + .2) * 1.57), 1.2) * (1 - Math.pow(t, 1.9)) * (.66 + r() * .4) + 26; twig(x + r() * 30, m, sd * (.86 - t * .25 + (r() - .5) * .22), l, 0); }
    needles(g, r, w * .15, m, 0, w * .83, 12, cols); g.clearRect(0, 500, w, 24);
    const M2 = 768, bare = (x, y, a, l, wd, d) => { let X = x, Y = y, A = a; const n = 5; for (let i = 0; i < n; i++) { const k = .55 + r() * .7; A += (r() - .5) * .3; const nx = X + Math.cos(A) * l / n, ny = Math.min(1016, Math.max(526, Y + Math.sin(A) * l / n)); g.strokeStyle = rgb(r() < .3 ? [104, 112, 62] : [96, 82, 68], k); g.lineWidth = Math.max(2.4, wd * (1 - i / n * .6)); g.beginPath(); g.moveTo(X, Y); g.lineTo(nx, ny); g.stroke(); X = nx; Y = ny; if (d < 2 && r() < .85) bare(X, Y, A + (r() < .5 ? -1 : 1) * (.5 + r() * .5), l * (.34 + r() * .25), wd * .5, d + 1); } };
    bare(0, M2, 0, w * .97, 15, 0); for (let i = 0; i < 15; i++) { const x = 60 + i * 58; bare(x, M2, (i & 1 ? -1 : 1) * (.55 + r() * .5), 150 + r() * 170, 6, 1); }
  }, [66, 84, 48]);
}
function cedarSpray() {
  const r = rng(8), cols = [[84, 108, 48], [70, 96, 46], [96, 118, 54]];
  return cutout(1024, 512, (g, w, h) => {
    const m = h / 2, fan = (x, y, a, l, d) => {
      const k = .6 + r() * .5; g.strokeStyle = rgb(cols[r() * 3 | 0], k); g.lineWidth = [7, 6, 5.5, 5][d]; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5 + 3, x + Math.cos(a) * l, y + Math.sin(a) * l + 6 * d); g.stroke();
      if (d < 3) for (let s = .12; s < .98; s += [.1, .15, .22][d]) { const sd = ((s * 97 | 0) & 1) ? 1 : -1; fan(x + Math.cos(a) * l * s, y + Math.sin(a) * l * s, a + sd * (.55 + r() * .25), l * (.4 + r() * .12) * (1 - s * .5), d + 1); }
    };
    g.strokeStyle = '#6a4a30'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, m); g.lineTo(w * .95, m); g.stroke();
    for (let x = 40; x < w * .95; x += 58) for (const sd of [-1, 1]) { const t = x / w; fan(x + r() * 20, m, sd * (.8 + r() * .25), h * .56 * (1 - Math.pow(t, 2)) * (.65 + r() * .4) + 26, 1); }
    fan(w * .55, m, 0, w * .42, 0);
  }, [80, 104, 48]);
}
function fern() {
  const r = rng(12);
  return cutout(1024, 256, (g, w, h) => {
    const m = h / 2; g.strokeStyle = '#6b5a2c'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, m); g.lineTo(w, m); g.stroke();
    for (let x = 90; x < w - 4; x += 15) for (const sd of [-1, 1]) {
      const t = (x - 90) / (w - 90), l = h * .49 * Math.pow(Math.sin(Math.min(1, t * 3 + .22) * 1.57), 1) * Math.pow(1 - t, .6) * (.92 + r() * .1), k = .72 + r() * .4, c = [62, 100, 42], lean = l * .22;
      g.fillStyle = rgb(c, k); g.beginPath(); g.moveTo(x - 6, m); g.quadraticCurveTo(x - 4 + lean * .4, m + sd * l * .6, x + lean, m + sd * l); g.quadraticCurveTo(x + 9 + lean * .5, m + sd * l * .5, x + 7, m); g.fill();
      g.strokeStyle = rgb(c, k * 1.35); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, m); g.lineTo(x + lean * .9, m + sd * l * .9); g.stroke();
    }
  }, [60, 94, 42]);
}
const leafShapes = {
  maple(g, s) { g.beginPath(); const P = []; for (const [a, l] of [[-2.3, .55], [-1.15, .92], [0, 1.05], [1.15, .92], [2.3, .55]]) P.push([a - .42, l * .42], [a - .2, l * .74], [a - .12, l * .8], [a, l], [a + .12, l * .8], [a + .2, l * .74], [a + .42, l * .42]); P.forEach(([a, l], i) => g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * l * s, Math.sin(a) * l * s)); g.closePath(); g.fill(); },
  oval(g, s) { g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * .2, -s * .85, s, 0); g.quadraticCurveTo(-s * .2, s * .85, -s, 0); g.fill(); },
};
function leaves(shape, cols, size, count, seed, twig = '#4a3a2a', spread = .42) {
  const r = rng(seed), fill = cols.reduce((a, c) => a.map((v, i) => v + c[i] / cols.length), [0, 0, 0]);
  return cutout(512, 512, (g, w) => {
    if (spread > .45) { g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, 7); g.clip(); } g.strokeStyle = twig; for (let i = 0; i < 9; i++) { const a = r() * 6.28; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos(a) * w * .36, w / 2 + Math.sin(a) * w * .36); g.stroke(); }
    for (let i = 0; i < count; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * w * spread, c = cols[r() * cols.length | 0], k = .55 + .55 * i / count + r() * .2, s = size * (.7 + r() * .5);
      g.save(); g.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); g.rotate(r() * 6.28); g.scale(1, .55 + r() * .45); g.fillStyle = rgb(c, k); leafShapes[shape](g, s);
      g.strokeStyle = rgb(c, k * 1.22); g.lineWidth = 1.4; g.beginPath(); if (shape === 'maple') for (const q of [-1.15, 0, 1.15]) { g.moveTo(0, 0); g.lineTo(Math.cos(q) * s * .8, Math.sin(q) * s * .8); } else { g.moveTo(-s, 0); g.lineTo(s, 0); } g.stroke(); g.restore();
    }
  }, fill);
}
export function softDot() { const c = canvas(128), g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.4, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
export function sign(w, h, draw) { const c = canvas(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t; }

export const TEX = {};
export const textureJobs = [
  ['litter', litter], ['gravel', gravel], ['turf', turf],
  ['fir', () => bark('fir')], ['cedar', () => bark('cedar')], ['alder', () => bark('alder')],
  ['siding', () => boards(8, [150, 104, 68], .34, .5, 3, 61, .55)], ['pine', () => boards(8, [204, 158, 104], .16, .3, 2.2, 71)],
  ['floor', () => boards(8, [140, 90, 54], .3, .4, 2.2, 81)], ['wood', () => boards(1, [146, 110, 76], .1, .5, 0, 91, .4)], ['deck', () => boards(1, [128, 104, 80], .1, .55, 0, 95, .8)],
  ['stone', () => plain([128, 126, 120], .7, .35, 101, 4)], ['metal', () => plain([200, 200, 200], .28, .08, 111, .6)], ['cloth', () => plain([220, 220, 220], .15, .4, 121, 2)],
  ['firCard', firBough], ['poleCard', poleBough], ['cedarCard', cedarSpray], ['fernCard', fern],
  ['mapleCard', () => leaves('maple', [[82, 112, 46], [98, 128, 52], [68, 98, 42], [116, 142, 60]], 31, 105, 131)],
  ['vineCard', () => leaves('maple', [[92, 124, 50], [108, 138, 56], [78, 110, 46], [124, 150, 66]], 25, 96, 141)],
  ['alderCard', () => leaves('oval', [[80, 108, 48], [94, 122, 54], [68, 96, 44], [108, 132, 60]], 27, 110, 151)],
  ['rubusCard', () => leaves('oval', [[86, 116, 60], [100, 130, 68], [72, 102, 54], [116, 142, 78]], 36, 84, 171)], ['herbCard', () => leaves('oval', [[78, 108, 56], [92, 122, 62], [66, 96, 48]], 34, 56, 181)],
  ['salalCard', () => leaves('oval', [[48, 82, 38], [62, 96, 44], [38, 68, 34], [84, 104, 48]], 46, 52, 161)],
];
export function setAnisotropy(n) { ANISO = Math.min(8, n); }
