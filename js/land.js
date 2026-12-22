// The lot itself: real ground heights, the county's lot lines, State Route 508, the marsh, the two-track and the trails.
import * as THREE from 'three';
import { LITE, rough, LAND, U, v3, clamp, mix, smooth, noise2, fbm2, patch } from './core.js';
import { TEX } from './textures.js';
import { NEAR, FAR } from './terrain.js';

export const VAN = { x: 50.2, z: -38.5, turn: .947 };   // where the optional camper van parks: across the two-track from the swing set, nose toward the highway
export const HOUSE = { x: 122, z: -78 };          // where the optional tiny house goes: the flat ground near the gate
export const VIEW = .16;
const N = LAND * 4 + 1, STEP = .5;                // half-metre field grid
const grid = (v) => new Float32Array(N * N).fill(v);
export const F = { lat: grid(12), along: grid(0), roadH: grid(0), trail: grid(12), creek: grid(16), creekH: grid(0), hwy: grid(30), hwyH: grid(0), marsh: grid(-20), pool: grid(-20), clear: grid(0), open: grid(0), pad: grid(0), canopy: grid(0), y: grid(0), lot: grid(-50) };

/** lot lines from the county's parcel map, 033174001001 */
export const LOT = [[-90.1, -187.2], [-73.9, -187.1], [-57.8, -186.4], [-49.7, -185.8], [-31.9, -184.1], [-14.1, -181.6], [3.6, -178.5], [21.1, -174.7], [38.5, -170.2], [55.7, -165.0], [72.6, -159.2], [89.4, -152.7], [105.8, -145.6], [186.9, -108.6], [188.3, 13.8], [190.2, 175.9], [-203.4, 190.3], [-205.1, 75.9], [-107.7, 72.4], [-111.5, -186.5]];
// traced from the aerial photo
export const MARSH = [[-56, 98], [-35, 84], [-8, 81], [18, 82], [50, 71], [74, 58], [100, 54], [129, 52], [166, 47], [195, 27], [215, 18], [215, 46], [200, 51], [171, 76], [145, 100], [113, 113], [87, 123], [70, 119], [44, 124], [23, 137], [-3, 155], [-32, 166], [-61, 165], [-72, 182], [-108, 191], [-145, 209], [-182, 226], [-212, 230], [-196, 214], [-166, 198], [-124, 172], [-92, 140], [-66, 122]];
export const POOLS = [
  { level: 0, at: [-30, 125], p: [[-47, 98], [-35, 94.5], [-24.6, 94.5], [-16, 103], [-7, 115.5], [-5.5, 127.5], [-17.7, 143], [-28, 155], [-31.5, 165], [-40, 158.5], [-47, 146.5], [-48.8, 112]] },
  { level: 0, at: [84, 88], p: [[79.2, 76.5], [86, 76.5], [85.3, 89.5], [96.5, 98], [93, 101.5], [81.8, 97], [79.2, 86]] }];
/** gaps in the canopy on Google's satellite view (first one: the old swing set, from someone who has seen it): x, z, radius */
export const GLADES = [[61, -29.5, 4.4], [56.4, -30.4, 2], [105, -24.5, 3.5], [-2.5, -86.5, 4.5], [-7, -80, 3.5], [-15, -45.5, 2.8], [31, 4.5, 2.4], [-51, -83.5, 3.6], [-61, -64.5, 3.4], [-42, -126.5, 3], [-170, 72, 7]];
/** the flat bright green meadow against the west bank of the big pool, 0 to 1 */
export const meadow = (x, z) => 1 - smooth(.75, 1.1, Math.hypot((x + 61) / 13, (z - 126) / 20));
/** broadleaf patches seen from above: x, z, radius */
const LEAFY = [[2, -113, 26], [-24, -87, 18], [-60, -168, 26], [-10, -166, 20], [40, -156, 18], [97, -18, 15], [-34, 28, 20], [171, -66, 22], [174, -20, 15], [-90, -150, 22], [150, -100, 14], [120, -132, 12], [-6, 62, 12], [-190, -60, 40], [-210, 20, 40], [-160, 60, 26], [60, -210, 40], [130, -200, 40], [-60, -222, 40], [-150, -215, 30], [205, 70, 24], [-120, 200, 24], [104, -68.5, 9], [-13, 1.5, 14], [2, 25, 20], [44, -19.5, 8], [82, -88.5, 10]];
export const YARDS = [[196, 245, -92, 2], [206, 245, 122, 164], [-200, -134, -172, -98]];

