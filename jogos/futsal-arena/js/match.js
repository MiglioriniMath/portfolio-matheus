import { Player, applyPose, animatePlayer, POSE_LEN, buildPlayerMesh } from './player.js';
import { Ball, integrate, predictPath, speedForDistance } from './ball.js';
import { teamAI, steerTo, bestPassOption, pressMove, roleSpot, laneRisk } from './ai.js';
import { HL, HW, GOAL_HW, GOAL_H, R, GRAV, JOG, SPRINT, ALLY, DIFFS, makeRoster, colorDist, AREA_R, SP_DIST, CENTER_R, PEN_DIST, PEN2_DIST } from './config.js';
import { clamp, lerp, rand, gauss, angNorm, inArea, norm } from './utils.js';

const SP_LABEL = {
  kickoff: 'Saída de bola', kickin: 'Lateral', corner: 'Escanteio', goalclear: 'Tiro de meta',
  freekick: 'Tiro livre direto', ifk: 'Tiro livre indireto', penalty: 'Pênalti!', fk10: 'Tiro livre sem barreira',
};
const PASS_KINDS = ['ground', 'through', 'lob', 'throw', 'punt'];

class Team {
  constructor(m, def, kit, gkKit, idx, dir, human, diff) {
    Object.assign(this, { m, def, kit, gkKit, idx, dir, human, diff });
    this.name = def.name; this.short = def.short;
    this.score = 0; this.fouls = 0; this.controlled = null; this.pressMate = false;
    this.speedMul = human ? 1 : diff.speed;
    this.stats = { shots: 0, onTarget: 0, fouls: 0, corners: 0, passes: 0, passOk: 0, poss: 0, saves: 0 };
    const ros = makeRoster(def);
    this.bench = ros.field.slice(4);
    this.players = [new Player(this, ros.gk, 0, gkKit)];
    for (let i = 0; i < 4; i++) this.players.push(new Player(this, ros.field[i], i + 1, kit));
    for (const p of this.players) m.world.scene.add(p.mesh);
  }
  get ownGoalX() { return -this.dir * HL; }
  get oppGoalX() { return this.dir * HL; }
  get gk() { return this.players[0]; }
  diffAI() { return this.human ? ALLY : this.diff; }
}

export class Match {
  constructor(o) {
    Object.assign(this, { world: o.world, input: o.input, sfx: o.sfx, hud: o.hud, cam: o.cam });
    this.demo = !!o.demo;
    if (this.demo) { const no = () => {}; this.hud = { banner: no, toast: no, setFade: no, showReplay: no, showInterval: no }; }
    this.halfLen = o.halfLen || 240;
    this.diff = o.diff || DIFFS.pro;
    const A = o.home, B = o.away;
    const kitA = A.home;
    let kitB = B.home;
    if (colorDist(kitA.shirt, kitB.shirt) < 150) kitB = B.away;
    let gkA = A.gk, gkB = B.gk;
    if (colorDist(gkA.shirt, kitB.shirt) < 140) gkA = { ...gkA, shirt: '#8a8f99', socks: '#8a8f99' };
    if (colorDist(gkB.shirt, kitA.shirt) < 140 || colorDist(gkB.shirt, gkA.shirt) < 110) gkB = { ...gkB, shirt: '#2b2b2b', socks: '#2b2b2b', num: '#ffffff' };
    this.ball = new Ball(this.world.scene);
    this.teams = [new Team(this, A, kitA, gkA, 0, 1, !this.demo, this.diff), new Team(this, B, kitB, gkB, 1, -1, false, this.diff)];
    this.humanTeam = this.demo ? null : this.teams[0];
    this.all = [...this.teams[0].players, ...this.teams[1].players];
    this.world.setCrowdColors(kitA.shirt, kitB.shirt);
    this.path = Array.from({ length: 75 }, () => ({ x: 0, y: 0, z: 0, t: 0 }));
    this.tmpPath = Array.from({ length: 60 }, () => ({ x: 0, y: 0, z: 0, t: 0 }));
    this.time = 0; this.phase = 'setpiece'; this.phaseT = 0; this.clock = this.halfLen; this.half = 1;
    this.kickId = 0; this.lastSqueak = 0; this.switchT = 0; this.charge = 0; this.chargeKind = '';
    this.pressCtx = {}; this.lastStickT = 0; this.humanDive = null; this.humanDiveT = -9; this.frame = 0;
    this.fade = null; this.lastGoal = null; this.nextKickoff = null;
    this.firstKick = Math.random() < 0.5 ? 0 : 1;
    this.recN = 210; this.recStride = 7 + this.all.length * POSE_LEN;
    this.rec = new Float32Array(this.recN * this.recStride); this.recI = 0; this.recAcc = 0;
    this.tmpPose = new Float32Array(POSE_LEN);
    this.setupSetpiece({ type: 'kickoff', team: this.teams[this.firstKick] }, this.demo ? 1 : 2.4);
    if (!this.demo) this.hud.banner('Rolou a bola!', `${this.teams[0].name} × ${this.teams[1].name}`);
  }

  dispose() {
    const s = this.world.scene;
    for (const p of this.all) { s.remove(p.mesh); disposeMesh(p.mesh); }
    s.remove(this.ball.mesh, this.ball.shadow);
    this.cam.override = null;
  }

