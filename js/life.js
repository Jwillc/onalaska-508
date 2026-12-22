// Things that move: smoke, flames, rain, birds, deer, moths.
import * as THREE from 'three';
import { U, LAND, v3, clamp, mix, smooth, rng, GLSL_NOISE, GLSL_SKY, patch } from './core.js';
import { softDot } from './textures.js';
import { height, sample, F } from './land.js';

/** soft puffs that rise from a point: smoke, steam, sparks */
export class Puffs {
  constructor(scene, at, o) {
    this.o = { n: 40, life: 7, rise: .8, size: [.15, 1.6], color: [.5, .52, .56], alpha: .28, drift: 1, glow: 0, ...o }; const n = this.o.n, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), r = rng(3), a = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (let i = 0; i < n; i++) a.set([i / n + r() * .02, r(), r(), r()], i * 4); g.setAttribute('s', new THREE.InstancedBufferAttribute(a, 4));
    const O = this.o; this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: O.glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...U, map: { value: Puffs.dot ||= softDot() }, at: { value: at.clone() }, col: { value: v3(...O.color) }, k: { value: 1 }, lit: { value: v3(1, 1, 1) } },
      vertexShader: `attribute vec4 s; uniform float uTime,uWind; uniform vec3 at; varying vec2 u; varying float a; void main(){ u=uv; float t=fract(s.x+uTime/${O.life.toFixed(2)}); float h=t*${(O.life * O.rise).toFixed(2)}; vec3 p=at+vec3((s.y-.5)*${(O.spread || .08).toFixed(3)},h,(s.z-.5)*${(O.spread || .08).toFixed(3)}); float w=pow(t,1.5)*${(O.drift * 3).toFixed(2)}; p.x+=w*(.4+uWind)+sin(uTime*.7+s.w*20.+h)*.${O.glow ? 25 : 18}*t; p.z+=w*.35+cos(uTime*.6+s.y*20.+h*.8)*.2*t; a=smoothstep(0.,.08,t)*pow(1.-t,1.4); float z=mix(${O.size[0].toFixed(3)},${O.size[1].toFixed(3)},pow(t,.8)); vec4 v=viewMatrix*vec4(p,1.); float c=cos(s.w*6.+t),n=sin(s.w*6.+t); v.xy+=mat2(c,n,-n,c)*position.xy*z; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 col,lit; uniform float k; varying vec2 u; varying float a; void main(){ float m=texture2D(map,u).a; ${O.glow ? 'm=smoothstep(.5,1.,m);' : ''} gl_FragColor=vec4(col*lit,m*a*k*${O.alpha.toFixed(2)}); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
}
export function flames(scene, at) {
  const g = new THREE.Group(), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uN: U.uN, k: { value: 0 } }, vertexShader: 'varying vec2 u; varying float s; void main(){ u=uv; vec4 c=modelMatrix*vec4(0.,position.y,0.,1.); s=modelMatrix[3].x*7.+modelMatrix[3].z*3.; vec4 v=viewMatrix*c; v.x+=position.x; gl_Position=projectionMatrix*v; }',
    fragmentShader: GLSL_NOISE + 'varying vec2 u; varying float s; uniform float uTime,k; void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float n=fbm(vec2(p.x*2.2+s,p.y*2.2-uTime*1.9)); p.x+=(n-.5)*.9*p.y; float w=(1.-p.y)*.75*smoothstep(-.02,.16,p.y); float f=smoothstep(w,w*.15,abs(p.x))*smoothstep(.12,.75,n+.55-p.y*.75); vec3 c=mix(vec3(1.4,.22,.02),vec3(3.2,1.7,.5),smoothstep(.35,1.,f*(1.25-p.y))); gl_FragColor=vec4(c*f*k,1.); }' });
  for (const [x, z, w, h] of [[0, 0, .8, 1.05], [.16, .1, .5, .7], [-.15, -.08, .5, .75]]) { const q = new THREE.PlaneGeometry(w, h); q.translate(0, h / 2, 0); const e = new THREE.Mesh(q, m); e.position.set(at.x + x, at.y - .02, at.z + z); e.renderOrder = 4; e.frustumCulled = false; g.add(e); } g.visible = false; scene.add(g); return { g, m };
}
export function rain(scene) {
  const n = 9000, a = new Float32Array(n * 2 * 4), r = rng(5); for (let i = 0; i < n; i++) { const s = [r(), r(), r()]; a.set([...s, 0, ...s, 1], i * 8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('s', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `attribute vec4 s; uniform vec3 uEye,uH0,uH1; uniform vec4 uVan; uniform float uTime,uRain; uniform sampler2D uF1; varying float a; void main(){ vec3 B=vec3(26.,16.,26.); vec3 p=s.xyz*B; p.y-=uTime*(9.+s.x*2.); p.x+=uTime*.7; p=mod(p-uEye,B)-B*.5+uEye; vec3 q=p; p.y+=s.w*(.32+.2*s.y); p.x-=s.w*.03; float hid=step(uH0.x-2.4,q.x)*step(q.x,uH1.x+.4)*step(uH0.z-.5,q.z)*step(q.z,uH1.z+.5)*step(q.y,uH1.y+.2); { vec2 k=q.xz-uVan.xy; vec2 m=abs(vec2(k.x*uVan.z-k.y*uVan.w,k.x*uVan.w+k.y*uVan.z)); hid=max(hid,step(m.x,2.75)*step(m.y,1.15)); } float c=texture2D(uF1,q.xz/${LAND * 2}.+.5).x; a=(1.-hid)*step(fract(s.x*91.7),uRain*(1.-c*.45))*smoothstep(.4,2.,distance(p,uEye))*(1.-s.w*.8); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'uniform vec3 uHor,uZen; varying float a; void main(){ if(a<.01) discard; gl_FragColor=vec4((uHor+uZen)*.75+.01,a*.38); }' });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 6; l.visible = false; scene.add(l); return l;
}
/** seeds, midges and dust that catch the light */
export function motes(scene) {
  const n = 700, a = new Float32Array(n * 3), r = rng(15); for (let i = 0; i < n * 3; i++) a[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'uniform vec3 uEye; uniform float uTime; varying float a; varying vec3 w; void main(){ vec3 B=vec3(18.,7.,18.); vec3 p=position*B+vec3(uTime*.11,sin(uTime*.3+position.x*40.)*.3-uTime*.03,sin(uTime*.23+position.z*50.)*.4); p=mod(p-uEye,B)-B*.5+uEye; w=p; vec4 v=viewMatrix*vec4(p,1.); a=smoothstep(.4,1.5,-v.z)*(1.-smoothstep(6.,9.,-v.z)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(9./-v.z,1.,4.); }', fragmentShader: 'uniform vec3 uSunC,uSunDir,uEye; uniform float uRain; varying float a; varying vec3 w; void main(){ float s=pow(max(dot(normalize(w-uEye),uSunDir),0.),4.); vec2 q=gl_PointCoord-.5; gl_FragColor=vec4(uSunC*(.012+s*.09)*a*(1.-uRain)*smoothstep(.5,.1,length(q)),1.); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; scene.add(p); return p;
}

export class Birds {
  constructor(scene) {   // a loose string of crows, and an eagle turning over the creek
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .32, 0, 0, -.3, .5, 0, .02, 0, 0, .32, -.5, 0, .02, 0, 0, -.3, .5, 0, .12, .5, 0, -.12, 1, 0, -.08, -.5, 0, .12, -1, 0, -.08, -.5, 0, -.12, 0, .05, .5, .07, 0, -.1, -.07, 0, -.1, 0, 0, -.2, .12, 0, -.52, -.12, 0, -.52], 3)); g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array([]), 4));
    const n = 12, I = new THREE.InstancedBufferGeometry(); I.setAttribute('position', g.attributes.position); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); I.setAttribute('a', this.a); I.setAttribute('b', this.b); this.n = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'attribute vec4 a,b; varying vec3 w; varying float e; void main(){ vec3 p=position; float x=abs(p.x); p.y+=x*b.y*(x>.5?1.25:1.); p.x*=1.-abs(b.y)*.2; float c=cos(b.z),s=sin(b.z); p.xy=mat2(c,s,-s,c)*p.xy; c=cos(b.x); s=sin(b.x); p=vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x)*a.w+a.xyz; e=b.w; if(b.w>.5&&position.z>.3) e=2.; w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: GLSL_SKY + 'varying vec3 w; varying float e; void main(){ vec3 c=(uHor+uZen)*(e>1.5?.5:.035); gl_FragColor=vec4(applyFog(c,w,1.),1.); }' });
    this.mesh = new THREE.Mesh(I, m); this.mesh.frustumCulled = false; scene.add(this.mesh); this.r = rng(9); this.off = Array.from({ length: n }, () => [this.r() * 26 - 13, this.r() * 7, this.r() * 22 - 11, this.r() * 6, .8 + this.r() * .4]);
  }
  update(t, eye, day) {
    this.mesh.visible = day > .05; if (!this.mesh.visible) return; const A = this.a.array, B = this.b.array;
    for (let i = 0; i < this.n; i++) { const o = this.off[i]; if (i === 0) { const k = t * .16, R = 46; A.set([20 + Math.cos(k) * R, 52 + Math.sin(k * .7) * 6, 112 + Math.sin(k) * R, 2.1], 0); const fl = Math.sin(t * .31) > .8 ? Math.sin(t * 7) * .5 : .1 + Math.sin(t * .9) * .03; B.set([Math.atan2(-Math.sin(k), Math.cos(k)), fl, -.28, 1], 0); continue; }
      const c = ((t * 7.5) % 620) - 310, x = c + o[0] + Math.sin(t * .4 + o[3]) * 2, z = -30 + c * .35 + o[2], y = 58 + o[1] + Math.sin(t * .5 + o[3]) * 1.5; A.set([x, y, z, .95], i * 4); B.set([Math.atan2(1, .35), Math.sin(t * 8 * o[4] + o[3]) * .62 * smooth(-.4, .2, Math.sin(t * .35 + o[3])) + .08, Math.sin(t * .6 + o[3]) * .15, 0], i * 4); }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

// --- black-tailed deer: a body swept along a spine, with legs that swing
function sweptTube(sections, sides = 14) {   // sections: [x, y, half-height, half-width]
  const P = [], I = []; sections.forEach(([x, y, h, w], i) => { const a = sections[Math.max(0, i - 1)], b = sections[Math.min(sections.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let k = 0; k <= sides; k++) { const t = k / sides * 6.2832, s = Math.sin(t), c = Math.cos(t); P.push(x + nx * s * h, y + ny * s * h, c * w * (s < 0 ? 1 - .25 * s * s : 1)); } }); for (let i = 0; i < sections.length - 1; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export class Deer {
  constructor(scene, x, z, turn, buck) {
    const m = Deer.mat ||= patch(new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 1, envMapIntensity: .2 }), { vertPars: 'varying vec3 vO,vNo;', vert: 'vO=position; vNo=normal;', fragPars: 'varying vec3 vO,vNo;', frag: 'diffuseColor.rgb*=.8+.4*vnoise(vO.xy*40.+vO.z*30.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.36,.28),smoothstep(-.55,-.95,vNo.y)*.8);' }), dk = Deer.dk ||= patch(new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: .5 })), lt = Deer.lt ||= patch(new THREE.MeshStandardMaterial({ color: 0xcfc2ac, roughness: 1 })), bone = Deer.bn ||= patch(new THREE.MeshStandardMaterial({ color: 0x8a7354, roughness: .8 }));
    const g = this.g = new THREE.Group(); g.rotation.order = 'YZX'; const add = (geo, mat, p) => { const q = new THREE.Mesh(geo, mat); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; };
    add(sweptTube([[-.62, .86, .01, .01], [-.6, .87, .09, .07], [-.52, .87, .17, .13], [-.36, .87, .2, .155], [-.12, .85, .2, .165], [.12, .84, .205, .165], [.32, .85, .205, .15], [.46, .88, .16, .115], [.56, .93, .1, .08], [.6, .95, .01, .01]]), m);
    this.neck = new THREE.Group(); this.neck.position.set(.46, .93, 0); g.add(this.neck);
    add(sweptTube([[-.06, -.08, .12, .1], [.05, .06, .115, .08], [.13, .2, .085, .062], [.2, .36, .07, .052], [.24, .46, .06, .05], [.26, .5, .01, .01]]), m, this.neck);
    const hd = this.head = new THREE.Group(); hd.position.set(.22, .47, 0); this.neck.add(hd); add(sweptTube([[-.09, .02, .01, .01], [-.07, .02, .06, .05], [.0, .015, .078, .062], [.08, -.01, .062, .05], [.16, -.035, .042, .034], [.225, -.05, .036, .03], [.25, -.055, .01, .01]]), m, hd); add(new THREE.SphereGeometry(.022, 8, 6), dk, hd).position.set(.245, -.045, 0);
    for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.014, 8, 6), dk, hd).position.set(.055, .035, s * .053); const e = add(new THREE.SphereGeometry(1, 10, 8), m, hd); e.scale.set(.022, .085, .042); e.position.set(-.05, .12, s * .085); e.rotation.x = s * .75; const i = add(new THREE.SphereGeometry(1, 8, 6), lt, hd); i.scale.set(.012, .06, .026); i.position.set(-.036, .12, s * .087); i.rotation.x = s * .75;
      if (buck) { const pts = [[-.03, .07, .03], [-.09, .2, .11], [-.06, .34, .17], [.03, .45, .17]].map((p) => v3(p[0], p[1], p[2] * s)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, .011, 6), bone, hd); for (const [a, c] of [[[-.06, .34, .17], [-.12, .47, .15]], [[-.08, .19, .105], [-.01, .27, .1]]]) add(new THREE.TubeGeometry(new THREE.LineCurve3(v3(a[0], a[1], a[2] * s), v3(c[0], c[1], c[2] * s)), 2, .008, 5), bone, hd); } }
    const tail = add(new THREE.SphereGeometry(1, 8, 8), dk); tail.scale.set(.035, .1, .04); tail.position.set(-.63, .82, 0); tail.rotation.z = -.2; this.tail = tail;
    this.legs = [[.36, .1, 1], [.36, -.1, 1], [-.43, .095, 0], [-.43, -.095, 0]].map(([lx, lz, front]) => { const l = new THREE.Group(); l.position.set(lx, .82, lz); g.add(l); add(sweptTube(front ? [[0, .06, .01, .01], [0, .03, .08, .05], [0, -.12, .06, .042], [.005, -.3, .036, .028], [.01, -.38, .032, .027]].map(([a, y, h, w]) => [a, y, h, w]) : [[0, .08, .01, .01], [-.01, .03, .13, .06], [.0, -.12, .095, .052], [-.05, -.27, .046, .032], [-.09, -.37, .034, .027]], 10), m, l); const k = new THREE.Group(); k.position.set(front ? .01 : -.09, -.37, 0); l.add(k); add(sweptTube([[0, .03, .03, .026], [front ? 0 : .015, -.12, .021, .018], [front ? .005 : .04, -.36, .02, .018], [front ? .015 : .05, -.39, .026, .021]], 8), m, k); const h = add(new THREE.CylinderGeometry(.018, .03, .06, 8), dk, k); h.position.set(front ? .02 : .055, -.42, 0); return { l, k, front }; });
    this.x = x; this.z = z; this.home = [x, z]; this.turn = turn; this.state = 'graze'; this.t = Math.random() * 9; this.v = 0; this.size = buck ? 1.06 : .96; g.scale.setScalar(this.size); scene.add(g); this.gait = 0; this.nd = 1;
  }
  update(dt, t, eye) {
    this.t += dt; const dx = this.x - eye.x, dz = this.z - eye.z, d = Math.hypot(dx, dz), g = this.g;
    if (this.state !== 'flee' && d < 13) { this.state = 'flee'; this.ran = 0; this.turn = Math.atan2(-dz, dx); this.fled = true; }
    if (this.state === 'graze' && d < 26) this.state = 'watch'; else if (this.state === 'watch' && d > 31) this.state = 'graze';
    let want = 0, nd = this.state === 'graze' ? (Math.sin(this.t * .23) > -.35 ? 1 : 0) : 0;
    if (this.state === 'flee') { want = 7.5; this.ran += dt; const cx = this.x + Math.cos(this.turn) * 6, cz = this.z - Math.sin(this.turn) * 6; if (sample(F.pool, cx, cz) > -2 || sample(F.lot, cx, cz) < 6) this.turn += dt * 2.4; if (this.ran > 7 && d > 45) { this.state = 'graze'; } if (d > 95 || sample(F.lot, this.x, this.z) < 1) { [this.x, this.z] = this.home; this.state = 'graze'; if (Math.hypot(this.x - eye.x, this.z - eye.z) < 60) { this.x = 150; this.z = 120; } } }
    else if (this.state === 'graze' && Math.sin(this.t * .11 + 2) > .8) { want = .5; this.turn += dt * .12 * Math.sin(this.t * .3); }
    this.v += (want - this.v) * Math.min(1, dt * 3); if (this.state !== 'flee' && Math.hypot(this.x - this.home[0], this.z - this.home[1]) > 12 && want) this.turn += dt * .8; this.x += Math.cos(this.turn) * this.v * dt; this.z -= Math.sin(this.turn) * this.v * dt; this.nd += (nd - this.nd) * Math.min(1, dt * 1.6);
    const run = smooth(1.5, 5, this.v); this.gait += dt * mix(this.v * 3.4, 9.5, run); const p = this.gait, y = height(this.x, this.z), bob = run * Math.max(0, Math.sin(p)) * .55;
    g.position.set(this.x, y + bob, this.z); g.rotation.set(0, this.turn, run * Math.cos(p) * .16); this.neck.rotation.z = -this.nd * 1.95 - run * .15; this.head.rotation.z = this.nd * .55 - .25 + (this.state === 'watch' ? .1 : 0); this.head.rotation.y = this.state === 'watch' ? clamp(Math.atan2(Math.sin(Math.atan2(dz, -dx) - this.turn), Math.cos(Math.atan2(dz, -dx) - this.turn)), -1.1, 1.1) : 0; if (this.nd > .8) this.head.rotation.z += Math.sin(this.t * 6) * .05;
    this.tail.rotation.z = run > .3 ? -2.2 : -.2 + (Math.sin(this.t * 1.7) > .93 ? Math.sin(this.t * 40) * .3 : 0);
    this.legs.forEach((l, i) => { const ph = i === 0 || i === 3 ? 0 : Math.PI, w = Math.sin(p + ph) * .38 * smooth(.05, .5, this.v) * (1 - run), s = run * (l.front ? Math.cos(p) * .8 : -Math.cos(p) * .8); l.l.rotation.z = w + s; l.k.rotation.z = -Math.max(0, Math.cos(p + ph)) * .5 * smooth(.05, .5, this.v) * (1 - run) - run * Math.max(0, Math.sin(p)) * (l.front ? 1.3 : .8); });
  }
}
