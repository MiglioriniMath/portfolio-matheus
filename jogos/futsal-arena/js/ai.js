import { HL, HW, GOAL_HW, JOG } from './config.js';
import { clamp, lerp, rand, gauss, inArea, segDist, angNorm, norm } from './utils.js';

// Posições-base (u ao longo do ataque, v lateral) — sistema 3-1 com goleiro
const BASE = { FIX: [-0.22, 0, -0.62, 0], ALA: [0.14, 0.7, -0.36, 0.48], PIV: [0.6, 0, -0.06, 0] };

export function steerTo(p, tx, tz, o = {}) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
  const stop = o.stop ?? 0.3;
  if (d < stop) { p.want.x = 0; p.want.z = 0; p.sprint = false; return d; }
  const sprint = o.sprint ?? d > 7;
  const vmax = p.maxSpeed(sprint) * (o.speedMul || 1);
  const v = Math.min(vmax, (d - stop * 0.5) * 2.6 + 0.2);
  p.want.x = (dx / d) * v; p.want.z = (dz / d) * v;
  p.sprint = sprint && v > JOG * 0.95;
  return d;
}

const faceBall = (p, b, always) => {
  p.faceAngle = always || p.speed() < 2.6 ? Math.atan2(b.z - p.pos.z, b.x - p.pos.x) : null;
};

export function roleSpot(m, p, attacking, bx = m.ball.x, bz = m.ball.z) {
  const t = p.team;
  const bu = (bx * t.dir) / HL, bv = (bz * t.dir) / HW;
  const B = BASE[p.role] || BASE.FIX;
  let u = attacking ? B[0] : B[2];
  let v = (attacking ? B[1] : B[3]) * p.side;
  if (attacking) { u += bu * 0.42 + 0.04; v += bv * 0.22; }
  else { u += bu * 0.5; v = v * 0.75 + bv * 0.4; }
  u = clamp(u, -0.88, 0.86); v = clamp(v, -0.9, 0.9);
  return { x: u * HL * t.dir, z: v * HW * t.dir };
}

export function openness(m, team, x, z) {
  let md = 9;
  for (const o of m.other(team).players) {
    if (!o.active()) continue;
    const d = Math.hypot(o.pos.x - x, o.pos.z - z);
    if (d < md) md = d;
  }
  return md;
}

// Risco de interceptação: algum adversário chega a um ponto da linha do passe antes da bola?
export function laneRisk(m, team, ax, az, bx, bz, speed = 11) {
  let risk = 0;
  const L = Math.hypot(bx - ax, bz - az) || 1;
  for (const o of m.other(team).players) {
    if (!o.active() || o.state === 'fall' || o.state === 'down') continue;
    const vo = o.maxSpeed(true) * 0.8;
    let r = 0;
    for (let s = 0.08; s <= 1.0001; s += 0.115) {
      const px = ax + (bx - ax) * s, pz = az + (bz - az) * s;
      const tb = (s * L) / speed;
      const to = Math.max(0, Math.hypot(o.pos.x - px, o.pos.z - pz) - (o.isGK ? 0.9 : 0.6)) / vo + 0.22;
      if (to < tb) { r = 1; break; }
      if (to < tb + 0.25) r = Math.max(r, 0.45);
    }
    risk += r;
  }
  return risk;
}

function raceMargin(m, q, x, z) {
  const tq = Math.hypot(q.pos.x - x, q.pos.z - z) / q.maxSpeed(true);
  let to = 9;
  for (const o of m.other(q.team).players) if (o.active()) to = Math.min(to, Math.hypot(o.pos.x - x, o.pos.z - z) / o.maxSpeed(true) + 0.2);
  return to - tq;
}

