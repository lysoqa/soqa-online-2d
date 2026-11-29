// Meine Figur: Spielstand, Werte, Gegenstände, Quests, Fähigkeiten, Bewegung
let SAVE = null, CHAR = null;
const ME = { x: 0, y: 0, z: 0, rot: Math.PI, vy: 0, air: false, mv: 0, mounted: false, dead: false, target: '', cast: null, gcd: 0, cds: {}, potCd: 0, hearthCd: 0, tpCd: 0, dash: null, name: '', zone: '', lastZone: '' };
const GATHER_PICKED = new Map();

// ---------- Spielstand ----------
function loadSave() {
  try { SAVE = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { SAVE = null; }
  if (!SAVE || !Array.isArray(SAVE.chars)) SAVE = { chars: [], opts: { vol: .5, music: .35, zoom: 300 } };
  SAVE.opts = Object.assign({ vol: .5, music: .35, zoom: 300 }, SAVE.opts);
}
function saveGame() {
  if (CHAR) { CHAR.pos = ME.x > 1500 ? null : { x: +ME.x.toFixed(1), z: +ME.z.toFixed(1), rot: ME.rot }; const me = VIEW().players.get(NET.myId); if (me) CHAR.hpPct = me.dead ? .5 : me.hp / me.maxHp; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {}
}
function newChar(name, cls, gen, skin, hair) {
  const c = { id: Date.now().toString(36), name, cls, gen, skin, hair, lvl: 1, xp: 0, gold: 0, gear: {}, bag: new Array(BAG_SIZE).fill(null), quests: {}, done: [], qitems: {}, mount: false, kills: 0, deaths: 0, created: Date.now(), hpPct: 1 };
  c.gear.Waffe = makeItem(cls, 'Waffe', 1, 1); c.gear.Brust = makeItem(cls, 'Brust', 1, 1);
  c.bag[0] = { potion: 'trank_hp', name: 'Heiltrank', n: 3 };
  if (CLASSES[cls].res === 'mana') c.bag[1] = { potion: 'trank_mp', name: 'Manatrank', n: 2 };
  SAVE.chars.push(c); saveGame();
  return c;
}

// ---------- Werte ----------
function calcStats(c = CHAR) {
  const cls = CLASSES[c.cls]; let aus = 0, macht = 0, ruest = 0;
  for (const s of SLOTS) { const it = c.gear[s]; if (it && it.stats) { aus += it.stats.aus || 0; macht += it.stats.macht || 0; ruest += it.stats.ruest || 0; } }
  return { aus, macht, ruest, maxHp: Math.round(cls.hpBase + c.lvl * cls.hpLvl + aus * 8), maxRes: Math.round(RES[cls.res].max(c.lvl)), power: macht, armor: Math.round(ruest + c.lvl * 2 * cls.armorBonus) };
}
function CHAR_GLOW() { const w = CHAR && CHAR.gear.Waffe; return w && w.rar >= 3 ? w.rar : 0; }

// ---------- Gegenstände ----------
const ARMOR_VAL = { Platte: 3, Leder: 2, Stoff: 1.2 };
const SLOT_F = { Kopf: .8, Brust: 1.2, Hände: .6, Beine: 1, Füße: .7, Schmuck: 0, Waffe: 0 };
function makeItem(cls, slot, lvl, rar) {
  lvl = clamp(Math.round(lvl), 1, MAX_LEVEL + 2);
  const C = CLASSES[cls], mul = RARITY[rar].mul, st = {};
  if (slot === 'Waffe') { st.macht = Math.round((lvl * 1.5 + 3) * mul); if (rar >= 2) st.aus = Math.round(lvl * .5 * mul); }
  else if (slot === 'Schmuck') { st.macht = Math.round((lvl * .6 + 1) * mul); st.aus = Math.round((lvl * .6 + 1) * mul); }
  else { st.ruest = Math.round(ARMOR_VAL[C.armor] * SLOT_F[slot] * (lvl + 2) * mul * 1.2); st.aus = Math.round((lvl * .55 + 1) * mul); if (rar >= 2) st.macht = Math.round(lvl * .45 * mul); }
  let base;
  if (slot === 'Waffe') base = pick(ITEM_NAMES.Waffe[cls]); else if (slot === 'Schmuck') base = pick(ITEM_NAMES.Schmuck); else base = ITEM_NAMES[slot][C.armor];
  let name = base + ' ' + ITEM_PREFIX[Math.min(ITEM_PREFIX.length - 1, Math.floor(lvl / 4))];
  if (rar >= 2) name = base + ' ' + pick(ITEM_SUFFIX);
  if (rar === 4 && slot === 'Waffe') name = EPIC_NAMES[cls];
  return { uid: Math.random().toString(36).slice(2, 9), slot, name, rar, lvl, cls, stats: st };
}
function itemColor(it) { return RARITY[it.rar ?? 1].color; }
function itemTip(it) {
  if (!it) return '';
  if (it.potion) return `<b style="color:#fff">${it.name}</b><br>${SHOP_POTIONS.find(p => p.id === it.potion).desc}<br><span class="dim">Anzahl: ${it.n}</span>`;
  if (it.junk) return `<b style="color:${RARITY[0].color}">${it.name}</b><br><span class="dim">Schrott – beim Händler verkaufen</span><br>Wert: ${sellPrice(it) * (it.n || 1)} G`;
  const s = it.stats || {}, cur = CHAR.gear[it.slot];
  let html = `<b style="color:${itemColor(it)}">${esc(it.name)}</b><br><span class="dim">${it.slot} · Stufe ${it.lvl} · ${RARITY[it.rar].name}</span><br>`;
  const line = (k, label) => { if (!s[k]) return ''; const diff = cur && cur !== it ? s[k] - ((cur.stats || {})[k] || 0) : 0; return `+${s[k]} ${label}${diff ? ` <span style="color:${diff > 0 ? '#3ec04a' : '#ff5050'}">(${diff > 0 ? '+' : ''}${diff})</span>` : ''}<br>`; };
  html += line('ruest', 'Rüstung') + line('macht', 'Macht') + line('aus', 'Ausdauer');
  if (it.cls && it.cls !== CHAR.cls) html += `<span style="color:#ff5050">Nur für ${CLASSES[it.cls].name}</span><br>`;
  html += `<span class="dim">Verkaufswert: ${sellPrice(it)} G</span>`;
  return html;
}
function addItem(it) {
  if (it.potion || it.junk) { const ex = CHAR.bag.find(b => b && b.name === it.name && (b.potion || b.junk)); if (ex) { ex.n += it.n || 1; return true; } }
  const i = CHAR.bag.indexOf(null); if (i < 0) { toast('Deine Taschen sind voll.', '#ff7070'); return false; }
  if ((it.potion || it.junk) && !it.n) it.n = 1;
  CHAR.bag[i] = it; return true;
}
function equipFromBag(i) {
  const it = CHAR.bag[i]; if (!it || !it.slot) return;
  if (it.cls && it.cls !== CHAR.cls) { toast('Das kann deine Klasse nicht tragen.', '#ff7070'); return; }
  if (it.lvl > CHAR.lvl + 2) { toast(`Erst ab Stufe ${it.lvl - 2}.`, '#ff7070'); return; }
  CHAR.bag[i] = CHAR.gear[it.slot] || null; CHAR.gear[it.slot] = it; sfx('loot'); statsChanged();
}
function unequip(slot) { const it = CHAR.gear[slot]; if (!it) return; const i = CHAR.bag.indexOf(null); if (i < 0) { toast('Deine Taschen sind voll.', '#ff7070'); return; } CHAR.bag[i] = it; delete CHAR.gear[slot]; statsChanged(); }
function statsChanged() { UI.dirty = true; saveGame(); }

// ---------- Erfahrung und Gold ----------
function gainXp(n, why) {
  if (n <= 0 || CHAR.lvl >= MAX_LEVEL) return;
  CHAR.xp += n; floatText(ME.x, ME.y + 4, ME.z, `+${n} EP`, '#c8a0ff', 15);
  while (CHAR.lvl < MAX_LEVEL && CHAR.xp >= xpNeed(CHAR.lvl)) {
    CHAR.xp -= xpNeed(CHAR.lvl); CHAR.lvl++;
    sfx('level'); toast(`Stufe ${CHAR.lvl} erreicht!`, '#ffd84a', true);
    burst(ME.x, ME.y + 1, ME.z, 40, 0xffd84a, 5, .3, 1.2, 4); ringFx(ME.x, ME.z, 6, 0xffd84a, .8);
    const idx = SKILL_LEVELS.indexOf(CHAR.lvl);
    if (idx >= 0) { const sk = SKILLS[CLASSES[CHAR.cls].skills[idx]]; chatLine(`Neue Fähigkeit: ${sk.name} (Taste ${idx + 1})`, '#ffd84a'); }
    if (CHAR.lvl === MOUNT_LEVEL) chatLine('Du kannst jetzt beim Stallmeister Rolf in Eichenhain ein Reittier kaufen.', '#ffd84a');
    if (CHAR.lvl >= MAX_LEVEL) CHAR.xp = 0;
    const me = VIEW().players.get(NET.myId); if (me && NET.mode !== 'client') { me.hp = me.maxHp; }
  }
  statsChanged();
}
function gainGold(n) { if (n <= 0) return; CHAR.gold += n; sfx('coin'); chatLine(`Du erhältst ${n} Gold.`, '#e8c060'); }

// ---------- Quests ----------
const QBY = Object.fromEntries(QUESTS.map(q => [q.id, q]));
function questAvailable(q) { return !CHAR.done.includes(q.id) && !CHAR.quests[q.id] && CHAR.lvl >= q.lvl - 1 && (!q.after || CHAR.done.includes(q.after)); }
function questProgress(q) {
  const st = CHAR.quests[q.id]; if (!st) return null;
  const out = [];
  if (q.kill) out.push({ text: `${ENEMY_TYPES[q.kill.type].name} getötet`, have: Math.min(q.kill.n, st.kill || 0), need: q.kill.n });
  if (q.collect) out.push({ text: q.collect.item, have: Math.min(q.collect.n, CHAR.qitems[q.collect.item] || 0), need: q.collect.n });
  if (q.talk) out.push({ text: `Sprich mit ${NPCS.find(n => n.id === q.talk.npc).name}`, have: 0, need: 1, talk: true });
  return out;
}
function questComplete(q) { const p = questProgress(q); return p && p.every(o => o.talk || o.have >= o.need); }
function npcQuestState(npcId) {
  let st = null;
  for (const q of QUESTS) {
    if (CHAR.quests[q.id] && ((q.talk && q.talk.npc === npcId) || (!q.talk && q.giver === npcId && questComplete(q)))) return '?';
    if (q.giver === npcId && questAvailable(q)) st = '!';
    if (!st && q.giver === npcId && CHAR.quests[q.id] && !q.talk) st = 'grey';
  }
  return st;
}
function acceptQuest(q) {
  if (Object.keys(CHAR.quests).length >= 12) { toast('Dein Questlog ist voll.', '#ff7070'); return; }
  CHAR.quests[q.id] = { kill: 0 }; sfx('quest'); toast(`Quest angenommen: ${q.name}`, '#ffd84a');
  statsChanged();
}
function completeQuest(q, rewardItem) {
  delete CHAR.quests[q.id]; CHAR.done.push(q.id);
  if (q.collect && !q.collect.from && !q.collect.gather) {}
  if (q.collect) { CHAR.qitems[q.collect.item] = Math.max(0, (CHAR.qitems[q.collect.item] || 0) - q.collect.n); }
  sfx('questDone'); toast(`${q.name} abgeschlossen!`, '#ffd84a', true);
  gainGold(q.gold); if (rewardItem) { if (addItem(rewardItem)) chatLine(`Belohnung: <span style="color:${itemColor(rewardItem)}">[${esc(rewardItem.name)}]</span>`); }
  gainXp(CHAR.lvl >= MAX_LEVEL ? 0 : q.xp);
  statsChanged();
}
function abandonQuest(id) { delete CHAR.quests[id]; statsChanged(); }
function questReward(q) { return q.item ? makeItem(CHAR.cls, q.item, q.lvl + 1, q.rar ?? 2) : null; }
function gatherNeeded(item) { return QUESTS.some(q => CHAR.quests[q.id] && q.collect && q.collect.item === item && (CHAR.qitems[item] || 0) < q.collect.n); }

// ---------- Ereignisse vom Host ----------
function applyEvent(e) {
  const mine = id => id === 'p:' + NET.myId;
  switch (e.e) {
    case 'd': {
      const pos = entPos(e.to); if (!pos) break;
      if (mine(e.to)) { floatText(pos.x, pos.y + 1, pos.z, `-${e.v}`, '#ff4040', 20); sfx('hitMe'); if (e.ab) floatText(pos.x, pos.y + 1.6, pos.z, `(${e.ab} absorbiert)`, '#f8f0c0', 13); hitFlash(); }
      else if (e.by === NET.myId) { floatText(pos.x, pos.y + 1, pos.z, e.v + (e.c ? '!' : ''), e.c ? '#ffffff' : e.s === 'poison' ? '#7ae05a' : '#ffe066', e.c ? 28 : 20); if (!e.s || e.s === 'phys') sfx('hit'); burst(pos.x, pos.y, pos.z, e.c ? 8 : 4, e.s === 'phys' || !e.s ? 0xff3030 : PROJ_COL[e.s] || 0xffffff, 3, .2, .4, 1); }
      else if (e.to.startsWith('e:') && Math.hypot(pos.x - ME.x, pos.z - ME.z) < 30) floatText(pos.x, pos.y + 1, pos.z, e.v, '#c8b8a0', 13);
      break;
    }
    case 'h': { const pos = entPos(e.to); if (pos && (mine(e.to) || e.by === NET.myId)) { floatText(pos.x, pos.y + 1.2, pos.z, `+${e.v}`, '#5aff6a', 18); } break; }
    case 'kill': onKill(e); break;
    case 'die':
      if (e.id === NET.myId) { sfx('death'); CHAR.deaths++; }
      chatLine(`${esc(e.name)} ist gestorben.`, '#ff7070'); break;
    case 'rez': if (e.id === NET.myId) { toast(`${e.by} hat dich wiederbelebt.`, '#7fe08a', true); sfx('heal'); } break;
    case 'proj': spawnProj(e.k, e.from, e.to, e.t); break;
    case 'cast': {
      const sk = SKILLS[e.sk], en = R.ents.get('p:' + e.id);
      if (en && sk && (sk.range || 0) <= 4 && sk.kind !== 'buffSelf') en.swing = 1;
      if (e.id !== NET.myId) break;
      if (sk.kind === 'heal' || sk.kind === 'hot' || sk.kind === 'groupHeal') sfx('heal');
      if (sk.kind === 'dmg' && !sk.proj) sfx('swing');
      break;
    }
    case 'swing': { const en = R.ents.get('p:' + e.id); if (en) en.swing = 1; if (e.id === NET.myId) sfx('swing'); break; }
    case 'fx': fxEvent(e); break;
    case 'yell': { const en = VIEW().enemies.get(e.id); if (!en || Math.hypot(en.x - ME.x, en.z - ME.z) < 70) { toast(e.text, '#ff8a3a', true); chatLine(esc(e.text), '#ff8a3a'); } break; }
    case 'chat': chatLine(`<b>[${esc(e.name)}]</b> ${esc(e.text)}`, '#ffffff'); break;
    case 'join': if (e.id !== NET.myId) chatLine(`${esc(e.name)} hat die Welt betreten.`, '#ffd84a'); break;
    case 'leave': chatLine(`${esc(e.name)} hat die Welt verlassen.`, '#ffd84a'); if (ME.target === 'p:' + e.id) ME.target = ''; break;
    case 'dreset': if (dungeonAt(ME.x)) break; break;
  }
}
function fxEvent(e) {
  const y = 0;
  if (e.k === 'ring') { ringFx(e.x, e.z, e.r, e.c ? parseInt(e.c.slice(1), 16) : 0x9ab0ff); burst(e.x, y + 1, e.z, 16, e.c ? parseInt(e.c.slice(1), 16) : 0xb8c8ff, 6, .25, .5, 1); sfx('boom'); }
  if (e.k === 'nova') { ringFx(e.x, e.z, e.r, 0x9ae8ff, .7); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.28; particle(e.x, y + .5, e.z, Math.cos(a) * 14, 1, Math.sin(a) * 14, .55, .35, 0xd8f8ff); } sfx('frost'); }
  if (e.k === 'boom') { ringFx(e.x, e.z, e.r, 0xff5a2a, .45); burst(e.x, y + .5, e.z, 30, 0xff7a2a, e.r * 1.3, .35, .7, 3); sfx('boom'); if (Math.hypot(ME.x - e.x, ME.z - e.z) < e.r + 8) shake(.4); }
  if (e.k === 'meteor') { R.meteors.push({ x: e.x, z: e.z, r: e.r, t: 0 }); sfx('fire'); }
  if (e.k === 'rain') { for (let i = 0; i < 30; i++) setTimeout(() => { const x = e.x + rnd(-e.r, e.r), z = e.z + rnd(-e.r, e.r); particle(x, y + 12, z, 0, -30, 0, .4, .25, 0x8a6a3a); }, i * 20); setTimeout(() => ringFx(e.x, e.z, e.r, 0xc8a03a, .4), 600); sfx('arrow'); }
  if (e.k === 'burst') { burst(e.x, y + 1.5, e.z, 24, 0xff8a1a, 4, .35, .5, 2); sfx('fire'); }
  if (e.k === 'heal') { const p = entPos('p:' + e.id) || { x: e.x, y, z: e.z }; for (let i = 0; i < 16; i++) particle(p.x + rnd(-.8, .8), p.y - 1 + rnd(0, 1), p.z + rnd(-.8, .8), 0, rnd(1.5, 3), 0, .9, .2, i % 2 ? 0x7aff8a : 0xffe880); }
  if (e.k === 'shield') { const p = entPos('p:' + e.id) || { x: e.x, y, z: e.z }; ringFx(p.x, p.z, 2.5, 0xf8f0c0, .5); burst(p.x, p.y, p.z, 14, 0xf8f0c0, 2, .2, .6, 1); sfx('holy'); }
  if (e.k === 'buff') { const p = entPos('p:' + e.id) || { x: e.x, y, z: e.z }; ringFx(p.x, p.z, 3, 0xb8c0d8, .5); sfx('holy'); }
  if (e.k === 'mana') { const p = entPos('p:' + e.id) || { x: e.x, y, z: e.z }; for (let i = 0; i < 12; i++) particle(p.x + rnd(-.8, .8), p.y - 1, p.z + rnd(-.8, .8), 0, 2.5, 0, .8, .2, 0x5a8aff); }
  if (e.k === 'taunt') { const p = { x: e.x, y: y + 3.5, z: e.z }; floatText(p.x, p.y, p.z, '!', '#ff3030', 30); }
}
function onKill(e) {
  const t = ENEMY_TYPES[e.type];
  const pos = { x: e.x, y: 0, z: e.z };
  burst(pos.x, pos.y + 1, pos.z, 12, t.c1, 3, .3, .8, 2);
  if (!e.credit.includes(NET.myId)) return;
  CHAR.kills++;
  // Erfahrung
  gainXp(mobXp(e.lvl, CHAR.lvl, e.elite) * (e.boss ? 3 : 1));
  // Quests
  for (const q of QUESTS) {
    const st = CHAR.quests[q.id]; if (!st) continue;
    if (q.kill && q.kill.type === e.type && (st.kill || 0) < q.kill.n) { st.kill = (st.kill || 0) + 1; questMsg(q, `${t.name}: ${st.kill}/${q.kill.n}`); }
    if (q.collect && q.collect.from === e.type && (CHAR.qitems[q.collect.item] || 0) < q.collect.n && Math.random() < q.collect.chance) { CHAR.qitems[q.collect.item] = (CHAR.qitems[q.collect.item] || 0) + 1; sfx('loot'); questMsg(q, `${q.collect.item}: ${CHAR.qitems[q.collect.item]}/${q.collect.n}`); }
  }
  // Beute (jeder bekommt seine eigene)
  if (e.add) return;
  let gold = Math.max(1, Math.round(e.lvl * LOOT.gold * rnd(.6, 1.4) * (e.elite ? 3 : 1) * (e.boss ? 4 : 1)));
  gainGold(gold);
  const loot = [];
  if (e.boss && e.dg) { loot.push(makeItem(CHAR.cls, pick(SLOTS), e.lvl + 1, e.type === 'hrimgar' ? 4 : 3)); if (Math.random() < .5) loot.push(makeItem(CHAR.cls, pick(SLOTS), e.lvl + 1, 3)); }
  else if (e.boss) loot.push(makeItem(CHAR.cls, pick(SLOTS), e.lvl, 3));
  else {
    if (Math.random() < (e.elite ? LOOT.eliteItem : LOOT.itemChance)) { const r = Math.random(); let rar = 1; if (r < LOOT.rar[3] * (e.elite ? 3 : 1)) rar = 3; else if (r < LOOT.rar[2] + LOOT.rar[3]) rar = 2; loot.push(makeItem(CHAR.cls, pick(SLOTS), e.lvl, rar)); }
    if (t.drop && Math.random() < LOOT.junkChance) loot.push({ junk: true, name: t.drop, lvl: e.lvl, n: 1, rar: 0 });
    if (Math.random() < .06) loot.push({ potion: CLASSES[CHAR.cls].res === 'mana' && Math.random() < .5 ? 'trank_mp' : 'trank_hp', name: '', n: 1 });
  }
  for (const it of loot) {
    if (it.potion) it.name = it.potion === 'trank_hp' ? 'Heiltrank' : 'Manatrank';
    if (addItem(it)) { chatLine(`Beute: <span style="color:${it.potion ? '#fff' : itemColor(it)}">[${esc(it.name)}]</span>`); if (it.rar >= 2) { sfx('loot'); floatText(pos.x, pos.y + 3, pos.z, it.name, itemColor(it), 15); } }
  }
  UI.dirty = true;
}
function questMsg(q, text) { toast(text, '#ffd84a'); if (questComplete(q)) { toast(`${q.name} – erledigt! Kehre zurück.`, '#7fe08a'); sfx('quest'); } UI.dirty = true; }

// ---------- Ziel ----------
function setTarget(id) {
  if (ME.target === id) return;
  ME.target = id || ''; UI.dirty = true;
  if (id && id.startsWith('e:')) sfx('click');
}
function targetObj() {
  const id = ME.target; if (!id) return null; const V = VIEW();
  if (id.startsWith('e:')) return V.enemies.get(+id.slice(2)) || null;
  if (id.startsWith('p:')) return V.players.get(id.slice(2)) || null;
  return null;
}
function tabTarget() {
  const V = VIEW(), fx = Math.sin(ME.rot + CAM.off), fz = Math.cos(ME.rot + CAM.off);
  const list = [...V.enemies.values()].filter(e => !e.dead && e.state !== 'reset' && Math.abs(e.x - ME.x) < 34 && Math.abs(e.z - ME.z) < 22)
    .map(e => { const dx = e.x - ME.x, dz = e.z - ME.z, d = Math.hypot(dx, dz); return { e, d: d - (dx * fx + dz * fz) / (d || 1) * 2 }; })
    .sort((a, b) => a.d - b.d).map(o => 'e:' + o.e.id);
  if (!list.length) return false;
  const i = list.indexOf(ME.target);
  setTarget(list[(i + 1) % list.length]); return true;
}

// ---------- Fähigkeiten ----------
function myHost() { return VIEW().players.get(NET.myId); }
function skillReady(i) {
  const id = CLASSES[CHAR.cls].skills[i], sk = SKILLS[id];
  return { id, sk, locked: CHAR.lvl < SKILL_LEVELS[i], cd: Math.max(ME.cds[id] || 0, sk.cd === undefined ? 0 : 0), gcd: ME.gcd };
}
function err(text) { toast(text, '#ff5050'); sfx('error'); }
function useSkill(i) {
  if (!CHAR || ME.dead) return;
  const id = CLASSES[CHAR.cls].skills[i], sk = SKILLS[id];
  if (CHAR.lvl < SKILL_LEVELS[i]) return err(`Ab Stufe ${SKILL_LEVELS[i]}.`);
  if (ME.cast) return;
  if ((ME.cds[id] || 0) > 0) return err('Noch nicht bereit.');
  if (ME.gcd > 0) return;
  const me = myHost(); if (!me) return;
  const cost = CLASSES[CHAR.cls].res === 'mana' ? Math.round(sk.cost / 100 * me.maxRes) : sk.cost;
  if (me.res < cost) return err(`Nicht genug ${RES[CLASSES[CHAR.cls].res].name}.`);
  let tgt = ME.target, t = targetObj();
  if (sk.target === 'enemy') {
    if (!t || !t.type || t.dead) { if (!tabTarget()) return err('Kein Ziel.'); tgt = ME.target; t = targetObj(); }
    const d = Math.hypot(t.x - ME.x, t.z - ME.z);
    if (d > sk.range + 1) return err('Zu weit entfernt.');
    if (sk.minRange && d < sk.minRange) return err('Zu nah dran.');
  }
  if (sk.target === 'friend') { if (!t || !t.cls || t.dead || Math.hypot(t.x - ME.x, t.z - ME.z) > sk.range) tgt = 'p:' + NET.myId; }
  if (sk.target === 'dead') { if (!t || !t.cls || !t.dead) return err('Wähle einen gefallenen Spieler.'); if (Math.hypot(t.x - ME.x, t.z - ME.z) > sk.range) return err('Zu weit entfernt.'); }
  if (ME.mounted) dismount();
  ME.gcd = GCD;
  if (sk.cast > 0) { ME.cast = { sk: id, t: 0, max: sk.cast, tgt, slot: i }; sfx('cast'); return; }
  doSkill(id, tgt);
}
function doSkill(id, tgt) {
  const sk = SKILLS[id], t = tgt && tgt.startsWith('e:') ? VIEW().enemies.get(+tgt.slice(2)) : null;
  if (sk.cd) ME.cds[id] = sk.cd;
  if (t) ME.rot = Math.atan2(t.x - ME.x, t.z - ME.z);
  if (sk.kind === 'charge' && t) { const d = Math.hypot(t.x - ME.x, t.z - ME.z); ME.dash = { sx: ME.x, sz: ME.z, tx: t.x - (t.x - ME.x) / d * 2.2, tz: t.z - (t.z - ME.z) / d * 2.2, t: 0, max: .25 }; }
  if (sk.kind === 'blink' || sk.kind === 'leap') {
    const dir = sk.dist > 0 ? 1 : -1, fx = Math.sin(ME.rot) * dir, fz = Math.cos(ME.rot) * dir;
    const o = { x: ME.x, z: ME.z };
    for (let s = 0; s < Math.abs(sk.dist); s += .5) { const nx = o.x + fx * .5, nz = o.z + fz * .5, before = { x: nx, z: nz }; collide(before, .5); if (!canWalk(before.x, before.z)) break; o.x = before.x; o.z = before.z; }
    if (sk.kind === 'blink') { burst(ME.x, ME.y + 1.5, ME.z, 20, 0xc89aff, 3, .25, .5, 1); ME.x = o.x; ME.z = o.z; burst(ME.x, ME.y + 1.5, ME.z, 20, 0xc89aff, 3, .25, .5, 1); sfx('arcane'); }
    else { ME.dash = { sx: ME.x, sz: ME.z, tx: o.x, tz: o.z, t: 0, max: .45 }; ME.vy = 8; ME.air = true; }
  }
  sendAction({ t: 'cast', sk: id, tgt });
  if (sk.target === 'enemy' && tgt) sendAction({ t: 'auto', tgt });
}
function finishCast() {
  const c = ME.cast; ME.cast = null;
  const sk = SKILLS[c.sk];
  if (sk.kind === 'hearth') return;
  if (sk.target === 'enemy') { const t = VIEW().enemies.get(+c.tgt.slice(2)); if (!t || t.dead) return err('Ziel verloren.'); if (Math.hypot(t.x - ME.x, t.z - ME.z) > sk.range + 3) return err('Zu weit entfernt.'); }
  doSkill(c.sk, c.tgt);
}
function interruptCast(why) { if (!ME.cast) return; if (ME.cast.gather) { ME.cast = null; return; } ME.cast = null; if (why) err(why); }
function usePotion(kind) {
  if (ME.dead) return;
  const i = CHAR.bag.findIndex(b => b && b.potion === kind);
  if (i < 0) return err(kind === 'trank_hp' ? 'Keine Heiltränke.' : 'Keine Manatränke.');
  if (ME.potCd > 0) return err('Trank noch nicht bereit.');
  ME.potCd = POTION_CD;
  CHAR.bag[i].n--; if (CHAR.bag[i].n <= 0) CHAR.bag[i] = null;
  sendAction({ t: 'cast', sk: kind }); sfx('heal'); UI.dirty = true;
}
function toggleMount() {
  if (ME.mounted) return dismount();
  if (!CHAR.mount) return err(CHAR.lvl < MOUNT_LEVEL ? `Reittiere gibt es ab Stufe ${MOUNT_LEVEL} beim Stallmeister.` : 'Kauf dir ein Reittier beim Stallmeister Rolf.');
  if (zoneAt(ME.x, ME.z) && ZONES[zoneAt(ME.x, ME.z)].dungeon) return err('Hier drin nicht.');
  if (ME.cast) return;
  const me = myHost(); if (me && me.combat) return;
  ME.cast = { sk: 'mount', t: 0, max: 1.2, mount: true };
}
function dismount() { ME.mounted = false; }
function hearth() {
  if (ME.dead || ME.cast) return;
  if (ME.hearthCd > 0) return err(`Ruhestein in ${Math.ceil(ME.hearthCd / 60)} Min. bereit.`);
  if (ME.mounted) dismount();
  ME.cast = { sk: 'hearth', t: 0, max: HEARTH_CAST, hearth: true };
}
function teleport(x, z, rot) { ME.x = x; ME.z = z; ME.y = 0; ME.vy = 0; if (rot !== undefined) ME.rot = rot; ME.tpCd = 2; ME.dash = null; CAM.off = 0; }
function graveyard() {
  const dk = dungeonAt(ME.x);
  if (dk && ME.x > 1500) { const d = DUNGEONS[dk].door; return { x: d.x * .96, z: d.z * .96 }; }
  let best = CAMPS.eichenhain, bd = 1e9;
  for (const k in CAMPS) { const c = CAMPS[k], d = Math.hypot(c.x - ME.x, c.z - ME.z); if (d < bd) { bd = d; best = c; } }
  return { x: best.x + 4, z: best.z + 4 };
}
function releaseSpirit() { const g = graveyard(); teleport(g.x, g.z); sendAction({ t: 'release' }); setTarget(''); }

// ---------- Interaktion ----------
function interact(id) {
  if (!id) return;
  if (id.startsWith('n:')) {
    const n = NPCS.find(n => n.id === id.slice(2));
    if (Math.hypot(n.x - ME.x, n.z - ME.z) > 7) return err('Zu weit entfernt.');
    // Gesprächs-Quests direkt abschließen
    openNpc(n); return;
  }
  if (id.startsWith('g:')) {
    const g = GATHER_NODES.find(g => g.id === +id.slice(2));
    if (!g || GATHER_PICKED.has(g.id)) return;
    if (!gatherNeeded(g.item)) return err('Das brauchst du gerade nicht.');
    if (Math.hypot(g.x - ME.x, g.z - ME.z) > 4.5) return err('Zu weit entfernt.');
    if (ME.mounted) dismount();
    ME.cast = { sk: 'gather', t: 0, max: 1.5, gather: g };
  }
}
function finishGather(g) {
  GATHER_PICKED.set(g.id, 45);
  CHAR.qitems[g.item] = (CHAR.qitems[g.item] || 0) + 1;
  sfx('loot'); burst(g.x, 1, g.z, 12, 0xffe880, 2, .2, .6, 2);
  const q = QUESTS.find(q => CHAR.quests[q.id] && q.collect && q.collect.item === g.item);
  if (q) questMsg(q, `${g.item}: ${CHAR.qitems[g.item]}/${q.collect.n}`);
  statsChanged();
}

// ---------- Bewegung meiner Figur (jedes Bild) ----------
function updateMe(dt) {
  const me = myHost();
  const wasDead = ME.dead;
  ME.dead = !!(me && me.dead);
  if (ME.dead && !wasDead) { ME.cast = null; ME.mounted = false; UI.dirty = true; }
  if (!ME.dead && wasDead) UI.dirty = true;
  ME.gcd = Math.max(0, ME.gcd - dt); ME.potCd = Math.max(0, ME.potCd - dt); ME.hearthCd = Math.max(0, ME.hearthCd - dt); ME.tpCd = Math.max(0, ME.tpCd - dt);
  for (const k in ME.cds) ME.cds[k] = Math.max(0, ME.cds[k] - dt);
  for (const [id, t] of GATHER_PICKED) { if (t - dt <= 0) GATHER_PICKED.delete(id); else GATHER_PICKED.set(id, t - dt); }
  const k = c => (!typing() && KEYS[c]) ? 1 : 0;
  // 2D: WASD bewegt direkt in die Himmelsrichtungen (W = Norden/oben)
  let mx = 0, mz = 0;
  if (!ME.dead) {
    mx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    mz = k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp');
    if (mx || mz) ME.autorun = false;
    if (ME.autorun) { mx = Math.sin(ME.rot); mz = Math.cos(ME.rot); }
    if (MOUSE.walk) { mx = MOUSE.walk.x - ME.x; mz = MOUSE.walk.z - ME.z; if (Math.hypot(mx, mz) < .4) { MOUSE.walk = null; mx = mz = 0; } }
    if (mx || mz) ME.rot = Math.atan2(mx, mz);
    else { const t = targetObj(); if (t && t.type && !t.dead && (ME.cast || (myHost() || {}).combat || Math.hypot(t.x - ME.x, t.z - ME.z) < 6)) ME.rot = Math.atan2(t.x - ME.x, t.z - ME.z); }
  }
  const fwd = 1, side = 0;
  const ml = Math.hypot(mx, mz);
  ME.mv = 0;
  if (ME.dash) {
    const d = ME.dash; d.t += dt; const f = Math.min(1, d.t / d.max);
    ME.x = lerp(d.sx, d.tx, f); ME.z = lerp(d.sz, d.tz, f); if (Math.random() < .8) particle(ME.x, ME.y + .3, ME.z, rnd(-1, 1), 1, rnd(-1, 1), .4, .3, 0xc8b8a0);
    if (f >= 1) ME.dash = null; ME.mv = 2;
  } else if (ml > 0 && !ME.dead) {
    if (ME.cast && !ME.cast.mount) interruptCast(ME.cast.gather ? null : 'Unterbrochen.');
    if (ME.cast && ME.cast.mount) ME.cast = null;
    const speed = (ME.mounted ? MOUNT_SPEED : RUN_SPEED) * (fwd < 0 && !side ? .55 : 1);
    const nx = ME.x + mx / ml * speed * dt, nz = ME.z + mz / ml * speed * dt;
    if (canWalk(nx, nz)) { ME.x = nx; ME.z = nz; }
    else if (canWalk(nx, ME.z)) ME.x = nx;   // an der Küste entlang gleiten
    else if (canWalk(ME.x, nz)) ME.z = nz;
    else MOUSE.walk = null;
    ME.mv = ME.mounted ? 1.8 : 1;
  }
  const o = { x: ME.x, z: ME.z }; collide(o, .55); ME.x = o.x; ME.z = o.z;
  const ground = 0;
  if (!ME.dead && k('Space') && !ME.air) { ME.vy = 9; ME.air = true; if (ME.cast && !ME.cast.mount) interruptCast('Unterbrochen.'); }
  ME.vy -= 25 * dt; ME.y += ME.vy * dt;
  if (ME.y <= ground) { ME.y = ground; ME.vy = 0; ME.air = false; }
  if (ME.y < ground + .3 && ME.vy <= 0) ME.air = ME.y > ground + .05;
  // Zaubern
  if (ME.cast) {
    ME.cast.t += dt;
    if (ME.cast.t >= ME.cast.max) {
      const c = ME.cast;
      if (c.gather) { ME.cast = null; finishGather(c.gather); }
      else if (c.mount) { ME.cast = null; ME.mounted = true; sfx('click'); }
      else if (c.hearth) { ME.cast = null; ME.hearthCd = HEARTH_CD; teleport(CAMPS.eichenhain.x + 3, CAMPS.eichenhain.z + 5); sfx('holy'); toast('Willkommen zurück in Eichenhain.', '#ffd84a'); }
      else finishCast();
    }
  }
  // Portale
  if (ME.tpCd <= 0 && !ME.dead) for (const p of WORLD.portals) {
    if (Math.hypot(p.x - ME.x, p.z - ME.z) < 2.6) {
      const d = DUNGEONS[p.dungeon];
      if (p.kind === 'in') { if (CHAR.lvl < d.lvl - 4) { err(`${d.name}: empfohlen ab Stufe ${d.lvl - 2}.`); ME.tpCd = 3; break; } ME.mounted = false; teleport(d.start.x, d.start.z, 0); toast(d.name, '#c8a0ff', true); }
      else { const dx = d.door.x, dz = d.door.z, l = Math.hypot(dx, dz); teleport(dx - dx / l * 7, dz - dz / l * 7, Math.atan2(-dx, -dz)); }
      break;
    }
  }
  // Gebietswechsel
  const zone = zoneAt(ME.x, ME.z);
  if (zone !== ME.zone) { ME.zone = zone; const Z = ZONES[zone]; toast(`${Z.name}  (Stufe ${Z.lvl})`, '#ffffff', true); UI.dirty = true; }
}
function myState() {
  const s = calcStats();
  return { x: ME.x, y: ME.y, z: ME.z, rot: ME.rot, mv: ME.mv, mounted: ME.mounted, air: ME.air, cast: ME.cast && !ME.cast.gather ? ME.cast.sk : '', name: CHAR.name, cls: CHAR.cls, gen: CHAR.gen, skin: CHAR.skin, hair: CHAR.hair, glow: CHAR_GLOW(), lvl: CHAR.lvl, maxHp: s.maxHp, maxRes: s.maxRes, power: s.power, armor: s.armor, dg: ME.x > 1500 ? dungeonAt(ME.x) : null };
}
