// First-person walking with keyboard and mouse, or a thumb stick and drag on a phone.
import * as THREE from 'three';
import { v3, clamp, mix, smooth } from './core.js';
import { height, sample, F, clearing } from './land.js';

export class Player {
  constructor(cam, el, solids, rounds, forest) {
    Object.assign(this, { cam, el, solids, rounds, forest }); this.p = v3(121.2, 0, -146.2); this.p.y = height(this.p.x, this.p.z); this.yaw = 2.39; this.pitch = 0; this.v = v3(); this.keys = {}; this.on = false; this.stick = [0, 0]; this.look = null; this.eye = 1.66; this.eyeY = this.p.y + this.eye; this.step = 0; this.seat = null; this.ground = true; this.onStep = null; this.bob = 0;
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; this.keys[e.code] = true; if (this.on && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => { this.keys[e.code] = false; }); addEventListener('blur', () => { this.keys = {}; });
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === el) this.turn(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), .0021); else if (this.drag) { this.turn(-e.movementX, -e.movementY, .0036); this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); } });
    el.addEventListener('mousedown', () => { this.drag = true; this.moved = 0; }); addEventListener('mouseup', () => { this.drag = false; });
  }
  turn(x, y, k) { if (!this.on) return; this.yaw -= x * k; this.pitch = clamp(this.pitch - y * k, -1.45, 1.45); }
  /** the lot, plus the highway in front of it */
  allowed(x, z) { const h = sample(F.hwy, x, z); return sample(F.lot, x, z) > .5 || (x > -112 && x < 190 && (Math.abs(h) < 5 || (Math.abs(h) < 16 && sample(F.lot, x, z) > -17 && z > -205 && h * this.south > 0))); }
  floorAt(x, z, y) { let f = height(x, z), what = 'ground'; for (const s of this.solids) { if (s.gone) continue; let X = x, Z = z; const f2 = s.f; if (f2) { const a = x - f2.x, b = z - f2.z; X = a * f2.c - b * f2.s; Z = a * f2.s + b * f2.c; } if (X > s.x0 - .12 && X < s.x1 + .12 && Z > s.z0 - .12 && Z < s.z1 + .12 && s.y1 <= y + .45 && s.y1 > f) { f = s.y1; what = 'wood'; } } this.surface = what; return f; }
  push(q) {
    const R = .24, y = q.y;
    for (const s of this.solids) { if (s.off || s.gone || s.y1 <= y + .43 || s.y0 >= y + 1.6) continue; if (s.f) { this.turned(q, s, R); continue; } const cx = clamp(q.x, s.x0, s.x1), cz = clamp(q.z, s.z0, s.z1), dx = q.x - cx, dz = q.z - cz, d = Math.hypot(dx, dz); if (d >= R) continue; if (d > 1e-5) { q.x = cx + dx / d * R; q.z = cz + dz / d * R; } else { const e = [[q.x - s.x0, -1, 0], [s.x1 - q.x, 1, 0], [q.z - s.z0, 0, -1], [s.z1 - q.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; q.x += e[1] * (e[0] + R); q.z += e[2] * (e[0] + R); } }
    const ring = (x, z, r) => { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), m = r + R; if (d < m && d > 1e-4) { q.x = x + dx / d * m; q.z = z + dz / d * m; } };
    for (const c of this.rounds) if (!c.gone && c.y1 > y + .43 && c.y0 < y + 1.6) ring(c.x, c.z, c.r); for (const t of this.forest.near(q.x, q.z)) ring(t.x, t.z, t.r * 1.05);
  }
  /** the same push for something standing at an angle, worked out in its own frame */
  turned(q, s, R) {
    const f = s.f, a = q.x - f.x, b = q.z - f.z; let x = a * f.c - b * f.s, z = a * f.s + b * f.c; const cx = clamp(x, s.x0, s.x1), cz = clamp(z, s.z0, s.z1), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d >= R) return;
    if (d > 1e-5) { x = cx + dx / d * R; z = cz + dz / d * R; } else { const e = [[x - s.x0, -1, 0], [s.x1 - x, 1, 0], [z - s.z0, 0, -1], [s.z1 - z, 0, 1]].sort((m, n) => m[0] - n[0])[0]; x += e[1] * (e[0] + R); z += e[2] * (e[0] + R); }
    q.x = f.x + x * f.c + z * f.s; q.z = f.z - x * f.s + z * f.c;
  }
  update(dt) {
    const k = this.keys, on = this.on; let f = on ? (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) : 0, s = on ? (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) : 0; f += -this.stick[1]; s += this.stick[0];
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; } if (this.seat && l > .2) { this.p.copy(this.seat.back); this.seat = null; }
    const run = k.ShiftLeft || k.ShiftRight || Math.hypot(...this.stick) > .97, pool = sample(F.pool, this.p.x, this.p.z), bog = sample(F.marsh, this.p.x, this.p.z) > 0, wade = pool > 0 ? .4 : bog ? .6 : 1, sp = (run ? 6.4 : 3.0) * wade, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), wx = (-sn * f + cs * s) * sp, wz = (-cs * f - sn * s) * sp, a = 1 - Math.exp(-dt * (this.ground ? 9 : 2)); this.v.x += (wx - this.v.x) * a; this.v.z += (wz - this.v.z) * a;
    if (!this.seat) {
      const ox = this.p.x, oz = this.p.z;
      const n = Math.max(1, Math.ceil(Math.hypot(this.v.x, this.v.z) * dt / .12)); for (let i = 0; i < n; i++) { this.p.x += this.v.x * dt / n; this.p.z += this.v.z * dt / n; this.push(this.p); this.push(this.p); }
      if (!this.allowed(this.p.x, this.p.z)) { this.edge = true; if (this.allowed(this.p.x, oz)) this.p.z = oz; else if (this.allowed(ox, this.p.z)) this.p.x = ox; else { this.p.x = ox; this.p.z = oz; } } else this.edge = false;
      const fl = this.floorAt(this.p.x, this.p.z, this.p.y); if (on && k.Space && this.ground) { this.v.y = 3.6; this.ground = false; } this.v.y -= 11 * dt; let y = this.p.y + this.v.y * dt; if (y <= fl || (this.ground && y - fl < .35 && this.v.y <= 0)) { if (!this.ground && this.v.y < -2.5 && this.onStep) this.onStep(this.surface, 1.4); y = fl; this.v.y = 0; this.ground = true; } else this.ground = false; this.p.y = y;
    } else { this.v.set(0, 0, 0); }
    const v = Math.hypot(this.v.x, this.v.z), moving = this.ground && v > .4 && !this.seat; this.step += moving ? dt * (1.15 + v * .27) : 0; if (moving && (this.step | 0) !== this.last) { this.last = this.step | 0; if (this.onStep) this.onStep(bog ? 'water' : this.surface, run ? 1.1 : .7); } this.bob = mix(this.bob, moving ? 1 : 0, 1 - Math.exp(-dt * 7));
    const ey = (this.seat ? this.seat.p.y + 1.02 : this.p.y + this.eye * (this.low || 1)); this.eyeY += (ey - this.eyeY) * (1 - Math.exp(-dt * 13)); const b = this.bob, ph = this.step * Math.PI, c = this.cam, q = this.seat ? this.seat.p : this.p;
    c.position.set(q.x + cs * Math.sin(ph) * .018 * b, this.eyeY + Math.abs(Math.cos(ph)) * .034 * b - .017 * b, q.z - sn * Math.sin(ph) * .018 * b); c.rotation.set(this.pitch, this.yaw, Math.sin(ph) * .0025 * b, 'YXZ');
  }
}
