import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HL, HW, GOAL_HW, GOAL_H, GOAL_DEPTH, POST_R, AREA_R, AREA_SEG, PEN_DIST, PEN2_DIST, CENTER_R } from './config.js';

const COURT = '#1d62ad', COURT_AREA = '#17508f', SURROUND = '#b8452c', LINE = '#f3f5f8';

export class World {
  constructor(host) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(r.domElement);

    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#06080f');
    s.fog = new THREE.Fog('#06080f', 48, 115);
    const pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.5;

    this.camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 400);
    this.camera.position.set(0, 13, 21);

    const hemi = new THREE.HemisphereLight('#dfe8ff', '#3a2a20', 0.7);
    s.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff4e4', 2.3);
    sun.position.set(-5, 30, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 20; sc.bottom = -20; sc.near = 5; sc.far = 70;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    s.add(sun); s.add(sun.target);
    // Refletores do ginásio (sem sombra) — dão brilho no piso envernizado
    for (const x of [-15, -5, 5, 15]) for (const z of [-6, 6]) {
      const pl = new THREE.PointLight('#fff8ef', 70, 34, 2);
      pl.position.set(x, 13, z); s.add(pl);
    }

    this.t = 0; this.excite = 0.2; this.netKick = [0, 0];
    this.buildCourt();
    this.buildGoals();
    this.buildArena();
    this.buildCrowd();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  buildCourt() {
    const PX = 56, W = 46, H = 26;
    const c = document.createElement('canvas'); c.width = W * PX; c.height = H * PX;
    const g = c.getContext('2d');
    const X = x => (x + W / 2) * PX, Y = z => (z + H / 2) * PX, S = v => v * PX;
    g.fillStyle = SURROUND; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = COURT; g.fillRect(X(-HL), Y(-HW), S(2 * HL), S(2 * HW));
    const area = (sg) => {
      g.beginPath();
      g.moveTo(X(sg * HL), Y(-AREA_SEG - AREA_R));
      if (sg > 0) {
        g.arc(X(HL), Y(-AREA_SEG), S(AREA_R), -Math.PI / 2, -Math.PI, true);
        g.lineTo(X(HL - AREA_R), Y(AREA_SEG));
        g.arc(X(HL), Y(AREA_SEG), S(AREA_R), Math.PI, Math.PI / 2, true);
      } else {
        g.arc(X(-HL), Y(-AREA_SEG), S(AREA_R), -Math.PI / 2, 0, false);
        g.lineTo(X(-HL + AREA_R), Y(AREA_SEG));
        g.arc(X(-HL), Y(AREA_SEG), S(AREA_R), 0, Math.PI / 2, false);
      }
      g.lineTo(X(sg * HL), Y(-AREA_SEG - AREA_R));
    };
    g.fillStyle = COURT_AREA;
    for (const sg of [-1, 1]) { area(sg); g.fill(); }
    g.beginPath(); g.arc(X(0), Y(0), S(CENTER_R), 0, Math.PI * 2); g.fill();
    // tábuas do piso
    for (let z = -H / 2; z < H / 2; z += 0.13) {
      g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${Math.random() * 0.045})` : `rgba(0,0,0,${Math.random() * 0.06})`;
      g.fillRect(0, Y(z), c.width, S(0.13));
    }
    g.fillStyle = 'rgba(0,0,0,0.09)';
    for (let z = -H / 2; z < H / 2; z += 0.13) {
      for (let x = -W / 2 + Math.random() * 3; x < W / 2; x += 2 + Math.random() * 2.5) g.fillRect(X(x), Y(z), 2, S(0.13));
    }
    // linhas oficiais
    g.strokeStyle = LINE; g.fillStyle = LINE; g.lineWidth = S(0.08);
    g.strokeRect(X(-HL), Y(-HW), S(2 * HL), S(2 * HW));
    g.beginPath(); g.moveTo(X(0), Y(-HW)); g.lineTo(X(0), Y(HW)); g.stroke();
    g.beginPath(); g.arc(X(0), Y(0), S(CENTER_R), 0, Math.PI * 2); g.stroke();
    const dot = (x, z, r = 0.1) => { g.beginPath(); g.arc(X(x), Y(z), S(r), 0, Math.PI * 2); g.fill(); };
    dot(0, 0);
    for (const sg of [-1, 1]) {
      area(sg); g.stroke();
      dot(sg * (HL - PEN_DIST), 0);
      dot(sg * (HL - PEN2_DIST), 0);
      // marcas de 5 m ao lado da marca de 10 m
      for (const zz of [-5, 5]) g.fillRect(X(sg * (HL - PEN2_DIST)) - S(0.04), Y(zz) - S(0.2), S(0.08), S(0.4));
      // arcos de canto + marcas de 5 m do escanteio
      for (const sz of [-1, 1]) {
        g.save(); g.beginPath(); g.rect(X(-HL), Y(-HW), S(2 * HL), S(2 * HW)); g.clip();
        g.beginPath(); g.arc(X(sg * HL), Y(sz * HW), S(0.25), 0, Math.PI * 2); g.stroke();
        g.restore();
        g.fillRect(X(sg * HL) + (sg > 0 ? 0 : -S(0.4)), Y(sz * (HW - 5)) - S(0.04), S(0.4), S(0.08));
      }
    }
    // zonas de substituição (lado das câmeras)
    for (const xx of [-10, -5, 5, 10]) g.fillRect(X(xx) - S(0.04), Y(HW) - S(0.4), S(0.08), S(0.8));
    // logo no recuo
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = `800 italic ${S(1.25)}px "Saira Condensed", "Arial Narrow", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('FUTSAL ARENA', X(-9), Y(-HW - 1.3));
    g.fillText('FUTSAL ARENA', X(9), Y(-HW - 1.3));
    g.save(); g.translate(X(0), Y(HW + 1.3)); g.fillText('5 CONTRA 5', 0, 0); g.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.14 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    this.scene.add(floor);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(200, 160), new THREE.MeshStandardMaterial({ color: '#14171e', roughness: 0.85 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.01; outer.receiveShadow = true;
    this.scene.add(outer);
  }

  buildGoals() {
    const stripes = (vertical) => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d');
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#f5f5f5' : '#d62828';
        if (vertical) g.fillRect(i * 16, 0, 16, 64); else g.fillRect(0, i * 16, 64, 16);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    };
    const tPost = stripes(false); tPost.repeat.set(1, 2.6);
    const tBar = stripes(true); tBar.repeat.set(4, 1);
    const postM = new THREE.MeshStandardMaterial({ map: tPost, roughness: 0.35, metalness: 0.1 });
    const barM = new THREE.MeshStandardMaterial({ map: tBar, roughness: 0.35, metalness: 0.1 });
    // rede
    const nc = document.createElement('canvas'); nc.width = nc.height = 64;
    const ng = nc.getContext('2d');
    ng.strokeStyle = 'rgba(255,255,255,0.95)'; ng.lineWidth = 3;
    ng.beginPath(); ng.moveTo(0, 32); ng.lineTo(32, 0); ng.lineTo(64, 32); ng.lineTo(32, 64); ng.closePath(); ng.stroke();
    const netTex = new THREE.CanvasTexture(nc); netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    const netM = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: '#e8ecf2' });
    const scaleUV = (geo, sx, sy) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return geo; };
    const D = 7; // células por metro
    this.nets = [];
    for (const sg of [-1, 1]) {
      const g = new THREE.Group();
      const px = sg * (HL + POST_R);
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, GOAL_H + 0.08, 0.08), postM);
        p.position.set(px, (GOAL_H + 0.08) / 2, sz * (GOAL_HW + POST_R)); p.castShadow = true; g.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2 * GOAL_HW + 0.16), barM);
      bar.position.set(px, GOAL_H + POST_R, 0); bar.castShadow = true; g.add(bar);
      // estrutura traseira
      const tubeM = new THREE.MeshStandardMaterial({ color: '#cfd5dd', roughness: 0.5, metalness: 0.4 });
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2 * GOAL_HW, 6), tubeM);
      back.rotation.x = Math.PI / 2; back.position.set(sg * (HL + GOAL_DEPTH), 0.02, 0); g.add(back);
      const net = new THREE.Group();
      net.position.x = sg * HL;
      const backN = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(2 * GOAL_HW, GOAL_H), 2 * GOAL_HW * D / 2, GOAL_H * D / 2), netM);
      backN.rotation.y = Math.PI / 2; backN.position.set(sg * GOAL_DEPTH, GOAL_H / 2, 0); net.add(backN);
      const topN = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(GOAL_DEPTH, 2 * GOAL_HW), GOAL_DEPTH * D / 2, 2 * GOAL_HW * D / 2), netM);
      topN.rotation.x = -Math.PI / 2; topN.position.set(sg * GOAL_DEPTH / 2, GOAL_H, 0); net.add(topN);
      for (const sz of [-1, 1]) {
        const side = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H), GOAL_DEPTH * D / 2, GOAL_H * D / 2), netM);
        side.position.set(sg * GOAL_DEPTH / 2, GOAL_H / 2, sz * GOAL_HW); net.add(side);
      }
      this.scene.add(net);
      this.nets.push(net);
      this.scene.add(g);
    }
  }

  netShake(sg) { this.netKick[sg > 0 ? 1 : 0] = 1; }

  boardTexture(lenM) {
    const msgs = [['FUTSAL ARENA', '#ff6b1a', '#111'], ['JOGA BONITO', '#0a0f1c', '#ffd23f'], ['QUADRA 40×20', '#13a85b', '#fff'],
      ['5 CONTRA 5', '#ffffff', '#1d62ad'], ['#FUTSAL', '#d7263d', '#fff'], ['PISADA • DRIBLE • GOL', '#1a1a1a', '#39e5ff']];
    const c = document.createElement('canvas'); c.width = 2048; c.height = 96;
    const g = c.getContext('2d');
    const w = 2048 / msgs.length;
    msgs.forEach(([t, bg, fg], i) => {
      g.fillStyle = bg; g.fillRect(i * w, 0, w, 96);
      g.fillStyle = fg; g.font = '800 italic 58px "Saira Condensed", "Arial Narrow", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, i * w + w / 2, 50);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.repeat.set(lenM / 22, 1);
    return t;
  }

  buildArena() {
    const s = this.scene;
    this.boardTex = [];
    const board = (len, x, z, rotY) => {
      const tex = this.boardTexture(len); this.boardTex.push(tex);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 0.12), [
        new THREE.MeshStandardMaterial({ color: '#111' }), new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshStandardMaterial({ color: '#222' }), new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })]);
      m.position.set(x, 0.4, z); m.rotation.y = rotY; m.castShadow = true; s.add(m);
    };
    board(48, 0, -(HW + 1.9), 0);
    board(48, 0, HW + 1.9, Math.PI);
    board(23, HL + 2.6, 0, Math.PI / 2);
    board(23, -(HL + 2.6), 0, -Math.PI / 2);

    const conc = new THREE.MeshStandardMaterial({ color: '#262c38', roughness: 0.9 });
    const seatCols = ['#2a3a5c', '#1f2c48'];
    this.seats = [];
    const step = (w, d, x, y, z, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, d), i % 2 ? conc : new THREE.MeshStandardMaterial({ color: seatCols[i % 2], roughness: 0.9 }));
      m.position.set(x, y, z); m.receiveShadow = true; s.add(m);
    };
    this.rows = { far: [], ends: [] };
    for (let r = 0; r < 15; r++) {
      const y = 1.0 + r * 0.5, z = -(HW + 3.6 + r * 0.9);
      step(64, 0.9, 0, y - 0.24 + 0.0, z, r);
      this.rows.far.push({ y, z });
    }
    for (let r = 0; r < 12; r++) {
      const y = 1.0 + r * 0.5, x = HL + 4.2 + r * 0.9;
      for (const sg of [-1, 1]) step(0.9, 30, sg * x, y - 0.24, -2, r);
      this.rows.ends.push({ y, x });
    }
    // muretas
    const wallM = new THREE.MeshStandardMaterial({ color: '#0e1220', roughness: 0.8 });
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(64, 1.0, 0.3), wallM); w1.position.set(0, 0.5, -(HW + 3.05)); s.add(w1);
    for (const sg of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 30), wallM); w.position.set(sg * (HL + 3.65), 0.5, -2); s.add(w); }
    // paredes / teto escuros com faixas de luz
    const back = new THREE.Mesh(new THREE.PlaneGeometry(140, 40), new THREE.MeshStandardMaterial({ color: '#0a0d16', roughness: 1 }));
    back.position.set(0, 15, -(HW + 18)); s.add(back);
    const glow = new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false });
    for (const x of [-24, -8, 8, 24]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 0.35), glow);
      l.position.set(x, 13.5, -(HW + 15)); s.add(l);
    }
    // placar suspenso decorativo
    const sbM = new THREE.MeshStandardMaterial({ color: '#10131c', roughness: 0.6 });
    const sb = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.2, 0.4), sbM); sb.position.set(0, 12.2, -(HW + 13)); s.add(sb);
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 200; this.sbCanvas = sc;
    this.sbTex = new THREE.CanvasTexture(sc); this.sbTex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.0), new THREE.MeshBasicMaterial({ map: this.sbTex, toneMapped: false }));
    scr.position.set(0, 12.2, -(HW + 12.79)); s.add(scr);
  }

  setScoreboard(a, b, sa, sb, clock) {
    const key = `${a}${b}${sa}${sb}${clock}`;
    if (key === this._sbKey) return; this._sbKey = key;
    const g = this.sbCanvas.getContext('2d');
    g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 200);
    g.fillStyle = '#ffb21a'; g.font = '800 64px "Saira Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${a}  ${sa} – ${sb}  ${b}`, 256, 72);
    g.fillStyle = '#ff4433'; g.font = '700 54px "Saira Condensed", Arial Narrow, sans-serif';
    g.fillText(clock, 256, 150);
    this.sbTex.needsUpdate = true;
  }

  buildCrowd() {
    const pos = [];
    for (const row of this.rows.far) for (let x = -31; x < 31; x += 0.62) if (Math.random() < 0.86) pos.push([x + (Math.random() - 0.5) * 0.15, row.y, row.z + 0.05, 0]);
    for (const row of this.rows.ends) for (const sg of [-1, 1]) for (let z = -16.5; z < 12.5; z += 0.62) if (Math.random() < 0.8) pos.push([sg * row.x, row.y, z, sg]);
    const n = this.fanCount = pos.length;
    const bodyG = new THREE.BoxGeometry(0.44, 0.62, 0.3);
    const headG = new THREE.SphereGeometry(0.13, 8, 6);
    const bm = new THREE.MeshLambertMaterial(), hm = new THREE.MeshLambertMaterial();
    this.bodies = new THREE.InstancedMesh(bodyG, bm, n);
    this.heads = new THREE.InstancedMesh(headG, hm, n);
    this.fans = pos.map(([x, y, z, sg]) => ({ x, y, z, sg, ph: Math.random() * 6.28, f: 1.5 + Math.random() * 2.5, a: 0.3 + Math.random() * 0.7, side: Math.random() < 0.5 ? 0 : 1 }));
    const skins = ['#f1c7a5', '#d09a6e', '#a8714a', '#6b4129', '#e6b48f'].map(c => new THREE.Color(c));
    const col = new THREE.Color();
    this.fans.forEach((f, i) => {
      this.heads.setColorAt(i, skins[i % skins.length]);
      col.setHSL(Math.random(), 0.25 + Math.random() * 0.4, 0.25 + Math.random() * 0.35);
      this.bodies.setColorAt(i, col);
    });
    this.scene.add(this.bodies, this.heads);
    this.dummy = new THREE.Object3D();
    this.animCrowd(0);
  }

  setCrowdColors(ca, cb) {
    const A = new THREE.Color(ca), B = new THREE.Color(cb), col = new THREE.Color();
    this.fans.forEach((f, i) => {
      const r = Math.random();
      if (r < 0.62) { col.copy(f.side ? B : A).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12); }
      else col.setHSL(Math.random(), 0.2 + Math.random() * 0.4, 0.22 + Math.random() * 0.4);
      this.bodies.setColorAt(i, col);
    });
    this.bodies.instanceColor.needsUpdate = true;
  }

  animCrowd(t) {
    const d = this.dummy, ex = this.excite;
    for (let i = 0; i < this.fans.length; i++) {
      const f = this.fans[i];
      const jump = Math.max(0, Math.sin(t * f.f * (1 + ex) + f.ph)) * f.a * (0.03 + ex * ex * 0.34);
      d.position.set(f.x, f.y + 0.31 + jump, f.z);
      d.rotation.set(0, f.sg ? Math.PI / 2 : 0, 0);
      d.updateMatrix(); this.bodies.setMatrixAt(i, d.matrix);
      d.position.y = f.y + 0.75 + jump; d.updateMatrix(); this.heads.setMatrixAt(i, d.matrix);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    this.t += dt;
    this.animCrowd(this.t);
    for (const t of this.boardTex) t.offset.x = (t.offset.x + dt * 0.035) % 1;
    for (let i = 0; i < 2; i++) {
      const k = this.netKick[i];
      const sg = i ? 1 : -1;
      if (k > 0) {
        this.netKick[i] = Math.max(0, k - dt * 1.3);
        const w = Math.sin((1 - k) * 22) * k;
        this.nets[i].scale.set(1 + Math.max(0, w) * 0.35, 1 + w * 0.03, 1 + w * 0.05);
      } else this.nets[i].scale.set(1, 1, 1);
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