export function shotQuality(m, p) {
  const t = p.team, gx = t.oppGoalX;
  const ax = gx - p.pos.x;
  const a1 = Math.atan2(GOAL_HW - p.pos.z, ax), a2 = Math.atan2(-GOAL_HW - p.pos.z, ax);
  let q = clamp(Math.abs(angNorm(a1 - a2)) / 0.45, 0, 1);
  const d = Math.hypot(ax, p.pos.z);
  q *= clamp(1.3 - d / 15, 0, 1);
  for (const o of m.other(t).players) {
    if (!o.active() || o.isGK) continue;
    const s = segDist(p.pos.x, p.pos.z, gx, 0, o.pos.x, o.pos.z);
    if (s.t > 0.04 && s.t < 1 && s.d < 0.85) q *= 0.5;
  }
  return q;
}

export function bestPassOption(m, p, o = {}) {
  const t = p.team, b = m.ball;
  let best = null;
  for (const q of t.players) {
    if (q === p || !q.active() || q.isGK) continue;
    const lx = q.pos.x + q.vel.x * 0.4, lz = q.pos.z + q.vel.z * 0.4;
    const d = Math.hypot(lx - b.x, lz - b.z);
    if (d < 2.3 || d > (o.gk ? 30 : 24)) continue;
    const risk = laneRisk(m, t, b.x, b.z, lx, lz, o.gk ? 12 : 11 + d * 0.15);
    const open = Math.min(openness(m, t, lx, lz), 5);
    const prog = ((lx - b.x) * t.dir) / HL;
    let s = prog * 1.4 + open * 0.3 - risk * 1.6 - Math.max(0, d - 15) * 0.05 + Math.min(0, raceMargin(m, q, lx, lz)) * 1.2;
    if (Math.abs(lx - t.ownGoalX) < 8 && Math.abs(lz) < 6) s -= 0.9;
    let kind = 'ground';
    if (risk > 0.8 && open > 3 && d > 8) {
      const race = raceMargin(m, q, lx, lz);
      if (race > 0.5) { const s2 = prog * 1.4 + open * 0.3 - 0.6; if (s2 > s) { s = s2; kind = 'lob'; } }
    }
    if (!o.gk && !o.noThrough && q.role !== 'FIX') {
      const tx = clamp(q.pos.x + t.dir * 5, -HL + 1.2, HL - 1.2), tz = q.pos.z * 0.9;
      const race = raceMargin(m, q, tx, tz);
      if (race > 0.25) {
        const r2 = laneRisk(m, t, b.x, b.z, tx, tz, 11);
        const s3 = (((tx - b.x) * t.dir) / HL) * 1.7 + Math.min(race, 1.5) * 0.5 - r2 * 1.6 - 0.35;
        if (s3 > s) { s = s3; kind = 'through'; }
      }
    }
    s += gauss() * 0.08;
    if (!best || s > best.score) best = { recv: q, score: s, kind, dir: norm(lx - b.x, lz - b.z) };
  }
  return best;
}

function evalDribble(m, p) {
  const t = p.team, f = p.facingVec();
  const g = norm(t.oppGoalX - p.pos.x, -p.pos.z);
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const ax = p.pos.x + dx * 2.6, az = p.pos.z + dz * 2.6;
    let s = dx * t.dir * 0.55 + (dx * g.x + dz * g.z) * 0.55 + Math.min(openness(m, t, ax, az), 4) * 0.33 + (dx * f.x + dz * f.z) * 0.3;
    if (Math.abs(ax) > HL - 0.7 || Math.abs(az) > HW - 0.7) s -= 2;
    if (!best || s > best.score) best = { dir: { x: dx, z: dz }, score: s * 0.35 };
  }
  return best;
}