export function polyDist(P, x, z) {             // distance to the outline, positive inside
  let d = 1e9, s = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, az] = P[i], [bx, bz] = P[j], ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az, t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), qx = wx - ex * t, qz = wz - ez * t; d = Math.min(d, qx * qx + qz * qz);
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) s = !s;
  }
  return Math.sqrt(d) * (s ? 1 : -1);
}
const cub = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return (a * (1 - 3 * t + 3 * t2 - t3) + b * (4 - 6 * t2 + 3 * t3) + c * (1 + 3 * t + 3 * t2 - 3 * t3) + d * t3) / 6; };
function near(x, z) {
  const n = NEAR.n, u = clamp((x + NEAR.half) / NEAR.step, 0, n - 1.001), v = clamp((z + NEAR.half) / NEAR.step, 0, n - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, Y = NEAR.y, r = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) { const o = clamp(j + k - 1, 0, n - 1) * n; r[k] = cub(Y[o + Math.max(0, i - 1)], Y[o + i], Y[o + Math.min(n - 1, i + 1)], Y[o + Math.min(n - 1, i + 2)], fu); }
  return cub(r[0], r[1], r[2], r[3], fv);
}
function far(x, z) {
  const R = FAR.r, T = FAR.turns, r = Math.hypot(x, z), a = ((Math.atan2(z, x) / 6.283185 + 1) % 1) * T, i = Math.floor(a) % T, i1 = (i + 1) % T, fa = a - Math.floor(a), g = Math.log(R[1] / R[0]), u = clamp(Math.log(Math.max(r, R[0]) / R[0]) / g, 0, R.length - 1.001), k = u | 0, fr = u - k, Y = FAR.y;
  return mix(mix(Y[k * T + i], Y[k * T + i1], fa), mix(Y[(k + 1) * T + i], Y[(k + 1) * T + i1], fa), fr);
}
/** the bare ground as surveyed, with a little roughness the survey is too coarse to hold */
export function base(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z)), k = smooth(250, 286, m); let y = k < 1 ? near(x, z) : 0; if (k > 0) y = mix(y, far(x, z), k);
  if (m < 400) y += (noise2(x * .17, z * .17) - .5) * .28 + (noise2(x * .5 + 9, z * .5) - .5) * .10;
  return y;
}

const curve = (p) => new THREE.CatmullRomCurve3(p.map(([x, z]) => v3(x, 0, z)), false, 'centripetal').getSpacedPoints(p.length * 22);
export const PATHS = {
  hwy: curve([[-1600, -474], [-1392, -350], [-1209, -262], [-1005, -166], [-635, -166], [-400, -183], [-240, -191], [-161, -195], [-93, -199], [-52, -198.6], [-12, -194.5], [26, -187], [60, -176.5], [94, -164], [150, -139], [240, -98], [300, -70], [403, -30], [579, 12], [860, 30], [1200, 60], [1600, 114]]),
  drive: curve([[122.5, -151.3], [118.5, -145], [113.6, -138.3], [106, -129.5], [99.5, -112], [86, -82], [70, -55], [52, -30], [36, -6], [22, 18], [12, 44], [5, 72]]),
  house: curve([[100, -115], [101, -98], [103, -84], [108, -70], [111, -61]]),
  west: curve([[8, 62], [-20, 66], [-46, 79], [-74, 99], [-104, 121], [-138, 133], [-166, 122], [-170, 100], [-148, 86], [-116, 80], [-98, 58], [-92, 20], [-88, -30], [-80, -80], [-62, -118], [-30, -143], [10, -147], [50, -135], [82, -121], [100, -115]]),
  east: curve([[10, 52], [36, 58], [62, 51], [92, 43], [125, 41], [155, 31], [172, 8], [170, -30], [160, -65], [142, -100], [120, -122], [103, -124]]),
  cross: curve([[52, -30], [12, -48], [-40, -58], [-84, -62]]),
  side: curve([[20, -188], [23, -203], [32, -222], [44, -245]]),
  creek: curve([[245, 30], [196, 41], [150, 66], [112, 80], [92, 92], [60, 98], [20, 108], [-14, 116], [-34, 140], [-58, 150], [-92, 164], [-128, 184], [-170, 205], [-212, 222], [-245, 232]]),
};
let creekLv = [];

