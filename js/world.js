// Die Welt (2D): Gelände, Gebiete, Deko, Lager, Dungeons, Kollision
const WORLD_SEED = 1337;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SECTORS = { nebelsumpf: [0, -1], glutberge: [1, 0], frostgipfel: [-1, 0], kueste: [0, 1] };
const ROADS = [
  [0, 0, 0, -228], [0, -228, 0, -305], [0, 0, 228, 0], [228, 0, 305, 10], [0, 0, -228, 0], [-228, 0, -308, 0],
  [0, 0, 80, 80], [0, 0, -60, -60],
];

// Gewichte der Gebiete an einer Stelle (weich überblendet)
function zoneWeights(x, z) {
  const r = Math.hypot(x, z), out = { eichental: 1, nebelsumpf: 0, glutberge: 0, frostgipfel: 0, kueste: 0 };
  if (r < 1) return out;
  const f = smooth(105, 175, r);
  let sum = 0;
  for (const k in SECTORS) {
    const d = SECTORS[k], dot = (x * d[0] + z * d[1]) / r;
    const w = Math.pow(Math.max(0, dot), 3) * f * 1.6;
    out[k] = w; sum += w;
  }
  if (sum > 1) for (const k in SECTORS) out[k] /= sum;
  out.eichental = Math.max(0, 1 - Math.min(1, sum));
  return out;
}
function dungeonAt(x) { for (const k in DUNGEONS) { const d = DUNGEONS[k]; if (x >= d.ox - 50 && x < d.ox + d.w * CELL + 50) return k; } return null; }
function zoneAt(x, z) {
  const dk = dungeonAt(x); if (dk) return DUNGEONS[dk].zone;
  const w = zoneWeights(x, z); let best = 'eichental', bw = -1;
  for (const k in w) if (w[k] > bw) { bw = w[k]; best = k; }
  return best;
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
function roadDist(x, z) {
  const wx = x + noise2(x * .03, z * .03) * 5, wz = z + noise2(z * .03 + 50, x * .03) * 5;
  let d = 1e9; for (const r of ROADS) d = Math.min(d, segDist(wx, wz, r[0], r[1], r[2], r[3]));
  return d;
}
function rawHeight(x, z) {
  const w = zoneWeights(x, z), r = Math.hypot(x, z);
  const b1 = fbm(x * .012, z * .012), b2 = fbm(x * .045, z * .045);
  let h = (b1 + .95) * 4 * (w.eichental + w.kueste * .4) + b2 * 1.2;
  h += w.nebelsumpf * ((b1 + .3) * 1.8 - .6);
  h += w.glutberge * ((b1 + .6) * 7 + Math.abs(b2) * 5);
  h += w.frostgipfel * ((b1 + .6) * 9 + Math.abs(b2) * 6 + smooth(200, 320, r) * 10);
  h -= w.kueste * smooth(140, 230, r) * 12;
  if (r > 300 && w.kueste < .5) h += Math.pow(r - 300, 2) * .035 * (1 - w.kueste);
  return h;
}
const FLATS = [];   // {x, z, r, y}
function heightAt(x, z) {
  if (x > 1500) return 0;
  let h = rawHeight(x, z);
  for (const f of FLATS) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r * 1.8) h = lerp(f.y, h, smooth(f.r, f.r * 1.8, d)); }
  for (const p of POOLS) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.4) h = Math.min(h, lerp(p.y - 1.6, h, smooth(p.r * .6, p.r * 1.4, d))); }
  return h;
}
const SEA_Y = -3;

