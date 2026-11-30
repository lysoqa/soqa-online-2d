// Zeichnen (2D von oben): Boden, Objekte, Figuren, Effekte, Namensschilder, Kamera
const R = { ents: new Map(), npcs: [], plates: new Map(), texts: [], projs: [], rings: [], tele: new Map(), parts: [], pN: 1200, meteors: [],
  viewH: 300, W: 0, H: 0, S: 1, camX: 0, camZ: 0, ox: 0, oy: 0, chunks: new Map(), tint: [0, 0, 0, 0], dark: 0, time: 0 };
const CAM = { off: 0 };   // (aus dem 3D-Spiel, bleibt 0)
const ZONE_TINT = { eichental: [0, 0, 0, 0], kueste: [255, 230, 160, .05], nebelsumpf: [70, 95, 70, .22], glutberge: [255, 110, 50, .1], frostgipfel: [210, 230, 255, .1], moderhoehle: [0, 0, 0, 0], frostzitadelle: [0, 0, 0, 0] };

function renderInit() {
  R.cv = document.createElement('canvas'); R.cv.className = 'pixel';
  $('game').prepend(R.cv);
  R.g = R.cv.getContext('2d');
  R.lc = document.createElement('canvas'); R.lg = R.lc.getContext('2d');
  addEventListener('resize', resize); resize();
}
function resize() {
  R.H = Math.round(R.viewH); R.W = Math.round(R.H * innerWidth / innerHeight);
  R.cv.width = R.W; R.cv.height = R.H; R.cv.style.width = innerWidth + 'px'; R.cv.style.height = innerHeight + 'px';
  R.lc.width = R.W; R.lc.height = R.H;
  R.S = innerHeight / R.H; R.g.imageSmoothingEnabled = false;
}
function setZoom(v) { R.viewH = clamp(v, 180, 480); resize(); }
// Welt -> Bildpunkt (auf der kleinen Leinwand)
const SX = x => Math.round(x * PPU) + R.ox;
const SY = (z, y = 0) => Math.round((z - y) * PPU) + R.oy;
function project(x, y, z) { return [SX(x) * R.S, SY(z, y) * R.S]; }
function screenToWorld(cx, cy) { return { x: (cx / R.S - R.ox) / PPU, z: (cy / R.S - R.oy) / PPU }; }

// ---------- NPCs ----------
function spawnNpcs() {
  for (const n of NPCS) {
    const toCenter = Object.values(CAMPS).reduce((a, c) => Math.hypot(c.x - n.x, c.z - n.z) < Math.hypot(a.x - n.x, a.z - n.z) ? c : a);
    R.npcs.push({ def: n, look: NPC_LOOKS[n.look], rot: Math.atan2(toCenter.x - n.x, toCenter.z - n.z), t: Math.random() * 5 });
    addSolid({ x: n.x, z: n.z, r: .7 });
  }
}

// ---------- Figuren abgleichen (weich nachziehen) ----------
function entOf(id) {
  let e = R.ents.get(id);
  if (!e) { e = { x: null, z: null, y: 0, rot: 0, t: Math.random() * 10, swing: 0, seq: -1, flip: false, used: true }; R.ents.set(id, e); }
  e.used = true; return e;
}
function playerKey(p) { return [p.cls, p.gen, p.skin, p.hair, p.glow || 0].join('|'); }
function syncEntities(dt) {
  for (const e of R.ents.values()) e.used = false;
  const V = VIEW();
  for (const p of V.players.values()) {
    const isMe = p.id === NET.myId, e = entOf('p:' + p.id);
    e.key = playerKey(isMe ? { ...CHAR, glow: CHAR_GLOW() } : p);
    e.look = e.look && e.lookKey === e.key ? e.look : heroLookOf(isMe ? { cls: CHAR.cls, gen: CHAR.gen, skin: CHAR.skin, hair: CHAR.hair, glow: CHAR_GLOW() } : p);
    e.lookKey = e.key; e.p = p; e.isMe = isMe;
    const tx = isMe ? ME.x : p.x, ty = isMe ? ME.y : p.y, tz = isMe ? ME.z : p.z, trot = isMe ? ME.rot : p.rot;
    if (e.x === null || isMe || Math.hypot(tx - e.x, tz - e.z) > 20) { e.x = tx; e.z = tz; e.y = ty; e.rot = trot; }
    else { const k = Math.min(1, dt * 12); e.x = lerp(e.x, tx, k); e.z = lerp(e.z, tz, k); e.y = lerp(e.y, ty, k); e.rot += wrapAngle(trot - e.rot) * k; }
    e.mv = isMe ? ME.mv : p.mv; e.mounted = isMe ? ME.mounted : p.mounted; e.dead = isMe ? ME.dead : p.dead; e.cast = isMe ? !!ME.cast && !ME.cast.gather : !!p.cast;
    e.t += dt; e.swing = Math.max(0, e.swing - dt * 3.2);
  }
  for (const en of V.enemies.values()) {
    if (Math.abs(en.x - ME.x) > 110 || Math.abs(en.z - ME.z) > 110) continue;
    const e = entOf('e:' + en.id);
    if (e.x === null || Math.hypot(en.x - e.x, en.z - e.z) > 15) { e.x = en.x; e.z = en.z; e.y = en.y; e.rot = en.rot; }
    else { const k = Math.min(1, dt * 10); e.x = lerp(e.x, en.x, k); e.z = lerp(e.z, en.z, k); e.y = lerp(e.y, en.y, k); e.rot += wrapAngle(en.rot - e.rot) * k; }
    if (e.seq !== en.atkSeq) { if (e.seq >= 0) e.swing = 1; e.seq = en.atkSeq; }
    e.t += dt; e.swing = Math.max(0, e.swing - dt * 3);
    e.deadT = en.dead ? (e.deadT || 0) + dt : 0;
    e.en = en; e.type = ENEMY_TYPES[en.type];
    if (en.enraged && !en.dead && Math.random() < dt * 8) particle(e.x + rnd(-1, 1), rnd(1, 3), e.z + rnd(-.3, .3), 0, 2, 0, .6, .25, 0xff3a1a);
  }
  for (const [id, e] of R.ents) if (!e.used) R.ents.delete(id);
}

