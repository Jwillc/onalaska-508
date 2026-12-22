// Shared uniforms, shader patches and small maths used by every other file.
import * as THREE from 'three';

export const v2 = (x, y) => new THREE.Vector2(x, y), v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function hash2(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(hash2(xi, yi), hash2(xi + 1, yi), u), mix(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
export function fbm2(x, y, o = 4) { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); n += a; a *= .5; const t = x * 1.6 - y * 1.2 + 7.1; y = x * 1.2 + y * 1.6 + 3.7; x = t; } return s / n; }

/** phones get a lighter build of the same place: ?lite and ?full force it either way */
export const LITE = (() => { const q = new URLSearchParams(location.search); return q.has('lite') || (!q.has('full') && matchMedia('(pointer: coarse)').matches); })();
export const LAND = 240;   // half width of the detailed ground, in metres

/** the same random numbers the noise works out for itself, stored in a small picture: far cheaper for a phone to look up */
const noiseTile = () => {
  const n = 256, d = new Uint8Array(n * n), f = (v) => v - Math.floor(v);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = f(x * .1031), b = f(y * .1031), c = a; const k = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += k; b += k; c += k; d[y * n + x] = f((a + b) * c) * 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
};
export const U = {
  uN: { value: LITE ? noiseTile() : null },
  uTime: { value: 0 }, uWind: { value: .5 }, uWet: { value: 0 }, uRain: { value: 0 }, uCloud: { value: .5 },
  uSunDir: { value: v3(0, 1, 0) }, uSunC: { value: v3(1, 1, 1) }, uZen: { value: v3() }, uHor: { value: v3() }, uGlow: { value: 1 }, uMist: { value: 0 },
  uKeyDir: { value: v3(0, 1, 0) },
  uFog: { value: v3(.0012, 30, 0) },
  uEye: { value: v3() },
  uF0: { value: null }, uF1: { value: null },
  uH0: { value: v3(1e5, 0, 0) }, uH1: { value: v3(1e5, 0, 0) },   // inside of the house
  uVan: { value: new THREE.Vector4(1e5, 0, 1, 0) },   // the van: x, z, and the cosine and sine of its turn
};

