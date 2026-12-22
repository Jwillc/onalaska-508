// The forest. Each kind of tree is grown from rules at two levels of detail, and photographed once
// so that distant trees can be flat pictures.
import * as THREE from 'three';
import { LITE, rough, U, LAND, v3, clamp, mix, smooth, rng, hash2, noise2, fbm2, patch, Herd } from './core.js';
import { TEX } from './textures.js';
import { F, MARSH, HOUSE, polyDist, base, heightFast, sample, leafy, coverAt, cut } from './land.js';

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.w = []; this.i = []; }
  v(p, n, u, v, c, w) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.w.push(w); return this.p.length / 3 - 1; }
  tube(pts, rad, sides, vs, tint = [1, 1, 1], w0 = 0, w1 = 0, flare) {
    const b = this.p.length / 3; let len = 0, X = v3(1, 0, 0); const T = v3(), Y = v3(), n = v3(), q = v3();
    pts.forEach((p, i) => {
      T.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); X.addScaledVector(T, -X.dot(T)).normalize(); Y.crossVectors(T, X);
      if (i) len += p.distanceTo(pts[i - 1]); const w = mix(w0, w1, i / (pts.length - 1));
      for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, r = rad[i] * (flare ? flare(a, p.y) : 1); n.set(0, 0, 0).addScaledVector(X, Math.cos(a)).addScaledVector(Y, Math.sin(a)); q.copy(p).addScaledVector(n, r); this.v(q, n, k / sides * Math.max(1, Math.round(rad[0] * 5)), len * vs, tint, w); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) { const a = b + i * (sides + 1) + k, c = a + sides + 1; this.i.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  quad(c, X, Y, n, col, w, u0 = 0, u1 = 1, vk = 1) { const q = v3(), b = this.p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.copy(c).addScaledVector(X, i).addScaledVector(Y, j); this.v(q, n, i < 0 ? u0 : u1, (j + 1) / 2 * vk, col, w); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  out() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 1)); g.setIndex(this.i); return g; }
}

