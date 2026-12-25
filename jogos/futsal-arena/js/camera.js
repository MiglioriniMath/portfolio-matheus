import * as THREE from 'three';
import { clamp } from './utils.js';

export class CameraRig {
  constructor(cam) {
    this.cam = cam; this.mode = 0;
    this.names = ['Transmissão', 'Alta', 'Próxima'];
    this.pos = cam.position.clone(); this.look = new THREE.Vector3(); this.fov = 38;
    this.override = null; this.menu = false; this.t = 0;
  }
  cycle() { this.mode = (this.mode + 1) % 3; return this.names[this.mode]; }
  update(dt, f) {
    this.t += dt;
    const narrow = clamp(1.78 / this.cam.aspect, 1, 2.6);
    const m = 1 + (narrow - 1) * 0.42;
    let px, py, pz, lx, ly, lz, fov, k = 3.2;
    if (this.override) {
      const o = this.override();
      ({ px, py, pz, lx, ly, lz, fov } = o); k = o.k || 4;
      if (narrow > 1.2) { pz += 4 * (narrow - 1); py += 1.5 * (narrow - 1); }
    } else if (this.menu) {
      const a = this.t * 0.06;
      px = Math.sin(a) * 25; pz = Math.cos(a) * 19 + 3; py = 8 + Math.sin(this.t * 0.11) * 1.5;
      lx = f.x * 0.35; ly = 0; lz = f.z * 0.35; fov = 42 + (narrow - 1) * 10; k = 1.2;
    } else if (this.mode === 0) {
      const lim = 13.5 - (narrow - 1) * 1.5;
      lx = clamp(f.x * 0.9 + f.vx * 0.22, -lim, lim + (narrow - 1) * 4);
      lx = clamp(lx, -HLIM(narrow), HLIM(narrow));
      lz = f.z * 0.35 + 0.5; ly = 0;
      px = lx; py = 12.5 * m; pz = 19 * m + f.z * 0.15; fov = 38; k = 3;
    } else if (this.mode === 1) {
      lx = clamp(f.x * 0.8, -11, 11); lz = f.z * 0.2; ly = 0;
      px = lx; py = 23 * m; pz = 13 * m; fov = 42; k = 2.6;
    } else {
      lx = f.x + f.vx * 0.15; lz = f.z; ly = 0.5;
      px = lx; py = 7 * m; pz = f.z + 11 * m; fov = 40; k = 3.5;
    }
    const a = 1 - Math.exp(-k * dt), b = 1 - Math.exp(-k * 1.4 * dt);
    this.pos.x += (px - this.pos.x) * a; this.pos.y += (py - this.pos.y) * a; this.pos.z += (pz - this.pos.z) * a;
    this.look.x += (lx - this.look.x) * b; this.look.y += (ly - this.look.y) * b; this.look.z += (lz - this.look.z) * b;
    this.fov += (fov - this.fov) * a;
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
const HLIM = n => 14 + (n - 1) * 3.5;
