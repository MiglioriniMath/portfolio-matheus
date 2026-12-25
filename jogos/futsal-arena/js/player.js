import * as THREE from 'three';
import { clamp, lerp, angNorm } from './utils.js';
import { JOG, SPRINT } from './config.js';

export const POSE_LEN = 22;
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());

function jerseyTexture(kit, num, name, isGK) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = kit.shirt; g.fillRect(0, 0, 512, 256);
  // detalhes laterais e gola
  g.fillStyle = kit.shorts; g.globalAlpha = 0.85;
  g.fillRect(118, 0, 14, 256); g.fillRect(380, 0, 14, 256);
  g.fillRect(0, 0, 512, 14); g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = -256; i < 512; i += 36) { g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 18, 256); g.lineTo(i + 274, 0); g.lineTo(i + 256, 0); g.fill(); }
  g.fillStyle = kit.num; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 112px "Saira Condensed", "Arial Narrow", sans-serif';
  g.fillText(String(num), 256, 150);
  g.font = '700 30px "Saira Condensed", "Arial Narrow", sans-serif';
  g.fillText(name.toUpperCase(), 256, 70);
  g.font = '800 46px "Saira Condensed", "Arial Narrow", sans-serif';
  g.fillText(String(num), 470, 112);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const mesh = (geom, mat) => { const m = new THREE.Mesh(geom, mat); m.castShadow = true; return m; };

export function buildPlayerMesh(kit, id, isGK) {
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: id.skin, roughness: 0.65 });
  const jersey = new THREE.MeshStandardMaterial({ map: jerseyTexture(kit, id.num, id.name, isGK), roughness: 0.62 });
  const sleeve = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.62 });
  const shortsM = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.7 });
  const sockM = new THREE.MeshStandardMaterial({ color: kit.socks, roughness: 0.8 });
  const shoeM = new THREE.MeshStandardMaterial({ color: id.boot, roughness: 0.35 });
  const hairM = new THREE.MeshStandardMaterial({ color: id.hair, roughness: 0.95 });
  const handM = isGK ? new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 }) : skin;
  const foreM = isGK ? sleeve : skin;

  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const shorts = mesh(geo('shorts', () => new THREE.CylinderGeometry(0.175, 0.2, 0.27, 14)), shortsM);
  shorts.position.y = -0.05; hips.add(shorts);
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  const chest = mesh(geo('chest', () => new THREE.CapsuleGeometry(0.16, 0.3, 4, 18)), jersey);
  chest.scale.set(1.28, 1, 0.78); chest.position.y = 0.27; torso.add(chest);
  const neck = mesh(geo('neck', () => new THREE.CylinderGeometry(0.05, 0.056, 0.12, 8)), skin); neck.position.y = 0.55; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.6; torso.add(head);
  const skull = mesh(geo('skull', () => new THREE.SphereGeometry(0.112, 18, 14)), skin);
  skull.position.y = 0.075; skull.scale.set(0.9, 1.06, 1); head.add(skull);
  const hair = mesh(geo('hair', () => new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), hairM);
  hair.position.set(0, 0.09, -0.012); hair.rotation.x = -0.28; hair.scale.set(0.95, 1.02, 1.05); head.add(hair);
  const nose = mesh(geo('nose', () => new THREE.BoxGeometry(0.03, 0.04, 0.04)), skin); nose.position.set(0, 0.065, 0.105); head.add(nose);

  const arms = [1, -1].map(s => {
    const sh = new THREE.Group(); sh.position.set(0.255 * s, 0.47, 0); torso.add(sh);
    const up = mesh(geo('upArm', () => new THREE.CapsuleGeometry(0.052, 0.19, 4, 10)), sleeve); up.position.y = -0.13; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
    const fo = mesh(geo('foreArm', () => new THREE.CapsuleGeometry(0.044, 0.19, 4, 10)), foreM); fo.position.y = -0.13; el.add(fo);
    const hand = mesh(geo(isGK ? 'glove' : 'hand', () => new THREE.SphereGeometry(isGK ? 0.07 : 0.05, 10, 8)), handM); hand.position.y = -0.28; el.add(hand);
    return { sh, el };
  });
  const legs = [1, -1].map(s => {
    const hp = new THREE.Group(); hp.position.set(0.095 * s, -0.06, 0); hips.add(hp);
    const th = mesh(geo('thigh', () => new THREE.CapsuleGeometry(0.076, 0.28, 4, 10)), skin); th.position.y = -0.2; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.43; hp.add(kn);
    const shn = mesh(geo('shin', () => new THREE.CapsuleGeometry(0.062, 0.28, 4, 10)), sockM); shn.position.y = -0.2; kn.add(shn);
    const foot = mesh(geo('foot', () => new THREE.BoxGeometry(0.1, 0.075, 0.25)), shoeM); foot.position.set(0, -0.42, 0.05); kn.add(foot);
    return { hp, kn };
  });
  root.userData = { hips, torso, head, arms, legs };
  return root;
}

