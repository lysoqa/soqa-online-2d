// HTML-Oberfläche: Menüs, Anzeige, Fenster, Tooltips
const UI = { dirty: true, open: {}, npc: null, vendor: null, screen: 'title', sel: 0, create: null, preview: null, mmT: 0 };

// ---------- Symbole (8x8 Pixel) ----------
const GLYPHS = {
  sword: ['......XX', '.....XXX', '....XXX.', 'X..XXX..', '.XXXX...', '..XX....', '.X.XX...', 'X.......'],
  dash: ['........', 'X...X...', '.X...X..', '..X...X.', '..X...X.', '.X...X..', 'X...X...', '........'],
  ring: ['..XXXX..', '.X....X.', 'X..XX..X', 'X.X..X.X', 'X.X..X.X', 'X..XX..X', '.X....X.', '..XXXX..'],
  skull: ['.XXXXXX.', 'XXXXXXXX', 'X..XX..X', 'X..XX..X', 'XXXXXXXX', '.XX..XX.', '.X.XX.X.', '.XXXXXX.'],
  shield: ['XXXXXXXX', 'X..XX..X', 'X..XX..X', 'XXXXXXXX', 'X..XX..X', '.X.XX.X.', '..XXXX..', '...XX...'],
  whirl: ['..XXX...', '.X...X..', '.....X..', '..XXX.X.', '.X...X.X', '.X.X..X.', '..X..X..', '...XX...'],
  fire: ['...X....', '...XX...', '..XXX.X.', '.XXXXXX.', '.XX.XXX.', 'XX...XXX', 'XX...XX.', '.XXXXX..'],
  frost: ['...X....', '.X.X.X..', '..XXX...', 'XXXXXXX.', '..XXX...', '.X.X.X..', '...X....', '........'],
  star: ['...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '.XX..XX.', 'XX....XX', '........'],
  cross: ['...XX...', '...XX...', '...XX...', 'XXXXXXXX', 'XXXXXXXX', '...XX...', '...XX...', '...XX...'],
  arrow: ['.....XXX', '......XX', '.....X.X', '....X...', '...X....', 'X.X.....', '.X......', 'X.X.....'],
  net: ['X.X.X.X.', '.X.X.X.X', 'X.X.X.X.', '.X.X.X.X', 'X.X.X.X.', '.X.X.X.X', 'X.X.X.X.', '.X.X.X.X'],
  rain: ['X..X..X.', '.X..X..X', 'X..X..X.', '........', '.X..X..X', 'X..X..X.', '........', 'XXXXXXXX'],
  potion: ['...XX...', '...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.'],
  horse: ['......XX', '.....XXX', 'XXXXXXX.', 'XXXXXXX.', 'XXXXXX..', 'X.X..X..', 'X.X..X..', '........'],
  home: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', '.X....X.', '.X.XX.X.', '.X.XX.X.', '.XXXXXX.'],
  armor: ['XX....XX', 'XXXXXXXX', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XX..XX.', '.XX..XX.'],
  gem: ['..XXXX..', '.X....X.', 'XXXXXXXX', '.X.XX.X.', '..X..X..', '...XX...', '........', '........'],
  junk: ['........', '..XXX...', '.XX.XX..', 'XXXXXXX.', '.XXX.XX.', '..XXXX..', '........', '........'],
};
const ICONS = {};
function iconURL(glyph, col, bg) {
  const key = glyph + col + (bg || '');
  if (ICONS[key]) return ICONS[key];
  const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d');
  g.fillStyle = bg || css(shade(parseInt(col.slice(1), 16), .35)); g.fillRect(0, 0, 12, 12);
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, 12, 1); g.fillRect(0, 0, 1, 12);
  const gl = GLYPHS[glyph] || GLYPHS.star;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (gl[y][x] === 'X') { g.fillStyle = '#000'; g.fillRect(x + 3, y + 3, 1, 1); g.fillStyle = col; g.fillRect(x + 2, y + 2, 1, 1); }
  return ICONS[key] = c.toDataURL();
}
function itemIcon(it) {
  if (it.potion) return iconURL('potion', it.potion === 'trank_hp' ? '#ff4a4a' : '#4a7aff', '#1a1028');
  if (it.junk) return iconURL('junk', '#9d9d9d', '#1a1a1a');
  const g = it.slot === 'Waffe' ? (it.cls === 'jaeger' ? 'arrow' : it.cls === 'magier' ? 'star' : 'sword') : it.slot === 'Schmuck' ? 'gem' : 'armor';
  return iconURL(g, RARITY[it.rar].color, '#1a1028');
}

// ---------- Menüs ----------
function menu(html) { $('menu').innerHTML = html; $('menu').hidden = false; }
function menuHide() { $('menu').hidden = true; $('menu').innerHTML = ''; }
function showTitle() {
  UI.screen = 'title'; setPreview(null);
  menu(`<div class="col" style="align-items:center;gap:14px">
    <div class="logo">SOQA ONLINE 2D<small>Ein Pixel-Abenteuer für Helden und Freunde</small></div>
    <div class="btn big" onclick="sfx('click');showSelect()">Spielen</div>
    <div class="btn big" onclick="sfx('click');showOptions('title')">Einstellungen</div>
    <div class="btn big" onclick="sfx('click');showHelpMenu()">Steuerung</div>
    <div class="dim" style="margin-top:10px">Version ${GAME_VERSION}</div></div>`);
}
function showHelpMenu() { menu(`<div class="panel"><h2 style="color:#ffd84a;margin-top:0">Steuerung</h2>${helpHtml()}<div class="btn" onclick="showTitle()">Zurück</div></div>`); }
function helpHtml() {
  return `<table class="help">
  <tr><td>W A S D</td><td>Laufen (auch Pfeiltasten) · Leertaste springen · R: Dauerlauf</td></tr>
  <tr><td>Linksklick</td><td>Ziel wählen</td></tr>
  <tr><td>Rechtsklick</td><td>Angreifen / sprechen / sammeln · auf den Boden: dorthin laufen</td></tr>
  <tr><td>Mausrad</td><td>Zoomen</td></tr>
  <tr><td>Tab</td><td>Nächsten Gegner anvisieren · F1–F5: dich / Gruppe anvisieren</td></tr>
  <tr><td>1 – 6</td><td>Fähigkeiten · 7 Heiltrank · 8 Manatrank</td></tr>
  <tr><td>X</td><td>Reittier (ab Stufe ${MOUNT_LEVEL}) · H: Ruhestein (zurück nach Eichenhain)</td></tr>
  <tr><td>F</td><td>Mit NPC sprechen / einsammeln (in der Nähe)</td></tr>
  <tr><td>C B L M</td><td>Charakter · Taschen · Questlog · Karte</td></tr>
  <tr><td>Enter</td><td>Chat · Esc: Menü / Fenster schließen / Ziel löschen</td></tr>
  </table>
  <p class="dim" style="max-width:520px">Gelbe <b style="color:#ffd84a">!</b> über NPCs bedeuten neue Quests, <b style="color:#ffd84a">?</b> eine fertige Quest. Rote Kreise auf dem Boden: schnell raus da! Dungeons und Weltbosse (★) sind für Gruppen gedacht.</p>`;
}
function showOptions(back) {
  const o = SAVE.opts;
  const html = `<div class="panel"><h2 style="color:#ffd84a;margin-top:0">Einstellungen</h2>
    <div class="col">
      <label>Lautstärke <input type="range" min="0" max="1" step=".05" value="${o.vol}" oninput="SAVE.opts.vol=+this.value;setVolume(SAVE.opts.vol,SAVE.opts.music)"></label>
      <label>Musik <input type="range" min="0" max="1" step=".05" value="${o.music}" oninput="SAVE.opts.music=+this.value;setVolume(SAVE.opts.vol,SAVE.opts.music)"></label>
      <label>Zoom (Mausrad) <input type="range" min="180" max="480" step="10" value="${o.zoom || 300}" oninput="SAVE.opts.zoom=+this.value;if(INGAME)setZoom(SAVE.opts.zoom)"></label>
    </div><br><div class="btn" onclick="saveGame();${back === 'title' ? 'showTitle()' : 'closeWin(\'options\')'}">Fertig</div></div>`;
  if (back === 'title') menu(html); else openWin('options', html.replace('class="panel"', ''), true);
}
function showSelect() {
  UI.screen = 'select';
  if (UI.sel >= SAVE.chars.length) UI.sel = 0;
  const c = SAVE.chars[UI.sel];
  setPreview(c || null);
  const list = SAVE.chars.map((c, i) => `<div class="c ${i === UI.sel ? 'sel' : ''}" onclick="UI.sel=${i};sfx('click');showSelect()"><b style="color:${CLASSES[c.cls].color}">${esc(c.name)}</b><br><span class="dim">Stufe ${c.lvl} ${CLASSES[c.cls].name}${c.gen === 'w' ? 'in' : ''} · ${c.done.length} Quests</span></div>`).join('');
  menu(`<div class="panel" style="position:absolute;left:30px;top:50%;transform:translateY(-50%)">
    <h2 style="color:#ffd84a;margin-top:0">Deine Helden</h2>
    <div class="charlist">${list || '<p class="dim">Noch keine Helden.</p>'}</div>
    ${SAVE.chars.length < MAX_CHARS ? '<div class="btn" onclick="sfx(\'click\');showCreate()">+ Neuer Held</div>' : ''}
    ${c ? `<div class="btn" onclick="delChar()">Löschen</div>` : ''}
    <div class="btn" onclick="showTitle()">Zurück</div></div>
    ${c ? `<div class="panel" style="position:absolute;right:30px;top:50%;transform:translateY(-50%);width:300px">
      <h3 style="color:#ffd84a;margin-top:0">Welt betreten</h3>
      <div class="btn big" style="min-width:0;width:100%" onclick="startWorld('solo')">Allein spielen</div>
      <div class="btn big" style="min-width:0;width:100%" onclick="startWorld('host')">Welt erstellen (online)</div>
      <p class="dim" style="margin:4px 0">Du bekommst einen Code für deine Freunde.</p>
      <div class="row"><input id="joincode" type="text" maxlength="5" placeholder="CODE" style="width:110px;text-transform:uppercase"><div class="btn" onclick="startWorld('join', $('joincode').value)">Beitreten</div></div>
      <div id="menuerr" class="err"></div></div>` : ''}`);
}
function delChar() {
  const c = SAVE.chars[UI.sel]; if (!c) return;
  if (!confirm(`${c.name} (Stufe ${c.lvl}) wirklich für immer löschen?`)) return;
  SAVE.chars.splice(UI.sel, 1); UI.sel = 0; saveGame(); showSelect();
}
function showCreate() {
  UI.screen = 'create';
  const C = UI.create || (UI.create = { cls: 'krieger', gen: 'm', skin: 0, hair: 0, name: '' });
  setPreview(C);
  const sw = (arr, key) => arr.map((c, i) => `<span class="swatch ${C[key] === i ? 'sel' : ''}" style="background:${hex(c)}" onclick="UI.create.${key}=${i};showCreate()"></span>`).join('');
  menu(`<div class="panel" style="position:absolute;left:30px;top:50%;transform:translateY(-50%);width:400px">
    <h2 style="color:#ffd84a;margin-top:0">Neuer Held</h2>
    <div class="row">${Object.entries(CLASSES).map(([k, c]) => `<div class="btn ${C.cls === k ? 'sel' : ''}" style="color:${c.color}" onclick="UI.create.cls='${k}';sfx('click');showCreate()">${c.name}</div>`).join('')}</div>
    <p style="line-height:1.4"><b style="color:${CLASSES[C.cls].color}">${CLASSES[C.cls].name}</b> – ${CLASSES[C.cls].role}<br><span class="dim">${CLASSES[C.cls].desc}</span></p>
    <div class="row"><div class="btn ${C.gen === 'm' ? 'sel' : ''}" onclick="UI.create.gen='m';showCreate()">Männlich</div><div class="btn ${C.gen === 'w' ? 'sel' : ''}" onclick="UI.create.gen='w';showCreate()">Weiblich</div></div>
    <p>Haut<br>${sw(SKIN, 'skin')}</p><p>Haare<br>${sw(HAIR, 'hair')}</p>
    <p>Name<br><input id="cname" type="text" maxlength="14" value="${esc(C.name)}" oninput="UI.create.name=this.value"></p>
    <div id="menuerr" class="err"></div>
    <div class="btn big" style="min-width:0" onclick="createChar()">Erstellen</div><div class="btn" onclick="showSelect()">Zurück</div></div>`);
}
function createChar() {
  const C = UI.create, name = (C.name || '').trim();
  if (name.length < 2) { $('menuerr').textContent = 'Der Name braucht mindestens 2 Zeichen.'; return; }
  if (!/^[A-Za-zÄÖÜäöüß0-9 -]+$/.test(name)) { $('menuerr').textContent = 'Nur Buchstaben, Zahlen und Leerzeichen.'; return; }
  newChar(name, C.cls, C.gen, C.skin, C.hair); UI.create = null; UI.sel = SAVE.chars.length - 1; sfx('quest'); showSelect();
}
// Vorschau-Figur im Menü
function setPreview(c) {
  if (!c) { UI.preview = null; return; }
  const p = { cls: c.cls, gen: c.gen, skin: c.skin, hair: c.hair, glow: c.gear && c.gear.Waffe && c.gear.Waffe.rar >= 3 ? c.gear.Waffe.rar : 0 };
  UI.preview = { c: p, look: heroLookOf(p), t: UI.preview ? UI.preview.t : 0 };
}

// ---------- Aktionsleiste ----------
function buildActionBar() {
  const cls = CLASSES[CHAR.cls]; let html = '';
  cls.skills.forEach((id, i) => { const sk = SKILLS[id]; html += `<div class="slot" id="sl${i}" data-tipk="skill:${i}" onclick="useSkill(${i})"><img src="${iconURL(sk.icon, sk.col)}"><span class="k">${i + 1}</span><div class="cd"></div><div class="cdt"></div></div>`; });
  html += `<div class="slot sep" id="slp1" data-tipk="pot:trank_hp" onclick="usePotion('trank_hp')"><img src="${iconURL('potion', '#ff4a4a', '#1a1028')}"><span class="k">7</span><span class="n"></span><div class="cd"></div><div class="cdt"></div></div>`;
  if (cls.res === 'mana') html += `<div class="slot" id="slp2" data-tipk="pot:trank_mp" onclick="usePotion('trank_mp')"><img src="${iconURL('potion', '#4a7aff', '#1a1028')}"><span class="k">8</span><span class="n"></span><div class="cd"></div><div class="cdt"></div></div>`;
  html += `<div class="slot sep" id="slm" data-tip="Reittier (X)" onclick="toggleMount()"><img src="${iconURL('horse', '#c8a070')}"><span class="k">X</span></div>`;
  html += `<div class="slot" id="slh" data-tip="Ruhestein (H): bringt dich nach Eichenhain zurück" onclick="hearth()"><img src="${iconURL('home', '#7ad8ff')}"><span class="k">H</span><div class="cd"></div><div class="cdt"></div></div>`;
  $('actionbar').innerHTML = html;
}
function updateActionBar() {
  const me = myHost(); if (!me) return;
  const cls = CLASSES[CHAR.cls], t = targetObj();
  cls.skills.forEach((id, i) => {
    const el = $('sl' + i); if (!el) return; const sk = SKILLS[id];
    const locked = CHAR.lvl < SKILL_LEVELS[i];
    const cost = cls.res === 'mana' ? Math.round(sk.cost / 100 * me.maxRes) : sk.cost;
    const cd = Math.max(ME.cds[id] || 0, ME.gcd), max = (ME.cds[id] || 0) > ME.gcd ? sk.cd : GCD;
    el.classList.toggle('locked', locked); el.classList.toggle('nores', !locked && me.res < cost);
    el.classList.toggle('far', !locked && sk.target === 'enemy' && !!t && !!t.type && !t.dead && Math.hypot(t.x - ME.x, t.z - ME.z) > sk.range + 1);
    el.children[2].style.height = (cd > 0 ? cd / max * 100 : 0) + '%';
    el.children[3].textContent = (ME.cds[id] || 0) > 1.5 ? Math.ceil(ME.cds[id]) : '';
  });
  for (const [sid, kind] of [['slp1', 'trank_hp'], ['slp2', 'trank_mp']]) {
    const el = $(sid); if (!el) continue;
    const n = CHAR.bag.reduce((a, b) => a + (b && b.potion === kind ? b.n : 0), 0);
    el.querySelector('.n').textContent = n; el.classList.toggle('locked', !n);
    el.querySelector('.cd').style.height = ME.potCd / POTION_CD * 100 + '%'; el.querySelector('.cdt').textContent = ME.potCd > 0 ? Math.ceil(ME.potCd) : '';
  }
  const hs = $('slh'); if (hs) { hs.querySelector('.cd').style.height = ME.hearthCd / HEARTH_CD * 100 + '%'; hs.querySelector('.cdt').textContent = ME.hearthCd > 0 ? Math.ceil(ME.hearthCd / 60) + 'm' : ''; }
  const ms = $('slm'); if (ms) ms.classList.toggle('locked', !CHAR.mount);
}

// ---------- Einheiten-Rahmen ----------
function unitFrame(o, isPlayer, sel) {
  const cls = isPlayer ? CLASSES[o.cls] : null;
  const col = isPlayer ? cls.color : '#8a2a2a';
  const name = isPlayer ? o.name : ENEMY_TYPES[o.type].name;
  const lvlCol = isPlayer ? '#e8b23a' : conColor(o.lvl);
  let bars = `<div class="bar"><div style="width:${Math.max(0, o.hp / (o.maxHp || o.max) * 100)}%;background:${o.dead ? '#555' : '#3ec04a'}"></div><span>${o.dead ? 'Tot' : `${Math.round(o.hp)} / ${o.maxHp || o.max}`}</span></div>`;
  if (isPlayer) { const R2 = RES[cls.res]; bars += `<div class="bar" style="height:9px"><div style="width:${o.res / o.maxRes * 100}%;background:${R2.color}"></div><span style="line-height:8px;font-size:9px">${Math.round(o.res)}</span></div>`; }
  if (isPlayer && o.shield) bars = bars.replace('</div><span>', `</div><div style="position:absolute;right:0;top:0;height:100%;width:${Math.min(100, o.shield / o.maxHp * 100)}%;background:rgba(248,240,192,.6)"></div><span>`);
  const tag = !isPlayer && (o.boss || o.rare) ? ' <span style="color:#e8b23a">★ Boss</span>' : !isPlayer && o.elite ? ' <span style="color:#e8b23a">★ Elite</span>' : '';
  return `<div class="uf"><div class="portrait" style="background:${col}">${isPlayer ? cls.name[0] : ENEMY_TYPES[o.type].name[0]}<i style="color:${lvlCol}">${o.lvl}</i></div><div class="ufbars"><div class="ufname">${esc(name)}${tag}</div>${bars}</div></div>`;
}
function normP(p) { if (!p || !p.cls || Array.isArray(p.buffs)) return p; return { ...p, buffs: Object.keys(p.buffs || {}), shield: p.buffs && p.buffs.shield ? p.buffs.shield.v : 0 }; }
function updateFrames() {
  const me = normP(myHost()); if (!me) return;
  $('pframe').innerHTML = unitFrame({ ...me, name: CHAR.name, cls: CHAR.cls, lvl: CHAR.lvl }, true);
  const t = normP(targetObj());
  $('tframe').hidden = !t;
  if (t) { $('tframe').innerHTML = unitFrame(t, !!t.cls); $('tframe').classList.toggle('elite', !t.cls && (t.elite || t.boss || t.rare)); }
  // Gruppe (alle anderen in der Welt)
  const others = [...VIEW().players.values()].filter(p => p.id !== NET.myId).map(normP);
  const party = $('party');
  if (party.children.length !== others.length) party.innerHTML = others.map(() => '<div class="frame"></div>').join('');
  others.forEach((p, i) => { const d = party.children[i]; d.innerHTML = unitFrame(p, true); d.onclick = () => setTarget('p:' + p.id); d.style.borderColor = ME.target === 'p:' + p.id ? '#e8b23a' : ''; });
  party.style.top = (98 + ($('buffs').children.length ? 26 : 0)) + 'px';
  // Stärkungen
  const b = []; if (me.buffs) { if (me.buffs.includes('schildwall')) b.push(['S', '#8a8aa8', 'Schildwall']); if (me.buffs.includes('shield')) b.push(['M', '#f8f0c0', 'Machtschild']); if (me.buffs.includes('hot')) b.push(['E', '#7ae08a', 'Erneuerung']); }
  if (ME.mounted) b.push(['R', '#c8a070', 'Reittier']);
  $('buffs').innerHTML = b.map(x => `<div style="background:${x[1]};color:#000" data-tip="${x[2]}">${x[0]}</div>`).join('');
  // Erfahrung
  const need = xpNeed(CHAR.lvl);
  $('xpbar').firstChild.style.width = (CHAR.lvl >= MAX_LEVEL ? 100 : CHAR.xp / need * 100) + '%';
  $('xpbar').lastChild.textContent = CHAR.lvl >= MAX_LEVEL ? 'Höchststufe' : `EP ${CHAR.xp} / ${need}`;
  // Zauberleiste
  const c = ME.cast;
  $('castbar').hidden = !c;
  if (c) { $('castname').textContent = c.gather ? 'Sammeln…' : c.mount ? 'Reittier rufen…' : c.hearth ? 'Ruhestein…' : SKILLS[c.sk].name; $('castbar').querySelector('.bar div').style.width = c.t / c.max * 100 + '%'; }
  // Tod
  const dead = $('death');
  if (ME.dead && dead.hidden) { dead.hidden = false; dead.innerHTML = `<h2 style="color:#ff6060;margin:0 0 8px">Du bist gestorben</h2><p class="dim">Ein Priester kann dich wiederbeleben.</p><div class="btn" onclick="releaseSpirit()">Geist freilassen</div>`; }
  if (!ME.dead && !dead.hidden) dead.hidden = true;
}
function hitFlash() { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = .8; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); }
let SHAKE = 0;
function shake(v) { SHAKE = Math.max(SHAKE, v); }

