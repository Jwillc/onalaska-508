// James: a jointed figure sculpted in code (no photo and no model file), and the joints that let him stand, sit, lie, climb and swing an axe.
// In his own frame y is up, +z is where he faces and +x is his left. Every limb hangs along its own -y.
import * as THREE from 'three';
import { LITE, v3, clamp, mix, smooth, rng, noise2, fbm2, patch } from './core.js';

const R = Math.PI, col = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const ARM = { x: .190, y: 1.415, z: -.015, a: .70, l1: .285, l2: .255 }, LEG = { x: .096, y: .92, l1: .415, l2: .415 }, EYE = [.0318, 0, .0705], HEAD = v3(0, .085, .012);
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, arm: [5, 11], fore: [6, 12], hand: [7, 13], fa: [8, 14], fb: [9, 15], thumb: [10, 16], thigh: [17, 20], shin: [18, 21], foot: [19, 22], toe: [23, 24] };

// ---- shapes: grids of points gathered into one mesh per material
class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.si = []; this.sw = []; this.m = null; }
  /** f(u, v) gives a point; around closes the grid in u; tint(u, v, p) a colour; hold(u, v, p) up to four [bone, share] */
  grid(nu, nv, f, { around = true, tint = () => [1, 1, 1], hold, flip = false, norm } = {}) {
    const b = this.p.length / 3, w = around ? nu : nu + 1, q = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) { const u = i / nu, v = j / nv, p = f(u, v), a = this.m ? v3(...p).applyMatrix4(this.m).toArray() : p; q.push(a); this.p.push(...a); this.c.push(...tint(u, v, p)); if (hold) { const h = hold(u, v, p); for (let k = 0; k < 4; k++) { this.si.push(h[k] ? h[k][0] : 0); this.sw.push(h[k] ? h[k][1] : 0); } } if (norm) this.n.push(...norm(u, v, p)); }
    const N = q.map(() => v3()), A = v3(), C = v3(), tri = (x, y, z) => { if (flip) [y, z] = [z, y]; this.i.push(b + x, b + y, b + z); A.set(q[y][0] - q[x][0], q[y][1] - q[x][1], q[y][2] - q[x][2]); C.set(q[z][0] - q[x][0], q[z][1] - q[x][1], q[z][2] - q[x][2]); A.cross(C); N[x].add(A); N[y].add(A); N[z].add(A); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, d = j * w + (i + 1) % w, e = a + w, g = d + w; tri(a, d, e); tri(d, g, e); }
    if (!norm) for (const n of N) { n.normalize(); this.n.push(n.x, n.y, n.z); } return this;
  }
  /** a round tube through points, r a number or a function of the way along */
  tube(pts, r, tint, hold, sides = 8, n = pts.length * 3) {
    const k = new THREE.CatmullRomCurve3(pts.map((p) => v3(...p))), fr = k.computeFrenetFrames(n), P = Array.from({ length: n + 1 }, (_, i) => k.getPoint(i / n)); return this.grid(sides, n, (u, v) => { const i = Math.round(v * n), a = u * 2 * R, q = (typeof r === 'function' ? r(v) : r) * (v === 0 || v === 1 ? .35 : 1); return P[i].clone().addScaledVector(fr.normals[i], Math.cos(a) * q).addScaledVector(fr.binormals[i], Math.sin(a) * q).toArray(); }, { tint, hold });
  }
  geometry() { const g = new THREE.BufferGeometry(), s = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); s('position', this.p, 3); s('normal', this.n, 3); s('color', this.c, 3); if (this.si.length) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); s('skinWeight', this.sw, 4); } g.setIndex(this.i); return g; }
}
/** reads a table of rows [key, a, b, ...] at x, smoothly */
const table = (T) => (x) => { let i = 1; while (i < T.length - 1 && x > T[i][0]) i++; const p = T[i - 1], q = T[i], a = T[Math.max(0, i - 2)], b = T[Math.min(T.length - 1, i + 1)], h = q[0] - p[0], t = clamp((x - p[0]) / h), t2 = t * t, t3 = t2 * t; return p.slice(1).map((_, k) => { k++; const s0 = (q[k] - a[k]) / (q[0] - a[0] || 1) * h, s1 = (b[k] - p[k]) / (b[0] - p[0] || 1) * h; return (2 * t3 - 3 * t2 + 1) * p[k] + (t3 - 2 * t2 + t) * s0 + (3 * t2 - 2 * t3) * q[k] + (t3 - t2) * s1; }); };
const oval = (a, n) => { const c = Math.cos(a), s = Math.sin(a), f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n); return [f(s), f(c)]; };   // a = 0 looks forward