function chooseDefense(m, team) {
  const opp = m.other(team), b = m.ball;
  const carrier = b.owner || b.holder;
  const defs = team.players.filter(p => p.active() && !p.isGK && !(team.human && p === team.controlled));
  let presser = null;
  if (carrier && carrier.team === opp && !carrier.isGK && (!team.human || team.pressMate)) {
    let bd = 1e9;
    for (const d of defs) {
      const dd = Math.hypot(d.pos.x - carrier.pos.x, d.pos.z - carrier.pos.z) + (d.ai.mark === carrier ? -1.5 : 0);
      if (dd < bd) { bd = dd; presser = d; }
    }
  }
  const atks = opp.players.filter(a => a.active() && !a.isGK && a !== carrier);
  const free = defs.filter(d => d !== presser);
  const pairs = [];
  for (const d of free) for (const a of atks) {
    let c = Math.hypot(d.pos.x - a.pos.x, d.pos.z - a.pos.z);
    if (d.ai.mark === a) c -= 2.5;
    pairs.push([c, d, a]);
  }
  pairs.sort((x, y) => x[0] - y[0]);
  const marks = new Map(), uD = new Set(), uA = new Set();
  for (const [, d, a] of pairs) if (!uD.has(d) && !uA.has(a)) { marks.set(d, a); uD.add(d); uA.add(a); d.ai.mark = a; }
  return { presser, marks };
}

function attackMove(m, p, dt) {
  const ai = p.ai, t = p.team, b = m.ball;
  const carrier = b.owner || b.holder;
  if (ai.runT > 0 && ai.run) {
    ai.runT -= dt;
    const d = steerTo(p, ai.run.x, ai.run.z, { sprint: true, stop: 0.6 });
    faceBall(p, b);
    if (d < 0.8) ai.runT = 0;
    return;
  }
  ai.spaceT -= dt;
  if (ai.spaceT <= 0 || !ai.spot) {
    ai.spaceT = rand(0.45, 0.85);
    const base = roleSpot(m, p, true);
    let best = base, bs = -1e9;
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 8, r = i === 8 ? 0 : 2.7;
      const x = clamp(base.x + Math.cos(a) * r, -HL + 1, HL - 1), z = clamp(base.z + Math.sin(a) * r, -HW + 0.8, HW - 0.8);
      let s = Math.min(openness(m, t, x, z), 5) * 0.5 - r * 0.1 + ((x * t.dir) / HL) * 0.4;
      if (carrier && carrier !== p) {
        s -= laneRisk(m, t, carrier.pos.x, carrier.pos.z, x, z) * 0.9;
        const dc = Math.hypot(x - carrier.pos.x, z - carrier.pos.z);
        if (dc < 4) s -= (4 - dc) * 0.5;
      }
      for (const q of t.players) if (q !== p && q.active() && !q.isGK) {
        const dq = Math.hypot(q.pos.x - x, q.pos.z - z);
        if (dq < 4) s -= (4 - dq) * 0.35;
      }
      if (s > bs) { bs = s; best = { x, z }; }
    }
    ai.spot = best;
    if (carrier && carrier.team === t && p.role !== 'FIX' && Math.random() < 0.2) {
      const ahead = { x: p.pos.x + t.dir * rand(6, 10), z: clamp(p.pos.z * 0.9 + gauss() * 1.5, -HW + 1, HW - 1) };
      if (Math.abs(ahead.x) < HL - 2 && openness(m, t, ahead.x, ahead.z) > 2.4) { ai.run = ahead; ai.runT = 1.7; }
    }
  }
  steerTo(p, ai.spot.x, ai.spot.z, { stop: 0.45 });
  faceBall(p, b);
}

function markMove(m, p, a) {
  const t = p.team, b = m.ball;
  const g = norm(t.ownGoalX - a.pos.x, -a.pos.z);
  let x = a.pos.x + g.x * 1.35 + (b.x - a.pos.x) * 0.18;
  let z = a.pos.z + g.z * 1.35 + (b.z - a.pos.z) * 0.18;
  const lim = t.diffAI().pressU;
  const u = (x * t.dir) / HL;
  if (u > lim) {
    const zone = roleSpot(m, p, false);
    const k = clamp((u - lim) * 2.2, 0, 1);
    x = lerp(x, zone.x, k); z = lerp(z, zone.z, k);
  }
  const d = Math.hypot(x - p.pos.x, z - p.pos.z);
  steerTo(p, x, z, { stop: 0.25, sprint: d > 3.5 });
  faceBall(p, b, d < 3);
}