function sweep(path, rad, f) {
  let along = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1e-6;
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - rad + LAND) / STEP)), x1 = Math.min(N - 1, Math.ceil((Math.max(a.x, b.x) + rad + LAND) / STEP));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - rad + LAND) / STEP)), z1 = Math.min(N - 1, Math.ceil((Math.max(a.z, b.z) + rad + LAND) / STEP));
    for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) {
      const px = k * STEP - LAND - a.x, pz = j * STEP - LAND - a.z, t = clamp((px * dx + pz * dz) / (l * l)), ex = px - dx * t, ez = pz - dz * t;
      f(j * N + k, Math.hypot(ex, ez), Math.sign(px * dz - pz * dx) || 1, along + l * t, a.x + dx * t, a.z + dz * t, i + t);
    }
    along += l;
  }
}
export function sample(A, x, z) {
  const gx = clamp((x + LAND) / STEP, 0, N - 1.001), gz = clamp((z + LAND) / STEP, 0, N - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, o = j * N + i;
  return mix(mix(A[o], A[o + 1], u), mix(A[o + N], A[o + N + 1], u), v);
}
export function height(x, z) {
  let y = base(x, z);
  if (Math.abs(x) >= LAND || Math.abs(z) >= LAND) return y;
  const ms = sample(F.marsh, x, z); if (ms > -3) y += (noise2(x * .8, z * .8) - .62) * .34 * smooth(-3, 3, ms);
  const cr = sample(F.creek, x, z); if (cr < 3) { const h = sample(F.creekH, x, z); y = mix(Math.min(y, h - .28 + noise2(x * 1.1, z * 1.1) * .14), Math.max(y, h + .04), smooth(.35, 2.2, cr + (noise2(x * .4, z * .4) - .5) * .9)); }
  const po = sample(F.pool, x, z); if (po > -6) { const L = x < 30 ? POOLS[0].level : POOLS[1].level; y = mix(Math.max(y, L + .05), L - .12 - .5 * smooth(0, x < 30 ? 7 : 3, po), smooth(-1.6, x < 30 ? 1.6 : .8, po + (noise2(x * .35, z * .35) - .5) * (x < 30 ? 3 : 1))); }
  const tr = sample(F.trail, x, z); if (tr < 1.6) y -= .07 * (1 - smooth(.4, 1.4, tr));
  const la = Math.abs(sample(F.lat, x, z));
  if (la < 4) {
    const rh = sample(F.roadH, x, z), n = noise2(x * 1.3, z * 1.3), cut = .05 * (1 - smooth(.1, .45, la)) - (.05 + .05 * n) * (1 - smooth(.14, .42, Math.abs(la - .78)));
    y = mix(rh, y, smooth(1.2, 3.6, la)) + cut * (.6 + n * .7);
  }
  const h = Math.abs(sample(F.hwy, x, z)); if (h < 12) { const rh = sample(F.hwyH, x, z) + .12 - .012 * Math.min(h, 4.2); y = mix(rh - .10 * smooth(4.1, 6.2, h), y, smooth(5.6, 11, h)); }
  return y;
}
/** quick height from the half-metre grid, for scattering plants */
export const heightFast = (x, z) => (Math.abs(x) < LAND && Math.abs(z) < LAND ? sample(F.y, x, z) : base(x, z));
export const leafy = (x, z) => { let v = 0; for (const [a, b, r] of LEAFY) v = Math.max(v, 1 - Math.hypot(x - a, z - b) / r); return clamp(v * 1.8 + (fbm2(x * .06, z * .06, 3) - .5) * 1.9 + .14); };

export function survey() {
  const soft = (x, z) => { let s = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) s += near(x + i * 3, z + j * 3); return s / 9; };
  for (const p of POOLS) { let s = 1e9; for (const [x, z] of p.p) s = Math.min(s, near(x * .6 + p.at[0] * .4, z * .6 + p.at[1] * .4)); p.level = s - .06; }
  creekLv = []; let lv = 1e9; for (const p of PATHS.creek) { lv = Math.min(lv, soft(p.x, p.z) - .22); if (polyDist(POOLS[0].p, p.x, p.z) > -4) lv = Math.min(lv, POOLS[0].level); if (polyDist(POOLS[1].p, p.x, p.z) > -4) lv = Math.min(lv, POOLS[1].level); creekLv.push(lv); }
  const best = grid(12); for (const k of ['drive', 'side']) sweep(PATHS[k], 11, (i, d, s, al, cx, cz) => { if (d < best[i]) { best[i] = d; F.lat[i] = d * s; F.along[i] = al; F.roadH[i] = soft(cx, cz) - .03; } });
  for (const k of ['west', 'east', 'cross']) sweep(PATHS[k], 8, (i, d) => { if (d < F.trail[i]) F.trail[i] = d; });
  { const b = grid(30); sweep(PATHS.hwy, 28, (i, d, s, al, cx, cz) => { if (d < b[i]) { b[i] = d; F.hwy[i] = d * s; F.hwyH[i] = soft(cx, cz); } }); }
  sweep(PATHS.creek, 15, (i, d, s, al, cx, cz, t) => { if (d < F.creek[i]) { F.creek[i] = d; F.creekH[i] = mix(creekLv[t | 0], creekLv[Math.min(creekLv.length - 1, (t | 0) + 1)], t % 1); } });
  // outlines are worked out every 2 metres and filled in between
  const Q = 4, M = (N - 1) / Q + 1, C = [new Float32Array(M * M), new Float32Array(M * M), new Float32Array(M * M)];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i * 2 - LAND, z = j * 2 - LAND, o = j * M + i; C[0][o] = polyDist(LOT, x, z); C[1][o] = z > 0 ? clamp(polyDist(MARSH, x, z), -20, 20) : -20; C[2][o] = z > 60 && z < 175 && x > -60 && x < 105 ? clamp(Math.max(polyDist(POOLS[0].p, x, z), polyDist(POOLS[1].p, x, z)), -20, 20) : -20; }
  const up = (A, k, j) => { const u = k / Q, v = j / Q, a = Math.min(M - 2, u | 0), b = Math.min(M - 2, v | 0), o = b * M + a; return mix(mix(A[o], A[o + 1], u - a), mix(A[o + M], A[o + M + 1], u - a), v - b); };
  for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    const x = k * STEP - LAND, z = j * STEP - LAND, o = j * N + k, w = (noise2(x * .09, z * .09) - .5) * 7 + (noise2(x * .3, z * .3) - .5) * 2;
    F.lot[o] = up(C[0], k, j); F.marsh[o] = up(C[1], k, j) + (z > 40 ? w * .6 : 0); F.pool[o] = up(C[2], k, j);
    let c = 1 - smooth(6.5, 11.5, Math.abs(F.hwy[o]) + w * .35); c = Math.max(c, 1 - smooth(4, 8.5, Math.hypot((x - 105) * 1.1, (z + 130) * .8) + w * .4), 1 - smooth(3.4, 6.5, Math.hypot(x - 116, z + 142) + w * .3)); for (const [a, b, e] of GLADES) if (Math.abs(x - a) < 14 && Math.abs(z - b) < 14) c = Math.max(c, .95 * (1 - smooth(e * .75, e * 1.3, Math.hypot(x - a, z - b) + w * .3)));
    for (const [a, b, e, f] of YARDS) if (x > a - 8 && x < b + 8 && z > e - 8 && z < f + 8) c = Math.max(c, smooth(-3, 3, Math.min(x - a, b - x, z - e, f - z) + w * .5));
    F.clear[o] = c; F.open[o] = 1 - smooth(13, 21, Math.hypot((x - HOUSE.x + 1) * .82, z - HOUSE.z - 5) + w * .7);
    if (Math.abs(x - VAN.x) < 14 && Math.abs(z - VAN.z) < 14) { const a = x - VAN.x, b = z - VAN.z, c = Math.cos(VAN.turn), s = Math.sin(VAN.turn); F.pad[o] = 1 - smooth(3.9, 6.0, Math.hypot((a * c - b * s) * .86, a * s + b * c - 1.1) + w * .25); }
  }
}
export function settle() { for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) F.y[j * N + k] = height(k * STEP - LAND, j * STEP - LAND); }
/** how open the ground is, counting the house clearing only while the house is there */
export const state = { house: 0, van: 0 };
/** a tree that makes way for the house or the van while that is there */
export const cut = (t) => (state.house && t.lot) || (state.van && t.van);
export const clearing = (x, z) => Math.max(sample(F.clear, x, z), state.house ? sample(F.open, x, z) : 0, state.van ? sample(F.pad, x, z) : 0);
/** trees report where they stand so the ground under them can be darker */
export function shadeUnder(list) {
  F.canopy.fill(0);
  for (const t of list) {
    if (cut(t) || Math.abs(t.x) > LAND + 6 || Math.abs(t.z) > LAND + 6 || !t.shade) continue; const r = t.shade, R = r * 1.9, S = 2;
    for (let j = Math.max(0, Math.ceil((t.z - R + LAND) / STEP / S) * S); j <= Math.min(N - 1, (t.z + R + LAND) / STEP); j += S) for (let k = Math.max(0, Math.ceil((t.x - R + LAND) / STEP / S) * S); k <= Math.min(N - 1, (t.x + R + LAND) / STEP); k += S) {
      const d = Math.hypot(k * STEP - LAND - t.x, j * STEP - LAND - t.z) / r; if (d < 2) F.canopy[j * N + k] += .62 * Math.exp(-d * d * 1.4);
    }
  }
  const A = F.canopy; for (let j = 0; j < N; j += 2) for (let k = 0; k < N; k += 2) A[j * N + k] = 1 - Math.exp(-A[j * N + k]);
  for (let j = 0; j < N; j += 2) for (let k = 1; k < N; k += 2) A[j * N + k] = (A[j * N + k - 1] + A[j * N + k + 1]) / 2;
  for (let j = 1; j < N; j += 2) for (let k = 0; k < N; k++) A[j * N + k] = (A[(j - 1) * N + k] + A[(j + 1) * N + k]) / 2;
}
export function fieldTextures() {
  const a = new Uint16Array(N * N * 4), b = new Uint16Array(N * N * 4), h = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < N * N; i++) {
    a[i * 4] = h(F.lat[i]); a[i * 4 + 1] = h(F.marsh[i]); a[i * 4 + 2] = h(F.trail[i]); a[i * 4 + 3] = h(Math.max(F.clear[i], state.house ? F.open[i] : 0, state.van ? F.pad[i] : 0));
    b[i * 4] = h(F.canopy[i]); b[i * 4 + 1] = h(F.y[i]); b[i * 4 + 2] = h(F.creek[i]); b[i * 4 + 3] = h(F.hwy[i]);
  }
  for (const [k, d] of [['uF0', a], ['uF1', b]]) { if (U[k].value) U[k].value.dispose(); const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U[k].value = t; }
}