// ---- the head, as one smooth lump: distances to simple solids, melted together
const sm = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, cut = (a, b, k) => -sm(-a, b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return b < 1e-6 ? -Math.min(rx, ry, rz) : a * (a - 1) / b; };
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(ra, rb, t); };
function skull(x, y, z) {
  x = Math.abs(x);
  let d = ell(x, y, z, 0, .026, -.014, .0775, .094, .100);
  d = sm(d, ell(x, y, z, 0, -.034, .020, .0670, .078, .066), .03); d = sm(d, ell(x, y, z, 0, -.076, .034, .0560, .040, .048), .03);
  d = sm(d, ell(x, y, z, .0490, -.064, .008, .0225, .030, .033), .03); d = sm(d, ell(x, y, z, .0435, -.0355, .0475, .0280, .0270, .0285), .024); d = sm(d, ell(x, y, z, .050, -.012, .044, .019, .013, .022), .02);
  d = sm(d, rod(x, y, z, .010, .0165, .0825, .047, .0160, .0630, .0095, .0085), .016);
  d = cut(d, ell(x, y, z, EYE[0], .0035, .0915, .0175, .0100, .0150), .013);
  d = sm(d, ell(x, y, z, 0, -.066, .0700, .031, .024, .0225), .014);
  d = sm(d, rod(x, y, z, 0, .012, .0800, 0, -.027, .0990, .0072, .0094), .012); d = sm(d, ell(x, y, z, 0, -.0325, .1015, .0125, .0108, .0125), .007); d = sm(d, ell(x, y, z, .0128, -.0360, .0905, .0072, .0072, .0100), .006);
  d = cut(d, ell(x, y, z, .0062, -.0438, .0985, .0036, .0030, .0052), .003);
  const c = x * x * 9; d = sm(d, rod(x, y, z, 0, -.0632, .0905, .025, -.0638 + .0012, .0775, .0032, .0014), .004); d = sm(d, rod(x, y, z, 0, -.0722, .0895, .023, -.0680 + .0012, .0780, .0044, .0016), .005); d = cut(d, rod(x, y, z, 0, -.0674, .0960, .030, -.0640 + c * .3, .0755, .0014, .0014), .0035);
  d = sm(d, ell(x, y, z, 0, -.1010, .0640, .0230, .0165, .0215), .016);
  return d;
}
const C0 = [0, -.012, .004];
function face(az, el) { const ce = Math.cos(el), dx = Math.sin(az) * ce, dy = Math.sin(el), dz = Math.cos(az) * ce; let t = .19; for (let i = 0; i < 26; i++) { const d = skull(C0[0] + dx * t, C0[1] + dy * t, C0[2] + dz * t); t -= d * .85; if (Math.abs(d) < 5e-5) break; } return [C0[0] + dx * t, C0[1] + dy * t, C0[2] + dz * t]; }
const slope = (p, e = .0011) => v3(skull(p[0] + e, p[1], p[2]) - skull(p[0] - e, p[1], p[2]), skull(p[0], p[1] + e, p[2]) - skull(p[0], p[1] - e, p[2]), skull(p[0], p[1], p[2] + e) - skull(p[0], p[1], p[2] - e)).normalize();
const el01 = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);
/** how much beard grows at a point of the face: [moustache, beard] */
function whiskers([x, y, z]) {
  const a = Math.abs(x), n = (noise2(x * 260 + 9, y * 260 + z * 190) - .5) * .006, line = mix(-.006, -.060, smooth(.020, .078, z)) + n; let b = smooth(line + .005, line - .009, y) * smooth(-.022, -.004, z) * (z > .0 || y > -.06 ? 1 : 1);
  b = Math.max(b, smooth(.004, .012, z) * smooth(.036, .026, z) * smooth(.045, .030, y) * smooth(-.03, -.01, y) * (a > .05 ? 1 : 0)); b *= smooth(.95, 1.25, el01(a, y, 0, -.069, .0335, .0125)); b *= 1 - .75 * smooth(1.3, .6, el01(a, y, .0175, -.0870, .0095, .0060)); if (y > -.081 && a < .030 && z > .05) b *= smooth(.026, .034, a);
  const top = -.0475 - a * a * 4, m = smooth(top + .001, top - .005, y) * smooth(.041, .034, a) * smooth(-.062 - a * a * 16, -.0585 - a * a * 15, y) * (z > .055 ? 1 : 0); return [m, b * (1 - m)];
}
const hairAt = ([, y, z]) => Math.max(smooth(.037, .027, z) * smooth(-.004, .008, y), smooth(-.010, -.020, z) * smooth(-.050, -.038, y), smooth(.045, .05, y));
const SKIN = col(0xe2ab93), RED = col(0xcf8071), LIP = col(0xb9766c), PALE = col(0xeabfa8), ROOT = col(0x7a5a48);
function paint(p) {
  const [x, y, z] = p, a = Math.abs(x); let c = mix3(SKIN, PALE, .5 * smooth(.02, .06, y)); const [m, b] = whiskers(p), n = fbm2(x * 90 + 4, y * 90 + z * 70, 3);
  c = mix3(c, RED, .42 * smooth(1.2, .2, el01(a, y, .042, -.024, .030, .024)) * (z > .02 ? 1 : 0) + .40 * smooth(1.3, .3, el01(a, y, 0, -.032, .018, .016)) * smooth(.07, .09, z) + .30 * (n - .5)); if (z > .05) { c = mix3(c, col(0xb07c70), .45 * smooth(1.5, .7, el01(a, y, EYE[0], -.004, .021, .0125))); c = mix3(c, LIP, .85 * smooth(1.08, .82, el01(a, y, 0, -.0685 + a * a * 5, .0275, .0080))); c = mix3(c, col(0x5d2f2a), .75 * smooth(.0016, .0004, Math.abs(y + .0677 - a * a * 6)) * smooth(.030, .023, a)); c = mix3(c, col(0x3a1b17), .9 * smooth(1.25, .8, el01(a, y, .0062, -.0448, .0036, .0021)) * smooth(.085, .092, z)); }
  return mix3(c, ROOT, clamp(.62 * m + .72 * b));
}

/** the crown of the cap: f runs round from the front, a from the rim (0) to the button (a quarter turn) */
const rim = (f) => { const s = Math.sin(f), c = Math.cos(f); return [s * .0855, mix(.024, .0385, .5 + .5 * c), (c > 0 ? c * .1010 : c * .1020) - .010]; };
function crown(f, a) { const [x, y, z] = rim(f), fr = smooth(-.2, .9, Math.cos(f)), q = Math.pow(Math.cos(a), mix(.78, .50, fr)), h = Math.pow(Math.sin(a), mix(.98, .92, fr)), puff = 1 + .035 * Math.sin(Math.min(a * 2, R)) * mix(.4, 1, fr); return [x * q * puff, y + (.1400 - y) * h, (z + .010) * q * puff - .010 - .006 * h]; }
const out = (f, a) => { const e = .004, p = crown(f, a), u = v3(...crown(f + e, a)).sub(v3(...p)), v = v3(...crown(f, a + e)).sub(v3(...p)); return u.cross(v).normalize(); };

