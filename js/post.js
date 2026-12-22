// The picture's last steps: contact shade, light shafts through the trees, bloom, film colour.
import * as THREE from 'three';
import { LITE, U, GLSL_NOISE, GLSL_SKY } from './core.js';

const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const AO = LITE ? 7 : 12, SMALL = LITE ? 2 : 1, LEVELS = LITE ? 4 : 6;
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q);
    const hf = { type: THREE.HalfFloatType, depthBuffer: false }, rt = (o) => new THREE.WebGLRenderTarget(4, 4, { ...hf, ...o });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.half = rt(); this.blur = rt(); this.bl = Array.from({ length: LEVELS }, () => rt()); this.up = Array.from({ length: LEVELS - 1 }, () => rt());
    const T = () => ({ value: null }), M = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
    this.gi = M({ ...U, tD: T(), tS: T(), iP: { value: new THREE.Matrix4() }, iV: { value: new THREE.Matrix4() }, sM: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() }, key: { value: new THREE.Vector3() }, dens: { value: 1 }, sOn: { value: 1 } }, `#include <packing>
      ${GLSL_NOISE}
      varying vec2 u; uniform sampler2D tD,tS; uniform mat4 iP,iV,sM,P; uniform vec2 res; uniform vec3 key,uEye,uKeyDir,uFog; uniform float dens,sOn,uTime;
      vec3 vp(vec2 c){ vec4 p=iP*vec4(c*2.-1.,texture2D(tD,c).x*2.-1.,1.); return p.xyz/p.w; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){
        float dz=texture2D(tD,u).x; vec3 p=vp(u); vec2 px=1./res; float n=ign(gl_FragCoord.xy), ao=1.;
        if(dz<1.&&-p.z<60.){
          vec3 l=vp(u-vec2(px.x,0.)),r=vp(u+vec2(px.x,0.)),b=vp(u-vec2(0.,px.y)),t=vp(u+vec2(0.,px.y));
          vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p; vec3 N=normalize(cross(dx,dy));
          float R=.55, o=0.; float sc=R*P[1][1]*.5/max(-p.z,.3); sc=min(sc,.22);
          for(int i=0;i<${AO};i++){ float a=(float(i)+n)*2.39996, d=sqrt((float(i)+.5)/${AO}.); vec2 q=u+vec2(cos(a)*res.y/res.x,sin(a))*d*sc; vec3 v=vp(q)-p; float vv=dot(v,v); o+=max(dot(v,N)-.02-.004*-p.z,0.)/(vv+.03)*max(0.,1.-vv/(R*R*1.8)); }
          ao=clamp(1.-o*${(2.04 / AO).toFixed(3)},0.,1.); ao=mix(ao,1.,smoothstep(30.,60.,-p.z));
        }
        vec3 wp=(iV*vec4(p,1.)).xyz; vec3 dir=wp-uEye; float L=length(dir); dir/=L; float far=min(L,58.); float s=0.; const int K=${LITE ? 13 : 26};
        if(sOn>.5) for(int i=0;i<K;i++){ float t=(float(i)+n)/float(K); t*=t; float d=t*far; vec3 q=uEye+dir*d; vec4 c=sM*vec4(q,1.); vec3 e=c.xyz/c.w; float w=2.*sqrt(max(t,.0004))*far/float(K); float lit=1.; if(all(greaterThan(e.xy,vec2(0.)))&&all(lessThan(e.xy,vec2(1.)))) lit=step(e.z-.0015,unpackRGBAToDepth(texture2D(tS,e.xy))); s+=lit*w*exp(-max(q.y-uFog.z,0.)/max(uFog.y,14.))*(.7+.6*vnoise(q.xz*.5+q.y*.6+uTime*.12)); }
        float mu=dot(dir,uKeyDir); float g=.62; float ph=.10+.9*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.18;
        gl_FragColor=vec4(key*s*dens*ph,ao);
      }`);
    this.bi = M({ t: T(), tD: T(), px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(.1, 20000) } }, `varying vec2 u; uniform sampler2D t,tD; uniform vec2 px,nf; float z(vec2 c){ float d=texture2D(tD,c).x; return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); }
      void main(){ float c=z(u); vec4 s=vec4(0.); float w=0.; for(int j=-2;j<2;j++) for(int i=-2;i<2;i++){ vec2 q=u+(vec2(float(i),float(j))+.5)*px; float k=exp(-abs(z(q)-c)/(c*.06+.05)); s+=texture2D(t,q)*k; w+=k; } gl_FragColor=s/max(w,1e-4); }`);
    this.dn = M({ t: T(), px: { value: new THREE.Vector2() }, first: { value: 0 } }, 'varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=min(texture2D(t,u+o*px).rgb,vec3(40.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l)/(1.+l*.05); } return c; } void main(){ gl_FragColor=vec4((s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))/8.,1.); }');
    this.us = M({ t: T(), b: T(), px: { value: new THREE.Vector2() } }, 'varying vec2 u; uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++) c+=texture2D(t,u+vec2(float(i),float(j))*px).rgb*(i==0?2.:1.)*(j==0?2.:1.); gl_FragColor=vec4(c/16.+texture2D(b,u).rgb,1.); }');
    this.fin = M({ t: T(), g: T(), b: T(), ex: { value: 1 }, time: U.uTime, fade: { value: 1 }, night: { value: 0 } }, `varying vec2 u; uniform sampler2D t,g,b; uniform float ex,time,fade,night;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,c=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/c),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec4 q=texture2D(g,u); vec3 c=texture2D(t,u).rgb*mix(.18,1.,q.a)+q.rgb; c=max(c,vec3(0.)); c+=texture2D(b,u).rgb*.05;
        float l=dot(c,vec3(.25,.6,.15)); c=mix(c,vec3(l)*vec3(.75,.92,1.35),night*.45*(1.-smoothstep(.02,.2,l))*(1.-smoothstep(.05,.45,(c.r-c.b)/(l+.0005))));
        c=aces(c*ex*1.35); l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,1.2); c=mix(c,c*c*(3.-2.*c),.34); vec2 v=u-.5; c*=1.-dot(v,v)*.55;
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(u*917.+fract(time))-.5)*.018; gl_FragColor=vec4(c*fade,1.); }`);
  }
  size(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main.setSize(w, h); const a = Math.round(w / (SMALL + 1)), b = Math.round(h / (SMALL + 1)); this.half.setSize(a, b); this.blur.setSize(a, b); this.bl.forEach((t, i) => t.setSize(Math.max(2, w >> (i + SMALL)), Math.max(2, h >> (i + SMALL)))); this.up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + SMALL)), Math.max(2, h >> (i + SMALL))));
  }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.cam); }
  render(scene, cam, sky, fade) {
    const r = this.r; r.setRenderTarget(this.main); r.render(scene, cam);
    const g = this.gi.uniforms, sh = sky.sun.shadow; g.tD.value = this.main.depthTexture; g.tS.value = sh.map ? sh.map.texture : null; g.sOn.value = sh.map ? 1 : 0; g.iP.value.copy(cam.projectionMatrixInverse); g.iV.value.copy(cam.matrixWorld); g.P.value.copy(cam.projectionMatrix); g.sM.value.copy(sh.matrix); g.res.value.set(this.half.width, this.half.height); g.key.value.set(sky.keyC.r, sky.keyC.g, sky.keyC.b); g.dens.value = .0011 * (this.air ?? 1) + sky.mist * .0036 + sky.rain * .0005;
    this.pass(this.gi, this.half); const bi = this.bi.uniforms; bi.t.value = this.half.texture; bi.tD.value = this.main.depthTexture; bi.px.value.set(1 / this.half.width, 1 / this.half.height); bi.nf.value.set(cam.near, cam.far); this.pass(this.bi, this.blur);
    let src = this.main; this.bl.forEach((t, i) => { const d = this.dn.uniforms; d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.first.value = i ? 0 : 1; this.pass(this.dn, t); src = t; });
    for (let i = LEVELS - 2; i >= 0; i--) { const q = this.us.uniforms; q.t.value = src.texture; q.b.value = this.bl[i].texture; q.px.value.set(1 / src.width, 1 / src.height); this.pass(this.us, this.up[i]); src = this.up[i]; }
    const f = this.fin.uniforms; f.t.value = this.main.texture; f.g.value = this.blur.texture; f.b.value = this.up[0].texture; f.ex.value = sky.exposure; f.fade.value = fade; f.night.value = sky.night; this.pass(this.fin, null);
  }
}
