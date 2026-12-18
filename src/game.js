// SQUATCH SMASH v1 — Chipee Originals. Vanilla ES modules + Canvas2D + WebAudio.
// Fixed 60 Hz logic. All 14 approved Squatch Smash v1 PNGs are used.
import { drawText, drawTextShadow, textWidth } from './font.js';
import { Sfx, Music } from './audio.js';

const W = 480, H = 320, TS = 16;
const GROUND = 296;            // street surface (feet line)
const ART = './art/';
const EMBED = new URLSearchParams(location.search).has('embed');

// ---------- palette (locked 34) ----------
const C = {
  void: '#000000', ink: '#080410', nightDeep: '#100821', night: '#21104A', uvDeep: '#39107B', uv: '#6B1CD6', uvBright: '#9C4DFF',
  magDeep: '#8C085A', mag: '#FF2CB5', magLight: '#FF79DE', orangeDeep: '#AD3800', orange: '#FF7918', orangeLight: '#FFB242',
  limeDeep: '#297900', lime: '#8CFF18', limeGlow: '#CEFF6B', cyanDeep: '#00698C', cyan: '#18E7FF', cyanGlow: '#9CF7FF',
  gold: '#FFEB39', bone: '#F7F3E7', boneShade: '#BDBAAD', silver: '#DEDBE7', concrete: '#31344A', concreteLight: '#5A597B',
};

// ---------- DOM / canvases ----------
const view = document.getElementById('view');
const vg = view.getContext('2d');
const game = document.createElement('canvas'); game.width = W; game.height = H;
const g = game.getContext('2d');
g.imageSmoothingEnabled = false;

// ---------- assets ----------
const FILES = ['title_logo', 'squatch_hero', 'enemy_drone_cop', 'enemy_fixer_bot', 'enemy_falling_hazard', 'tower_tileset',
  'smash_fx', 'pickups', 'hud_ui', 'bg_smash_layer0_sky', 'bg_smash_layer1_city', 'bg_smash_layer2_searchlights',
  'squatch_smash_v1_preview', 'squatch_smash_v1_sheets'];
const IMG = {};
const loaded = {};
function loadAll() {
  return Promise.all(FILES.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { IMG[n] = im; loaded[n] = true; res(); };
    im.onerror = () => { loaded[n] = false; res(); };
    im.src = ART + n + '.png';
  })));
}

// ---------- drawing helpers ----------
function tile(id, x, y) { g.drawImage(IMG.tower_tileset, (id % 10) * TS, Math.floor(id / 10) * TS, TS, TS, Math.round(x), Math.round(y), TS, TS); }
function frame(img, fw, fh, i, x, y, flip = false, scale = 1) {
  if (!img) return;
  x = Math.round(x); y = Math.round(y);
  if (!flip) { g.drawImage(img, i * fw, 0, fw, fh, x, y, fw * scale, fh * scale); return; }
  g.save(); g.translate(x + fw * scale, y); g.scale(-1, 1); g.drawImage(img, i * fw, 0, fw, fh, 0, 0, fw * scale, fh * scale); g.restore();
}
function fxCell(col, row, x, y, scale = 1) { // centered
  const s = 16 * scale;
  g.drawImage(IMG.smash_fx, col * 16, row * 16, 16, 16, Math.round(x - s / 2), Math.round(y - s / 2), s, s);
}
function fxRect(sx, sy, sw, sh, x, y) { g.drawImage(IMG.smash_fx, sx, sy, sw, sh, Math.round(x - sw / 2), Math.round(y - sh / 2), sw, sh); }
function hudPart(sx, sy, sw, sh, x, y) { g.drawImage(IMG.hud_ui, sx, sy, sw, sh, Math.round(x), Math.round(y), sw, sh); }
const DCHARS = '0123456789%:+x!';
const DSTART = [3, 15, 26, 38, 50, 62, 74, 86, 98, 110, 121, 133, 145, 157, 169];
function digits(str, x, y, gold = false, align = 'left') {
  str = String(str);
  const w = str.length * 8;
  let sx = Math.round(align === 'right' ? x - w : align === 'center' ? x - w / 2 : x);
  const sy = gold ? 52 : 41;
  for (const ch of str) {
    const q = DCHARS.indexOf(ch);
    if (q >= 0) g.drawImage(IMG.hud_ui, DSTART[q], sy, 8, 9, sx, Math.round(y), 8, 9);
    sx += 8;
  }
  return w;
}
function rect(x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function panel(x, y, w, h, border = C.uv) {
  rect(x, y, w, h, C.ink); rect(x + 1, y + 1, w - 2, h - 2, border); rect(x + 2, y + 2, w - 4, h - 4, C.nightDeep);
}

// seeded rng
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ---------- levels ----------
const LEVELS = [
  { name: 'DOWNTOWN', towers: [{ w: 7, f: 5 }, { w: 6, f: 6 }], hits: 2, drones: 1, fixers: 0, droneEvery: 9, hazEvery: 6.5, hazSpeed: 1.6, droneSpeed: 0.8 },
  { name: 'MIDTOWN NEON', towers: [{ w: 6, f: 6 }, { w: 8, f: 7 }, { w: 6, f: 6 }], hits: 2, drones: 1, fixers: 1, droneEvery: 8, hazEvery: 5.5, hazSpeed: 1.8, droneSpeed: 0.95 },
  { name: 'HARBOUR HEIGHTS', towers: [{ w: 7, f: 7 }, { w: 6, f: 8 }, { w: 8, f: 7 }, { w: 6, f: 6 }], hits: 3, drones: 2, fixers: 1, droneEvery: 7, hazEvery: 5, hazSpeed: 2.0, droneSpeed: 1.05 },
  { name: 'FINANCIAL SPIRES', towers: [{ w: 7, f: 8 }, { w: 8, f: 9 }, { w: 7, f: 8 }, { w: 8, f: 9 }], hits: 3, drones: 2, fixers: 2, droneEvery: 6, hazEvery: 4.2, hazSpeed: 2.2, droneSpeed: 1.2 },
  { name: 'MEGACORP BOSS TOWER', boss: true, towers: [{ w: 6, f: 7 }, { w: 11, f: 12, boss: true }, { w: 6, f: 7 }], hits: 3, drones: 2, fixers: 2, droneEvery: 5.5, hazEvery: 3.8, hazSpeed: 2.3, droneSpeed: 1.25 },
];

// ---------- state ----------
const G = {
  state: 'boot', stateT: 0, round: false, paused: false, level: 1, score: 0, hi: 0, lives: 3,
  shake: 0, frame: 0, camX: 0, worldW: W, towersLeft: 0, combo: 0, comboT: 0, newHi: false,
  bossPhase2: false, levelBonus: 0, banner: null,
};
try { G.hi = parseInt(localStorage.getItem('squatch_smash_hiscore') || '0', 10) || 0; } catch (e) {}
let storedHi = G.hi;
function saveHi() {
  if (G.score > G.hi) G.hi = G.score;
  if (G.score > storedHi) { storedHi = G.score; G.newHi = true; try { localStorage.setItem('squatch_smash_hiscore', String(storedHi)); } catch (e) {} }
}

let towers = [], drones = [], fixers = [], hazards = [], pickups = [], shots = [], fx = [], debris = [], pops = [], parts = [], rubbles = [];
let spawnT = { drone: 0, fixer: 0, haz: 0, pick: 0 };
const P = {};

// ---------- level building ----------
function buildTower(def, x, lvlIdx, seed, li) {
  const rng = mulberry(seed);
  const w = def.w, floors = def.f, rows = floors + 2; // roof row + floors + lobby row
  const L = LEVELS[lvlIdx];
  const cells = [];
  const neonWins = [13, 14, 15, 16];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < w; c++) {
      const cell = { kind: 'wall', base: 0, dmg: 0, maxHits: L.hits + (def.boss ? 1 : 0), hits: 0, win: -1, crack: 20, smashV: 24, flash: 0, repair: 0 };
      if (r === 0) { cell.kind = 'roof'; cell.base = c === 0 ? 40 : c === w - 1 ? 42 : 41; cell.maxHits = 1; }
      else if (r === rows - 1) {
        cell.kind = 'lobby';
        cell.base = (c === Math.floor(w / 2) || (w % 2 === 0 && c === w / 2 - 1)) ? 9 : 8;
        if (cell.base === 9) cell.kind = 'door';
      } else {
        const f = r - 1;
        const girder = f > 0 && f % 3 === 0 && (r !== rows - 1);
        if (girder && c > 0 && c < w - 1 && rng() < 0.8) { cell.kind = 'girder'; cell.base = 7; }
        else if (c === 0) { cell.kind = 'edge'; cell.base = 2; }
        else if (c === w - 1) { cell.kind = 'edge'; cell.base = 3; }
        else if (c >= 2 && c <= w - 3 && rng() < 0.78) {
          cell.kind = 'window';
          const pick = rng();
          cell.win = pick < 0.42 ? (rng() < 0.5 ? 10 : 11) : neonWins[Math.floor(rng() * 4)];
          if (rng() < 0.08) cell.win = 12;
          cell.base = cell.win;
          cell.crack = cell.win === 13 ? 21 : (cell.win === 14 || cell.win === 15) ? 22 : (cell.win === 12 || cell.win === 16) ? 23 : 20;
          cell.smashV = [24, 25, 26][Math.floor(rng() * 3)];
        } else {
          cell.kind = 'wall'; cell.base = rng() < 0.5 ? 0 : rng() < 0.6 ? 1 : 4;
        }
        if (def.boss && f === 0 && c === Math.floor(w / 2)) { cell.kind = 'wall'; cell.base = 38; } // boss emblem
      }
      cell.hits = cell.maxHits;
      row.push(cell);
    }
    cells.push(row);
  }
  // decorations: ladder on one side, trim band
  const ladderCol = rng() < 0.5 ? 0 : w - 1;
  const t = {
    x, w, rows, floors, cells, boss: !!def.boss, collapsed: false, collapsing: false, collapseT: 0, sink: 0,
    ladderCol, seed, rubble: [], totalHits: 0, li,
    top: GROUND - rows * TS,
  };
  for (let r = 1; r < rows - 1; r++) for (let c = 0; c < w; c++) t.totalHits += cells[r][c].maxHits;
  return t;
}
function towerHP(t) { let s = 0; for (let r = 1; r < t.rows - 1; r++) for (let c = 0; c < t.w; c++) s += t.cells[r][c].hits; return s; }
function integrity(t) { return t.totalHits ? towerHP(t) / t.totalHits : 0; }
function towerRect(t) { return { x: t.x, y: t.top, w: t.w * TS, h: t.rows * TS }; }

