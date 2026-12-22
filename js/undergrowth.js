// Everything that grows or lies on the ground, kept only around the player.
import * as THREE from 'three';
import { LITE, LAND, v3, clamp, mix, smooth, rng, noise2, fbm2, patch, Herd, tri } from './core.js';
import { TEX } from './textures.js';
import { F, sample, heightFast, height, clearing, state, meadow } from './land.js';

const geo = (p, n, u, c, w, i) => { const g = new THREE.BufferGeometry(); const s = (k, a, m) => a && g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); s('position', p, 3); s('normal', n, 3); s('uv', u, 2); s('color', c, 3); s('aW', w, 1); g.setIndex(i); return g; };

function tuft(seed, blades, h, spread, lean) {
  const r = rng(seed), P = [], N = [], U = [], C = [], W = [], I = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread, x = Math.cos(a) * d, z = Math.sin(a) * d, q = r() * 6.28, H = h * (.55 + r() * .6), L = lean * H * (.4 + r()), w = .0065 + r() * .005, o = P.length / 3, tx = -Math.sin(q), tz = Math.cos(q), k = .75 + r() * .5;
    for (let s = 0; s < 3; s++) { const t = s / 3, e = L * t * t, ww = w * (1 - t * .55); for (const sd of [-1, 1]) { P.push(x + Math.cos(q) * e + tx * ww * sd, H * t * (1 - lean * t * .2), z + Math.sin(q) * e + tz * ww * sd); N.push(Math.cos(q) * .25 + tx * sd * .3, 1, Math.sin(q) * .25 + tz * sd * .3); U.push(0, t); const c = mix(.35, 1, t) * k; C.push(c, c, c); W.push(t * .5); } }
    P.push(x + Math.cos(q) * L, H * (1 - lean * .2), z + Math.sin(q) * L); N.push(0, 1, 0); U.push(0, 1); C.push(1.25 * k, 1.2 * k, 1.1 * k); W.push(.7);
    for (let s = 0; s < 2; s++) { const v = o + s * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } I.push(o + 4, o + 5, o + 6);
  }
  return geo(P, N, U, C, W, I);
}
function fernPlant() {
  const r = rng(4), P = [], N = [], U = [], C = [], W = [], I = [], n = 15;
  for (let f = 0; f < n; f++) {
    const a = f * 2.4 + r() * .4, inner = f / n, L = .95 + r() * .35, up = mix(.62, 1.5, inner), dx = Math.cos(a), dz = Math.sin(a), k = .72 + r() * .4; let x = .03, y = 0, th = up, o = P.length / 3; const seg = 6;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, w = .115 * L; for (const q of [-1, 0, 1]) { P.push(dx * x - dz * q * w, y - Math.abs(q) * w * .32, dz * x + dx * q * w); N.push(-dx * Math.sin(th) * .6 - dz * q * .3, 1, -dz * Math.sin(th) * .6 + dx * q * .3); U.push(t, .5 + q * .49); const c = mix(.35, 1.1, t) * k; C.push(c, c, c); W.push(t * .5); }
      x += Math.cos(th) * L / seg; y += Math.sin(th) * L / seg; th -= .34 + inner * .1;
    }
    for (let s = 0; s < seg; s++) for (let q = 0; q < 2; q++) { const v = o + s * 3 + q; I.push(v, v + 3, v + 1, v + 1, v + 3, v + 4); }
  }
  return geo(P, N, U, C, W, I);
}
function bush(seed, cards, R, H, size) {
  const r = rng(seed), P = [], N = [], U = [], C = [], W = [], I = [], X = v3(), Y = v3();
  for (let i = 0; i < cards; i++) {
    const a = r() * 6.28, e = Math.acos(1 - r()), d = .55 + r() * .45, c = v3(Math.cos(a) * Math.sin(e) * R * d, .1 + Math.cos(e) * H * d, Math.sin(a) * Math.sin(e) * R * d), o = P.length / 3, k = mix(.4, 1.1, c.y / H) * (.8 + r() * .4), s = size * (.7 + r() * .5);
    X.set(r() - .5, (r() - .5) * .5, r() - .5).normalize(); Y.set(r() - .5, r() * .8, r() - .5).cross(X).normalize(); const n = c.clone().setY(c.y + R * .6).normalize();
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(c.x + X.x * p * s + Y.x * q * s, Math.max(.02, c.y + X.y * p * s + Y.y * q * s), c.z + X.z * p * s + Y.z * q * s); N.push(n.x, n.y, n.z); U.push(p * .5 + .5, q * .5 + .5); C.push(k, k, k); W.push(.35); }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return geo(P, N, U, C, W, I);
}
export function rock(seed, detail = 2, sq = .7) {
  const g0 = new THREE.IcosahedronGeometry(1, detail), p = g0.attributes.position, a = v3();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); const n = fbm2(a.x * 1.3 + seed * 9 + a.y, a.z * 1.3 - a.y * .8 + seed, 4), k = .72 + n * .6; a.multiplyScalar(k); a.y *= sq; p.setXYZ(i, a.x, a.y, a.z); }
  // smooth normals from shared corners
  const map = new Map(); g0.computeVertexNormals(); const n = g0.attributes.normal;
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); const e = map.get(k) || v3(); e.add(a.fromBufferAttribute(n, i)); map.set(k, e); }
  const uv = [], c = [], w = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(), e = map.get(k).clone().normalize(); n.setXYZ(i, e.x, e.y, e.z); uv.push(p.getX(i) + p.getY(i) * .5, p.getZ(i) + p.getY(i) * .5); c.push(1, 1, 1); w.push(0); }
  g0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g0.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g0.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); g0.setIndex([...Array(p.count).keys()]); return g0;
}
function mushrooms() {
  const r = rng(6), P = [], N = [], U = [], C = [], W = [], I = [];
  for (let m = 0; m < 4; m++) { const x = (r() - .5) * .3, z = (r() - .5) * .3, s = .55 + r() * .7, pr = [[.012, 0], [.011, .05], [.02, .062], [.05, .078], [.045, .088], [0, .078]], n = 10, o = P.length / 3; pr.forEach(([a, y], j) => { for (let i = 0; i <= n; i++) { const t = i / n * 6.283, wv = j > 2 && j < 5 ? 1 + .15 * Math.sin(t * 4 + m) : 1; P.push(x + Math.cos(t) * a * s * wv, y * s, z + Math.sin(t) * a * s * wv); N.push(Math.cos(t) * .6, j > 3 ? 1 : -.1, Math.sin(t) * .6); U.push(0, 0); const c = j < 2 ? 1.1 : .9; C.push(c, c, c); W.push(0); } }); for (let j = 0; j < pr.length - 1; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
  return geo(P, N, U, C, W, I);
}

function cattail() {   // flat blades taller than a person, and a couple of brown heads
  const g = tuft(9, 11, 2.25, .15, .12), r = rng(31), a = (k) => Array.from(g.attributes[k].array), P = a('position'), N = a('normal'), U = a('uv'), C = a('color'), W = a('aW'), I = Array.from(g.index.array);
  for (let i = 0; i < P.length; i += 3) { const o = Math.floor(i / 21) * 21, cx = (P[o] + P[o + 3]) / 2, cz = (P[o + 2] + P[o + 5]) / 2; if ((i - o) < 18) { P[i] += (P[i] - cx) * .8; P[i + 2] += (P[i + 2] - cz) * .8; } }
  for (let h = 0; h < 2; h++) { const x = (h - .5) * .34, z = (r() - .5) * .3, H = 1.55 + h * .3 + r() * .2; for (const [rad, y0, y1, c] of [[.006, 0, H + .28, [.9, 1, .7]], [.013, H, H + .15, [.42, .12, .22]]]) { const o = P.length / 3; for (let k = 0; k <= 8; k++) { const t = k / 8 * 6.283; for (const y of [y0, y1]) { P.push(x + Math.cos(t) * rad, y, z + Math.sin(t) * rad); N.push(Math.cos(t), .4, Math.sin(t)); U.push(0, 0); C.push(...c); W.push(y * .2); } if (k) { const e = o + k * 2; I.push(e - 2, e - 1, e, e - 1, e + 1, e); } } } }
  return geo(P, N, U, C, W, I);
}
function cone() { const g = new THREE.SphereGeometry(.03, 6, 5); g.scale(1, .7, 1.6); g.translate(0, .02, 0); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => .6 + ((i / 3 | 0) % 3) * .25), 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); return g; }