  other(t) { return t === this.teams[0] ? this.teams[1] : this.teams[0]; }
  possTeam() { const b = this.ball; return b.owner ? b.owner.team : b.holder ? b.holder.team : null; }
  setControlled(t, p) { if (t.controlled !== p) { t.controlled = p; this.switchT = this.time; if (p) p.buffer = null; } return p; }
  closestTo(t, x, z) {
    let best = null, bd = 1e9;
    for (const p of t.players) {
      if (!p.active() || p.isGK) continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ---------- previsão / interceptação ----------
  updatePath() {
    this.frame++;
    const b = this.ball;
    if (!b.owner && !b.holder) predictPath(b, this.path);
    else for (const o of this.path) { o.x = b.x; o.y = b.y; o.z = b.z; }
  }
  interceptFor(p) {
    const c = p.ai.ic;
    if (c && c.f === this.frame) return c;
    const b = this.ball;
    let res = null;
    const vmax = p.maxSpeed(true);
    if (b.owner || b.holder) {
      const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
      res = { x: b.x, z: b.z, t: d / vmax };
    } else {
      const hMax = p.isGK ? 2.3 : 1.7;
      for (const pt of this.path) {
        if (pt.y > hMax) continue;
        const d = Math.hypot(pt.x - p.pos.x, pt.z - p.pos.z) - 0.45;
        const tt = d <= 0 ? 0 : d / vmax + 0.15;
        if (tt <= pt.t) { res = { x: pt.x, z: pt.z, t: pt.t }; break; }
      }
      if (!res) {
        const L = this.path[this.path.length - 1];
        const d = Math.hypot(L.x - p.pos.x, L.z - p.pos.z);
        res = { x: L.x, z: L.z, t: Math.max(L.t, d / vmax + 0.15) };
      }
    }
    res.x = clamp(res.x, -HL - 0.8, HL + 0.8); res.z = clamp(res.z, -HW - 0.8, HW + 0.8);
    res.f = this.frame; p.ai.ic = res;
    return res;
  }
  bestInterceptor(team, excl) {
    let best = null;
    for (const p of team.players) {
      if (!p.active() || p.isGK || p === excl) continue;
      if (['fall', 'getup', 'slide'].includes(p.state)) continue;
      const ic = this.interceptFor(p);
      if (!best || ic.t < best.t) best = { p, t: ic.t, x: ic.x, z: ic.z };
    }
    return best;
  }
  pathCross(x, sg) {
    const b = this.ball;
    if (sg * b.x >= sg * x) return null;
    for (const pt of this.path) if (sg * pt.x >= sg * x) return pt;
    return null;
  }
  pressureOn(p) {
    let md = 9;
    for (const o of this.other(p.team).players) if (o.active()) md = Math.min(md, Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z));
    return clamp(1 - (md - 0.8) / 2.2, 0, 1);
  }

  // ---------- loop ----------
  update(dt) {
    this.updateFade(dt);
    if (this.phase === 'replay') { this.updateReplay(dt); return; }
    if (this.phase === 'interval' || this.phase === 'end') return;
    this.time += dt; this.phaseT += dt;
    if (!this.demo && this.input.pressed('camera')) this.hud.toast('Câmera: ' + this.cam.cycle());
    this.updatePath();
    if (this.humanTeam && (this.phase === 'play' || this.phase === 'setpiece')) this.updateHuman(dt);
    for (const t of this.teams) teamAI(this, t, dt);
    for (const p of this.all) if (p.active()) this.stepPlayer(p, dt);
    this.separate();
    if (this.phase === 'setpiece' && this.sp) this.enforceSetpiece();
    this.stepBall(dt);
    this.updatePhase(dt);
    for (const p of this.all) { animatePlayer(p, dt, this.ball); applyPose(p.mesh, p.pose); }
    this.ball.syncMesh(dt);
    this.record(dt);
    // posse e fôlego do banco
    const pt = this.possTeam() || this.ball.lastTouch?.team;
    if (pt && this.phase === 'play') pt.stats.poss += dt;
    for (const t of this.teams) for (const id of t.bench) id.stamina = Math.min(1, id.stamina + dt * 0.012);
    this.world.excite = this.excitement();
    this.sfx.setExcitement(this.world.excite, this.demo);
    this.goalCam();
  }

  updatePhase(dt) {
    const sp = this.sp;
    if (this.phase === 'setpiece' && sp) {
      sp.t += dt;
      const live = sp.t - sp.prep;
      if (sp.timed && live > 0) {
        sp.left = sp.limit - live;
        if (sp.left <= 0) this.fourSeconds();
      } else sp.left = null;
      if (live > (sp.cpuDelay || 1) && (!sp.team.human || this.demo) && this.phase === 'setpiece') this.cpuTaker();
    } else if (this.phase === 'play') {
      this.clock -= dt;
      for (const p of this.all) if (p.sentOff > 0) { p.sentOff -= dt; if (p.sentOff <= 0) this.returnFromRed(p); }
      if (this.clock <= 0) { this.clock = 0; this.endHalf(); }
    } else if (this.phase === 'stopped') {
      if (this.phaseT > 1.5) this.fadeTo(() => this.setupSetpiece(this.nextSp));
    } else if (this.phase === 'goal') {
      if (this.phaseT > 3.3) this.fadeTo(() => { if (!this.startReplay()) this.setupSetpiece({ type: 'kickoff', team: this.nextKickoff }, 1.5); });
    }
  }

  fadeTo(cb) { if (!this.fade) this.fade = { t: 0, cb, done: false }; }
  updateFade(dt) {
    const f = this.fade;
    if (!f) return;
    f.t += dt;
    if (!f.done) {
      this.hud.setFade(Math.min(1, f.t / 0.28));
      if (f.t >= 0.28) { f.done = true; f.t = 0; f.cb(); }
    } else {
      this.hud.setFade(1 - Math.min(1, f.t / 0.35));
      if (f.t >= 0.35) { this.hud.setFade(0); this.fade = null; }
    }
  }

  // ---------- jogador humano ----------
  updateHuman(dt) {
    const t = this.humanTeam, inp = this.input, b = this.ball, sp = this.sp;
    const sx = inp.stick.x, sy = inp.stick.y, sm = Math.hypot(sx, sy);
    const sdir = sm > 0.22 ? { x: sx / sm, z: sy / sm } : null;
    if (sdir) this.lastStickT = this.time;
    const myBall = b.owner && b.owner.team === t ? b.owner : b.holder && b.holder.team === t ? b.holder : null;
    let c = t.controlled;
    if (myBall) c = myBall;
    if (this.phase === 'setpiece' && sp) {
      if (sp.team === t) c = sp.taker;
      else if (sp.type === 'penalty' || sp.type === 'fk10') c = t.gk;
    }
    const diving = this.humanDive === t.gk && (this.phase === 'setpiece' || this.time - this.humanDiveT < 1.3);
    if (diving) c = t.gk;
    if (!c || !c.active() || (c.isGK && c !== myBall && !diving)) c = this.closestTo(t, b.x, b.z);
    this.setControlled(t, c);
    if (!c) return;
    const hasBall = b.owner === c || b.holder === c;
    const frozen = this.phase === 'setpiece' && sp && sp.taker === c;
    const poss = this.possTeam();
    const oppHas = poss === this.other(t);
    const loose = !poss;
    let incoming = false;
    if (!hasBall && loose && this.phase === 'play') {
      if (b.lastKick.intended === c) incoming = true;
      else { const bi = this.bestInterceptor(t); incoming = !!bi && bi.p === c && bi.t < 1.5; }
    }
    c.ai.jockey = false;
    for (const k of ['pass', 'shoot', 'through', 'lob', 'skill', 'switch']) if (inp.pressed(k)) this.pressCtx[k] = hasBall || incoming ? 'atk' : 'def';

    // movimento
    if (frozen) {
      c.want.x = c.want.z = 0;
      c.faceAngle = sdir ? Math.atan2(sdir.z, sdir.x) : null;
    } else if (diving && this.phase === 'setpiece') {
      c.want.x = 0; c.want.z = sdir ? sdir.z * 2 : 0;
      c.faceAngle = Math.sign(t.ownGoalX) > 0 ? Math.PI : 0;
    } else if (!['fall', 'getup', 'dive', 'down', 'slide'].includes(c.state)) {
      let auto = false;
      if (!sdir && incoming) {
        const ic = this.interceptFor(c);
        steerTo(c, ic.x, ic.z, { sprint: true, stop: 0.1 }); auto = true;
      }
      if (!auto && oppHas && inp.down('shoot') && this.pressCtx.shoot === 'def') {
        const car = b.owner || b.holder;
        if (car && !car.isGK) {
          pressMove(this, c, car, dt, false); auto = true;
          if (Math.hypot(car.pos.x - c.pos.x, car.pos.z - c.pos.z) < 1.4 && c.ai.tackleCD <= 0 && c.state === 'run' && inp.heldTime('shoot') > 0.25) this.tryTackle(c, 'stand');
        }
      }
      if (!auto) {
        if (sdir) {
          const run = inp.down('sprint');
          const v = c.maxSpeed(run) * Math.min(1, sm * 1.15) * (hasBall ? 0.95 : 1);
          c.want.x = sdir.x * v; c.want.z = sdir.z * v; c.sprint = run;
        } else { c.want.x = c.want.z = 0; c.sprint = false; }
        c.faceAngle = null;
      }
    }

    // ações
    const pw = k => clamp(inp.heldTime(k) / 0.9, 0, 1);
    if (hasBall && (this.phase === 'play' || frozen)) {
      const aim = sdir || null;
      if (b.holder === c) {
        if (inp.released('pass') || inp.released('through')) this.pass(c, 'throw', aim, pw(inp.released('pass') ? 'pass' : 'through'));
        else if (inp.released('lob') || inp.released('shoot')) this.pass(c, 'punt', aim, pw(inp.released('lob') ? 'lob' : 'shoot'));
      } else {
        const act = k => inp.released(k) && this.pressCtx[k] !== 'def';
        if (act('shoot')) this.humanShot(c, sdir, clamp(inp.heldTime('shoot') / 0.95, 0.06, 1));
        else if (act('pass')) this.pass(c, 'ground', aim, pw('pass'));
        else if (act('through')) this.pass(c, 'through', aim, pw('through'));
        else if (act('lob')) this.humanLob(c, sdir, pw('lob'));
        else if (inp.pressed('skill') && !frozen) this.skillMove(c, sdir);
        else if (c.buffer && this.time - c.buffer.t < 0.6) {
          const bf = c.buffer; c.buffer = null;
          if (bf.kind === 'shoot') this.humanShot(c, bf.dir, bf.power);
          else if (bf.kind === 'lob') this.humanLob(c, bf.dir, bf.power);
          else this.pass(c, bf.kind === 'pass' ? 'ground' : 'through', bf.dir, bf.power);
        }
      }
      const charging = ['shoot', 'pass', 'through', 'lob'].find(k => inp.down(k) && this.pressCtx[k] !== 'def');
      this.charge = charging ? clamp(inp.heldTime(charging) / (charging === 'shoot' ? 0.95 : 0.9), 0, 1) : 0;
      this.chargeKind = charging || '';
    } else {
      this.charge = 0;
      if (diving) {
        if ((inp.pressed('shoot') || inp.pressed('pass') || inp.pressed('skill')) && c.state === 'run') {
          const lat = sdir ? sdir.z * 2.0 - c.pos.z : 0;
          if (sdir && Math.abs(sdir.z) > 0.3) this.gkDive(c, lat, sdir.x * Math.sign(c.team.ownGoalX) > 0.4 ? 1.6 : 0.8, 0.3);
        }
      } else if (incoming) {
        for (const k of ['shoot', 'pass', 'through', 'lob']) {
          if (inp.released(k) && this.pressCtx[k] === 'atk') c.buffer = { kind: k, power: k === 'shoot' ? clamp(inp.heldTime(k) / 0.95, 0.06, 1) : pw(k), t: this.time, dir: sdir };
        }
        const ch = ['shoot', 'pass', 'through', 'lob'].find(k => inp.down(k) && this.pressCtx[k] === 'atk');
        this.charge = ch ? clamp(inp.heldTime(ch) / 0.95, 0, 1) : 0; this.chargeKind = ch || '';
      } else if (this.phase === 'play') {
        if (inp.pressed('switch') || inp.pressed('pass')) this.manualSwitch(t, oppHas);
        if (inp.pressed('shoot')) {
          const tx = b.owner ? b.owner.pos.x : b.x, tz = b.owner ? b.owner.pos.z : b.z;
          if (Math.hypot(tx - c.pos.x, tz - c.pos.z) < 1.9) this.tryTackle(c, 'stand');
        }
        if (inp.pressed('skill') && Math.hypot(b.x - c.pos.x, b.z - c.pos.z) < 4.5) this.tryTackle(c, 'slide');
      }
      t.pressMate = inp.down('through') && oppHas && this.pressCtx.through === 'def';
    }

    // troca automática
    if (this.phase === 'play' && this.time - this.switchT > 0.7 && !hasBall) {
      if (loose && !incoming) {
        const bi = this.bestInterceptor(t);
        const ic = this.interceptFor(c);
        if (bi && bi.p !== c && bi.t + 0.45 < ic.t) this.setControlled(t, bi.p);
      } else if (oppHas && this.time - this.lastStickT > 0.5) {
        const car = b.owner || b.holder;
        const dc = Math.hypot(car.pos.x - c.pos.x, car.pos.z - c.pos.z);
        const near = this.closestTo(t, car.pos.x, car.pos.z);
        if (near && near !== c && dc > 11 && Math.hypot(car.pos.x - near.pos.x, car.pos.z - near.pos.z) < dc - 5) this.setControlled(t, near);
      }
    }
  }

  manualSwitch(t, oppHas) {
    const b = this.ball, c = t.controlled;
    const car = b.owner || b.holder;
    let best = null, bs = 1e9;
    for (const p of t.players) {
      if (!p.active() || p.isGK || p === c) continue;
      let s;
      if (oppHas && car) {
        const g = norm(t.ownGoalX - car.pos.x, -car.pos.z);
        s = Math.hypot(car.pos.x + g.x * 1.5 - p.pos.x, car.pos.z + g.z * 1.5 - p.pos.z);
      } else s = this.interceptFor(p).t * 6;
      if (s < bs) { bs = s; best = p; }
    }
    if (best) this.setControlled(t, best);
  }

  humanShot(c, sdir, power) {
    const aim = sdir && Math.abs(sdir.z) > 0.3 ? sdir.z * 1.08 : null;
    this.shoot(c, aim, power, 'normal');
  }
  humanLob(c, sdir, power) {
    const t = c.team;
    const g = norm(t.oppGoalX - c.pos.x, -c.pos.z);
    const dg = Math.hypot(t.oppGoalX - c.pos.x, c.pos.z);
    const f = sdir || c.facingVec();
    if (dg < 17 && f.x * g.x + f.z * g.z > 0.55 && this.phase === 'play') this.shoot(c, sdir && Math.abs(sdir.z) > 0.3 ? sdir.z * 1.2 : null, 0.5, 'chip');
    else this.pass(c, 'lob', sdir, power);
  }

  // ---------- ações com bola ----------
  pickReceiver(p, dir, kind) {
    let best = null, bs = 1e9;
    for (const q of p.team.players) {
      if (q === p || !q.active() || q.isGK) continue;
      const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.4) continue;
      const ang = Math.acos(clamp((dx * dir.x + dz * dir.z) / d, -1, 1));
      if (ang > 1.25) continue;
      let s = ang * 2.4 + d * 0.045 + laneRisk(this, p.team, p.pos.x, p.pos.z, q.pos.x, q.pos.z) * 0.35;
      if (kind === 'through' && (q.pos.x - p.pos.x) * p.team.dir > 0) s -= 0.4;
      if (s < bs) { bs = s; best = q; }
    }
    return best;
  }