function conifer(o, lod) {
  const r = rng(o.seed), wood = new Geo(), leaf = new Geo(), H = o.H, bend = (y) => v3(Math.sin(y * .13 + o.seed) * o.wob * y / H, y, Math.cos(y * .11 + o.seed * 2) * o.wob * y / H);
  const seg = lod ? 5 : 14, pts = [], rad = [];
  for (let i = 0; i <= seg; i++) { const t = Math.pow(i / seg, 1.35), y = t * H - (i ? 0 : .4); pts.push(bend(y)); rad.push(o.r * (Math.pow(1 - t, .85) * .96 + .02) * (1 + (o.flare || .5) * Math.exp(-y * 1.5 / Math.max(.4, o.r * 2)))); }
  wood.tube(pts, rad, lod ? 6 : 12, .5, [1, 1, 1], 0, 0, o.flute && !lod ? (a, y) => 1 + .16 * Math.sin(a * 5 + o.seed) * Math.exp(-y * .35) : undefined);
  if (!lod && o.stubs) for (let i = 0; i < o.stubs; i++) { const y = 1.6 + r() * H * o.crown, a = r() * 6.28, l = .4 + r() * 1.5, p = bend(y); wood.tube([p, p.clone().add(v3(Math.cos(a) * l, -.12 * l, Math.sin(a) * l))], [.035, .008], 4, .5, [.7, .65, .6]); }
  if (!o.len) return [wood.out(), null];
  const V = o.dead ? (v) => v * .48 + .01 : (v) => v;       // the card's top half is living bough, its lower half bare twigs
  for (let i = 0, nd = lod ? Math.round((o.dead || 0) * .5) : o.dead || 0; i < nd; i++) {   // shaded-out lower limbs, still hanging on
    const t = (i + r()) / nd, y = mix(1.5, o.crown * H + 1.5, Math.pow(t, .8)), a = i * 2.4 + r(), L = (.8 + r() * 1.5) * mix(.75, 1.15, t), dir = v3(Math.cos(a), 0, Math.sin(a)), side = v3(-dir.z, 0, dir.x).applyAxisAngle(dir, (r() - .5) * 1.6), o0 = bend(y), b = leaf.p.length / 3, W = L * .30, sag = .10 + r() * .28, k = .7 + r() * .5, n = v3(dir.x * .3, .8, dir.z * .3).normalize(), segs = lod ? 1 : 2;
    for (let s = 0; s <= segs; s++) { const u = s / segs, c = o0.clone().addScaledVector(dir, L * u); c.y += .12 * L * u - sag * L * u * u; for (const q of [-1, 1]) leaf.v(c.clone().addScaledVector(side, q * W), n, u * .98 + .01, .75 + q * .235, [k, k, k], u * .4); }
    for (let s = 0; s < segs; s++) { const e = b + s * 2; leaf.i.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); }
  }
  const n = lod ? Math.round(o.n * .5) : o.n; let ga = r() * 6;
  for (let i = 0; i < n; i++) {
    const t = Math.pow((i + r() * .8) / n, .92), y = mix(o.crown * H, H * .985, t); ga += 2.4 + (r() - .5) * .5;
    const shape = o.shape ? o.shape(t) : Math.pow(1 - t, .75) * Math.min(1, .45 + t * 4), len = Math.max(.35, o.len * shape * (.5 + Math.pow(r(), .7) * .72)) * (lod ? 1.06 : 1), dir = v3(Math.cos(ga), 0, Math.sin(ga)), side = v3(-dir.z, 0, dir.x);
    const tilt = mix(o.tilt[0], o.tilt[1], t) + (r() - .5) * .18, droop = o.droop * (1 - t * .6), W = len * o.width * (lod ? 1.3 : 1) * .5, segs = lod ? 2 : 4, o0 = bend(y), k = .78 + r() * .4, b = leaf.p.length / 3, cen = v3(), nn = v3();
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, rise = len * (tilt * u - droop * u * u + (o.lift || 0) * u * u * u);
      cen.copy(o0).addScaledVector(dir, len * u * .97); cen.y += rise; const ww = W * (.55 + .45 * Math.sin(Math.min(1, u * 1.6 + .2) * 1.57)), ao = mix(.42, 1.08, u) * mix(.66, 1.06, t) * k;
      for (const q of [-1, 0, 1]) { nn.copy(dir).multiplyScalar(.55).addScaledVector(side, q * .4); nn.y = .85; nn.normalize(); const p = cen.clone().addScaledVector(side, q * ww); p.y -= Math.abs(q) * ww * o.fold; leaf.v(p, nn, u * .98 + .01, V(.5 + q * .48), [ao, ao, ao], u * .9); }
    }
    for (let s = 0; s < segs; s++) for (let q = 0; q < 2; q++) { const a = b + s * 3 + q, c = a + 3; leaf.i.push(a, c, a + 1, a + 1, c, c + 1); }
    if (!lod || o.hang > .5) { // twigs hanging under the bough
      const b2 = leaf.p.length / 3, hs = lod ? 1 : 3;
      for (let s = 0; s <= hs; s++) { const u = .15 + .8 * s / hs, rise = len * (tilt * u - droop * u * u + (o.lift || 0) * u * u * u), ao = mix(.38, .9, u) * k * mix(.66, 1, t); cen.copy(o0).addScaledVector(dir, len * u); cen.y += rise; nn.copy(dir).multiplyScalar(.9).addScaledVector(side, r() - .5); nn.y = .35; nn.normalize(); leaf.v(cen, nn, u, V(.5), [ao, ao, ao], u * .8); const p = cen.clone(); p.y -= W * o.hang * Math.sin(Math.min(1, u * 1.3) * 2.2); leaf.v(p, nn, u, V(.98), [ao * .85, ao * .85, ao * .85], u); }
      for (let s = 0; s < hs; s++) { const a = b2 + s * 2; leaf.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const top = bend(H); for (let i = 0; i < 2; i++) { const a = i * 1.57; leaf.quad(top.clone().add(v3(0, -.1 * o.len, 0)), v3(0, 0.2 * o.len * .8, 0), v3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(.09 * o.len), v3(0, 1, 0), [1, 1, 1], .6, 0, 1, o.dead ? .48 : 1); }
  return [wood.out(), leaf.out()];
}
function broadleaf(o, lod) {
  const r = rng(o.seed), wood = new Geo(), leaf = new Geo(), tips = [], cc = v3(0, o.H * .68, 0);
  const grow = (p, d, l, rad, dep) => {
    const pts = [p.clone()], rr = [rad], n = lod ? 2 : dep === 0 ? 7 : 4, q = p.clone(), e = d.clone();
    for (let i = 1; i <= n; i++) { e.add(v3((r() - .5) * o.wig, (dep ? o.up : .05) / n * 2, (r() - .5) * o.wig)).normalize(); q.addScaledVector(e, l / n); pts.push(q.clone()); rr.push(rad * mix(1, o.taper, i / n)); if (dep >= o.dep - 1) tips.push([q.clone(), dep]); }
    if (!(lod && dep > 2)) wood.tube(pts, dep ? rr : rr.map((v, i) => v * (1 + .5 * Math.exp(-pts[i].y * 2))), lod ? 4 : Math.max(4, 10 - dep * 3), .5, [1, 1, 1], dep * .06, dep * .06 + .06);
    if (dep >= o.dep) return;
    const kids = o.kids[dep]; let a = r() * 6.28;
    for (let k = 0; k < kids; k++) {
      a += 6.283 / kids + (r() - .5) * .9; const at = dep === 0 ? mix(o.fork, 1, k / Math.max(1, kids - 1)) : mix(.35, 1, (k + r()) / kids), idx = at * n, i0 = Math.min(n - 1, idx | 0), pp = pts[i0].clone().lerp(pts[i0 + 1], idx - i0), nd = v3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(o.spread).add(e).normalize();
      grow(pp, nd, l * o.len[dep] * (.75 + r() * .5) * (dep === 0 ? 1.15 - at * .35 : 1), mix(rad, rad * o.taper, at) * .62, dep + 1);
    }
  };
  const stems = o.stems || 1; for (let i = 0; i < stems; i++) { const a = i / stems * 6.28 + r(), k = stems > 1 ? .55 : .06; grow(v3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(stems > 1 ? .15 : 0).add(v3(0, -.3, 0)), v3(Math.cos(a) * k, 1, Math.sin(a) * k).normalize(), o.trunk, o.r, 0); }
  const cards = lod ? Math.round(o.cards * .42) : o.cards, size = o.leaf * (lod ? 1.5 : 1), X = v3(), Y = v3(), n = v3();
  for (let i = 0; i < cards; i++) {
    const [tp] = tips[(r() * tips.length) | 0], c = tp.clone().add(v3(r() - .5, r() - .5, r() - .5).multiplyScalar(o.puff)), s = size * (.6 + r() * .6);
    X.set(r() - .5, (r() - .5) * .6, r() - .5).normalize(); Y.set(r() - .5, r() - .5, r() - .5).cross(X).normalize(); n.copy(c).sub(cc).normalize(); n.y += .45; n.normalize();
    const ao = clamp(c.distanceTo(cc) / (o.H * .42)) * .55 + .5 + (r() - .5) * .2, a = o.tone ? o.tone(r, c) : [1, 1, 1]; leaf.quad(c, X.clone().multiplyScalar(s), Y.clone().multiplyScalar(s), n, [ao * a[0], ao * a[1], ao * a[2]], .8);
  }
  return [wood.out(), leaf.out()];
}

const fir = (seed, H, x = {}) => ({ make: conifer, wood: 'fir', card: 'firCard', seed, H, r: H * .0125, crown: .34, n: 270, len: H * .155, width: .44, fold: .34, tilt: [-.05, .75], droop: .42, lift: .16, hang: .7, wob: .35, stubs: 26, shade: 3.8, ...x });
const pole = (seed, H, x = {}) => fir(seed, H, { card: 'poleCard', r: H * .0078, crown: .5, n: 120, len: 2.7, width: .52, dead: 74, stubs: 0, wob: .5, shade: 2.3, flare: .35, tilt: [-.12, .8], ...x });
export const KINDS = {
  poleA: pole(1, 25), poleB: pole(2, 21.5, { crown: .56, n: 96, len: 2.3, dead: 80 }), poleC: pole(3, 28, { crown: .46, n: 135, len: 3.2, r: .25, dead: 70, shade: 2.7 }),
  hemlock: fir(4, 19, { crown: .16, n: 170, len: 3.2, r: .17, tilt: [-.1, .35], droop: .62, lift: .05, hang: .9, fold: .4, tint: [.92, 1.08, .92], stubs: 14, shade: 2.6 }),
  cedarA: fir(5, 22, { wood: 'cedar', card: 'cedarCard', r: .36, flare: 1.1, flute: 1, crown: .13, n: 150, len: 3.8, width: .6, tilt: [-.25, .5], droop: .75, lift: .55, hang: 1.25, fold: .5, stubs: 8, shade: 3 }),
  edge: fir(6, 19, { crown: .05, n: 230, len: 3.7, r: .22, width: .5, stubs: 0, shade: 2.9, tilt: [-.12, .75] }),
  young: fir(7, 5, { r: .06, crown: .04, n: 90, len: 1.5, width: .7, tilt: [.05, .8], droop: .2, lift: .1, hang: .6, stubs: 0, wob: .05, shade: .9, tint: [1.1, 1.16, .9] }),
  snag: fir(8, 14, { len: 0, r: .17, stubs: 34, crown: .85, shade: 0, tint: [1.2, 1.15, 1.1] }),
  maple: { make: broadleaf, wood: 'fir', card: 'mapleCard', mossy: 1, seed: 11, H: 18, r: .46, trunk: 6, fork: .4, taper: .62, dep: 3, kids: [6, 4, 3], len: [.98, .62, .6], spread: 1.05, up: .38, wig: .55, cards: 760, leaf: .8, puff: 2, shade: 4.4 },
  mapleB: { make: broadleaf, wood: 'fir', card: 'mapleCard', mossy: 1, seed: 12, H: 14, r: .2, stems: 3, trunk: 6.4, fork: .5, taper: .6, dep: 2, kids: [5, 4], len: [.62, .6], spread: .8, up: .5, wig: .5, cards: 420, leaf: .75, puff: 1.8, shade: 3.2 },
  alder: { make: broadleaf, wood: 'alder', card: 'alderCard', seed: 13, H: 18, r: .13, trunk: 14.5, fork: .52, taper: .28, dep: 2, kids: [12, 4], len: [.21, .55], spread: .95, up: .55, wig: .16, cards: 300, leaf: .7, puff: 1.2, shade: 2.3 },
  vine: { make: broadleaf, wood: 'alder', card: 'vineCard', seed: 14, H: 4.2, r: .03, stems: 6, trunk: 3, fork: .35, taper: .5, dep: 2, kids: [4, 3], len: [.5, .5], spread: 1.1, up: .2, wig: .55, cards: 260, leaf: .3, puff: .7, shade: 1.1 },
};
const NAMES = Object.keys(KINDS), CW = LITE ? 256 : 512, CH = CW * 2, COLS = 6, ROWS = 2;

function materials() {
  const W = {}, L = {};
  for (const k of ['fir', 'cedar', 'alder']) W[k] = patch(rough({ map: TEX[k].map, normalMap: TEX[k].normalMap, vertexColors: true, roughness: .95, envMapIntensity: .5 }), {
    inst: 1, sway: .00016, fade: 1,
    frag: /* glsl */`float hh=vWPos.y-land1(vWPos.xz).y; float mo=smoothstep(.42,.72,fbm(vWPos.xz*3.+vWPos.y*1.3)+(${k === 'alder' ? '.16' : '-.1'})-hh*.03+max(0.,1.-hh)*.25);
      diffuseColor.rgb*=.8+.4*vI.y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.12,.03)*(.6+.8*vnoise(vWPos.xy*30.+vWPos.z*30.)),mo*.9); diffuseColor.rgb*=1.-uWet*.35;`,
    rough: 'roughnessFactor=mix(roughnessFactor,.55,uWet*.7);',
  });
  for (const k of ['firCard', 'poleCard', 'cedarCard', 'mapleCard', 'vineCard', 'alderCard']) L[k] = patch(new THREE.MeshLambertMaterial({ map: TEX[k], vertexColors: true, alphaTest: .42, side: THREE.DoubleSide }), {
    inst: 1, sway: k === 'vineCard' ? .002 : .00016, flutter: /fir|cedar|pole/.test(k) ? .05 : .07, leaf: /fir|cedar|pole/.test(k) ? .55 : 1.25, fade: 1,
    frag: 'diffuseColor.rgb*=mix(vec3(.72,.8,.8),vec3(1.2,1.14,1.),vI.y)*(1.-uWet*.18);',
  });
  for (const m of Object.values(L)) { m.alphaToCoverage = true; m.shadowSide = THREE.DoubleSide; }
  return { W, L };
}

/** photograph every kind of tree into one sheet: colour, and which way the leaves face */
function photograph(renderer, geos) {
  const make = () => { const t = new THREE.WebGLRenderTarget(CW * COLS, CH * ROWS * 2, { samples: LITE ? 0 : 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.anisotropy = 4; return t; };
  const rts = [make(), make()], cam = new THREE.OrthographicCamera(), scene = new THREE.Scene();
  const mk = (map, cut, mode) => new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, cut: { value: cut }, tint: { value: v3(1, 1, 1) } }, side: THREE.DoubleSide, vertexColors: true,
    vertexShader: 'varying vec2 u; varying vec3 n,c; void main(){ u=uv; n=normal; c=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform float cut; uniform vec3 tint; varying vec2 u; varying vec3 n,c; void main(){ vec4 t=texture2D(map,u); if(t.a*1.5<cut) discard; ${mode ? 'gl_FragColor=vec4(normalize(n)*.5+.5,1.);' : 'gl_FragColor=vec4(sqrt(t.rgb*c*tint),1.);'} }`,
  });
  const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
  for (let mode = 0; mode < 2; mode++) {
    const rt = rts[mode]; renderer.setRenderTarget(rt); renderer.setClearColor(mode ? 0x80c080 : 0x3a4632, 0); renderer.clear();
    NAMES.forEach((k, i) => {
      const K = KINDS[k], [w, l] = geos[k][1]; scene.clear(); const fh = K.frame;
      scene.add(new THREE.Mesh(w, mk(TEX[K.wood].map, 0, mode))); if (l) scene.add(new THREE.Mesh(l, mk(TEX[K.card], .42, mode)));
      for (let hi = 0; hi < 2; hi++) {   // once from the side, once looking down from 42 degrees for the drone
        const e = hi ? .733 : 0; cam.left = -fh / 4; cam.right = fh / 4; cam.bottom = -hi * .16 * fh; cam.top = cam.bottom + fh; cam.near = 0; cam.far = 160; cam.position.set(0, Math.sin(e) * 80, Math.cos(e) * 80); cam.rotation.set(-e, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        const x = (i % COLS) * CW, y = ((i / COLS | 0) + hi * ROWS) * CH; rt.viewport.set(x + CW / 128, y + CW / 128, CW - CW / 64, CH - CW / 64); rt.scissor.set(x, y, CW, CH); rt.scissorTest = true; renderer.setRenderTarget(rt); const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = ac;
      }
    });
  }
  renderer.setRenderTarget(null); renderer.setClearColor(old, oa); return rts.map((r) => r.texture);
}
function impostorMaterial(tc, tn) {
  const m = patch(new THREE.MeshLambertMaterial({ map: tc, alphaTest: .4, side: THREE.DoubleSide }), {
    inst: 1, leaf: .6, fade: 1, uniforms: { tN: { value: tn } },
    vertPars: 'varying vec2 vC; varying vec2 vYaw; varying float vE;',
    vert: /* glsl */`{ vec2 to=normalize(uEye.xz-iA.xz); vec3 rt=vec3(to.y,0.,-to.x); float fl=fract(iB.x*3.7)>.5?-1.:1.;
      vec3 L=normalize(uEye-iA.xyz-vec3(0.,iA.w*.4,0.)); float se=clamp(L.y,0.,.98), hi=step(.09+.10*fract(iB.x*7.1),se), el=mix(se*.62,se,hi); vec3 upv=vec3(-to.x*el,sqrt(1.-el*el),-to.y*el); vE=se;
      transformed=iA.xyz+rt*position.x*iA.w+upv*(position.y-.16*hi)*iA.w*(1.+hi*.3*(1.-smoothstep(.1,.5,se))); float id=floor(iB.w+.5); vec2 cell=vec2(mod(id,6.),floor(id/6.)+hi*2.);
      vec2 uu=vec2(uv.x*fl+(fl<0.?1.:0.),uv.y); vC=(cell+vec2(.008,.004)+uu*vec2(.984,.992))/vec2(6.,4.); vYaw=vec2(to.x,to.y); vI.w=fl; }`,
    fragPars: 'varying vec2 vC; varying vec2 vYaw; varying float vE; uniform sampler2D tN;',
    map: 'diffuseColor=texture2D(map,vC); diffuseColor.rgb*=diffuseColor.rgb;',
    frag: 'diffuseColor.rgb*=mix(vec3(.72,.8,.8),vec3(1.2,1.14,1.),vI.y)*(1.-uWet*.18)*(1.05+min(vE*3.,1.)*.5);',
    norm: '{ vec3 nn=texture2D(tN,vC).xyz*2.-1.; nn.x*=vI.w; vec3 f=vec3(vYaw.x,0.,vYaw.y), r=vec3(f.z,0.,-f.x); normal=normalize((viewMatrix*vec4(r*nn.x+vec3(0.,nn.y+.1,0.)+f*(nn.z*.6+.35),0.)).xyz); }',
  });
  m.alphaToCoverage = true; return m;
}

/** decide where every tree stands */
function plant(keepOut) {
  const list = [], add = (k, x, z, s, extra) => { const K = KINDS[k], h = hash2(x * 91 | 0, z * 77 | 0); list.push({ k, id: NAMES.indexOf(k), x, z, y: heightFast(x, z) - .1, s, turn: h * 6.28, tint: hash2(x * 31 | 0, z * 47 | 0), r: K.r * s * 1.15, shade: K.shade * s, h: K.H * s, ...extra }); };
  // placed by hand, to match the photos: the mossy maple by the gate, trees over the trail, the pair beside the cedar stump
  const own = [['maple', 110.6, -145.4, 1.05], ['alder', 119.7, -141.1, .9], ['maple', 99, -149, .85], ['maple', 118, -166, .8], ['edge', 31, -205, 1.15], ['mapleB', 100, -134, .95], ['vine', 116.5, -131.5, 1.1], ['vine', 97.5, -129, 1.15], ['mapleB', 77, -73, 1], ['mapleB', 49, -20, .9], ['mapleB', -20, 60, 1], ['maple', -90, 40, .95], ['maple', 158, -50, .9], ['poleC', 1, 67.5, 1.1], ['poleC', -2.4, 69.2, 1.05], ['edge', 14, 74, 1.05], ['edge', -12, 74.5, 1], ['maple', 38, -164, .8], ['mapleB', 72, -152, .9]];
  for (const [k, x, z, s] of own) add(k, x, z, s);
  const cl = (x, z) => sample(F.clear, x, z), near = (x, z, d) => list.slice(0, own.length).some((t) => Math.hypot(t.x - x, t.z - z) < d), G = 3.45;
  for (let gx = -LAND - 6; gx < LAND + 6; gx += G) for (let gz = -LAND - 6; gz < LAND + 6; gz += G) {
    const i = gx * 7 | 0, j = gz * 7 | 0, x = gx + hash2(i, j) * G * .8, z = gz + hash2(i + 5, j - 9) * G * .8, inN = Math.abs(x) < LAND && Math.abs(z) < LAND, q = hash2(i - 3, j + 11), w = hash2(i + 17, j + 23), s = .82 + hash2(i - 7, j + 2) * .34;
    if (!inN) { if (coverAt(x, z)[0] < .3 && coverAt(x, z)[2] < .3) add(w < .5 ? 'poleA' : 'poleC', x, z, s); continue; }
    const hw = Math.abs(sample(F.hwy, x, z)), tr = sample(F.trail, x, z), la = Math.abs(sample(F.lat, x, z)), ms = sample(F.marsh, x, z), lot = sample(F.open, x, z) > .3 || keepOut.some(([a, b, r, h]) => h === 1 && Math.hypot(a - x, b - z) < r + .6) ? 1 : 0, pad = sample(F.pad, x, z);
    if (hw < 9.5 || la < 1.75 || tr < 1.35 || sample(F.creek, x, z) < 1.6 || near(x, z, 2.6) || keepOut.some(([a, b, r, h]) => !h && Math.hypot(a - x, b - z) < r)) continue;
    if (ms > -1) { if (ms < 3 && q < .16) add(q < .08 ? 'alder' : 'vine', x, z, s * .8, { lot }); else if (ms > 3 && q < .006 && sample(F.pool, x, z) < -2) add('snag', x, z, s * .6); continue; }
    const c = cl(x, z); if (c > .3) { if (hw < 14 && c < .75 && q < .3) add('vine', x, z, s, { lot }); continue; }
    const lf = leafy(x, z), path = Math.min(tr, la);
    let k;
    if (ms > -5.5) k = w < .30 ? 'edge' : w < .62 ? 'vine' : w < .88 ? 'mapleB' : 'cedarA';
    else if (ms > -15) k = w < .42 ? 'edge' : w < .72 ? 'mapleB' : w < .86 ? 'alder' : 'cedarA';                        // skirts of the marsh
    else if (hw < 17) k = w < .28 ? 'vine' : w < .5 ? 'mapleB' : w < .62 ? 'maple' : w < .8 ? 'alder' : 'edge';      // the wall of leaves along the highway
    else if (lf > .55) { if (q < .22) continue; k = w < .36 ? 'alder' : w < .66 ? 'mapleB' : w < .82 ? 'vine' : w < .93 ? 'poleB' : 'cedarA'; }
    else { if (q < .10) { if (q < .035) if (path > 3) add('vine', x, z, s * (.7 + q * 9), { lot, van: pad > .02 ? 1 : 0 }); continue; } k = path > 3.2 && path < 5 && w < .20 ? 'vine' : w < .40 ? 'poleA' : w < .68 ? 'poleB' : w < .83 ? 'poleC' : w < .855 ? 'hemlock' : w < .89 ? 'alder' : w < .955 ? 'mapleB' : w < .97 ? 'vine' : w < .985 ? 'snag' : 'cedarA'; }
    if (path < 3 && !/pole|edge/.test(k)) k = 'poleB';                   // nothing bushy leaning across a trail
    add(k, x, z, k === 'maple' ? s * .8 : s, { lot, van: pad > (/pole|snag/.test(k) ? .3 : .02) || (!/pole|snag/.test(k) && keepOut.some(([a, b, r, h]) => h === 2 && Math.hypot(a - x, b - z) < r + 3)) ? 1 : 0 });
  }
  // beyond the lot, thinning with distance; the aerial photo says where the fields are
  const r = rng(77), ring = (r0, r1, n, k0) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(mix(r0 * r0, r1 * r1, r())), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < LAND + 6) continue; const c = coverAt(x, z); if (c[0] > .3 ? r() > .004 : c[2] > .15) continue; if (c[1] > .4) { if (r() < .3) add('young', x, z, .5 + r() * .9); continue; } const w = r(), l = fbm2(x * .012, z * .012, 3); add(l > .5 && w < .6 ? (w < .25 ? 'alder' : 'mapleB') : w < .4 ? 'poleA' : w < .75 ? 'poleC' : w < .9 ? 'edge' : 'hemlock', x, z, (.85 + r() * .35) * k0); } };
  ring(246, 520, 13500, 1.1); ring(520, 1050, 21000, 1.35);
  return list;
}

