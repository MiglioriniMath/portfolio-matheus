import * as THREE from 'three';
import { R, GRAV, AIR_K, ROLL_DEC, LIN_DRAG, REST, MAGNUS, HL, GOAL_HW, GOAL_H, GOAL_DEPTH, POST_R } from './config.js';

// Integra um passo de física da bola (usado também na previsão de trajetória)
export function integrate(s, dt) {
  const v = Math.hypot(s.vx, s.vy, s.vz);
  const k = AIR_K * v * dt;
  s.vx -= s.vx * k; s.vy -= s.vy * k; s.vz -= s.vz * k;
  if (s.spin) {
    const ax = MAGNUS * s.spin * s.vz, az = -MAGNUS * s.spin * s.vx;
    s.vx += ax * dt; s.vz += az * dt;
    s.spin *= 1 - 0.35 * dt;
  }
  let bounce = 0;
  const grounded = s.y <= R + 0.002 && Math.abs(s.vy) < 0.6;
  if (grounded) {
    s.vy = 0; s.y = R;
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) {
      const ns = Math.max(0, sp - (ROLL_DEC + LIN_DRAG * sp) * dt);
      s.vx *= ns / sp; s.vz *= ns / sp;
    }
    if (s.spin) s.spin *= 1 - 2.5 * dt;
  } else s.vy -= GRAV * dt;
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  if (s.y < R) {
    s.y = R;
    if (s.vy < -0.6) { bounce = -s.vy; s.vy = -s.vy * REST; s.vx *= 0.9; s.vz *= 0.9; }
    else s.vy = 0;
  }
  return bounce;
}

// Tabela distância de rolamento -> velocidade inicial (para passes no "peso" certo)
const DT_V = 0.05, VMAX = 40;
const DTAB = [0];
for (let i = 1; i <= VMAX / DT_V; i++) {
  const v = i * DT_V, vm = v - DT_V / 2;
  DTAB[i] = DTAB[i - 1] + (vm / (ROLL_DEC + LIN_DRAG * vm + AIR_K * vm * vm)) * DT_V;
}
const D = v => DTAB[Math.min(DTAB.length - 1, Math.round(v / DT_V))];
export function speedForDistance(d, vArr) {
  const want = d + D(vArr);
  let lo = 0, hi = DTAB.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (DTAB[m] < want) lo = m + 1; else hi = m; }
  return lo * DT_V;
}

function ballTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, 512, 256);
  const cols = ['#ff5a1f', '#16337a', '#ffcf1f'];
  for (let i = 0; i < 6; i++) {
    g.fillStyle = cols[i % 3];
    g.beginPath();
    const x0 = i * 85;
    g.moveTo(x0, 30);
    g.bezierCurveTo(x0 + 60, 70, x0 + 10, 180, x0 + 70, 226);
    g.lineTo(x0 + 96, 226);
    g.bezierCurveTo(x0 + 36, 180, x0 + 86, 70, x0 + 26, 30);
    g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 30, 256); g.stroke(); }
  g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Ball {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.42 }));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    const sc = document.createElement('canvas'); sc.width = sc.height = 64;
    const g = sc.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.012;
    scene.add(this.shadow);
    this.x = 0; this.y = R; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.spin = 0;
    this.owner = null; this.holder = null; this.lastTouch = null;
    this.lastKick = { by: null, team: null, kind: 'none', t: -9, intended: null, id: 0 };
    this.restart = null;
    this._q = new THREE.Quaternion(); this._ax = new THREE.Vector3();
  }
  speed() { return Math.hypot(this.vx, this.vy, this.vz); }
  hspeed() { return Math.hypot(this.vx, this.vz); }
  place(x, z, y = R) { this.x = x; this.z = z; this.y = y; this.vx = this.vy = this.vz = 0; this.spin = 0; }

  // Traves, travessão e rede. Retorna intensidade do impacto na trave (0 = nenhum) e flag de rede
  collideGoal() {
    let post = 0, net = false;
    for (const sg of [-1, 1]) {
      const gx = sg * (HL + POST_R);
      if (Math.abs(this.x - gx) > 1.5 && sg * this.x < HL + 0.2) continue;
      const min = R + POST_R;
      for (const sz of [-1, 1]) {
        if (this.y > GOAL_H + 2 * POST_R + R) break;
        const pz = sz * (GOAL_HW + POST_R);
        const dx = this.x - gx, dz = this.z - pz, d = Math.hypot(dx, dz);
        if (d < min && d > 1e-6) {
          const nx = dx / d, nz = dz / d;
          this.x = gx + nx * min; this.z = pz + nz * min;
          const vn = this.vx * nx + this.vz * nz;
          if (vn < 0) { this.vx -= 1.62 * vn * nx; this.vz -= 1.62 * vn * nz; post = Math.max(post, -vn); }
        }
      }
      if (Math.abs(this.z) < GOAL_HW + 2 * POST_R) {
        const by = GOAL_H + POST_R;
        const dx = this.x - gx, dy = this.y - by, d = Math.hypot(dx, dy);
        if (d < min && d > 1e-6) {
          const nx = dx / d, ny = dy / d;
          this.x = gx + nx * min; this.y = by + ny * min;
          const vn = this.vx * nx + this.vy * ny;
          if (vn < 0) { this.vx -= 1.62 * vn * nx; this.vy -= 1.62 * vn * ny; post = Math.max(post, -vn); }
        }
      }
      // dentro do gol: a rede segura a bola
      if (sg * this.x > HL + R * 0.5 && Math.abs(this.z) < GOAL_HW && this.y < GOAL_H) {
        const back = HL + GOAL_DEPTH - R;
        if (sg * this.x > back) { this.x = sg * back; if (sg * this.vx > 0) { this.vx *= -0.12; net = true; } this.vz *= 0.6; this.vy *= 0.6; }
        if (Math.abs(this.z) > GOAL_HW - R) { this.z = Math.sign(this.z) * (GOAL_HW - R); this.vz *= -0.2; this.vx *= 0.7; net = true; }
        if (this.y > GOAL_H - R) { this.y = GOAL_H - R; if (this.vy > 0) this.vy *= -0.2; this.vx *= 0.7; net = true; }
      }
    }
    return { post, net };
  }

  syncMesh(dt) {
    this.mesh.position.set(this.x, this.y, this.z);
    const vh = Math.hypot(this.vx, this.vz);
    if (vh > 0.01 && this.y < R + 0.05 || this.owner) {
      const w = vh / R;
      this._ax.set(this.vz / (vh || 1), 0, -this.vx / (vh || 1));
      this._q.setFromAxisAngle(this._ax, w * dt);
      this.mesh.quaternion.premultiply(this._q);
    } else if (this.y > R + 0.05) {
      this._ax.set(0.3, 1, 0.2).normalize();
      this._q.setFromAxisAngle(this._ax, (this.spin * 0.3 + vh * 0.6) * dt);
      this.mesh.quaternion.premultiply(this._q);
    }
    const h = Math.max(0, this.y - R);
    this.shadow.position.x = this.x; this.shadow.position.z = this.z;
    const sc = 1 + h * 0.35;
    this.shadow.scale.set(sc, sc, 1);
    this.shadow.material.opacity = Math.max(0.15, 1 - h * 0.25);
  }
}

// Previsão de trajetória (sem colisões) para IA e interceptação
export function predictPath(b, out, dt = 1 / 30) {
  const s = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spin: b.spin };
  for (let i = 0; i < out.length; i++) {
    integrate(s, dt / 2); integrate(s, dt / 2);
    const o = out[i]; o.x = s.x; o.y = s.y; o.z = s.z; o.t = (i + 1) * dt;
  }
  return out;
}
