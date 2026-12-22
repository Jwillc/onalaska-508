// The tiny house: 4.2 by 7 metres and a porch, boarded, roofed and furnished.
import * as THREE from 'three';
import { U, v3, rng, patch, Builder, mix, tri } from './core.js';
import { TEX } from './textures.js';
import { HOUSE, height } from './land.js';

const std = (t, o = {}, p = {}) => patch(new THREE.MeshStandardMaterial({ map: TEX[t]?.map, normalMap: TEX[t]?.normalMap, vertexColors: true, roughness: .85, envMapIntensity: .8, ...o }), { ...p, frag: (p.frag || '') + '\n{ float wo=uWet*(1.-step(uH0.x,vWPos.x)*step(vWPos.x,uH1.x)*step(uH0.z,vWPos.z)*step(vWPos.z,uH1.z)); diffuseColor.rgb*=1.-wo*.32; }', rough: (p.rough || '') });
export const M = {};
export function makeMaterials() {
  M.siding = std('siding'); M.pine = std('pine', { roughness: .7 }); M.floor = std('floor', { roughness: .42 }); M.wood = std('wood'); M.deck = std('deck', { roughness: .9 });
  M.roof = std('metal', { color: 0x7a2a1e, metalness: .55, roughness: .42, normalScale: new THREE.Vector2(.4, .4) }, { frag: 'float ru=smoothstep(.58,.75,fbm(vWPos.xz*1.7+vWPos.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.05,.025),ru*.6); float mr=smoothstep(.5,.8,fbm(vWPos.xz*2.5+3.)+(uH0.z+1.9-vWPos.z)*.09); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.1,.03),mr*.75);' });
  M.iron = std('metal', { color: 0x1b1b1c, metalness: .5, roughness: .5 }); M.steel = std('metal', { color: 0xb8bbbd, metalness: .9, roughness: .32 }); M.galv = std('metal', { color: 0x9aa09f, metalness: .75, roughness: .45 });
  M.stone = std('stone', {}, { ...tri(.55), frag: 'diffuseColor.rgb*=.75+.5*vnoise(vWPos.xz*1.7+vWPos.y*1.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.1,.03),smoothstep(.5,.74,fbm(vWPos.xz*1.6+vWPos.y*.9)*.75+gW3.y*.22)*(1.-step(uH0.x,vWPos.x)*step(vWPos.x,uH1.x)*step(uH0.z,vWPos.z)*step(vWPos.z,uH1.z))*.8);' });
  M.cloth = std('cloth', { roughness: 1, envMapIntensity: .3 }); M.white = std('metal', { color: 0xe9e2d2, roughness: .55, normalScale: new THREE.Vector2(.2, .2) });
  M.rubber = std('cloth', { color: 0x1a1a1a, roughness: .9 }); M.paint = std('metal', { color: 0x4f7f7b, roughness: .38, metalness: .1, normalScale: new THREE.Vector2(.25, .25) }, { frag: 'float rs=smoothstep(.62,.72,fbm(vWPos.xz*5.+vWPos.y*vec2(6.,-4.))); diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.8,fbm(vWPos.xz)),vec3(.16,.07,.03),rs*.8);' });
  M.black = std('metal', { color: 0x0b0c0d, roughness: .08, metalness: 0 });
  M.fir = std('fir', {}, { frag: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.12,.03)*(.7+.6*vnoise(vWPos.xy*30.)),smoothstep(.46,.66,fbm(vWPos.xz*2.4+vWPos.y)+.06)*.92);' }); M.bark = std('fir'); M.cedar = std('cedar'); M.end = std('wood', { color: 0xe0b684 });
  M.glass = patch(new THREE.MeshStandardMaterial({ color: 0x9fb0ae, transparent: true, opacity: .16, roughness: .03, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }), { done: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.); diffuseColor.a=mix(.10,.8,fr);\n#include <opaque_fragment>'); } });
  M.bulb = patch(new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffa347, emissiveIntensity: 0, roughness: .4 })); M.lamp = M.bulb.clone(); patch(M.lamp); M.lamp.emissive.set(0xffb468); M.porch = M.bulb.clone(); patch(M.porch);
  return M;
}