/** a small embroidered bear in a ranger's hat, drawn here */
function bearPatch() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), o = (x, y, rx, ry, f, s = '#1c1512', w = 6) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = f; if (w) { g.lineWidth = w; g.strokeStyle = s; g.stroke(); } g.fill(); };
  for (const s of [-1, 1]) { o(128 + s * 74, 118, 21, 20, '#6e3d20'); o(128 + s * 74, 118, 9, 9, '#3a2114', '', 0); } o(128, 158, 78, 70, '#74401f'); o(128, 182, 36, 31, '#d9ab55', '#1c1512', 3); o(128, 165, 15, 10, '#1c1512', '', 0); for (const s of [-1, 1]) { o(128 + s * 34, 134, 9, 10, '#f3ead4', '#1c1512', 3); o(128 + s * 32, 136, 4.5, 5.5, '#1c1512', '', 0); }
  g.strokeStyle = '#1c1512'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 175); g.lineTo(128, 190); g.moveTo(108, 190); g.quadraticCurveTo(128, 206, 148, 190); g.stroke();
  g.fillStyle = '#d8a63e'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(72, 92); g.lineTo(84, 40); g.quadraticCurveTo(106, 20, 128, 32); g.quadraticCurveTo(150, 20, 172, 40); g.lineTo(184, 92); g.closePath(); g.stroke(); g.fill(); g.beginPath(); g.ellipse(128, 98, 108, 17, 0, 0, 7); g.stroke(); g.fill(); g.fillStyle = '#5a3417'; g.fillRect(76, 74, 104, 14);
  g.globalCompositeOperation = 'source-atop'; const r = rng(5); for (let i = 0; i < 2600; i++) { const x = r() * 256, y = r() * 256; g.strokeStyle = r() < .5 ? 'rgba(255,220,170,.13)' : 'rgba(20,8,0,.17)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 + r() * 4, y + 8 + r() * 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function materials() {
  const o = (c, p, x = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, color: c, ...p }), { vertPars: 'varying vec3 vO;', vert: 'vO=position;', fragPars: 'varying vec3 vO;', ...x }), two = { side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }, near = 'float nr=exp(-distance(vWPos,uEye)*1.5);';
  return {
    skin: o(0xffffff, { roughness: .56, envMapIntensity: .4 }, { frag: `{ ${near} float a=vnoise(vO.xy*700.+vO.z*520.), b=vnoise(vO.zy*160.+vO.x*130.); diffuseColor.rgb*=1.+nr*((a-.5)*.13+(b-.5)*.12); }`, rough: 'roughnessFactor+=.12*(vnoise(vO.xy*300.+vO.z*210.)-.5);' }),
    shirt: o(0xffffff, { roughness: .98, envMapIntensity: .25, ...two }, { frag: `{ ${near} vec2 q=vec2(atan(vO.x,vO.z)*.18,vO.y); float w=sin(q.x*3600.)*sin(q.y*3000.); diffuseColor.rgb*=.94+.12*fbm(vO.xy*60.+vO.z*40.)+nr*.09*w; }` }),
    denim: o(0xffffff, { roughness: .95, envMapIntensity: .25, ...two }, { frag: `{ ${near} float w=sin((vO.x+vO.z)*2600.+vO.y*2600.); diffuseColor.rgb*=.86+.28*fbm(vO.xy*vec2(70.,24.)+vO.z*50.)+nr*.16*w; }` }),
    boot: o(0xffffff, { roughness: .62, envMapIntensity: .5 }, { frag: 'diffuseColor.rgb*=.75+.5*fbm(vO.xz*60.+vO.y*50.);' }), sock: o(0xb9b4a8, { roughness: 1, envMapIntensity: .2 }, { frag: 'diffuseColor.rgb*=.86+.14*sin(vO.y*900.);' }),
    hair: o(0xffffff, { roughness: .72, envMapIntensity: .35, ...two }), cap: o(0xffffff, { roughness: .95, envMapIntensity: .3, ...two }, { frag: `{ ${near} diffuseColor.rgb*=.96+.07*fbm(vO.xy*80.+vO.z*60.)+nr*.06*sin((vO.x+vO.y)*3800.)*sin((vO.z-vO.y)*3800.); }` }),
    eye: o(0xffffff, { roughness: .08, envMapIntensity: 1.1 }, { frag: '{ float r=length(vO.xy); vec3 iris=mix(vec3(.12,.05,.022),vec3(.045,.018,.009),smoothstep(.0018,.0058,r)); iris*=.75+.5*vnoise(vec2(atan(vO.y,vO.x)*9.,r*900.)); vec3 w=mix(vec3(.62,.55,.51),vec3(.55,.36,.32),smoothstep(.0072,.0118,r)); vec3 c=mix(iris,w,smoothstep(.0056,.0063,r)); c=mix(vec3(.004),c,smoothstep(.0021,.0026,r)); diffuseColor.rgb=vO.z>0.?c:w; diffuseColor.rgb*=mix(1.,.45,smoothstep(.001,.0055,vO.y)); }' }),
  };
}