function buildLevel(n) {
  const li = n - 1, L = LEVELS[li];
  towers = []; drones = []; fixers = []; hazards = []; pickups = []; shots = []; fx = []; debris = []; pops = []; parts = []; rubbles = [];
  let x = 120;
  L.towers.forEach((def, i) => {
    towers.push(buildTower(def, x, li, 1000 * n + i * 77 + 5, i));
    x += def.w * TS + 84 + (i % 2) * 24;
  });
  G.worldW = x + 60;
  G.towersLeft = towers.length;
  G.bossPhase2 = false;
  G.camX = 0;
  resetPlayer(36);
  spawnT = { drone: 3.0, fixer: 7.0, haz: 3.5, pick: 6 };
  for (let i = 0; i < L.drones; i++) spawnDrone(i);
  Music.setLevel(n);
}

function resetPlayer(x) {
  Object.assign(P, {
    x, y: GROUND, vx: 0, vy: 0, face: 1, mode: 'ground', tower: null, side: 1,
    anim: 'idle', animT: 0, smash: 0, smashHit: false, roar: 0, hurt: 0, inv: 0, hp: 6, maxhp: 6,
    rage: 20, rageMode: 0, shield: 0, roarCd: 0, climbSfx: 0, dead: false, deadT: 0, onRoof: false, coyote: 0,
  });
}

// ---------- spawning ----------
function spawnDrone() {
  const fromLeft = Math.random() < 0.5;
  const L = LEVELS[G.level - 1];
  drones.push({
    x: fromLeft ? G.camX - 30 : G.camX + W + 30, y: rnd(60, 170), dir: fromLeft ? 1 : -1, t: rnd(0, 6),
    speed: L.droneSpeed * rnd(0.9, 1.15), hp: G.level >= 4 ? 2 : 1, shootT: rnd(1.5, 3.5), dead: false, flash: 0, boss: false,
    amp: rnd(8, 20),
  });
}
function spawnFixer() {
  // choose a tower with damage
  const cand = towers.filter(t => !t.collapsed && !t.collapsing && integrity(t) < 0.98);
  if (!cand.length) return false;
  const t = cand[Math.floor(Math.random() * cand.length)];
  const fromLeft = Math.random() < 0.5;
  fixers.push({ x: fromLeft ? G.camX - 30 : G.camX + W + 30, y: rnd(70, 150), t: 0, target: null, tower: t, repairT: 0, dead: false, hp: 1, flash: 0, state: 'seek' });
  return true;
}
function spawnHazard() {
  const kinds = [0, 1, 2, 3];
  const live = towers.filter(t => !t.collapsed && !t.collapsing);
  let x;
  if (live.length && Math.random() < 0.7) { const t = live[Math.floor(Math.random() * live.length)]; x = t.x + rnd(-10, t.w * TS + 10); }
  else x = P.x + rnd(-80, 80);
  x = clamp(x, G.camX + 10, G.camX + W - 10);
  hazards.push({ x, y: G.round ? -30 : -20 + 0, vy: 0.3, kind: kinds[irnd(0, 3)], t: 0, dead: false, warn: 0.7, landed: 0 });
  Sfx.drop();
}
function spawnPickup(x, y, force) {
  const r = Math.random();
  let kind;
  if (force !== undefined) kind = force;
  else if (r < 0.34) kind = 0; else if (r < 0.68) kind = 1; else if (r < 0.9) kind = 2; else kind = 3;
  pickups.push({ x, y, vy: -1.5, kind, t: 0, grounded: false, life: 12 });
}

// ---------- fx ----------
function addFx(kind, x, y, opts = {}) { fx.push(Object.assign({ kind, x, y, t: 0, scale: 1 }, opts)); }
function burst(x, y, col, n = 8, spd = 2) {
  for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), s = rnd(0.4, spd); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: rnd(0.3, 0.7), t: 0, col, g: 0.12 }); }
}
function debrisBurst(x, y, n = 5) {
  for (let i = 0; i < n; i++) debris.push({ x, y, vx: rnd(-2.2, 2.2), vy: rnd(-3.5, -1), f: irnd(4, 7), t: 0, life: rnd(0.6, 1.1), rot: 0 });
}
function popup(kind, x, y) { pops.push({ kind, x, y, t: 0 }); }
function shake(a) { G.shake = Math.max(G.shake, a); }

function addScore(n) { G.score += Math.round(n); if (G.score > G.hi) G.hi = G.score; }

// ---------- combat ----------
function playerBox() { return { x: P.x - 11, y: P.y - 40, w: 22, h: 40 }; }

function smashTargets() {
  // returns tiles to hit: the tile in front (facing) at chest height, plus neighbours for rage
  const out = [];
  for (const t of towers) {
    if (t.collapsed || t.collapsing) continue;
    const tw = t.w * TS;
    let cx;
    if (P.mode === 'climb' && P.tower === t) cx = P.x + P.face * 4;
    else if (P.mode === 'roof' && P.tower === t) cx = P.x;
    else {
      // ground/air: must be adjacent to the face
      if (P.x + 22 < t.x || P.x - 22 > t.x + tw) continue;
      cx = P.face > 0 ? Math.max(P.x + 10, t.x + 4) : Math.min(P.x - 10, t.x + tw - 4);
      cx = clamp(cx, t.x + 2, t.x + tw - 2);
    }
    let cy = P.mode === 'roof' && P.tower === t ? t.top + TS + 8 : P.y - 24;
    if (P.mode === 'roof' && P.tower === t) cx = clamp(P.x + P.face * 12, t.x + 2, t.x + tw - 2);
    const c = Math.floor((cx - t.x) / TS), r = Math.floor((cy - t.top) / TS);
    if (r < 0 || r >= t.rows) continue;
    const cc = clamp(c, 0, t.w - 1);
    out.push({ t, r, c: cc });
    if (P.rageMode > 0) {
      for (const [dr, dc] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const rr = r + dr, ccc = cc + dc;
        if (rr >= 0 && rr < t.rows && ccc >= 0 && ccc < t.w) out.push({ t, r: rr, c: ccc });
      }
    }
  }
  return out;
}

function damageCell(t, r, c, dmg) {
  const cell = t.cells[r][c];
  const x = t.x + c * TS + 8, y = t.top + r * TS + 8;
  if (cell.kind === 'roof') return false;
  if (cell.hits <= 0) { // already a hole: punch chips
    debrisBurst(x, y, 2); return false;
  }
  const before = cell.hits;
  cell.hits = Math.max(0, cell.hits - dmg);
  cell.flash = 0.12;
  const lost = before - cell.hits;
  const mult = comboMult();
  if (cell.hits <= 0) {
    cell.dmg = 3;
    addScore((cell.kind === 'window' ? 150 : 100) * mult);
    addFx('burst', x, y, { scale: 1.6 }); addFx('dust', x, y + 4, { scale: 1.4 });
    debrisBurst(x, y, 6); burst(x, y, C.lime, 5, 2);
    popup(cell.kind === 'window' ? 'smash' : '250', x, y - 8);
    Sfx.crumble(); shake(3.5);
    if (cell.kind === 'window' && Math.random() < 0.22) spawnPickup(x, y);
    G.combo++; G.comboT = 1.6;
  } else {
    cell.dmg = cell.hits <= cell.maxHits / 2 ? 2 : 1;
    addScore(50 * mult * lost);
    addFx('crack', x, y, { scale: 1.2 });
    debrisBurst(x, y, 3);
    Sfx.crack(); shake(1.8);
    G.combo++; G.comboT = 1.6;
  }
  P.rage = clamp(P.rage + 5 * lost, 0, 100);
  if (P.rage >= 100 && P.rageMode <= 0) { P.rageMode = 8; popup('rage', P.x, P.y - 52); }
  checkCollapse(t);
  return true;
}
function comboMult() { return G.combo >= 12 ? 3 : G.combo >= 6 ? 2 : 1; }

function checkCollapse(t) {
  if (t.collapsed || t.collapsing) return;
  if (towerHP(t) <= 0) startCollapse(t);
}
function startCollapse(t) {
  t.collapsing = true; t.collapseT = 0;
  Sfx.collapse(); shake(9);
  addScore(1000 * G.level + (t.boss ? 5000 : 0));
  popup('500', t.x + t.w * TS / 2, t.top + 30);
  G.banner = { text: t.boss ? 'MEGACORP TOWER DOWN!' : 'TOWER COLLAPSE!', t: 2.2 };
  // throw debris from every row
  for (let i = 0; i < 26; i++) debris.push({ x: t.x + rnd(0, t.w * TS), y: t.top + rnd(0, t.rows * TS), vx: rnd(-3, 3), vy: rnd(-4, 0), f: irnd(4, 7), t: 0, life: rnd(0.8, 1.6) });
  if (P.tower === t && (P.mode === 'climb' || P.mode === 'roof')) { P.mode = 'air'; P.tower = null; P.vy = -2; P.vx = (P.x < t.x + t.w * TS / 2 ? -1 : 1) * 1.5; }
  // clear drones near tower
  for (const d of drones) if (!d.dead && d.x > t.x - 20 && d.x < t.x + t.w * TS + 20) killDrone(d, 200);
}
function finishCollapse(t) {
  t.collapsed = true; t.collapsing = false;
  G.towersLeft--;
  // rubble pile
  const pile = [];
  for (let c = 0; c < t.w; c++) pile.push([50, 51, 52, 53, 54, 55][irnd(0, 5)]);
  rubbles.push({ x: t.x, w: t.w, tiles: pile });
  if (Math.random() < 0.8) spawnPickup(t.x + t.w * TS / 2, GROUND - 60);
  if (G.towersLeft <= 0) levelClear();
}