export function pressMove(m, p, c, dt, auto = true) {
  const t = p.team;
  const g = norm(t.ownGoalX - c.pos.x, -c.pos.z);
  const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
  const tx = c.pos.x + g.x * 0.95 + c.vel.x * 0.18, tz = c.pos.z + g.z * 0.95 + c.vel.z * 0.18;
  steerTo(p, tx, tz, { stop: 0.12, sprint: d > 2.6, speedMul: d < 2 ? 0.85 : 1 });
  p.faceAngle = Math.atan2(c.pos.z - p.pos.z, c.pos.x - p.pos.x);
  p.ai.jockey = d < 2.2;
  if (!auto) return;
  const D = t.diffAI();
  if (d < 1.45 && p.ai.tackleCD <= 0 && p.state === 'run' && Math.random() < D.tackle * 0.9 * dt) m.tryTackle(p, 'stand');
  else if (d > 1.3 && d < 2.4 && p.state === 'run' && p.ai.tackleCD <= 0 && Math.random() < D.tackle * 0.02 * dt) m.tryTackle(p, 'slide');
}

export function carrierAI(m, p, dt) {
  const t = p.team, b = m.ball, D = t.diffAI(), ai = p.ai;
  if (m.phase !== 'play') { p.want.x = p.want.z = 0; return; }
  ai.decideT -= dt;
  if (p.isGK) {
    steerTo(p, p.pos.x, p.pos.z);
    if (ai.decideT <= 0) {
      ai.decideT = 0.4;
      const opt = bestPassOption(m, p, { gk: true, noThrough: true });
      if (opt && opt.score > -0.4) m.pass(p, opt.kind, opt.dir, 0.3, opt.recv);
      else m.pass(p, 'lob', { x: t.dir, z: 0 }, 0.8, null);
    }
    return;
  }
  const gx = t.oppGoalX, dg = Math.hypot(gx - p.pos.x, p.pos.z);
  let pd = 9, pf = false;
  const f = p.facingVec();
  for (const o of m.other(t).players) {
    if (!o.active()) continue;
    const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (d < pd) { pd = d; pf = (o.pos.x - p.pos.x) * f.x + (o.pos.z - p.pos.z) * f.z > 0; }
  }
  if (ai.decideT <= 0) {
    ai.decideT = rand(0.22, 0.42) + D.react * 0.45;
    if (dg < 16 && p.pos.x * t.dir > 2) {
      const q = shotQuality(m, p);
      const will = q * D.shotWill * (dg < 8 ? 1.5 : 1) - (dg > 12 ? 0.22 : 0);
      if (Math.random() < will) {
        const k = m.other(t).gk;
        const side = k.pos.z > 0.2 ? -1 : k.pos.z < -0.2 ? 1 : Math.random() < 0.5 ? -1 : 1;
        const pow = clamp(0.4 + (dg / 16) * 0.45 + gauss() * 0.08, 0.28, 0.93);
        const kOut = Math.abs(k.pos.x - t.oppGoalX) > 2.5;
        m.shoot(p, side * rand(0.7, 1.2), pow, kOut && dg < 11 && Math.random() < 0.35 ? 'chip' : 'normal');
        return;
      }
    }
    const opt = bestPassOption(m, p);
    const dr = evalDribble(m, p);
    const urgent = pd < 1.7 && pf;
    let passIt = false;
    if (opt) {
      if (opt.score > dr.score + 0.45) passIt = true;
      else if (urgent && opt.score > -0.6 && Math.random() < 0.6) passIt = true;
      else if (opt.score > 0.2 && Math.random() < 0.06) passIt = true;
    }
    if (passIt) { m.pass(p, opt.kind, opt.dir, 0.25, opt.recv); return; }
    ai.drib = dr.dir;
    if (urgent && Math.random() < 0.35 * (p.ident.drib / 100)) {
      const s = Math.random() < 0.5 ? 1 : -1, a = Math.atan2(dr.dir.z, dr.dir.x) + s * 1.1;
      m.skillMove(p, { x: Math.cos(a), z: Math.sin(a) });
    }
  }
  const dd = ai.drib || { x: t.dir, z: 0 };
  const space = openness(m, t, p.pos.x + dd.x * 3, p.pos.z + dd.z * 3);
  const sprint = space > 3.2 && p.stamina > 0.3;
  const v = p.maxSpeed(sprint) * (space < 1.5 ? 0.6 : 0.9) * D.speed;
  p.want.x = dd.x * v; p.want.z = dd.z * v; p.sprint = sprint; p.faceAngle = null;
}