export class Figure {
  constructor() {
    const g = this.g = new THREE.Group(), T = this.mats = materials(), S = { skin: new Shape(), shirt: new Shape(), denim: new Shape(), boot: new Shape(), sock: new Shape() }, N = LITE ? .62 : 1, n = (k) => Math.max(5, Math.round(k * N));
    // ---- bones
    const bones = this.bones = [], bone = (i, up, x, y, z, rz = 0) => { const b = bones[i] = new THREE.Bone(); b.position.set(x, y, z); b.rotation.z = rz; (up < 0 ? g : bones[up]).add(b); };
    bone(0, -1, 0, .95, 0); bone(1, 0, 0, .13, 0); bone(2, 1, 0, .18, -.01); bone(3, 2, 0, .23, -.005); bone(4, 3, 0, .085, .02);
    [1, -1].forEach((s, k) => { const o = k * 6; bone(5 + o, 2, s * ARM.x, ARM.y - 1.26, ARM.z + .01, s * ARM.a); bone(6 + o, 5 + o, 0, -ARM.l1, 0); bone(7 + o, 6 + o, 0, -ARM.l2, 0); bone(8 + o, 7 + o, 0, -.092, 0); bone(9 + o, 8 + o, 0, -.040, 0); bone(10 + o, 7 + o, -s * .010, -.028, .028); });
    [1, -1].forEach((s, k) => { const o = k * 3; bone(17 + o, 0, s * LEG.x, LEG.y - .95, 0); bone(18 + o, 17 + o, 0, -LEG.l1, 0); bone(19 + o, 18 + o, 0, -LEG.l2, 0); }); [1, -1].forEach((s, k) => bone(23 + k, B.foot[k], 0, -.055, .115)); g.updateMatrixWorld(true);

    // ---- shirt: the body of it, then a sleeve on each side
    const OLIVE = col(0x7b765b), body = table([[.862, .196, .142, .140], [.93, .192, .150, .132], [1.02, .186, .158, .114], [1.11, .180, .155, .112], [1.21, .187, .144, .120], [1.31, .199, .138, .128], [1.385, .204, .126, .126], [1.430, .196, .110, .116], [1.462, .164, .091, .104], [1.490, .114, .076, .088], [1.508, .080, .070, .078], [1.522, .0690, .0670, .0705]]), spineHold = (y) => { const a = smooth(.98, 1.14, y), b = smooth(1.13, 1.32, y), c = smooth(1.47, 1.56, y) * .5; return [[0, 1 - a], [1, a * (1 - b)], [2, b * (1 - c)], [3, c]]; };
    S.shirt.grid(n(56), n(54) + 4, (u, v) => { const k = clamp((v * 1.07)), y = mix(.862, 1.520, k), e = v > .935 ? (v - .935) / .065 : 0, [a, f, b] = body(y), t = u * 2 * R, [sx, sz] = oval(t, 2.35), w = 1 + .020 * Math.sin(t * 5 + y * 16 + 3 * noise2(t * 2, y * 9)) * smooth(1.18, .90, y) + .022 * (fbm2(Math.sin(t) * 3 + 8, y * 7 + Math.cos(t) * 3) - .5), bib = e ? [0, .0055, .0060, -.004][Math.min(3, Math.round(e * 3))] : 0; return [sx * (a * w + bib), y + (e > .9 ? -.006 : 0) - (sz > 0 ? .012 * sz * smooth(1.47, 1.52, y) : -.012 * -sz * -smooth(1.47, 1.52, y)), sz * ((sz > 0 ? f : b) * w + bib) - .004]; }, { tint: (u, v) => mul(OLIVE, v > .935 ? .84 : v < .02 ? .9 : 1), hold: (u, v, p) => spineHold(p[1]), flip: true });
    [1, -1].forEach((s, k) => {
      const M = new THREE.Matrix4().compose(v3(s * ARM.x, ARM.y, ARM.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * ARM.a)), v3(1, 1, 1)), arm = (y) => { const a = smooth(ARM.l1 - .05, ARM.l1 + .05, -y), b = smooth(ARM.l1 + ARM.l2 - .03, ARM.l1 + ARM.l2 + .015, -y), c = smooth(-.03, .045, -y); return c < 1 ? [[2, 1 - c], [B.arm[k], c]] : [[B.arm[k], 1 - a], [B.fore[k], a * (1 - b)], [B.hand[k], b]]; };
      for (const q of ['skin', 'shirt']) S[q].m = M;
      const slv = table([[-.08, .002, .004], [-.065, .012, .020], [-.035, .026, .045], [.01, .0480, .0650], [.08, .0640, .0720], [.15, .0680, .0725], [.205, .0690, .0735]]);
      S.shirt.grid(n(30), n(26), (u, v) => { const hem = v > .94, d = hem ? .197 : mix(-.08, .205, v / .94), [a, b] = slv(hem ? .205 : d), t = u * 2 * R, w = (1 + .035 * Math.sin(t * 3 + d * 34) * smooth(-.02, .12, d)) * (hem ? .90 : 1); return [Math.sin(t) * a * w, -d, Math.cos(t) * b * w]; }, { tint: (u, v) => mul(OLIVE, v > .86 && v < .9 ? .8 : 1), hold: (u, v, p) => arm(p[1]), flip: false });
      // arm: shoulder to wrist, a little redder at the elbow, with fine hair
      const am = table([[.05, .056, .060, 0], [.13, .054, .059, .004], [.21, .047, .050, .002], [.285, .0425, .0455, -.002], [.34, .0455, .0475, .002], [.40, .0405, .0425, .002], [.48, .0300, .0345, 0], [.54, .0230, .0315, 0], [.565, .0190, .0340, 0]]), SK = col(0xd9a088);
      S.skin.grid(n(24), n(34), (u, v) => { const d = mix(.05, .565, v), [a, b, o] = am(d), t = u * 2 * R; return [Math.sin(t) * a, -d, Math.cos(t) * b + o]; }, { tint: (u, v) => mul(mix3(SK, RED, .25 * smooth(.12, 0, Math.abs(v - .46)) + .18 * noise2(u * 9, v * 14)), 1 - .16 * smooth(.35, .75, v) * noise2(u * 60, v * 26)), hold: (u, v, p) => arm(p[1]) });
      // hand: palm, four fingers, thumb. The palm looks inward, the thumb forward
      const y0 = ARM.l1 + ARM.l2, pm = table([[.0, .0215, .0330], [.02, .0190, .0370], [.05, .0170, .0430], [.080, .0150, .0435], [.100, .0110, .0400], [.108, .003, .030]]), HC = (v) => mix3(SK, RED, .12 + .25 * v);
      S.skin.grid(n(20), n(12), (u, v) => { const d = v * .108, [a, b] = pm(d), [sx, sz] = oval(u * 2 * R, 2.7); return [sx * a, -y0 - d, sz * b + .001]; }, { tint: (u, v) => HC(v * .6), hold: () => [[B.hand[k], 1]] });
      [[.0300, .074, .0098], [.0100, .082, .0100], [-.0100, .077, .0096], [-.0285, .060, .0086]].forEach(([z, l, r0]) => S.skin.grid(n(10), n(16), (u, v) => { const t = u * 2 * R, d = v * (l + .018) - .018, r1 = r0 * (1 - .22 * v) * (1 + .07 * Math.cos((d / l) * R * 4)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - .86) / .14), 2))) + .0002; return [Math.sin(t) * r1 * .95, -y0 - .092 - d, z * (1 + v * .04) + Math.cos(t) * r1]; }, { tint: (u, v) => (v > .84 && v < .97 && Math.abs(u - (s > 0 ? .25 : .75)) < .12 ? col(0xe6b9a6) : HC(.3 + v)), hold: (u, v) => { const d = v * (l + .018) - .018, a = smooth(-.008, .008, d), b = smooth(.032, .048, d); return [[B.hand[k], 1 - a], [B.fa[k], a * (1 - b)], [B.fb[k], a * b]]; } }));
      const td = v3(-s * .42, -.78, .52).normalize(), tx = v3(0, 0, 1).cross(td).normalize(), tz = td.clone().cross(tx); S.skin.grid(n(10), n(14), (u, v) => { const t = u * 2 * R, d = v * .078 - .012, r1 = mix(.0150, .0098, smooth(0, .6, v)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - .85) / .15), 2))) + .0002, o = v3(-s * .008, -y0 - .026, .026).addScaledVector(td, d).addScaledVector(tx, Math.sin(t) * r1).addScaledVector(tz, Math.cos(t) * r1); return o.toArray(); }, { tint: (u, v) => HC(.2 + v * .8), hold: (u, v) => { const a = smooth(.05, .3, v); return [[B.hand[k], 1 - a], [B.thumb[k], a]]; } });
      for (const q of ['skin', 'shirt']) S[q].m = null;
    });
    // ---- neck
    const nk = table([[1.44, .078, .070], [1.49, .0700, .0665], [1.53, .0665, .0640], [1.59, .0650, .0610], [1.65, .0640, .0560]]);
    S.skin.grid(n(32), n(14), (u, v) => { const y = mix(1.44, 1.65, v), [a, b] = nk(y), t = u * 2 * R; return [Math.sin(t) * a, y, Math.cos(t) * b + mix(-.012, .002, v) + .0025 * Math.max(0, Math.cos(t * 1)) * smooth(1.5, 1.55, y)]; }, { tint: (u, v) => mix3(mix3(SKIN, RED, .28 + .2 * noise2(u * 30, v * 9)), ROOT, .35 * smooth(.45, .85, v) * smooth(.32, .2, Math.abs((u + .5) % 1 - .5))), hold: (u, v, p) => { const a = smooth(1.45, 1.52, p[1]), b = smooth(1.52, 1.62, p[1]); return [[2, 1 - a], [3, a * (1 - b)], [4, b]]; }, flip: true });

    // ---- jeans
    const DN = col(0x3a4a66), FADE = col(0x61759a), pel = table([[.795, .03, .03, .03], [.812, .100, .070, .085], [.85, .150, .100, .118], [.90, .170, .115, .126], [.95, .168, .122, .116], [1.0, .164, .130, .104], [1.02, .160, .128, .100]]);
    S.denim.grid(n(40), n(16), (u, v) => { const y = mix(.795, 1.02, v), [a, f, b] = pel(y), [sx, sz] = oval(u * 2 * R, 2.3); return [sx * a, y, sz * (sz > 0 ? f : b) - .004]; }, { tint: () => DN, hold: (u, v, p) => { const a = smooth(.90, .80, p[1]) * .55 * smooth(.01, .06, Math.abs(p[0])); return [[0, 1 - a], [B.thigh[p[0] > 0 ? 0 : 1], a]]; }, flip: true });
    [1, -1].forEach((s, k) => {
      const lg = table([[-.06, .070, .085, 0, -.01], [.0, .088, .104, 0, -.004], [.07, .087, .100, 0, 0], [.18, .082, .091, 0, .004], [.30, .074, .080, 0, .006], [.405, .0665, .0720, .004, .006], [.50, .0665, .0730, .006, -.006], [.60, .0670, .0745, .008, -.012], [.72, .0680, .0740, .010, -.010], [.765, .0690, .0755, .010, -.006]]);
      S.denim.grid(n(30), n(50), (u, v) => { const hem = v > .97, d = hem ? .755 : mix(-.06, .765, v / .97), [a, b, ox, oz] = lg(hem ? .765 : d), t = u * 2 * R, kn = Math.exp(-(((d - .42) / .08) ** 2)), lo = smooth(.62, .75, d), w = (1 + (.030 * kn + .040 * lo) * Math.sin(d * 150 + Math.sin(t) * 2 + s) + .02 * (fbm2(Math.sin(t) * 3 + s * 4, d * 14 + Math.cos(t) * 2) - .5)) * (hem ? .9 : 1); return [s * (LEG.x + ox) + Math.sin(t) * a * w, LEG.y - d, Math.cos(t) * b * w + oz]; }, { tint: (u, v, p) => { const f = smooth(.55, 1, Math.cos(u * 2 * R)) * smooth(.80, .62, p[1]) * smooth(.36, .56, p[1]); return mul(mix3(DN, FADE, f * .7), v > .93 ? .82 : 1); }, hold: (u, v, p) => { const d = LEG.y - p[1], a = smooth(-.03, .10, d), b = smooth(LEG.l1 - .07, LEG.l1 + .07, d); return a < 1 ? [[0, 1 - a], [B.thigh[k], a]] : [[B.thigh[k], 1 - b], [B.shin[k], b]]; } });
      // boots, and the socks that show when they are off
      for (const [q, big, C1] of [['boot', 1, col(0x6a4329)], ['sock', .86, [1, 1, 1]]]) {
        const x0 = s * (LEG.x + .010), ft = table([[-.092, .010, .020, .045], [-.085, .028, .008, .075], [-.05, .038, .003, .110], [0, .040, .002, .125], [.05, .043, .002, .100], [.10, .050, .002, .078], [.15, .049, .003, .066], [.185, .036, .008, .052], [.202, .008, .020, .034]]), so = S[q];
        so.grid(n(20), n(26), (u, v) => { const z = mix(-.092, .202, v), [a, lo, hi] = ft(z), [sx, sy] = oval(u * 2 * R, 2.5), m = (lo + hi) / 2, h = (hi - lo) / 2; return [x0 + sx * a * big + s * .006 * smooth(.02, .15, z), m * (big < 1 ? .9 : 1) + sy * h * big + (big < 1 ? .012 : .014), z * (big < 1 ? .92 : 1)]; }, { tint: () => C1, hold: (u, v, p) => { const a = smooth(.09, .14, p[2]); return [[B.foot[k], 1 - a], [k + 23, a]]; } });
        so.grid(n(18), n(9), (u, v) => { const y = mix(.075, .225, v), t = u * 2 * R; return [x0 + Math.sin(t) * mix(.041, .050, v) * big, y, Math.cos(t) * mix(.052, .056, v) * big - .010]; }, { tint: (u, v) => mul(C1, v > .85 ? .7 : 1), hold: (u, v, p) => { const a = smooth(.09, .17, p[1]); return [[B.foot[k], 1 - a], [B.shin[k], a]]; }, flip: true });
        if (q === 'boot') { so.grid(n(22), 4, (u, v) => { const t = u * 2 * R, c = Math.cos(t), z = .055 + c * .152, w = .041 + .012 * smooth(.02, .12, z), lim = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(c), 3.2)), .42), e = [1, 1.0, 1.0, .985, .0][Math.round(v * 4)], y = [.0, .0, .024, .027, .027][Math.round(v * 4)]; return [x0 + s * .005 + (Math.sin(t) > 0 ? 1 : -1) * w * lim * (v === 0 ? 0 : e), y, .055 + (z - .055) * (v === 0 ? 0 : e)]; }, { tint: () => col(0xb59b78), hold: (u, v, p) => { const a = smooth(.09, .14, p[2]); return [[B.foot[k], 1 - a], [k + 23, a]]; }, flip: true }); for (let i = 0; i < 6; i++) { const y = .100 + i * .021, z = [.080, .064, .053, .046, .044, .044][i]; so.tube([[x0 - .022, y - .004, z - .006], [x0, y + .002, z + .003], [x0 + .022, y - .004, z - .006]], .0022, () => col(0xc9a56a), () => [[y < .13 ? B.foot[k] : B.shin[k], 1]], 5, 6); } }
      }
    });
    // ---- one skinned mesh for each material
    const skel = new THREE.Skeleton(bones); this.parts = {}; for (const q in S) { const m = new THREE.SkinnedMesh(S[q].geometry(), T[q]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); m.bind(skel, new THREE.Matrix4()); this.parts[q] = m; } this.parts.sock.visible = false;
    this.buildHead(T, n); this.v = new Float32Array(SIZE); this.look = [0, 0, 0]; this.want = [0, 0]; this.blink = 2; this.t = 0; this.Q = bones.map(() => new THREE.Quaternion()); this.P = bones.map(() => v3()); this.set(pose({}));
  }

  buildHead(T, n) {
    const H = this.head = new THREE.Group(); H.position.copy(HEAD); this.bones[4].add(H); const add = (s, m, p = H) => { const q = new THREE.Mesh(s.geometry ? s.geometry() : s, m); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
    // the head itself: finer in front than behind
    const nu = LITE ? 96 : 168, nv = LITE ? 84 : 136, az = (u) => { const a = (u - .5) * 2; return R * (a * .42 + Math.pow(Math.abs(a), 2.6) * Math.sign(a) * .58); }, el = (v) => { const a = (v - .44) / .56, b = v < .44 ? (v - .44) / .44 : a; return b * R / 2 * (.62 + .38 * b * b) - .20 * (1 - b * b); }, sk = new Shape(), pts = [];
    sk.grid(nu, nv, (u, v) => { const p = face(az(u), el(v)); pts.push(p); return p; }, { tint: (u, v, p) => mix3(paint(p), col(0x54443a), .92 * hairAt(p)), norm: (u, v, p) => slope(p).toArray(), flip: false });
    add(sk, T.skin); const surf = (u, v) => { const x = clamp(u, 0, .999) * nu, y = clamp(v, 0, .999) * nv, i = x | 0, j = y | 0, w = nu, a = pts[j * w + i % w], b = pts[j * w + (i + 1) % w], c = pts[(j + 1) * w + i % w], d = pts[(j + 1) * w + (i + 1) % w], s = x - i, t = y - j; return [0, 1, 2].map((k) => mix(mix(a[k], b[k], s), mix(c[k], d[k], s), t)); };
    // ears: a dish with a rolled rim
    for (const s of [-1, 1]) { const e = new Shape(), E = new THREE.Matrix4().compose(v3(s * .0755, -.012, -.010), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.16, s * -.42, s * -.10, 'YXZ')), v3(1, 1, 1)); e.m = E; const ln = (t) => { const c = Math.cos(t), q = Math.sin(t); return [.0175 * q * (1 + .16 * c) - .004 * c, .0320 * c * (c < 0 ? .98 : 1)]; };   // outline in z, y
      e.grid(n(34), n(14), (u, v) => { const t = u * 2 * R, [z, y] = ln(t), r = v, front = smooth(.2, -.8, -z / .0175), h = .004 + .0125 * smooth(.35, .85, r) * (1 - .55 * front) - .006 * smooth(.86, 1, r) - .004 * Math.exp(-(((r - .62) / .09) ** 2)) * (1 - front) - .0065 * smooth(.42, .1, r) * (y > -.02 ? 1 : .3); return [s * h, y * r, -z * r]; }, { tint: (u, v) => mix3(mix3(SKIN, RED, .55), col(0x8a4238), .5 * smooth(.5, .1, v)), flip: s < 0 }); e.grid(n(34), 5, (u, v) => { const [z, y] = ln(u * 2 * R), k = 1 - .30 * v; return [s * (.0065 - .020 * v), y * k, -z * k]; }, { tint: () => mix3(SKIN, RED, .45), flip: s > 0 }); const m = add(e, T.skin); m.material = this.earMat ||= T.skin; }
    // eyes, and lids that can close
    this.eyes = []; this.lids = []; for (const s of [-1, 1]) {
      const ball = new THREE.SphereGeometry(.0121, 24, 18); ball.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3)); const e = add(ball, T.eye); e.position.set(s * EYE[0], EYE[1], EYE[2]); e.castShadow = false; this.eyes.push(e);
      const lid = (up) => { const q = new Shape(), r0 = .0134; q.grid(n(26), n(9), (u, v) => { const a = mix(-1.42, 1.42, u), edge = up ? .055 + .20 * Math.cos(a * 1.05) : -.10 - .22 * Math.cos(a * 1.1), b = mix(edge, up ? 1.5 : -1.5, Math.pow(v, 1.15)), r = r0 + (v < .06 ? -.0009 : 0) + .0006 * smooth(.0, .4, v) - (up ? .0012 : .0042) * v * v; return [Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r]; }, { around: false, tint: (u, v) => (v < .12 ? col(up ? 0x5b3329 : 0xb0776a) : mix3(mix3(SKIN, col(0xb98474), up ? .55 : .5), SKIN, smooth(.3, 1, v) * .5)), flip: !up }); const m = add(q, T.skin); m.position.set(s * EYE[0], EYE[1], EYE[2]); m.rotation.z = s * -.04; return m; }; this.lids.push([lid(true), lid(false)]);
    }
    // ---- beard, moustache, brows and the hair that shows under the cap: tapered blades, each one bent
    const h = new Shape(), r = rng(77), BR = [col(0x9a6a49), col(0x7a5238), col(0x54392b), col(0xa87750)], GR = [col(0xc4b6a3), col(0xa8957f), col(0xd8ccbb)], DK = [col(0x54402f), col(0x634b39), col(0x433226)], wide = LITE ? 1.7 : 1, blade = (p, nm, dir, len, w, c, bend = .35) => { const d = dir.clone().normalize(), sd = d.clone().cross(nm).normalize(), b = h.p.length / 3; for (const [t, k] of [[0, 1], [.5, .8]]) { const q = v3(...p).addScaledVector(nm, -.0008).addScaledVector(d, len * t).addScaledVector(nm, -bend * len * t * t).addScaledVector(v3(0, -1, 0), len * .12 * t * t); for (const s of [-1, 1]) { h.p.push(q.x + sd.x * s * w * k, q.y + sd.y * s * w * k, q.z + sd.z * s * w * k); const N = nm.clone().addScaledVector(sd, s * .5).normalize(); h.n.push(N.x, N.y, N.z); h.c.push(...mul(c, .55 + .45 * t * 1.6)); } } const q = v3(...p).addScaledVector(d, len).addScaledVector(nm, -bend * len).addScaledVector(v3(0, -1, 0), len * .12); h.p.push(q.x, q.y, q.z); h.n.push(nm.x, nm.y, nm.z); h.c.push(...mul(c, 1.12)); h.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4); };
    const pick = (a) => a[r() * a.length | 0], many = LITE ? 5200 : 15000; let made = 0; for (let i = 0; i < many * 9 && made < many; i++) {
      const v = r() * .66, u = .5 + (r() - .5) * .74, p = surf(u, v), [m, b] = whiskers(p), k = Math.max(m, b); if (r() > k * k * (p[2] < .02 ? .8 : 1)) continue; if (p[1] < -.09 && p[2] < .02) continue; const nm = slope(p), a = Math.abs(p[0]), s = Math.sign(p[0]) || 1; made++;
      if (m > b) { blade(p, nm, v3(s * (.55 + a * 14) + (r() - .5) * .5, -.75, .1).addScaledVector(nm, .42), .0085 + r() * .0045, .00033 * wide, mul(r() < .16 ? pick(GR) : pick(BR), .85 + r() * .3), .45); continue; }
      const chin = smooth(-.072, -.105, p[1]), jaw = smooth(-.03, -.08, p[1]), mid = smooth(.016, .004, a) * chin, clump = noise2(p[0] * 240 + 40, p[1] * 200 + p[2] * 160), gray = clamp(.10 + .24 * jaw + .34 * chin - .35 * mid + (clump - .5) * 1.1), dark = clamp(.15 + .55 * mid + (.5 - clump) * .5), c = r() < gray ? pick(GR) : r() < dark ? BR[2] : pick(BR), len = mix(.0055, .0125, jaw) + .007 * chin; blade(p, nm, v3((clump - .5) * .9 + (r() - .5) * .35 + s * .10, -1, .12 + .25 * chin).addScaledVector(nm, .62 + .25 * chin), len * (.75 + r() * .5), .00036 * wide, mul(c, .82 + r() * .34), .30);
    }
    for (let i = 0; i < (LITE ? 420 : 1050); i++) { const s = r() < .5 ? -1 : 1, t = r(), x = mix(.0105, .0520, t), y = mix(.0125, .0155, smooth(0, .55, t)) - .0045 * smooth(.6, 1, t) + (r() - .5) * .0066 * (1 - .55 * t) * (1 - .3 * smooth(.2, 0, t)); let z = .11; for (let k = 0; k < 14; k++) z -= skull(s * x, y, z); const p = [s * x, y, z], nm = slope(p); blade(p, nm, v3(s * mix(.35, 1.1, t), mix(.55, -.20, t) + (r() - .5) * .3, 0).addScaledVector(nm, .22), .0055 + r() * .003, .00030 * wide, mul(pick(DK), .9 + r() * .5), .15); }
    for (let i = 0; i < (LITE ? 3600 : 13000); i++) { const u = r(), v = .28 + r() * .40, p = surf(u, v); if (p[1] > .050 || r() > hairAt(p)) continue; const nm = slope(p); blade(p, nm, v3((r() - .5) * .3, -1, -.45).addScaledVector(nm, .20), .0070 + r() * .005, .00042 * wide, mul(r() < (p[2] > -.03 ? .30 : .12) ? pick(GR) : pick(DK), .75 + r() * .5), .2); }
    const hair = add(h, T.hair); hair.castShadow = false;
    // ---- the cap
    const c = new Shape(), CR = col(0xe6dabb), DB = col(0x5d5142), UN = col(0x352a26); c.grid(n(64), n(22), (u, v) => crown((u - .5) * 2 * R, v * R / 2 * .995), { tint: (u, v) => mul(CR, v < .03 ? .85 : 1), flip: false }); c.grid(n(64), 3, (u, v) => { const p = rim((u - .5) * 2 * R); return [p[0] * (1 - .035 * v), p[1] + .016 * v, (p[2] + .01) * (1 - .035 * v) - .01]; }, { tint: () => mul(CR, .45), flip: true });
    for (const f of [-.66, .66, -1.75, 1.75, R]) c.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 1.5 + .02, p = crown(f, a), o = out(f, a); return [p[0] + o.x * .0002, p[1] + o.y * .0002, p[2] + o.z * .0002]; }), .0008, () => mul(CR, .72), undefined, 5, 18); { const b = new THREE.SphereGeometry(.0065, 12, 8), k = c.p.length / 3; for (let i = 0; i < b.attributes.position.count; i++) { c.p.push(b.attributes.position.getX(i), .1395 + b.attributes.position.getY(i) * .55, -.016 + b.attributes.position.getZ(i)); c.n.push(b.attributes.normal.getX(i), b.attributes.normal.getY(i), b.attributes.normal.getZ(i)); c.c.push(...DB); } for (const i of b.index.array) c.i.push(k + i); }
    const W = 1.12, brim = (s, w, d) => { const f = s * W, [x, y, z] = rim(f), ext = .0760 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.7)), .62); return [x * (1 + .10 * w * (1 - Math.abs(s))) + 0, y + .001 - .0200 * s * s * (.25 + .75 * w) - .0105 * w * (1 - .4 * s * s) - d, z - .002 + ext * w]; }; c.grid(n(44), n(12), (u, v) => brim(u * 2 - 1, v, 0), { around: false, tint: () => DB, flip: true }); c.grid(n(44), n(12), (u, v) => brim(u * 2 - 1, v, .0028), { around: false, tint: () => UN }); c.grid(n(44), 1, (u, v) => brim(u * 2 - 1, 1, v * .0028), { around: false, tint: () => mul(DB, .8), flip: true });
    c.tube(Array.from({ length: 21 }, (_, i) => { const f = mix(-W, W, i / 20) * .985, p = rim(f), q = Math.hypot(p[0], p[2] + .01); return [p[0] * (1 + .0032 / q), p[1] + .0042, (p[2] + .01) * (1 + .0032 / q) - .01]; }), .0021, (u, v) => mul(col(0xc97328), .85 + .3 * ((v * 90 + u * 2) % 1)), undefined, 6, n(90)); add(c, T.cap);
    { const G = 14, q = new THREE.PlaneGeometry(1, 1, G, G), P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) { const f = P.getX(i) * .96 * (1 + .1 * P.getY(i)), a = .64 + P.getY(i) * .98, p = crown(f, a), o = out(f, a); P.setXYZ(i, p[0] + o.x * .0011, p[1] + o.y * .0011, p[2] + o.z * .0011); N.setXYZ(i, o.x, o.y, o.z); } const m = add(q, patch(new THREE.MeshStandardMaterial({ map: bearPatch(), transparent: true, roughness: .9, envMapIntensity: .3, polygonOffset: true, polygonOffsetFactor: -2 }))); m.castShadow = false; }
  }

  set(v) { this.v.set(v); }
  /** puts every joint where the pose asks. aim: a point in his own frame to look at, or nothing; dt drives blinking and the turn of the head */
  apply(dt, aim, wave = 0) {
    const v = this.v, Q = this.Q, P = this.P, e = this.e ||= new THREE.Euler(0, 0, 0, 'YXZ'), q = this.q ||= new THREE.Quaternion(), E = (i, k = 1) => q.setFromEuler(e.set(v[i] * k, v[i + 1] * k, v[i + 2] * k)); this.t += dt;
    const br = Math.sin(this.t * 1.55) * .012; P[0].set(v[0], v[1], v[2]); Q[0].copy(E(3)); Q[1].copy(Q[0]).multiply(E(6)); v[9] -= br; Q[2].copy(Q[1]).multiply(E(9)); v[9] += br; const down = (i, up, x, y, z) => P[i].set(x, y, z).applyQuaternion(Q[up]).add(P[up]); down(1, 0, 0, .13, 0); down(2, 1, 0, .18, -.01); down(3, 2, 0, .23, -.005);
    // where to look: the pose's own turn of the head, bent towards the aim
    Q[3].copy(Q[2]).multiply(E(12, .4)); down(4, 3, 0, .085, .02); let hx = v[12], hy = v[13], ex = 0, ey = 0; if (aim) { const d = v3().copy(aim).sub(P[4]).applyQuaternion(q.copy(Q[2]).invert()), y = Math.atan2(d.x, d.z), x = -Math.atan2(d.y - .08, Math.hypot(d.x, d.z)); if (Math.abs(y) < 1.7) { hx = clamp(x, -.55, .5) * .85; hy = clamp(y, -1.05, 1.05) * .85; ex = clamp(x - hx, -.3, .3); ey = clamp(y - hy, -.5, .5); } }
    const k = 1 - Math.exp(-dt * 5), L = this.look; L[0] += (hx - L[0]) * k; L[1] += (hy - L[1]) * k; Q[3].copy(Q[2]).multiply(q.setFromEuler(e.set(L[0] * .4, L[1] * .4, v[14] * .4))); down(4, 3, 0, .085, .02); Q[4].copy(Q[3]).multiply(q.setFromEuler(e.set(L[0] * .6, L[1] * .6, v[14] * .6)));
    this.want[0] += (ex - this.want[0]) * Math.min(1, dt * 14); this.want[1] += (ey - this.want[1]) * Math.min(1, dt * 14); for (const o of this.eyes) o.rotation.set(this.want[0], this.want[1], 0);
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.8 + Math.random() * 3.6; const sh = clamp(Math.max(v[57], this.blink < 0 ? Math.sin(-this.blink / .16 * R) * 1.2 : 0)); for (const [u, w] of this.lids) { u.rotation.x = sh * .50 + this.want[0] * .5; w.rotation.x = -sh * .10; }
    // arms
    const T = this.T ||= Array.from({ length: 8 }, () => v3()), [S, W, X, Y, Z, D, H, G] = T; [1, -1].forEach((s, i) => {
      const o = 15 + i * 13, A = B.arm[i]; G.set(v[o], v[o + 1], v[o + 2]); Z.set(v[o + 3], v[o + 4], v[o + 5]); X.set(v[o + 6], v[o + 7], v[o + 8]); D.set(v[o + 9], v[o + 10], v[o + 11]); let curl = v[o + 12];
      if (wave && s < 0) { const w = smooth(0, 1, wave), a = v3(-.30 + .07 * Math.sin(this.t * 9.5), .33, .20).applyQuaternion(Q[2]).add(P[2]); G.lerp(a, w); Z.lerp(v3(.95, .25 * Math.sin(this.t * 9.5), .1).applyQuaternion(Q[2]), w); X.lerp(v3(0, .1, 1).applyQuaternion(Q[2]), w); D.lerp(v3(-.5, -1, -.1).applyQuaternion(Q[2]), w); curl = mix(curl, .06, w); }
      X.multiplyScalar(-s).normalize(); Z.addScaledVector(X, -Z.dot(X)).normalize(); Y.crossVectors(Z, X); const M = this.M ||= new THREE.Matrix4(); Q[B.hand[i]].setFromRotationMatrix(M.makeBasis(X, Y, Z)); W.set(-s * .022, -.085, 0).applyQuaternion(Q[B.hand[i]]).negate().add(G);   // the wrist, from where the palm should be
      S.set(s * ARM.x, ARM.y - 1.26, ARM.z + .01); const up = W.clone().sub(P[2]).applyQuaternion(q.copy(Q[2]).invert()), lift = smooth(.10, .50, up.y); S.y += .045 * lift; S.x -= s * .025 * lift; S.z += .03 * smooth(.15, .45, up.z); const off = S.clone(); S.applyQuaternion(Q[2]).add(P[2]);
      this.bend(S, W, ARM.l1, ARM.l2, D, H); const put = (b, from, to) => { Y.subVectors(from, to).normalize(); Q[b].setFromRotationMatrix(M.makeBasis(X.copy(this.hinge), Y, Z.crossVectors(X, Y))); }; this.hinge.crossVectors(Y.subVectors(S, H).normalize(), Z.copy(D).negate()).normalize(); put(A, S, H); put(B.fore[i], H, W); { const f = Q[B.fore[i]]; q.copy(f).invert().multiply(Q[B.hand[i]]); let a = 2 * Math.atan2(q.y, q.w); a = Math.atan2(Math.sin(a), Math.cos(a)); f.multiply(q.set(0, Math.sin(a * .27), 0, Math.cos(a * .27))); }   // the forearm takes half of the hand's twist
      const bo = this.bones, loc = (b, p) => bo[b].quaternion.copy(q.copy(Q[p]).invert()).multiply(Q[b]); bo[A].position.copy(off); loc(A, 2); loc(B.fore[i], A); loc(B.hand[i], B.fore[i]); bo[B.fa[i]].rotation.z = -s * curl * 1.35; bo[B.fb[i]].rotation.z = -s * curl * 1.55; bo[B.thumb[i]].rotation.set(0, s * curl * -.55, -s * curl * .45);
      // legs
      const f = 41 + i * 8, th = B.thigh[i]; S.set(s * LEG.x, LEG.y - .95, 0).applyQuaternion(Q[0]).add(P[0]); W.set(v[f], v[f + 1], v[f + 2]); D.set(v[f + 3], v[f + 4], v[f + 5]); this.bend(S, W, LEG.l1, LEG.l2, D, H); this.hinge.crossVectors(Y.subVectors(S, H).normalize(), Z.copy(D)).normalize(); put(th, S, H); put(B.shin[i], H, W); Q[B.foot[i]].setFromEuler(e.set(v[f + 6], v[f + 7], 0)); loc(th, 0); loc(B.shin[i], th); loc(B.foot[i], B.shin[i]); bo[23 + i].rotation.x = -clamp(v[f + 6], 0, .7) * .8;
    });
    const bo = this.bones; bo[0].position.copy(P[0]); bo[0].quaternion.copy(Q[0]); for (let i = 1; i < 5; i++) bo[i].quaternion.copy(q.copy(Q[i - 1]).invert()).multiply(Q[i]);
  }
  /** two bones from a to b, bending toward pole: sets h to the joint between them, and makes the pole square to the line */
  bend(a, b, l1, l2, pole, h) { this.hinge ||= v3(); const d = this.d ||= v3(); d.subVectors(b, a); let l = d.length(); d.divideScalar(l || 1); const m = l1 + l2 - .002; if (l > m) { l = m; b.copy(a).addScaledVector(d, l); } l = Math.max(l, .06); const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); pole.addScaledVector(d, -pole.dot(d)).normalize(); h.copy(a).addScaledVector(d, x).addScaledVector(pole, y); }
}