function doSmashHit() {
  const targets = smashTargets();
  let hitSomething = false;
  const dmg = P.rageMode > 0 ? 2 : 1;
  for (const s of targets) { if (damageCell(s.t, s.r, s.c, dmg)) hitSomething = true; }
  if (!hitSomething && targets.length) { /* punched a hole */ hitSomething = true; }
  Sfx.smash();
  const hx = P.x + P.face * 18, hy = P.y - 24;
  addFx('burst', hx, hy, { scale: P.rageMode > 0 ? 2.4 : 1.5 });
  addFx('sparks', hx, hy, { scale: 1.3 });
  shake(hitSomething ? 3 : 1.5);
  // enemies in front
  const box = { x: P.face > 0 ? P.x - 4 : P.x - 40, y: P.y - 46, w: 44, h: 50 };
  if (P.rageMode > 0) { box.x -= 12; box.w += 24; box.y -= 8; box.h += 16; }
  for (const d of drones) if (!d.dead && overlap(box, { x: d.x - 14, y: d.y - 12, w: 28, h: 24 })) { d.hp -= dmg; d.flash = 0.15; if (d.hp <= 0) killDrone(d, 300); else { Sfx.zap(); burst(d.x, d.y, C.cyan, 6); } }
  for (const f of fixers) if (!f.dead && overlap(box, { x: f.x - 14, y: f.y - 14, w: 28, h: 28 })) killFixer(f);
  for (const h of hazards) if (!h.dead && overlap(box, { x: h.x - 11, y: h.y - 11, w: 22, h: 22 })) smashHazard(h);
  for (const s of shots) if (!s.dead && overlap(box, { x: s.x - 4, y: s.y - 4, w: 8, h: 8 })) { s.dead = true; burst(s.x, s.y, C.mag, 4); addScore(25); }
}

function killDrone(d, pts) {
  if (d.dead) return;
  d.dead = true; addScore(pts * comboMult());
  addFx('burst', d.x, d.y, { scale: 1.8 }); addFx('sparks', d.x, d.y); debrisBurst(d.x, d.y, 4);
  burst(d.x, d.y, C.orange, 8, 2.5); Sfx.enemyDown(); shake(2);
  popup('250', d.x, d.y - 10);
  if (Math.random() < 0.25) spawnPickup(d.x, d.y);
  P.rage = clamp(P.rage + 8, 0, 100);
}
function killFixer(f) {
  if (f.dead) return;
  f.dead = true; addScore(400 * comboMult());
  addFx('burst', f.x, f.y, { scale: 1.8 }); burst(f.x, f.y, C.orangeLight, 8, 2.5); Sfx.enemyDown();
  popup('500', f.x, f.y - 12);
  if (Math.random() < 0.3) spawnPickup(f.x, f.y);
  P.rage = clamp(P.rage + 10, 0, 100);
}
function smashHazard(h) {
  if (h.dead) return;
  h.dead = true; addScore(100);
  addFx(h.kind === 2 ? 'slime' : 'dust', h.x, h.y, { scale: 1.4 }); burst(h.x, h.y, h.kind === 2 ? C.lime : C.boneShade, 6);
  Sfx.crack();
}

function doRoar() {
  if (P.roarCd > 0 || P.dead) return;
  P.roarCd = 6; P.roar = 0.7;
  Sfx.roar(); shake(5);
  addFx('roar', P.x, P.y - 24);
  const R = 120;
  let n = 0;
  for (const d of drones) if (!d.dead && Math.hypot(d.x - P.x, d.y - (P.y - 24)) < R) { d.hp--; if (d.hp <= 0) killDrone(d, 300); else { d.flash = 0.2; d.stun = 1.5; } n++; }
  for (const f of fixers) if (!f.dead && Math.hypot(f.x - P.x, f.y - (P.y - 24)) < R) { killFixer(f); n++; }
  for (const h of hazards) if (!h.dead && Math.hypot(h.x - P.x, h.y - (P.y - 24)) < R + 10) { smashHazard(h); n++; }
  for (const s of shots) if (!s.dead && Math.hypot(s.x - P.x, s.y - (P.y - 24)) < R) { s.dead = true; burst(s.x, s.y, C.mag, 3); }
  if (n) popup('x3', P.x, P.y - 56);
}

function hurtPlayer(dmg, fromX) {
  if (P.inv > 0 || P.dead) return;
  if (P.shield > 0) { P.shield = 0; P.inv = 1.0; addFx('burst', P.x, P.y - 22, { scale: 2 }); Sfx.zap(); burst(P.x, P.y - 22, C.lime, 10); return; }
  P.hp -= dmg; P.hurt = 0.45; P.inv = 1.6; G.combo = 0;
  Sfx.hurt(); shake(4);
  if (P.mode !== 'climb') { P.vx = (P.x < fromX ? -1 : 1) * 2; }
  if (P.hp <= 0) killPlayer();
}
function killPlayer() {
  P.dead = true; P.deadT = 0; P.hp = 0;
  if (P.mode === 'climb' || P.mode === 'roof') { P.mode = 'air'; P.tower = null; }
  burst(P.x, P.y - 20, C.magLight, 14, 3);
}

// ---------- input ----------
const keys = {};
const touch = { left: false, right: false, up: false, down: false, smash: false, roar: false };
const pressed = {}; // edge-triggered
const latch = { smash: false, roar: false, up: false };
function held(a) {
  switch (a) {
    case 'left': return keys.ArrowLeft || keys.KeyA || touch.left;
    case 'right': return keys.ArrowRight || keys.KeyD || touch.right;
    case 'up': return keys.ArrowUp || keys.KeyW || touch.up;
    case 'down': return keys.ArrowDown || keys.KeyS || touch.down;
    case 'smash': return keys.Space || keys.KeyZ || keys.KeyJ || touch.smash;
    case 'roar': return keys.KeyX || keys.KeyK || keys.ShiftLeft || touch.roar;
  }
  return false;
}
function edge(a) { const h = !!held(a); const was = !!pressed[a]; pressed[a] = h; let e = h && !was; if (latch[a]) { if (!was) e = true; latch[a] = false; } return e; }

// ---------- update ----------
function towerAt(x, y, pad = 0) {
  for (const t of towers) {
    if (t.collapsed || t.collapsing) continue;
    if (x >= t.x - pad && x <= t.x + t.w * TS + pad && y > t.top - 2 && y <= GROUND + 1) return t;
  }
  return null;
}
function grabTower(x, feetY) {
  for (const t of towers) {
    if (t.collapsed || t.collapsing) continue;
    if (x >= t.x - 12 && x <= t.x + t.w * TS + 12 && feetY > t.top + 8 && feetY <= GROUND + 1) return t;
  }
  return null;
}
function roofUnder(x, feetY) {
  for (const t of towers) {
    if (t.collapsed || t.collapsing) continue;
    if (x >= t.x - 4 && x <= t.x + t.w * TS + 4 && Math.abs(feetY - t.top) < 6) return t;
  }
  return null;
}

function updatePlayer(dt) {
  const F = dt * 60;
  P.animT += dt;
  if (P.inv > 0) P.inv -= dt;
  if (P.hurt > 0) P.hurt -= dt;
  if (P.roarCd > 0) P.roarCd -= dt;
  if (P.shield > 0) P.shield -= dt;
  if (P.rageMode > 0) { P.rageMode -= dt; P.rage = Math.max(0, (P.rageMode / 8) * 100); if (P.rageMode <= 0) P.rage = 0; }
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }

  if (P.dead) {
    P.deadT += dt;
    if (P.y < GROUND) { P.vy += 0.25 * F; P.y = Math.min(GROUND, P.y + P.vy * F); }
    if (P.deadT > 1.8) {
      G.lives--;
      if (G.lives < 0) { gameOver(); }
      else { const x = P.x; resetPlayer(x); P.inv = 2.5; }
    }
    return;
  }

  const L = held('left'), R = held('right'), U = held('up'), D = held('down');
  const smashEdge = edge('smash'), roarEdge = edge('roar');

  if (roarEdge) doRoar();
  if (P.roar > 0) P.roar -= dt;

  // smash state machine
  if (P.smash > 0) {
    P.smash -= dt;
    if (!P.smashHit && P.smash <= 0.2) { P.smashHit = true; doSmashHit(); }
  } else if (smashEdge) {
    P.smash = 0.32; P.smashHit = false; Sfx.windup();
  }
  if (smashEdge && P.smash > 0.3 && (P.mode === 'ground' || P.mode === 'air')) {
    const t = grabTower(P.x, P.y);
    if (t) {
      const inside = P.x > t.x + 6 && P.x < t.x + t.w * TS - 6;
      if (!inside) P.face = P.x <= t.x + 6 ? 1 : -1;
    }
  }
  const busy = P.smash > 0;

  const walk = 1.55, climb = 1.25;
  if (P.mode === 'ground' || P.mode === 'roof') {
    let mv = (R ? 1 : 0) - (L ? 1 : 0);
    if (busy && P.mode === 'ground') mv = 0;
    P.vx = mv * walk;
    if (mv) P.face = mv;
    P.x += P.vx * F;
    P.x = clamp(P.x, 14, G.worldW - 14);
    if (P.mode === 'roof') {
      const t = P.tower;
      if (smashEdge && P.smash > 0.3 && t) { // roof smashes pound the top floor
        const tl = t.x + 14, tr = t.x + t.w * TS - 14;
        if (P.x - tl < 12) P.face = 1; else if (tr - P.x < 12) P.face = -1;
      }
      if (!t || t.collapsed || t.collapsing || P.x < t.x - 6 || P.x > t.x + t.w * TS + 6) { P.mode = 'air'; P.vy = 0; P.tower = null; }
      else if (D) { // climb down the face
        P.mode = 'climb'; P.y = t.top + 30; P.x = clamp(P.x, t.x + 14, t.x + t.w * TS - 14);
      } else if (U && !busy) { P.mode = 'air'; P.vy = -4.2; P.tower = null; Sfx.jump(); }
    } else {
      // grab a tower: up while overlapping a tower face
      const t = grabTower(P.x, P.y);
      if (t && U) { P.mode = 'climb'; P.tower = t; if (P.x < t.x + 8) P.face = 1; else if (P.x > t.x + t.w * TS - 8) P.face = -1; P.x = clamp(P.x, t.x + 8, t.x + t.w * TS - 8); }
      else if (U && !busy) { P.mode = 'air'; P.vy = -4.4; Sfx.jump(); }
    }
  } else if (P.mode === 'air') {
    let mv = (R ? 1 : 0) - (L ? 1 : 0);
    P.vx = mv * walk * 0.9 + (mv ? 0 : P.vx * 0.9);
    if (mv) P.face = mv;
    P.x = clamp(P.x + P.vx * F, 14, G.worldW - 14);
    const prevY = P.y;
    P.vy += 0.24 * F; P.y += P.vy * F;
    // grab tower in air with up or by touching while rising? up grabs
    const t = grabTower(P.x, P.y);
    const toward = t && ((R && P.x < t.x + t.w * TS / 2) || (L && P.x > t.x + t.w * TS / 2)) && (P.x < t.x + 4 || P.x > t.x + t.w * TS - 4);
    if (t && (U || toward)) { P.mode = 'climb'; P.tower = t; P.vy = 0; P.x = clamp(P.x, t.x + 8, t.x + t.w * TS - 8); }
    // land on roof
    if (P.mode === 'air' && P.vy >= 0) {
      for (const tw of towers) {
        if (tw.collapsed || tw.collapsing) continue;
        if (P.x >= tw.x - 4 && P.x <= tw.x + tw.w * TS + 4 && prevY <= tw.top + 1 && P.y >= tw.top) { P.y = tw.top; P.mode = 'roof'; P.tower = tw; P.vy = 0; Sfx.land(); break; }
      }
    }
    if (P.mode === 'air' && P.y >= GROUND) { P.y = GROUND; P.mode = 'ground'; if (P.vy > 2) Sfx.land(); P.vy = 0; }
  } else if (P.mode === 'climb') {
    const t = P.tower;
    if (!t || t.collapsed || t.collapsing) { P.mode = 'air'; P.tower = null; P.vy = 0; }
    else {
      let mvx = (R ? 1 : 0) - (L ? 1 : 0);
      let mvy = (D ? 1 : 0) - (U ? 1 : 0);
      if (mvx) P.face = mvx;
      P.x += mvx * climb * 0.85 * F;
      P.y += mvy * climb * F;
      if (mvx || mvy) { P.climbSfx -= dt; if (P.climbSfx <= 0) { Sfx.climb(); P.climbSfx = 0.22; } P.moving = true; } else P.moving = false;
      const lx = t.x - 2, rx = t.x + t.w * TS + 2;
      if (mvx && (P.x < lx + 4 || P.x > rx - 4)) { // slip off the side
        P.mode = 'air'; P.vx = P.x < lx ? -1 : 1; P.vy = 0; P.tower = null;
      } else if (P.y - 40 <= t.top - 6 || P.y <= t.top + 2) { // mantle onto roof
        P.y = t.top; P.mode = 'roof'; P.x = clamp(P.x, t.x + 6, t.x + t.w * TS - 6);
      } else if (P.y >= GROUND) { P.y = GROUND; P.mode = 'ground'; P.tower = null; }
      if (P.mode === 'climb' && smashEdge === false && held('smash') === false && D && false) {}
    }
  }
}