export function applyPose(m, P) {
  if (P[1] < -50) { m.visible = false; return; }
  m.visible = true;
  const u = m.userData;
  m.position.set(P[0], P[1], P[2]);
  m.rotation.set(P[3], P[4], P[5], 'YXZ');
  u.hips.position.y = P[6]; u.hips.rotation.set(P[7], 0, P[8]);
  u.legs[0].hp.rotation.x = P[9]; u.legs[0].kn.rotation.x = P[10];
  u.legs[1].hp.rotation.x = P[11]; u.legs[1].kn.rotation.x = P[12];
  u.arms[0].sh.rotation.set(P[13], 0, P[14]); u.arms[0].el.rotation.x = P[15];
  u.arms[1].sh.rotation.set(P[16], 0, P[17]); u.arms[1].el.rotation.x = P[18];
  u.torso.rotation.y = P[19]; u.head.rotation.set(P[20], P[21], 0);
}

export class Player {
  constructor(team, ident, slot, kit) {
    this.team = team; this.ident = ident; this.slot = slot;
    this.isGK = slot === 0;
    this.role = ['GK', 'FIX', 'ALA', 'ALA', 'PIV'][slot];
    this.side = slot === 2 ? -1 : slot === 3 ? 1 : 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.facing = 0; this.faceAngle = null;
    this.want = { x: 0, z: 0 }; this.sprint = false;
    this.state = 'run'; this.stateT = 0; this.touchCD = 0;
    this.stamina = ident.stamina ?? 1;
    this.sentOff = 0; this.yellow = 0;
    this.anim = { phase: Math.random() * 6, touch: 0, kickSide: 1, diveSide: 1, tilt: 1.3 };
    this.pose = new Float32Array(POSE_LEN);
    this.ai = { spot: null, spaceT: 0, decideT: 0, run: null, runT: 0, mark: null, tackleCD: 0, holdT: 0, react: 0, reactId: -1, drib: null };
    this.kit = kit;
    this.mesh = buildPlayerMesh(kit, ident, this.isGK);
  }
  active() { return this.sentOff <= 0; }
  facingVec() { return { x: Math.cos(this.facing), z: Math.sin(this.facing) }; }
  speed() { return Math.hypot(this.vel.x, this.vel.z); }
  maxSpeed(sprint) {
    const base = sprint ? SPRINT : JOG;
    const pace = 0.87 + (this.ident.pace / 100) * 0.16;
    const stam = sprint ? 0.72 + 0.28 * Math.min(1, this.stamina * 1.4) : 1;
    return base * pace * stam * (this.team.speedMul || 1) * (this.isGK ? 0.92 : 1);
  }
}