// ---------- Kollision ----------
const SOLID = { cell: 16, map: new Map() };
function solidKey(cx, cz) { return cx * 10007 + cz; }
function addSolid(s) {
  const x0 = s.r != null ? s.x - s.r : s.x0, x1 = s.r != null ? s.x + s.r : s.x1, z0 = s.r != null ? s.z - s.r : s.z0, z1 = s.r != null ? s.z + s.r : s.z1;
  for (let cx = Math.floor(x0 / SOLID.cell); cx <= Math.floor(x1 / SOLID.cell); cx++)
    for (let cz = Math.floor(z0 / SOLID.cell); cz <= Math.floor(z1 / SOLID.cell); cz++) {
      const k = solidKey(cx, cz); if (!SOLID.map.has(k)) SOLID.map.set(k, []); SOLID.map.get(k).push(s);
    }
}
function collide(o, r) {
  const dk = dungeonAt(o.x);
  if (dk && o.x > 1500) return collideDungeon(DUNGEONS[dk], o, r);
  const list = SOLID.map.get(solidKey(Math.floor(o.x / SOLID.cell), Math.floor(o.z / SOLID.cell)));
  if (list) for (const s of list) {
    if (s.r != null) {
      const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz), m = s.r + r;
      if (d < m && d > .001) { o.x = s.x + dx / d * m; o.z = s.z + dz / d * m; }
    } else if (o.x > s.x0 - r && o.x < s.x1 + r && o.z > s.z0 - r && o.z < s.z1 + r) {
      const px = Math.min(o.x - (s.x0 - r), (s.x1 + r) - o.x), pz = Math.min(o.z - (s.z0 - r), (s.z1 + r) - o.z);
      if (px < pz) o.x = o.x - (s.x0 - r) < (s.x1 + r) - o.x ? s.x0 - r : s.x1 + r;
      else o.z = o.z - (s.z0 - r) < (s.z1 + r) - o.z ? s.z0 - r : s.z1 + r;
    }
  }
  const rr = Math.hypot(o.x, o.z);
  if (rr > WORLD_R) { o.x *= WORLD_R / rr; o.z *= WORLD_R / rr; }
}
function dCell(d, x, z) { const cx = Math.floor((x - d.ox) / CELL), cz = Math.floor((z - d.oz) / CELL); return (cx < 0 || cz < 0 || cx >= d.w || cz >= d.h) ? 0 : d.grid[cz * d.w + cx]; }
function collideDungeon(d, o, r) {
  const cx = Math.floor((o.x - d.ox) / CELL), cz = Math.floor((o.z - d.oz) / CELL);
  for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (i >= 0 && j >= 0 && i < d.w && j < d.h && d.grid[j * d.w + i]) continue;
    const x0 = d.ox + i * CELL, z0 = d.oz + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    const nx = clamp(o.x, x0, x1), nz = clamp(o.z, z0, z1), dx = o.x - nx, dz = o.z - nz, dd = Math.hypot(dx, dz);
    if (dd < r) { if (dd > .0001) { o.x = nx + dx / dd * r; o.z = nz + dz / dd * r; } else { o.x = d.ox + (cx + .5) * CELL; o.z = d.oz + (cz + .5) * CELL; } }
  }
}
function canWalk(x, z) { return x > 1500 || heightAt(x, z) > SEA_Y - .25; }

// ---------- Dungeon-Raster ----------
function buildDungeonGrids() {
  for (const k in DUNGEONS) {
    const d = DUNGEONS[k]; d.grid = new Uint8Array(d.w * d.h);
    const dig = (x, z) => { if (x >= 1 && z >= 1 && x < d.w - 1 && z < d.h - 1) d.grid[z * d.w + x] = 1; };
    const cen = r => [Math.floor(r.x + r.w / 2), Math.floor(r.z + r.h / 2)];
    d.rooms.forEach((r, i) => {
      for (let z = r.z; z < r.z + r.h; z++) for (let x = r.x; x < r.x + r.w; x++) dig(x, z);
      if (i > 0) {
        const [ax, az] = cen(d.rooms[i - 1]), [bx, bz] = cen(r);
        for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) { dig(x, az); dig(x, az + 1); }
        for (let z = Math.min(az, bz); z <= Math.max(az, bz); z++) { dig(bx, z); dig(bx + 1, z); }
      }
      r.cx = d.ox + (r.x + r.w / 2) * CELL; r.cz = d.oz + (r.z + r.h / 2) * CELL;
    });
    const s = d.rooms[0]; d.start = { x: s.cx, z: s.cz + 3 }; d.exit = { x: s.cx, z: s.cz - 4 };
  }
}

