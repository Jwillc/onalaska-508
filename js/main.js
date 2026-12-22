// Puts the place together and runs it.
import * as THREE from 'three';
import { LITE, U, LAND, v3, clamp, mix, smooth, rng } from './core.js';
import { TEX, textureJobs, setAnisotropy } from './textures.js';
import { F, PATHS, VIEW, VAN, LOT, MARSH, POOLS, state, clearing, survey, settle, shadeUnder, fieldTextures, drawCover, buildGround, buildWater, height, base, sample } from './land.js';
import { Forest, treeAt } from './trees.js';
import { Undergrowth } from './undergrowth.js';
import { Sky } from './sky.js';
import { M, makeMaterials, buildHouse } from './house.js';
import { KEEP, buildProps } from './props.js';
import { buildVan } from './van.js';
import { buildCamp } from './camp.js';
import { James } from './vanlife.js';
import { Puffs, flames, rain, motes, Birds, Deer } from './life.js';
import { Player } from './player.js';
import { Sound } from './audio.js';
import { Post } from './post.js';
import { Markers } from './markers.js';
import { MiniMap } from './minimap.js';

const $ = (id) => document.getElementById(id), show = (e, on) => e.classList.toggle('on', on);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('onalaska-508-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('onalaska-508-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const breathe = () => new Promise((r) => setTimeout(r, 0));
const progress = (t, k) => { $('load').style.setProperty('--k', k); $('loadt').textContent = t; };

async function build() {
  const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LITE ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false; setAnisotropy(renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, 1, .1, 40000); scene.add(cam);
  for (let i = 0; i < textureJobs.length; i++) { progress('Painting bark, boards and leaves', .5 * i / textureJobs.length); await breathe(); TEX[textureJobs[i][0]] = textureJobs[i][1](); }
  progress('Laying out the lot lines', .52); await breathe(); survey(); settle(); drawCover();
  progress('Hanging the gate', .6); await breathe(); makeMaterials(); const solids = [], rounds = [], house = buildHouse(scene, solids); house.solids = [...solids]; const props = buildProps(scene, solids, rounds), van = buildVan(scene, solids);
  progress('Growing the forest', .66); await breathe(); const forest = new Forest(scene, renderer, KEEP); for (const s of props.seedlings) forest.trees.push(treeAt('young', ...s)); const camp = buildCamp(scene, van, solids, forest.trees);
  progress('Waking James up', .72); await breathe(); const james = new James(van, forest.trees, solids, rounds, { grill() {} });
  shadeUnder(forest.trees); fieldTextures();
  progress('Laying the ground', .8); await breathe(); buildGround(scene); const stream = buildWater(scene);
  progress('Planting ferns', .92); await breathe(); const green = new Undergrowth(scene, KEEP), sky = new Sky(scene, renderer);
  const smoke = new Puffs(scene, house.chimney, { n: 46, life: 9, rise: .62, size: [.16, 2.3], alpha: .2 }), pitSmoke = new Puffs(scene, props.pit.clone().add(v3(0, .5, 0)), { n: 26, life: 6, rise: .8, size: [.2, 1.5], alpha: .12 }), sparks = new Puffs(scene, props.pit, { n: 26, life: 2.6, rise: 1.5, size: [.035, .012], color: [5, 1.9, .4], alpha: 1, glow: 1, spread: .4, drift: .5 }), fire = flames(scene, props.pit), wet = rain(scene); motes(scene);
  const grillSmoke = new Puffs(scene, camp.smokeAt, { n: 20, life: 4.5, rise: .7, size: [.10, .85], alpha: .13, spread: .3 }); grillSmoke.mesh.visible = false;
  const pitLight = new THREE.PointLight(0xff8a3a, 0, 15, 1.6); pitLight.position.copy(props.pit).add(v3(0, .8, 0)); scene.add(pitLight);
  const torch = new THREE.SpotLight(0xfff0d6, 0, 48, .44, .75, 1.35); torch.position.set(.18, -.16, 0); torch.target.position.set(0, -.1, -5); cam.add(torch, torch.target);
  const birds = new Birds(scene), deer = [new Deer(scene, 34, 88, 2.3, true), new Deer(scene, 39, 85, .4, false), new Deer(scene, -128, 104, 1.2, false)];
  return { james, stream, canvas, renderer, scene, cam, solids, rounds, house, van, camp, grillSmoke, props, forest, green, sky, smoke, pitSmoke, sparks, fire, wet, pitLight, torch, birds, deer };
}

const FINDS = [
  ['gate', 'The gate', 'The real gate, placed from Google Street View (May 2026): rusty rails, a grey bar in the middle, and a For Sale board on the alder beside it.', (w) => w.props.gate.p, 4],
  ['swings', 'Old swing set', 'Just off the two-track, east of where the trails cross. Placed from memory, not from a photo: the trees hide it on the satellite view. One of the swings still works.', (w) => w.props.swings[0].p, 5],
  ['power', 'Power at the road', 'The listing says electricity is in the street. Water would need a well and there is no sewer, so a house here would need a septic system.', (w) => w.props.marker, 4],
  ['maple', 'Mossy maple', 'Bigleaf maples line the highway side. The moss is thick enough that ferns root in it.', () => v3(110.6, 0, -145.4), 5],
  ['firs', 'Commercial timber', 'Rows of Douglas-fir, planted close so they grow tall and straight. The lower limbs died in the shade and never fell off.', () => v3(52, 0, -30), 8],
  ['stump', 'Cedar stump', 'What stood here before the plantation. Old redcedar rots so slowly that stumps like this outlast the forest that replaces them.', (w) => w.props.stump, 5],
  ['marsh', 'The marsh', 'Cattails and canary grass over black mud. The listing maps show it as wetland, about three acres of it across the south end.', () => v3(6, 0, 80), 7],
  ['pool', 'The dark pool', 'The bigger of two pools. In the aerial photo it is almost black, with bare mud showing at the edge.', () => v3(-28, 0, 100), 14],
  ['bench', 'Level ground', 'About as flat as this lot gets, close to the road and well above the marsh. This is where the tiny house goes if you switch it on in the menu.', () => v3(122, 0, -76), 12],
  ['corner', 'South-east corner', 'Lot line meets lot line. From here the south line runs almost 1,300 feet west.', () => v3(190, 0, 176), 7],
  ['pan', 'The panhandle', 'A strip the county map tacks on to the west side. Most of it is alder and wet ground.', () => v3(-150, 0, 86), 22],
  ['west', 'West line', 'Past the pink ribbons is the neighbour. The line runs about 850 feet from here to the highway.', () => v3(-107.7, 0, 72.4), 9],
  ['van', "James's camper van", 'A 2027 Thor Freedom Elite 17D Pop-Top, sold as the Coleman 17D too. Slide the door, pop the top, climb to the bunk, fold out the little table and light the grill. The string lights run to the nearest fir on the west side.', (w) => w.van.world(0, 1, 0), 4.5],
  ['deer', 'Black-tailed deer', 'They feed along the edge of the marsh. Walk, do not run, and they may let you look for a while.', null, 0],
];
// where the listing's pictures were taken from, as near as can be told: name, x, z, turn, tilt, height above ground if from the air
const SPOTS = [
  ['The gate', 120.4, -146.9, 2.47, .02], ['Old swing set', 53.6, -30.6, -Math.PI / 2 - .12, -.04], ['Highway shoulder', 92, -158.8, Math.PI / 2 + .22, .0], ['Forest trail', -31, -56.6, Math.PI / 2 + .1, .05], ['Up into the firs', 11, -51, 1.25, .5], ['Two-track', 24.5, 12, Math.PI - .37, -.06],
  ['Cedar stump', -1.6, 64.3, 2.35, -.04], ['Over the cattails', 4, 81, Math.PI + .5, .1], ['Drone: along the highway', 214, -128, 1.62, -.40, 62], ['Drone: the marsh', 226, 82, 1.72, -.44, 74], ['Drone: whole lot', 40, 330, -.06, -.52, 175], ['Drone: Mount St. Helens', 150, -60, -2.597, -.02, 90],
  ['Camper van', 0, 0, 0, .0, 0, 'out'], ['Inside the van', 0, 0, 0, -.12, 0, 'in'], ['Camper van bunk', 0, 0, 0, .0, 0, 'bunk'], ['Grill area', 0, 0, 0, -.1, 0, 'grill'], ['Van string lights', 0, 0, 0, .08, 0, 'west'],
];

function parcelMap(W) {
  const c = $('map'), n = 560, W0 = 470, g = c.getContext('2d'), im = g.createImageData(n, n), X = (p) => p / n * W0 - 238, Z = (p) => p / n * W0 - 233; c.width = c.height = n;
  const H = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = sample(F.y, X(i), Z(j));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, y = H[o], x = X(i), z = Z(j), l = (a, b) => Math.floor(a) !== Math.floor(b), line = (i && l(y, H[o - 1])) || (j && l(y, H[o - n])), big = (i && l(y / 5, H[o - 1] / 5)) || (j && l(y / 5, H[o - n] / 5)), cl = sample(F.clear, x, z), ms = smooth(-1, 1, sample(F.marsh, x, z)), po = smooth(-.5, .5, sample(F.pool, x, z)), out = sample(F.lot, x, z) < 0 ? 1.07 : 1; let t = [mix(182, 232, cl), mix(203, 226, cl), mix(154, 192, cl)]; t = [mix(t[0], 206, ms), mix(t[1], 214, ms), mix(t[2], 142, ms)]; t = [mix(t[0], 92, po), mix(t[1], 128, po), mix(t[2], 140, po)]; const q = (big ? .7 : line ? .87 : 1) * out; im.data.set([t[0] * q, t[1] * q * .99, t[2] * q * .95, 255], o * 4); } g.putImageData(im, 0, 0);
  const px = (x) => (x + 238) / W0 * n, pz = (z) => (z + 233) / W0 * n, line = (p, col, w, dash = []) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](px(q.x), pz(q.z))); g.stroke(); };
  line(PATHS.creek, '#3f86a6', 2); for (const q of ['west', 'east', 'cross']) line(PATHS[q], '#7a4a24', 2.5, [6, 5]); line(PATHS.drive, '#6d5236', 6); line(PATHS.drive, '#f4ead0', 3); line(PATHS.hwy, '#54504a', 11); line(PATHS.hwy, '#f0c65a', 1.5, [9, 5]);
  line([...LOT, LOT[0]].map(([x, z]) => ({ x, z })), '#c4203f', 3); g.setLineDash([]); g.save(); g.translate(px(-190), pz(-209)); g.font = '700 17px "National Park", Arial'; g.fillStyle = '#3a352c'; g.fillText('State Route 508', 0, 0); g.restore();
  const base0 = g.getImageData(0, 0, n, n); return (p, yaw, found) => { g.putImageData(base0, 0, 0); if (state.house) { g.fillStyle = '#7a2a1e'; g.fillRect(px(119), pz(-80.5), 11, 7); } { g.save(); g.translate(px(VAN.x), pz(VAN.z)); g.rotate(-VAN.turn); g.fillStyle = '#eef0f2'; g.strokeStyle = '#3a352c'; g.lineWidth = 1.5; g.fillRect(-6, -3, 12, 6); g.strokeRect(-6, -3, 12, 6); g.restore(); } for (const [id, , , at] of FINDS) { if (!at) continue; const q = at(W); g.beginPath(); g.arc(px(q.x), pz(q.z), 6, 0, 7); g.fillStyle = found.has(id) ? '#1f3d2b' : '#f4ead0'; g.fill(); g.strokeStyle = '#1f3d2b'; g.lineWidth = 2; g.stroke(); } for (const [name, x, z, sd] of [['Swing set', 61, -29.5, 1], ["James's camper van", VAN.x, VAN.z, -1], ['Cedar stump', -7.5, 69.5, 0]]) { const X = px(x), Y = pz(z) - 8; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - 8, Y - 15); g.lineTo(X + 8, Y - 15); g.closePath(); g.fillStyle = '#f2b81e'; g.fill(); g.strokeStyle = '#3a352c'; g.lineWidth = 1.5; g.stroke(); g.font = '700 17px "National Park", Arial'; g.textAlign = ['right', 'center', 'left'][sd + 1]; g.lineWidth = 4; g.strokeStyle = 'rgba(244,238,214,.9)'; const tx = X + sd * 12, ty = Y - (sd ? 3 : 21); g.strokeText(name, tx, ty); g.fillStyle = '#3a352c'; g.fillText(name, tx, ty); } g.save(); g.translate(clamp(px(p.x), 8, n - 8), clamp(pz(p.z), 8, n - 8)); g.rotate(-yaw); g.fillStyle = '#d8481f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke(); g.restore(); };
}

