// Medidas oficiais de futsal (metros) e constantes de física
export const HL = 20, HW = 10;            // meia-quadra: 40 x 20
export const GOAL_HW = 1.5, GOAL_H = 2;  // gol 3 x 2
export const GOAL_DEPTH = 0.95, POST_R = 0.04;
export const AREA_R = 6, AREA_SEG = 1.58; // área: quartos de círculo de 6 m + linha de 3,16 m
export const PEN_DIST = 6, PEN2_DIST = 10, CENTER_R = 3, SP_DIST = 5;

// Bola tamanho 4 (62-64 cm, ~420 g), quique baixo
export const R = 0.105, GRAV = 9.81;
export const AIR_K = 0.014;      // arrasto quadrático (1/m)
export const ROLL_DEC = 0.55;    // resistência ao rolamento (m/s²)
export const LIN_DRAG = 0.07;    // atrito linear no piso (1/s)
export const REST = 0.52;        // coeficiente de restituição (bola de futsal quica pouco)
export const MAGNUS = 0.0105;

export const JOG = 5.3, SPRINT = 7.5;

export const DIFFS = {
  amador: { label: 'Amador', react: 0.5, tackle: 0.55, err: 1.6, speed: 0.92, gk: 0.8, pressU: -0.15, shotWill: 0.75 },
  pro: { label: 'Profissional', react: 0.3, tackle: 0.95, err: 1.0, speed: 1.0, gk: 0.95, pressU: 0.15, shotWill: 1 },
  lenda: { label: 'Lenda', react: 0.16, tackle: 1.35, err: 0.65, speed: 1.05, gk: 1.07, pressU: 0.55, shotWill: 1.15 },
};
// IA dos companheiros do jogador humano
export const ALLY = { label: 'Aliado', react: 0.26, tackle: 0.55, err: 1.0, speed: 1.0, gk: 1.0, pressU: 0.1, shotWill: 1 };

export const TEAMS = [
  { id: 'lev', name: 'Leões do Vale', short: 'LEV',
    home: { shirt: '#f5c518', shorts: '#0f5132', socks: '#f5c518', num: '#0f5132' },
    away: { shirt: '#0f5132', shorts: '#f5c518', socks: '#0f5132', num: '#f5c518' },
    gk: { shirt: '#e83e8c', shorts: '#222222', socks: '#e83e8c', num: '#ffffff' },
    r: { atk: 84, pas: 86, def: 78, gk: 80, pace: 82 } },
  { id: 'tub', name: 'Tubarões FC', short: 'TUB',
    home: { shirt: '#1565d8', shorts: '#ffffff', socks: '#1565d8', num: '#ffffff' },
    away: { shirt: '#f2f4f7', shorts: '#1565d8', socks: '#f2f4f7', num: '#1565d8' },
    gk: { shirt: '#ff8c1a', shorts: '#222222', socks: '#ff8c1a', num: '#111111' },
    r: { atk: 80, pas: 82, def: 85, gk: 84, pace: 80 } },
  { id: 'fal', name: 'Falcões Rubros', short: 'FAL',
    home: { shirt: '#d7263d', shorts: '#141414', socks: '#d7263d', num: '#ffffff' },
    away: { shirt: '#141414', shorts: '#d7263d', socks: '#141414', num: '#d7263d' },
    gk: { shirt: '#21c45d', shorts: '#141414', socks: '#21c45d', num: '#111111' },
    r: { atk: 87, pas: 80, def: 76, gk: 77, pace: 87 } },
  { id: 'ser', name: 'Atlético Serra', short: 'SER',
    home: { shirt: '#f4f4f4', shorts: '#0d1b3e', socks: '#f4f4f4', num: '#0d1b3e' },
    away: { shirt: '#0d1b3e', shorts: '#0d1b3e', socks: '#0d1b3e', num: '#ffffff' },
    gk: { shirt: '#ffd400', shorts: '#111111', socks: '#ffd400', num: '#111111' },
    r: { atk: 78, pas: 85, def: 87, gk: 86, pace: 76 } },
  { id: 'cor', name: 'Corsários', short: 'COR',
    home: { shirt: '#1b1b1f', shorts: '#1b1b1f', socks: '#ff7a00', num: '#ff7a00' },
    away: { shirt: '#ff7a00', shorts: '#1b1b1f', socks: '#ff7a00', num: '#1b1b1f' },
    gk: { shirt: '#00b8d9', shorts: '#111111', socks: '#00b8d9', num: '#111111' },
    r: { atk: 83, pas: 79, def: 81, gk: 79, pace: 85 } },
  { id: 'pla', name: 'Real Planalto', short: 'RPL',
    home: { shirt: '#5b2a86', shorts: '#5b2a86', socks: '#f2c14e', num: '#f2c14e' },
    away: { shirt: '#f2c14e', shorts: '#5b2a86', socks: '#f2c14e', num: '#5b2a86' },
    gk: { shirt: '#9be564', shorts: '#111111', socks: '#9be564', num: '#111111' },
    r: { atk: 89, pas: 88, def: 74, gk: 76, pace: 79 } },
];