// --- fields, cuts and roads within a mile, traced from the aerial photo. Red: pasture. Green: young or freshly cut trees. Blue: road.
export const WIDE = 1600; const CV = 1024, px = (v) => (v + WIDE) / (2 * WIDE) * CV;
const PASTURE = [[[641, 369], [654, 361], [667, 372], [664, 388], [652, 391], [643, 385]], [[322, 283], [430, 285], [436, 310], [470, 330], [495, 355], [545, 352], [545, 400], [325, 405]], [[152, 320], [205, 350], [262, 385], [262, 480], [152, 480]], [[210, 330], [320, 330], [320, 380], [290, 385]], [[465, 255], [543, 248], [543, 345], [525, 345], [515, 290], [470, 280]], [[575, 275], [632, 275], [632, 333], [575, 333]], [[853, 350], [915, 300], [920, 350], [880, 390], [872, 430], [853, 420]], [[885, 405], [965, 375], [965, 412], [938, 415], [938, 465], [880, 460]], [[995, 383], [1060, 385], [1060, 480], [995, 470]], [[790, 365], [826, 365], [826, 455], [790, 455]], [[678, 432], [770, 460], [768, 496], [672, 496], [664, 450]], [[825, 468], [885, 470], [885, 495], [825, 495]], [[470, 420], [536, 420], [528, 478], [482, 460]], [[325, 412], [392, 412], [392, 480], [330, 490]], [[240, 85], [300, 85], [312, 150], [262, 155]], [[152, 845], [212, 850], [212, 908], [152, 908]], [[895, 890], [1000, 815], [1050, 840], [1040, 870], [960, 900]], [[240, 505], [320, 510], [320, 580], [270, 560]], [[943, 272], [962, 272], [962, 350], [943, 350]]];
const YOUNG = [[[850, 75], [990, 70], [1040, 180], [1000, 210], [915, 215], [910, 268], [850, 265]], [[765, 0], [990, 0], [990, 45], [765, 42]], [[868, 612], [968, 612], [865, 790], [815, 760]], [[775, 495], [835, 500], [830, 585], [770, 585]], [[710, 700], [775, 695], [770, 715], [712, 718]], [[675, 745], [780, 735], [775, 755], [680, 758]], [[318, 208], [427, 208], [427, 278], [318, 278]], [[155, 170], [250, 170], [245, 275], [155, 275]], [[700, 860], [830, 835], [810, 908], [700, 905]], [[440, 0], [535, 5], [530, 45], [490, 25]]];
const ROADS = [[[320, 160], [320, 405], [323, 580], [375, 640], [440, 740], [478, 820], [420, 905]], [[1035, 485], [1000, 570], [915, 700], [860, 800], [800, 905]], [[822, 360], [824, 455]]];
let cover, coverTex;
export function drawCover() {
  if (coverTex) return coverTex;
  const c = document.createElement('canvas'); c.width = c.height = CV; const g = c.getContext('2d', { willReadFrequently: true }), m = (p) => [px((p[0] - 151) * 3.52 - 1600), px(p[1] * 3.52 - 1600)], fill = (L, col) => { g.fillStyle = col; for (const P of L) { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...m(p))); g.closePath(); g.fill(); } };
  g.fillStyle = '#000'; g.fillRect(0, 0, CV, CV); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(1.5px)'; fill(PASTURE, '#f00'); fill(YOUNG, '#0f0'); g.strokeStyle = '#00f'; g.lineWidth = 2.6; for (const R of ROADS) { g.beginPath(); R.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...m(p))); g.stroke(); } g.lineWidth = 5; g.beginPath(); PATHS.hwy.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](px(p.x), px(p.z))); g.stroke();
  cover = g.getImageData(0, 0, CV, CV).data; const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return coverTex = t;
}
export function coverAt(x, z) { if (Math.abs(x) >= WIDE - 4 || Math.abs(z) >= WIDE - 4) return [0, 0, 0]; const o = ((px(z) | 0) * CV + (px(x) | 0)) * 4; return [cover[o] / 255, cover[o + 1] / 255, cover[o + 2] / 255]; }