function updateDrones(dt) {
  const F = dt * 60;
  for (const d of drones) {
    if (d.dead) continue;
    d.t += dt; if (d.flash > 0) d.flash -= dt;
    if (d.stun > 0) { d.stun -= dt; continue; }
    // hover toward player's height loosely, patrol
    d.x += d.dir * d.speed * F;
    const ty = clamp(P.y - 60, 50, 200);
    d.y += Math.sin(d.t * 2.2) * 0.5 * F + (ty - d.y) * 0.004 * F;
    d.y = clamp(d.y, 44, 230);
    if (d.dir > 0 && d.x > G.camX + W + 50) { d.dir = -1; }
    if (d.dir < 0 && d.x < G.camX - 50) { d.dir = 1; }
    // occasionally turn toward player
    if (Math.random() < 0.003) d.dir = P.x > d.x ? 1 : -1;
    d.shootT -= dt;
    if (d.shootT <= 0 && Math.abs(d.x - P.x) < 200 && !P.dead) {
      d.shootT = rnd(2.2, 4.0) - G.level * 0.15;
      const ang = Math.atan2((P.y - 22) - d.y, P.x - d.x);
      const sp = 1.7 + G.level * 0.15;
      shots.push({ x: d.x, y: d.y + 10, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, dead: false, t: 0 });
      Sfx.zap();
    }
    if (!P.dead && overlap(playerBox(), { x: d.x - 12, y: d.y - 8, w: 24, h: 20 })) hurtPlayer(1, d.x);
  }
  drones = drones.filter(d => !d.dead);
}
function updateShots(dt) {
  const F = dt * 60;
  for (const s of shots) {
    s.x += s.vx * F; s.y += s.vy * F; s.t += dt;
    if (s.t > 5 || s.y > GROUND) s.dead = true;
    if (!P.dead && overlap(playerBox(), { x: s.x - 3, y: s.y - 3, w: 6, h: 6 })) { s.dead = true; hurtPlayer(1, s.x); }
  }
  shots = shots.filter(s => !s.dead);
}
function findDamagedCell(t) {
  const opts = [];
  for (let r = 1; r < t.rows - 1; r++) for (let c = 0; c < t.w; c++) { const cl = t.cells[r][c]; if (cl.hits < cl.maxHits) opts.push({ r, c, cl }); }
  if (!opts.length) return null;
  // prefer smashed holes
  opts.sort((a, b) => a.cl.hits - b.cl.hits);
  return opts[Math.floor(Math.random() * Math.min(3, opts.length))];
}
function updateFixers(dt) {
  const F = dt * 60;
  for (const f of fixers) {
    if (f.dead) continue;
    f.t += dt; if (f.flash > 0) f.flash -= dt;
    const t = f.tower;
    if (!t || t.collapsed || t.collapsing) { f.state = 'leave'; }
    if (f.state === 'seek') {
      if (!f.target || f.target.cl.hits >= f.target.cl.maxHits) f.target = findDamagedCell(t);
      if (!f.target) { f.state = 'leave'; }
      else {
        const tx = t.x + f.target.c * TS + 8 + 14, ty = t.top + f.target.r * TS + 8;
        const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
        if (d < 3) { f.state = 'repair'; f.repairT = 0; }
        else { const sp = 0.9 + G.level * 0.08; f.x += dx / d * sp * F; f.y += dy / d * sp * F; }
      }
    } else if (f.state === 'repair') {
      f.repairT += dt;
      f.y += Math.sin(f.t * 8) * 0.2;
      if (!f.target || f.target.cl.hits >= f.target.cl.maxHits) { f.state = 'seek'; f.target = null; continue; }
      if (f.repairT >= Math.max(1.1, 2.0 - G.level * 0.15)) {
        const cl = f.target.cl;
        cl.hits = Math.min(cl.maxHits, cl.hits + 1);
        cl.dmg = cl.hits >= cl.maxHits ? 0 : cl.hits <= cl.maxHits / 2 ? 2 : 1;
        cl.repair = 0.3;
        Sfx.repair();
        addFx('sparks', t.x + f.target.c * TS + 8, t.top + f.target.r * TS + 8, { scale: 0.9 });
        f.repairT = 0; f.target = null; f.state = 'seek';
      }
    } else if (f.state === 'leave') {
      f.x += 1.2 * F; f.y -= 0.4 * F;
      if (f.x > G.camX + W + 60 || f.y < -40) f.dead = true;
    }
    if (!P.dead && overlap(playerBox(), { x: f.x - 11, y: f.y - 11, w: 22, h: 22 })) hurtPlayer(1, f.x);
  }
  fixers = fixers.filter(f => !f.dead);
}
function updateHazards(dt) {
  const F = dt * 60;
  const L = LEVELS[G.level - 1];
  for (const h of hazards) {
    if (h.dead) continue;
    h.t += dt;
    if (h.warn > 0) { h.warn -= dt; continue; }
    h.vy = Math.min(L.hazSpeed + 1.2, h.vy + 0.06 * F);
    h.y += h.vy * F;
    if (!P.dead && overlap(playerBox(), { x: h.x - 9, y: h.y - 9, w: 18, h: 18 })) {
      hurtPlayer(h.kind === 2 || h.kind === 3 ? 2 : 1, h.x); smashHazard(h); continue;
    }
    if (h.y >= GROUND - 8) {
      h.dead = true;
      addFx(h.kind === 2 ? 'slime' : 'dust', h.x, GROUND - 6, { scale: 1.5 });
      debrisBurst(h.x, GROUND - 8, 3);
      // splash damage if close
      if (!P.dead && P.mode !== 'climb' && Math.abs(P.x - h.x) < 22 && P.y > GROUND - 30) hurtPlayer(1, h.x);
    }
  }
  hazards = hazards.filter(h => !h.dead);
}
function updatePickups(dt) {
  const F = dt * 60;
  for (const p of pickups) {
    p.t += dt;
    if (!p.grounded) {
      p.vy += 0.15 * F; p.y += p.vy * F;
      let floor = GROUND - 10;
      for (const t of towers) if (!t.collapsed && !t.collapsing && p.x > t.x && p.x < t.x + t.w * TS && Math.abs(p.y - (t.top - 10)) < 8 && p.vy > 0 && p.y < t.top) floor = t.top - 10;
      if (p.y >= floor) { p.y = floor; p.grounded = true; }
    }
    p.life -= dt;
    if (p.life <= 0) p.dead = true;
    if (!P.dead && overlap(playerBox(), { x: p.x - 10, y: p.y - 10, w: 20, h: 20 })) { p.dead = true; collectPickup(p); }
  }
  pickups = pickups.filter(p => !p.dead);
}
function collectPickup(p) {
  switch (p.kind) {
    case 0: P.rage = 100; P.rageMode = 8; popup('rage', p.x, p.y - 10); Sfx.pickup(); break;
    case 1: P.hp = Math.min(P.maxhp, P.hp + 2); addScore(100); Sfx.pickup(); break;
    case 2: P.shield = 12; addScore(100); Sfx.pickup(); break;
    case 3: G.lives++; Sfx.oneUp(); break;
  }
  burst(p.x, p.y, [C.mag, C.orange, C.lime, C.cyan][p.kind], 10, 2);
  addFx('sparks', p.x, p.y);
}
function updateFx(dt) {
  const F = dt * 60;
  for (const e of fx) e.t += dt;
  fx = fx.filter(e => e.t < (e.kind === 'roar' ? 0.7 : 0.42));
  for (const d of debris) { d.t += dt; d.x += d.vx * F; d.vy += 0.18 * F; d.y += d.vy * F; if (d.y > GROUND + 6) { d.y = GROUND + 6; d.vy *= -0.3; d.vx *= 0.6; } }
  debris = debris.filter(d => d.t < d.life);
  for (const p of parts) { p.t += dt; p.x += p.vx * F; p.y += p.vy * F; p.vy += p.g * F; }
  parts = parts.filter(p => p.t < p.life);
  for (const p of pops) { p.t += dt; p.y -= 0.4 * F; }
  pops = pops.filter(p => p.t < 0.9);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 18);
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
}