const NAMES = ['Tavinho', 'Juninho', 'Bruninho', 'Caio', 'Vini', 'Rodrigo', 'Digão', 'Marcel', 'Fefo', 'Lucão',
  'Pedrinho', 'Matheus', 'Gui', 'Nando', 'Serginho', 'Leandro', 'Biel', 'Ruan', 'Tiago', 'Danilo', 'Kelvin',
  'Alemão', 'Baiano', 'Cristian', 'Dieguinho', 'Edu', 'Fábio', 'Gabi', 'Hugo', 'Igor', 'Jonas', 'Kauã', 'Lipe',
  'Murilo', 'Nathan', 'Otávio', 'Paulinho', 'Renan', 'Samuca', 'Wesley', 'Yuri', 'Zezé', 'Betinho', 'Cadu',
  'Dedé', 'Enzo', 'Fumaça', 'Gordinho', 'Índio', 'Jajá', 'Luquinha', 'Maguinho', 'Nenê', 'Pipoca', 'Rato', 'Tita'];
const GKN = ['Paredão', 'Gugu', 'Mancha', 'Arthur', 'Tatu', 'Rafa', 'Sidão', 'Bolota', 'Muralha', 'Gatão', 'Teto', 'Polvo'];
const SKIN = ['#f1c7a5', '#e6b48f', '#d09a6e', '#b57b52', '#8d5a3b', '#6b4129', '#4e2f1e'];
const HAIR = ['#15100c', '#2b1a10', '#4a2e1a', '#7a5532', '#c9a35b', '#0d0d0d', '#5c3b23'];
const BOOTS = ['#111111', '#f2f2f2', '#ff5a1f', '#1fd1ff', '#c6ff3d', '#ff2d6f'];

function rng(seed) {
  let s = 7;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function makeRoster(def) {
  const r = rng(def.id + 'x');
  const pick = a => a[Math.floor(r() * a.length)];
  const used = new Set();
  const nm = list => { let n, k = 0; do { n = pick(list); k++; } while (used.has(n) && k < 50); used.add(n); return n; };
  const v = (b, sp = 6) => Math.round(Math.max(50, Math.min(97, b + (r() * 2 - 1) * sp)));
  const R0 = def.r;
  const mk = (pos, num) => {
    const o = { name: nm(pos === 'GK' ? GKN : NAMES), num, pos, skin: pick(SKIN), hair: pick(HAIR), boot: pick(BOOTS), stamina: 1 };
    o.pace = v(R0.pace + (pos === 'ALA' ? 4 : pos === 'FIX' ? -3 : 0));
    o.pass = v(R0.pas + (pos === 'FIX' ? 3 : 0));
    o.shot = v(R0.atk + (pos === 'PIV' ? 5 : pos === 'FIX' ? -6 : 0));
    o.drib = v(R0.atk + (pos === 'ALA' ? 4 : pos === 'FIX' ? -4 : 0));
    o.def = v(R0.def + (pos === 'FIX' ? 7 : pos === 'PIV' ? -6 : 0));
    o.gk = v(R0.gk, 3);
    return o;
  };
  const gk = mk('GK', 1);
  const order = ['FIX', 'ALA', 'ALA', 'PIV', 'FIX', 'ALA', 'ALA', 'PIV', 'ALA'];
  const nums = [4, 7, 11, 10, 5, 8, 9, 6, 12];
  const field = order.map((p, i) => mk(p, nums[i]));
  return { gk, field };
}

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function colorDist(a, b) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