// ---------- Partikel (x, y = Höhe, z) ----------
function particle(x, y, z, vx, vy, vz, life, size, color, grav = 0) {
  if (R.parts.length >= R.pN) R.parts.shift();
  R.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, c: css(color), grav });
}
function burst(x, y, z, n, color, spd = 4, size = .25, life = .7, up = 2) {
  for (let i = 0; i < n; i++) particle(x, y, z, rnd(-spd, spd), rnd(0, spd) + up, rnd(-spd, spd) * .6, life * rnd(.6, 1.2), size * rnd(.6, 1.3), color, 8);
}
function updateParticles(dt) {
  const P2 = R.parts;
  for (let i = P2.length - 1; i >= 0; i--) {
    const p = P2[i]; p.life -= dt; if (p.life <= 0) { P2.splice(i, 1); continue; }
    p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0 && p.grav) { p.y = 0; p.vy *= -.3; p.vx *= .6; p.vz *= .6; }
  }
}
function drawParticles(g) {
  for (const p of R.parts) {
    const s = Math.max(1, Math.round(p.size * PPU * Math.min(1, p.life / p.max * 2)));
    g.fillStyle = p.c; g.fillRect(SX(p.x) - (s >> 1), SY(p.z, p.y) - (s >> 1), s, s);
  }
}

// ---------- Geschosse ----------
const PROJ_COL = { fire: 0xff7a1a, frost: 0x7ad8ff, arcane: 0xc87aff, holy: 0xffe880, arrow: 0x8a6a3a, poison: 0x6ae83a, net: 0xd8d8d8 };
function entPos(id) {
  const e = R.ents.get(id);
  if (e && e.x !== null) { const h = id.startsWith('e:') ? entBox(e)[1] : 3.2; return { x: e.x, y: (e.y || 0) + h * .55, z: e.z }; }
  const V = VIEW();
  if (id.startsWith('e:')) { const o = V.enemies.get(+id.slice(2)); if (o) return { x: o.x, y: (o.y || 0) + 1.5, z: o.z }; }
  if (id.startsWith('p:')) { const o = V.players.get(id.slice(2)); if (o) return { x: o.x, y: 1.6, z: o.z }; }
  return null;
}
function spawnProj(k, from, to, t) {
  const a = entPos(from); if (!a) return;
  R.projs.push({ k, to, t: 0, max: Math.max(.05, t), sx: a.x, sy: a.y, sz: a.z, col: PROJ_COL[k] || 0xffffff, x: a.x, y: a.y, z: a.z, px: a.x, pz: a.z });
  sfx(k === 'poison' || k === 'net' ? 'arrow' : k);
}
function updateProjs(dt) {
  for (let i = R.projs.length - 1; i >= 0; i--) {
    const p = R.projs[i]; p.t += dt;
    const b = entPos(p.to), f = Math.min(1, p.t / p.max);
    if (!b || f >= 1) { if (b) burst(b.x, b.y, b.z, p.k === 'arrow' ? 3 : 10, p.col, 3, .25, .5, 1); R.projs.splice(i, 1); continue; }
    p.px = p.x; p.pz = p.z;
    p.x = lerp(p.sx, b.x, f); p.y = lerp(p.sy, b.y, f) + Math.sin(f * Math.PI) * (p.k === 'arrow' ? 1.2 : .4); p.z = lerp(p.sz, b.z, f);
    p.dx = b.x - p.sx; p.dz = b.z - p.sz - (b.y - p.sy);
    if (p.k !== 'arrow' && Math.random() < .8) particle(p.x, p.y, p.z, rnd(-.5, .5), rnd(-.5, .5), rnd(-.5, .5), .35, .2, p.col);
  }
}
function drawProjs(g) {
  for (const p of R.projs) {
    const x = SX(p.x), y = SY(p.z, p.y), l = Math.hypot(p.dx || 1, p.dz || 0) || 1, ux = (p.dx || 1) / l, uz = (p.dz || 0) / l;
    if (p.k === 'arrow' || p.k === 'poison') {
      g.fillStyle = '#5a3a1a'; for (let i = 0; i < 7; i++) g.fillRect(Math.round(x - ux * i), Math.round(y - uz * i), 1, 1);
      g.fillStyle = css(p.k === 'poison' ? 0x6ae83a : 0xd8d8d8); g.fillRect(Math.round(x), Math.round(y), 2, 2);
      g.fillStyle = '#e8e8e8'; g.fillRect(Math.round(x - ux * 7), Math.round(y - uz * 7), 1, 1);
    } else if (p.k === 'net') { g.fillStyle = 'rgba(220,220,220,.9)'; for (let i = -3; i <= 3; i += 2) { g.fillRect(x - 3, y + i, 7, 1); g.fillRect(x + i, y - 3, 1, 7); } }
    else {
      g.globalCompositeOperation = 'lighter'; g.fillStyle = css(shade(p.col, .5)); g.beginPath(); g.arc(x, y, 5, 0, 6.283); g.fill(); g.globalCompositeOperation = 'source-over';
      g.fillStyle = css(p.col); g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = '#fff'; g.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}
// Meteor des Magiers: fällt schräg vom Himmel
function updateMeteors(dt) {
  for (let i = R.meteors.length - 1; i >= 0; i--) {
    const m = R.meteors[i]; m.t += dt / .7;
    if (m.t >= 1) { burst(m.x, .5, m.z, 50, 0xff6a1a, 9, .4, .9, 4); ringFx(m.x, m.z, m.r, 0xff6a1a, .6); sfx('boom'); shake(.3); R.meteors.splice(i, 1); continue; }
    m.cx = lerp(m.x - 8, m.x, m.t); m.cy = lerp(25, 0, m.t); m.cz = lerp(m.z - 4, m.z, m.t);
    particle(m.cx, m.cy, m.cz, 0, 1, 0, .5, .5, 0xff9a3a);
  }
}
function drawMeteors(g) {
  for (const m of R.meteors) { if (m.cx == null) continue; const x = SX(m.cx), y = SY(m.cz, m.cy); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,120,30,.5)'; g.beginPath(); g.arc(x, y, 11, 0, 6.283); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ff6a1a'; g.fillRect(x - 5, y - 5, 10, 10); g.fillStyle = '#ffe060'; g.fillRect(x - 3, y - 3, 6, 6); }
}

// ---------- Ringe und Bodenmarkierungen ----------
function ringFx(x, z, r, color, dur = .5) { R.rings.push({ x, z, r, t: 0, max: dur, c: css(color) }); }
function updateRings(dt) { for (let i = R.rings.length - 1; i >= 0; i--) { const r = R.rings[i]; r.t += dt; if (r.t >= r.max) R.rings.splice(i, 1); } }
function drawRings(g) {
  for (const r of R.rings) { const f = r.t / r.max; g.globalAlpha = .85 * (1 - f); g.strokeStyle = r.c; g.lineWidth = 2; g.beginPath(); g.arc(SX(r.x), SY(r.z), Math.max(1, (.2 + f * r.r) * PPU), 0, 6.283); g.stroke(); }
  g.globalAlpha = 1;
}
function updateTele() {
  const seen = new Set();
  for (const t of VIEW().tele) {
    seen.add(t.id);
    if (!R.tele.has(t.id)) { R.tele.set(t.id, 1); if (Math.hypot(ME.x - t.x, ME.z - t.z) < t.r + 4) sfx('warn'); }
  }
  for (const id of [...R.tele.keys()]) if (!seen.has(id)) R.tele.delete(id);
}
function drawTele(g) {
  for (const t of VIEW().tele) {
    const x = SX(t.x), y = SY(t.z), r = t.r * PPU, f = Math.max(.02, 1 - t.t / t.max);
    g.fillStyle = 'rgba(255,60,40,.22)'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,90,40,.35)'; g.beginPath(); g.arc(x, y, r * (1 - f), 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(255,58,42,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
  }
}