const NEAR = LITE ? .7 : 1, THIN = LITE ? .7 : 1;
const shrink = (r, R = r * NEAR) => `{ float fd=1.-smoothstep(${(R * .72).toFixed(1)},${R.toFixed(1)},distance(iA.xyz,uEye)); transformed=mix(iA.xyz,transformed,fd); }`;

export class Undergrowth {
  constructor(scene, keepOut) {
    this.C = 8; this.types = []; this.last = '';
    const blocked = (x, z, m = 0) => keepOut.some(([a, b, r, h]) => (!h || (h === 2 ? state.van : state.house)) && Math.hypot(a - x, b - z) < r + m);
    const G = (x, z) => ({ la: Math.abs(sample(F.lat, x, z)), tr: sample(F.trail, x, z), hw: Math.abs(sample(F.hwy, x, z)), ms: sample(F.marsh, x, z), po: sample(F.pool, x, z), cr: sample(F.creek, x, z), c: clearing(x, z) });
    const grassMat = (R, c, a = 'vec3(1.15,1.1,.62)', b = 'vec3(.70,.98,.5)', wide = 0) => patch(new THREE.MeshLambertMaterial({ color: c, vertexColors: true, side: THREE.DoubleSide }), { inst: 1, sway: .5, flutter: .02, leaf: .7, vert: shrink(R), frag: `diffuseColor.rgb*=mix(${a},${b},vI.y)*(1.-uWet*.2);` });
    const card = (R, map, sway, tr, cut = .42) => { const m = patch(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: cut, side: THREE.DoubleSide }), { inst: 1, sway, flutter: .03, leaf: tr, vert: shrink(R), frag: 'diffuseColor.rgb*=mix(vec3(.75,.85,.7),vec3(1.2,1.12,.95),vI.y)*(1.-uWet*.15);' }); m.alphaToCoverage = true; m.shadowSide = THREE.DoubleSide; return m; };
    const add = (name, g, mat, R, per, max, shadow, place) => { const h = new Herd(g, mat, max, shadow); scene.add(h.mesh); this.types.push({ name, h, R: R * NEAR, per: Math.round(per * THIN), place, cache: new Map() }); };

    add('grass', tuft(1, 9, .34, .13, .55), grassMat(34, 0x86984a), 34, 520, 60000, false, (x, z, r) => {
      const f = G(x, z), n = fbm2(x * .35, z * .35, 3); if (f.hw < 6.1 || f.tr < .9 || f.ms > 0 || f.cr < 1 || blocked(x, z, -.3)) return null;
      if (f.la < 1.7) return f.la < .4 && r() < n * 1.25 ? [.3 + r() * .4, r() * .8] : f.la > 1.35 && r() < .4 ? [.5 + r() * .5, r()] : null;
      const p = smooth(.2, .55, f.c + (n - .5) * .5) * .95 + (f.la < 3.4 ? .3 : 0); return r() < p ? [(.6 + r() * .7) * (.7 + n * .7), clamp(n * 1.3 - .15 + r() * .3)] : null;
    });
    add('tall', tuft(2, 12, .85, .16, .35), grassMat(46, 0x98a054), 46, 40, 6000, false, (x, z, r) => {
      const f = G(x, z), n = fbm2(x * .12 + 5, z * .12, 3); if (f.la < 1.2 || f.tr < 1.5 || f.hw < 7 || f.ms > 0 || f.c < .4 || blocked(x, z, .3)) return null; if ((state.house && sample(F.open, x, z) > .5 && r() < .85) || (state.van && sample(F.pad, x, z) > .2)) return null; return r() < .25 + n ? [.7 + r() * .6, r() * .7] : null;
    });
    // the marsh: reed canary grass everywhere, cattails in stands near the water
    add('sedge', tuft(5, 13, 1.15, .22, .42), grassMat(66, 0x647a36, 'vec3(1.12,1.08,.7)', 'vec3(.66,.95,.5)'), 66, 210, 24000, false, (x, z, r) => {
      const ms = sample(F.marsh, x, z); if (ms < -1.5) return null; if (sample(F.pool, x, z) > -.6 || sample(F.creek, x, z) < .7) return null; const n = fbm2(x * .055 + 3, z * .055, 3); return [(.62 + r() * .5) * (.75 + n * .5) * smooth(-2, 2, ms) * (1 - .62 * meadow(x, z)), clamp((n - .3) * 1.9 + (r() - .5) * .4)];
    });
    add('cattail', cattail(), grassMat(80, 0x4c6a38, 'vec3(1.1,1.05,.7)', 'vec3(.8,1.05,.62)'), 80, 90, 11000, true, (x, z, r) => {
      const ms = sample(F.marsh, x, z), po = sample(F.pool, x, z); if (ms < .5 || po > 1.6 || meadow(x, z) > .3) return null; const n = fbm2(x * .10 + 40, z * .10, 3), k = Math.max(smooth(-7, -1, po) * .75, smooth(.52, .64, n) * .8, x > -6 && x < 30 && z < 96 ? .35 : 0); return r() < k ? [.72 + r() * .45, r()] : null;
    });
    add('fern', fernPlant(), card(42, TEX.fernCard, .12, 1), 42, 46, 5200, true, (x, z, r) => {
      const f = G(x, z), n = fbm2(x * .07 + 21, z * .07, 3); if (f.la < 1.55 || f.tr < 1.2 || f.hw < 8.5 || f.ms > -1 || f.cr < 1.4 || f.c > .6 || blocked(x, z, .5) || r() > .12 + smooth(.36, .6, n)) return null; return [.6 + r() * .7, r()];
    });
    // salmonberry and elderberry, waist high and pale green, crowding the trails
    add('rubus', bush(3, 40, .75, 1.05, .2), card(44, TEX.rubusCard, .06, .9), 44, 32, 5200, true, (x, z, r) => {
      const f = G(x, z), n = fbm2(x * .06 - 9, z * .06 + 31, 3), side = Math.min(f.la, f.tr); if (f.la < 1.9 || f.tr < 1.6 || f.hw < 8 || f.ms > .5 || f.cr < 1.6 || f.c > .5 || blocked(x, z, .7)) return null; const k = smooth(.44, .58, n) * .85 + (side < 5 ? .32 : 0) + (f.hw < 16 ? .8 : 0) + (f.ms > -5 ? .4 : 0); return r() < k ? [.6 + r() * .75, r()] : null;
    });
    add('herb', bush(8, 14, .36, .17, .12), card(34, TEX.herbCard, .03, 1.1), 34, 150, 15000, false, (x, z, r) => {
      const f = G(x, z), n = fbm2(x * .13 + 70, z * .13, 3); if (f.la < 1.2 || f.tr < 1.05 || f.hw < 7 || f.ms > -.5 || f.cr < 1.1 || f.c > .7 || blocked(x, z, .1) || r() > smooth(.36, .56, n) * .95 + .08) return null; return [.7 + r() * .8, r()];
    });
    const stone = patch(new THREE.MeshStandardMaterial({ map: TEX.stone.map, normalMap: TEX.stone.normalMap, vertexColors: true, roughness: .9, envMapIntensity: .6 }), { inst: 1, vert: shrink(40), ...tri(.9), frag: 'diffuseColor.rgb*=(.62+.5*vI.y)*(1.-uWet*.4);', rough: 'roughnessFactor=mix(roughnessFactor,.35,uWet);' });
    add('stone', rock(2, 1, .62), stone, 40, 30, 2600, false, (x, z, r) => { const hw = Math.abs(sample(F.hwy, x, z)); return hw > 4.5 && hw < 7.5 ? [.02 + r() * r() * .06, r(), .1] : null; });
    add('cone', cone(), patch(new THREE.MeshLambertMaterial({ color: 0x7a5232, vertexColors: true }), { inst: 1, vert: shrink(16) }), 16, 60, 2000, false, (x, z, r) => { const f = G(x, z); return Math.min(f.tr, f.la) < 1.5 && f.hw > 12 && f.ms < -2 && r() < .55 ? [.7 + r() * .5, r()] : null; });
    add('mush', mushrooms(), patch(new THREE.MeshLambertMaterial({ color: 0xb8956a, vertexColors: true, side: THREE.DoubleSide }), { inst: 1, vert: shrink(24) }), 24, 5, 300, false, (x, z, r) => { const f = G(x, z); return f.c < .1 && f.la > 3 && f.tr > 1.6 && f.ms < -4 && f.hw > 14 && !blocked(x, z, .5) && r() < .1 ? [.8 + r() * .8, r()] : null; });
  }
  reset() { for (const t of this.types) t.cache.clear(); this.last = this.at = ''; this.whole = true; }
  /** grow the cells around the player a few at a time, nearest first and behind them too, so nothing has to be grown in one go */
  fill(E, ms) {
    const C = this.C, at = Math.floor(E.x / 4) + ',' + Math.floor(E.z / 4);
    if (at !== this.at) {
      this.at = at; const q = this.queue = [];
      for (const t of this.types) {
        const r = t.R + 14, n = Math.ceil(r / C), ci = Math.floor(E.x / C), cj = Math.floor(E.z / C);
        for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const d = Math.hypot((i + .5) * C - E.x, (j + .5) * C - E.z); if (d < r && !t.cache.has(i + ',' + j)) q.push([d - t.R, t, i, j]); }
        if (t.cache.size > 900) for (const k of t.cache.keys()) { const [i, j] = k.split(','); if (Math.hypot((+i + .5) * C - E.x, (+j + .5) * C - E.z) > r + 40) t.cache.delete(k); }
      }
      q.sort((a, b) => b[0] - a[0]);
    }
    if (!this.queue.length) return; const end = performance.now() + ms;
    do { const [d, t, i, j] = this.queue.pop(); if (this.cell(t, i, j).n && d < 7) this.fresh = true; } while (this.queue.length && performance.now() < end);
  }
  cell(t, i, j) {
    const key = i + ',' + j; let c = t.cache.get(key); if (c) return c;
    const r = rng((i + 500) * 7919 + (j + 500) * 104729 + t.name.length * 31 + t.per), a = [], b = [], C = this.C;
    for (let k = 0; k < t.per; k++) { const x = (i + r()) * C, z = (j + r()) * C; if (Math.abs(x) > LAND - 1 || Math.abs(z) > LAND - 1) continue; const q = t.place(x, z, r); if (!q) continue; const near = t.name === 'cone' || t.name === 'grass' || t.name === 'mush'; a.push(x, (near && Math.abs(sample(F.lat, x, z)) < 5 ? height(x, z) : heightFast(x, z)) - (t.name === 'stone' ? q[0] * .2 : .01), z, q[0]); b.push(r() * 6.28, q[1], 1, q[2] || 0); }
    c = { a: new Float32Array(a), b: new Float32Array(b), n: a.length / 4 }; t.cache.set(key, c); return c;
  }
  update(cam, force) {
    const E = cam.position, d = v3(); cam.getWorldDirection(d); this.hide = E.y - heightFast(E.x, E.z) > 42; const key = [this.hide, Math.round(E.x / 2), Math.round(E.z / 2), Math.round(Math.atan2(d.z, d.x) * 9)].join(); 
    if (E.y - heightFast(E.x, E.z) < 90) { const jump = force || this.whole || !this.was || this.was.distanceTo(E) > 14; if (jump) this.at = ''; this.fill(E, jump ? 1e9 : LITE ? 1.2 : 2); this.whole = false; (this.was ||= v3()).copy(E); }
    if (key === this.last && !force && !this.fresh) return; this.last = key; this.fresh = false;
    const l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l, C = this.C, steep = Math.abs(d.y) > .7;
    for (const t of this.types) {
      t.h.clear(); if (this.hide) { t.h.done(); continue; } const R = Math.ceil(t.R / C), ci = Math.floor(E.x / C), cj = Math.floor(E.z / C);
      for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) { const dx = (i + .5) * C - E.x, dz = (j + .5) * C - E.z, q = Math.hypot(dx, dz); if (q > t.R + 6) continue; if (q > 15 && !steep && (dx * fx + dz * fz) / q < .42 - 8 / q) continue; const c = t.cache.get(i + ',' + j); if (c && c.n) t.h.addMany(c, c.n); }
      t.h.done();
    }
  }
}