export function buildHouse(scene, solids) {
  const g = new THREE.Group(), gy = height(HOUSE.x, HOUSE.z), FY = gy + .62; g.position.set(HOUSE.x, FY, HOUSE.z); scene.add(g);
  const b = new Builder(), r = rng(42), R = Math.PI, X0 = -2.6, X1 = 4.4, Z = 2.1, EAVE = 2.9, RIDGE = 5.0, T = .07;
  const solid = (x0, y0, z0, x1, y1, z1, o) => { const s = { x0: x0 + HOUSE.x, x1: x1 + HOUSE.x, y0: y0 + FY, y1: y1 + FY, z0: z0 + HOUSE.z, z1: z1 + HOUSE.z, ...o }; solids.push(s); return s; };
  U.uH0.value.set(HOUSE.x + X0 - .01, FY - .02, HOUSE.z - Z + .0); U.uH1.value.set(HOUSE.x + X1 + .01, FY + 4.9, HOUSE.z + Z - .0);

  const frames = { s: [0, 0, Z, 0], n: [0, 0, -Z, R], w: [X0, 0, 0, -R / 2], e: [X1, 0, 0, R / 2] };
  const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); return s; };
  const swap = (e) => { const t = e.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getY(i), t.getX(i)); return e; };
  const top = (side, u) => (side === 'n' || side === 's' ? EAVE : RIDGE - Math.abs(u) - .02);
  function wall(side, pts, holes, u0, u1) {
    b.at(...frames[side]);
    const sh = poly(pts); for (const h of holes) sh.holes.push(poly(h.p || [[h[0], h[2]], [h[1], h[2]], [h[1], h[3]], [h[0], h[3]]]));
    const e = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }); b.geo(M.siding, e, [.95, .95, .95], .6);
    const f = swap(new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false })); b.at(0, 0, -T).geo(M.pine, f, 1, .6).pop();
    // battens over the joints, cut round the openings
    for (let u = u0 + .1; u < u1; u += .3) {
      let cuts = [[-.32, top(side, u)]]; for (const h of holes) { const q = h.p ? h.box : h; if (u > q[0] - .1 && u < q[1] + .1) cuts = cuts.flatMap(([a, c]) => (q[3] + .1 <= a || q[2] - .1 >= c ? [[a, c]] : [[a, q[2] - .1], [q[3] + .1, c]].filter(([m, n]) => n - m > .04))); }
      for (const [a, c] of cuts) b.box(M.siding, u - .022, a, T, u + .022, c, T + .022, .82 + r() * .3);
    }
    b.pop();
  }
  function win(side, u0, u1, y0, y1, nx, ny) {
    b.at(...frames[side]); const c = .075, C = [1.0, .96, .88];
    for (const w of [T, -T - .025]) { const tint = w > 0 ? C : [.92, .86, .78], m = w > 0 ? M.white : M.pine; b.box(m, u0 - c, y0 - c, w, u0, y1 + c, w + .025, tint); b.box(m, u1, y0 - c, w, u1 + c, y1 + c, w + .025, tint); b.box(m, u0, y1, w, u1, y1 + c, w + .025, tint); b.box(m, u0 - .03, y0 - c, w > 0 ? w : w - .05, u1 + .03, y0, w + (w > 0 ? .06 : .025), tint); }
    const s = .035; b.box(M.white, u0, y0, -.03, u0 + s, y1, .03, C); b.box(M.white, u1 - s, y0, -.03, u1, y1, .03, C); b.box(M.white, u0, y0, -.03, u1, y0 + s, .03, C); b.box(M.white, u0, y1 - s, -.03, u1, y1, .03, C);
    for (let i = 1; i < nx; i++) { const u = mix(u0, u1, i / nx); b.box(M.white, u - .013, y0, -.018, u + .013, y1, .018, C); } for (let i = 1; i < ny; i++) { const y = mix(y0, y1, i / ny); b.box(M.white, u0, y - .013, -.018, u1, y + .013, .018, C); }
    b.box(M.glass, u0 + s, y0 + s, -.003, u1 - s, y1 - s, .003); b.pop();
  }
  const S1 = [-1.9, -.4, .95, 2.05], S2 = [1.25, 3.25, .75, 2.2], N1 = [.55, 1.65, 1.2, 2.0], W1 = [-1.75, -.75, .95, 2.05], W2 = [-.45, .45, 3.12, 4.02], D = [-.25, .8, 0, 2.1], E1 = [-1.5, 1.5, .7, 2.65];
  const tri = { p: [[-1.35, 2.98], [1.35, 2.98], [0, 4.33]], box: [-1.35, 1.35, 2.98, 4.33] };
  wall('s', [[X0, -.32], [X1, -.32], [X1, EAVE], [X0, EAVE]], [S1, S2], X0, X1);
  wall('n', [[-X1, -.32], [-X0, -.32], [-X0, EAVE], [-X1, EAVE]], [N1], -X1, -X0);
  const gab = [[-Z, -.32], [Z, -.32], [Z, EAVE], [0, RIDGE], [-Z, EAVE]];
  wall('w', gab, [W1, W2, [D[0], D[1], D[2] + .001, D[3]]], -Z, Z); wall('e', gab, [E1, tri], -Z, Z);
  win('s', ...S1, 2, 2); win('s', ...S2, 3, 2); win('n', ...N1, 2, 1); win('w', ...W1, 2, 2); win('w', ...W2, 2, 2); win('e', ...E1, 3, 1);
  b.at(...frames.e); { const e = new THREE.ShapeGeometry(poly(tri.p)); b.geo(M.glass, e); const P = tri.p; for (let i = 0; i < 3; i++) b.rod(M.white, [...P[i], 0], [...P[(i + 1) % 3], 0], .045, .045, 1, 4); b.rod(M.white, [0, 2.98, 0], [0, 4.33, 0], .02, .02, 1, 4); } b.pop();
  for (const x of [X0, X1]) for (const z of [-Z, Z]) b.box(M.white, x - .085, -.32, z - .085, x + .085, EAVE + .02, z + .085, [.98, .94, .86]);
  // floor, loft, ceiling, roof
  b.box(M.wood, X0, -.3, -Z, X1, -.03, Z, .6); { const n = 21; for (let i = 0; i < n; i++) b.box(M.floor, X0 + .06, -.03, mix(-Z, Z, i / n) + .002, X1 - .06, 0, mix(-Z, Z, (i + 1) / n) - .002, .8 + r() * .35); }
  b.box(M.pine, X0 + T, 2.3, -Z + T, .4, 2.42, Z - T, .95); for (let x = X0 + .3; x < .3; x += .6) b.box(M.wood, x, 2.16, -Z + T, x + .09, 2.3, Z - T, [.95, .75, .55]); b.box(M.wood, .32, 2.14, -Z + T, .44, 2.44, Z - T, [.9, .7, .5]);
  const SL = 3.62, RY = RIDGE + .1; for (const s of [1, -1]) {
    b.at(0, RY, 0, 0, s * R / 4); const z0 = s > 0 ? 0 : -SL, z1 = s > 0 ? SL : 0;
    b.box(M.pine, X0 - 2.35, -.09, z0, X1 + .32, -.05, z1, .8); b.box(M.wood, X0 - 2.38, -.05, z0, X1 + .35, .0, z1, .5); b.box(M.roof, X0 - 2.42, .0, z0 - .03 * (s < 0), X1 + .39, .025, z1 + .03 * (s > 0), 1);
    for (let x = X0 - 2.4; x < X1 + .4; x += .41) b.box(M.roof, x - .012, .025, z0, x + .012, .06, z1, 1.05);
    for (const x of [X0 - 2.42, X1 + .33]) b.box(M.white, x, -.17, z0, x + .05, .0, z1, [.98, .94, .86]);
    for (let x = X0 + .55; x < X1; x += .95) b.box(M.wood, x, -.2, z0, x + .07, -.09, z1, [.9, .7, .5]);
    b.pop(); b.box(M.galv, X0 - 2.4, RIDGE + .1 - SL * .707 - .1, s * (SL * .707 + .07) - .05, X1 + .37, RIDGE + .1 - SL * .707 - .01, s * (SL * .707 + .07) + .05);
  }
  b.box(M.roof, X0 - 2.43, RY - .01, -.12, X1 + .4, RY + .045, .12, .95); b.box(M.wood, X0, RIDGE - .32, -.05, X1, RIDGE - .05, .05, [.9, .7, .5]);
  // piers and skirting
  for (let x = X0; x < X1 + .1; x += 1.75) for (const z of [-Z + .1, Z - .1]) b.box(M.stone, x - .17, -1.5, z - .17, x + .17, -.3, z + .17, .9);
  for (const z of [-Z + .02, Z - .02]) for (let x = X0; x < X1; x += .16) b.box(M.deck, x, -1.3, z - .015, x + .1, -.32, z + .015, .5 + r() * .25); for (let z = -Z; z < Z; z += .16) b.box(M.deck, X1 - .03, -1.3, z, X1, -.32, z + .1, .5 + r() * .25);
  // porch
  const PX = -4.65; for (let x = PX; x < X0 - .1; x += .145) b.box(M.deck, x, -.05, -Z, x + .135, -.01, Z, .85 + r() * .3); b.box(M.wood, PX - .03, -.24, -Z, PX + .04, -.05, Z, .7); for (const z of [-Z, Z - .05]) b.box(M.wood, PX, -.24, z, X0, -.05, z + .05, .7);
  for (const z of [-Z + .07, Z - .07]) { b.box(M.wood, PX + .02, -1.3, z - .07, PX + .16, 2.72, z + .07, [1, .82, .62]); b.box(M.wood, PX + .02, 2.72, z - .07, X0, 2.9, z + .07, [1, .82, .62]); b.rod(M.wood, [PX + .09, 2.2, z], [PX + .6, 2.74, z], .045, .045, [1, .82, .62], 4); }
  b.box(M.wood, PX + .02, 2.74, -Z, PX + .16, 2.94, Z, [1, .82, .62]); b.box(M.wood, PX + .03, 2.94, -.07, PX + .15, 4.95, .07, [1, .82, .62]); b.rod(M.wood, [PX + .09, 2.95, -1.2], [PX + .09, 4.0, -.05], .05, .05, [1, .82, .62], 4); b.rod(M.wood, [PX + .09, 2.95, 1.2], [PX + .09, 4.0, .05], .05, .05, [1, .82, .62], 4);
  for (const z of [-Z + .07, Z - .07]) { b.box(M.wood, PX + .1, .86, z - .045, X0, .92, z + .045, .9); b.box(M.wood, PX + .1, .12, z - .025, X0, .18, z + .025, .8); for (let x = PX + .28; x < X0; x += .14) b.box(M.wood, x, .18, z - .014, x + .03, .86, z + .014, .85); solid(PX, 0, z - .06, X0, .95, z + .06); }
  for (const [z0, z1] of [[-Z + .1, -.6], [1.15, Z - .1]]) { b.box(M.wood, PX + .05, .86, z0, PX + .14, .92, z1, .9); b.box(M.wood, PX + .07, .12, z0, PX + .12, .18, z1, .8); for (let z = z0 + .1; z < z1; z += .14) b.box(M.wood, PX + .08, .18, z, PX + .11, .86, z + .03, .85); solid(PX, 0, z0, PX + .16, .95, z1); }
  for (const z of [-.6, 1.15]) b.box(M.wood, PX + .04, 0, z - .05, PX + .15, 1.02, z + .05, [1, .82, .62]);
  for (let i = 0; i < 3; i++) { const y = -.2 - i * .19, x = PX - .30 * (i + 1); b.box(M.deck, x, y - .045, -.55, x + .32, y, 1.1, .85 + r() * .2); solid(x, -1.6, -.55, x + .32, y, 1.1); b.box(M.wood, x + .02, y - .3, -.5, x + .3, y - .045, -.45, .6); b.box(M.wood, x + .02, y - .3, 1.0, x + .3, y - .045, 1.05, .6); }
  solid(PX, -1.6, -Z, X0, -.01, Z); solid(X0, -1.6, -Z, X1, 0, Z); solid(X0, 2.16, -Z, .4, 2.42, Z, { loft: 1 });
  // walls as obstacles
  const t = .1; solid(X0, 0, Z - t, X1, 5, Z + t); solid(X0, 0, -Z - t, X1, 5, -Z + t); solid(X1 - t, 0, -Z, X1 + t, 5, Z); solid(X0 - t, 0, -Z, X0 + t, 5, D[0]); solid(X0 - t, 0, D[1], X0 + t, 5, Z); solid(X0 - t, 2.1, D[0], X0 + t, 5, D[1]);

  // --- inside
  // kitchen on the north side, under the loft
  b.box(M.pine, -2.45, .1, -2.0, .35, .86, -1.45, [.62, .72, .62]); b.box(M.wood, -2.5, .86, -2.03, .4, .92, -1.4, [.95, .72, .5]); b.box(M.iron, -2.45, 0, -1.98, .35, .1, -1.5);
  for (let i = 0; i < 5; i++) { const x = -2.43 + i * .56; b.box(M.pine, x + .02, .14, -1.45, x + .53, .82, -1.43, [.56, .68, .58]); b.cyl(M.steel, x + .46, .6, -1.415, .7, .008, .008, [.8, .6, .35], 6); }
  b.box(M.steel, -1.05, .925, -1.93, -.45, .935, -1.5); b.box(M.black, -1.01, .93, -1.89, -.49, .938, -1.54); b.rod(M.steel, [-.75, .93, -1.95], [-.75, 1.22, -1.95], .012); b.rod(M.steel, [-.75, 1.22, -1.95], [-.75, 1.2, -1.75], .012);
  b.box(M.iron, -2.2, .92, -1.9, -1.55, .97, -1.5); for (const x of [-2.05, -1.72]) b.cyl(M.iron, x, .97, -1.7, .985, .1, .1); b.cyl(M.paint, -2.05, .985, -1.7, 1.13, .1, .11, [1.6, .5, .3], 16); b.cyl(M.paint, -2.05, 1.13, -1.7, 1.16, .11, .03, [1.6, .5, .3], 16);   // kettle
  for (const y of [1.45, 1.82]) { b.box(M.wood, -2.45, y, -2.02, -.95, y + .035, -1.78, [.95, .72, .5]); for (let x = -2.36; x < -1.0; x += .13 + r() * .05) { const h = .08 + r() * .13, c = [[.9, .86, .78], [.55, .3, .2], [.35, .45, .4], [.8, .6, .3], [.75, .72, .7]][r() * 5 | 0]; b.cyl(M.white, x, y + .035, -1.9, y + .035 + h, .042, .045, c, 10); } }
  solid(-2.5, 0, -2.1, .4, .92, -1.4);
  // table under the south window, two stools, breakfast
  b.box(M.wood, -1.75, .72, 1.3, -.55, .76, 2.0, [1, .78, .55]); for (const x of [-1.68, -.62]) b.box(M.wood, x - .03, 0, 1.36, x + .03, .72, 1.42, [1, .78, .55]); solid(-1.75, .4, 1.35, -.55, .76, 2.05);
  for (const [x, z] of [[-1.5, 1.0], [-.8, 1.05]]) { b.cyl(M.wood, x, .42, z, .46, .16, .16, [.9, .68, .46], 16); for (let k = 0; k < 3; k++) { const a = k * 2.1 + .3; b.rod(M.wood, [x + Math.cos(a) * .17, 0, z + Math.sin(a) * .17], [x + Math.cos(a) * .08, .42, z + Math.sin(a) * .08], .018, .018, .8); } solid(x - .16, 0, z - .16, x + .16, .46, z + .16); }
  b.cyl(M.white, -1.35, .76, 1.6, .85, .038, .04, [.35, .5, .55]); b.cyl(M.white, -.95, .76, 1.75, .775, .11, .13, 1, 20); b.box(M.cloth, -1.05, .76, 1.42, -.82, .79, 1.58, [.7, .25, .2]); b.cyl(M.glass, -1.15, .76, 1.85, .92, .035, .045); for (let k = 0; k < 5; k++) b.rod(M.cloth, [-1.15, .78, 1.85], [-1.15 + (r() - .5) * .2, 1.08 + r() * .1, 1.85 + (r() - .5) * .1], .004, .012, [.95, .65 - r() * .4, .12], 5);
  // stove on its stone, with the pipe through the roof
  const sx = 2.35, sz = -1.38; b.box(M.stone, sx - .55, 0, -Z + T, sx + .55, .06, sz + .52, .9); b.box(M.stone, sx - .55, .06, -Z + T, sx + .55, 1.5, -Z + T + .04, .8);
  for (const x of [-.22, .22]) for (const z of [-.16, .16]) b.cyl(M.iron, sx + x, .06, sz + z, .26, .02, .03); b.box(M.iron, sx - .3, .26, sz - .24, sx + .3, .78, sz + .24); b.box(M.iron, sx - .34, .78, sz - .28, sx + .34, .82, sz + .28, 1.3); b.box(M.iron, sx - .2, .36, sz + .24, sx + .2, .7, sz + .275, 1.5); b.cyl(M.iron, sx, .82, sz - .08, 5.75, .075); b.cyl(M.galv, sx, 3.6, sz - .08, 5.7, .1); b.cyl(M.galv, sx, 5.75, sz - .08, 5.95, .17, .02);
  solid(sx - .36, 0, sz - .3, sx + .36, .85, sz + .3); b.rod(M.steel, [sx + .16, .5, sz + .29], [sx + .16, .58, sz + .3], .012);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(.3, .24), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${'float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}'} varying vec2 u; uniform float uTime,k; void main(){ vec2 q=vec2(u.x*4.,u.y*2.5-uTime*1.6); float f=n(q)*.6+n(q*2.3)*.4; f*=1.15-u.y; f=smoothstep(.22,.7,f*(1.-pow(abs(u.x*2.-1.),4.))); vec3 c=mix(vec3(.05,.01,.0),mix(vec3(1.6,.35,.05),vec3(3.2,1.9,.6),f),f); gl_FragColor=vec4(c*k+vec3(.004),1.); }` }));
  glow.position.set(sx, .53, sz + .278); g.add(glow);
  for (let i = 0; i < 9; i++) { const x = sx + .78 + (i % 3) * .13, y = .07 + (i / 3 | 0) * .12; b.at(x, y, -1.75, 0, R / 2).cyl(M.bark, 0, -.2, 0, .2, .06, .06, .8 + r() * .4, 9).pop(); b.at(x, y, -1.545, 0, R / 2).cyl(M.end, 0, 0, 0, .004, .055, .055, 1, 9).pop(); } solid(sx + .7, 0, -2.0, sx + 1.15, .45, -1.5);
  // window bench across the east end
  b.box(M.pine, 3.5, 0, -2.0, 4.32, .4, 2.0, [.62, .72, .62]); b.box(M.cloth, 3.52, .4, -1.98, 4.3, .54, 1.98, [.42, .33, .22]); for (const [z, c, a] of [[-1.7, [.55, .18, .12], .1], [-1.3, [.75, .6, .3], -.15], [1.65, [.25, .36, .34], .1], [1.25, [.72, .68, .6], -.2]]) b.at(4.16, .75, z, a, 0, -.2).geo(M.cloth, pillow(.17, .42, .44), c).pop(); solid(3.5, 0, -2, 4.4, .5, 2);
  // rug, bookshelf, pendant lamps, hooks, picture
  for (let i = 0; i < 12; i++) b.box(M.cloth, 1.0 + i * .19, .001, -.85, 1.19 + i * .19, .012, .85, [[.45, .12, .09], [.62, .5, .32], [.16, .2, .22], [.45, .12, .09], [.7, .62, .48], [.45, .12, .09]][i % 6]);
  b.box(M.wood, .56, 0, -2.02, .6, 1.12, -1.76, [.95, .72, .5]); b.box(M.wood, 1.56, 0, -2.02, 1.6, 1.12, -1.76, [.95, .72, .5]); for (const y of [.04, .38, .72, 1.1]) { b.box(M.wood, .56, y, -2.02, 1.6, y + .03, -1.76, [.95, .72, .5]); if (y < 1) for (let x = .62; x < 1.5;) { const w = .02 + r() * .035, h = .19 + r() * .09; if (r() < .9) b.box(M.cloth, x, y + .03, -2.0, x + w, y + .03 + h, -1.82 + r() * .02, [[.5, .15, .1], [.15, .25, .3], [.6, .5, .3], [.2, .3, .18], [.75, .7, .6], [.35, .2, .28]][r() * 6 | 0]); x += w + .003; } } solid(.55, 0, -2.05, 1.62, 1.13, -1.74);
  for (const [x, y, z, top] of [[1.9, 2.62, .1, 4.7], [-1.1, 1.98, .55, 2.3]]) { b.rod(M.iron, [x, y + .1, z], [x, top, z], .006); b.cyl(M.iron, x, y, z, y + .13, .15, .03, 1.4, 20, true); const m = new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 8), M.lamp); m.position.set(x, y + .02, z); g.add(m); }
  for (let i = 0; i < 4; i++) b.rod(M.steel, [X0 + T, 1.62, .98 + i * .2], [X0 + T + .07, 1.65, .98 + i * .2], .008); b.at(X0 + .16, 1.28, 1.2).geo(M.cloth, pillow(.16, .75, .34), [.24, .3, .2]).pop(); b.at(X0 + .15, 1.36, 1.58).geo(M.cloth, pillow(.12, .6, .26), [.75, .45, .1]).pop();
  // ladder and loft
  for (const z of [1.18, 1.62]) b.rod(M.wood, [.98, 0, z], [.47, 2.95, z], .03, .03, [1, .78, .55], 6); for (let i = 1; i < 10; i++) { const t2 = i / 10.5; b.rod(M.wood, [mix(.98, .47, t2), 2.95 * t2, 1.18], [mix(.98, .47, t2), 2.95 * t2, 1.62], .018, .018, [1, .78, .55], 6); }
  b.box(M.wood, .33, 2.98, -1.6, .38, 3.03, 1.05, [1, .78, .55]); for (let z = -1.6; z < 1.1; z += .26) b.box(M.wood, .34, 2.44, z, .37, 2.98, z + .03, [1, .78, .55]); solid(.3, 2.42, -2, .42, 3.05, 1.08);
  b.box(M.cloth, -2.35, 2.42, -.95, -.35, 2.62, .95, [.8, .77, .7]); const Q = [[.62, .2, .14], [.78, .7, .56], [.2, .3, .32], [.7, .5, .22], [.36, .42, .28]]; for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) b.box(M.cloth, -1.85 + i * .2, 2.6, -1 + j * .2, -1.65 + i * .2, 2.655 + r() * .012, -.8 + j * .2, Q[(i * 2 + j * 3 + (i * j) % 3) % 5]); for (const z of [-.48, .48]) b.at(-2.12, 2.7, z).geo(M.cloth, pillow(.4, .16, .68), [.88, .85, .8]).pop(); solid(-2.35, 2.42, -.95, -.6, 2.9, .95); solid(X0, 2.5, .95, .42, 5, Z); solid(X0, 2.5, -Z, .42, 5, -.95);
  b.box(M.wood, -2.4, 2.42, 1.05, -2.05, 2.7, 1.4, [1, .78, .55]); b.box(M.cloth, -2.32, 2.7, 1.1, -2.16, 2.73, 1.32, [.15, .25, .3]);
  // --- on the porch
  const lz = 1.02; b.box(M.iron, X0 - .17, 1.86, lz - .06, X0 - .07, 1.89, lz + .06); b.box(M.iron, X0 - .17, 2.1, lz - .07, X0 - .07, 2.14, lz + .07); for (const z of [-.055, .045]) b.box(M.iron, X0 - .165, 1.89, lz + z, X0 - .155, 2.1, lz + z + .01); { const m = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 8), M.porch); m.position.set(X0 - .12, 1.99, lz); g.add(m); }
  for (let i = 0; i < 22; i++) { const row = i / 6 | 0, z = -1.88 + (i % 6) * .15 + (row & 1) * .07; b.at(-3.0, .07 + row * .13, z, 0, 0, R / 2).cyl(M.bark, 0, -.24, 0, .24, .068, .064, .8 + r() * .4, 9).pop(); b.at(-3.245, .07 + row * .13, z, 0, 0, R / 2).cyl(M.end, 0, 0, 0, .004, .062, .062, .85 + r() * .3, 9).pop(); } solid(-3.25, 0, -2, X0, .55, -.9);
  chair(b, -3.6, 0, 1.5, -R / 2 + .1, [.9, .7, .5]); solid(-3.9, 0, 1.2, -3.3, .5, 1.85);
  for (const z of [-.42, -.56]) { b.box(M.rubber, -2.98, 0, z - .045, -2.72, .06, z + .045, [1.6, 1.2, .6]); b.cyl(M.rubber, -2.76, .05, z, .3, .05, .055, [1.6, 1.2, .6], 10); } b.box(M.cloth, -3.45, 0, -.15, -2.85, .012, .7, [.3, .26, .2]);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; b.rod(M.steel, [-4.2 + Math.cos(a) * .05, 2.28 - i * .03, -1.4 + Math.sin(a) * .05], [-4.2 + Math.cos(a) * .05, 2.52, -1.4 + Math.sin(a) * .05], .008); } b.cyl(M.wood, -4.2, 2.55, -1.4, 2.58, .07); b.rod(M.iron, [-4.2, 2.58, -1.4], [-4.2, 2.9, -1.4], .003);
  b.build(g);

  const door = new THREE.Group(), d = new Builder(); door.position.set(X0, 0, D[0]); { const e = [.02, .16, .3, .45, .6, .75, .88, 1.02]; for (let i = 0; i < 7; i++) for (const [a, c] of i > 1 && i < 5 ? [[.02, 1.35], [1.85, 2.07]] : [[.02, 2.07]]) d.box(M.wood, -.025, a, e[i], .025, c, e[i + 1] - .004, [.32 + r() * .04, .48 + r() * .05, .46]); }
  for (const y of [.25, 1.05]) d.box(M.wood, .025, y, .04, .045, y + .14, 1.0, [.3, .45, .43]); d.box(M.glass, -.004, 1.35, .3, .004, 1.85, .75, 1); for (const s of [-1, 1]) { d.box(M.white, s * .03 - .008, 1.31, .26, s * .03 + .008, 1.35, .79); d.box(M.white, s * .03 - .008, 1.85, .26, s * .03 + .008, 1.89, .79); d.box(M.white, s * .03 - .008, 1.35, .26, s * .03 + .008, 1.85, .3); d.box(M.white, s * .03 - .008, 1.35, .75, s * .03 + .008, 1.85, .79); d.cyl(M.steel, s * .06, .98, .95, 1.02, .025, .025, [.9, .7, .4]); }
  d.build(door); g.add(door);
  const doorSolid = solid(X0 - .06, 0, D[0], X0 + .06, 2.1, D[1]);
  const light = (x, y, z, c, dist) => { const l = new THREE.PointLight(c, 0, dist, 1.7); l.position.set(x, y, z); g.add(l); return l; };
  return { g, FY, door, doorSolid, glow, lamp: light(1.6, 2.35, .1, 0xffc48a, 11), fire: light(sx, .75, sz + .75, 0xff9a4c, 7), porch: light(X0 - .45, 1.95, lz, 0xffae62, 13), chimney: v3(HOUSE.x + sx, FY + 6, HOUSE.z + sz - .08), stove: v3(HOUSE.x + sx, FY + .5, HOUSE.z + sz), ladder: { x: HOUSE.x + .85, z: HOUSE.z + 1.4 }, loftSpot: v3(HOUSE.x - .1, FY + 2.42, HOUSE.z + .25), chime: v3(HOUSE.x - 4.2, FY + 2.4, HOUSE.z - 1.4) };
}
function pillow(w, h, d) { const g = new THREE.SphereGeometry(.5, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v) * 2, .45) / 2; p.setXYZ(i, f(p.getX(i)) * w, f(p.getY(i)) * h, f(p.getZ(i)) * d); } g.computeVertexNormals(); return g; }
/** a flat-boarded porch chair facing local -z after the turn */
export function chair(b, x, y, z, turn, c) {
  b.at(x, y, z, turn); const B = (...a) => b.box(M.deck, ...a, c);
  b.at(0, .36, -.05, 0, .16); for (let i = 0; i < 5; i++) B(-.27, 0, -.27 + i * .115, .27, .025, -.165 + i * .115); b.pop();
  b.at(0, .3, .24, 0, .34); for (let i = 0; i < 5; i++) { const q = Math.abs(i - 2); B(-.27 + i * .11, 0, 0, -.17 + i * .11, .82 - q * q * .035, .025); } b.pop();
  for (const s of [-1, 1]) { B(s * .3 - .025, 0, -.32, s * .3 + .025, .56, -.24); B(s * .34 - .065, .56, -.38, s * .34 + .065, .585, .36); B(s * .3 - .025, 0, .22, s * .3 + .025, .56, .29); B(s * .28 - .02, .3, -.3, s * .28 + .02, .4, .28); } b.pop();
}