function updateTowers(dt) {
  for (const t of towers) {
    for (const row of t.cells) for (const c of row) { if (c.flash > 0) c.flash -= dt; if (c.repair > 0) c.repair -= dt; }
    if (t.collapsing) {
      t.collapseT += dt;
      t.sink = Math.min(1, t.collapseT / 1.6);
      if (Math.random() < 0.5) addFx('dust', t.x + rnd(0, t.w * TS), GROUND - rnd(0, 30) - t.sink * 20, { scale: rnd(1.2, 2.2) });
      if (Math.random() < 0.3) debris.push({ x: t.x + rnd(0, t.w * TS), y: t.top + t.sink * t.rows * TS, vx: rnd(-2, 2), vy: rnd(-2, 0), f: irnd(4, 7), t: 0, life: 0.8 });
      shake(2.5);
      if (t.collapseT >= 1.6) finishCollapse(t);
    }
  }
}

function spawns(dt) {
  const L = LEVELS[G.level - 1];
  if (G.towersLeft <= 0) return;
  spawnT.drone -= dt; spawnT.fixer -= dt; spawnT.haz -= dt; spawnT.pick -= dt;
  if (spawnT.drone <= 0) { spawnT.drone = L.droneEvery * rnd(0.8, 1.2); if (drones.length < L.drones + 1) spawnDrone(); }
  if (spawnT.fixer <= 0) { spawnT.fixer = 6.5; if (fixers.length < L.fixers) spawnFixer(); }
  if (spawnT.haz <= 0) { spawnT.haz = L.hazEvery * rnd(0.8, 1.2); spawnHazard(); }
  if (spawnT.pick <= 0) { spawnT.pick = 14; if (pickups.length < 2) spawnPickup(clamp(P.x + rnd(-160, 160), G.camX + 20, G.camX + W - 20), -10); }
  // boss phase 2
  const boss = towers.find(t => t.boss);
  if (boss && !boss.collapsed && !G.bossPhase2 && integrity(boss) < 0.5) {
    G.bossPhase2 = true; G.banner = { text: 'MEGACORP SECURITY ALERT!', t: 2.2 }; Sfx.boss();
    spawnDrone(); spawnDrone(); spawnFixer();
  }
}

function updateCamera(dt) {
  const target = clamp(P.x - W / 2, 0, Math.max(0, G.worldW - W));
  G.camX += (target - G.camX) * Math.min(1, dt * 6);
}

function update(dt) {
  G.frame++;
  G.stateT += dt;
  if (G.state === 'title' || G.state === 'howto' || G.state === 'art') { updateFx(dt); return; }
  if (G.paused) return;
  if (G.state === 'intro') {
    updateFx(dt);
    if (G.stateT > 2.2 || edge('smash') || edge('roar')) { G.state = 'play'; G.stateT = 0; edge('smash'); edge('roar'); }
    return;
  }
  if (G.state === 'play') {
    updatePlayer(dt);
    updateDrones(dt); updateShots(dt); updateFixers(dt); updateHazards(dt); updatePickups(dt);
    updateTowers(dt); spawns(dt); updateCamera(dt); updateFx(dt);
    return;
  }
  if (G.state === 'clear') {
    updateFx(dt); updateCamera(dt);
    if (G.stateT > 1.2) { // keep debris settling
      P.roar = 1; // roar pose
    }
    if (G.stateT > 4.5 || ((edge('smash')) && G.stateT > 1.0)) {
      if (G.level >= LEVELS.length) victory();
      else { G.level++; startLevel(G.level); }
    }
    return;
  }
  if (G.state === 'over' || G.state === 'victory') {
    updateFx(dt);
    if (G.stateT > 1.0 && (edge('smash') || edge('roar') || keys._start)) { keys._start = false; startRun(); }
    return;
  }
}

function startRun() {
  G.score = 0; G.lives = 3; G.level = 1; G.newHi = false; G.combo = 0;
  startLevel(1);
  Sfx.start(); Music.start();
}
function startLevel(n) {
  G.level = n; buildLevel(n);
  G.state = 'intro'; G.stateT = 0; G.paused = false;
  if (LEVELS[n - 1].boss) Sfx.boss();
}
function levelClear() {
  if (G.state !== 'play') return;
  G.state = 'clear'; G.stateT = 0;
  const bonus = 500 * G.level + Math.max(0, G.lives) * 250;
  G.levelBonus = bonus; addScore(bonus);
  saveHi(); Sfx.levelClear();
  pickups = []; hazards = [];
}
function gameOver() { G.state = 'over'; G.stateT = 0; saveHi(); Sfx.gameOver(); }
function victory() { G.state = 'victory'; G.stateT = 0; addScore(5000); saveHi(); Sfx.levelClear(); }
function goTitle() { saveHi(); G.state = 'title'; G.stateT = 0; G.paused = false; buildLevel(1); }

// ---------- rendering ----------
let bgT = 0;
function drawBG(camX, ox = 0, oy = 0, viewW = W, viewH = H, yShift = 0) {
  const layers = [['bg_smash_layer0_sky', 0.08], ['bg_smash_layer1_city', 0.25], ['bg_smash_layer2_searchlights', 0.45]];
  for (const [name, f] of layers) {
    const img = IMG[name]; if (!img) continue;
    let off = -((camX * f + (name.includes('layer2') ? bgT * 6 : 0)) % 480);
    off = Math.floor(off);
    for (let x = off - 480; x < viewW + 480; x += 480) {
      // draw full layer; vertical shift for round mode
      g.drawImage(img, Math.round(ox + x), Math.round(oy + yShift));
      if (yShift > 0) g.drawImage(img, Math.round(ox + x), Math.round(oy + yShift - 320));
      if (yShift < 0) g.drawImage(img, Math.round(ox + x), Math.round(oy + yShift + 320));
    }
  }
}

function cellTileId(t, r, c) {
  const cell = t.cells[r][c];
  if (cell.hits <= 0 && cell.kind !== 'roof') return cell.kind === 'door' ? 29 : 29;
  if (cell.dmg === 0 || cell.hits >= cell.maxHits) return cell.base;
  if (cell.kind === 'door' || cell.kind === 'lobby') return cell.dmg >= 2 ? 28 : 27;
  if (cell.kind === 'window') {
    if (cell.dmg >= 2) return cell.hits <= 1 && cell.maxHits >= 3 ? 28 : cell.crack;
    return cell.crack;
  }
  return cell.dmg >= 2 ? 28 : 27;
}

function drawTower(t) {
  if (t.collapsed) return;
  const x0 = t.x - G.camX;
  if (x0 > W + 20 || x0 + t.w * TS < -20) return;
  const sinkPx = t.collapsing ? Math.round(t.sink * t.rows * TS) : 0;
  const top = t.top + sinkPx;
  g.save();
  if (t.collapsing) { g.beginPath(); g.rect(0, 0, W, GROUND + 1); g.clip(); }
  for (let r = 0; r < t.rows; r++) {
    for (let c = 0; c < t.w; c++) {
      const cell = t.cells[r][c];
      const x = x0 + c * TS, y = top + r * TS;
      // dark interior behind holes
      if (cell.hits <= 0 && cell.kind !== 'roof') rect(x, y, TS, TS, C.ink);
      tile(cellTileId(t, r, c), x, y);
      if (cell.hits <= 0 && cell.kind === 'window' && (r + c) % 2 === 0) tile(cell.smashV === 25 ? 25 : 29, x, y);
      if (cell.flash > 0) { rect(x + 1, y + 1, TS - 2, 1, C.bone); rect(x + 1, y + TS - 2, TS - 2, 1, C.bone); rect(x + 1, y + 1, 1, TS - 2, C.bone); rect(x + TS - 2, y + 1, 1, TS - 2, C.bone); }
      if (cell.repair > 0) fxCell(5, 2, x + 8, y + 8);
    }
  }
  // ladder on side column over some floors
  for (let r = 2; r < t.rows - 1; r += 1) {
    if (t.cells[r][t.ladderCol].kind === 'edge' && t.cells[r][t.ladderCol].hits >= t.cells[r][t.ladderCol].maxHits) tile(36, x0 + t.ladderCol * TS, top + r * TS);
  }
  // trim bands
  if (!t.boss) { tile(t.li % 2 ? 6 : 5, x0 + TS, top + TS + 1 * TS - TS, 0); }
  // rooftop props
  const props = t.boss ? [45, 44] : [[47, 43, 48, 49][t.li % 4], 43];
  if (t.boss) {
    tile(45, x0 + 2 * TS, top - TS); tile(44, x0 + 2 * TS, top);
    tile(47, x0 + (t.w - 4) * TS, top - TS); tile(46, x0 + (t.w - 4) * TS, top);
    // boss sign
    for (let c = 3; c < t.w - 3; c++) tile(c === 3 ? 37 : c === t.w - 4 ? 39 : 38, x0 + c * TS, top + TS);
  } else {
    tile(props[0], x0 + TS, top - TS);
    if (t.w >= 7) tile(49, x0 + (t.w - 2) * TS, top - TS);
  }
  g.restore();
  // collapse dust at base
}

function drawStreet() {
  const camX = G.camX;
  const startC = Math.floor(camX / TS) - 1;
  for (let c = startC; c < startC + W / TS + 3; c++) {
    const x = c * TS - camX;
    const m = ((c % 7) + 7) % 7;
    tile(m === 3 ? 58 : 56, x, GROUND);
    tile(m === 1 || m === 5 ? 57 : 59, x, GROUND + TS);
  }
  for (const rb of rubbles) {
    for (let c = 0; c < rb.w; c++) tile(rb.tiles[c], rb.x + c * TS - camX, GROUND - TS);
    for (let c = 1; c < rb.w - 1; c += 2) tile(rb.tiles[(c + 1) % rb.w], rb.x + c * TS - camX, GROUND - 2 * TS + 6);
  }
}