// ---------- Minikarte ----------
function mapXY(x, z, cx, cz, scale, size) { return [size / 2 + (x - cx) / scale, size / 2 + (z - cz) / scale]; }
function drawMinimap() {
  const cv = $('minimap'), g = cv.getContext('2d'), S = 170;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const dk = ME.x > 1500 ? dungeonAt(ME.x) : null;
  const scale = dk ? .45 : .7;  // Weltpixel pro Kartenpixel
  if (dk) {
    const d = DUNGEONS[dk];
    for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) if (d.grid[z * d.w + x]) { const [px, pz] = mapXY(d.ox + x * CELL, d.oz + z * CELL, ME.x, ME.z, scale, S); g.fillStyle = '#5a4a6a'; g.fillRect(px, pz, CELL / scale + 1, CELL / scale + 1); }
  } else {
    const ms = WORLD.mapScale, src = S * scale / ms;
    const sx = (ME.x + WORLD_R + 20) / ms - src / 2, sz = (ME.z + WORLD_R + 20) / ms - src / 2;
    g.drawImage(WORLD.map, sx, sz, src, src, 0, 0, S, S);
    for (const q of QUESTS) if (CHAR.quests[q.id]) {
      const done = questComplete(q), tq = done ? NPCS.find(n => n.id === (q.talk ? q.talk.npc : q.giver)) : null;
      const [px, pz] = done ? mapXY(tq.x, tq.z, ME.x, ME.z, scale, S) : mapXY(q.area[0], q.area[1], ME.x, ME.z, scale, S);
      if (done) continue;
      g.strokeStyle = 'rgba(255,216,74,.8)'; g.lineWidth = 1.5; g.beginPath(); g.arc(px, pz, q.area[2] / scale, 0, 6.28); g.stroke();
      g.fillStyle = 'rgba(255,216,74,.12)'; g.fill();
    }
    for (const n of R.npcs) { const st = npcQuestState(n.def.id); if (!st || st === 'grey') continue; const [px, pz] = mapXY(n.def.x, n.def.z, ME.x, ME.z, scale, S); g.fillStyle = '#ffd84a'; g.font = 'bold 12px monospace'; g.fillText(st, px - 3, pz + 4); }
  }
  for (const e of VIEW().enemies.values()) { if (e.dead) continue; const [px, pz] = mapXY(e.x, e.z, ME.x, ME.z, scale, S); if (px < 0 || pz < 0 || px > S || pz > S) continue; g.fillStyle = e.boss || e.rare ? '#ff8a2a' : e.fight ? '#ff3030' : '#c84040'; g.fillRect(px - 1, pz - 1, e.boss || e.rare ? 4 : 2, e.boss || e.rare ? 4 : 2); }
  for (const p of VIEW().players.values()) { if (p.id === NET.myId) continue; const [px, pz] = mapXY(p.x, p.z, ME.x, ME.z, scale, S); g.fillStyle = '#5aff6a'; g.fillRect(px - 2, pz - 2, 4, 4); }
  // ich (Pfeil)
  g.save(); g.translate(S / 2, S / 2); g.rotate(-ME.rot + Math.PI);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 5); g.lineTo(0, 3); g.lineTo(-4, 5); g.closePath(); g.fill(); g.restore();
  $('zonename').textContent = ZONES[ME.zone] ? ZONES[ME.zone].name : '';
  $('coords').textContent = dk ? DUNGEONS[dk].name : `${Math.round(ME.x)}, ${Math.round(-ME.z)}`;
}

