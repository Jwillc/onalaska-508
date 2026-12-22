// Game-style markers: a yellow cone bobbing over each place worth finding, and a label on the screen that points the way to it.
import * as THREE from 'three';
import { v3, clamp } from './core.js';

export class Markers {
  /** places: [name, where the tip of the cone hangs, how close counts as reached] */
  constructor(scene, places, box) {
    this.on = true; this.v = v3();
    const g = new THREE.ConeGeometry(.31, .72, 28, 1); g.rotateX(Math.PI); g.translate(0, .36, 0);
    this.m = new THREE.ShaderMaterial({ transparent: true, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec3 n; varying float h; void main(){ n=normalize(normalMatrix*normal); h=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 n; varying float h; uniform float k; void main(){ float f=abs(normalize(n).z); gl_FragColor=vec4(mix(vec3(1.5,.72,.02),vec3(1.25,.92,.10),f)*(.55+.5*h)*k,.9); }' });
    this.list = places.map(([name, at, near], i) => {
      const cone = new THREE.Mesh(g, this.m); cone.position.copy(at); cone.renderOrder = 6; scene.add(cone);
      const el = document.createElement('div'), b = document.createElement('b'), d = document.createElement('span'); el.className = 'mark'; b.textContent = name; el.append(b, d); box.append(el);
      return { name, near, at: at.clone(), cone, el, d, i, side: '', done: false };
    });
  }
  update(t, cam, exposure, touch, afoot) {
    this.m.uniforms.k.value = 1 / Math.max(.2, exposure); const w = innerWidth, h = innerHeight, top = touch ? Math.min(128, h * .34) : 76, low = Math.max(top + 60, h - (touch ? (h > 480 ? 330 : 190) : 120)), put = [], edge = { l: 0, r: 0 };
    for (const q of [...this.list].sort((a, b) => (b.side ? 1 : 0) - (a.side ? 1 : 0))) {   // labels held at the edge go first, and the others make room
      const far = q.at.distanceTo(cam.position), s = clamp(far / 16, 1, 4.5); q.cone.visible = this.on; q.cone.scale.setScalar(s); q.cone.position.set(q.at.x, q.at.y + (.16 + .16 * Math.sin(t * 2.4 + q.i)) * s, q.at.z); q.cone.rotation.y = t * 1.5;
      if (afoot && Math.hypot(q.at.x - cam.position.x, q.at.z - cam.position.z) < q.near) q.done = true;   // reached: its label has done its job
      const show = this.on && !q.done && far > 11; q.el.classList.toggle('on', show); if (!show) continue;
      const ft = Math.round(far * 3.281 / 10) * 10; if (ft !== q.ft) { q.ft = ft; q.d.textContent = ft.toLocaleString('en-US') + ' ft'; q.w = q.el.offsetWidth; }
      const p = this.v.copy(q.cone.position); p.y += .8 * s; p.applyMatrix4(cam.matrixWorldInverse); const ahead = p.z < -.1, px = p.x, half = (q.w || 150) / 2 + 12; p.applyMatrix4(cam.projectionMatrix); let x = (p.x * .5 + .5) * w, y = (.5 - p.y * .5) * h - 34, side = '';
      if (!ahead || x < 6 || x > w - 6) { side = px < 0 ? 'l' : 'r'; x = side === 'l' ? half : w - half; y = h * (h > 480 ? .55 : .36) + 46 * edge[side]++; } else { x = clamp(x, half, w - half); y = clamp(y, top, low); for (const o of [...put].sort((a, b) => b.y - a.y)) if (Math.abs(o.x - x) < o.half + half - 14 && Math.abs(o.y - y) < 44) y = o.y - 46 < top ? o.y + 46 : o.y - 46; }
      put.push({ x, y, half }); if (side !== q.side) { q.side = side; q.el.dataset.side = side; }
      q.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }
}