function drawPlayer() {
  const img = IMG.squatch_hero;
  let fr = 0;
  const at = P.animT;
  if (P.dead) fr = 7;
  else if (P.hurt > 0) fr = 7;
  else if (P.smash > 0) fr = P.smash > 0.2 ? 4 : 5;
  else if (P.roar > 0 || G.state === 'clear' || G.state === 'victory') fr = 6;
  else if (P.mode === 'climb') fr = P.moving ? 2 + (Math.floor(at * 7) % 2) : 2;
  else if (P.mode === 'air') fr = 3;
  else if (Math.abs(P.vx) > 0.1) fr = 2 + (Math.floor(at * 8) % 2);
  else fr = Math.floor(at * 4) % 2;
  const blink = P.inv > 0 && P.inv < 60 && !P.dead && Math.floor(P.inv * 12) % 2 === 0;
  const x = P.x - G.camX - 24, y = P.y - 47;
  // shadow
  if (!blink) frame(img, 48, 48, fr, x, y, P.face < 0);
  if (P.rageMode > 0 && !blink) {
    // rage sparks orbiting the fists
    const a0 = at * 9;
    for (let i = 0; i < 3; i++) {
      const a = a0 + i * Math.PI * 2 / 3;
      fxCell(4 + ((Math.floor(at * 14) + i) % 4), 2, P.x - G.camX + Math.cos(a) * 22, P.y - 24 + Math.sin(a) * 18);
    }
  }
  if (P.shield > 0 && !P.dead && !(P.shield < 3 && Math.floor(at * 8) % 2)) {
    pixelRing(P.x - G.camX, P.y - 22, 26, Math.floor(at * 6) % 2 ? C.lime : C.cyan, 2);
    pixelRing(P.x - G.camX, P.y - 22, 24, C.limeDeep, 1);
  }
}

function drawEnemies() {
  for (const d of drones) {
    const fr = Math.floor(d.t * 10) % 4;
    // spotlight cone
    const coneF = 4 + (Math.floor(d.t * 6) % 4);
    g.globalAlpha = 1;
    fxCell(coneF, 1, d.x - G.camX + 2, d.y + 18, 1);
    frame(IMG.enemy_drone_cop, 32, 32, fr, d.x - G.camX - 16, d.y - 16, d.dir > 0);
    if (d.flash > 0) fxCell(5, 2, d.x - G.camX, d.y);
  }
  for (const f of fixers) {
    const fr = Math.floor(f.t * 10) % 4;
    frame(IMG.enemy_fixer_bot, 32, 32, fr, f.x - G.camX - 16, f.y - 16 + Math.round(Math.sin(f.t * 5) * 1.5), false);
    if (f.state === 'repair' && Math.floor(f.t * 12) % 2) fxCell(4 + (Math.floor(f.t * 14) % 4), 2, f.x - G.camX - 12, f.y + 8);
  }
  for (const h of hazards) {
    if (h.warn > 0) { // warning marker
      if (Math.floor(h.t * 10) % 2) { rect(h.x - G.camX - 5, 26, 10, 3, C.gold); rect(h.x - G.camX - 1, 30, 3, 4, C.gold); }
      continue;
    }
    const img = IMG.enemy_falling_hazard;
    g.save();
    g.translate(Math.round(h.x - G.camX), Math.round(h.y));
    if (h.kind === 3 || h.kind === 1) g.rotate(h.t * 4);
    g.drawImage(img, h.kind * 24, 0, 24, 24, -12, -12, 24, 24);
    g.restore();
  }
  for (const s of shots) {
    const x = Math.round(s.x - G.camX), y = Math.round(s.y);
    rect(x - 3, y - 2, 6, 4, C.ink); rect(x - 2, y - 1, 4, 2, C.mag); rect(x - 1, y - 1, 2, 2, C.magLight);
  }
  for (const p of pickups) {
    if (p.life < 3 && Math.floor(p.life * 8) % 2) continue;
    const bob = Math.round(Math.sin(p.t * 5) * 1.5);
    g.drawImage(IMG.pickups, p.kind * 24, 0, 24, 24, Math.round(p.x - G.camX - 12), Math.round(p.y - 12 + bob), 24, 24);
  }
}
function drawFxAll() {
  for (const d of debris) fxCell(d.f, 0, d.x - G.camX, d.y);
  for (const e of fx) {
    const x = e.x - G.camX;
    if (e.kind === 'burst') fxCell(Math.min(3, Math.floor(e.t * 14)), 0, x, e.y, e.scale);
    else if (e.kind === 'crack') fxCell(4 + Math.min(3, Math.floor(e.t * 12)), 0, x, e.y, e.scale);
    else if (e.kind === 'slime') fxCell(Math.min(3, Math.floor(e.t * 10)), 1, x, e.y, e.scale);
    else if (e.kind === 'dust') fxCell(Math.min(3, Math.floor(e.t * 10)), 2, x, e.y, e.scale);
    else if (e.kind === 'sparks') fxCell(4 + Math.min(3, Math.floor(e.t * 14)), 2, x, e.y, e.scale);
    else if (e.kind === 'roar') {
      const k = e.t / 0.7;
      for (let i = 0; i < 3; i++) {
        const rr = 20 + k * 110 - i * 14;
        if (rr <= 4) continue;
        pixelRing(x, e.y, rr, i === 1 ? C.mag : C.lime, 2);
      }
      fxCell(Math.min(3, Math.floor(e.t * 8)), 0, x, e.y, 3);
    }
  }
  for (const p of parts) { g.globalAlpha = 1; rect(p.x - G.camX, p.y, 2, 2, p.col); }
  for (const p of pops) {
    const x = p.x - G.camX, y = p.y;
    if (p.kind === 'smash') fxRect(0, 48, 32, 16, x, y);
    else if (p.kind === '250') fxRect(32, 48, 32, 16, x, y);
    else if (p.kind === '500') fxRect(64, 48, 32, 16, x, y);
    else if (p.kind === 'x3') fxRect(96, 48, 16, 16, x, y);
    else if (p.kind === 'rage') fxRect(112, 48, 16, 16, x, y);
  }
}
function pixelRing(cx, cy, r, col, thick = 2) {
  g.fillStyle = col;
  const steps = Math.max(16, Math.floor(r * 1.2));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), thick, thick);
  }
}