// ---------- Schwebende Zahlen (HTML über der Leinwand) ----------
function floatText(x, y, z, text, color, size = 18) {
  const d = h('div', 'ftext', esc(text)); d.style.color = color; d.style.fontSize = size + 'px';
  $('ui3d').appendChild(d);
  R.texts.push({ d, x: x + rnd(-.5, .5), y, z: z + rnd(-.3, .3), t: 0, max: 1.1 });
}
function updateTexts(dt) {
  for (let i = R.texts.length - 1; i >= 0; i--) {
    const t = R.texts[i]; t.t += dt; t.y += dt * 1.6;
    if (t.t >= t.max) { t.d.remove(); R.texts.splice(i, 1); continue; }
    const s = project(t.x, t.y, t.z);
    t.d.style.left = s[0] + 'px'; t.d.style.top = s[1] + 'px'; t.d.style.opacity = Math.min(1, (t.max - t.t) * 3);
  }
}

// ---------- Namensschilder ----------
function conColor(lvl) { const d = lvl - CHAR.lvl; return d >= 5 ? '#ff3030' : d >= 3 ? '#ff8a2a' : d >= -2 ? '#ffd84a' : d >= -4 ? '#3ec04a' : '#9d9d9d'; }
function plate(id) {
  let p = R.plates.get(id);
  if (!p) { p = { d: h('div', 'plate'), used: true }; p.d.innerHTML = '<div class="pn"></div><div class="pb"><div></div></div>'; $('ui3d').appendChild(p.d); R.plates.set(id, p); p.n = p.d.firstChild; p.b = p.d.lastChild; p.bf = p.b.firstChild; }
  p.used = true; return p;
}
function onScreen(x, z, m = 2) { const sx = SX(x), sy = SY(z); return sx > -m * PPU && sy > -m * PPU && sx < R.W + m * PPU && sy < R.H + m * PPU * 2; }
function updatePlates() {
  for (const p of R.plates.values()) p.used = false;
  const V = VIEW();
  const show = (id, x, y, z, name, color, hp, maxHp, showBar) => {
    if (!onScreen(x, z)) return;
    const s = project(x, y, z), p = plate(id);
    if (p.name !== name) { p.n.textContent = name; p.name = name; }
    p.n.style.color = color;
    p.b.style.display = showBar ? '' : 'none';
    if (showBar) p.bf.style.width = Math.max(0, hp / maxHp * 100) + '%';
    p.d.style.left = s[0] + 'px'; p.d.style.top = s[1] + 'px'; p.d.style.display = '';
    p.d.classList.toggle('sel', ME.target === id);
  };
  for (const en of V.enemies.values()) {
    const e = R.ents.get('e:' + en.id); if (!e || en.dead) continue;
    const t = ENEMY_TYPES[en.type], sel = ME.target === 'e:' + en.id;
    if (!sel && !en.fight && Math.hypot(e.x - ME.x, e.z - ME.z) > 22) continue;
    show('e:' + en.id, e.x, e.y + entBox(e)[1] + .4, e.z, `${t.name} ${en.lvl}${en.elite || en.boss || en.rare ? '★' : ''}`, sel ? '#ffffff' : en.fight && en.tgt === NET.myId ? '#ff5050' : conColor(en.lvl), en.hp, en.max, en.hp < en.max || sel);
  }
  for (const pl of V.players.values()) {
    if (pl.id === NET.myId) continue;
    const e = R.ents.get('p:' + pl.id); if (!e) continue;
    show('p:' + pl.id, e.x, e.y + heroHeight(e.look) + .4 + (pl.mounted ? 1.6 : 0), e.z, pl.name + (pl.dead ? ' (tot)' : ''), '#7fe08a', pl.hp, pl.maxHp, true);
  }
  for (const n of R.npcs) if (Math.hypot(n.def.x - ME.x, n.def.z - ME.z) < 16) show('n:' + n.def.id, n.def.x, npcQuestState(n.def.id) ? 5 : 3.7, n.def.z, n.def.name + (n.def.title ? ` <${n.def.title}>` : ''), '#ffd84a', 1, 1, false);
  for (const [, p] of R.plates) if (!p.used) p.d.style.display = 'none';
}