const CHUNK = 40;
export class Forest {
  constructor(scene, renderer, keepOut) {
    this.trees = plant(keepOut); this.geos = {}; const M = materials();
    for (const k of NAMES) { const K = KINDS[k]; this.geos[k] = [K.make(K, 0), K.make(K, 1)]; const g = this.geos[k][0]; let top = 0, wide = 0; for (const q of g) if (q) { q.computeBoundingBox(); top = Math.max(top, q.boundingBox.max.y); wide = Math.max(wide, -q.boundingBox.min.x, q.boundingBox.max.x); } K.frame = Math.max(top * 1.01, wide * 4.05); }
    const [tc, tn] = photograph(renderer, this.geos); this.sheet = tc;
    this.herds = NAMES.map((k) => [0, 1].map((l) => { const K = KINDS[k], g = this.geos[k][l], cap = l ? 1500 : 260; return [new Herd(g[0], M.W[K.wood], cap, true), g[1] && new Herd(g[1], M.L[K.card], cap, true)].filter(Boolean); }));
    for (const a of this.herds) for (const b of a) for (const h of b) scene.add(h.mesh);
    const q = new THREE.PlaneGeometry(1, 1); q.translate(0, .5, 0); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    this.far = new Herd(q, impostorMaterial(tc, tn), 60000); scene.add(this.far.mesh);
    // the flat picture is frame/2 wide and frame tall, so its quad is stretched in the instance scale and here
    const pa = q.attributes.position; for (let i = 0; i < 4; i++) pa.setX(i, pa.getX(i) * .5);
    this.cells = new Map(); for (const t of this.trees) if (t.r > .05 && t.k !== 'vine' && t.k !== 'young' && Math.abs(t.x) < LAND && Math.abs(t.z) < LAND) { const k = (t.x >> 3) + ',' + (t.z >> 3); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(t); }
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.scale = LITE ? .62 : 1; this.range = 700; this.group();
  }
  /** trees are filed in squares, so that whole squares can be skipped or sent as flat pictures in one go */
  group() {
    const m = new Map(); for (const t of this.trees) { if (cut(t)) continue; const far = Math.max(Math.abs(t.x), Math.abs(t.z)) > LAND + 6, C = far ? 120 : CHUNK, k = (far ? 'f' : 'n') + Math.floor(t.x / C) + ',' + Math.floor(t.z / C); let c = m.get(k); if (!c) m.set(k, c = { t: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 }); c.t.push(t); c.x0 = Math.min(c.x0, t.x); c.x1 = Math.max(c.x1, t.x); c.z0 = Math.min(c.z0, t.z); c.z1 = Math.max(c.z1, t.z); c.y0 = Math.min(c.y0, t.y); c.y1 = Math.max(c.y1, t.y + t.h); }
    this.chunks = [...m.values()]; for (const c of this.chunks) { c.x = (c.x0 + c.x1) / 2; c.z = (c.z0 + c.z1) / 2; c.y = (c.y0 + c.y1) / 2; c.r = Math.hypot(c.x1 - c.x0, c.z1 - c.z0) / 2; c.R = Math.hypot(c.r, (c.y1 - c.y0) / 2) + 4; c.a = new Float32Array(c.t.length * 4); c.b = new Float32Array(c.t.length * 4); c.up = { a: c.a.slice(), b: c.b.slice() }; c.t.forEach((t, i) => { c.a.set([t.x, t.y, t.z, t.s * KINDS[t.k].frame], i * 4); c.b.set([t.turn, t.tint, 1, t.id], i * 4); const p = /pole/.test(t.k), id = p ? NAMES.indexOf('edge') : t.id, K = KINDS[NAMES[id]]; c.up.a.set([t.x, t.y, t.z, (p ? t.h / K.H * 1.06 : t.s) * K.frame], i * 4); c.up.b.set([t.turn, t.tint, 1, id], i * 4); }); }
  }
  near(x, z) { const o = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = this.cells.get(((x >> 3) + i) + ',' + ((z >> 3) + j)); if (c) for (const t of c) if (!cut(t)) o.push(t); } return o; }
  update(cam, all) {
    const E = cam.position; this.fr.setFromProjectionMatrix(this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const a of this.herds) for (const b of a) for (const h of b) h.clear(); this.far.clear();
    const A = 21 * this.scale, B = 50 * this.scale, w = 2.2, alt = Math.max(0, E.y - heightFast(E.x, E.z) - 26);
    const high = E.y - heightFast(E.x, E.z) > 22;
    for (const c of this.chunks) {
      const cd = Math.hypot(c.x - E.x, c.z - E.z), dd = Math.hypot(cd, alt); this.sp.center.set(c.x, c.y, c.z); this.sp.radius = c.R; const seenC = all || this.fr.intersectsSphere(this.sp);
      if (cd - c.r > this.range || (!seenC && cd - c.r > 46)) continue;
      if (dd - c.r > B + w * 1.6) { if (seenC) this.far.addMany(high ? c.up : c, c.t.length); continue; }
      for (const t of c.t) {
        const d = Math.hypot(t.x - E.x, t.z - E.z, alt); this.sp.center.set(t.x, t.y + t.h * .5, t.z); this.sp.radius = t.h * .62;
        const seen = all || this.fr.intersectsSphere(this.sp); if (!seen && d > 46) continue;
        const f0 = 1 - smooth(A, A + w, d), f1 = 1 - smooth(B, B + w * 1.6, d), K = this.herds[t.id];
        if (f0 > 0) for (const h of K[0]) h.add(t.x, t.y, t.z, t.s, t.turn, t.tint, f0);
        if (f0 < 1 && f1 > 0) for (const h of K[1]) h.add(t.x, t.y, t.z, t.s, t.turn, t.tint, f0 > 0 ? 1.01 - f0 * .3 : f1);
        if (f1 < 1 && seen) this.far.add(t.x, t.y, t.z, t.s * KINDS[t.k].frame, t.turn, t.tint, f1 > 0 ? 1 - f1 * .6 : 1, t.id);
      }
    }
    for (const a of this.herds) for (const b of a) for (const h of b) h.done(); this.far.done();
  }
}
export function treeAt(k, x, y, z, s) { const K = KINDS[k]; return { k, id: NAMES.indexOf(k), x, y, z, s, turn: hash2(x * 91 | 0, z * 77 | 0) * 6.28, tint: .7, r: 0, shade: 0, h: K.H * s }; }
