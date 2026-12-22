// Camp around the van: lights strung from its roof to the nearest trunk on the west side, a kettle grill, chairs and a mat by the sliding door.
// Everything is placed in the van's own frame: +x is its nose, +z the side with the sliding door.
import * as THREE from 'three';
import { v3, mix, clamp, smooth, patch, Builder, rng } from './core.js';
import { VAN, height } from './land.js';
import { M } from './house.js';

const R = Math.PI, GRILL = [-1.85, 2.95], CHAIRS = [[1.75, 3.35, -2.4, -1.5], [2.85, 2.35, -4.4, .5]], BOX = [2.72, 3.55];
export function buildCamp(scene, van, solids, trees) {
  const g = new THREE.Group(), r = rng(41), Y = van.Y, gy = (x, z) => { const p = van.world(x, 0, z); return height(p.x, p.z) - Y; }, f = { x: VAN.x, z: VAN.z, c: Math.cos(VAN.turn), s: Math.sin(VAN.turn) }, solid = (x0, y0, z0, x1, y1, z1) => { const q = { x0, x1, y0: y0 + Y, y1: y1 + Y, z0, z1, f }; solids.push(q); return q; };
  g.position.set(VAN.x, Y, VAN.z); g.rotation.y = VAN.turn; scene.add(g); const b = new Builder(), glow = (c) => patch(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: .4 }));
  const cloth = (c) => patch(new THREE.MeshStandardMaterial({ color: c, map: M.cloth.map, normalMap: M.cloth.normalMap, roughness: 1, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })), enamel = patch(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .16, metalness: .1, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, envMapIntensity: 1.1 }));
  const navy = cloth(0x33456b), sand = cloth(0xb9ab8c), bulb = glow(0xffb45c), coal = glow(0xff4a12), lantern = glow(0xffc27a); bulb.color.set(0xffe2b0); lantern.color.set(0xfff0d0); coal.color.set(0x2a1713);

  // ---- the lights: along the roof over the sliding door, past the tail to the tree, and back to the front of the roof
  const west = trees.filter((t) => !t.van && !t.lot && /pole|snag|hemlock|cedar/.test(t.k) && VAN.x - t.x > Math.abs(t.z - VAN.z)).sort((p, q) => Math.hypot(p.x - VAN.x, p.z - VAN.z) - Math.hypot(q.x - VAN.x, q.z - VAN.z))[0];
  const [tx, tz] = van.local(west.x, west.z), base = gy(tx, tz), tr = Math.max(.12, (west.r || .2)), ty = 3.15; const toward = (x, z) => { const d = Math.hypot(x - tx, z - tz); return v3(tx + (x - tx) / d * tr, ty, tz + (z - tz) / d * tr); };
  const hooks = [[.60, .93], [-.55, .94], [-1.70, .94], [-2.56, .88]].map(([x, z]) => v3(x, 2.50, z)), front = v3(.55, 2.50, -.93), legs = [[hooks[0], hooks[1], .06], [hooks[1], hooks[2], .06], [hooks[2], hooks[3], .04], [hooks[3], toward(-2.56, .88), .34], [toward(.55, -.93), front, .55]], pos = []; let run = .2;
  for (const [p, q, sag] of legs) { const L = p.distanceTo(q), n = Math.max(6, Math.ceil(L / .22)); let last = null; for (let i = 0; i <= n; i++) { const t = i / n, c = p.clone().lerp(q, t); c.y -= sag * 4 * t * (1 - t); if (last) { b.rod(M.rubber, last.toArray(), c.toArray(), .0055, .0055, 1, 4); run += last.distanceTo(c); if (run > .42) { run = 0; pos.push(c.clone().add(v3(0, -.085, 0))); } } last = c; } }
  for (const h of [...hooks, front]) { const s = Math.sign(h.z); b.rod(M.iron, [h.x, h.y, h.z], [h.x, h.y + .02, h.z - s * .06], .006, .006, 1, 5); }
  { const t = new THREE.TorusGeometry(tr * 1.02, .016, 6, 26); t.rotateX(R / 2); t.translate(tx, ty, tz); b.geo(M.rubber, t); b.box(M.iron, tx + tr * .9, 1.20 + base, tz - .05, tx + tr + .05, 1.36 + base, tz + .05); b.rod(M.rubber, [tx + tr + .012, 1.36 + base, tz], [tx + tr * .99, ty, tz], .006, .006, 1, 4); }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.036, 10, 8), bulb, pos.length), m4 = new THREE.Matrix4(); pos.forEach((p, i) => { bulbs.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)); b.cyl(M.rubber, p.x, p.y + .028, p.z, p.y + .085, .017, .014, 1, 6); }); bulbs.frustumCulled = false; g.add(bulbs);

  // ---- a woven mat outside the door
  { const x0 = -.95, x1 = 1.15, z0 = 1.50, z1 = 2.75, n = 14, nx = 5; for (let i = 0; i < n; i++) for (let j = 0; j < nx; j++) { const a = mix(x0, x1, j / nx), a2 = mix(x0, x1, (j + 1) / nx), c = mix(z0, z1, i / n), c2 = mix(z0, z1, (i + 1) / n), y = Math.max(gy(a, c), gy(a2, c2), gy(a, c2), gy(a2, c)); b.box(i % 4 < 2 ? navy : sand, a, y - .03, c, a2 + .002, y + .022, c2 + .001, .9 + r() * .15); } }

  // ---- the kettle grill
  const [gx, gz] = GRILL, G0 = gy(gx, gz), gr = new THREE.Group(), lid = new THREE.Group(), food = new THREE.Group(), GY = .82; gr.position.set(gx, G0, gz); g.add(gr); const k = new Builder(), meat = patch(new THREE.MeshStandardMaterial({ color: 0x9c3f33, roughness: .55 }));
  { const bowl = new THREE.SphereGeometry(.29, 34, 12, 0, R * 2, R / 2, R / 2); bowl.scale(1, .82, 1); bowl.translate(0, GY, 0); k.geo(enamel, bowl); const rim = new THREE.TorusGeometry(.29, .009, 6, 40); rim.rotateX(R / 2); rim.translate(0, GY, 0); k.geo(M.steel, rim);
    for (const a of [.5, 2.6, 4.7]) { const c = Math.cos(a), s = Math.sin(a); k.rod(M.steel, [c * .17, GY - .19, s * .17], [c * .33, a > 4 ? 0 : .07, s * .33], .011, .011, 1, 8); if (a < 4) k.at(c * .33, .075, s * .33, -a).at(0, 0, 0, 0, 0, R / 2).cyl(M.rubber, 0, -.018, 0, .018, .075, .075, 1, 18).pop().pop(); } k.cyl(M.steel, 0, .40, 0, .425, .15, .17, .9, 24); k.cyl(M.steel, 0, .425, 0, GY - .23, .014, .014, 1, 8);
    k.at(0, 0, 0).box(M.wood, -.18, GY - .035, .30, .18, GY - .015, .52); for (const x of [-.15, .15]) k.rod(M.steel, [x, GY - .04, .27], [x, GY - .04, .50], .006, .006, 1, 5); k.pop();
    for (let i = -8; i <= 8; i++) { const x = i * .031, z = Math.sqrt(.27 * .27 - x * x); k.rod(M.steel, [x, GY - .012, -z], [x, GY - .012, z], .0028, .0028, .8, 4); } for (const z of [-.1, .1]) k.rod(M.steel, [-.25, GY - .017, z], [.25, GY - .017, z], .004, .004, .8, 4);
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * .19, s = new THREE.IcosahedronGeometry(.022 + r() * .014, 0); s.translate(Math.cos(a) * d, GY - .105 - d * .1 + r() * .03, Math.sin(a) * d); k.geo(i % 3 ? coal : M.rubber, s, 1); }
    k.build(gr);
    const l = new Builder(), dome = new THREE.SphereGeometry(.294, 34, 12, 0, R * 2, 0, R / 2); dome.scale(1, .78, 1); dome.translate(.294, 0, 0); l.geo(enamel, dome); l.at(.294, .228, 0); l.rod(M.steel, [-.05, 0, 0], [-.05, .045, 0], .005, .005, 1, 5); l.rod(M.steel, [.05, 0, 0], [.05, .045, 0], .005, .005, 1, 5); l.rod(M.wood, [-.065, .05, 0], [.065, .05, 0], .014, .014, 1, 8); l.pop(); l.cyl(M.steel, .43, .185, .06, .20, .035, .035, 1, 14); l.build(lid); lid.position.set(-.294, GY + .006, 0); gr.add(lid);
    const e = new Builder(); for (const [x, z] of [[-.13, -.12], [.0, -.15], [-.15, .02]]) e.cyl(meat, x, GY - .008, z, GY + .016, .055, .052, 1, 18); for (let i = 0; i < 3; i++) { const c = new THREE.CapsuleGeometry(.014, .10, 4, 10); c.rotateX(R / 2); c.rotateY(.25); c.translate(-.02 + i * .042, GY + .008, .02); e.geo(meat, c); }
    const corn = patch(new THREE.MeshStandardMaterial({ color: 0xd9a92c, roughness: .6 })); for (let i = 0; i < 2; i++) { const c = new THREE.CapsuleGeometry(.023, .11, 5, 12); c.rotateX(R / 2); c.translate(.155 + i * .052, GY + .015, .0); e.geo(corn, c); } e.build(food); food.visible = false; gr.add(food); solid(gx - .3, G0, gz - .3, gx + .3, G0 + 1, gz + .5); }

  // ---- two folding chairs and a cooler with a lantern on it
  const seats = CHAIRS.map(([x, z, dx, dz]) => { const y = gy(x, z); b.at(x, y, z, Math.atan2(-dx, -dz));
    for (const s of [-1, 1]) { b.rod(M.iron, [s * .27, 0, -.24], [s * .27, .42, .22], .011, .011, 1, 7); b.rod(M.iron, [s * .27, 0, .24], [s * .27, .62, -.24], .011, .011, 1, 7); b.rod(M.iron, [s * .27, 0, .24], [s * .27, .94, .34], .011, .011, 1, 7); b.box(navy, s * .27 - .035, .615, -.27, s * .27 + .035, .63, .27, .8); }
    b.rod(M.iron, [-.27, .03, -.23], [.27, .40, -.22], .009, .009, 1, 6); b.rod(M.iron, [.27, .03, -.21], [-.27, .40, -.22], .009, .009, 1, 6);
    const sheet = (fn) => { const e = new THREE.PlaneGeometry(1, 1, 8, 6), p = e.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i) * 2, p.getY(i) + .5)); e.computeVertexNormals(); b.geo(navy, e, 1); }; sheet((u, t) => [u * .27, .425 - .05 * (1 - u * u) * Math.sin(R * t) - .02 * t, mix(-.24, .23, t)]); sheet((u, t) => [u * .27, mix(.40, .93, t), mix(.23, .335, t) + .045 * (1 - u * u) * Math.sin(R * Math.min(1, t * 1.2))]);
    b.pop(); const l = Math.hypot(dx, dz); solid(x - .28, y, z - .28, x + .28, y + .6, z + .28); return { p: van.world(x, y + .10, z), top: van.world(x, y + .75, z), yaw: van.dir(dx, dz), back: van.world(x + dx / l * .75, gy(x + dx / l * .75, z + dz / l * .75), z + dz / l * .75) }; });
  { const [x, z] = BOX, y = gy(x, z); b.at(x, y, z, -.5); b.box(navy, -.28, .02, -.18, .28, .33, .18, 1.25); b.box(M.white, -.29, .33, -.19, .29, .385, .19); b.box(M.white, -.10, .20, -.19, .10, .23, -.178); b.cyl(M.iron, .12, .385, 0, .41, .055, .055, 1, 16); b.cyl(lantern, .12, .41, 0, .53, .042, .042, 1, 16); b.cyl(M.iron, .12, .53, 0, .56, .055, .035, 1, 16); b.pop(); solid(x - .28, y, z - .28, x + .28, y + .56, z + .28); }
  b.build(g);

  const smokeAt = van.world(gx, G0 + GY + .06, gz), out = { g, seats, tree: west, smokeAt, lid: 0, grillAt: van.world(gx, G0 + 1.0, gz), switchAt: van.world(tx + tr, base + 1.3, tz), westLight: van.world(mix(-1, tx, .55), 2.45, mix(-1.2, tz, .55)), doorLight: van.world(-.5, 2.35, 1.75), cook: 0,
    /** grill: 0 cold, 1 lit with the lid up, 2 lit with the lid down; returns true while the lid swings */
    step(dt, grill, heat, strings, eye, t) {
      const to = grill === 1 ? 1 : 0, was = this.lid; this.lid += clamp(to - this.lid, -dt * 1.4, dt * 1.4); lid.rotation.z = 1.85 * smooth(0, 1, this.lid); food.visible = grill > 0; this.cook = grill ? Math.min(1, this.cook + dt / 45) : 0; meat.color.setRGB(mix(.36, .10, this.cook), mix(.055, .035, this.cook), mix(.04, .015, this.cook));
      coal.emissiveIntensity = heat * eye * (2.6 + .7 * Math.sin(t * 2.3) * Math.sin(t * 3.7)); bulb.emissiveIntensity = 9 * strings * eye; lantern.emissiveIntensity = 5 * strings * eye; return was !== this.lid;
    } };
  return out;
}