// ---------- Figuren zeichnen ----------
function dirOf(rot) { const fx = Math.sin(rot), fz = Math.cos(rot); return Math.abs(fz) >= Math.abs(fx) * .9 ? (fz > 0 ? 0 : 1) : 2; }
function walkFrame(e, fast) { return e.mv > 0 ? Math.floor(e.t * (fast ? 11 : 8)) % 4 : 0; }
function swingFrame(s) { return s > 0 ? (s > .66 ? 1 : s > .33 ? 2 : 3) : 0; }
function entBox(e) { const t = e.type; if (!t) return [1.8, 3.2]; const b = MODEL_BOX[t.model] || MODEL_BOX.humanoid, s = t.size || 1; return [b[0] * s, b[1] * s]; }
function shadow(g, x, z, w) { const sx = SX(x), sy = SY(z); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(sx, sy, Math.max(3, w * PPU * .45), Math.max(2, w * PPU * .18), 0, 0, 6.283); g.fill(); }
// Bild an Fußpunkt zeichnen (sc = Größe, flip = spiegeln, dead = umgefallen)
function blit(g, spr, sx, sy, ax, ay, sc, flip, dead, alpha) {
  const w = spr.width * sc, hh = spr.height * sc;
  if (alpha != null) g.globalAlpha = alpha;
  if (dead) { g.save(); g.translate(sx, sy); g.rotate(flip ? -Math.PI / 2 : Math.PI / 2); g.drawImage(spr, Math.round(-ax * sc), Math.round(-ay * sc + 2), Math.round(w), Math.round(hh)); g.restore(); }
  else if (flip) { g.save(); g.translate(sx, sy); g.scale(-1, 1); g.drawImage(spr, Math.round(-ax * sc), Math.round(-ay * sc), Math.round(w), Math.round(hh)); g.restore(); }
  else g.drawImage(spr, Math.round(sx - ax * sc), Math.round(sy - ay * sc), Math.round(w), Math.round(hh));
  if (alpha != null) g.globalAlpha = 1;
}
function humanFrame(key, look, dir, walk, swing, cast, mounted) {
  return cached(`H|${key}|${dir}|${walk}|${swing}|${cast ? 1 : 0}|${mounted ? 1 : 0}`, () => paintHumanoid(look, dir, walk, swing, cast, mounted));
}
// Held aus einem SpriteCook-Blatt zeichnen (Aufbau siehe HERO_SHEET_FILES in sprites.js)
function drawSheetHero(g, sh, x, z, y, rot, e, size) {
  const one = sh.art === 'eine', has = a => sh.img[a] || sh.img['vorne_' + a];
  const dir = dirOf(rot), sc = sh.scale * size;
  // Blickrichtung: nur eine Ansicht -> nach links spiegeln (bei hoch/runter die letzte Richtung behalten)
  if (Math.abs(Math.sin(rot)) > .15) e.faceL = Math.sin(rot) < 0;
  const flip = one ? !!e.faceL : dir === 2 && Math.sin(rot) < 0;
  // Zeitpunkte merken, damit Tod und Sprung von vorn abgespielt werden
  if (e.dead && !e.deadAt0) e.deadAt0 = e.t; if (!e.dead) e.deadAt0 = 0;
  const air = (y || 0) > .05; if (air && !e.jumpAt0) e.jumpAt0 = e.t; if (!air) e.jumpAt0 = 0;
  const moving = e.mv > 0 && !e.dead && !e.mounted;
  let anim = 'stehen', timed = null;
  if (e.dead) { if (has('tod')) { anim = 'tod'; timed = e.t - e.deadAt0; } }
  else if (e.mounted) anim = 'stehen';
  else if (air && has('sprung')) { anim = 'sprung'; timed = e.t - e.jumpAt0; }
  else if (e.swing > 0 && has('angriff')) anim = 'angriff';
  else if (moving) anim = 'laufen';
  else if (e.cast) anim = has('zaubern') ? 'zaubern' : has('angriff') ? 'angriff' : 'stehen';
  const d = e.mounted || (e.dead && !one) ? 2 : dir, dname = ['vorne', 'hinten', 'seite'][d];
  const img = sh.art === 'einzeln' ? sh.img[dname + '_' + anim] : sh.img[anim];
  const frames = Math.max(1, Math.floor(img.width / sh.frame));
  let frame;
  if (anim === 'angriff' && e.swing > 0) frame = Math.min(frames - 1, Math.floor((1 - e.swing) * frames));
  else if (timed != null) frame = Math.min(frames - 1, Math.floor(timed * HERO_SHEET_FPS[anim]));
  else frame = e.dead ? 0 : Math.floor(e.t * HERO_SHEET_FPS[anim]) % frames;
  // Ausschnitt im Blatt
  const cw = sh.art === 'drei' ? sh.cell : sh.frame, srcX = frame * sh.frame + (sh.art === 'drei' ? d * sh.cell : 0);
  let sx = SX(x), sy = SY(z, anim === 'sprung' ? 0 : y);   // Sprung-Bilder heben die Figur selbst an
  // Angriff ohne eigene Bilder: kurzer Ausfallschritt in Blickrichtung
  if (e.swing > 0 && !e.dead && anim !== 'angriff') { const off = Math.sin(e.swing * Math.PI) * 4; sx += Math.round(Math.sin(rot) * off); sy += Math.round(Math.cos(rot) * off * .6); }
  if (e.mounted && !e.dead) {
    const hf = cached('horse|' + walkFrame(e, true), () => paintHorse(walkFrame(e, true)));
    const hflip = dir === 2 ? flip : Math.sin(rot) < 0;
    blit(g, hf, sx, sy, 21, 32, 1, hflip);
    const cut = Math.round(sh.top + (sh.foot - sh.top) * .7);   // nur Oberkörper über dem Sattel
    return sheetBlit(g, img, srcX, cw, cut, sx, sy - 19, cut, sc, hflip, false, null);
  }
  sheetBlit(g, img, srcX, cw, sh.frame, sx, sy, sh.foot, sc, flip, e.dead && anim !== 'tod', e.dead ? .9 : null);
  if (e.cast && !e.dead && Math.random() < .5) particle(x + rnd(-.7, .7), heroHeight({ sheet: sh }) * size + rnd(0, .5), z, 0, 1, 0, .4, .14, 0x9ae0ff);
}
function sheetBlit(g, img, srcX, srcW, srcH, sx, sy, ay, sc, flip, dead, alpha) {
  const w = Math.round(srcW * sc), hh = Math.round(srcH * sc), ox = Math.round(srcW / 2 * sc), oy = Math.round(ay * sc);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (alpha != null) g.globalAlpha = alpha;
  g.save(); g.translate(sx, sy);
  if (dead) g.rotate(flip ? -Math.PI / 2 : Math.PI / 2);
  if (flip && !dead) g.scale(-1, 1);
  g.drawImage(img, srcX, 0, srcW, srcH, -ox, -oy + (dead ? 2 : 0), w, hh);
  g.restore();
  if (alpha != null) g.globalAlpha = 1;
  g.imageSmoothingEnabled = false;
}
function heroHeight(look) { const s = look && look.sheet; return s && s.ready ? (s.foot - s.top) * s.scale / PPU : 3.2; }
function drawHuman(g, key, look, x, z, y, rot, e, size = 1) {
  if (look.sheet && look.sheet.ready) return drawSheetHero(g, look.sheet, x, z, y, rot, e, size);
  const dir = dirOf(rot), flip = dir === 2 && Math.sin(rot) < 0;
  const walk = e.mounted ? 0 : walkFrame(e), sw = swingFrame(e.swing), sx = SX(x);
  let sy = SY(z, y);
  if (e.mounted && !e.dead) {
    const hf = cached('horse|' + walkFrame(e, true), () => paintHorse(walkFrame(e, true)));
    const hflip = dir === 2 ? flip : Math.sin(rot) < 0;
    blit(g, hf, sx, sy, 21, 32, 1, hflip);
    const fr = humanFrame(key, look, 2, 0, sw, e.cast, true);
    blit(g, fr, sx - (hflip ? -1 : 1), sy - 12, HUM.ox, HUM.oy, size, hflip);
    return;
  }
  if (!e.dead && e.mv > 0 && !e.mounted) sy -= (walk % 2);
  const fr = humanFrame(key, look, e.dead ? 2 : dir, e.dead ? 0 : walk, e.dead ? 0 : sw, !e.dead && e.cast, false);
  blit(g, fr, sx, sy, HUM.ox, HUM.oy, size, flip, e.dead, e.dead ? .85 : null);
  if (e.cast && !e.dead && Math.random() < .5) particle(x + rnd(-.7, .7), 2.6 * size + rnd(0, .5), z, 0, 1, 0, .4, .14, look.orb ?? 0xffe880);
}
function drawEnemy(g, e) {
  const t = e.type, en = e.en, s = t.size || 1, fx = Math.sin(e.rot);
  if (Math.abs(fx) > .15) e.flip = fx < 0;
  if (en.dead && e.deadT > 6) return;
  const box = entBox(e), sx = SX(e.x), sw = swingFrame(e.swing), walk = walkFrame(e, en.mv > 1);
  if (!en.dead) shadow(g, e.x, e.z, box[0] * .8);
  const alpha = en.dead ? Math.max(0, 1 - Math.max(0, e.deadT - 4) / 2) * .85 : null;
  let sy = SY(e.z, e.y || 0);
  const m = t.model;
  if (m === 'humanoid') { drawHuman(g, 'E' + en.type, t.look || (t.look = enemyHumanLook(t)), e.x, e.z, e.y || 0, e.rot, { ...e, mv: en.mv, dead: en.dead, cast: en.castT > 0, mounted: false }, s); return; }
  if (m === 'wisp') {
    if (en.dead) return;
    const bob = Math.sin(e.t * 2) * 3, cx = sx, cy = sy - 12 * s + bob;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = css(shade(t.c2, .45)); g.beginPath(); g.arc(cx, cy, 9 * s, 0, 6.283); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = css(t.c1); g.fillRect(cx - 3, cy - 3, 6, 6); g.fillStyle = '#fff'; g.fillRect(cx - 1, cy - 2, 2, 2);
    for (let i = 0; i < 4; i++) { const a = e.t * 3 + i * 1.57; g.fillStyle = css(t.c2); g.fillRect(Math.round(cx + Math.cos(a) * 7 * s) - 1, Math.round(cy + Math.sin(a) * 3 * s) - 1, 2, 2); }
    if (Math.random() < .3) particle(e.x + rnd(-.4, .4), 1.6 + rnd(-.3, .3), e.z, 0, .6, 0, .7, .14, t.c1);
    return;
  }
  let spr, ax, ay, flip = e.flip;
  if (m === 'beast') { spr = cached(`B|${en.type}|${walk}|${sw}`, () => paintBeast(t, walk, sw)); ax = 17; ay = 24; }
  else if (m === 'lizard') { spr = cached(`L|${en.type}|${walk}|${sw}`, () => paintLizard(t, walk, sw)); ax = 20; ay = 14; }
  else if (m === 'golem') { const d = dirOf(e.rot) === 1 ? 1 : 0; spr = cached(`G|${en.type}|${d}|${walk}|${sw}`, () => paintGolem(t, d, walk, sw)); ax = 18; ay = 32; flip = false; }
  else if (m === 'spider') { spr = cached(`S|${en.type}|${walk}|${sw ? 1 : 0}`, () => paintSpider(t, walk, sw)); ax = 20; ay = 21; flip = false; }
  else if (m === 'frog') { const hop = en.mv > 0 ? Math.abs(Math.sin(e.t * 4)) : 0; spr = cached(`F|${en.type}|${hop > .5 ? 1 : 0}`, () => paintFrog(t, hop > .5 ? 1 : 0)); ax = 13; ay = 16; sy -= Math.round(hop * 6 * s); flip = false; }
  else if (m === 'slime') {
    spr = cached('SL|' + en.type, () => paintSlime(t));
    const hop = Math.abs(Math.sin(e.t * 5)) * (en.mv > 0 ? 1 : .25), sq = en.dead ? .5 : 1 - (1 - hop) * .12 + (e.swing > 0 ? .25 : 0);
    const w = spr.width * s * (2 - sq), hh = spr.height * s * sq;
    if (alpha != null) g.globalAlpha = alpha;
    g.drawImage(spr, Math.round(sx - 11 * s * (2 - sq)), Math.round(sy - hop * 5 * s - 14 * s * sq), Math.round(w), Math.round(hh));
    g.globalAlpha = 1; return;
  }
  if (en.mv > 0 && m !== 'frog') sy -= walk % 2;
  blit(g, spr, sx, sy, ax, ay, s, flip, en.dead && m !== 'spider', alpha);
}
function drawNpc(g, n) {
  n.t += 1 / 60;
  shadow(g, n.def.x, n.def.z, 1.6);
  drawHuman(g, 'N' + n.def.look, n.look, n.def.x, n.def.z, 0, n.rot, { t: n.t, mv: 0, swing: 0, cast: false, dead: false, mounted: false });
}
function drawPlayer(g, e) {
  if (!e.dead) shadow(g, e.x, e.z, e.mounted ? 3 : 1.6);
  drawHuman(g, e.key, e.look, e.x, e.z, e.y || 0, e.rot, e);
}
function drawStatic(g, o) {
  const s = o.spr, sx = SX(o.x), sy = SY(o.z), sc = s.sc || 1;
  let alpha = null;
  if (o.fade && INGAME) {   // durchsichtig, wenn ich dahinter stehe
    const top = o.z - (sc !== 1 ? s.c.height * sc / PPU : s.h), half = s.c.width * sc / PPU / 2 * .8, ax = o.x + (s.c.width / 2 - s.ax) * sc / PPU;
    if (ME.z < o.z - .2 && ME.z > top + .5 && Math.abs(ME.x - ax) < half) alpha = .45;
  }
  blit(g, s.c, sx, sy, s.ax, s.ay, sc, o.flip, false, alpha);
}
function drawGather(g, n) {
  if (GATHER_PICKED.has(n.id)) return;
  const s = gatherSprite(n.model), need = CHAR && gatherNeeded(n.item);
  blit(g, s.c, SX(n.x), SY(n.z), s.ax, s.ay, 1, false);
  if (need) { const k = (Math.sin(R.time * 4 + n.id) + 1) / 2; g.fillStyle = `rgba(255,240,140,${.4 + k * .5})`; g.fillRect(SX(n.x) - 1, SY(n.z, 2.4 + k * .3), 2, 2); if (Math.random() < .05) particle(n.x + rnd(-.5, .5), rnd(.5, 1.5), n.z, 0, 1, 0, 1, .14, 0xffe880); }
}
function drawFire(g, f) {
  const x = SX(f.x), y = SY(f.z) - 2, t = R.time;
  for (let i = 0; i < 6; i++) { const hh = 5 + Math.round((Math.sin(t * 13 + i * 2.1) + 1) * 3), xx = x - 4 + i * 1.5; g.fillStyle = i % 2 ? '#ff8a20' : '#ffb030'; g.fillRect(Math.round(xx), y - hh, 2, hh); }
  g.fillStyle = '#ffe060'; g.fillRect(x - 2, y - 5 - Math.round(Math.sin(t * 9) * 1.5), 4, 5);
  if (Math.random() < .15) particle(f.x + rnd(-.3, .3), 1.2, f.z, rnd(-.2, .2), 1.5, 0, 1, .12, 0xff9a3a);
}
function drawPortal(g, p) {
  const x = SX(p.x), y = SY(p.z), t = R.time, col = p.col;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const k = .5 + Math.sin(t * 3 + i) * .15;
    g.fillStyle = css(shade(col, .28 + i * .1));
    g.beginPath();
    if (p.kind === 'in' && p.across) g.ellipse(x, y - 22, 7 - i * 2, 28 * k + 6, 0, 0, 6.283);
    else if (p.kind === 'in') g.ellipse(x, y - 20, 24 * k + 4, 18 - i * 3, 0, 0, 6.283);
    else g.ellipse(x, y - 18, 12 - i * 3, 20 - i * 4, 0, 0, 6.283);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  if (Math.random() < .3) particle(p.x + rnd(-2, 2), rnd(.5, 5), p.z, 0, 1, 0, 1, .16, col);
}
function drawMarker(g, n) {
  const st = npcQuestState(n.def.id); if (!st) return;
  const x = SX(n.def.x), y = SY(n.def.z) - 38 + Math.round(Math.sin(R.time * 2.5 + n.t) * 1.5);
  const col = st === 'grey' ? '#9a9a9a' : '#ffd84a';
  const G = st === '!' ? ['.XX.', '.XX.', '.XX.', '.XX.', '.XX.', '....', '.XX.'] : ['.XXX.', 'X...X', '...X.', '..X..', '..X..', '.....', '..X..'];
  for (let j = 0; j < G.length; j++) for (let i = 0; i < G[j].length; i++) if (G[j][i] === 'X') { g.fillStyle = '#000'; g.fillRect(x - 2 + i + 1, y + j + 1, 1, 1); g.fillStyle = col; g.fillRect(x - 2 + i, y + j, 1, 1); }
}