// ---------- Quest-Verfolgung ----------
function renderTracker() {
  const qs = QUESTS.filter(q => CHAR.quests[q.id]);
  $('tracker').hidden = !qs.length;
  $('tracker').innerHTML = qs.map(q => {
    const done = questComplete(q), pr = questProgress(q);
    return `<div class="q"><div class="qn">${esc(q.name)}${q.group ? ' (Gruppe)' : ''}</div>${done ? `<div class="ok">✔ Erledigt – zurück zu ${NPCS.find(n => n.id === (q.talk ? q.talk.npc : q.giver)).name}</div>` : pr.map(o => o.talk ? `<div>- ${o.text}</div>` : `<div>- ${o.text}: ${o.have}/${o.need}</div>`).join('')}</div>`;
  }).join('');
}

// ---------- Fenster ----------
const WIN_POS = { char: [20, 120], bag: [null, 130, 260], quests: [300, 90], map: ['c', 40], help: ['c', 80], menu: ['c', 120], npc: [420, 120], vendor: [20, 120], qd: [420, 120], options: ['c', 120] };
function openWin(key, html, center) {
  let w = UI.open[key];
  if (!w) {
    w = h('div', 'frame win'); w.id = 'win_' + key; $('windows').appendChild(w); UI.open[key] = w;
    const p = WIN_POS[key] || ['c', 100];
    if (p[0] === 'c' || center) { w.style.left = '50%'; w.style.transform = 'translateX(-50%)'; } else if (p[0] === null) w.style.right = p[2] + 'px'; else w.style.left = p[0] + 'px';
    w.style.top = p[1] + 'px';
  }
  w.innerHTML = html;
  return w;
}
function closeWin(key) { const w = UI.open[key]; if (w) { w.remove(); delete UI.open[key]; } if (key === 'npc') { UI.npc = null; closeWin('qd'); } if (key === 'vendor') UI.vendor = null; }
function closeAll() { let any = false; for (const k in UI.open) { closeWin(k); any = true; } return any; }
function toggleWin(key) {
  if (UI.open[key]) return closeWin(key);
  sfx('click');
  if (key === 'menu') return winMenu();
  if (key === 'options') return showOptions('game');
  renderWin(key);
}
function renderWin(key) {
  const title = (t) => `<h3>${t}<span class="x" onclick="closeWin('${key}')">✕</span></h3>`;
  if (key === 'char') {
    const s = calcStats(), cls = CLASSES[CHAR.cls];
    openWin('char', title(`${esc(CHAR.name)} – Stufe ${CHAR.lvl} ${cls.name}`) +
      SLOTS.map(sl => { const it = CHAR.gear[sl]; return `<div class="gearrow"><div class="cell" data-tipk="gear:${sl}" onclick="unequip('${sl}')" style="border-color:${it ? itemColor(it) : '#3a2a4a'}">${it ? `<img src="${itemIcon(it)}">` : `<span class="dim">${sl}</span>`}</div><div>${it ? `<span style="color:${itemColor(it)}">${esc(it.name)}</span><br><span class="dim">Stufe ${it.lvl}</span>` : '<span class="dim">leer</span>'}</div></div>`; }).join('') +
      `<hr style="border-color:#3a2a4a"><div>Leben: <b>${s.maxHp}</b> · ${RES[cls.res].name}: <b>${s.maxRes}</b><br>Macht: <b>${s.power}</b> (mehr Schaden und Heilung)<br>Ausdauer: <b>${s.aus}</b> · Rüstung: <b>${s.armor}</b><br>Gold: ${fmtGold(CHAR.gold)} · Besiegt: ${CHAR.kills}</div>`);
  }
  if (key === 'bag') {
    openWin('bag', title(`Taschen <span class="gold" style="font-size:13px">${Math.floor(CHAR.gold)} G</span>`) +
      `<div class="grid">${CHAR.bag.map((it, i) => `<div class="cell" data-tipk="bag:${i}" onclick="bagClick(${i})" oncontextmenu="bagClick(${i});return false" style="border-color:${it ? (it.potion ? '#fff' : itemColor(it)) : '#3a2a4a'}">${it ? `<img src="${itemIcon(it)}">${it.n > 1 ? `<span class="n">${it.n}</span>` : ''}` : ''}</div>`).join('')}</div>
      <p class="dim" style="font-size:11px;margin:6px 0 0">Klick: anlegen / benutzen${UI.vendor ? ' / <b style="color:#e8c060">verkaufen</b>' : ''}</p>
      ${Object.keys(CHAR.qitems).filter(k => CHAR.qitems[k] > 0).length ? `<p style="font-size:12px;margin:6px 0 0"><span class="dim">Questgegenstände:</span> ${Object.entries(CHAR.qitems).filter(e => e[1] > 0).map(e => `${e[0]} ×${e[1]}`).join(', ')}</p>` : ''}`);
  }
  if (key === 'quests') {
    const qs = QUESTS.filter(q => CHAR.quests[q.id]);
    openWin('quests', title(`Questlog (${qs.length}/12)`) + (qs.length ? qs.map(q => `<div style="margin-bottom:10px;max-width:380px"><b style="color:#ffd84a">${esc(q.name)}</b> <span class="dim">(Stufe ${q.lvl})</span><div class="qtext" style="margin:3px 0">${esc(q.text)}</div>${questProgress(q).map(o => o.talk ? `<div>- ${o.text}</div>` : `<div>- ${o.text}: ${o.have}/${o.need}</div>`).join('')}<span class="btn small" onclick="abandonQuest('${q.id}');renderWin('quests')">Abbrechen</span></div>`).join('') : '<p class="dim">Keine Quests. Suche NPCs mit einem gelben !</p>') + `<p class="dim">Erledigte Quests: ${CHAR.done.length} / ${QUESTS.length}</p>`);
  }
  if (key === 'map') { openWin('map', title('Weltkarte') + '<div id="bigmap"><canvas width="560" height="560"></canvas></div>').style.maxWidth = 'none'; drawBigMap(); }
  if (key === 'help') openWin('help', title('Steuerung') + helpHtml());
}
function drawBigMap() {
  const cv = document.querySelector('#bigmap canvas'); if (!cv) return;
  const g = cv.getContext('2d'), S = 560, sc = (WORLD_R + 20) * 2 / S;
  g.imageSmoothingEnabled = false; g.drawImage(WORLD.map, 0, 0, S, S);
  const P = (x, z) => [(x + WORLD_R + 20) / sc, (z + WORLD_R + 20) / sc];
  g.font = 'bold 14px monospace'; g.textAlign = 'center';
  const label = (t, x, z, c, f = 14) => { const [a, b] = P(x, z); g.font = `bold ${f}px monospace`; g.fillStyle = '#000'; g.fillText(t, a + 1, b + 1); g.fillStyle = c; g.fillText(t, a, b); };
  label('Eichental (1-6)', 0, -60, '#fff', 15); label('Nebelsumpf (6-11)', 0, -270, '#fff', 15); label('Glutberge (11-16)', 255, -110, '#fff', 15); label('Frostgipfel (15-20)', -250, -110, '#fff', 15); label('Sonnenküste', 0, 200, '#fff', 13);
  for (const k in CAMPS) { const c = CAMPS[k], [a, b] = P(c.x, c.z); g.fillStyle = '#e8b23a'; g.fillRect(a - 4, b - 4, 8, 8); label(c.name, c.x, c.z + 22, '#ffd84a', 12); }
  for (const k in DUNGEONS) { const d = DUNGEONS[k], [a, b] = P(d.door.x, d.door.z); g.fillStyle = '#c87aff'; g.beginPath(); g.arc(a, b, 6, 0, 6.28); g.fill(); label(d.name + ` (${d.lvl})`, d.door.x, d.door.z + 18, '#e0b0ff', 12); }
  for (const s of SPAWNS) if (ENEMY_TYPES[s.type].rare) { label('★ ' + ENEMY_TYPES[s.type].name, s.x, s.z - 8, '#ff8a3a', 11); }
  for (const q of QUESTS) if (CHAR.quests[q.id] && !questComplete(q)) { const [a, b] = P(q.area[0], q.area[1]); g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.beginPath(); g.arc(a, b, Math.max(5, q.area[2] / sc), 0, 6.28); g.stroke(); }
  for (const n of R.npcs) { const st = npcQuestState(n.def.id); if (st === '!' || st === '?') label(st, n.def.x, n.def.z, '#ffd84a', 16); }
  for (const p of VIEW().players.values()) { const x = p.id === NET.myId ? ME.x : p.x, z = p.id === NET.myId ? ME.z : p.z; if (x > 1500) continue; const [a, b] = P(x, z); g.fillStyle = p.id === NET.myId ? '#fff' : '#5aff6a'; g.fillRect(a - 3, b - 3, 6, 6); g.strokeStyle = '#000'; g.strokeRect(a - 3, b - 3, 6, 6); }
}
function winMenu() {
  openWin('menu', `<h3>Menü<span class="x" onclick="closeWin('menu')">✕</span></h3><div class="col">
    ${NET.mode === 'host' ? `<div>Welt-Code: <b style="color:#ffd84a;font-size:18px">${NET.code}</b><br><span class="dim">${W.players.size} / ${MAX_PLAYERS} Spieler</span></div>` : ''}
    <div class="btn" onclick="closeWin('menu')">Weiterspielen</div>
    <div class="btn" onclick="closeWin('menu');toggleWin('help')">Steuerung</div>
    <div class="btn" onclick="closeWin('menu');showOptions('game')">Einstellungen</div>
    <div class="btn" onclick="leaveWorld()">Welt verlassen</div></div>`);
}
function bagClick(i) {
  const it = CHAR.bag[i]; if (!it) return;
  if (UI.vendor) { const v = sellPrice(it) * (it.n || 1); CHAR.bag[i] = null; CHAR.gold += v; sfx('coin'); chatLine(`Verkauft: ${esc(it.name)} für ${v} G`, '#e8c060'); statsChanged(); return; }
  if (it.potion) { usePotion(it.potion); return; }
  if (it.slot) equipFromBag(i);
}