  pass(p, kind, dir, power = 0.3, forced = null) {
    const b = this.ball, t = p.team;
    if (b.owner !== p && b.holder !== p) return false;
    const fromHands = b.holder === p;
    const f = dir || p.facingVec();
    const recv = forced || this.pickReceiver(p, f, kind);
    let tx, tz;
    if (recv) {
      const d0 = Math.hypot(recv.pos.x - b.x, recv.pos.z - b.z);
      if (kind === 'through') {
        let rx = t.dir * 0.75 + f.x * 0.55, rz = f.z * 0.55 + recv.vel.z * 0.05;
        const n = norm(rx, rz);
        const lead = 3.5 + power * 4.5;
        tx = clamp(recv.pos.x + n.x * lead, -HL + 0.8, HL - 0.8);
        tz = clamp(recv.pos.z + n.z * lead, -HW + 0.6, HW - 0.6);
        recv.ai.run = { x: tx, z: tz }; recv.ai.runT = 2.2;
      } else {
        const est = d0 / (kind === 'lob' || kind === 'punt' ? 11 : 13);
        tx = recv.pos.x + recv.vel.x * est * 0.85; tz = recv.pos.z + recv.vel.z * est * 0.85;
      }
    } else {
      const L = 8 + power * 11;
      tx = b.x + f.x * L; tz = b.z + f.z * L;
    }
    let dx = tx - b.x, dz = tz - b.z;
    const d = Math.hypot(dx, dz) || 1;
    const errMul = t.human ? 1 : t.diffAI().err;
    let sd = (0.012 + (1 - p.ident.pass / 100) * 0.05 + this.pressureOn(p) * 0.03 + (kind === 'lob' || kind === 'punt' ? 0.02 : 0)) * errMul;
    if (fromHands) sd *= 0.6;
    const ang = Math.atan2(dz, dx) + gauss() * sd;
    dx = Math.cos(ang); dz = Math.sin(ang);
    const y0 = fromHands ? 1.0 : R;
    let vh, vy = 0;
    if (kind === 'lob' || kind === 'punt') {
      const dd = kind === 'punt' && !recv ? Math.max(d, 16 + power * 12) : d;
      vh = kind === 'punt' ? clamp(7 + dd * 0.4, 9, 19) : clamp(5 + dd * 0.32, 6.5, 15);
      const tf = (dd / vh) * (1 + dd * 0.012);
      vy = (0.5 * GRAV * tf * tf - (y0 - R)) / tf;
    } else {
      const vArr = kind === 'through' ? 5.5 + power * 2 : 7 + power * 3.5;
      vh = speedForDistance(d, vArr) * (1 + gauss() * 0.04 * errMul);
      vh = clamp(vh, 8, kind === 'throw' ? 18 : 23);
      if (kind === 'throw') { vh *= 0.95; vy = 0.6; }
    }
    this.kick(p, dx * vh, vy, dz * vh, 0, kind, recv);
    if (fromHands) b.y = y0;
    t.stats.passes++;
    if (t.human && recv && !this.demo) this.setControlled(t, recv);
    return true;
  }

  shoot(p, aimZ, power, kind = 'normal') {
    const b = this.ball, t = p.team;
    if (b.owner !== p) return;
    const gx = t.oppGoalX;
    let tz;
    if (aimZ == null) {
      const k = this.other(t).gk;
      const side = Math.abs(p.pos.z) > 1.3 ? -Math.sign(p.pos.z) : k.pos.z > 0 ? -1 : 1;
      tz = side * 1.0;
    } else tz = clamp(aimZ, -1.35, 1.35);
    const dx0 = gx - b.x, dz0 = tz - b.z, d = Math.hypot(dx0, dz0);
    const errMul = (t.human ? 1 : t.diffAI().err) * (0.7 + power * 0.6);
    const f = p.facingVec();
    const bodyOff = Math.acos(clamp((f.x * dx0 + f.z * dz0) / d, -1, 1));
    let sd = (0.016 + (1 - p.ident.shot / 100) * 0.06 + this.pressureOn(p) * 0.04 + (p.speed() / SPRINT) * 0.02 + (bodyOff > 1.3 ? 0.05 : 0)) * errMul;
    let speed, vy, spin = 0;
    let ang = Math.atan2(dz0, dx0) + gauss() * sd;
    if (kind === 'chip') {
      const vh = clamp(d * 0.72, 7, 12.5);
      const tf = (d / vh) * (1 + d * 0.01);
      vy = (1.45 - R + 0.5 * GRAV * tf * tf) / tf + gauss() * sd * 4;
      speed = vh;
    } else {
      speed = (14.5 + power * 14) * (0.86 + (p.ident.shot / 100) * 0.18);
      const ty = 0.25 + power * 1.05 + (power > 0.86 ? (power - 0.86) * 4 : 0);
      const tf = d / (speed * 0.88);
      vy = (ty - R + 0.5 * GRAV * tf * tf) / tf + gauss() * sd * speed * 0.5;
      if (power < 0.45 && d > 6) {
        // chute colocado com curva (efeito Magnus)
        const s = Math.random() < 0.5 ? 1 : -1, a = 0.035;
        ang += a * s;
        spin = s * (2 * a * speed) / (0.0105 * d) * 0.9;
      }
    }
    this.kick(p, Math.cos(ang) * speed, vy, Math.sin(ang) * speed, spin, 'shot', null);
    t.stats.shots++;
    predictPath(b, this.tmpPath);
    const sg = Math.sign(gx);
    const gl = this.tmpPath.find(pt => sg * pt.x >= HL);
    if (gl && Math.abs(gl.z) < GOAL_HW && gl.y < GOAL_H) { t.stats.onTarget++; b.lastKick.onTarget = true; }
  }