// ---------- Kamera, Licht, alles zeichnen ----------
function getChunk(cx, cz, allowMake) {
  const k = cx + ',' + cz; let c = R.chunks.get(k);
  if (!c && allowMake) { c = terrainChunk(cx, cz); R.chunks.set(k, c); }
  return c;
}
function trimChunks() {
  if (R.chunks.size <= 60) return;
  const ccx = Math.floor(R.camX / CHU), ccz = Math.floor(R.camZ / CHU);
  for (const k of [...R.chunks.keys()]) { const [a, b] = k.split(',').map(Number); if (Math.abs(a - ccx) > 3 || Math.abs(b - ccz) > 3) R.chunks.delete(k); }
}
function prewarmChunks(x, z) { const cx = Math.floor(x / CHU), cz = Math.floor(z / CHU); for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) getChunk(cx + i, cz + j, true); }
function updateCamera(dt) {
  const zone = zoneAt(ME.x, ME.z);
  const tt = ZONE_TINT[zone] || ZONE_TINT.eichental, k = Math.min(1, dt * 1.5);
  for (let i = 0; i < 4; i++) R.tint[i] = lerp(R.tint[i], tt[i], k);
  R.dark = lerp(R.dark, ZONES[zone].dungeon ? .8 : 0, Math.min(1, dt * 4));
  // Wetter
  if (Math.random() < dt * 30) {
    const x = ME.x + rnd(-30, 30), z = ME.z + rnd(-22, 22);
    if (zone === 'frostgipfel') particle(x, rnd(8, 16), z, rnd(-.5, .5), -2.5, rnd(-.3, .3), 5, .14, 0xffffff);
    if (zone === 'glutberge') particle(x, rnd(0, 4), z, rnd(-.3, .3), 1.2, rnd(-.3, .3), 4, .14, Math.random() < .5 ? 0xff7a2a : 0x5a5050);
    if (zone === 'nebelsumpf' && Math.random() < .3) particle(x, rnd(.5, 3), z, rnd(-.4, .4), rnd(-.2, .2), rnd(-.4, .4), 4, .12, 0xd8ff7a);
  }
  R.camX = ME.x; R.camZ = ME.z - 1.2 - (ME.mounted ? .8 : 0);
}
function renderWorld(dt) {
  const g = R.g, W2 = R.W, H2 = R.H;
  R.time += dt;
  let cx = R.camX, cz = R.camZ;
  if (SHAKE > 0) { cx += rnd(-1, 1) * SHAKE * .6; cz += rnd(-1, 1) * SHAKE * .6; }
  R.ox = Math.round(W2 / 2 - cx * PPU); R.oy = Math.round(H2 / 2 - cz * PPU);
  const x0 = cx - W2 / 2 / PPU, x1 = cx + W2 / 2 / PPU, z0 = cz - H2 / 2 / PPU, z1 = cz + H2 / 2 / PPU;
  const inDg = cx > 1500;
  // ---- Boden ----
  g.fillStyle = inDg ? '#07050a' : '#2a5aa0'; g.fillRect(0, 0, W2, H2);
  if (inDg) { const d = DUNGEONS[dungeonAt(cx)]; if (d) g.drawImage(d.floorC, SX(d.ox), SY(d.oz)); }
  else {
    let budget = 1;
    const ci0 = Math.floor(x0 / CHU), ci1 = Math.floor(x1 / CHU), cj0 = Math.floor(z0 / CHU), cj1 = Math.floor(z1 / CHU);
    for (let j = cj0; j <= cj1; j++) for (let i = ci0; i <= ci1; i++) {
      let c = getChunk(i, j, false);
      if (!c && budget > 0) { c = getChunk(i, j, true); budget--; }
      if (c) g.drawImage(c, SX(i * CHU), SY(j * CHU));
      else { g.fillStyle = '#4a7a3a'; g.fillRect(SX(i * CHU), SY(j * CHU), CPX, CPX); }
    }
    // schon mal die Stücke rund um den Bildschirm malen (eins pro Bild)
    if (budget > 0 && INGAME) outer: for (let j = cj0 - 1; j <= cj1 + 1; j++) for (let i = ci0 - 1; i <= ci1 + 1; i++) if (!getChunk(i, j, false)) { getChunk(i, j, true); break outer; }
    trimChunks();
  }
  drawTele(g);
  drawRings(g);
  // Zielkreis
  const te = ME.target ? R.ents.get(ME.target) : null;
  if (te && te.x !== null && !(te.en && te.en.dead && te.deadT > 6)) {
    const isE = ME.target.startsWith('e:'), w = isE ? entBox(te)[0] * .55 : .9;
    g.strokeStyle = isE ? '#ff3a2a' : '#3ec04a'; g.lineWidth = 1; g.beginPath(); g.ellipse(SX(te.x), SY(te.z), w * PPU, w * PPU * .45, 0, 0, 6.283); g.stroke();
  }
  // ---- Stehendes nach Tiefe sortiert ----
  const list = [];
  const gx0 = Math.floor(x0 / SG) - 1, gx1 = Math.floor(x1 / SG) + 1, gz0 = Math.floor(z0 / SG) - 1, gz1 = Math.floor(z1 / SG) + 1;
  for (let j = gz0; j <= gz1; j++) for (let i = gx0; i <= gx1; i++) {
    const arr = WORLD.sgrid.get(i + ',' + j); if (!arr) continue;
    for (const o of arr) if (o.x > x0 - 8 && o.x < x1 + 8 && o.z > z0 - 1 && o.z < z1 + o.spr.h + 1) list.push([o.z, 0, o]);
  }
  const vis = (x, z) => x > x0 - 6 && x < x1 + 6 && z > z0 - 2 && z < z1 + 6;
  for (const n of R.npcs) if (vis(n.def.x, n.def.z)) list.push([n.def.z, 1, n]);
  for (const e of R.ents.values()) if (e.x !== null && vis(e.x, e.z)) list.push([e.z + (e.dead || (e.en && e.en.dead) ? -.6 : 0), e.en ? 2 : 3, e]);
  for (const n of GATHER_NODES) if (vis(n.x, n.z)) list.push([n.z, 4, n]);
  for (const f of WORLD.fires) if (vis(f.x, f.z)) list.push([f.z + .05, 5, f]);
  for (const p of WORLD.portals) if (vis(p.x, p.z)) list.push([p.z + (p.kind === 'in' ? 1.2 : 0), 6, p]);
  list.sort((a, b) => a[0] - b[0]);
  for (const [, k, o] of list) {
    if (k === 0) drawStatic(g, o); else if (k === 1) drawNpc(g, o); else if (k === 2) drawEnemy(g, o); else if (k === 3) drawPlayer(g, o);
    else if (k === 4) drawGather(g, o); else if (k === 5) drawFire(g, o); else drawPortal(g, o);
  }
  if (CHAR) for (const n of R.npcs) if (vis(n.def.x, n.def.z)) drawMarker(g, n);
  // Lava glimmt
  if (!inDg) for (const p of POOLS) if (p.kind === 'lava' && vis(p.x, p.z)) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,90,20,${.08 + Math.sin(R.time * 2 + p.x) * .05})`; g.beginPath(); g.arc(SX(p.x), SY(p.z), p.r * 1.15 * PPU, 0, 6.283); g.fill(); g.globalCompositeOperation = 'source-over'; }
  drawProjs(g); drawMeteors(g); drawParticles(g);
  // Fackeln im Dungeon
  if (inDg) for (const t of WORLD.torches) if (vis(t.x, t.z)) { const x = SX(t.x), y = SY(t.z) - 10; g.fillStyle = '#4a2a14'; g.fillRect(x - 1, y, 2, 5); g.fillStyle = css(t.col); g.fillRect(x - 1, y - 3 - Math.round(Math.sin(R.time * 11 + t.x) + 1), 3, 3); }
  // ---- Stimmung: Farbschleier und Dunkelheit ----
  if (R.tint[3] > .005) { g.fillStyle = `rgba(${R.tint[0] | 0},${R.tint[1] | 0},${R.tint[2] | 0},${R.tint[3]})`; g.fillRect(0, 0, W2, H2); }
  if (R.dark > .02) {
    const L = R.lg; L.globalCompositeOperation = 'source-over'; L.clearRect(0, 0, W2, H2);
    L.fillStyle = `rgba(4,2,10,${R.dark})`; L.fillRect(0, 0, W2, H2);
    L.globalCompositeOperation = 'destination-out';
    const hole = (x, z, r, a = 1) => { const sx = SX(x), sy = SY(z) - 8, gr = L.createRadialGradient(sx, sy, 0, sx, sy, r * PPU); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(.6, `rgba(0,0,0,${a * .6})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = gr; L.fillRect(sx - r * PPU, sy - r * PPU, r * PPU * 2, r * PPU * 2); };
    for (const e of R.ents.values()) if (e.p && e.x !== null && vis(e.x, e.z)) hole(e.x, e.z, 14);
    for (const t of WORLD.torches) if (vis(t.x, t.z)) hole(t.x, t.z - 1, 5 + Math.sin(R.time * 9 + t.x) * .3, .8);
    for (const p of WORLD.portals) if (vis(p.x, p.z)) hole(p.x, p.z, 6, .8);
    for (const p of R.projs) hole(p.x, p.z, 3, .7);
    g.drawImage(R.lc, 0, 0);
    // Farbiges Fackellicht
    g.globalCompositeOperation = 'lighter';
    for (const t of WORLD.torches) if (vis(t.x, t.z)) { const sx = SX(t.x), sy = SY(t.z) - 9, gr = g.createRadialGradient(sx, sy, 0, sx, sy, 26); gr.addColorStop(0, css(shade(t.col, .35))); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(sx - 26, sy - 26, 52, 52); }
    g.globalCompositeOperation = 'source-over';
  }
  // Lagerfeuer leuchten
  for (const f of WORLD.fires) if (vis(f.x, f.z)) { g.globalCompositeOperation = 'lighter'; const sx = SX(f.x), sy = SY(f.z) - 4, r = 30 + Math.sin(R.time * 10) * 2, gr = g.createRadialGradient(sx, sy, 0, sx, sy, r); gr.addColorStop(0, 'rgba(255,140,50,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(sx - r, sy - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; }
}
function pickAt(cx, cy) {
  const w = screenToWorld(cx, cy); let best = null, bz = -1e9;
  const test = (id, x, z, bw, bh, y = 0) => { if (Math.abs(w.x - x) < bw / 2 && w.z < z + .5 && w.z > z - y - bh && z > bz) { bz = z; best = id; } };
  for (const [id, e] of R.ents) { if (e.x === null) continue; if (e.en && e.en.dead && e.deadT > 6) continue; const b = e.en ? entBox(e) : [1.8, heroHeight(e.look) + (e.mounted ? 1.4 : 0)]; test(id, e.x, e.z, Math.max(1.4, b[0]), b[1], e.y || 0); }
  for (const n of R.npcs) test('n:' + n.def.id, n.def.x, n.def.z, 1.8, 3.2);
  for (const n of GATHER_NODES) if (!GATHER_PICKED.has(n.id)) test('g:' + n.id, n.x, n.z, 1.8, 2);
  return best;
}
function renderFrame(dt) {
  syncEntities(dt); updateParticles(dt); updateProjs(dt); updateMeteors(dt); updateRings(dt); updateTele(); updateCamera(dt);
  renderWorld(dt);
  updateTexts(dt); updatePlates();
}
// Menü: die Welt schwebt im Hintergrund, die Vorschau-Figur steht groß in der Mitte
function renderMenu(dt) {
  updateParticles(dt);
  if (UI.preview) {
    if (R.viewH !== 120) setZoom(120);
    R.camX = 4; R.camZ = 11;
    const pv = UI.preview; pv.t += dt;
    const rot = [0, -Math.PI / 2, Math.PI, Math.PI / 2][Math.floor(pv.t / 1.6) % 4];
    const key = 'pv' + playerKey(pv.c);
    renderWorld(dt);
    const g = R.g; shadow(g, 4, 12, 1.6);
    drawHuman(g, key, pv.look, 4, 12, 0, rot, { t: pv.t, mv: 0, swing: 0, cast: false, dead: false, mounted: false });
  } else {
    if (R.viewH !== 300) setZoom(300);
    R.camX = Math.sin(MENU_T * .05) * 40; R.camZ = Math.cos(MENU_T * .05) * 25;
    renderWorld(dt);
  }
}