export function gkAI(m, k, dt) {
  const t = k.team, sg = Math.sign(t.ownGoalX), b = m.ball, D = t.diffAI();
  k.ai.jockey = false;
  if (['dive', 'down', 'fall', 'getup'].includes(k.state)) return;
  if (b.holder === k) {
    if (t.human && !m.demo) return;
    if (m.phase === 'setpiece') { k.want.x = k.want.z = 0; return; }
    steerTo(k, sg * (HL - 2.2), clamp(k.pos.z, -2, 2), { stop: 0.2, speedMul: 0.5 });
    if (k.ai.holdT > (k.ai.holdWait || 1.4) && m.phase === 'play') {
      const opt = bestPassOption(m, k, { gk: true, noThrough: true });
      if (opt && opt.score > -0.5) m.pass(k, opt.kind === 'lob' ? 'punt' : 'throw', opt.dir, 0.4, opt.recv);
      else m.pass(k, 'punt', { x: -sg, z: 0 }, 0.6, null);
    }
    return;
  }
  if (b.owner === k) return;
  const gxl = sg * HL;
  // Reação a chute
  if (!b.owner && !b.holder && m.phase === 'play') {
    const vin = b.vx * sg;
    if (vin > 4.5) {
      const kp = m.pathCross(k.pos.x, sg), gl = m.pathCross(gxl, sg);
      const onT = gl && Math.abs(gl.z) < GOAL_HW + 0.35 && gl.y < 2.35;
      if (onT && kp && kp.t < 1.7) {
        const lk = b.lastKick;
        if (k.ai.reactId !== lk.id) {
          k.ai.reactId = lk.id;
          k.ai.react = D.react * 0.55 + 0.06 + (1 - k.ident.gk / 100) * 0.18 + (m.humanDive === k ? 9 : 0);
        }
        k.ai.react -= dt;
        if (k.ai.react <= 0) {
          const lat = kp.z - k.pos.z;
          const run = k.maxSpeed(true) * kp.t * 0.75;
          k.faceAngle = sg > 0 ? Math.PI : 0;
          if (Math.abs(lat) < 0.4 || (Math.abs(lat) < Math.min(run, 1.0) && kp.y < 1.6)) {
            steerTo(k, k.pos.x, kp.z, { sprint: true, stop: 0.03 });
          } else if (Math.abs(lat) < 2.8 && k.state === 'run') {
            m.gkDive(k, lat, kp.y, kp.t);
          }
          return;
        }
      }
    }
  }
  // Posicionamento: bissetriz entre a bola e o centro do gol
  const dB = Math.hypot(b.x - gxl, b.z) || 1;
  let depth = clamp(0.5 + dB * 0.06, 0.5, 2.1);
  const carrier = b.owner;
  if (carrier && carrier.team !== t && dB < 10) depth = clamp(dB * 0.33, 0.9, 3.2);
  let tx = gxl + ((b.x - gxl) / dB) * depth, tz = (b.z / dB) * depth;
  tz = clamp(tz, -GOAL_HW - 0.4, GOAL_HW + 0.4);
  let sprint = false;
  if (!b.owner && !b.holder && inArea(b.x, b.z, sg, -0.2) && b.hspeed() < 11 && m.phase === 'play') {
    const mine = m.interceptFor(k), opp = m.bestInterceptor(m.other(t));
    if (!opp || mine.t < opp.t + 0.2) { tx = mine.x; tz = mine.z; sprint = true; }
  }
  // saída contra 1x1 dentro da área
  if (carrier && carrier.team !== t && inArea(carrier.pos.x, carrier.pos.z, sg, 1) && dB < 7) {
    tx = lerp(tx, carrier.pos.x, 0.45); tz = lerp(tz, carrier.pos.z, 0.45); sprint = true;
  }
  steerTo(k, tx, tz, { stop: 0.08, sprint: sprint || Math.hypot(tx - k.pos.x, tz - k.pos.z) > 2 });
  k.faceAngle = Math.atan2(b.z - k.pos.z, b.x - k.pos.x);
}