// ---------- NPC-Gespräche ----------
function openNpc(n) {
  UI.npc = n; closeWin('qd');
  const talk = QUESTS.filter(q => CHAR.quests[q.id] && q.talk && q.talk.npc === n.id);
  const ready = QUESTS.filter(q => CHAR.quests[q.id] && !q.talk && q.giver === n.id && questComplete(q));
  const avail = QUESTS.filter(q => q.giver === n.id && questAvailable(q));
  const active = QUESTS.filter(q => q.giver === n.id && CHAR.quests[q.id] && !q.talk && !questComplete(q));
  const greet = { brandt: 'Halt! Ach, ein Abenteurer. Eichenhain kann jede Hilfe gebrauchen.', tobin: 'Tränke, frisch gebraut! Und ich kaufe deinen Kram.', grete: 'Brauchst du bessere Ausrüstung? Ich schmiede dir was.', rolf: 'Ein gutes Pferd ist Gold wert. Na ja, genauer gesagt ' + MOUNT_PRICE + ' Gold.' }[n.id] || 'Sei gegrüßt, Reisender.';
  let html = `<h3>${esc(n.name)}<span class="x" onclick="closeWin('npc')">✕</span></h3><div class="qtext">${greet}</div>`;
  for (const q of [...talk, ...ready]) html += `<div class="qline" onclick="openQuest('${q.id}')"><b style="color:#ffd84a">?</b> ${esc(q.name)}</div>`;
  for (const q of avail) html += `<div class="qline" onclick="openQuest('${q.id}')"><b style="color:#ffd84a">!</b> ${esc(q.name)} <span class="dim">(Stufe ${q.lvl})</span></div>`;
  for (const q of active) html += `<div class="qline" onclick="openQuest('${q.id}')"><b class="dim">?</b> <span class="dim">${esc(q.name)}</span></div>`;
  if (n.vendor) html += `<div class="btn" onclick="openVendor()">Handeln</div>`;
  openWin('npc', html); sfx('click');
}
function openQuest(id) {
  const q = QBY[id], n = UI.npc, st = CHAR.quests[id];
  const isTalk = st && q.talk && q.talk.npc === n.id, ready = st && !q.talk && questComplete(q);
  const reward = q.item ? `<span style="color:${RARITY[q.rar ?? 2].color}">${RARITY[q.rar ?? 2].name}er Gegenstand (${q.item})</span><br>` : '';
  let html = `<h3>${esc(q.name)}<span class="x" onclick="closeWin('npc')">✕</span></h3><div class="qtext">${esc(isTalk || ready ? q.done : q.text)}</div>`;
  if (!isTalk && !ready && st) html += questProgress(q).map(o => o.talk ? `<div>- ${o.text}</div>` : `<div>- ${o.text}: ${o.have}/${o.need}</div>`).join('');
  if (!st && !isTalk) html += `<div><b>Ziele:</b><br>${q.kill ? `- ${q.kill.n}× ${ENEMY_TYPES[q.kill.type].name} töten<br>` : ''}${q.collect ? `- ${q.collect.n}× ${q.collect.item} ${q.collect.gather ? 'sammeln' : 'erbeuten'}<br>` : ''}${q.talk ? `- Sprich mit ${NPCS.find(x => x.id === q.talk.npc).name}<br>` : ''}</div>`;
  html += `<p><b>Belohnung:</b><br>${q.xp} EP · ${q.gold} G<br>${reward}</p>`;
  if (!st) html += `<div class="btn" onclick="acceptQuest(QBY['${id}']);openNpc(UI.npc)">Annehmen</div>`;
  if (isTalk || ready) html += `<div class="btn" onclick="completeQuest(QBY['${id}'], questReward(QBY['${id}']));openNpc(UI.npc)">Abschließen</div>`;
  html += `<div class="btn small" onclick="openNpc(UI.npc)">Zurück</div>`;
  openWin('npc', html);
}
function openVendor() {
  const n = UI.npc; if (!n) return;
  UI.vendor = n; let html = `<h3>${esc(n.name)} – Handel<span class="x" onclick="closeWin('vendor')">✕</span></h3><p class="dim" style="margin:0 0 6px">Gold: <span class="gold">${Math.floor(CHAR.gold)} G</span> · Klick auf Taschen = verkaufen</p>`;
  if (n.vendor === 'potions') SHOP_POTIONS.forEach(p => { html += `<div class="vendoritem" onclick="buyPotion('${p.id}')"><img src="${itemIcon({ potion: p.id })}" width="28"><div>${p.name}<br><span class="dim">${p.desc}</span></div><span class="gold" style="margin-left:auto">${p.price(CHAR.lvl)} G</span></div>`; });
  if (n.vendor === 'gear') { vendorGear(n).forEach((it, i) => { html += `<div class="vendoritem" data-tipk="vend:${i}" onclick="buyGear(${i})"><img src="${itemIcon(it)}" width="28"><div style="color:${itemColor(it)}">${esc(it.name)}<br><span class="dim">${it.slot} · Stufe ${it.lvl}</span></div><span class="gold" style="margin-left:auto">${gearPrice(it)} G</span></div>`; }); }
  if (n.vendor === 'mount') html += CHAR.mount ? '<p>Du hast schon ein Reittier. Taste X!</p>' : `<div class="vendoritem" onclick="buyMount()"><img src="${iconURL('horse', '#c8a070')}" width="28"><div>Braunes Pferd<br><span class="dim">Ab Stufe ${MOUNT_LEVEL}, +70% Tempo</span></div><span class="gold" style="margin-left:auto">${MOUNT_PRICE} G</span></div>`;
  html += `<div class="btn small" onclick="sellJunk()">Schrott verkaufen</div>`;
  openWin('vendor', html); if (!UI.open.bag) renderWin('bag'); else renderWin('bag');
}
UI.vgear = {};
function vendorGear(n) {
  const key = n.id + CHAR.lvl + CHAR.cls;
  if (!UI.vgear[key]) { const r = seeded(hashStr(key)), old = Math.random; Math.random = r; UI.vgear[key] = [0, 1, 2, 3, 4].map(i => makeItem(CHAR.cls, SLOTS[(i * 2 + CHAR.lvl) % SLOTS.length], CHAR.lvl, i === 0 ? 1 : 2)); Math.random = old; }
  return UI.vgear[key];
}
function buyPotion(id) { const p = SHOP_POTIONS.find(p => p.id === id), price = p.price(CHAR.lvl); if (CHAR.gold < price) return err('Nicht genug Gold.'); if (addItem({ potion: id, name: p.name, n: 1 })) { CHAR.gold -= price; sfx('coin'); statsChanged(); openVendor(); } }
function buyGear(i) { const list = vendorGear(UI.vendor), it = list[i]; if (!it) return; const price = gearPrice(it); if (CHAR.gold < price) return err('Nicht genug Gold.'); if (addItem({ ...it, uid: Math.random().toString(36).slice(2) })) { CHAR.gold -= price; sfx('coin'); list.splice(i, 1); statsChanged(); openVendor(); } }
function buyMount() { if (CHAR.lvl < MOUNT_LEVEL) return err(`Erst ab Stufe ${MOUNT_LEVEL}.`); if (CHAR.gold < MOUNT_PRICE) return err('Nicht genug Gold.'); CHAR.gold -= MOUNT_PRICE; CHAR.mount = true; sfx('questDone'); toast('Du hast ein Reittier! Drücke X.', '#ffd84a', true); statsChanged(); openVendor(); }
function sellJunk() { let sum = 0; CHAR.bag.forEach((it, i) => { if (it && it.junk) { sum += sellPrice(it) * (it.n || 1); CHAR.bag[i] = null; } }); if (sum) { CHAR.gold += sum; sfx('coin'); chatLine(`Schrott verkauft für ${sum} G`, '#e8c060'); statsChanged(); openVendor(); } }