  kick(p, vx, vy, vz, spin, kind, intended) {
    const b = this.ball;
    const wasHolder = b.holder === p;
    const wasSet = this.phase === 'setpiece' && this.sp && this.sp.taker === p;
    b.owner = null; b.holder = null;
    b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin || 0;
    if (b.y < R) b.y = R;
    b.lastTouch = p;
    b.lastKick = { by: p, team: p.team, kind, t: this.time, intended: intended || null, id: ++this.kickId, saveRolled: false, saved: false };
    p.touchCD = 0.3;
    p.state = wasHolder ? 'throw' : 'kick'; p.stateT = 0;
    p.anim.kickSide = Math.random() < 0.8 ? 1 : -1;
    this.sfx.kick(clamp(Math.hypot(vx, vy, vz) / 26, 0.15, 1));
    if (wasSet) {
      const s = this.sp;
      b.restart = { team: p.team, taker: p, indirect: ['kickin', 'goalclear', 'ifk'].includes(s.type), touched: false, type: s.type };
      this.sp = null; this.spSpots = null;
      this.phase = 'play'; this.phaseT = 0;
      this.humanDiveT = this.time;
    } else if (b.restart && p !== b.restart.taker) b.restart.touched = true;
  }

  skillMove(p, dir) {
    if (p.state !== 'run' || this.ball.owner !== p) return;
    const a = dir ? Math.atan2(dir.z, dir.x) : p.facing + Math.PI;
    p.state = 'skill'; p.stateT = 0; p.facing = a;
    const sp = Math.max(p.speed() * 0.7, 3.8);
    p.vel.x = Math.cos(a) * sp; p.vel.z = Math.sin(a) * sp;
    for (const o of this.other(p.team).players) {
      if (!o.active() || o.isGK) continue;
      const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
      if (d < 2.4 && o.state === 'run' && Math.random() < 0.3 + (p.ident.drib / 100) * 0.5 - (o.ident.def / 100) * 0.25) { o.state = 'beaten'; o.stateT = 0; }
    }
    this.sfx.squeak();
  }

  tryTackle(p, kind) {
    if (p.state !== 'run' || p.ai.tackleCD > 0 || this.phase !== 'play') return;
    const b = this.ball;
    p.state = kind === 'slide' ? 'slide' : 'tackle'; p.stateT = 0; p.resolved = false;
    p.ai.tackleCD = kind === 'slide' ? 1.5 : 0.8;
    p.facing = Math.atan2(b.z - p.pos.z, b.x - p.pos.x);
    if (kind === 'slide') {
      const f = p.facingVec(); p.slideDir = f;
      const s = Math.max(p.speed(), 6.5); p.vel.x = f.x * s; p.vel.z = f.z * s;
      this.sfx.squeak();
    }
  }