function setpieceMove(m, p) {
  const s = m.spSpots?.get(p);
  if (s) steerTo(p, s.x, s.z, { stop: 0.3, speedMul: 0.8 });
  else { p.want.x = p.want.z = 0; }
  faceBall(p, m.ball, true);
}

export function teamAI(m, team, dt) {
  const b = m.ball;
  const opp = m.other(team);
  const poss = m.possTeam();
  const inPoss = poss === team;
  const loose = !poss;
  let chaser = null;
  if (loose && m.phase === 'play') {
    const bi = m.bestInterceptor(team, team.human ? team.controlled : null);
    if (bi) {
      chaser = bi.p;
      if (team.human && team.controlled) {
        const ct = m.interceptFor(team.controlled).t;
        if (ct < bi.t + 0.25) chaser = null;
      }
    }
  }
  let def = null;
  if (poss === opp && m.phase === 'play') def = chooseDefense(m, team);
  for (const p of team.players) {
    if (!p.active()) continue;
    p.ai.tackleCD -= dt;
    if (team.human && p === team.controlled && !m.demo && (m.phase === 'play' || m.phase === 'setpiece')) continue;
    p.ai.jockey = false;
    if (p.isGK) { gkAI(m, p, dt); continue; }
    if (m.phase === 'setpiece') {
      if (m.sp && p === m.sp.taker) continue;
      setpieceMove(m, p); continue;
    }
    if (m.phase === 'goal') {
      const sc = m.lastGoal?.scorer;
      if (p === sc) { steerTo(p, sc.team.oppGoalX * 0.55, Math.sign(p.pos.z || 1) * (HW + 0.3), { sprint: true }); p.faceAngle = null; }
      else if (sc && p.team === sc.team) steerTo(p, sc.pos.x, sc.pos.z, { stop: 1.4, sprint: true });
      else { const s = roleSpot(m, p, false, 0, 0); steerTo(p, s.x, s.z, { speedMul: 0.35 }); }
      continue;
    }
    if (m.phase !== 'play') {
      const s = roleSpot(m, p, inPoss);
      steerTo(p, s.x, s.z, { speedMul: 0.45, stop: 0.6 });
      faceBall(p, b, true);
      continue;
    }
    if (b.owner === p) { carrierAI(m, p, dt); continue; }
    if (b.lastKick.intended === p && !b.owner && !b.holder) {
      const ic = m.interceptFor(p);
      steerTo(p, ic.x, ic.z, { sprint: true, stop: 0.12 });
      faceBall(p, b, true);
      continue;
    }
    if (p === chaser) {
      const ic = m.interceptFor(p);
      steerTo(p, ic.x, ic.z, { sprint: true, stop: 0.05 });
      continue;
    }
    if (inPoss || (loose && b.lastTouch?.team === team)) attackMove(m, p, dt);
    else if (def && p === def.presser) pressMove(m, p, b.owner || b.holder, dt);
    else if (def && def.marks.has(p)) markMove(m, p, def.marks.get(p));
    else {
      const s = roleSpot(m, p, false);
      steerTo(p, s.x, s.z, { stop: 0.4 });
      faceBall(p, b);
    }
  }
}