// Animação procedural: escreve a pose (também gravada para o replay)
export function animatePlayer(p, dt, ball) {
  const P = p.pose, A = p.anim;
  if (!p.active()) { P[1] = -100; return; }
  const s = p.speed();
  const amp = clamp(s / 7.2, 0, 1);
  A.phase += dt * (2.4 + s * 2.05);
  const sw = Math.sin(A.phase), cw = Math.cos(A.phase);
  let rootRx = 0, rootRz = 0, rootY = 0;
  let hipsY = 0.95 - amp * 0.05 + Math.abs(cw) * 0.05 * amp;
  let lean = 0.05 + amp * 0.22, hipsRz = 0;
  let thL = -sw * 0.85 * amp, thR = sw * 0.85 * amp;
  let shL = 0.08 + amp * (0.3 + 0.9 * Math.max(0, Math.sin(A.phase + 2.2)));
  let shR = 0.08 + amp * (0.3 + 0.9 * Math.max(0, -Math.sin(A.phase + 2.2)));
  let aLx = sw * 0.8 * amp, aRx = -sw * 0.8 * amp, aLz = 0.1 + amp * 0.05, aRz = -0.1 - amp * 0.05;
  let fL = -(0.3 + amp * 0.8), fR = fL;
  let twist = sw * 0.12 * amp, headRx = 0.05, headRy = 0;
  if (ball) {
    const a = Math.atan2(ball.z - p.pos.z, ball.x - p.pos.x);
    headRy = clamp(-angNorm(a - p.facing) * 0.85, -1.1, 1.1);
    const d = Math.hypot(ball.x - p.pos.x, ball.z - p.pos.z);
    headRx = d < 3 ? 0.35 : 0.08;
  }
  // postura de goleiro / marcação
  if (p.state === 'run' && s < 2.2 && (p.isGK || p.ai.jockey)) {
    const k = p.isGK ? 1 : 0.6;
    hipsY = lerp(hipsY, 0.84, k); lean = lerp(lean, 0.34, k);
    thL = lerp(thL, -0.45, k); thR = lerp(thR, -0.45, k); shL = lerp(shL, 0.85, k); shR = lerp(shR, 0.85, k);
    aLx = lerp(aLx, -0.5, k); aRx = lerp(aRx, -0.5, k); aLz = lerp(aLz, 0.5, k); aRz = lerp(aRz, -0.5, k);
    fL = fR = -0.6;
  }
  const t = p.stateT;
  switch (p.state) {
    case 'kick': {
      let th, sh;
      if (t < 0.09) { const k = t / 0.09; th = 0.8 * k; sh = 1.35 * k; }
      else if (t < 0.2) { const k = (t - 0.09) / 0.11; th = 0.8 - 2.2 * k; sh = 1.35 - 1.3 * k; }
      else { const k = Math.min(1, (t - 0.2) / 0.14); th = -1.4 * (1 - k); sh = 0.05 + 0.25 * k; }
      if (A.kickSide > 0) { thR = th; shR = sh; thL = -0.12; shL = 0.25; } else { thL = th; shL = sh; thR = -0.12; shR = 0.25; }
      aLz = 0.7; aRz = -0.7; aLx = -0.25; aRx = 0.25; lean = 0.1; twist = (t < 0.09 ? 0.3 : -0.3) * A.kickSide; hipsY = 0.93;
      break;
    }
    case 'throw': {
      const k = t < 0.15 ? t / 0.15 : 1 - Math.min(1, (t - 0.15) / 0.15);
      aRx = 2.8 * k - (t >= 0.15 ? 1.3 * (1 - k) : 0); aLx = -0.6; fR = -0.2; lean = 0.15 + (1 - k) * 0.2;
      thL = -0.5; shL = 0.3; break;
    }
    case 'hold':
      aLx = aRx = -1.15; fL = fR = -0.95; aLz = 0.28; aRz = -0.28; break;
    case 'tackle': {
      const k = Math.min(1, t / 0.12);
      thR = -1.2 * k; shR = 0.05; thL = 0.35 * k; shL = 0.7 * k; hipsY = 0.95 - 0.18 * k; lean = 0.38 * k; aLz = 0.55; aRz = -0.55;
      break;
    }
    case 'slide': {
      const k = Math.min(1, t / 0.12);
      hipsY = lerp(0.95, 0.3, k); lean = -1.05 * k; thR = -0.5 * k; shR = 0.05; thL = 0.3 * k; shL = 1.3 * k;
      aLz = 0.95 * k; aRz = -0.95 * k; aLx = 0.5 * k; aRx = 0.5 * k; break;
    }
    case 'fall': {
      const k = Math.min(1, t / 0.32);
      rootRx = 1.42 * k; thL = thR = 0.1; shL = shR = 0.3; aLx = aRx = -1.5 * k; fL = fR = -0.4; break;
    }
    case 'getup': {
      const k = 1 - Math.min(1, t / 0.45);
      rootRx = 1.42 * k; break;
    }
    case 'dive': case 'down': {
      const k = p.state === 'down' ? 1 : Math.min(1, t / 0.2);
      rootRz = A.diveSide * A.tilt * k;
      rootY = p.state === 'dive' ? Math.sin(Math.min(1, t / 0.55) * Math.PI) * 0.32 : 0;
      aLx = aRx = -2.95; fL = fR = 0; aLz = 0.15; aRz = -0.15; thL = -0.35; thR = 0.25; shL = shR = 0.35; hipsY = 0.95; lean = 0;
      break;
    }
    case 'celebrate': {
      aLx = aRx = -2.8 + Math.sin(t * 12) * 0.2; aLz = 0.4; aRz = -0.4; fL = fR = -0.1;
      if (s < 1.5) rootY = Math.max(0, Math.sin(t * 7)) * 0.28;
      break;
    }
    case 'skill': {
      rootY = Math.sin(Math.min(1, t / 0.3) * Math.PI) * 0.1; thR = -0.7; shR = 0.25; aLz = 0.6; aRz = -0.6; break;
    }
    case 'beaten': lean = -0.15; aLz = 0.5; aRz = -0.5; break;
  }
  P[0] = p.pos.x; P[1] = rootY; P[2] = p.pos.z; P[3] = rootRx; P[4] = Math.PI / 2 - p.facing; P[5] = rootRz;
  P[6] = hipsY; P[7] = lean; P[8] = hipsRz; P[9] = thL; P[10] = shL; P[11] = thR; P[12] = shR;
  P[13] = aLx; P[14] = aLz; P[15] = fL; P[16] = aRx; P[17] = aRz; P[18] = fR; P[19] = twist; P[20] = headRx; P[21] = headRy;
}
