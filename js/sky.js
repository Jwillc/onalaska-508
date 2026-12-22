// Sun, moon, sky, clouds, Mount St. Helens on the skyline, and how all of them change through the day.
import * as THREE from 'three';
import { LITE, U, v3, clamp, mix, smooth, fbm2, GLSL_NOISE, GLSL_SKY } from './core.js';
import { HELENS } from './terrain.js';

const LAT = 46.606 * Math.PI / 180, DEC = 22.5 * Math.PI / 180;      // Onalaska, Washington, in the second half of June
export function sunAt(h) { const H = (h - 13.2) * Math.PI / 12, up = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H), e = -Math.cos(DEC) * Math.sin(H), n = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H); return v3(e, up, -n).normalize(); }
// height of the sun in degrees: sun colour, strength, top of sky, horizon, soft light, exposure
const KEYS = [
  [-14, [1, .4, .2], 0, [.0055, .0095, .025], [.016, .025, .047], [.027, .040, .076], 2.7],
  [-6, [1, .4, .2], 0, [.045, .072, .17], [.30, .20, .21], [.10, .115, .19], 1.75],
  [-1, [1, .36, .12], .6, [.13, .19, .38], [.90, .46, .26], [.32, .31, .42], 1.2],
  [4, [1, .50, .20], 5, [.17, .29, .56], [1.0, .68, .42], [.52, .52, .62], 1.0],
  [12, [1, .72, .43], 9, [.16, .33, .69], [.92, .82, .70], [.66, .73, .88], .92],
  [28, [1, .88, .70], 11, [.14, .33, .74], [.68, .82, .97], [.72, .86, 1.05], .86],
  [50, [1, .95, .85], 12, [.12, .31, .74], [.60, .79, 1.0], [.74, .9, 1.1], .84],
  [60, [1, .97, .90], 12.6, [.085, .27, .74], [.50, .72, 1.0], [.66, .82, 1.04], .76]];
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : mix(a, b, t));

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.hour = 17.4; this.rain = 0; this.mist = 0; this.S = {}; this.envKey = '';
    this.uni = { ...U, uMoon: { value: v3(0, 1, 0) }, uStars: { value: 0 }, uCover: { value: 0 }, uDisk: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: GLSL_SKY + GLSL_NOISE + /* glsl */`
        varying vec3 d; uniform float uTime,uStars,uCover,uDisk; uniform vec3 uMoon;
        void main(){
          vec3 v=normalize(d); vec3 c=skyBase(v); float sd=dot(v,uSunDir);
          if(v.y>0.){
            vec2 q=v.xz/(v.y+.13); vec2 w=vec2(uTime*.004,uTime*.0015);
            float n=fbm(q*.9+w)*.65+fbm(q*vec2(2.6,3.4)+w*2.)*.35; float cl=smoothstep(mix(.60,.18,uCover),mix(.74,.5,uCover),n)*smoothstep(.0,.16,v.y);
            float thin=fbm(q*vec2(.7,2.6)+w*.5+20.); cl=max(cl,smoothstep(.5,.85,thin)*mix(.12,.45,uCover)*smoothstep(.02,.25,v.y));
            float n2=fbm((q+uSunDir.xz*.12)*.9+w)*.65+fbm((q+uSunDir.xz*.12)*vec2(2.6,3.4)+w*2.)*.35;
            float lit=clamp(.6+(n-n2)*3.5,0.,1.2);
            vec3 cc=mix(uHor*.62+uZen*.5,uHor*.55+uSunC*.075*(1.+2.*pow(max(sd,0.),6.)),lit); cc=mix(cc,uHor*mix(.62,1.,lit),uCover);
            float stars=0.; if(uStars>.01){ vec3 sv=v*170.; vec3 id=floor(sv); float h=hash12(id.xy+id.z*17.3); if(h>.978){ vec3 o=fract(sv)-.5; stars=smoothstep(.42,.0,length(o))*(.12+pow((h-.978)/.022,5.)*1.3)*(.75+.25*sin(uTime*3.+h*900.)); } float mw=pow(max(0.,1.-abs(dot(v,normalize(vec3(.5,.35,-.75))))*2.6),2.); stars+=mw*.018*(.4+fbm(v.xz*5.+v.y*3.)); c+=vec3(.85,.92,1.)*stars*uStars*(1.-uCover); }
            float md=dot(v,uMoon); vec2 mp=vec2(dot(v,normalize(cross(uMoon,vec3(0,1,0)))),v.y-uMoon.y)*62.; float disk=smoothstep(.99988,.99992,md); c+=(vec3(.95,.93,.85)*disk*(.55+.45*vnoise(mp*3.+4.))*1.3+vec3(.3,.4,.6)*pow(max(md,0.),900.)*.35)*uStars*(1.-uCover);
            c=mix(c,cc,cl*.88);
          }
          float vis=1.-uCover; c+=uSunC*uDisk*vis*(smoothstep(.99990,.99996,sd)*18.+pow(max(sd,0.),1400.)*1.2);
          gl_FragColor=vec4(c,1.);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; const sb = LITE ? 42 : 62; s.mapSize.setScalar(LITE ? 2048 : 4096); s.camera.left = s.camera.bottom = -sb; s.camera.right = s.camera.top = sb; s.camera.near = 1; s.camera.far = 320; s.bias = -.0004; s.normalBias = .04; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x443322, 1); scene.add(this.hemi);
    this.mountain(scene);
    // small scene for reflections: the sky over a dark ring of trees
    this.env = new THREE.Scene(); const d2 = new THREE.Mesh(this.dome.geometry, mat.clone()); d2.material.uniforms = { ...this.uni, uDisk: { value: 0 } }; this.env.add(d2);
    const P = [], I = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * 6.2832, open = 1, h = (4.5 + (i % 2) * 3 + 3 * Math.sin(i * 1.7)) * open; P.push(Math.cos(a) * 12, -30, Math.sin(a) * 12, Math.cos(a) * 12, h, Math.sin(a) * 12); if (i) { const o = i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c140c, side: THREE.DoubleSide })); this.env.add(this.ring);
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  /** the real mountain from survey heights, drawn at a third of its size and distance so it lands in the right place on the skyline */
  mountain(scene) {
    const K = .33, n = HELENS.n, P = [], I = [], D = [], st = 2 * HELENS.half / (n - 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = HELENS.x - HELENS.half + i * st, z = HELENS.z - HELENS.half + j * st, y = HELENS.y[j * n + i]; P.push(x * K, (y - (x * x + z * z) / (2 * 7.3e6)) * K, z * K); D.push(y + 244); if (i && j) { const o = j * n + i; I.push(o - n - 1, o - 1, o - n, o - n, o - 1, o); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('alt', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uHemi: { value: v3() }, uHaze: { value: .5 } }, side: THREE.DoubleSide,
      vertexShader: 'attribute float alt; varying vec3 w,n; varying float h; void main(){ w=position; n=normal; h=alt; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: GLSL_SKY + GLSL_NOISE + `varying vec3 w,n; varying float h; uniform vec3 uHemi; uniform float uHaze;
        void main(){ vec3 N=normalize(n); if(N.y<0.) N=-N; float k=fbm(w.xz*.008)+.5*fbm(w.xz*.03);
          float snow=smoothstep(1500.,2050.,h+(k-.75)*900.); vec3 c=mix(mix(vec3(.03,.05,.03),vec3(.16,.14,.13),smoothstep(1000.,1500.,h+(k-.7)*300.)),vec3(.86,.89,.94),snow);
          vec3 col=c*(uSunC*max(dot(N,uSunDir),0.)*.3+uHemi*(.55+.45*N.y)*.62); vec3 d=normalize(w-uEye);
          float a=mix(clamp(uHaze,0.,1.),1.,1.-smoothstep(.017,.0245,d.y)); gl_FragColor=vec4(mix(col,skyBase(vec3(d.x,max(d.y,.01),d.z)),a),1.); }` });
    this.mt = new THREE.Mesh(g, m); this.mt.frustumCulled = false; scene.add(this.mt);
  }
  /** set everything from the clock and the weather */
  apply(eye) {
    const s = sunAt(this.hour), el = Math.asin(s.y) * 180 / Math.PI; let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((el - a[0]) / (b[0] - a[0])), K = a.map((v, j) => lerp(v, b[j], t)), r = this.rain;
    let [, sc, si, zen, hor, amb, ex] = K; const lum = (c) => (c[0] * .3 + c[1] * .59 + c[2] * .11);
    const gz = lum(zen) * 1.15 + lum(hor) * .22, gh = lum(hor) * .62; zen = lerp(zen, [gz * .95, gz, gz * 1.06], r); hor = lerp(hor, [gh * .96, gh, gh * 1.05], r); const ga = lum(amb) * .95; amb = lerp(amb, [ga * .96, ga, ga * 1.07], r); si *= 1 - .95 * r;
    U.uZen.value.set(...zen); U.uHor.value.set(...hor); U.uSunDir.value.copy(s); U.uSunC.value.set(...sc).multiplyScalar(Math.max(si, el > -8 ? .8 * smooth(-8, -1, el) * (1 - r) : 0));
    const night = smooth(-3, -9, el), moon = v3(.52, .62, .58).applyAxisAngle(v3(0, 1, 0), (((this.hour + 12) % 24) - 12) * .1).normalize();
    this.uni.uMoon.value.copy(moon); this.uni.uStars.value = night; this.uni.uCover.value = r; U.uCloud.value = mix(.5, .1, r) * smooth(5, 14, el);
    const useMoon = el < -3.4, key = useMoon ? moon : s; U.uKeyDir.value.copy(key); this.sun.color.setRGB(...(useMoon ? [.5, .66, 1] : sc)); this.sun.intensity = useMoon ? .62 * night * (1 - .85 * r) : si * smooth(-1.5, 1, el);
    U.uGlow.value = 1; U.uMist.value = this.mist;
    this.keyC = this.sun.color.clone().multiplyScalar(this.sun.intensity);
    this.hemi.color.setRGB(...amb); this.hemi.groundColor.setRGB(amb[0] * .30, amb[1] * .27, amb[2] * .2); this.hemi.intensity = 3.3; this.exposure = 1.16 * ex * mix(1, 1.18, r * (1 - night));
    // mist gathers low in the morning
    const morning = smooth(4.6, 5.4, this.hour) * (1 - smooth(6.6, 8.6, this.hour)); this.mist = Math.max(morning, .03 * night);
    U.uFog.value.set(mix(mix(.00030, .0095, this.mist), .0060, r), mix(mix(34, 7, this.mist), 60, r), 6); U.uSunC.value.multiplyScalar(1);
    this.mt.material.uniforms.uHemi.value.set(...amb); this.mt.material.uniforms.uHaze.value = clamp(mix(.62, .9, this.mist)) + r * 2.2;
    this.el = el; this.night = night; this.dark = smooth(4, -4, el);
    // phones redraw the shadows only when they have something new to show: a few steps walked, or the sun has moved
    if (LITE) { if (!this.sAt || this.sAt.distanceTo(eye) > 5 || this.sKey.dot(key) < .99999) { this.sAt = eye.clone(); this.sKey = key.clone(); this.stale = true; } eye = this.sAt; }
    // shadow box follows the player in whole texels so edges do not crawl
    const S = this.sun.shadow.camera, tx = (S.right - S.left) / this.sun.shadow.mapSize.x, L = key.clone(), rt = v3().crossVectors(v3(0, 1, 0), L).normalize(), up = v3().crossVectors(L, rt), c = eye.clone(), u = Math.round(c.dot(rt) / tx) * tx, w = Math.round(c.dot(up) / tx) * tx, q = c.dot(L);
    c.set(0, 0, 0).addScaledVector(rt, u).addScaledVector(up, w).addScaledVector(L, q); this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(L, 160); this.sun.target.updateMatrixWorld();
    const ek = Math.round(this.hour * (LITE ? 1 : 8)) + '|' + Math.round(r * 6);
    if (ek !== this.envKey && performance.now() - (this.envT || -1e9) > 350) { this.envKey = ek; this.envT = performance.now(); this.ring.material.color.setRGB(amb[0] * .03, amb[1] * .045, amb[2] * .03); const old = this.rt; this.rt = this.pm.fromScene(this.env, 0, .1, 200); this.scene.environment = this.rt.texture; if (old) old.dispose(); }
  }
}