// ---------- Gegner-Startpunkte (nur der Host braucht sie) ----------
function spawnList() {
  const rand = seeded(WORLD_SEED + 7), out = [];
  for (const s of SPAWNS) for (let i = 0; i < s.n; i++) {
    let x, z, tries = 0;
    do { const a = rand() * 6.283, d = Math.sqrt(rand()) * s.r; x = s.x + Math.cos(a) * d; z = s.z + Math.sin(a) * d; tries++; }
    while (tries < 20 && (heightAt(x, z) < SEA_Y + .5 || POOLS.some(p => Math.hypot(x - p.x, z - p.z) < p.r)));
    out.push({ type: s.type, lvl: s.lvl[0] + Math.floor(rand() * (s.lvl[1] - s.lvl[0] + 1)), x, z });
  }
  for (const k in DUNGEONS) {
    const d = DUNGEONS[k];
    d.rooms.forEach(r => {
      if (r.boss) out.push({ type: r.boss, lvl: d.lvl + (r.end ? 1 : 0), x: r.cx, z: r.cz, dungeon: k, boss: true });
      if (r.mobs) r.mobs.forEach((grp, gi) => {
        const gx = d.ox + (r.x + 2 + (gi % 2) * (r.w - 4)) * CELL, gz = d.oz + (r.z + 2 + Math.floor(gi / 2) * (r.h - 4)) * CELL;
        for (let i = 0; i < grp[1]; i++) out.push({ type: grp[0], lvl: d.lvl - 1 + (i % 2), x: gx + (i % 2) * 3, z: gz + Math.floor(i / 2) * 3, dungeon: k, elite: true, pack: k + r.x + '_' + gi });
      });
    });
  }
  return out;
}
let GATHER_NODES = [];
function buildGatherNodes() {
  const rand = seeded(WORLD_SEED + 11); GATHER_NODES = [];
  GATHER.forEach((g, gi) => { for (let i = 0; i < g.n; i++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * g.r; GATHER_NODES.push({ id: gi * 100 + i, item: g.item, model: g.model, x: g.x + Math.cos(a) * d, z: g.z + Math.sin(a) * d }); } });
}


// ============================================================
// Welt bauen (2D)
// ============================================================
const WORLD = { portals: [], fires: [], statics: [], sgrid: new Map(), flat: new Map(), torches: [], map: null, mapScale: 1 };
const SG = 32;   // Raster für Objekte und Bodenstücke (Welteinheiten)
function worldInit() {
  for (const k in CAMPS) { const c = CAMPS[k]; FLATS.push({ x: c.x, z: c.z, r: k === 'eichenhain' ? 30 : 20, y: rawHeight(c.x, c.z) }); }
  for (const k in DUNGEONS) { const d = DUNGEONS[k].door; FLATS.push({ x: d.x, z: d.z, r: 8, y: rawHeight(d.x, d.z) }); }
  for (const p of POOLS) p.y = rawHeight(p.x, p.z) - .3;
  buildDungeonGrids();
  buildGatherNodes();
}
// Ein stehendes Objekt (Baum, Haus …). z = Fußpunkt, danach wird sortiert
function addStatic(spr, x, z, opt = {}) {
  const o = { spr, x, z, fade: opt.fade !== false, flip: !!opt.flip, kind: opt.kind || '' };
  WORLD.statics.push(o);
  const k = Math.floor(x / SG) + ',' + Math.floor(z / SG);
  if (!WORLD.sgrid.has(k)) WORLD.sgrid.set(k, []);
  WORLD.sgrid.get(k).push(o);
  return o;
}
function buildWorld() { buildScenery(); buildCamps(); buildDungeons(); }