async function main() {
  let W; try { W = await build(); } catch (e) { console.error(e); $('loadt').textContent = 'This needs a browser with 3D graphics (WebGL 2) turned on. ' + e.message; return; }
  const { james, canvas, renderer, scene, cam, van, camp, house, props, forest, green, sky } = W, Q = new URLSearchParams(location.search), post = new Post(renderer), P = new Player(cam, canvas, W.solids, W.rounds, forest), snd = new Sound(), touch = matchMedia('(pointer: coarse)').matches;
  const S = { mode: 'title', stove: 1, pit: 0, lamps: 0, lampSet: null, strSet: null, strOn: 0, str: 0, grill: 0, heat: 0, torch: 0, door: 0, doorTo: 0, rainTo: 0, clock: true, line: 0, car: { on: false, wait: 9, v: 24, d: 0, dir: 1 }, t: 0, fade: 0, found: new Set(store.get('found', [])) };
  const marks = new Markers(scene, [['Old swing set', v3(61, height(61, -29.5) + 2.55, -29.5), 6], ['Cedar stump', v3(-7.5, height(-7.5, 69.5) + 4.6, 69.5), 8.5], ["James's camper van", W.van.world(-.2, 3.95, 0), 4.5]], $('marks')); marks.on = store.get('marks', true);
  const mini = new MiniMap($('mini'), FINDS.filter((f) => f[3]).map((f) => { const p = f[3](W); return { id: f[0], x: f[0] === 'swings' ? 61 : p.x, z: f[0] === 'swings' ? -29.5 : p.z, mark: { swings: marks.list[0], stump: marks.list[1], van: marks.list[2] }[f[0]] }; })); mini.on = store.get('mini', true); $('mini').hidden = !mini.on;
  const drawMap = parcelMap(W); P.south = Math.sign(sample(F.hwy, 108, -150));
  // the tiny house is always built; switching it off drops it far below ground and grows the trees back
  const in0 = U.uH0.value.clone(), in1 = U.uH1.value.clone();
  function setHouse(on, quiet) {
    state.house = on ? 1 : 0; for (const s of [...house.solids, ...props.kitSolids, ...props.kitRounds]) s.gone = !on; house.g.position.y = house.FY - (on ? 0 : 900); props.kit.position.y = on ? 0 : -900; U.uH0.value.copy(on ? in0 : v3(1e5, 0, 0)); U.uH1.value.copy(on ? in1 : v3(1e5, 0, 0));
    if (quiet && !on) return; forest.group(); shadeUnder(forest.trees); fieldTextures(); green.reset(); sky.stale = true; store.set('house', state.house); if (on && Math.hypot(P.p.x - 124, P.p.z + 72) < 19) { P.seat = null; P.p.set(102, height(102, -96), -96); }
  }
  setHouse(Q.has('house') || store.get('house', 0), true); if (state.house) setHouse(1);

  // James's camper van is always there; what changes is whether its top is up
  U.uVan.value.copy(van.box);
  function popTop(on, now) {
    if (on && (james.up || (P.seat && P.seat.roof))) { if (now) james.place('chair'); else { note('Hold on', james.up ? 'James is up on the roof. The top can go up once he climbs down.' : 'You are sitting on it.'); sync(); return; } }
    van.popTo = on ? 1 : 0; if (now) van.raise(van.popA = van.popTo); if (!on && P.seat && P.seat.bunk) { P.p.copy(P.seat.back); P.seat = null; }
    sky.stale = true; store.set('pop', van.popTo); if (!now && snd.ok) snd.door(van.popTo);
  }
  // what James may do to the camp, and what he needs to know about it
  james.io = {
    open: (now) => { if (!van.slideTo && !now && snd.ok) snd.door(1); van.slideTo = 1; if (now) van.slideA = 1; }, doorOpen: () => van.slideTo && van.slideA > .92, state: () => ({ rain: S.rainTo ? 1 : 0, dark: sky.dark, night: sky.night, popped: van.popTo || van.popA > .02 }),
    grill: (on) => { if (on) { if (S.grill === 1) S.gT = S.t; else if (!(S.t - (S.gT ?? -9) < 4)) { S.grill = 1; S.gT = S.t; S.his = true; } } else if (S.his) { S.grill = 0; S.his = false; } },
    taken: (j) => { if (!P.seat) return false; const [a, b] = van.local(P.seat.p.x, P.seat.p.z); return Math.hypot(a - j.root.x, b - j.root.z) < .75 && !P.seat.roof; }, thunk: () => { const d = james.head.distanceTo(cam.position); if (snd.ok && S.mode === 'walk' && d < 60) snd.chop(1 / (1 + (d / 7) ** 2)); },
  };
  const free = (p) => { if (james.mode !== 'do') return true; const [a, b] = van.local(p.x, p.z); return Math.hypot(a - james.job.root.x, b - james.job.root.z) > .75; };
  popTop(store.get('pop', 0) || Q.has('pop'), true);
  function table(on) { van.table.visible = !!on; van.tableSolid.off = !on; sky.stale = true; if (on) { const [a, b] = van.local(P.p.x, P.p.z); if (a > -1.25 && a < 0 && b > -.3 && b < .7 && !P.seat) P.p.copy(van.world(.15, van.FL, 0)); } }

  // --- things you can do
  const canSee = v3(), acts = [
    { p: props.swings[0].p, r: 2.2, say: () => 'Push the swing', go: () => { props.swings[0].v += 1.5; snd.ok && snd.creak(1); } },
    { p: props.gate.p, r: 2.6, say: () => (props.gate.to ? 'Close the gate' : 'Open the gate'), go: () => { props.gate.to = props.gate.to ? 0 : 1; snd.ok && snd.gate(); } },
    { p: v3(house.g.position.x - 2.6, house.FY + 1.1, house.g.position.z + .3), r: 2.4, say: () => (S.doorTo ? 'Close the door' : 'Open the door'), go: () => { S.doorTo = S.doorTo ? 0 : 1; snd.ok && snd.door(S.doorTo); } },
    { p: house.stove, r: 2.1, say: () => (S.stove ? 'Let the stove die down' : 'Light the stove'), go: () => { S.stove = S.stove ? 0 : 1; if (S.stove && snd.ok) snd.match(); } },
    { p: v3(house.g.position.x + 1.9, house.FY + 2.3, house.g.position.z + .1), r: 2.6, say: () => (S.lamps > .5 ? 'Lamps off' : 'Lamps on'), go: () => { S.lampSet = S.lamps > .5 ? 0 : 1; snd.ok && snd.click(); } },
    { p: v3(house.ladder.x - .1, house.FY + 1.3, house.ladder.z), r: 1.9, say: () => 'Climb to the loft', ok: () => P.p.y < house.FY + 1, go: () => climb(house.loftSpot) },
    { p: v3(house.ladder.x - .3, house.FY + 2.5, house.ladder.z), r: 2.2, say: () => 'Climb down', ok: () => P.p.y > house.FY + 1.5, go: () => climb(v3(house.ladder.x + .75, house.FY, house.ladder.z - .3)) },
    { p: props.pit, r: 2.6, say: () => (S.pit ? 'Put out the fire' : 'Light the fire'), go: () => { S.pit = S.pit ? 0 : 1; if (S.pit && snd.ok) snd.match(); } },
    ...props.seats.map((s) => ({ p: s.clone().add(v3(0, .5, 0)), r: 1.9, say: () => 'Sit down', ok: () => !P.seat, go: () => sit(s, -Math.PI / 2 - VIEW * .6, v3(s.x + .85, s.y, s.z)) })),
    { p: v3(house.g.position.x - 3.6, house.FY + .5, house.g.position.z + 1.5), r: 1.7, say: () => 'Sit on the porch', ok: () => !P.seat, go: () => sit(v3(house.g.position.x - 3.6, house.FY, house.g.position.z + 1.5), Math.PI / 2, v3(house.g.position.x - 3.7, house.FY, house.g.position.z + .75)) },
    { p: props.truck, r: 3.1, say: () => 'Sound the horn', go: () => { snd.ok && snd.horn(); for (const d of W.deer) if (Math.hypot(d.x - P.p.x, d.z - P.p.z) < 70 && d.state !== 'flee') { d.state = 'flee'; d.ran = 0; } } },
  ];
  for (const a of acts.slice(2)) { const ok = a.ok; a.ok = () => state.house && (!ok || ok()); }
  function bunk() { sit(van.world(-1.05, 2.02, .0), van.dir(1, .02), van.world(-.1, van.FL, 0)); P.seat.bunk = true; }
  { const at = van.world, sitIn = (p, x, z, back) => { sit(at(...p), van.dir(x, z), at(...back)); }, on = (f) => () => !f || f(), up = () => van.popA > .97, popIt = { say: () => (van.popTo ? 'Lower the top' : 'Pop the top'), go: () => popTop(!van.popTo) }, inV = () => van.inside(P.p), roof = (p) => { const e = cam.position, d = cam.getWorldDirection(v3()); return !inV() && !james.up && !(P.seat && P.seat.roof) && P.pitch > -.02 && p.clone().sub(e).normalize().dot(d) > .84; }, lx = () => van.local(P.p.x, P.p.z)[0]; acts.push(
    { p: at(-.5, .98, 1.15), r: 2.1, ok: on(() => !P.seat && van.slideTo && van.slideA > .95), say: () => (van.leafTo ? 'Fold the table away' : 'Pull out the table'), go: () => { van.leafTo = van.leafTo ? 0 : 1; const [a, b] = van.local(P.p.x, P.p.z); if (van.leafTo && a > -1 && a < 0 && b > .7 && b < 1.7) { const q = van.world(-.4, 0, 1.75); P.p.set(q.x, height(q.x, q.z), q.z); } snd.ok && snd.click(); } },
    { p: camp.grillAt, r: 2.6, ok: on(() => !inV()), say: () => ['Light the grill', 'Close the lid', 'Put out the grill'][S.grill], go: () => { S.grill = (S.grill + 1) % 3; if (snd.ok) S.grill === 1 ? snd.match() : snd.click(); } },
    ...camp.seats.map((s) => ({ p: s.top, r: 2, ok: on(() => !P.seat && !inV() && free(s.p)), say: () => 'Sit down', go: () => sit(s.p.clone(), s.yaw, s.back.clone()) })),
    { p: camp.switchAt, r: 3, ok: on(() => !inV()), say: () => (S.strOn ? 'String lights off' : 'String lights on'), go: () => { S.strSet = S.strOn ? 0 : 1; snd.ok && snd.click(); } },
    { p: at(.18, 1.25, 1.0), r: 2.3, ok: on(() => !P.seat), say: () => (van.slideTo ? 'Slide the door shut' : 'Slide the door open'), go: () => { van.slideTo = van.slideTo ? 0 : 1; snd.ok && snd.door(van.slideTo); } },
    { p: at(-2.65, 1.3, 0), r: 2.4, ok: on(() => !inV() && lx() < -2.4), say: () => (van.backTo ? 'Close the back doors' : 'Open the back doors'), go: () => { van.backTo = van.backTo ? 0 : 1; snd.ok && snd.door(van.backTo); } },
    { p: at(-1.95, 1.62, 0), r: 1.9, ok: on(() => inV() && !P.seat && free(at(-1.95, 1, 0))), say: () => 'Lie down', go: () => sitIn([-1.95, .84, -.5], .25, 1, [-1.02, .56, .0]) },
    { p: at(-.9, 1.1, .7), r: 1.5, ok: on(() => inV() && !P.seat), say: () => 'Sit on the bench', go: () => sitIn([-.86, .74, .62], .15, -1, [-1.02, .56, .0]) },
    { p: at(-1.02, 1.1, -.72), r: 1.4, ok: on(() => inV() && !P.seat), say: () => 'Sit down', go: () => sitIn([-1.02, .74, -.6], .2, 1, [-1.02, .56, .0]) },
    { p: at(.95, 1.5, -.52), r: 1.6, ok: on(() => inV() && !P.seat && free(at(.90, 1, -.52))), say: () => "Sit in the driver's seat", go: () => sitIn([.92, .86, -.52], 1, 0, [.2, .56, .0]) },
    { p: at(.95, 1.5, .52), r: 1.6, ok: on(() => inV() && !P.seat && free(at(.90, 1, .52))), say: () => 'Sit in the passenger seat', go: () => sitIn([.92, .86, .52], 1, 0, [.2, .56, .0]) },
    { p: at(-.55, 1.2, .25), r: 1.7, ok: on(() => inV() && !P.seat), say: () => (van.table.visible ? 'Put the table away' : 'Set up the table'), go: () => { table(!van.table.visible); snd.ok && snd.click(); } },
    { p: at(-.03, 2.62, 0), r: 1.9, ok: on(() => inV() && !P.seat && P.pitch > .05), ...popIt }, { p: at(.5, 2.45, .95), r: 6.5, ok: on(() => roof(at(.5, 2.45, .95))), ...popIt }, { p: at(.5, 2.45, -.95), r: 6.5, ok: on(() => roof(at(.5, 2.45, -.95))), ...popIt }, { p: at(-2.4, 2.65, 0), r: 6.5, ok: on(() => roof(at(-2.4, 2.65, 0))), ...popIt },
    { p: at(-1.05, 1.6, -1.35), r: 2.3, ok: on(() => !inV() && !P.seat && !van.popTo && van.popA < .02 && lx() < 1 && van.local(P.p.x, P.p.z)[1] < -1), say: () => 'Climb to the roof', go: () => { const b = at(-1.05, 0, -2.3); b.y = height(b.x, b.z); sit(at(-2.0, 2.64, -.1), van.dir(.12, 1), b); P.seat.roof = true; } },
    { p: james.head, r: 2.6, ok: on(() => james.g.visible && james.greet <= 0), say: () => 'Say hi to James', go: () => note('James', james.hello()) },
    { p: at(.22, 1.75, .23), r: 1.7, ok: on(() => inV() && !P.seat && up()), say: () => 'Climb to the bunk', go: bunk },
    { p: at(-1.35, 2.42, 0), r: 2.2, ok: on(() => inV() && P.pitch > .05 && !(P.seat && P.seat.bunk)), say: () => (S.lamps > .5 ? 'Lights off' : 'Lights on'), go: () => { S.lampSet = S.lamps > .5 ? 0 : 1; snd.ok && snd.click(); } }); }
  function climb(to) { S.climb = { from: P.p.clone(), to, t: 0 }; P.seat = null; }
  function sit(p, yaw, back) { P.seat = { p, back }; S.turnTo = yaw; P.pitch = .02; }
  let noteT = 0; function note(h, t, n) { $('noteh').textContent = h; $('notet').textContent = t; $('noten').textContent = n || ''; show($('note'), true); noteT = 9; }
  function find(f) { if (S.found.has(f[0])) return; S.found.add(f[0]); store.set('found', [...S.found]); note(f[1], f[2], `${S.found.size} of ${FINDS.length} places found`); list(); }
  function list() { $('finds').replaceChildren(...FINDS.map((f) => { const li = document.createElement('li'), y = S.found.has(f[0]); li.textContent = y ? f[1] : 'Not found yet'; li.className = y ? 'y' : ''; return li; })); $('count').textContent = `${S.found.size} of ${FINDS.length} found`; }
  list();

  // --- the drone, and standing where the listing's photos were taken
  function fly(on) {
    if (on) { P.seat = null; S.climb = null; S.fly = { p: cam.position.clone(), v: v3(), up: 46, back: P.p.clone() }; S.line = 1; const h = $('hint'); h.dataset.t ||= h.innerHTML; h.textContent = touch ? 'Drone: the stick flies where you look.' : 'Drone: W A S D flies where you look, Space up, C down, Shift faster, V lands.'; show(h, true); clearTimeout(S.hintT); S.hintT = setTimeout(() => { show(h, false); }, 8000); }
    else if (S.fly) { const q = S.fly.p, ok = sample(F.lot, q.x, q.z) > 2 && Math.abs(q.x) < LAND && sample(F.pool, q.x, q.z) < -1 && !(state.house && sample(F.open, q.x, q.z) > .1) && !(sample(F.pad, q.x, q.z) > .6); P.p.copy(ok ? q : S.fly.back); P.p.y = height(P.p.x, P.p.z); P.v.set(0, 0, 0); P.eyeY = P.p.y + P.eye; P.pitch *= .2; S.fly = null; S.line = 0; }
  }
  function visit([, x, z, yaw, pitch, up, inVan]) { if (S.fly) fly(false); P.seat = null; if (inVan) { van.slideTo = van.slideA = 1; if (inVan === 'grill' || inVan === 'west') { const w = inVan === 'west', q = w ? van.world(-4.4, 0, 3.4) : van.world(-2.6, 0, 6.6); if (!w) { van.leafTo = 1; S.grill ||= 1; } else S.strSet = 1; P.p.set(q.x, height(q.x, q.z), q.z); P.yaw = w ? van.dir(.12, -1) : van.dir(.33, -.945); P.pitch = pitch; P.v.set(0, 0, 0); P.eyeY = P.p.y + P.eye; return; } if (inVan === 'bunk') { popTop(1, true); P.p.copy(van.world(-.1, van.FL, 0)); P.v.set(0, 0, 0); bunk(); S.turnTo = undefined; P.yaw = van.dir(1, .02); P.pitch = pitch; return; } const q = inVan === 'in' ? van.world(.12, van.FL, .04) : van.world(3.1, 0, 5.2); P.p.set(q.x, inVan === 'in' ? q.y : height(q.x, q.z), q.z); P.yaw = inVan === 'in' ? van.dir(-1, -.02) : van.dir(-.62, -1); P.pitch = pitch; P.v.set(0, 0, 0); P.eyeY = P.p.y + P.eye; return; } P.yaw = yaw; P.pitch = pitch; P.v.set(0, 0, 0); if (up) { P.p.set(120, height(120, -147), -147); fly(true); S.fly.p.set(x, height(clamp(x, -238, 238), clamp(z, -238, 238)) + up, z); S.fly.up = 0; } else { P.p.set(x, height(x, z), z); P.eyeY = P.p.y + P.eye; } }
  /** go and see James doing one of his things: he is put straight into it, and the player next to him */
  function hang(id) {
    const j = james.jobs[id]; if (S.fly) fly(false); P.seat = null; S.climb = null; if (j.climb) popTop(0, true); james.place(id); van.slideTo = van.slideA = 1; let e; P.v.set(0, 0, 0);
    if (j.seat) { const q = james.jobs[j.seat].root; sit(van.world(.92, .86, q.z), 0, van.world(.2, van.FL, 0)); e = P.seat.p.clone(); e.y += 1.02; } else { const [x, z, up] = j.view, q = van.world(x, up || 0, z); if (!up) q.y = height(q.x, q.z); P.p.copy(q); e = q.clone(); e.y += P.eye; }
    S.turnTo = undefined; P.eyeY = e.y; james.update(.016, e, 3, true); const h = james.head, d = Math.hypot(h.x - e.x, h.z - e.z); P.yaw = Math.atan2(e.x - h.x, e.z - h.z); P.pitch = clamp(Math.atan2(h.y - (d > 2 && !j.climb ? .45 : .08) - e.y, d), -1, 1);
  }
  $('hang').replaceChildren(...['grill', 'chop', 'chair', 'bed', 'driver', 'passenger', 'roof'].map((k) => { const b = document.createElement('button'); b.textContent = james.jobs[k].name; b.onclick = () => { hang(k); begin(); }; return b; }));
  function flight(dt) {
    const f = S.fly, K = P.on ? P.keys : {}, cp = Math.cos(P.pitch), dir = v3(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp), side = v3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), a = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - P.stick[1], s = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + P.stick[0], u = (K.Space ? 1 : 0) - (K.KeyC || K.ControlLeft ? 1 : 0), sp = K.ShiftLeft || K.ShiftRight ? 46 : 17;
    const want = dir.multiplyScalar(a * sp).addScaledVector(side, s * sp).add(v3(0, u * 13, 0)); if (f.up > 0) { const r = Math.min(f.up, dt * 17); f.p.y += r; f.up -= r; if (a || s || u) f.up = 0; } f.v.lerp(want, 1 - Math.exp(-dt * 2.6)); f.p.addScaledVector(f.v, dt);
    const l = Math.hypot(f.p.x, f.p.z); if (l > 620) { f.p.x *= 620 / l; f.p.z *= 620 / l; } const g = Math.abs(f.p.x) < LAND && Math.abs(f.p.z) < LAND ? height(f.p.x, f.p.z) : base(f.p.x, f.p.z); f.p.y = clamp(f.p.y, g + 1.6, g + 230);
    cam.position.copy(f.p); cam.position.y += Math.sin(S.t * 1.1) * .05; cam.rotation.set(P.pitch, P.yaw, -clamp(s * .03 * Math.min(1, f.v.length() / 10), -.05, .05), 'YXZ');
  }
  // --- now and then somebody drives by on the highway
  function traffic(dt) {
    const c = S.car, R = props.road, t = props.passing; if (!c.on) { c.wait -= dt; if (c.wait < 0) { c.on = true; c.dir = Math.random() < .5 ? 1 : -1; c.d = R.dist(-820 * c.dir); c.end = R.dist(820 * c.dir); c.v = c.top = 22 + Math.random() * 4; c.honk = 0; } t.visible = c.on; S.carG = 0; return; }
    const q = R.at(c.d), lane = 1.75 * c.dir, x = q.p.x + q.s.x * lane, z = q.p.z + q.s.z * lane, dx = P.p.x - x, dz = P.p.z - z, ahead = (dx * q.d.x + dz * q.d.z) * c.dir, off = Math.abs(dx * q.s.x + dz * q.s.z), stop = !S.fly && S.mode === 'walk' && off < 1.9 && ahead > 0 && ahead < 60;
    c.v += clamp((stop ? Math.max(0, Math.sqrt(Math.max(0, ahead - 7) * 11)) : c.top) - c.v, -dt * 12, dt * 3); if (stop && ahead < 25 && c.v < 9 && !c.honk) { c.honk = 1; snd.ok && snd.horn(); } c.d += c.v * c.dir * dt; if ((c.end - c.d) * c.dir < 0) { c.on = false; c.wait = 25 + Math.random() * 70; }
    const near = Math.abs(x) < LAND - 1 && Math.abs(z) < LAND - 1; t.position.set(x, near ? height(x, z) : base(x, z) + .55, z); t.rotation.set(0, Math.atan2(-q.d.z * c.dir, q.d.x * c.dir), 0); const D = Math.hypot(x - cam.position.x, z - cam.position.z, 4), rel = ((x - cam.position.x) * q.d.x + (z - cam.position.z) * q.d.z) * c.dir / D * c.v; S.carG = (.15 + .85 * c.v / 24) / (1 + (D / 17) ** 2); S.carF = 640 * 340 / (340 + rel) * (.5 + .5 * c.v / 24);
  }

  // --- screens
  function begin() { snd.start(); T.half = false; T.short = 0; if (S.mode === 'title') { S.fade = 0; P.p.set(121.2, height(121.2, -146.2), -146.2); P.yaw = 2.39; P.pitch = .03; show($('hint'), true); setTimeout(() => show($('hint'), false), 13000); } S.mode = 'walk'; P.on = true; document.body.className = 'walk' + (touch ? ' touch' : ''); lock(); }
  function lock() { if (touch) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(dragLook); } catch { dragLook(); } }
  function pause() { if (S.mode !== 'walk') return; S.mode = 'pause'; P.on = false; P.keys = {}; document.body.className = 'pause'; if (document.pointerLockElement) document.exitPointerLock(); drawMap(P.p, P.yaw, S.found); sync(); $('back').focus({ preventScroll: true }); }
  const dragLook = () => { S.nolock = true; $('dragt').textContent = 'Hold the mouse button and drag to look. '; };
  document.addEventListener('pointerlockerror', dragLook);
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) S.nolock = false; else if (S.mode === 'walk') pause(); });
  canvas.addEventListener('webglcontextlost', () => { const h = $('hint'); h.textContent = 'The picture was lost. Reload the page to carry on.'; clearTimeout(S.hintT); show(h, true); });
  $('go').onclick = begin; $('back').onclick = begin; $('menu').onclick = pause; canvas.addEventListener('click', () => { if (S.mode !== 'walk' || touch) return; if (S.nolock) { if (P.moved < 6) use(); } else if (document.pointerLockElement === canvas) use(); else lock(); });
  const use = () => { if (S.at) S.at.go(); }; $('use').onclick = use; $('lamp').onclick = () => { S.torch = S.torch ? 0 : 1; };
  addEventListener('keydown', (e) => { if (e.repeat || e.metaKey || e.ctrlKey) return; if (S.mode === 'walk') { if (e.code === 'KeyE') use(); if (e.code === 'KeyF') { S.torch = S.torch ? 0 : 1; snd.ok && snd.click(); } if (e.code === 'KeyV') fly(!S.fly); if (e.code === 'KeyH') { setHouse(!state.house); } if (e.code === 'KeyN') popTop(!van.popTo); if (e.code === 'KeyL') S.line = S.line ? 0 : 1; if (e.code === 'KeyR') S.rainTo = S.rainTo ? 0 : 1; if (e.code === 'KeyT') S.skip = (S.skip || 0) + 1; if (e.code === 'KeyM' || e.code === 'Tab' || e.code === 'Escape') { e.preventDefault(); pause(); } } else if (S.mode === 'pause' && (e.code === 'KeyM' || (e.code === 'Escape' && S.nolock))) begin(); });
  const hhmm = (h) => { h = ((h % 24) + 24) % 24; const m = Math.floor(h * 60 + .01), H = Math.floor(m / 60); return `${(H + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
  function sync() { $('time').value = sky.hour; $('timet').textContent = hhmm(sky.hour); $('rain').checked = !!S.rainTo; $('clock').checked = S.clock; $('house').checked = !!state.house; $('pop').checked = !!van.popTo; $('str').checked = !!S.strOn; $('line').checked = !!S.line; $('fly').textContent = S.fly ? 'Land the drone' : 'Fly the drone'; $('vol').value = snd.vol; document.querySelectorAll('[data-h]').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.h - sky.hour) < .2))); }
  $('time').oninput = (e) => { sky.hour = +e.target.value; S.lampSet = null; S.strSet = null; sync(); }; $('rain').onchange = (e) => { S.rainTo = e.target.checked ? 1 : 0; }; $('clock').onchange = (e) => { S.clock = e.target.checked; }; $('house').onchange = (e) => { setHouse(e.target.checked); drawMap(P.p, P.yaw, S.found); }; $('pop').onchange = (e) => popTop(e.target.checked); $('str').onchange = (e) => { S.strSet = e.target.checked ? 1 : 0; }; $('mk').checked = marks.on; $('mk').onchange = (e) => { marks.on = e.target.checked; for (const q of marks.list) q.done = false; store.set('marks', marks.on); }; $('mm').checked = mini.on; $('mm').onchange = (e) => { mini.on = e.target.checked; mini.was = ''; $('mini').hidden = !mini.on; store.set('mini', mini.on); }; $('line').onchange = (e) => { S.line = e.target.checked ? 1 : 0; }; $('fly').onclick = () => { fly(!S.fly); begin(); }; $('spots').replaceChildren(...SPOTS.map((s) => { const b = document.createElement('button'); b.textContent = s[0]; b.onclick = () => { visit(s); begin(); }; return b; })); $('vol').oninput = (e) => snd.set(+e.target.value); document.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => { sky.hour = +b.dataset.h; S.lampSet = null; sync(); }; });
  // thumbs
  { const st = $('stick'), kn = st.firstElementChild; let id = null, lk = null; st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); mv(e); }); const mv = (e) => { if (e.pointerId !== id) return; const b = st.getBoundingClientRect(); let x = (e.clientX - b.left) / b.width * 2 - 1, y = (e.clientY - b.top) / b.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } P.stick = [x, y]; kn.style.transform = `translate(${x * 38}px,${y * 38}px)`; }, up = (e) => { if (e.pointerId === id) { id = null; P.stick = [0, 0]; kn.style.transform = ''; } }; st.addEventListener('pointermove', mv); st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') lk = [e.pointerId, e.clientX, e.clientY]; }); canvas.addEventListener('pointermove', (e) => { if (lk && lk[0] === e.pointerId) { P.turn(e.clientX - lk[1], e.clientY - lk[2], .0055); lk = [lk[0], e.clientX, e.clientY]; } }); const e = (q) => { if (lk && lk[0] === q.pointerId) lk = null; }; canvas.addEventListener('pointerup', e); canvas.addEventListener('pointercancel', e); }

  P.onStep = (on, k) => { let s = on; if (s === 'ground' && Math.abs(sample(F.hwy, P.p.x, P.p.z)) < 6.5) s = 'gravel'; snd.foot(s, k); };
  const most = LITE ? .85e6 : 3.4e6; let q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (innerWidth * innerHeight))), good = 0, slow = 0, tried = 0; const T = { fix: null, short: 0 }, top = q; if (LITE) q = Math.max(.6, Math.min(q, q * store.get('sharp', 1) * 1.05));
  function size() { const w = innerWidth, h = innerHeight, k = T.fix || Math.min(q, Math.sqrt(most / (w * h))), W2 = Math.max(2, Math.round(w * k)), H2 = Math.max(2, Math.round(h * k)); if (canvas.width !== W2 || canvas.height !== H2) { renderer.setPixelRatio(1); renderer.setSize(W2, H2, false); post.size(W2, H2); } cam.aspect = w / h; cam.fov = w < h ? 78 : 66; cam.updateProjectionMatrix(); }
  sky.hour = +Q.get('h') || 15.2; S.rainTo = Q.has('rain') ? 1 : 0; sky.rain = S.rainTo; U.uWet.value = sky.rain;

  function step(dt) {
    S.t += dt; U.uTime.value = S.t; if (S.mode === 'walk' && S.clock) sky.hour += dt / 180; if (S.skip) { const d = Math.min(S.skip, dt * .8); sky.hour += d; S.skip -= d; if (S.skip < 1e-3) S.skip = 0; } sky.hour = (sky.hour + 24) % 24;
    sky.rain += clamp(S.rainTo - sky.rain, -dt * .22, dt * .22); U.uRain.value = smooth(.35, 1, sky.rain); U.uWet.value += clamp((sky.rain > .5 ? 1 : 0) - U.uWet.value, -dt * .02, dt * .12); U.uWind.value = .42 + .25 * Math.sin(S.t * .07) + sky.rain * .5;
    if (S.climb) { const c = S.climb; c.t = Math.min(1, c.t + dt * .85); const e = smooth(0, 1, c.t), up = c.to.y > c.from.y; P.p.x = mix(c.from.x, c.to.x, up ? smooth(.55, 1, c.t) : smooth(0, .45, c.t)); P.p.z = mix(c.from.z, c.to.z, e); P.p.y = mix(c.from.y, c.to.y, up ? smooth(0, .75, c.t) : smooth(.2, 1, c.t)); P.v.set(0, 0, 0); const on = P.on; P.eyeY = P.p.y + P.eye * (P.low || 1); cam.position.set(P.p.x, P.eyeY, P.p.z); cam.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); if (c.t >= 1) S.climb = null; P.on = on; }
    else if (S.fly) flight(dt); else if (S.mode !== 'title') P.update(dt); traffic(dt);
    if (S.turnTo !== undefined && P.seat) { const d = Math.atan2(Math.sin(S.turnTo - P.yaw), Math.cos(S.turnTo - P.yaw)); P.yaw += d * Math.min(1, dt * 4); if (Math.abs(d) < .02) S.turnTo = undefined; } else S.turnTo = undefined;
    const inX = state.house && !S.fly && P.p.x > house.g.position.x - 2.6 && P.p.x < house.g.position.x + 4.4 && Math.abs(P.p.z - house.g.position.z) < 2.1; const inV = !S.fly && van.inside(P.p), vd = Math.hypot(VAN.x - cam.position.x, VAN.z - cam.position.z); S.vanMoves = van.move(dt); van.inner.visible = vd < 60; P.low = mix(P.low || 1, (inX && P.p.y > house.FY + 1.5) || (inV && van.local(P.p.x, P.p.z)[0] > .4) ? .84 : 1, Math.min(1, dt * 6));
    if (S.mode === 'title') { const a = Math.sin(S.t * .05), tall = innerWidth < innerHeight, x = 60 + a * .5, z = -41.5; cam.position.set(x, height(x, z) + 1.75 + .05 * Math.sin(S.t * .4), z); cam.rotation.set(tall ? .02 : .055, Math.PI - .62 + a * .05, 0, 'YXZ'); }
    // door, swing, lamps, fires
    S.door += clamp(S.doorTo - S.door, -dt * 1.5, dt * 1.5); house.door.rotation.y = smooth(0, 1, S.door) * 1.75; house.doorSolid.off = S.door > .45;
    { const g = props.gate; g.a += clamp(g.to - g.a, -dt * .55, dt * .55); g.g.rotation.y = g.turn - smooth(0, 1, g.a) * 1.72; for (const q of g.bars) q.gone = g.a > .4; for (const [i, w] of props.swings.entries()) { w.v += (-5.6 * Math.sin(w.a) - .16 * w.v + Math.sin(S.t * .7 + i) * .05) * dt; w.a += w.v * dt; w.g.rotation.z = w.a; const s = Math.sign(w.v); if (!i && s !== w.s && Math.abs(w.a) > .09 && S.mode === 'walk' && snd.ok && !S.fly && w.p.distanceTo(cam.position) < 28) snd.creak(Math.min(1, Math.abs(w.a) * 2.4) / (1 + w.p.distanceTo(cam.position) * .25)); w.s = s; } } { const l = props.line.material.uniforms.k; l.value += clamp(S.line - l.value, -dt * 1.5, dt * 1.5); props.line.visible = l.value > .01; props.line.material.uniforms.h.value = S.fly ? 31 : 3; }
    const auto = clamp(sky.dark + sky.rain * .7), on = S.lampSet === null ? (auto > .3 || S.lampAt ? 1 : 0) : S.lampSet; S.lamps += (on - S.lamps) * Math.min(1, dt * 7); const fl = .8 + .2 * Math.sin(S.t * 11) * Math.sin(S.t * 7.3) + .1 * Math.sin(S.t * 23), eye = mix(1, .42, sky.night);
    { const near = vd < 45, l = house.lamp, h = house.g.position; if (near !== S.lampAt) { S.lampAt = near; S.lamp0 ||= l.position.clone(); if (!near) l.position.copy(S.lamp0); } if (near) l.position.copy(van.world(-.7, 2.12, 0)).sub(h); l.distance = near ? 5 : 11; l.color.set(near ? 0xffe9d4 : 0xffc48a); l.intensity = (near ? 2.6 : 20 * state.house) * S.lamps * mix(1, .5, sky.night); van.led.emissiveIntensity = (.12 + 7 * S.lamps) * eye; van.screen.emissiveIntensity = .25 * eye; van.tent.emissiveIntensity = .22 * S.lamps * sky.night * eye; } M.lamp.emissiveIntensity = 14 * S.lamps * eye; const out = auto > .3 ? 1 : 0; S.out = mix(S.out || 0, out, Math.min(1, dt * 3)); { const p = house.porch, near = vd < 60; S.porch0 ||= p.position.clone(); if (near) p.position.copy(camp.westLight).sub(house.g.position); else p.position.copy(S.porch0); p.intensity = near ? 13 * S.str * eye : 14 * S.out * eye * state.house; } M.porch.emissiveIntensity = 16 * S.out * eye; M.bulb.emissiveIntensity = 11 * S.out * eye;
    // the van's string lights and grill borrow the porch and fire-pit lights, which are out of sight from here
    { S.strOn = S.strSet === null ? (auto > .3 ? 1 : 0) : S.strSet; S.str += (S.strOn - S.str) * Math.min(1, dt * 5); S.heat = mix(S.heat, S.grill ? 1 : 0, Math.min(1, dt * .7)); camp.g.visible = vd < 170; S.jm = james.update(dt, cam.position, vd, S.mode === 'walk' && !S.fly) && vd < 26; const swing = camp.step(dt, S.grill, S.heat, S.str, eye, S.t); S.vanMoves = S.vanMoves || swing; const gs = W.grillSmoke, k = S.heat * (S.grill === 2 ? .45 : 1); gs.mesh.visible = k > .02 && vd < 90; gs.m.uniforms.k.value = k; }
    S.st = mix(S.st ?? 1, S.stove, Math.min(1, dt * .8)); house.fire.intensity = 9 * S.st * fl * eye; house.glow.material.uniforms.k.value = S.st * mix(1, .6, sky.night); W.smoke.m.uniforms.k.value = S.st * state.house;
    S.pt = mix(S.pt || 0, S.pit * state.house, Math.min(1, dt * 1.2)); W.fire.g.visible = S.pt > .02; W.fire.m.uniforms.k.value = S.pt * eye * 1.1; { const near = vd < 60; S.pit0 ||= W.pitLight.position.clone(); W.pitLight.position.copy(near ? camp.doorLight : S.pit0); W.pitLight.color.set(near ? 0xffae62 : 0xff8a3a); W.pitLight.intensity = near ? 8 * S.str * eye : 34 * S.pt * fl * eye; } W.pitSmoke.m.uniforms.k.value = S.pt; W.sparks.m.uniforms.k.value = S.pt; W.torch.intensity = 60 * S.torch * eye;
    const lit = U.uHor.value.clone().add(U.uZen.value).multiplyScalar(.9).add(U.uSunC.value.clone().multiplyScalar(.05)); W.smoke.m.uniforms.lit.value.copy(lit); W.grillSmoke.m.uniforms.lit.value.copy(lit).add(v3(.2, .1, .04).multiplyScalar(S.str * eye * .5)); W.pitSmoke.m.uniforms.lit.value.copy(lit).add(v3(.25, .1, .03).multiplyScalar(S.pt * eye));
    W.wet.visible = U.uRain.value > .01; cam.updateMatrixWorld(); U.uEye.value.copy(cam.position); sky.apply(cam.position); marks.update(S.t, cam, sky.exposure, touch, S.mode === 'walk' && !S.fly); if (S.mode === 'walk') mini.draw(cam.position.x, cam.position.z, P.yaw, S.fly ? Math.max(0, cam.position.y - base(cam.position.x, cam.position.z)) : 0, S.found, dt, james.body); W.birds.update(S.t, cam.position, 1 - sky.dark); for (const d of W.deer) d.update(dt, S.t, S.mode === 'title' ? v3(-500, 0, 0) : cam.position);
    // what is in front of the player
    S.at = null; if (S.mode === 'walk' && !S.climb && !S.fly) { let best = .6; const dir = cam.getWorldDirection(canSee); for (const a of acts) { const x = a.p.x - cam.position.x, y = a.p.y - cam.position.y, z = a.p.z - cam.position.z, d = Math.hypot(x, y, z); if (d > a.r + .4 || (a.ok && !a.ok())) continue; const c = (x * dir.x + y * dir.y + z * dir.z) / d + clamp(1.5 - d) * .45; if (c > best) { best = c; S.at = a; } }
      for (const f of FINDS) if (!S.found.has(f[0]) && !(f[0] === 'bench' && state.house)) { if (f[3]) { const p = f[3](W); if (Math.hypot(p.x - P.p.x, p.z - P.p.z) < f[4] && noteT < 5) find(f); } else for (const d of W.deer) { const x = d.x - cam.position.x, z = d.z - cam.position.z, l = Math.hypot(x, z); if (l < 30 && (x * dir.x + z * dir.z) / l > .93 && noteT < 5) find(f); } } if (P.edge && noteT <= 0) note('Property line', 'The 28 acres end here. The pink ribbons follow the county map.'); }
    const say = S.at ? S.at.say() : P.seat ? 'Walk to stand up' : ''; if (say !== S.said) { S.said = say; $('prompt').textContent = say; $('prompt').classList.toggle('key', !!S.at); show($('prompt'), !!say); show($('use'), !!S.at); if (S.at) $('use').textContent = say; } if (noteT > 0) { noteT -= dt; if (noteT <= 0) show($('note'), false); }
    const ch = Math.hypot(house.chime.x - cam.position.x, house.chime.z - cam.position.z), hd = Math.hypot(house.g.position.x - cam.position.x, house.g.position.z - cam.position.z), pd = Math.hypot(props.pit.x - cam.position.x, props.pit.z - cam.position.z), sd = house.stove.distanceTo(cam.position), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    snd.update(dt, { wind: U.uWind.value * 1.4, rain: U.uRain.value, day: 1 - sky.dark, night: sky.night, hour: sky.hour, creek: 1 / (1 + (sample(F.creek, cam.position.x, cam.position.z) / 5) ** 2) * (S.fly ? 0 : 1), marsh: smooth(-75, 2, S.fly ? -30 : Math.max(-75, sample(F.marsh, cam.position.x, cam.position.z) > -19.5 ? sample(F.marsh, cam.position.x, cam.position.z) : -20 - Math.max(0, 62 - cam.position.z))), car: S.carG || 0, carF: S.carF || 600, inside: inX || inV, nearHouse: clamp(1 - hd / 14) * state.house, fire: S.st * clamp(1 - sd / 6) * (inX ? 1 : .2) * state.house, pit: Math.max(S.pt * clamp(1 - pd / 9), S.heat * .5 * clamp(1 - Math.hypot(camp.grillAt.x - cam.position.x, camp.grillAt.z - cam.position.z) / 8) * (inV ? .3 : 1)), chime: clamp(1 - ch / 16) * (inX || inV ? .4 : 1) * state.house, chimePan: ch > .5 ? ((house.chime.x - cam.position.x) * rx + (house.chime.z - cam.position.z) * rz) / ch : 0 });
  }
  let nf = 0; function draw() { size(); S.fade = Math.min(1, S.fade + .03); forest.range = S.fly ? (LITE ? 900 : 1200) : LITE ? 420 : 620; forest.update(cam); green.update(cam); renderer.info.reset(); { const g = props.gate, w = props.swings[0], moving = LITE && (g.a !== g.to || S.vanMoves || S.jm || S.door !== S.doorTo || (Math.abs(w.v) > .06 && w.p.distanceTo(cam.position) < 25) || (S.car.on && props.passing.position.distanceTo(cam.position) < 60)); if (LITE ? sky.stale || (moving && nf % 2 === 0) || T.fix : nf % 2 === 0 || T.fix) { renderer.shadowMap.needsUpdate = true; sky.stale = false; } nf++; } W.stream.visible = cam.position.y < 34; S.woods = mix(S.woods ?? 1, S.fly ? 0 : sample(F.canopy, cam.position.x, cam.position.z), T.fix ? 1 : .03); post.air = .22 + .78 * clamp(S.woods * 1.4) * (S.fly ? 0 : 1 - .95 * smooth(-9, 0, sample(F.marsh, cam.position.x, cam.position.z))); post.render(scene, cam, sky, S.fade); }
  /** draw one of everything behind the loading screen, a few at a time: the first drawing of a thing is slow, and would freeze the walk */
  async function warm() {
    const all = [], was = new Map(); scene.traverse((o) => { was.set(o, [o.visible, o.frustumCulled]); if (o.isMesh || o.isPoints || o.isLine) all.push(o); });
    const seen = new Set(), pick = all.filter((o) => { const k = [].concat(o.material).map((m) => m.uuid).join() + Object.keys(o.geometry.attributes).join() + o.castShadow; return !seen.has(k) && seen.add(k); });
    for (const o of was.keys()) if (!o.isLight) o.visible = !(o.isMesh || o.isPoints || o.isLine);
    for (let i = 0; i < pick.length; i += 6) {
      const some = pick.slice(i, i + 6), n = some.map((o) => o.geometry.instanceCount);
      for (const o of some) { o.visible = true; o.frustumCulled = false; if (o.geometry.isInstancedBufferGeometry && !o.geometry.instanceCount) o.geometry.instanceCount = 1; }
      renderer.shadowMap.needsUpdate = true; post.render(scene, cam, sky, 0); some.forEach((o, j) => { o.visible = false; if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = n[j]; }); progress('Letting the light in', .97 + .03 * i / pick.length); await breathe();
    }
    for (const [o, [v, f]] of was) { o.visible = v; o.frustumCulled = f; } sky.stale = true;
  }
  let last = performance.now(), ema = 16; function frame(now) {
    requestAnimationFrame(frame); if (T.hold || (T.half && now - last < 28)) return; const raw = now - last; last = now; const dt = Math.min(.05, raw / 1000); step(dt); draw();
    // lower the picture's sharpness if this computer cannot keep up, and put it back if that did not help
    if (raw < 200) { ema += (raw - ema) * .05; if (!T.check && ema > (T.half ? 38 : 23) && q > .6 && tried < (LITE ? 5 : 3)) { if (++slow > (LITE ? 25 : 50)) { T.was = ema; q *= .8; slow = 0; tried++; T.check = LITE ? 60 : 90; } } else slow = 0; if (T.check && --T.check === 0) { if (ema > T.was * .93) { q /= .8; tried = 9; } if (LITE) store.set('sharp', q / top); }
      // still short of full speed on a phone: an even 30 a second looks smoother than a rate that jumps about
      if (LITE && !T.half && !T.check && ema > 21) { if (++T.short > 150) T.half = true; } else T.short = 0; }
  }
  progress('Letting the light in', .97); await breathe(); size(); step(.01); forest.update(cam, true); green.update(cam, true); await renderer.compileAsync(scene, cam).catch(() => {}); await warm(); draw(); progress('Ready', 1);
  document.body.className = 'title'; $('go').focus({ preventScroll: true }); requestAnimationFrame(frame);
  // used for checking the place from the outside
  self.acres = { james, hang, popTop, van, camp, table, mini, marks, fly, visit, setHouse, SPOTS, F, sample, height, state, S, P, W, T, sky, snd, U, renderer, post, step, draw, begin, pause, go(x, z, yaw = P.yaw, pitch = 0, y) { S.mode = 'walk'; document.body.className = 'walk'; P.on = true; P.seat = null; P.p.set(x, y ?? 99, z); if (y === undefined) P.p.y = height(x, z); P.v.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch; P.eyeY = P.p.y + P.eye; }, run(s, dt = 1 / 60) { for (let i = 0; i < s / dt; i++) step(dt); }, at(i) { T.hold = true; S.mode = 'walk'; document.body.className = 'walk'; P.on = true; visit(SPOTS[i]); step(.016); step(.016); S.fade = 1; draw(); draw(); }, shot(x, z, yaw, pitch, y) { T.hold = true; S.fly = null; this.go(x, z, yaw, pitch, y); step(.016); step(.016); S.fade = 1; draw(); draw(); } };
}
main();
