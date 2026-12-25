import { HL, AREA_R, AREA_SEG } from './config.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export function gauss() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function angNorm(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function norm(x, z) {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
}

// Dentro da área de pênalti do gol situado em x = sg*HL
export function inArea(x, z, sg, margin = 0) {
  const d = HL - sg * x;
  if (d < -0.6) return false;
  const az = Math.abs(z);
  const r = AREA_R + margin;
  if (az <= AREA_SEG) return d <= r;
  return d * d + (az - AREA_SEG) ** 2 <= r * r;
}

// Distância de um ponto a um segmento; t = posição relativa ao longo do segmento
export function segDist(ax, az, bx, bz, px, pz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz || 1e-6;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  const tc = clamp(t, 0, 1);
  const cx = ax + dx * tc, cz = az + dz * tc;
  return { d: Math.hypot(px - cx, pz - cz), t };
}