export function groundMaterial() {
  const m = rough({ roughness: 1, metalness: 0, envMapIntensity: .6 }), t = (n) => ({ value: n });
  return patch(m, {
    uniforms: { tL: t(TEX.litter.map), tLn: t(TEX.litter.normalMap), tG: t(TEX.gravel.map), tGn: t(TEX.gravel.normalMap), tT: t(TEX.turf.map), tTn: t(TEX.turf.normalMap), tC: t(drawCover()) },
    fragPars: 'uniform sampler2D tL,tLn,tG,tGn,tT,tTn,tC; float gRough=1.; vec3 gN=vec3(0.); float gPud=0.;',
    frag: /* glsl */`
      vec2 p=vWPos.xz; vec4 a=texture2D(uF0,p/${LAND * 2}.+.5); vec4 b=land1(p);
      float far=smoothstep(${LAND - 6}.,${LAND}.,max(abs(p.x),abs(p.y)));
      float n1=fbm(p*.13), n2=vnoise(p*1.9), n3=fbm(p*.6+9.);
      float la=mix(abs(a.x),12.,far), tr=mix(a.z,12.,far), clr=mix(a.w,0.,far), ms=mix(a.y,-20.,far), hw=mix(b.w,30.,far), ha=abs(hw);
      vec2 q=mat2(.8,.6,-.6,.8)*p;
      vec3 cL=mix(texture2D(tL,p*.42).rgb,texture2D(tL,q*.17+.3).rgb,.35), cG=mix(texture2D(tG,p*.47).rgb,texture2D(tG,q*.21).rgb,.3), cT=mix(texture2D(tT,p*.5).rgb,texture2D(tT,q*.19).rgb,.4);
      vec3 nL=texture2D(tLn,p*.42).xyz*2.-1., nG=texture2D(tGn,p*.47).xyz*2.-1., nT=texture2D(tTn,p*.5).xyz*2.-1.;
      float moss=smoothstep(.42,.6,n1+(n3-.5)*.5)*(1.-clr);
      vec3 c=cL*mix(.85,1.15,n1); vec3 nn=nL;
      c=mix(c,cT*vec3(.75,1.2,.5),moss*.85); nn=mix(nn,nT*.7,moss*.7);
      float gr=smoothstep(.25,.6,clr+(n3-.5)*.55);
      c=mix(c,cT*mix(vec3(1.15,1.45,.75),vec3(1.5,1.5,.85),n1),gr); nn=mix(nn,nT,gr);
      // needles trodden into red-brown dust
      float path=1.-smoothstep(.55,1.35,tr+(n2-.5)*.8);
      vec3 dust=mix(cL*vec3(1.75,1.45,1.25),cG*vec3(1.15,.92,.74),.35)*(.8+.4*n2);
      c=mix(c,dust,path*.92); nn=mix(nn,nL*.6,path);
      float road=1.-smoothstep(1.05,1.9,la+(n2-.5)*.8+(n1-.5)*.6);
      road*=1.-.6*(1.-smoothstep(4.,9.,length(p-vec2(117.,-142.))))*smoothstep(.35,.6,n3+.12);
      float mid=smoothstep(.62,.2,la)*smoothstep(.3,.5,n3+.12);
      c=mix(c,mix(dust,cG*vec3(1.2,1.02,.82),smoothstep(.45,.7,n3)*.6),road*.92); nn=mix(nn,nG*.6,road); c=mix(c,cT*vec3(.95,1.35,.55),mid*road*.85);
      // the marsh: black mud under sedge, yellow-green from a distance
      float mk=smoothstep(-2.5,1.5,ms); float dist=length(vWPos-uEye);
      vec3 cM=mix(cG*vec3(.30,.25,.17),cT*vec3(.9,1.15,.5),smoothstep(.35,.6,n3)); vec3 fM=mix(vec3(.07,.115,.022),vec3(.165,.18,.042),smoothstep(.3,.7,fbm(p*.055+3.))); fM*=mix(.55,1.25,vnoise(p*.7)*.6+n2*.4); fM=mix(fM,vec3(.12,.075,.035),smoothstep(.62,.74,fbm(p*.09+40.))*.7)*(.7+.6*n3);
      c=mix(c,mix(cM,fM,smoothstep(26.,62.,dist)),mk); nn=mix(nn,nT,mk);
      float mdw=1.-smoothstep(.75,1.1,length((p-vec2(-61.,126.))/vec2(13.,20.))+(n3-.5)*.4); c=mix(c,cT*vec3(.75,1.5,.55)*mix(1.,.8,smoothstep(26.,62.,dist)),mdw*mk*.9);
      float bank=1.-smoothstep(.5,1.3,mix(b.z,16.,far)+(n2-.5)*.6); c=mix(c,cG*vec3(.34,.28,.2),bank);
      gPud=(1.-smoothstep(.16,.46,abs(la-.8)))*road*smoothstep(.66,.74,vnoise(p*.21)+uWet*.3)*smoothstep(.75,.45,n3)*uWet;
      float wet=max(uWet*(.6+.4*n2),max(max(gPud,mk*.55),1.-smoothstep(.6,1.4,mix(b.z,16.,far))));
      c*=mix(1.,.6,wet); gRough=mix(.95,.6,wet*wet); gRough=mix(gRough,.06,gPud); c=mix(c,vec3(.035,.028,.02),gPud*.8);
      // State Route 508: worn chip seal, white edge lines, double yellow, gravel shoulder
      float sh=1.-smoothstep(5.4,6.9,ha+(n2-.5)*1.2); c=mix(c,cG*vec3(1.,.9,.78),sh); nn=mix(nn,nG,sh);
      float tar=1.-smoothstep(4.05,4.25,ha+(n2-.5)*.18); float wr=.5+.5*cos((ha-1.75)*3.4);
      vec3 cA=vec3(.115,.115,.12)*(.75+.35*vnoise(p*46.)+.25*n1)*(1.-.18*wr); float wl=1.-smoothstep(.045,.065,abs(ha-3.45)), yl=1.-smoothstep(.045,.065,abs(ha-.27)); float worn=smoothstep(.18,.5,vnoise(p*7.)+.25);
      cA=mix(cA,vec3(.62,.62,.6),wl*worn); cA=mix(cA,vec3(.62,.39,.05),yl*worn); c=mix(c,cA*(1.-uWet*.35),tar); nn=mix(nn,vec3(0.,0.,1.),tar); gRough=mix(gRough,mix(.88,.28,uWet),tar);
      nn=mix(nn,vec3(0.,0.,1.),gPud);
      float nearK=1.-smoothstep(25.,90.,dist); gN=vec3(nn.x,0.,nn.y)*nearK*1.1;
      // beyond the lot: pasture, young cuts and forest as seen from the air
      float dw=smoothstep(${LAND - 14}.,${LAND + 4}.,max(abs(p.x),abs(p.y))); if(dw>0.){
        vec4 cv=texture2D(tC,p/${WIDE * 2}.+.5); float inW=1.-smoothstep(1500.,1590.,max(abs(p.x),abs(p.y))); float r0=length(p), tw=fbm(p*.045)*.6+vnoise(p*.17)*.4;
        vec3 wood=mix(vec3(.006,.016,.009),vec3(.024,.043,.016),tw)*mix(1.,1.5,smoothstep(.55,.75,fbm(p*.006+5.)));
        float cut=smoothstep(.60,.63,vnoise(floor(p/420.)*7.3+fbm(p*.0021)*2.))*smoothstep(1800.,2600.,r0); wood=mix(wood,mix(vec3(.03,.055,.018),vec3(.12,.09,.06),step(.5,hash12(floor(p/420.)))),cut*.85);
        vec3 hay=mix(vec3(.185,.15,.055),vec3(.085,.12,.028),smoothstep(.35,.7,fbm(p*.011+2.)))*(.8+.4*n1);
        wood=mix(wood,hay,cv.r*inW); wood=mix(wood,mix(vec3(.075,.12,.04),vec3(.17,.14,.09),smoothstep(.45,.7,fbm(p*.02))),cv.g*inW); wood=mix(wood,vec3(.13,.13,.13),smoothstep(.35,.8,cv.b)*inW*smoothstep(${LAND}.,${LAND + 60}.,max(abs(p.x),abs(p.y))));
        c=mix(c,wood,dw); }
      ${LITE ? 'c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.84)*.96+.007;' : ''}
      diffuseColor.rgb=c;`,
    rough: 'roughnessFactor=gRough;', norm: 'normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);',
  });
}