// ---------- Bodenfarben ----------
const RGB = n => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const ZGRASS = {}; for (const k in ZONES) if (ZONES[k].grass) ZGRASS[k] = ZONES[k].grass.map(RGB);
function mixc(c, b, t) { if (t <= 0) return; c[0] += (b[0] - c[0]) * t; c[1] += (b[1] - c[1]) * t; c[2] += (b[2] - c[2]) * t; }
function terrainRGB(x, z, h, slope) {
  const w = zoneWeights(x, z), c = [0, 0, 0], t = smooth(0, .4, noise2(x * .08, z * .08));
  for (const k in w) { const wk = w[k]; if (!wk) continue; const g = ZGRASS[k]; for (let i = 0; i < 3; i++) c[i] += (g[0][i] + (g[1][i] - g[0][i]) * t) * wk; }
  const rd = roadDist(x, z);
  if (rd < 2.6) mixc(c, w.frostgipfel > .5 ? [184, 176, 168] : w.glutberge > .5 ? [90, 74, 64] : [168, 132, 78], smooth(2.6, 1.4, rd));
  if (slope > .7) mixc(c, w.frostgipfel > .5 ? [154, 164, 176] : w.glutberge > .5 ? [58, 42, 36] : [122, 116, 104], smooth(.7, 1.2, slope));
  if (w.frostgipfel > .4 && h > 10) mixc(c, [244, 248, 255], smooth(10, 14, h));
  if (h < SEA_Y + 1.2) mixc(c, [224, 208, 152], smooth(SEA_Y + 1.2, SEA_Y + .2, h));
  const r0 = Math.hypot(x, z); if (r0 < 11) mixc(c, [158, 146, 124], smooth(11, 8.5, r0));
  return c;
}
function poolRGB(p, wx, wz, gx, gy, d) {
  const n = noise2(wx * .6, wz * .6), rr = hash2(gx, gy);
  let c;
  if (p.kind === 'lava') c = n > .25 ? [255, 196, 70] : n > -.3 ? [255, 100, 20] : [200, 50, 16];
  else if (p.kind === 'ice') c = hash2(gx >> 2, (gy + gx) >> 1) > .9 ? [244, 252, 255] : [196, 228, 252];
  else if (p.swamp) c = rr > .97 ? [110, 140, 90] : [70, 100, 70];
  else c = hash2(gx >> 2, gy) > .975 ? [130, 180, 235] : [56, 118, 196];
  if (d > -.45) c = c.map(v => v * .7);
  return c;
}