// ---------- Tooltips ----------
function resolveTip(k) {
  const [a, b] = k.split(':');
  if (a === 'bag') return itemTip(CHAR.bag[+b]);
  if (a === 'gear') return CHAR.gear[b] ? itemTip(CHAR.gear[b]) : `<span class="dim">${b}: leer</span>`;
  if (a === 'vend') return UI.vendor ? itemTip(vendorGear(UI.vendor)[+b]) : '';
  if (a === 'pot') return `<b>${b === 'trank_hp' ? 'Heiltrank (7)' : 'Manatrank (8)'}</b><br>${SHOP_POTIONS.find(p => p.id === b).desc}<br><span class="dim">Abklingzeit ${POTION_CD} s</span>`;
  if (a === 'skill') {
    const id = CLASSES[CHAR.cls].skills[+b], sk = SKILLS[id], res = RES[CLASSES[CHAR.cls].res];
    const s = calcStats(), val = sk.coef ? Math.round(baseDmg(CHAR.lvl, s.power) * sk.coef) : 0;
    return `<b style="color:#ffd84a">${sk.name}</b> <span class="dim">(Taste ${+b + 1})</span><br>${sk.desc}<br>${val ? `<span style="color:#7fe08a">${sk.kind.includes('heal') || sk.kind === 'hot' || sk.kind === 'shield' || sk.kind === 'groupHeal' ? 'Wert' : 'Schaden'}: ca. ${val}</span><br>` : ''}<span class="dim">${sk.cost ? `Kosten: ${sk.cost}${res.name === 'Mana' ? '% Mana' : ' ' + res.name}` : 'Keine Kosten'}${sk.cast ? ` · Zauberzeit ${sk.cast} s` : ' · Sofort'}${sk.cd ? ` · Abklingzeit ${sk.cd} s` : ''}${sk.range > 4 ? ` · Reichweite ${sk.range}` : ''}</span>${CHAR.lvl < SKILL_LEVELS[+b] ? `<br><span style="color:#ff5050">Ab Stufe ${SKILL_LEVELS[+b]}</span>` : ''}`;
  }
  return '';
}
function tipInit() {
  document.addEventListener('mousemove', e => {
    const el = e.target.closest && e.target.closest('[data-tip],[data-tipk]'), tip = $('tip');
    if (!el) { tip.hidden = true; return; }
    const html = el.dataset.tipk ? resolveTip(el.dataset.tipk) : esc(el.dataset.tip);
    if (!html) { tip.hidden = true; return; }
    tip.innerHTML = html; tip.hidden = false;
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 16) + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - hh - 8, e.clientY - hh - 10)) + 'px';
  });
}
// regelmäßig neu zeichnen, was sich geändert hat
function uiTick(dt) {
  updateFrames(); updateActionBar();
  UI.mmT -= dt; if (UI.mmT <= 0) { UI.mmT = .1; drawMinimap(); if (UI.open.map) drawBigMap(); }
  if (UI.dirty) { UI.dirty = false; renderTracker(); for (const k of ['char', 'bag', 'quests']) if (UI.open[k]) renderWin(k); }
  if (UI.npc && Math.hypot(UI.npc.x - ME.x, UI.npc.z - ME.z) > 9) { closeWin('npc'); closeWin('vendor'); }
}