// ---- a pose is one flat list of numbers, so that any two can be blended
export const SIZE = 58;
/** h, he: hips place and turn; s, c, n: spine, chest, neck; L, R: hands { p palm, z thumb, m palm faces, e elbow, k curl }; l, r: feet { p ankle, e knee, a pitch, y turn }; lid 0..1 */
export function pose(o, from) {
  const v = new Float32Array(SIZE); if (from) v.set(from); else { v.set([0, .945, 0]); v.set([.03, 0, 0], 12); for (const [i, s] of [[15, 1], [28, -1]]) v.set([s * .285, .80, .05, 0, -.10, 1, -s, 0, -.15, s * .35, .1, -1, .26], i); for (const [i, s] of [[41, 1], [49, -1]]) v.set([s * .125, .09, 0, s * .15, 0, 1, 0, s * .16], i); }
  const put = (i, a) => { if (a !== undefined) v.set(Array.isArray(a) ? a : [a], i); }; put(0, o.h); put(3, o.he); put(6, o.s); put(9, o.c); put(12, o.n); put(57, o.lid); for (const [k, i] of [['L', 15], ['R', 28]]) if (o[k]) { put(i, o[k].p); put(i + 3, o[k].z); put(i + 6, o[k].m); put(i + 9, o[k].e); put(i + 12, o[k].k); } for (const [k, i] of [['l', 41], ['r', 49]]) if (o[k]) { put(i, o[k].p); put(i + 3, o[k].e); put(i + 6, o[k].a); put(i + 7, o[k].y); } return v;
}
export const blend = (out, a, b, t) => { for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