export function buildGround(scene) {
  const mat = groundMaterial(), C = 32, group = new THREE.Group();
  for (let cx = -LAND; cx < LAND; cx += C) for (let cz = -LAND; cz < LAND; cz += C) {
    let a = 99, h = 99; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) { a = Math.min(a, Math.abs(sample(F.lat, cx + i * 2, cz + j * 2))); h = Math.min(h, sample(F.trail, cx + i * 2, cz + j * 2), Math.abs(sample(F.hwy, cx + i * 2, cz + j * 2)) - 6, -sample(F.marsh, cx + i * 2, cz + j * 2)); }
    const n = a < 3 ? 96 : h < 3 ? 48 : 28, s = C / n, w = n + 3, P = new Float32Array(w * w * 3), Q = new Float32Array(w * w * 3), I = [], e = .3;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const gi = clamp(i - 1, 0, n), gj = clamp(j - 1, 0, n), x = cx + gi * s, z = cz + gj * s, o = (j * w + i) * 3, skirt = gi !== i - 1 || gj !== j - 1, y = height(x, z);
      P[o] = x; P[o + 1] = y - (skirt ? 2.5 : 0); P[o + 2] = z;
      const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = 1 / Math.hypot(nx, 2 * e, nz); Q[o] = nx * l; Q[o + 1] = 2 * e * l; Q[o + 2] = nz * l;
    }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const k = j * w + i; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  // the real hills, out to 14 km
  const A = 540, R = 130, P = new Float32Array((A + 1) * R * 3), I = [];
  for (let j = 0; j < R; j++) { const r = 232 * Math.pow(13900 / 232, j / (R - 1)); for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, o = (j * (A + 1) + i) * 3, [f, g, b] = coverAt(x, z), wood = 1 - Math.max(f, g, b); P[o] = x; P[o + 1] = base(x, z) + smooth(950, 1500, r) * wood * (12 + 9 * noise2(x * .03, z * .03)) - (Math.max(Math.abs(x), Math.abs(z)) < LAND ? 2.4 : 0) - (b > .2 && r < 700 ? .8 : 0) - r * r / (2 * 7.3e6); P[o + 2] = z; } }
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const hills = new THREE.Mesh(g, mat); hills.frustumCulled = false; group.add(hills);
  // the highway carries on past the detailed ground
  { const S = [], U2 = [], J = []; let al = 0, last = null; for (const p of PATHS.hwy) { const i = PATHS.hwy.indexOf(p), q = PATHS.hwy[Math.min(PATHS.hwy.length - 1, i + 1)], o = PATHS.hwy[Math.max(0, i - 1)], d = q.clone().sub(o).normalize(); if (last) al += p.distanceTo(last); last = p; const y = base(p.x, p.z) + .55; for (const s of [-4.6, 4.6]) { S.push(p.x + d.z * s, y - (Math.max(Math.abs(p.x), Math.abs(p.z)) < LAND - 1 ? 4 : 0), p.z - d.x * s); U2.push(s, al); } if (i) { const k = i * 2; J.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(S, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); e.setIndex(J); e.computeVertexNormals();
    const m = patch(new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .3, side: THREE.DoubleSide }), { vertPars: 'varying vec2 vS;', vert: 'vS=uv;', fragPars: 'varying vec2 vS;', frag: 'float ha=abs(vS.x); vec3 cA=vec3(.115,.115,.12)*(.85+.3*vnoise(vWPos.xz*3.)); cA=mix(cA,vec3(.6),1.-smoothstep(.05,.08,abs(ha-3.45))); cA=mix(cA,vec3(.62,.39,.05),1.-smoothstep(.05,.08,abs(ha-.27))); diffuseColor.rgb=mix(cA,vec3(.2,.17,.13),step(4.1,ha));' });
    const r = new THREE.Mesh(e, m); r.frustumCulled = false; group.add(r); }
  scene.add(group); return group;
}