  resolveTackle(p) {
    const st = p.state, T = p.stateT;
    const win = st === 'tackle' ? T > 0.06 && T < 0.3 : T > 0.05 && T < 0.6;
    if (!win || p.resolved || this.phase !== 'play') return;
    const f = p.facingVec();
    const fx = p.pos.x + f.x * (st === 'tackle' ? 0.62 : 0.85), fz = p.pos.z + f.z * (st === 'tackle' ? 0.62 : 0.85);
    const b = this.ball;
    const reach = st === 'tackle' ? 0.72 : 0.78;
    const db = Math.hypot(b.x - fx, b.z - fz);
    if (b.owner && b.owner.team !== p.team && db < reach && b.y < 0.7) {
      const c = b.owner;
      p.resolved = true;
      const to = norm(p.pos.x - c.pos.x, p.pos.z - c.pos.z), cf = c.facingVec();
      const behind = cf.x * to.x + cf.z * to.z < -0.35;
      let ps = 0.52 + (p.ident.def - c.ident.drib) / 110 + (st === 'slide' ? 0.12 : 0) - (behind ? 0.12 : 0) - (c.state === 'skill' ? 0.35 : 0);
      if (!p.team.human) ps += (p.team.diffAI().tackle - 1) * 0.15;
      ps = clamp(ps, 0.1, 0.9);
      const won = Math.random() < ps;
      let pf = (behind ? 0.28 : 0.025) + (st === 'slide' ? 0.2 : 0) + (won ? 0 : 0.05);
      if (Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) > 1.25) pf *= 0.3;
      if (Math.random() < pf) { this.foul(p, c, { slide: st === 'slide', behind }); return; }
      if (won) {
        if (st === 'tackle' && Math.random() < 0.5) { b.owner = p; b.lastTouch = p; this.onPossession(p); }
        else {
          b.owner = null; const s = rand(3, 6.5);
          b.vx = f.x * s + gauss() * 1.2; b.vz = f.z * s + gauss() * 1.2; b.vy = rand(0, 1.2);
          b.lastTouch = p; b.lastKick = { by: p, team: p.team, kind: 'tackle', t: this.time, intended: null, id: ++this.kickId };
          if (b.restart) b.restart.touched = true;
        }
        c.touchCD = 0.4; this.sfx.kick(0.3);
      } else { p.state = 'beaten'; p.stateT = 0; }
    } else if (!b.owner && !b.holder && db < reach && b.y < 0.6 && p.touchCD <= 0) {
      p.resolved = true;
      if (st === 'tackle') { b.owner = p; b.lastTouch = p; this.onPossession(p); }
      else {
        b.vx = f.x * 5.5; b.vz = f.z * 5.5; b.lastTouch = p;
        b.lastKick = { by: p, team: p.team, kind: 'tackle', t: this.time, intended: null, id: ++this.kickId };
        if (b.restart) b.restart.touched = true;
      }
    } else if (st === 'slide') {
      for (const o of this.other(p.team).players) {
        if (!o.active() || o.state === 'fall') continue;
        if (Math.hypot(o.pos.x - fx, o.pos.z - fz) < 0.55) {
          p.resolved = true;
          if (b.owner === o || Math.hypot(b.x - o.pos.x, b.z - o.pos.z) < 2.5) this.foul(p, o, { slide: true });
          return;
        }
      }
    }
  }

  foul(off, vic, o = {}) {
    if (this.phase !== 'play') return;
    const t = off.team, vt = vic.team, b = this.ball;
    t.fouls++; t.stats.fouls++;
    vic.state = 'fall'; vic.stateT = 0; vic.vel.multiplyScalar(0.3);
    const loc = { x: vic.pos.x, z: vic.pos.z };
    const sg = Math.sign(t.ownGoalX);
    let sp, label = 'Falta!';
    if (inArea(loc.x, loc.z, sg)) { sp = { type: 'penalty', team: vt }; label = 'Pênalti!'; }
    else if (t.fouls >= 6) {
      const near = HL - sg * loc.x < PEN2_DIST;
      sp = near ? { type: 'fk10', team: vt, x: loc.x, z: loc.z } : { type: 'fk10', team: vt, x: sg * (HL - PEN2_DIST), z: 0 };
      label = `${t.fouls}ª falta acumulada!`;
    } else sp = { type: 'freekick', team: vt, x: loc.x, z: loc.z };
    let sub = `${t.short} · ${t.fouls}ª falta acumulada`;
    if (t.fouls === 5) sub += ' — a próxima é tiro livre sem barreira';
    if (sp.type === 'fk10') sub = `${t.short} estourou o limite: tiro livre direto sem barreira`;
    this.stop(label, sp, sub);
    const pc = o.slide ? 0.3 : o.behind ? 0.22 : 0.05;
    if (Math.random() < pc) this.card(off);
  }

  card(p) {
    p.yellow++;
    if (p.yellow < 2) { this.hud.toast(`<i class="cardy"></i>Amarelo · ${p.ident.name} (${p.team.short})`); return; }
    p.sentOff = 120;
    this.hud.toast(`<i class="cardr"></i>Expulso · ${p.ident.name} — ${p.team.short} com um a menos por 2 min`, 3500);
    p.pos.set(0, 0, HW + 4); p.vel.set(0, 0, 0);
    if (this.ball.owner === p) this.ball.owner = null;
    if (p.team.controlled === p) p.team.controlled = null;
  }

  returnFromRed(p) {
    p.sentOff = 0;
    const t = p.team;
    const id = t.bench.sort((a, b) => b.stamina - a.stamina).find(x => x.pos === p.ident.pos) || t.bench[0];
    if (id) { t.bench.splice(t.bench.indexOf(id), 1); this.swapIdent(p, id, false); }
    p.yellow = 0; p.state = 'run';
    p.pos.set(-t.dir * 7.5, 0, HW + 0.4);
    this.hud.toast(`${t.short} volta a ter 5 em quadra (${p.ident.name})`);
  }

  swapIdent(p, id, toBench = true) {
    p.ident.stamina = p.stamina;
    if (toBench) p.team.bench.push(p.ident);
    p.ident = id; p.stamina = id.stamina;
    const s = this.world.scene;
    s.remove(p.mesh); disposeMesh(p.mesh);
    p.mesh = buildPlayerMesh(p.kit, id, p.isGK); s.add(p.mesh);
  }

  autoSubs() {
    for (const t of this.teams) {
      let n = 0;
      for (const p of t.players) {
        if (n >= 2 || p.isGK || !p.active() || p.stamina > 0.45) continue;
        const cands = t.bench.filter(i => i.stamina > 0.7).sort((a, b) => (b.pos === p.ident.pos) - (a.pos === p.ident.pos) || b.stamina - a.stamina);
        const id = cands[0];
        if (!id) continue;
        const out = p.ident;
        t.bench.splice(t.bench.indexOf(id), 1);
        this.swapIdent(p, id);
        n++;
        if (!this.demo) this.hud.toast(`Substituição ${t.short}: sai ${out.num} ${out.name}, entra ${id.num} ${id.name}`);
      }
    }
  }

  gkDive(k, lat, y, tt) {
    if (k.state !== 'run' && k.state !== 'hold') return;
    k.state = 'dive'; k.stateT = 0;
    const sgn = Math.sign(lat) || 1;
    const f = k.facingVec(), right = { x: -f.z, z: f.x };
    k.anim.diveSide = right.z * sgn > 0 ? 1 : -1;
    k.anim.tilt = y > 1.45 ? 1.0 : y < 0.45 ? 1.45 : 1.22;
    k.anim.diveVec = { x: 0, z: sgn };
    // o corpo inclinado já cobre ~1,2 m: os pés só precisam deslocar o restante
    const trans = Math.max(0, Math.abs(lat) - Math.sin(k.anim.tilt) * 1.25);
    const sp = clamp(trans / Math.max(tt, 0.22), 0.6, 6.5) * (0.9 + (k.ident.gk / 100) * 0.15);
    k.vel.x = -Math.sign(k.team.ownGoalX) * 0.4; k.vel.z = sgn * sp;
  }

  // ---------- bola ----------
  dribble(p, dt) {
    const b = this.ball, f = p.facingVec(), sp = p.speed();
    p.anim.touch += dt * (4 + sp * 1.2);
    let dd = 0.34 + sp * 0.045;
    if (p.sprint && sp > JOG * 0.9) dd += 0.16 + 0.36 * Math.max(0, Math.sin(p.anim.touch));
    if (p.state === 'kick') dd = 0.4;
    const tx = p.pos.x + f.x * dd, tz = p.pos.z + f.z * dd;
    const k = 14;
    b.vx = p.vel.x + (tx - b.x) * k; b.vz = p.vel.z + (tz - b.z) * k; b.vy = 0; b.y = R; b.spin = 0;
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) > 1.7) b.owner = null;
  }

  stepBall(dt) {
    const b = this.ball;
    if (b.holder) {
      const h = b.holder, f = h.facingVec();
      b.x = h.pos.x + f.x * 0.3; b.z = h.pos.z + f.z * 0.3; b.y = 1.05; b.vx = b.vy = b.vz = 0;
      if (h.state === 'run') h.state = 'hold';
      const sg = Math.sign(h.team.ownGoalX);
      let n = 0;
      while (!inArea(h.pos.x, h.pos.z, sg, -0.4) && n++ < 30) { const u = norm(sg * HL - h.pos.x, -h.pos.z); h.pos.x += u.x * 0.06; h.pos.z += u.z * 0.06; }
      if (this.phase === 'play') {
        h.ai.holdT += dt;
        if (h.ai.holdT > 4) this.stop('4 segundos do goleiro', { type: 'ifk', team: this.other(h.team), x: sg * (HL - AREA_R - 0.3), z: clamp(h.pos.z, -1.5, 1.5) }, 'Tiro livre indireto');
      }
      return;
    }
    if (b.owner) {
      if (!(this.phase === 'setpiece' && this.sp && b.owner === this.sp.taker)) this.dribble(b.owner, dt);
      else { b.vx = b.vz = 0; }
      this.checkSteals(dt);
      if (this.phase === 'play') this.checkOut();
      return;
    }
    const n = Math.max(2, Math.ceil((b.speed() * dt) / 0.07));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const bounce = integrate(b, h);
      if (bounce > 2.5) this.sfx.bounce(bounce);
      const hit = b.collideGoal();
      if (hit.post > 2) { this.sfx.post(); if (this.phase === 'play') this.sfx.ooh(); }
      if (hit.net) this.sfx.net();
      if (this.phase === 'play') {
        this.ballContacts();
        if (b.owner || b.holder) break;
        if (this.checkOut()) break;
      }
    }
  }

  checkSteals(dt) {
    const b = this.ball, c = b.owner;
    if (!c || this.phase !== 'play') return;
    for (const o of this.other(c.team).players) {
      if (!o.active() || o.state !== 'run' || o.touchCD > 0) continue;
      const f = o.facingVec();
      const d = Math.hypot(b.x - (o.pos.x + f.x * 0.3), b.z - (o.pos.z + f.z * 0.3));
      if (d < 0.5) {
        const ahead = Math.hypot(b.x - c.pos.x, b.z - c.pos.z);
        let rate = (1.1 + ahead * 2.6) * (o.ident.def / Math.max(40, c.ident.drib));
        rate *= o.team.human && o === o.team.controlled ? 1.1 : o.team.diffAI().tackle;
        if (c.state === 'skill') rate *= 0.2;
        if (Math.random() < rate * dt) {
          if (Math.random() < 0.55) { b.owner = o; b.lastTouch = o; this.onPossession(o); }
          else {
            b.owner = null; const k = rand(2, 4.5);
            b.vx = f.x * k + gauss(); b.vz = f.z * k + gauss(); b.lastTouch = o;
            b.lastKick = { by: o, team: o.team, kind: 'tackle', t: this.time, intended: null, id: ++this.kickId };
          }
          if (b.restart) b.restart.touched = true;
          c.touchCD = 0.4; this.sfx.kick(0.25);
          return;
        }
      }
    }
  }

  gkHandsOK(k) {
    const sg = Math.sign(k.team.ownGoalX), b = this.ball;
    if (!inArea(b.x, b.z, sg, 0.3)) return false;
    const lt = b.lastTouch, lk = b.lastKick;
    if (lt && lt !== k && lt.team === k.team && lk.by === lt && PASS_KINDS.includes(lk.kind)) return false; // recuo: só com os pés
    return true;
  }

  gkPoints(k) {
    const pts = [];
    if (k.state === 'dive' || k.state === 'down') {
      const tilt = k.anim.tilt * (k.state === 'down' ? 1 : Math.min(1, k.stateT / 0.2));
      const L = k.anim.diveVec, lift = k.pose[1];
      for (const s of [0.25, 0.6, 0.95, 1.35, 1.75, 2.1]) pts.push([k.pos.x + L.x * Math.sin(tilt) * s, lift + Math.cos(tilt) * s, k.pos.z + L.z * Math.sin(tilt) * s, s > 1.6 ? 0.3 : 0.34]);
    } else {
      const f = k.facingVec(), x = k.pos.x + f.x * 0.15, z = k.pos.z + f.z * 0.15;
      pts.push([x, 0.25, z, 0.42], [x, 0.85, z, 0.4], [x, 1.4, z, 0.42]);
      if (this.ball.y > 1.5) pts.push([x, 2.05, z, 0.38]);
    }
    return pts;
  }

  gkContact(k) {
    if (['fall', 'getup'].includes(k.state) || k.touchCD > 0) return false;
    const b = this.ball;
    let hit = false;
    for (const [x, y, z, r] of this.gkPoints(k)) if (Math.hypot(b.x - x, b.y - y, b.z - z) < r + R) { hit = true; break; }
    if (!hit) return false;
    const lk = b.lastKick, speed = b.speed();
    const g = (k.ident.gk / 100) * k.team.diffAI().gk;
    let ps = lk.kind === 'shot' ? g * (1.45 - speed / 40) + (k.state === 'dive' ? 0 : 0.15) : 0.97;
    ps = clamp(ps, 0.12, 0.97);
    if (!lk.saveRolled) { lk.saveRolled = true; lk.saved = Math.random() < ps; }
    if (!lk.saved) return false;
    const sg = Math.sign(k.team.ownGoalX);
    if ((speed < 12 + g * 5 && k.state !== 'dive') || speed < 8) {
      b.holder = k; b.owner = null; b.lastTouch = k; k.state = 'hold'; k.stateT = 0;
      this.sfx.catchBall(); this.onPossession(k);
    } else {
      const side = Math.sign(b.z - k.pos.z) || (Math.random() < 0.5 ? -1 : 1);
      b.vx = -sg * speed * rand(0.12, 0.3); b.vz = side * speed * rand(0.2, 0.38); b.vy = rand(1, 3.6);
      b.lastTouch = k; b.lastKick = { by: k, team: k.team, kind: 'parry', t: this.time, intended: null, id: ++this.kickId };
      k.touchCD = 0.45; this.sfx.kick(0.4); this.sfx.ooh();
    }
    if (lk.kind === 'shot') k.team.stats.saves++;
    if (b.restart) b.restart.touched = true;
    return true;
  }

  ballContacts() {
    const b = this.ball, lk = b.lastKick, since = this.time - lk.t, bs = b.speed();
    for (const t of this.teams) { const k = t.gk; if (k.active() && this.gkHandsOK(k) && this.gkContact(k)) return; }
    let best = null, bd = 1e9;
    for (const p of this.all) {
      if (!p.active() || p.touchCD > 0) continue;
      if (['fall', 'getup', 'slide', 'dive', 'down'].includes(p.state)) continue;
      if (p.isGK && this.gkHandsOK(p)) continue;
      if (lk.by && p.team === lk.team && p !== lk.intended && p !== lk.by && since < 0.45 && bs > 6) continue;
      const f = p.facingVec();
      const dh = Math.hypot(b.x - (p.pos.x + f.x * 0.22), b.z - (p.pos.z + f.z * 0.22));
      const reach = b.y < 0.55 ? 0.58 : b.y < 1.85 ? 0.46 : 0;
      if (dh < reach && dh < bd) { best = p; bd = dh; }
    }
    if (!best) return;
    const p = best;
    const rel = Math.hypot(b.vx - p.vel.x, b.vz - p.vel.z, b.vy * 0.5);
    let pc = 1 - (Math.max(0, rel - 8) / 16) * (1.25 - p.ident.drib / 100);
    if (b.y > 0.55) pc -= 0.15;
    if (lk.intended === p) pc += 0.1;
    pc = clamp(pc, 0.06, 1);
    if (Math.random() < pc) {
      b.owner = p; b.lastTouch = p; b.vy = 0; b.y = R;
      this.onPossession(p);
    } else {
      let nx = b.x - p.pos.x, nz = b.z - p.pos.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vz -= 1.6 * vn * nz; }
      b.vx = b.vx * 0.45 + gauss() * 0.8; b.vz = b.vz * 0.45 + gauss() * 0.8; b.vy = Math.abs(b.vy) * 0.3 + rand(0.3, 1.8);
      b.lastTouch = p; p.touchCD = 0.35;
      b.lastKick = { by: p, team: p.team, kind: 'deflect', t: this.time, intended: null, id: ++this.kickId };
      if (b.restart && p !== b.restart.taker) b.restart.touched = true;
      this.sfx.kick(0.3);
    }
  }

  onPossession(p) {
    const b = this.ball, lk = b.lastKick;
    if (b.restart && p !== b.restart.taker) b.restart.touched = true;
    if (lk.by && lk.by !== p && lk.team === p.team && PASS_KINDS.includes(lk.kind) && !lk.counted) { p.team.stats.passOk++; lk.counted = true; }
    lk.intended = null;
    p.ai.decideT = 0.28 + p.team.diffAI().react * (0.5 + Math.random());
    p.ai.drib = null;
    p.ai.holdT = 0; p.ai.holdWait = rand(0.9, 2.1);
    if (p.team.human && !this.demo) this.setControlled(p.team, p);
  }

  checkOut() {
    const b = this.ball;
    if (this.phase !== 'play') return false;
    if (Math.abs(b.x) > HL + R) {
      const sg = Math.sign(b.x);
      if (Math.abs(b.z) < GOAL_HW && b.y < GOAL_H) { this.goalScored(sg); return true; }
      const def = this.teams.find(t => Math.sign(t.ownGoalX) === sg);
      const att = this.other(def);
      if (b.lastKick.kind === 'shot' && this.time - b.lastKick.t < 2.5) this.sfx.ooh();
      if (b.lastTouch && b.lastTouch.team === def) { att.stats.corners++; this.stop('Escanteio', { type: 'corner', team: att, x: sg * HL, z: Math.sign(b.z) || 1 }); }
      else this.stop('Tiro de meta', { type: 'goalclear', team: def });
      return true;
    }
    if (Math.abs(b.z) > HW + R) {
      const team = b.lastTouch ? this.other(b.lastTouch.team) : this.teams[0];
      this.stop('Lateral', { type: 'kickin', team, x: clamp(b.x, -HL + 0.4, HL - 0.4), z: Math.sign(b.z) * HW }, `${team.short} cobra com os pés · 4 segundos`);
      return true;
    }
    return false;
  }

  goalScored(sg) {
    const b = this.ball;
    const scoring = this.teams.find(t => t.dir === sg);
    const conceding = this.other(scoring);
    if (b.restart && b.restart.indirect && !b.restart.touched) {
      if (b.restart.team === scoring) this.stop('Gol anulado', { type: 'goalclear', team: conceding }, 'Cobrança indireta não vale gol direto');
      else this.stop('Escanteio', { type: 'corner', team: scoring, x: sg * HL, z: Math.sign(b.z) || 1 });
      return;
    }
    scoring.score++;
    const lt = b.lastTouch;
    const og = lt && lt.team !== scoring;
    const scorer = og ? scoring.players.find(p => p.active() && !p.isGK) : lt;
    this.lastGoal = { team: scoring, scorer, sg, og, name: lt ? lt.ident.name : '' };
    this.phase = 'goal'; this.phaseT = 0;
    if (scorer) { scorer.state = 'celebrate'; scorer.stateT = 0; }
    this.nextKickoff = conceding;
    this.sfx.roar(true); this.sfx.net(); this.sfx.whistle('short');
    this.world.netShake(sg);
    const sa = this.teams[0].score, sb = this.teams[1].score;
    this.hud.banner('GOOOL!', `${lt ? lt.ident.name : ''}${og ? ' (contra)' : ''} · ${this.teams[0].short} ${sa} × ${sb} ${this.teams[1].short}`, 3000, scoring.kit.shirt);
    for (const p of conceding.players) if (p.sentOff > 0) this.returnFromRed(p);
  }

  stop(label, sp, sub = '') {
    if (this.phase !== 'play') return false;
    this.phase = 'stopped'; this.phaseT = 0; this.nextSp = sp;
    this.sfx.whistle(sp.type === 'penalty' ? 'double' : 'short');
    this.hud.banner(label, sub || SP_LABEL[sp.type] + ' · ' + sp.team.short);
    const b = this.ball;
    if (b.owner) b.owner = null;
    if (b.holder) b.holder = null;
    return true;
  }

  fourSeconds() {
    const sp = this.sp, b = this.ball, other = this.other(sp.team);
    let next;
    if (sp.type === 'kickin') next = { type: 'kickin', team: other, x: b.x, z: b.z };
    else if (sp.type === 'corner') next = { type: 'goalclear', team: other };
    else if (sp.type === 'goalclear') next = { type: 'ifk', team: other, x: Math.sign(sp.team.ownGoalX) * (HL - AREA_R - 0.3), z: 0 };
    else next = { type: 'ifk', team: other, x: b.x, z: b.z };
    this.sfx.whistle('short');
    this.hud.banner('4 segundos!', `${sp.team.short} demorou na cobrança — bola do ${other.short}`);
    this.sp = null; this.spSpots = null;
    b.owner = null; b.holder = null;
    this.phase = 'stopped'; this.phaseT = 0.3; this.nextSp = next;
  }

  // ---------- bolas paradas ----------
  pickTaker(team, sp) {
    const f = team.players.filter(p => p.active() && !p.isGK);
    const b = this.ball;
    if (sp.type === 'kickoff') return f.find(p => p.role === 'PIV') || f[0];
    const dg = Math.hypot(team.oppGoalX - b.x, b.z);
    if (sp.type === 'penalty' || sp.type === 'fk10' || (sp.type === 'freekick' && dg < 15)) return f.reduce((a, c) => (c.ident.shot > a.ident.shot ? c : a));
    return f.reduce((a, c) => (Math.hypot(c.pos.x - b.x, c.pos.z - b.z) < Math.hypot(a.pos.x - b.x, a.pos.z - b.z) ? c : a));
  }

  setupSetpiece(sp, prep = 1.0) {
    const b = this.ball;
    this.phase = 'setpiece'; this.phaseT = 0; this.sp = sp;
    sp.t = 0; sp.prep = prep; sp.limit = 4; sp.left = null;
    sp.timed = !['penalty', 'fk10', 'kickoff'].includes(sp.type);
    sp.cpuDelay = rand(0.5, 1.6);
    b.owner = b.holder = null; b.spin = 0; b.restart = null;
    b.lastKick = { by: null, team: null, kind: 'none', t: -9, intended: null, id: ++this.kickId };
    this.recI = 0;
    this.humanDive = null; this.cam.override = null;
    for (const p of this.all) {
      if (p.state !== 'run') { p.state = 'run'; p.stateT = 0; }
      p.vel.set(0, 0, 0); p.touchCD = 0; p.ai.runT = 0; p.ai.spot = null; p.buffer = null; p.want.x = p.want.z = 0;
    }
    this.autoSubs();
    const atk = sp.team, def = this.other(atk), dsg = Math.sign(def.ownGoalX);
    let aim = { x: atk.dir, z: 0 };
    switch (sp.type) {
      case 'kickoff': b.place(0, 0); aim = norm(-atk.dir, 0.7); break;
      case 'kickin': b.place(clamp(sp.x, -HL + 0.4, HL - 0.4), Math.sign(sp.z) * (HW - 0.02)); aim = norm(atk.dir * 0.6, -Math.sign(sp.z)); break;
      case 'corner': b.place(Math.sign(sp.x) * (HL - 0.12), Math.sign(sp.z) * (HW - 0.12)); aim = norm(-Math.sign(sp.x) * 0.8, -Math.sign(sp.z)); break;
      case 'goalclear': b.place(atk.ownGoalX + atk.dir * 1.8, 0, 1.05); break;
      case 'freekick': case 'ifk': {
        let x = clamp(sp.x, -HL + 0.3, HL - 0.3), z = clamp(sp.z, -HW + 0.3, HW - 0.3);
        if (sp.type === 'ifk' && inArea(x, z, dsg, 0.15)) { x = dsg * (HL - AREA_R - 0.3); z = clamp(z, -2, 2); }
        b.place(x, z); aim = norm(dsg * HL - x, -z); break;
      }
      case 'penalty': b.place(dsg * (HL - PEN_DIST), 0); aim = { x: dsg, z: 0 }; break;
      case 'fk10': b.place(sp.x ?? dsg * (HL - PEN2_DIST), sp.z ?? 0); aim = norm(dsg * HL - b.x, -b.z); break;
    }
    sp.taker = sp.type === 'goalclear' ? atk.gk : this.pickTaker(atk, sp);
    this.spSpots = this.computeSpots(sp);
    for (const [p, s] of this.spSpots) { p.pos.set(s.x, 0, s.z); p.facing = Math.atan2(b.z - s.z, b.x - s.x); }
    const tk = sp.taker;
    if (sp.type === 'goalclear') { tk.pos.set(b.x, 0, 0); tk.facing = atk.dir > 0 ? 0 : Math.PI; b.holder = tk; tk.state = 'hold'; tk.ai.holdT = 0; }
    else { tk.pos.set(b.x - aim.x * 0.42, 0, b.z - aim.z * 0.42); tk.facing = Math.atan2(aim.z, aim.x); b.owner = tk; }
    b.lastTouch = tk;
    if (this.humanTeam) {
      const h = this.humanTeam;
      if (atk === h) this.setControlled(h, tk);
      else if (sp.type === 'penalty' || sp.type === 'fk10') {
        this.setControlled(h, h.gk); this.humanDive = h.gk;
        this.hud.toast('Você é o goleiro: escolha o lado com ↑/↓ e aperte K para pular', 3200);
      } else this.setControlled(h, this.closestTo(h, b.x, b.z));
    }
  }

  computeSpots(sp) {
    const b = this.ball, atk = sp.team, def = this.other(atk), spots = new Map();
    const dsg = Math.sign(def.ownGoalX);
    for (const t of this.teams) {
      const attacking = t === atk;
      let k = 0;
      for (const p of t.players) {
        if (!p.active() || p === sp.taker) continue;
        let s;
        if (p.isGK) s = { x: Math.sign(t.ownGoalX) * (HL - 0.5), z: 0 };
        else if (sp.type === 'kickoff') {
          const r = roleSpot(this, p, attacking, 0, 0);
          s = { x: r.x - t.dir * (attacking ? 0 : 1.5), z: r.z };
        } else if (sp.type === 'penalty' || sp.type === 'fk10') {
          const line = HL - dsg * b.x + 5.6;
          s = { x: dsg * (HL - line - (attacking ? 0 : 0.6)), z: (k - 1.5) * 2.6 + (attacking ? 0 : 1.3) }; k++;
        } else if (sp.type === 'corner' && attacking) {
          const gx = dsg * HL, sz = Math.sign(b.z);
          const opts = [{ x: gx - dsg * 7, z: -2.5 * sz }, { x: gx - dsg * 9.5, z: 1.5 * sz }, { x: gx - dsg * 5.5, z: 3.5 * sz }, { x: gx - dsg * 15, z: 0 }];
          s = opts[k++ % 4];
        } else s = roleSpot(this, p, attacking);
        spots.set(p, s);
      }
    }
    if (sp.type === 'freekick' || sp.type === 'ifk') {
      const gx = dsg * HL, dg = Math.hypot(gx - b.x, b.z);
      if (dg < 17) {
        const u = norm(gx - b.x, -b.z), wx = b.x + u.x * SP_DIST, wz = b.z + u.z * SP_DIST;
        const ds = def.players.filter(p => p.active() && !p.isGK).sort((a, c) => Math.hypot(a.pos.x - wx, a.pos.z - wz) - Math.hypot(c.pos.x - wx, c.pos.z - wz));
        ds.slice(0, 2).forEach((p, i) => spots.set(p, { x: wx - u.z * (i ? 0.33 : -0.33), z: wz + u.x * (i ? 0.33 : -0.33), wall: true }));
      }
    }
    for (const [p, s] of spots) this.constrain(p, s, sp);
    return spots;
  }

  constrain(p, s, sp) {
    const b = this.ball, atk = sp.team;
    s.x = clamp(s.x, -HL + 0.4, HL - 0.4); s.z = clamp(s.z, -HW + 0.4, HW - 0.4);
    if (p.isGK) return s;
    if (sp.type === 'kickoff') {
      if (s.x * p.team.dir > -0.4) s.x = -p.team.dir * 0.4;
      if (p.team !== atk) {
        const d = Math.hypot(s.x, s.z), m = CENTER_R + 0.4;
        if (d < m) { if (d < 0.05) { s.x = -p.team.dir * m; s.z = 0; } else { s.x *= m / d; s.z *= m / d; } }
      }
      return s;
    }
    if (sp.type === 'penalty' || sp.type === 'fk10') {
      const dsg = Math.sign(this.other(atk).ownGoalX);
      if (dsg * s.x > dsg * b.x - 0.5) s.x = b.x - dsg * 0.5;
    }
    if ((p.team !== atk || sp.type === 'penalty' || sp.type === 'fk10') && !s.wall) {
      const d = Math.hypot(s.x - b.x, s.z - b.z), m = SP_DIST + 0.3;
      if (d < m) {
        const u = d < 0.05 ? norm(p.team.ownGoalX - b.x, -b.z) : norm(s.x - b.x, s.z - b.z);
        s.x = b.x + u.x * m; s.z = b.z + u.z * m;
      }
    }
    if (sp.type === 'goalclear' && p.team !== atk) {
      const sg = Math.sign(atk.ownGoalX);
      let n = 0;
      while (inArea(s.x, s.z, sg, 0.4) && n++ < 90) s.x -= sg * 0.15;
    }
    s.x = clamp(s.x, -HL + 0.3, HL - 0.3); s.z = clamp(s.z, -HW + 0.3, HW - 0.3);
    return s;
  }

  enforceSetpiece() {
    const sp = this.sp, b = this.ball;
    for (const p of this.all) {
      if (!p.active() || p === sp.taker || p.isGK) continue;
      const wall = this.spSpots?.get(p)?.wall;
      const s = { x: p.pos.x, z: p.pos.z, wall };
      this.constrain(p, s, sp);
      p.pos.x = s.x; p.pos.z = s.z;
    }
    const tk = sp.taker;
    if (b.owner === tk) {
      const f = tk.facingVec();
      tk.pos.x = b.x - f.x * 0.42; tk.pos.z = b.z - f.z * 0.42; tk.vel.set(0, 0, 0);
    } else if (b.holder === tk) tk.vel.set(0, 0, 0);
    if (this.humanDive) { const k = this.humanDive; k.pos.x = Math.sign(k.team.ownGoalX) * (HL - 0.3); k.pos.z = clamp(k.pos.z, -1.2, 1.2); }
  }

  cpuTaker() {
    const sp = this.sp, tk = sp.taker, t = tk.team, b = this.ball;
    const dsg = Math.sign(this.other(t).ownGoalX);
    const dg = Math.hypot(dsg * HL - b.x, b.z);
    const side = () => (Math.random() < 0.5 ? -1 : 1) * rand(0.65, 1.25);
    if (sp.type === 'penalty' || sp.type === 'fk10') { this.shoot(tk, side(), rand(0.5, 0.88)); return; }
    if (sp.type === 'freekick' && dg < 13 && Math.random() < 0.55) { this.shoot(tk, side(), rand(0.45, 0.85)); return; }
    if (sp.type === 'kickoff') {
      const q = t.players.filter(p => p !== tk && p.active() && !p.isGK).sort((a, c) => Math.hypot(a.pos.x - b.x, a.pos.z - b.z) - Math.hypot(c.pos.x - b.x, c.pos.z - b.z))[0];
      this.pass(tk, 'ground', norm(q.pos.x - b.x, q.pos.z - b.z), 0.2, q); return;
    }
    const gc = sp.type === 'goalclear';
    const opt = bestPassOption(this, tk, { gk: gc, noThrough: gc });
    if (opt) this.pass(tk, gc ? (opt.kind === 'lob' ? 'punt' : 'throw') : opt.kind, opt.dir, 0.3, opt.recv);
    else this.pass(tk, gc ? 'punt' : 'lob', { x: t.dir, z: 0 }, 0.6);
  }

  // ---------- física dos jogadores ----------
  stepPlayer(p, dt) {
    p.stateT += dt; p.touchCD = Math.max(0, p.touchCD - dt);
    const END = { kick: 0.34, throw: 0.45, tackle: 0.42, slide: 0.85, fall: 1.25, getup: 0.45, skill: 0.3, beaten: 0.5, dive: 0.62, down: 0.55 };
    const end = END[p.state];
    if (end !== undefined && p.stateT > end) {
      const nx = { fall: 'getup', dive: 'down' }[p.state] || 'run';
      if (p.state === 'dive') p.vel.multiplyScalar(0.2);
      p.state = nx; p.stateT = 0;
    }
    const b = this.ball;
    if (p.state === 'hold' && b.holder !== p) p.state = 'run';
    if (p.state === 'celebrate' && this.phase !== 'goal') p.state = 'run';
    const st = p.state;
    let wx = p.want.x, wz = p.want.z, acc = 18;
    if (st === 'fall' || st === 'getup' || st === 'down') { wx = wz = 0; acc = 12; }
    if (st === 'slide') { const k = Math.max(0, 1 - p.stateT / 0.75), f = p.slideDir; wx = f.x * 7.2 * k; wz = f.z * 7.2 * k; acc = 40; }
    if (st === 'tackle') { wx *= 0.35; wz *= 0.35; acc = 10; }
    if (st === 'beaten') { wx *= 0.45; wz *= 0.45; }
    if (st === 'kick' || st === 'throw') { wx *= 0.6; wz *= 0.6; }
    const hasBall = b.owner === p;
    if (hasBall) acc = 13;
    if (st === 'dive') { const k = 1 - 1.6 * dt; p.vel.x *= k; p.vel.z *= k; }
    else {
      let dvx = wx - p.vel.x, dvz = wz - p.vel.z;
      const dm = Math.hypot(dvx, dvz), mx = acc * dt;
      if (dm > mx) { dvx *= mx / dm; dvz *= mx / dm; }
      p.vel.x += dvx; p.vel.z += dvz;
    }
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
    const sp = p.speed();
    let target = null;
    if (p.faceAngle != null) target = p.faceAngle;
    else if (sp > 0.5) target = Math.atan2(p.vel.z, p.vel.x);
    if (target != null && !['slide', 'dive', 'down', 'fall', 'getup', 'skill'].includes(st)) {
      const rate = hasBall ? (p.sprint ? 6.5 : 10) : 12;
      const da = angNorm(target - p.facing), mx = rate * dt;
      p.facing = angNorm(p.facing + clamp(da, -mx, mx));
      if (sp > 4.6 && Math.abs(da) > 1.3 && this.time - this.lastSqueak > 0.22 && !this.demo) { this.sfx.squeak(); this.lastSqueak = this.time; }
    }
    if (p.sprint && sp > JOG) p.stamina = Math.max(0, p.stamina - dt * 0.03);
    else p.stamina = Math.min(1, p.stamina + dt * (sp < 2 ? 0.022 : 0.01));
    p.pos.x = clamp(p.pos.x, -HL - 1.6, HL + 1.6); p.pos.z = clamp(p.pos.z, -HW - 1.3, HW + 1.3);
    if (st === 'tackle' || st === 'slide') this.resolveTackle(p);
  }

  separate() {
    const a = this.all, n = a.length;
    for (let i = 0; i < n; i++) {
      const p = a[i];
      if (!p.active() || p.state === 'dive' || p.state === 'down') continue;
      for (let j = i + 1; j < n; j++) {
        const q = a[j];
        if (!q.active() || q.state === 'dive' || q.state === 'down') continue;
        const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.64 && d > 1e-4) {
          const push = (0.64 - d) / 2, nx = dx / d, nz = dz / d;
          const wp = this.ball.owner === p ? 0.6 : 1, wq = this.ball.owner === q ? 0.6 : 1;
          p.pos.x -= nx * push * wp; p.pos.z -= nz * push * wp;
          q.pos.x += nx * push * wq; q.pos.z += nz * push * wq;
        }
      }
    }
  }

  // ---------- tempo ----------
  endHalf() {
    const b = this.ball;
    b.owner = null; b.holder = null;
    this.sfx.whistle(this.half === 1 ? 'double' : 'triple');
    if (this.demo) { this.clock = this.halfLen; return; }
    this.phase = this.half === 1 ? 'interval' : 'end';
    this.hud.showInterval(this, this.half === 1 ? 'Intervalo' : 'Fim de jogo', this.half === 2);
  }

  startSecondHalf() {
    this.half = 2; this.clock = this.halfLen;
    for (const t of this.teams) { t.dir *= -1; t.fouls = 0; }
    for (const p of this.all) p.stamina = Math.min(1, p.stamina + 0.4);
    this.setupSetpiece({ type: 'kickoff', team: this.teams[1 - this.firstKick] }, 1.6);
    this.hud.banner('2º tempo', 'Times trocam de lado · faltas zeradas');
  }

  // ---------- replay ----------
  record(dt) {
    if (this.phase === 'goal' || this.phase === 'replay') return;
    this.recAcc += dt;
    if (this.recAcc < 1 / 30) return;
    this.recAcc = Math.min(this.recAcc - 1 / 30, 1 / 30);
    const o = (this.recI % this.recN) * this.recStride, a = this.rec, b = this.ball, q = b.mesh.quaternion;
    a[o] = b.x; a[o + 1] = b.y; a[o + 2] = b.z; a[o + 3] = q.x; a[o + 4] = q.y; a[o + 5] = q.z; a[o + 6] = q.w;
    let k = o + 7;
    for (const p of this.all) { a.set(p.pose, k); k += POSE_LEN; }
    this.recI++;
  }

  startReplay() {
    if (this.demo) return false;
    const n = Math.min(this.recI, this.recN, 150);
    if (n < 30) return false;
    this.rp = { start: this.recI - n, n, pos: 0, ending: false, bx: 0, bz: 0 };
    this.phase = 'replay';
    this.hud.showReplay(true);
    return true;
  }

  updateReplay(dt) {
    const r = this.rp;
    r.pos += dt * 30 * 0.55;
    if (!r.ending && (r.pos >= r.n - 1 || (this.input.anyPressed && r.pos > 6))) {
      r.ending = true;
      this.fadeTo(() => { this.hud.showReplay(false); this.cam.override = null; this.setupSetpiece({ type: 'kickoff', team: this.nextKickoff }, 1.5); });
    }
    const pos = Math.min(r.pos, r.n - 1.001);
    const i = Math.floor(pos), f = pos - i;
    const s = this.recStride, a = this.rec;
    const oa = ((r.start + i) % this.recN) * s, ob = ((r.start + i + 1) % this.recN) * s;
    const b = this.ball;
    b.x = lerp(a[oa], a[ob], f); b.y = lerp(a[oa + 1], a[ob + 1], f); b.z = lerp(a[oa + 2], a[ob + 2], f);
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.quaternion.set(a[oa + 3], a[oa + 4], a[oa + 5], a[oa + 6]);
    b.shadow.position.set(b.x, 0.012, b.z);
    const T = this.tmpPose;
    this.all.forEach((p, j) => {
      const ka = oa + 7 + j * POSE_LEN, kb = ob + 7 + j * POSE_LEN;
      for (let c = 0; c < POSE_LEN; c++) {
        const va = a[ka + c], vb = a[kb + c];
        T[c] = c === 4 ? va + angNorm(vb - va) * f : lerp(va, vb, f);
      }
      if (a[ka + 1] < -50 || a[kb + 1] < -50) T[1] = -100;
      applyPose(p.mesh, T);
    });
    r.bx = lerp(r.bx || b.x, b.x, 0.15); r.bz = lerp(r.bz || b.z, b.z, 0.15);
    const sg = this.lastGoal.sg;
    this.cam.override = () => ({ px: sg * (HL + 4.2), py: 2.6, pz: r.bz * 0.3 + 7.2, lx: r.bx, ly: 0.7, lz: r.bz, fov: 34, k: 6 });
  }

  goalCam() {
    if (this.phase === 'goal' && this.lastGoal?.scorer && this.phaseT > 0.7) {
      const p = this.lastGoal.scorer;
      this.cam.override = () => ({ px: p.pos.x * 0.92, py: 3.4, pz: p.pos.z + 8.5, lx: p.pos.x, ly: 1.1, lz: p.pos.z, fov: 30, k: 2.5 });
    } else if (this.phase !== 'replay' && this.phase !== 'goal') this.cam.override = null;
  }

  excitement() {
    if (this.phase === 'goal') return 1;
    const b = this.ball;
    const dmin = Math.min(Math.hypot(b.x - HL, b.z), Math.hypot(b.x + HL, b.z));
    let e = 0.22 + clamp(1 - dmin / 14, 0, 1) * 0.45;
    if (b.lastKick.kind === 'shot' && this.time - b.lastKick.t < 1.5) e += 0.3;
    return clamp(e, 0, 1);
  }

  camFocus() {
    const b = this.ball;
    return { x: b.x, z: b.z, vx: b.vx, vz: b.vz };
  }
}

function disposeMesh(root) {
  root.traverse(o => {
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}