// current tower for HUD destr%
function focusTower() {
  let best = null, bd = 1e9;
  for (const t of towers) {
    if (t.collapsed) continue;
    const cx = t.x + t.w * TS / 2;
    let d = Math.abs(cx - P.x);
    if (P.tower === t && (P.mode === 'climb' || P.mode === 'roof')) d -= 1000;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function drawHUD() {
  // translucent-free backing strip
  rect(0, 0, W, 24, C.ink);
  rect(0, 23, W, 1, C.uvDeep);
  hudPart(0, 0, 16, 16, 4, 3);
  digits('x' + Math.max(0, G.lives), 21, 7);
  for (let i = 0; i < 3; i++) {
    const hp = P.hp - i * 2;
    hudPart(hp >= 2 ? 16 : hp === 1 ? 32 : 48, 0, 16, 16, 46 + i * 15, 3);
  }
  drawTextShadow(g, 'SCORE', 96, 2, C.cyan, C.void);
  digits(String(G.score).padStart(6, '0'), 96, 12);
  drawTextShadow(g, 'HI', 152, 2, C.boneShade, C.void);
  digits(String(Math.max(G.hi, G.score)).padStart(6, '0'), 152, 12, true);
  // rage bar
  hudPart(0, 18, 27, 10, 207, 2);
  hudPart(88, 2, 96, 12, 206, 13);
  const rageFrac = P.rageMode > 0 ? P.rageMode / 8 : P.rage / 100;
  hudPart(91, 4, Math.round(90 * clamp(rageFrac, 0, 1)), 8, 209, 15);
  if (P.roarCd > 0) { drawText(g, Math.ceil(P.roarCd) + 'S', 262, 3, C.boneShade); } else drawText(g, P.rageMode > 0 ? 'MAX' : 'OK', 262, 3, P.rageMode > 0 ? C.mag : C.lime);
  // destruction bar
  const ft = focusTower();
  const destr = ft ? 1 - integrity(ft) : 1;
  hudPart(35, 18, 38, 10, 306, 2);
  digits(Math.round(destr * 100) + '%', 352, 2, true);
  hudPart(88, 18, 96, 12, 306, 13);
  hudPart(91, 20, Math.round(90 * clamp(destr, 0, 1)), 8, 309, 15);
  // tower flag
  hudPart(64, 0, 16, 16, 410, 3);
  drawTextShadow(g, 'LV', 428, 2, C.lime, C.void);
  digits('0' + G.level, 442, 3, true);
  drawTextShadow(g, 'TWR ' + G.towersLeft, 428, 13, C.boneShade, C.void);
  if (G.combo >= 3) { drawTextShadow(g, 'COMBO ' + G.combo + ' X' + comboMult(), 240, 28, C.gold, C.ink, 1, 'center'); if (comboMult() >= 3) fxRect(96, 48, 16, 16, 300, 32); }
}

function drawBanner() {
  if (!G.banner) return;
  const w = textWidth(G.banner.text, 2) + 20;
  panel(W / 2 - w / 2, 60, w, 24, C.mag);
  drawTextShadow(g, G.banner.text, W / 2, 66, C.gold, C.ink, 2, 'center');
}

function drawWorld() {
  const sx = G.shake > 0 ? Math.round(rnd(-G.shake, G.shake)) : 0;
  const sy = G.shake > 0 ? Math.round(rnd(-G.shake, G.shake) * 0.6) : 0;
  g.save();
  g.translate(sx, sy);
  drawBG(G.camX);
  drawStreet();
  for (const t of towers) drawTower(t);
  drawPickupsUnder();
  if (G.state !== 'clear') drawPlayer();
  drawEnemies();
  drawFxAll();
  g.restore();
}
function drawPickupsUnder() {}

function drawIntro() {
  const L = LEVELS[G.level - 1];
  panel(110, 110, 260, 90, L.boss ? C.mag : C.cyan);
  drawTextShadow(g, 'LEVEL ' + G.level, W / 2, 122, C.lime, C.ink, 2, 'center');
  drawTextShadow(g, L.name, W / 2, 146, L.boss ? C.magLight : C.gold, C.ink, 2, 'center');
  drawTextShadow(g, 'TOWERS: ' + L.towers.length + (L.boss ? '  incl. MEGACORP BOSS' : ''), W / 2, 172, C.bone, C.ink, 1, 'center');
  drawTextShadow(g, 'SMASH EVERY TOWER TO MOVE ON', W / 2, 184, C.cyanGlow, C.ink, 1, 'center');
}

function drawClear() {
  const a = G.stateT;
  panel(100, 96, 280, 120, C.lime);
  drawTextShadow(g, 'LEVEL ' + G.level + ' CLEAR!', W / 2, 108, C.lime, C.ink, 2, 'center');
  drawTextShadow(g, LEVELS[G.level - 1].name + ' DEMOLISHED', W / 2, 132, C.cyanGlow, C.ink, 1, 'center');
  drawTextShadow(g, 'BONUS ' + G.levelBonus, W / 2, 148, C.gold, C.ink, 1, 'center');
  drawTextShadow(g, 'SCORE', W / 2 - 60, 166, C.cyan, C.ink, 1, 'left');
  digits(String(G.score).padStart(6, '0'), W / 2 + 10, 165, true);
  if (a > 1) drawTextShadow(g, Math.floor(a * 2) % 2 ? 'PRESS SMASH TO CONTINUE' : '', W / 2, 190, C.bone, C.ink, 1, 'center');
}

function drawEnd(victoryFlag) {
  panel(90, 80, 300, 160, victoryFlag ? C.gold : C.mag);
  if (victoryFlag) { g.drawImage(IMG.title_logo, 160, 86, 160, 48); drawTextShadow(g, 'CITY LIBERATED! MEGACORP FALLS', W / 2, 138, C.lime, C.ink, 1, 'center'); }
  else drawTextShadow(g, 'GAME OVER', W / 2, 96, C.mag, C.ink, 3, 'center');
  drawTextShadow(g, 'SCORE', 140, 156, C.cyan, C.ink);
  digits(String(G.score).padStart(6, '0'), 200, 155, true);
  drawTextShadow(g, 'HI', 262, 156, C.boneShade, C.ink);
  digits(String(G.hi).padStart(6, '0'), 284, 155, true);
  if (G.newHi && Math.floor(G.stateT * 3) % 2) drawTextShadow(g, 'NEW HIGH SCORE!', W / 2, 176, C.gold, C.ink, 1, 'center');
  drawTextShadow(g, 'REACHED LEVEL ' + G.level, W / 2, 192, C.bone, C.ink, 1, 'center');
  if (G.stateT > 1 && Math.floor(G.stateT * 2) % 2) drawTextShadow(g, 'PRESS SMASH TO PLAY AGAIN', W / 2, 214, C.limeGlow, C.ink, 1, 'center');
}

let titleT = 0;
function drawTitle(dt) {
  titleT += dt;
  const ty = G.round ? -22 : 0;
  drawBG(titleT * 30);
  // skyline towers as decoration
  G.camX = 0;
  drawStreet();
  for (const t of towers) drawTower(t);
  g.save(); g.translate(0, ty);
  panel(66, 210, 348, 88, C.uvDeep);
  g.drawImage(IMG.title_logo, 80, 30);
  frame(IMG.squatch_hero, 48, 48, Math.floor(titleT / 1.2) % 2 === 0 ? 6 : 5, 216, 128 + Math.round(Math.sin(titleT * 3) * 2));
  // enemies flank
  frame(IMG.enemy_drone_cop, 32, 32, Math.floor(titleT * 10) % 4, 120 + Math.sin(titleT) * 10, 130 + Math.sin(titleT * 2) * 4, true);
  frame(IMG.enemy_fixer_bot, 32, 32, Math.floor(titleT * 10) % 4, 330 + Math.sin(titleT * 1.3) * 8, 140 + Math.cos(titleT * 2) * 4);
  drawTextShadow(g, 'PRESS START / SMASH', W / 2, 190, Math.floor(titleT * 2) % 2 ? C.lime : C.limeGlow, C.ink, 2, 'center');
  drawTextShadow(g, 'HI SCORE', W / 2 - 30, 216, C.cyan, C.ink, 1, 'right');
  digits(String(G.hi).padStart(6, '0'), W / 2 - 22, 215, true);
  drawTextShadow(g, 'H: HOW TO PLAY   A: ART GALLERY', W / 2, 232, C.boneShade, C.ink, 1, 'center');
  drawTextShadow(g, 'MOVE: ARROWS/WASD  SMASH: SPACE/Z  ROAR: X', W / 2, 250, C.bone, C.ink, 1, 'center');
  drawTextShadow(g, '5 LEVELS - MEGACORP BOSS TOWER FINALE', W / 2, 262, C.magLight, C.ink, 1, 'center');
  drawTextShadow(g, 'CHIPEE ORIGINALS', W / 2, 284, C.uvBright, C.ink, 1, 'center');
  g.restore();
}
function drawHowto() {
  drawBG(0);
  rect(0, 0, W, H, C.ink);
  drawTextShadow(g, 'HOW TO SMASH', W / 2, 12, C.lime, C.void, 2, 'center');
  const lines = [
    ['MOVE / CLIMB', 'ARROWS or WASD. UP at a tower grabs it.'],
    ['SMASH', 'SPACE / Z. Wind up, then punch windows & walls.'],
    ['ROAR', 'X. Shockwave clears drones, bots & hazards.'],
    ['COLLAPSE', 'Drop a tower to 0% integrity to bring it down.'],
    ['FIXER BOTS', 'Repair damaged tiles. Smash them first!'],
    ['DRONE COPS', 'Shoot zap bolts. Punch or roar them.'],
    ['FALLING JUNK', 'Watch for the gold warning marker.'],
    ['PICKUPS', 'RAGE FIST / PIZZA HEAL / SHIELD / 1UP BEANIE'],
    ['SYSTEM', 'P PAUSE   M MUTE   B MUSIC   V SCREEN'],
  ];
  lines.forEach((l, i) => {
    drawTextShadow(g, l[0], 30, 40 + i * 26, C.gold, C.void);
    drawTextShadow(g, l[1], 130, 40 + i * 26, C.bone, C.void);
  });
  // pickup strip
  g.drawImage(IMG.pickups, 0, 0, 96, 24, 330, 268, 96, 24);
  drawTextShadow(g, 'ESC / SMASH: BACK', W / 2, 300, C.cyanGlow, C.void, 1, 'center');
}
function drawArt() {
  rect(0, 0, W, H, C.nightDeep);
  drawTextShadow(g, 'SQUATCH SMASH V1 - APPROVED ART PACK', W / 2, 4, C.lime, C.void, 1, 'center');
  g.drawImage(IMG.squatch_smash_v1_sheets, 0, 0, 960, 880, 77, 14, 327, 300);
  drawTextShadow(g, 'ESC / SMASH: BACK', W / 2, 312, C.cyanGlow, C.void, 1, 'center');
}
function drawPause() {
  panel(150, 120, 180, 70, C.cyan);
  drawTextShadow(g, 'PAUSED', W / 2, 132, C.cyan, C.ink, 2, 'center');
  drawTextShadow(g, 'P: RESUME   ESC: TITLE', W / 2, 160, C.bone, C.ink, 1, 'center');
}

let lastRender = performance.now();
function render() {
  const now = performance.now(); const dt = Math.min(0.05, (now - lastRender) / 1000); lastRender = now;
  bgT += dt;
  g.imageSmoothingEnabled = false;
  rect(0, 0, W, H, C.void);
  if (G.state === 'boot') { drawText(g, 'LOADING...', W / 2, 150, C.lime, 1, 'center'); }
  else if (G.state === 'title') drawTitle(dt);
  else if (G.state === 'howto') drawHowto();
  else if (G.state === 'art') drawArt();
  else {
    drawWorld();
    drawHUD();
    drawBanner();
    if (G.state === 'intro') drawIntro();
    if (G.state === 'clear') drawClear();
    if (G.state === 'over') drawEnd(false);
    if (G.state === 'victory') drawEnd(true);
    if (G.paused) drawPause();
  }
  present();
}

// ---------- present: handheld 480x320 / round 466x466 ----------
function present() {
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.imageSmoothingEnabled = false;
  vg.fillStyle = '#000'; vg.fillRect(0, 0, view.width, view.height);
  if (!G.round) { vg.drawImage(game, 0, 0, W, H, 0, 0, view.width, view.height); return; }
  const k = view.width / 466;
  vg.save();
  vg.beginPath(); vg.arc(view.width / 2, view.height / 2, view.width / 2, 0, Math.PI * 2); vg.clip();
  // parallax fills the circle, playfield scaled to 0.875 and lifted into the middle band
  const PH = H - 24;
  vg.drawImage(game, 0, 24, W, PH, Math.round((view.width - 420 * k) / 2), Math.round(100 * k), Math.round(420 * k), Math.round(PH * 0.875 * k));
  // mask the HUD strip that got scaled, then draw native round HUD in the top arc
  vg.fillStyle = '#000';
  vg.fillRect(0, 0, view.width, Math.round(96 * k));
  vg.fillStyle = '#000'; vg.fillRect(0, 0, view.width, Math.round(100 * k));
  vg.fillRect(0, Math.round(359 * k), view.width, view.height);
  vg.fillStyle = '#100821'; vg.fillRect(0, Math.round(359 * k), view.width, Math.round(107 * k));
  drawRoundHUD(k);
  // neon ring
  vg.strokeStyle = C.uv; vg.lineWidth = 4 * k; vg.beginPath(); vg.arc(view.width / 2, view.height / 2, view.width / 2 - 2 * k, 0, Math.PI * 2); vg.stroke();
  vg.strokeStyle = C.lime; vg.lineWidth = 1.5 * k; vg.beginPath(); vg.arc(view.width / 2, view.height / 2, view.width / 2 - 5 * k, 0, Math.PI * 2); vg.stroke();
  vg.restore();
}
function drawRoundHUD(k) {
  if (G.state === 'title' || G.state === 'howto' || G.state === 'art' || G.state === 'boot') return;
  const cx = 233;
  const put = (sx, sy, sw, sh, x, y) => vg.drawImage(IMG.hud_ui, sx, sy, sw, sh, Math.round(x * k), Math.round(y * k), Math.round(sw * k), Math.round(sh * k));
  const dg = (str, x, y, gold) => { str = String(str); let sx = x; for (const ch of str) { const q = DCHARS.indexOf(ch); if (q >= 0) put(DSTART[q], gold ? 52 : 41, 8, 9, sx, y); sx += 8; } };
  const txt = (str, x, y, col) => { vg.save(); vg.scale(k, k); drawTextShadow(vg, str, x, y, col, C.void); vg.restore(); };
  put(0, 0, 16, 16, cx - 104, 40); dg('x' + Math.max(0, G.lives), cx - 86, 44);
  for (let i = 0; i < 3; i++) { const hp = P.hp - i * 2; put(hp >= 2 ? 16 : hp === 1 ? 32 : 48, 0, 16, 16, cx - 58 + i * 15, 40); }
  put(64, 0, 16, 16, cx + 4, 40); dg('0' + G.level, cx + 22, 44, true);
  dg(String(G.score).padStart(6, '0'), cx + 50, 44);
  put(0, 18, 27, 10, cx - 108, 63);
  put(88, 2, 96, 12, cx - 78, 62);
  const rageFrac = P.rageMode > 0 ? P.rageMode / 8 : P.rage / 100;
  put(91, 4, Math.round(90 * clamp(rageFrac, 0, 1)), 8, cx - 75, 64);
  const ft = focusTower(); const destr = ft ? 1 - integrity(ft) : 1;
  put(44, 18, 38, 10, cx + 24, 63);
  dg(Math.round(destr * 100) + '%', cx + 66, 63, true);
  put(88, 18, 96, 12, cx - 48, 78);
  put(91, 20, Math.round(90 * clamp(destr, 0, 1)), 8, cx - 45, 80);
  if (G.paused) txt('PAUSED', cx - 18, 92, C.cyan);
}

// ---------- layout ----------
let viewScale = 1;
function layout() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('touchui', coarse || window.innerWidth < 820);
  const bar = document.getElementById('bar'), touchEl = document.getElementById('touch');
  const barH = EMBED ? 0 : (bar.offsetHeight + (touchEl.offsetHeight || 0) + 26);
  const aw = window.innerWidth - 8, ah = window.innerHeight - barH;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (G.round) {
    const s = Math.max(0.4, Math.min(aw / 466, ah / 466));
    viewScale = s;
    view.style.width = Math.floor(466 * s) + 'px'; view.style.height = Math.floor(466 * s) + 'px';
    view.width = Math.round(466 * s * dpr); view.height = Math.round(466 * s * dpr);
  } else {
    let s = Math.min(aw / W, ah / H);
    if (s >= 1) s = Math.floor(s);
    s = Math.max(0.4, s);
    viewScale = s;
    view.style.width = Math.floor(W * s) + 'px'; view.style.height = Math.floor(H * s) + 'px';
    view.width = Math.round(W * s * dpr); view.height = Math.round(H * s * dpr);
  }
  vg.imageSmoothingEnabled = false;
  const stage = document.getElementById('bezel');
  stage.style.transform = '';
  if (document.body.classList.contains('bezel-on')) {
    const r = stage.getBoundingClientRect();
    const k = Math.min(1, aw / r.width, (window.innerHeight - 8) / r.height);
    if (k < 1) stage.style.transform = 'scale(' + k + ')';
  }
}
function setRound(r) {
  G.round = r;
  document.body.classList.toggle('round', r);
  document.getElementById('bScreen').textContent = r ? 'SCREEN: ROUND 466' : 'SCREEN: 480×320';
  try { localStorage.setItem('squatch_smash_screen', r ? 'round' : 'wide'); } catch (e) {}
  layout();
}
function setBezel(on) {
  document.body.classList.toggle('bezel-on', on);
  try { localStorage.setItem('squatch_smash_bezel', on ? '1' : '0'); } catch (e) {}
  layout();
}

// ---------- events / messaging ----------
function post(ev, data) {
  const msg = Object.assign({ source: 'squatch-smash', game: 'squatch-smash', type: 'squatch-smash:' + ev, event: ev }, data || {});
  try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*'); } catch (e) {}
}
function exitGame() { saveHi(); post('exit', { score: G.score }); if (G.state !== 'title') goTitle(); }

function primaryStart() {
  Sfx.init();
  if (G.state === 'title') { startRun(); return true; }
  if (G.state === 'howto' || G.state === 'art') { G.state = 'title'; return true; }
  return false;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  Sfx.init();
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ') latch.smash = true;
  if (e.code === 'KeyX' || e.code === 'KeyK' || e.code === 'ShiftLeft') latch.roar = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') latch.up = true;
  if (e.code === 'Escape') { if (G.state === 'howto' || G.state === 'art') G.state = 'title'; else exitGame(); return; }
  if (e.code === 'KeyM') { Sfx.setMuted(!Sfx.muted); syncButtons(); return; }
  if (e.code === 'KeyB') { Sfx.setMusic(!Sfx.music); syncButtons(); return; }
  if (e.code === 'KeyV') { setRound(!G.round); return; }
  if (e.code === 'KeyP') { if (G.state === 'play' || G.state === 'intro') G.paused = !G.paused; return; }
  if (G.state === 'title') {
    if (e.code === 'KeyH') { G.state = 'howto'; Sfx.menu(); return; }
    if (e.code === 'KeyA') { G.state = 'art'; Sfx.menu(); return; }
    if (['Enter', 'Space', 'KeyZ', 'NumpadEnter'].includes(e.code)) { startRun(); Sfx.start(); Music.start(); return; }
  } else if ((G.state === 'howto' || G.state === 'art') && ['Enter', 'Space', 'KeyZ'].includes(e.code)) { G.state = 'title'; return; }
  if (e.code === 'Enter') keys._start = true;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Enter') keys._start = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// pointer on canvas: tap = smash, drag = move; tap on title starts
let ptr = null;
function viewToGame(ev) {
  const r = view.getBoundingClientRect();
  let x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
  if (G.round) { x = (x * 466 - 23) / 420; y = (y * 466 - 100) / (296 * 0.875); }
  return { x: x * W, y: y * H };
}
view.addEventListener('pointerdown', (ev) => {
  Sfx.init(); view.setPointerCapture && view.setPointerCapture(ev.pointerId);
  const p = viewToGame(ev);
  ptr = { id: ev.pointerId, sx: p.x, sy: p.y, t: performance.now(), moved: false };
  if (G.state === 'title') { startRun(); ptr = null; return; }
  if (G.state === 'howto' || G.state === 'art') { G.state = 'title'; ptr = null; return; }
  ev.preventDefault();
});
view.addEventListener('pointermove', (ev) => {
  if (!ptr || ptr.id !== ev.pointerId) return;
  const p = viewToGame(ev);
  const dx = p.x - ptr.sx, dy = p.y - ptr.sy;
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) ptr.moved = true;
  if (!ptr.moved) return;
  touch.left = dx < -10; touch.right = dx > 10; touch.up = dy < -10; touch.down = dy > 10;
});
function ptrEnd(ev) {
  if (!ptr || ptr.id !== ev.pointerId) return;
  const quick = performance.now() - ptr.t < 300;
  touch.left = touch.right = touch.up = touch.down = false;
  if (!ptr.moved && quick) { touch.smash = true; setTimeout(() => { touch.smash = false; }, 80); }
  ptr = null;
}
view.addEventListener('pointerup', ptrEnd);
view.addEventListener('pointercancel', ptrEnd);

// touch buttons + bezel buttons
function bindBtn(el) {
  const b = el.dataset.btn; if (!b) return;
  const down = (e) => {
    e.preventDefault(); Sfx.init(); el.classList.add('pressed');
    if (b in touch) { touch[b] = true; if (b in latch) latch[b] = true; return; }
    if (b === 'start') { if (!primaryStart()) keys._start = true; if (G.state === 'play') G.paused = !G.paused; return; }
    if (b === 'select') { if (G.state === 'title') G.state = 'howto'; return; }
    if (b === 'mute') { Sfx.setMuted(!Sfx.muted); syncButtons(); return; }
    if (b === 'music') { Sfx.setMusic(!Sfx.music); syncButtons(); return; }
    if (b === 'screen') { setRound(!G.round); return; }
    if (b === 'bezel') { setBezel(!document.body.classList.contains('bezel-on')); return; }
  };
  const up = (e) => { el.classList.remove('pressed'); if (b in touch) touch[b] = false; keys._start = false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}
document.querySelectorAll('[data-btn]').forEach(bindBtn);
document.getElementById('bExit').addEventListener('click', exitGame);

function syncButtons() {
  document.getElementById('bMute').textContent = Sfx.muted ? 'SOUND: OFF' : 'SOUND: ON';
  document.getElementById('bMusic').textContent = Sfx.music ? 'MUSIC: ON' : 'MUSIC: OFF';
}
window.addEventListener('resize', layout);

// ---------- main loop: fixed 60 Hz ----------
const STEP = 1 / 60;
let acc = 0, last = performance.now(), fpsCount = 0, fpsTime = 0;
G.fps = 60;
function loop(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) { update(STEP); acc -= STEP; n++; }
  if (n === 5) acc = 0;
  render();
  fpsCount++; fpsTime += dt;
  if (fpsTime >= 1) { G.fps = Math.round(fpsCount / fpsTime); fpsCount = 0; fpsTime = 0; }
  requestAnimationFrame(loop);
}

async function boot() {
  if (EMBED) document.body.classList.add('embed');
  const q = new URLSearchParams(location.search);
  let round = q.get('screen') === 'round';
  try { if (!q.has('screen')) round = localStorage.getItem('squatch_smash_screen') === 'round'; } catch (e) {}
  let bezel = false; try { bezel = localStorage.getItem('squatch_smash_bezel') === '1'; } catch (e) {}
  if (q.get('bezel') === '1') bezel = true;
  document.body.classList.toggle('bezel-on', bezel);
  await loadAll();
  G.round = round; document.body.classList.toggle('round', round);
  document.getElementById('bScreen').textContent = round ? 'SCREEN: ROUND 466' : 'SCREEN: 480×320';
  syncButtons();
  layout();
  buildLevel(1);
  G.state = 'title'; G.stateT = 0;
  requestAnimationFrame(loop);
}
boot();

// debug / test hook
window.SQUATCH = {
  G, P, loaded,
  get towers() { return towers; }, get drones() { return drones; }, get fixers() { return fixers; },
  get hazards() { return hazards; }, get pickups() { return pickups; },
  integrity, startRun, startLevel, touch,
  hurt: (n) => hurtPlayer(n || 1, P.x + 10),
  smashAll() { for (const t of towers) { if (t.collapsed || t.collapsing) continue; for (let r = 1; r < t.rows - 1; r++) for (let c = 0; c < t.w; c++) t.cells[r][c].hits = 0; checkCollapse(t); } },
};