// ---------- Bodenstücke (32x32 Welteinheiten, werden bei Bedarf gemalt) ----------
const CHU = 32, CPX = CHU * PPU;
function terrainChunk(cx, cz) {
  const N = 64, SP = CHU / N, M = N + 2, x0 = cx * CHU, z0 = cz * CHU;
  const H = new Float32Array(M * M), C = new Float32Array((N + 1) * (N + 1) * 3);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) H[j * M + i] = heightAt(x0 + i * SP, z0 + j * SP);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const h = H[j * M + i], slope = (Math.abs(H[j * M + i + 1] - h) + Math.abs(H[(j + 1) * M + i] - h)) * (1.2 / SP);
    const col = terrainRGB(x0 + i * SP, z0 + j * SP, h, slope);
    const sh = 1 + clamp((H[(j + 1) * M + i + 1] - h) * .3, -.22, .22), k = (j * (N + 1) + i) * 3;
    C[k] = col[0] * sh; C[k + 1] = col[1] * sh; C[k + 2] = col[2] * sh;
  }
  const { c, g } = mk(CPX, CPX), img = g.createImageData(CPX, CPX), D = img.data;
  const pools = POOLS.filter(p => p.x + p.r * 1.3 > x0 && p.x - p.r * 1.3 < x0 + CHU && p.z + p.r * 1.3 > z0 && p.z - p.r * 1.3 < z0 + CHU);
  for (const p of pools) p.swamp = p.kind === 'water' && zoneAt(p.x, p.z) === 'nebelsumpf';
  const step = SP * PPU;
  for (let py = 0; py < CPX; py++) {
    const fj = py / step, j = fj | 0, tj = fj - j;
    for (let px = 0; px < CPX; px++) {
      const fi = px / step, i = fi | 0, ti = fi - i;
      const h00 = H[j * M + i], h10 = H[j * M + i + 1], h01 = H[(j + 1) * M + i], h11 = H[(j + 1) * M + i + 1];
      const h = (h00 * (1 - ti) + h10 * ti) * (1 - tj) + (h01 * (1 - ti) + h11 * ti) * tj;
      const gx = cx * CPX + px, gy = cz * CPX + py, rr = hash2(gx, gy), o = (py * CPX + px) * 4;
      const wx = x0 + px / PPU, wz = z0 + py / PPU;
      let r, gg, b, pool = null, pd = 0;
      for (const p of pools) { const d = Math.hypot(wx - p.x, wz - p.z) - p.r * 1.15; if (d < 0) { pool = p; pd = d; break; } }
      if (pool) { const pc = poolRGB(pool, wx, wz, gx, gy, pd); r = pc[0]; gg = pc[1]; b = pc[2]; }
      else if (h < SEA_Y) {
        const dep = SEA_Y - h, k = clamp(dep / 5, 0, 1);
        r = 66 - 38 * k; gg = 138 - 64 * k; b = 206 - 52 * k;
        if (dep < .25) { r += 70; gg += 60; b += 30; }
        else if (hash2(gx >> 2, gy) > .975) { r += 40; gg += 40; b += 30; }
      } else {
        const a = (j * (N + 1) + i) * 3, a1 = a + 3, a2 = a + (N + 1) * 3, a3 = a2 + 3;
        const f = q => (C[a + q] * (1 - ti) + C[a1 + q] * ti) * (1 - tj) + (C[a2 + q] * (1 - ti) + C[a3 + q] * ti) * tj;
        let k = 1 + (rr - .5) * .1; if (rr > .94) k *= 1.1; else if (rr < .05) k *= .86;
        r = f(0) * k; gg = f(1) * k; b = f(2) * k;
      }
      D[o] = r; D[o + 1] = gg; D[o + 2] = b; D[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const flat = WORLD.flat.get(cx + ',' + cz);
  if (flat) for (const f of flat) paintFlatDecor(g, f.kind, (f.x - x0) * PPU, (f.z - z0) * PPU, seeded(hashStr(f.kind) + Math.round(f.x * 13 + f.z * 7)));
  return c;
}

// ---------- Deko ----------
const DECOR_SETS = {
  eichental: [['eiche', .32], ['birke', .1], ['busch', .14], ['blumen', .14], ['gras', .2], ['fels', .1]],
  kueste: [['palme', .3], ['fels', .2], ['gras', .25], ['busch', .25]],
  nebelsumpf: [['sumpfbaum', .34], ['pilz', .16], ['schilf', .3], ['fels', .1], ['busch', .1]],
  glutberge: [['totbaum', .3], ['lavafels', .3], ['obsidian', .2], ['fels', .2]],
  frostgipfel: [['tanne', .5], ['schneefels', .25], ['eiskristall', .15], ['gras', .1]],
};
function buildScenery() {
  const rand = seeded(WORLD_SEED);
  const spawnCenters = SPAWNS.map(s => [s.x, s.z]);
  for (let gx = -WORLD_R - 20; gx < WORLD_R + 20; gx += 6.5) for (let gz = -WORLD_R - 20; gz < WORLD_R + 20; gz += 6.5) {
    const x = gx + rand() * 5, z = gz + rand() * 5, r = Math.hypot(x, z);
    if (r > WORLD_R + 25) continue;
    const zone = zoneAt(x, z), y = heightAt(x, z);
    if (y < SEA_Y + .4) continue;
    if (roadDist(x, z) < 4) continue;
    if (FLATS.some(f => Math.hypot(x - f.x, z - f.z) < f.r + 6)) continue;
    if (POOLS.some(p => Math.hypot(x - p.x, z - p.z) < p.r * 1.3)) continue;
    const dens = (r > WORLD_R - 15 ? .9 : .45) * (zone === 'frostgipfel' ? 1.1 : 1);
    const pr = rand(); if (pr > dens) continue;
    if (spawnCenters.some(c => Math.hypot(x - c[0], z - c[1]) < 9) && rand() < .7) continue;
    const set = DECOR_SETS[zone]; let roll = rand(), kind = set[0][0];
    for (const [k, p] of set) { if (roll < p) { kind = k; break; } roll -= p; }
    const s = .75 + rand() * .6, rot = rand() * 6.28;
    if (DECOR_FLAT[kind]) { const key = Math.floor(x / CHU) + ',' + Math.floor(z / CHU); if (!WORLD.flat.has(key)) WORLD.flat.set(key, []); WORLD.flat.get(key).push({ kind, x, z }); continue; }
    const si = s < .95 ? 0 : s < 1.15 ? 1 : 2, v = Math.floor(hash2(Math.round(x * 7), Math.round(z * 7)) * 2.999);
    addStatic(decorSprite(kind, si, v), x, z, { flip: rot > 3.14, kind });
    const col = (DECOR_SOLID[kind] || 0) * s;
    if (col > 0) addSolid({ x, z, r: col });
  }
}

// ---------- Lager und Gebäude ----------
// Gebäude-Bilder aus SpriteCook: assets/gebaeude/<name>.png. Fehlt ein Bild, wird das Haus im Code gezeichnet.
// BUILDING_EXTRA = wie viele Welteinheiten das Bild breiter ist als die Grundfläche (Sockel, Schilder, Dachüberstand)
const BUILDING_EXTRA = { haus: 2, wohnhaus: 3, haendler: 3, burg: 2, schmiede: 3, trankladen: 3, stall: 3, muehle: 3, tempel: 3, magierturm: 1.5 };
const BUILDING_IMGS = {};
function buildingImg(name, spr, widthUnits) {
  let b = BUILDING_IMGS[name];
  if (!b) { b = BUILDING_IMGS[name] = { img: null, spr: [] }; const im = new Image(); im.onload = () => { b.img = im; for (const s of b.spr) applyBuildingImg(s, im); }; im.src = `assets/gebaeude/${name}.png`; }
  spr.wU = widthUnits; b.spr.push(spr);
  if (b.img) applyBuildingImg(spr, b.img);
}
// Bild einmal sauber auf Spielgröße verkleinern (Füße = unterste Ecke des Bildes)
function applyBuildingImg(s, im) {
  const sc = s.wU * PPU / im.width, w = Math.round(im.width * sc), hh = Math.round(im.height * sc);
  const { c, g } = mk(w, hh); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, hh);
  Object.assign(s, { c, ax: w / 2, ay: hh - Math.max(1, Math.round(3 * sc)), sc: 1, h: hh / PPU });
}
function house(x, z, rot, w = 7, d = 6, wall = 0xd8c8a0, roof = 0x8a3a2a, img = 'haus') {
  const sw = rot % 2 ? d : w, sd = rot % 2 ? w : d;
  const spr = { ...houseSprite(sw, sd, wall, roof, rot === 0) };
  buildingImg(img, spr, sw + (BUILDING_EXTRA[img] ?? 2));
  addStatic(spr, x, z + sd / 2, { kind: 'house' });
  addSolid({ x0: x - sw / 2, x1: x + sw / 2, z0: z - sd / 2, z1: z + sd / 2 });
}
function tent(x, z, c = 0x8a6a3a) { addStatic(tentSprite(c), x, z + 2); addSolid({ x, z, r: 2.4 }); }
function palisade(cx, cz, r, gaps, c = 0x6a4a2a) {
  for (let a = 0; a < 6.283; a += 1.6 / r) {
    if (gaps.some(g => Math.abs(wrapAngle(a - g)) < .2)) continue;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    addStatic(postSprite(c), x, z, { fade: false });
    addSolid({ x, z, r: .6 });
  }
}
function campfire(x, z) { addStatic(fireBaseSprite(), x, z, { fade: false }); WORLD.fires.push({ x, z }); addSolid({ x, z, r: 1 }); }
function banner(x, z, c) { addStatic(bannerSprite(c), x, z); addSolid({ x, z, r: .4 }); }
function buildCamps() {
  // Eichenhain
  // Welches Gebäude-Bild wo steht (Namen siehe BUILDING_EXTRA)
  house(-18, -14, 0, 7, 6, 0xd8c8a0, 0x8a3a2a, 'magierturm');   // bei Magister Olvar
  house(18, -18, 0, 8, 6, 0xd8c8a0, 0x3a5a8a, 'stall');          // bei Stallmeister Rolf
  house(-22, 8, 1, 7, 6, 0xd8c8a0, 0x8a3a2a, 'wohnhaus');
  house(24, 18, 3, 7, 6, 0xc8b890, 0x6a4a2a, 'muehle');          // bei Bäuerin Hilde
  house(-6, 24, 2, 9, 6, 0xd8c8a0, 0x8a3a2a, 'schmiede');        // bei Schmiedin Grete
  { const t = { ...towerSprite() }; buildingImg('burg', t, 9); addStatic(t, -15, -22 + 3); addSolid({ x: -15, z: -22, r: 3.4 }); }
  addStatic(wellSprite(), 0, 1.2); addSolid({ x: 0, z: 0, r: 2 });
  for (const [x, z, c] of [[12, 9, 0xd8b83a], [-6, 19, 0x8a8a8a]]) { addStatic(stallSprite(c), x, z + .7); addSolid({ x0: x - 1.5, x1: x + 1.5, z0: z - .7, z1: z + .7 }); }
  addStatic(anvilSprite(), -3, 14, { fade: false });
  palisade(0, 0, 34, [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -3 * Math.PI / 4]);
  campfire(6, 2);
  // Außenposten
  const outpost = (cx, cz, flag, tents) => {
    palisade(cx, cz, 20, [Math.atan2(-cz, -cx), Math.atan2(-cz, -cx) + Math.PI], tents === 'ice' ? 0x8a9aa8 : 0x5a3a20);
    tent(cx - 10, cz - 8, tents === 'ice' ? 0xa8b8c8 : 0x7a5a3a); tent(cx + 10, cz - 9, 0x8a6a3a); tent(cx - 9, cz + 11, 0x6a5a3a);
    house(cx + 9, cz + 10, 3, 6, 5, tents === 'ice' ? 0xc8d0d8 : 0xb8a888, flag, { swamp: 'haendler', lava: 'schmiede', ice: 'trankladen' }[tents]);
    banner(cx + 3, cz - 3, flag); campfire(cx, cz);
  };
  outpost(CAMPS.moorwacht.x, CAMPS.moorwacht.z, 0x2e5aa8, 'swamp');
  outpost(CAMPS.glutfeste.x, CAMPS.glutfeste.z, 0xa83030, 'lava');
  outpost(CAMPS.frosthof.x, CAMPS.frosthof.z, 0x5a8ab8, 'ice');
  // Wegelager der Banditen
  tent(98, 84, 0x5a3a2a); tent(108, 96, 0x4a2a2a); campfire(102, 90);
  // Dungeon-Eingänge
  for (const k in DUNGEONS) {
    const d = DUNGEONS[k], x = d.door.x, z = d.door.z, c = k === 'frostzitadelle' ? 0xa8c0d8 : 0x5a5450;
    const across = Math.abs(x) > Math.abs(z);
    if (across) { addSolid({ x, z: z - 4, r: 1.4 }); addSolid({ x, z: z + 4, r: 1.4 }); addStatic(gateSprite(c, true), x, z + 4.5); }
    else { addSolid({ x: x - 4, z, r: 1.4 }); addSolid({ x: x + 4, z, r: 1.4 }); addStatic(gateSprite(c, false), x, z + 1); }
    WORLD.portals.push({ x, z, dungeon: k, kind: 'in', across, col: d.torch });
  }
}

// ---------- Dungeons ----------
function buildDungeons() {
  for (const k in DUNGEONS) {
    const d = DUNGEONS[k], T = CELL * PPU, rnd = seeded(hashStr(d.name));
    const { c, g } = mk(d.w * T, d.h * T);
    for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) {
      if (!d.grid[z * d.w + x]) continue;
      const base = (x + z) % 2 ? d.floor : shade(d.floor, .9);
      P(g, x * T, z * T, T, T, shade(base, .7));
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) { const k2 = .9 + rnd() * .2, bx = x * T + sx * 16, bz = z * T + sy * 16; P(g, bx + 1, bz + 1, 14, 14, shade(base, k2)); P(g, bx + 1, bz + 1, 14, 1, shade(base, k2 * 1.12)); }
      if (rnd() < .06) { const bx = x * T + 6 + rnd() * 18, bz = z * T + 6 + rnd() * 18; P(g, bx, bz, 5, 1, 0xd8d0b8); P(g, bx - 1, bz - 1, 1, 3, 0xd8d0b8); P(g, bx + 5, bz - 1, 1, 3, 0xd8d0b8); }
      if (rnd() < .08) pline(g, x * T + 4 + rnd() * 20, z * T + 4 + rnd() * 20, rnd() * 6, 6, shade(base, .6));
    }
    d.floorC = c;
    // Wandblock: Oberseite + Vorderseite
    const W = mk(T, T + 16);
    P(W.g, 0, 0, T, T, shade(d.wall, 1.3));
    for (let y = 0; y < T; y += 8) { P(W.g, 0, y, T, 1, shade(d.wall, 1.1)); for (let x = (y / 8) % 2 ? 0 : 8; x < T; x += 16) P(W.g, x, y, 1, 8, shade(d.wall, 1.1)); }
    P(W.g, 0, 0, T, 1, shade(d.wall, 1.25));
    P(W.g, 0, T, T, 16, shade(d.wall, .85));
    for (let y = T + 5; y < T + 16; y += 5) P(W.g, 0, y, T, 1, shade(d.wall, .55));
    P(W.g, 0, T + 15, T, 1, shade(d.wall, .5)); P(W.g, 0, T + 5, T, 1, shade(d.wall, .7));
    const wspr = { c: W.c, ax: 0, ay: T + 16, h: 6 };
    for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) {
      if (d.grid[z * d.w + x]) continue;
      let edge = false;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const nx = x + a, nz = z + b; if (nx >= 0 && nz >= 0 && nx < d.w && nz < d.h && d.grid[nz * d.w + nx]) edge = true; }
      if (!edge) continue;
      const wx = d.ox + x * CELL, wz = d.oz + (z + 1) * CELL;
      addStatic(wspr, wx, wz, { fade: false, kind: 'wall' });
      if (z + 1 < d.h && d.grid[(z + 1) * d.w + x] && rnd() < .14) WORLD.torches.push({ x: wx + CELL / 2, z: wz, col: d.torch });
    }
    WORLD.portals.push({ x: d.exit.x, z: d.exit.z, dungeon: k, kind: 'out', col: 0x7ae8ff });
  }
}

// ---------- Kartenbild (für Minikarte und große Karte) ----------
function buildMapImage() {
  const S = 360, { c, g } = mk(S, S);
  const img = g.createImageData(S, S), sc = (WORLD_R + 20) * 2 / S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = -WORLD_R - 20 + i * sc, z = -WORLD_R - 20 + j * sc, y = heightAt(x, z);
    let col;
    if (y < SEA_Y) col = [42, 90, 160];
    else {
      col = terrainRGB(x, z, y, 0);
      const p = POOLS.find(p => Math.hypot(x - p.x, z - p.z) < p.r);
      if (p) col = p.kind === 'lava' ? [255, 90, 16] : p.kind === 'ice' ? [200, 232, 255] : [58, 122, 200];
    }
    const shd = 1 + clamp((heightAt(x + 2, z + 2) - y) * .08, -.25, .25);
    const k = (j * S + i) * 4; img.data[k] = col[0] * shd; img.data[k + 1] = col[1] * shd; img.data[k + 2] = col[2] * shd; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  WORLD.map = c; WORLD.mapScale = sc;
}