const WATER = /* glsl */`
  float dp=vWPos.y-land1(vWPos.xz).y;
  vec2 s=vWPos.xz*1.3+uTime*vec2(.10,.05); float e=.06;
  float w0=fbm(s)+.4*vnoise(s*3.7+uTime*.5), wx=fbm(s+vec2(e,0.))+.4*vnoise((s+vec2(e,0.))*3.7+uTime*.5), wy=fbm(s+vec2(0.,e))+.4*vnoise((s+vec2(0.,e))*3.7+uTime*.5);
  gN=vec3(w0-wx,0.,w0-wy)/e*(.012+.03*uWind)*(1.+uRain*2.);
  float scum=smoothstep(.66,.80,fbm(vWPos.xz*.35+7.)+smoothstep(.25,.0,dp)*.22); vec3 mud=mix(vec3(.020,.018,.013),vec3(.070,.042,.022),smoothstep(.45,.1,dp));
  diffuseColor.rgb=mix(mud,vec3(.12,.17,.035)*(.7+.6*vnoise(vWPos.xz*14.)),scum*.75); gFoam=scum;
  diffuseColor.a=smoothstep(-.02,.05,dp)*mix(.72,.97,smoothstep(0.,.35,dp));`;
const water = () => patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .06, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.1 }), { fragPars: 'uniform float uWind; float gFoam=0.; vec3 gN=vec3(0.);', frag: WATER, rough: 'roughnessFactor=mix(.05,.8,gFoam);', norm: 'normal=normalize((viewMatrix*vec4(normalize(vec3(0.,1.,0.)+gN),0.)).xyz);' });
/** two still pools and the slow stream that joins them */
export function buildWater(scene) {
  const mat = water(), add = (P, I) => { const g = new THREE.BufferGeometry(), n = new Float32Array(P.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; scene.add(m); return m; };
  for (const p of POOLS) { const x = p.p.map((q) => q[0]), z = p.p.map((q) => q[1]), a = Math.min(...x) - 3, b = Math.max(...x) + 3, c = Math.min(...z) - 3, d = Math.max(...z) + 3; add([a, p.level, c, b, p.level, c, a, p.level, d, b, p.level, d], [0, 2, 1, 1, 2, 3]); }
  const path = PATHS.creek, P = [], I = []; path.forEach((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], d = b.clone().sub(a).normalize(); for (const s of [-1.5, 1.5]) P.push(p.x + d.z * s, creekLv[i], p.z - d.x * s); if (i) { const o = i * 2; I.push(o - 2, o - 1, o, o - 1, o + 1, o); } }); return add(P, I);
}