export const GLSL_NOISE = /* glsl */`${LITE ? '\nuniform sampler2D uN;' : ''}
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); ${LITE ? 'return textureLod(uN,(i+f+.5)/256.,0.).r;' : ''} return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<${LITE ? 3 : 4};i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s/${LITE ? '.875' : '.9375'}; }
`;
export const GLSL_SKY = /* glsl */`
uniform vec3 uSunDir,uSunC,uZen,uHor,uFog,uEye; uniform float uGlow,uMist;
vec3 skyBase(vec3 d){
  float h=clamp(d.y,0.,1.);
  vec3 c=mix(uHor,uZen,1.-pow(1.-h,3.2));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunC*uGlow*(pow(s,5.)*.10+pow(s,40.)*.22)*(1.-h*.6);
  return c;
}
vec3 applyFog(vec3 col, vec3 p, float k){
  vec3 d=p-uEye; float L=length(d); d/=max(L,1e-3); float l=min(L,260.+uMist*3000.);
  float a=max(uEye.y-uFog.z,-20.), b=max(d.y*l/uFog.y,-.7-3.*uMist);
  float od=uFog.x*l*exp(-a/uFog.y)*(abs(b)>.001?(1.-exp(-b))/b:1.);
  od+=L*.000075;
  float f=1.-exp(-od*k);
  return mix(col,skyBase(normalize(vec3(d.x,max(d.y,.015),d.z))),f);
}
`;
const GLSL_VERT = /* glsl */`
uniform float uTime,uWind; uniform vec3 uEye;
varying vec3 vWPos; 
#ifdef INST
attribute vec4 iA; attribute vec4 iB; varying vec4 vI;
vec3 turn(vec3 p,float a){ float s=sin(a),c=cos(a); return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x); }
#endif
#ifdef SWAY
attribute float aW;
vec3 sway(vec3 root,float y,float w){
  float ph=root.x*.07+root.z*.05;
  float g=(.55+.45*sin(uTime*.23+ph*1.7))*uWind;
  vec2 big=vec2(sin(uTime*.9+ph*5.)+.5*sin(uTime*1.7+ph*3.),cos(uTime*.8+ph*4.))*g;
  float k=y*y*SWAY;
  float f=sin(uTime*(2.3+fract(ph*7.3))+w*2.+y*1.3+ph*30.)*w*FLUTTER*(.35+g);
  return vec3(big.x*k+f*.6,f,big.y*k-f*.4);
}
#endif
`;
const GLSL_FRAG = /* glsl */`
uniform float uTime,uWet,uRain,uCloud; uniform vec3 uH0,uH1,uKeyDir; uniform sampler2D uF0,uF1;
varying vec3 vWPos;
#ifdef INST
varying vec4 vI;
#endif
float gAmb=1., gSun=1.;
vec4 land1(vec2 p){ return texture2D(uF1,p/${(LAND * 2).toFixed(1)}+.5); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void envShade(){
  vec4 l=land1(vWPos.xz);
  vec2 e=abs(vWPos.xz); float inside=1.-smoothstep(${LAND - 8}.,${LAND}.,max(e.x,e.y));
  float hab=vWPos.y-l.y;
  float c=l.x*inside;
  gAmb=mix(1.,mix(.7,1.,smoothstep(1.,24.,hab)),c);
  float dist=length(vWPos-uEye);
  vec2 q=vWPos.xz+uKeyDir.xz/max(uKeyDir.y,.22)*max(12.-hab,0.);
  float cs=land1(q).x*(1.-smoothstep(8.,26.,hab))*inside;
  gSun=mix(1.,1.-.8*cs,smoothstep(${LITE ? '27.,37.' : '44.,62.'},dist));
  gSun*=mix(1.,smoothstep(.3,.55,fbm(vWPos.xz*.004+vec2(uTime*.008,0.))),uCloud*.55);
  if(all(greaterThan(vWPos,uH0))&&all(lessThan(vWPos,uH1))){ gAmb*=.62; gSun=1.; }
}
`;
// phones: shadow edges from four looks at the shadow picture instead of sixteen
if (LITE) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', `
  vec2 tx = 1. / shadowMapSize, sf = fract( shadowCoord.xy * shadowMapSize + .5 ), su = ( floor( shadowCoord.xy * shadowMapSize + .5 ) - .5 ) * tx;
  shadow = mix( mix( texture2DCompare( shadowMap, su, shadowCoord.z ), texture2DCompare( shadowMap, su + vec2( tx.x, 0. ), shadowCoord.z ), sf.x ),
    mix( texture2DCompare( shadowMap, su + vec2( 0., tx.y ), shadowCoord.z ), texture2DCompare( shadowMap, su + tx, shadowCoord.z ), sf.x ), sf.y );`);
/** big rough surfaces skip the shiny part of the lighting on phones */
export const rough = (o) => { if (!LITE) return new THREE.MeshStandardMaterial(o); const { roughness, metalness, envMapIntensity, ...k } = o; return new THREE.MeshLambertMaterial(k); };
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;');
// the sky map is used for reflections only; soft light comes from the hemisphere light, dimmed under the trees
const LIGHTMAPS = THREE.ShaderChunk.lights_fragment_maps
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
  + '\n irradiance *= gAmb;\n#if defined( RE_IndirectSpecular )\n radiance *= gAmb;\n#endif\n';
const LAMBERT_LEAF = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'vec3 irradiance = dotNL * directLight.color;', /* glsl */`
  float raw = dot( geometryNormal, directLight.direction );
  float thru = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 ) * 1.1 + 0.28 * saturate( 0.4 - raw );
  vec3 irradiance = ( saturate( ( raw + 0.45 ) / 1.45 ) * vec3( .9 ) + thru * vec3( 1.05, 1.1, .55 ) * TRANSLUCENT ) * directLight.color;`);

/** Adds the shared sky fog, forest shade, wind and instancing to a three.js material.
 *  o: inst, sway, flutter, leaf (translucency), fade, vert, frag, rough, norm, emis, uniforms, fog */
export function patch(mat, o = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    const def = (o.inst ? '#define INST\n' : '') + (o.sway ? `#define SWAY ${o.sway.toFixed(6)}\n#define FLUTTER ${(o.flutter || 0).toFixed(4)}\n` : '') + (o.leaf ? `#define TRANSLUCENT ${o.leaf.toFixed(2)}\n` : '');
    s.vertexShader = def + s.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_VERT + (o.vertPars || ''))
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3( normal );
        #ifdef INST
        objectNormal = turn( objectNormal, iB.x );
        #endif`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3( position );
        #ifdef INST
        vI = iB; vec3 lp = transformed;
        transformed = turn( transformed * iA.w, iB.x );
        #ifdef SWAY
        transformed += sway( iA.xyz, lp.y, aW ) * iA.w;
        #endif
        transformed += iA.xyz;
        #endif
        ${o.vert || ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    let f = s.fragmentShader;
    if (o.leaf) f = f.replace('#include <lights_lambert_pars_fragment>', LAMBERT_LEAF)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    f = f.replace('#include <common>', '#include <common>\n' + GLSL_SKY + GLSL_NOISE + GLSL_FRAG + (o.fragPars || ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.map || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n envShade();\n' + (o.frag || ''))
      .replace('#include <alphatest_fragment>', (o.fade ? 'if ( ign( gl_FragCoord.xy ) > vI.z ) discard;\n' : '') + (mat.alphaTest ? /* glsl */`
        { vec2 tx = vMapUv * vec2( textureSize( map, 0 ) ); float lod = max( 0., .5 * log2( max( dot( dFdx( tx ), dFdx( tx ) ), dot( dFdy( tx ), dFdy( tx ) ) ) ) );
          float a = diffuseColor.a * ( 1. + lod * .13 );
          diffuseColor.a = clamp( ( a - alphaTest ) / max( fwidth( a ), .0001 ) + .5, 0., 1. );
          if ( diffuseColor.a < .02 ) discard; }` : '#include <alphatest_fragment>'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.norm || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emis || ''))
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <lights_fragment_maps>', LIGHTMAPS)
      .replace('#include <fog_fragment>', o.fog === 0 ? '' : `gl_FragColor.rgb = applyFog( gl_FragColor.rgb, vWPos, ${(o.fog || 1).toFixed(2)} );`);
    s.fragmentShader = def + f;
    if (o.done) o.done(s);
  };
  const key = JSON.stringify(o, (k, v) => (k === 'uniforms' ? Object.keys(v) : v)) + mat.type + (mat.alphaTest || 0);
  mat.customProgramCacheKey = () => key;
  mat.userData.o = o;
  return mat;
}
/** stone is textured from three sides at once so it never stretches */
export const TRI = {
  fragPars: 'vec3 gW3=vec3(0.,1.,0.);',
  map: '{ gW3=pow(abs(normalize(cross(dFdx(vWPos),dFdy(vWPos)))),vec3(4.)); gW3/=gW3.x+gW3.y+gW3.z; vec3 q=vWPos*TSC; diffuseColor.rgb=diffuse*(texture2D(map,q.zy).rgb*gW3.x+texture2D(map,q.xz).rgb*gW3.y+texture2D(map,q.xy).rgb*gW3.z); }',
  norm: '{ vec3 q=vWPos*TSC; vec2 a=texture2D(normalMap,q.zy).xy*2.-1., b=texture2D(normalMap,q.xz).xy*2.-1., c=texture2D(normalMap,q.xy).xy*2.-1.; vec3 d=vec3(0.,a.y,a.x)*gW3.x+vec3(b.x,0.,b.y)*gW3.y+vec3(c.xy,0.)*gW3.z; normal=normalize(normalize(vNormal)*(gl_FrontFacing?1.:-1.)+(viewMatrix*vec4(d,0.)).xyz*.9); }',
};
export const tri = (scale) => ({ fragPars: TRI.fragPars, map: TRI.map.replaceAll('TSC', scale.toFixed(2)), norm: TRI.norm.replaceAll('TSC', scale.toFixed(2)) });

/** Shadow version of a patched material: same place, same wind. */
export function shadowOf(mat) {
  const o = mat.userData.o, m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.alphaTest ? mat.map : null, alphaTest: mat.alphaTest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = (o.inst ? '#define INST\n' : '') + (o.sway ? `#define SWAY ${o.sway.toFixed(6)}\n#define FLUTTER ${(o.flutter || 0).toFixed(4)}\n` : '') + s.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_VERT)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3( position );
        #ifdef INST
        vI = iB; vec3 lp = transformed; transformed = turn( transformed * iA.w, iB.x );
        #ifdef SWAY
        transformed += sway( iA.xyz, lp.y, aW ) * iA.w;
        #endif
        transformed += iA.xyz;
        #endif
        vWPos = transformed;`);
  };
  const key = 'sh' + (o.inst ? 1 : 0) + (o.sway || 0) + (o.flutter || 0) + (mat.alphaTest || 0);
  m.customProgramCacheKey = () => key;
  return m;
}

/** A growing set of instances of one geometry: iA = x,y,z,scale; iB = turn,tint,fade,spare. */
export class Herd {
  constructor(geo, mat, max, shadow = false) {
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.max = max; this.n = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    if (shadow) { this.mesh.castShadow = true; this.mesh.customDepthMaterial = shadowOf(mat); }
  }
  clear() { this.n = 0; }
  add(x, y, z, s, turn, tint, fade = 1, w = 0) {
    if (this.n >= this.max) return; const i = this.n++ * 4, a = this.a.array, b = this.b.array;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; b[i] = turn; b[i + 1] = tint; b[i + 2] = fade; b[i + 3] = w;
  }
  addMany(src, count) { count = Math.min(count, this.max - this.n); this.a.array.set(src.a.subarray(0, count * 4), this.n * 4); this.b.array.set(src.b.subarray(0, count * 4), this.n * 4); this.n += count; }
  done() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const t of [this.a, this.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; }
  }
}

/** Collects many small shapes into one mesh per material, with texture coordinates in metres. */
export class Builder {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); this.stack = []; }
  push(...ops) { this.stack.push(this.m.clone()); for (const o of ops) this.m.multiply(o); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { return this.push(new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), v3(1, 1, 1))); }
  part(mat) { let p = this.parts.get(mat); if (!p) this.parts.set(mat, p = { p: [], n: [], u: [], c: [], i: [] }); return p; }
  geo(mat, g, tint = 1, uvScale = 1) {
    const p = this.part(mat), base = p.p.length / 3, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(this.m), a = v3();
    const c = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i).applyMatrix4(this.m); p.p.push(a.x, a.y, a.z);
      a.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); p.n.push(a.x, a.y, a.z);
      p.u.push(T ? T.getX(i) * uvScale : 0, T ? T.getY(i) * uvScale : 0); p.c.push(...c);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) p.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) p.i.push(base + i);
    return this;
  }
  /** box from corner to corner; the wood grain runs along its longest side */
  box(mat, x0, y0, z0, x1, y1, z1, tint = 1) {
    const s = [x1 - x0, y1 - y0, z1 - z0], long = s.indexOf(Math.max(...s)), p = this.part(mat), nm = new THREE.Matrix3().getNormalMatrix(this.m), q = v3();
    const c = Array.isArray(tint) ? tint : [tint, tint, tint], o = [x0, y0, z0], ju = (x0 * 7.3 + z0 * 3.1 + y0 * 5.7) % 3, jv = (x1 * 2.7 + y1 * 4.3 + z1 * 1.9) % 3;
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      let b = (ax + 1) % 3, d = (ax + 2) % 3; const base = p.p.length / 3;
      const vAxis = b === long ? b : d, uAxis = b === long ? d : b;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const w = [0, 0, 0]; w[ax] = sg > 0 ? s[ax] : 0; w[b] = i * s[b]; w[d] = j * s[d];
        q.set(o[0] + w[0], o[1] + w[1], o[2] + w[2]).applyMatrix4(this.m); p.p.push(q.x, q.y, q.z);
        q.set(0, 0, 0).setComponent(ax, sg).applyMatrix3(nm).normalize(); p.n.push(q.x, q.y, q.z);
        p.u.push(w[uAxis] + ju, w[vAxis] + jv); p.c.push(...c);
      }
      if (sg > 0) p.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else p.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    return this;
  }
  cyl(mat, x, y0, z, y1, r0, r1 = r0, tint = 1, sides = 12, open = false) {
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, sides, 1, open); this.at(x, (y0 + y1) / 2, z).geo(mat, g, tint).pop(); return this;
  }
  /** round bar between two points */
  rod(mat, a, b, r0, r1 = r0, tint = 1, sides = 8) {
    a = v3(...a); b = v3(...b); const d = b.clone().sub(a), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, sides, 1);
    this.push(new THREE.Matrix4().compose(a.add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize()), v3(1, 1, 1))).geo(mat, g, tint).pop(); return this;
  }
  build(group, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, p] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.c, 3)); g.setIndex(p.i);
      const m = new THREE.Mesh(g, mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = receive; group.add(m); out.push(m);
    }
    return out;
  }
}
