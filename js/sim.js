// Host-Logik: der Host rechnet Gegner, Kampf, Schaden und Heilung für alle
const W = { players: new Map(), enemies: new Map(), tele: [], pend: [], events: [], time: 0, nextId: 1, spawns: [], dEmpty: {} };
const TYPE_LIST = Object.keys(ENEMY_TYPES);

function simInit() {
  W.spawns = spawnList();
  for (const s of W.spawns) spawnEnemy(s);
  for (const k in DUNGEONS) W.dEmpty[k] = 0;
}
function spawnEnemy(s, extra) {
  const t = ENEMY_TYPES[s.type];
  const e = {
    id: W.nextId++, type: s.type, lvl: s.lvl, x: s.x, z: s.z, y: ENEMY_TYPES[s.type].fly || 0, rot: Math.random() * 6, sx: s.x, sz: s.z,
    elite: !!s.elite, boss: !!s.boss, rare: !!t.rare, dungeon: s.dungeon || null, pack: s.pack || null, spawn: s,
    state: 'idle', threat: new Map(), tgt: '', atkT: 1, slowT: 0, rootT: 0, stunT: 0, dots: [], deadT: 0, dead: false,
    wanderT: Math.random() * 4, gx: s.x, gz: s.z, abT: {}, addsDone: [], enraged: false, atkSeq: 0, mv: 0, castT: 0, fight: false, isAdd: false,
  };
  setEnemyHp(e, 1);
  if (extra) Object.assign(e, extra);
  W.enemies.set(e.id, e);
  return e;
}
function setEnemyHp(e, n) {
  const t = ENEMY_TYPES[e.type];
  let hp = mobHp(e.lvl) * (t.hpMul || 1);
  if (e.boss) hp *= BOSS_HP.base + BOSS_HP.perPlayer * n;
  else if (e.elite || e.rare) hp *= (e.elite ? ELITE.hp : 1) * (1 + GROUP_SCALE.hp * (n - 1));
  e.max = Math.round(hp); e.hp = e.max; e.groupN = n;
}
const ev = o => { W.events.push(o); };
const alivePlayers = () => [...W.players.values()].filter(p => !p.dead);
function playersNear(x, z, r) { const out = []; for (const p of W.players.values()) if (!p.dead && Math.hypot(p.x - x, p.z - z) < r) out.push(p); return out; }

// ---------- Spieler ----------
function hostAddPlayer(id, info) {
  const p = { id, x: 0, y: 0, z: 0, rot: 0, mv: 0, hp: 1, maxHp: 1, res: 0, maxRes: 100, dead: false, buffs: {}, auto: '', autoT: 0, combatT: 99, cast: '', swing: 0 };
  W.players.set(id, p);
  hostPlayerState(id, info, true);
  ev({ e: 'join', id, name: p.name });
  return p;
}
function hostRemovePlayer(id) {
  const p = W.players.get(id); if (!p) return;
  W.players.delete(id);
  for (const e of W.enemies.values()) e.threat.delete(id);
  ev({ e: 'leave', id, name: p.name });
}
function hostPlayerState(id, s, first) {
  const p = W.players.get(id); if (!p) return;
  for (const k of ['x', 'y', 'z', 'rot', 'mv', 'mounted', 'air', 'cast', 'name', 'cls', 'gen', 'skin', 'hair', 'glow', 'lvl', 'power', 'armor', 'dg']) if (s[k] !== undefined) p[k] = s[k];
  if (s.maxHp && s.maxHp !== p.maxHp) { const f = first ? (s.hpPct ?? 1) : p.hp / p.maxHp; p.maxHp = s.maxHp; p.hp = Math.max(1, Math.round(p.maxHp * f)); }
  if (s.maxRes && s.maxRes !== p.maxRes) { p.maxRes = s.maxRes; if (first) p.res = CLASSES[p.cls].res === 'wut' ? 0 : p.maxRes; }
  if (first && s.dead) { p.dead = true; p.hp = 0; }
}
function hurtPlayer(p, amount, e) {
  if (p.dead || amount <= 0) return;
  const t = e ? ENEMY_TYPES[e.type] : null;
  let dmg = amount;
  const armorLvl = e ? e.lvl : p.lvl;
  dmg *= 1 - p.armor / (p.armor + 40 + 14 * armorLvl);
  if (p.buffs.schildwall > 0) dmg *= .5;
  dmg = Math.max(1, Math.round(dmg));
  let absorbed = 0;
  if (p.buffs.shield && p.buffs.shield.v > 0) { absorbed = Math.min(p.buffs.shield.v, dmg); p.buffs.shield.v -= absorbed; dmg -= absorbed; if (p.buffs.shield.v <= 0) delete p.buffs.shield; }
  p.hp -= dmg; p.combatT = 0;
  if (CLASSES[p.cls].res === 'wut') p.res = Math.min(p.maxRes, p.res + 4 + dmg / p.maxHp * 60);
  ev({ e: 'd', to: 'p:' + p.id, v: dmg, ab: absorbed || undefined });
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.auto = ''; p.buffs = {};
    for (const en of W.enemies.values()) en.threat.delete(p.id);
    ev({ e: 'die', id: p.id, name: p.name });
  }
}
function healPlayer(src, p, amount, kind = 'h') {
  if (!p || p.dead) return;
  const v = Math.round(amount), real = Math.min(v, p.maxHp - p.hp);
  p.hp = Math.min(p.maxHp, p.hp + v);
  ev({ e: 'h', to: 'p:' + p.id, v, by: src ? src.id : '' });
  if (src && real > 0) {  // Heilen erzeugt Bedrohung bei Gegnern, die mit dem Geheilten kämpfen
    for (const e of W.enemies.values()) if (e.fight && e.threat.has(p.id)) { e.threat.set(src.id, (e.threat.get(src.id) || 0) + real * .5); src.combatT = 0; }
  }
}
const pDmg = (p, coef) => { const b = baseDmg(p.lvl, p.power) * coef * rnd(.92, 1.08); const crit = Math.random() < .1; return [Math.round(b * (crit ? 1.6 : 1)), crit]; };

// ---------- Schaden an Gegnern ----------
function hurtEnemy(p, e, amount, crit, school, threatMul = 1) {
  if (!e || e.dead) return;
  if (e.state === 'reset') return;
  aggro(e, p);
  e.hp -= amount;
  const isTank = CLASSES[p.cls].res === 'wut';
  e.threat.set(p.id, (e.threat.get(p.id) || 0) + amount * threatMul * (isTank ? 2.2 : 1));
  p.combatT = 0;
  ev({ e: 'd', to: 'e:' + e.id, v: amount, c: crit ? 1 : undefined, s: school, by: p.id });
  if (e.hp <= 0) killEnemy(e);
}
function aggro(e, p) {
  if (e.dead || e.state === 'reset') return;
  if (!e.fight) {
    e.fight = true; e.state = 'fight'; e.atkT = Math.min(e.atkT, .8);
    if ((e.elite || e.boss || e.rare) && e.hp === e.max) setEnemyHp(e, Math.max(1, playersNear(e.x, e.z, 50).length));
    if (!e.threat.has(p.id)) e.threat.set(p.id, 1);
    // Rudel: Gegner aus derselben Gruppe kommen mit
    for (const o of W.enemies.values()) {
      if (o === e || o.dead || o.fight) continue;
      const near = Math.hypot(o.x - e.x, o.z - e.z);
      if ((e.pack && o.pack === e.pack) || (!e.dungeon && o.type === e.type && near < 5 && !o.rare)) aggro(o, p);
    }
  } else if (!e.threat.has(p.id)) e.threat.set(p.id, 1);
}
function killEnemy(e) {
  e.hp = 0; e.dead = true; e.fight = false; e.state = 'dead'; e.dots = [];
  const t = ENEMY_TYPES[e.type];
  e.deadT = e.dungeon ? 1e9 : (t.respawn || RESPAWN);
  const credit = new Set(e.threat.keys());
  for (const p of W.players.values()) if (Math.hypot(p.x - e.x, p.z - e.z) < 50) credit.add(p.id);
  ev({ e: 'kill', id: e.id, type: e.type, lvl: e.lvl, x: e.x, z: e.z, elite: e.elite || e.rare || undefined, boss: e.boss || e.rare || undefined, add: e.isAdd || undefined, credit: [...credit], dg: e.dungeon || undefined });
  e.threat.clear();
  if (e.isAdd) W.enemies.delete(e.id);
  if (e.boss) for (const o of W.enemies.values()) if (o.isAdd && o.owner === e.id) { W.enemies.delete(o.id); }
}

// ---------- Fähigkeiten ----------
function getTarget(id) {
  if (!id) return null;
  if (id.startsWith('e:')) return W.enemies.get(+id.slice(2)) || null;
  if (id.startsWith('p:')) return W.players.get(id.slice(2)) || null;
  return null;
}
function skillCost(p, sk) { return CLASSES[p.cls].res === 'mana' ? Math.round(sk.cost / 100 * p.maxRes) : sk.cost; }
function hostCast(pid, m) {
  const p = W.players.get(pid); if (!p) return;
  const sk = SKILLS[m.sk]; if (!sk) return;
  if (sk.kind === 'potion') {
    if (p.dead) return;
    if (sk.stat === 'hp') healPlayer(null, p, p.maxHp * sk.pct); else { p.res = Math.min(p.maxRes, p.res + p.maxRes * sk.pct); ev({ e: 'fx', k: 'mana', x: p.x, z: p.z, id: p.id }); }
    return;
  }
  if (sk.kind === 'rez') { const t = getTarget(m.tgt); if (p.dead || !t || !t.dead || t.id === undefined) return; }
  else if (p.dead) return;
  const cost = skillCost(p, sk || {});
  if (p.res < cost - .5) return;
  p.res -= cost;
  if (sk.gain) p.res = Math.min(p.maxRes, p.res + sk.gain);
  let t = getTarget(m.tgt);
  ev({ e: 'cast', id: p.id, sk: m.sk });
  const enemyT = t && t.type && !t.dead ? t : null;
  const inRange = (o, extra = 5) => o && Math.hypot(o.x - p.x, o.z - p.z) <= (sk.range || 4) + extra;
  const afterHit = (e) => {
    if (sk.slow) e.slowT = sk.slow; if (sk.root) e.rootT = sk.root; if (sk.stun) e.stunT = sk.stun;
  };
  const projHit = (e, coef, school, delayExtra = 0) => {
    const d = Math.hypot(e.x - p.x, e.z - p.z), delay = sk.proj ? d / 38 + delayExtra : delayExtra;
    if (sk.proj) ev({ e: 'proj', k: sk.proj, from: 'p:' + p.id, to: 'e:' + e.id, t: delay });
    const [v, c] = pDmg(p, coef);
    W.pend.push({ t: delay, f: () => { hurtEnemy(p, e, v, c, school); afterHit(e); } });
  };
  switch (sk.kind) {
    case 'dmg': if (enemyT && inRange(enemyT)) { projHit(enemyT, sk.coef, sk.proj || sk.icon); if (sk.fx) ev({ e: 'fx', k: sk.fx, x: enemyT.x, z: enemyT.z }); p.auto = 'e:' + enemyT.id; } break;
    case 'charge': if (enemyT && inRange(enemyT, 8)) { const [v, c] = pDmg(p, sk.coef); W.pend.push({ t: .25, f: () => { hurtEnemy(p, enemyT, v, c, 'phys'); afterHit(enemyT); } }); p.auto = 'e:' + enemyT.id; } break;
    case 'aoeSelf': {
      ev({ e: 'fx', k: sk.root ? 'nova' : 'ring', x: p.x, z: p.z, r: sk.r, c: sk.col });
      for (const e of W.enemies.values()) if (!e.dead && Math.hypot(e.x - p.x, e.z - p.z) < sk.r + 1) { const [v, c] = pDmg(p, sk.coef); hurtEnemy(p, e, v, c, 'phys'); afterHit(e); }
      break;
    }
    case 'aoeTarget': if (enemyT && inRange(enemyT)) {
      const cx = enemyT.x, cz = enemyT.z;
      ev({ e: 'fx', k: sk.fx, x: cx, z: cz, r: sk.r });
      W.pend.push({ t: .7, f: () => { for (const e of W.enemies.values()) if (!e.dead && Math.hypot(e.x - cx, e.z - cz) < sk.r + 1) { const [v, c] = pDmg(p, sk.coef); hurtEnemy(p, e, v, c, 'fire'); } } });
      p.auto = 'e:' + enemyT.id;
    } break;
    case 'multi': if (enemyT && inRange(enemyT)) {
      const list = [enemyT, ...[...W.enemies.values()].filter(e => e !== enemyT && !e.dead && e.state !== 'reset' && Math.hypot(e.x - enemyT.x, e.z - enemyT.z) < sk.r).sort((a, b) => Math.hypot(a.x - enemyT.x, a.z - enemyT.z) - Math.hypot(b.x - enemyT.x, b.z - enemyT.z)).slice(0, sk.n - 1)];
      list.forEach(e => projHit(e, sk.coef, 'arrow'));
    } break;
    case 'dot': if (enemyT && inRange(enemyT)) {
      const d = Math.hypot(enemyT.x - p.x, enemyT.z - p.z) / 38;
      ev({ e: 'proj', k: sk.proj, from: 'p:' + p.id, to: 'e:' + enemyT.id, t: d });
      const total = baseDmg(p.lvl, p.power) * sk.coef;
      W.pend.push({ t: d, f: () => { if (enemyT.dead) return; aggro(enemyT, p); enemyT.dots = enemyT.dots.filter(x => !(x.src === p.id && x.sk === m.sk)); enemyT.dots.push({ src: p.id, sk: m.sk, per: total / sk.dur * 2, t: sk.dur, acc: 0 }); } });
    } break;
    case 'taunt': if (enemyT && inRange(enemyT)) {
      aggro(enemyT, p); let top = 0; for (const v of enemyT.threat.values()) top = Math.max(top, v);
      enemyT.threat.set(p.id, top * 1.1 + 50); enemyT.taunt = { id: p.id, t: 3 };
      ev({ e: 'fx', k: 'taunt', x: enemyT.x, z: enemyT.z });
    } break;
    case 'buffSelf': p.buffs[sk.buff] = sk.dur; ev({ e: 'fx', k: 'buff', id: p.id, x: p.x, z: p.z }); break;
    case 'heal': { const f = t && t.cls && !t.dead && inRange(t) ? t : p; healPlayer(p, f, baseDmg(p.lvl, p.power) * sk.coef * (Math.random() < .1 ? 1.5 : 1)); ev({ e: 'fx', k: 'heal', id: f.id, x: f.x, z: f.z }); break; }
    case 'shield': { const f = t && t.cls && !t.dead && inRange(t) ? t : p; f.buffs.shield = { v: Math.round(baseDmg(p.lvl, p.power) * sk.coef), t: sk.dur }; ev({ e: 'fx', k: 'shield', id: f.id, x: f.x, z: f.z }); break; }
    case 'hot': { const f = t && t.cls && !t.dead && inRange(t) ? t : p; f.buffs.hot = { per: baseDmg(p.lvl, p.power) * sk.coef / sk.dur * 3, t: sk.dur, acc: 0, src: p.id }; ev({ e: 'fx', k: 'heal', id: f.id, x: f.x, z: f.z }); break; }
    case 'groupHeal': { ev({ e: 'fx', k: 'ring', x: p.x, z: p.z, r: 10, c: '#ffe880' }); for (const o of playersNear(p.x, p.z, sk.r)) healPlayer(p, o, baseDmg(p.lvl, p.power) * sk.coef); break; }
    case 'rez': if (t && t.dead && inRange(t)) { t.dead = false; t.hp = Math.round(t.maxHp * .5); t.res = CLASSES[t.cls].res === 'wut' ? 0 : t.maxRes * .5; ev({ e: 'rez', id: t.id, by: p.name }); ev({ e: 'fx', k: 'heal', id: t.id, x: t.x, z: t.z }); } break;
  }
}
function hostAuto(pid, tgt) { const p = W.players.get(pid); if (p) p.auto = tgt || ''; }
function hostRelease(pid) { const p = W.players.get(pid); if (p && p.dead) { p.dead = false; p.hp = Math.round(p.maxHp * .5); p.res = CLASSES[p.cls].res === 'wut' ? 0 : p.maxRes * .5; } }

// ---------- Der Host-Takt ----------
function hostStep(dt) {
  W.time += dt;
  // verzögerte Treffer (Geschosse)
  for (let i = W.pend.length - 1; i >= 0; i--) { const q = W.pend[i]; q.t -= dt; if (q.t <= 0) { W.pend.splice(i, 1); q.f(); } }
  // Spieler
  for (const p of W.players.values()) {
    p.combatT += dt;
    const cls = CLASSES[p.cls]; if (!cls) continue;
    for (const k in p.buffs) { const b = p.buffs[k]; if (typeof b === 'number') { p.buffs[k] -= dt; if (p.buffs[k] <= 0) delete p.buffs[k]; } else { b.t -= dt; if (b.t <= 0) delete p.buffs[k]; } }
    if (p.dead) continue;
    const hot = p.buffs.hot; if (hot) { hot.acc += dt; if (hot.acc >= 3) { hot.acc -= 3; healPlayer(W.players.get(hot.src), p, hot.per); } }
    const ooc = p.combatT > 5;
    if (ooc) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .03 * dt);
    if (cls.res === 'mana') p.res = Math.min(p.maxRes, p.res + p.maxRes * (ooc ? .05 : .012) * dt);
    if (cls.res === 'fokus') p.res = Math.min(p.maxRes, p.res + 12 * dt);
    if (cls.res === 'wut' && ooc) p.res = Math.max(0, p.res - 4 * dt);
    // automatischer Angriff
    p.autoT -= dt;
    const a = getTarget(p.auto);
    if (a && a.type && !a.dead && p.autoT <= 0 && !p.mounted && !p.cast) {
      if (Math.hypot(a.x - p.x, a.z - p.z) <= cls.auto.range + 1.2) {
        p.autoT = cls.auto.cd;
        const [v, c] = pDmg(p, cls.auto.coef);
        if (cls.auto.proj) { const d = Math.hypot(a.x - p.x, a.z - p.z) / 38; ev({ e: 'proj', k: cls.auto.proj, from: 'p:' + p.id, to: 'e:' + a.id, t: d }); W.pend.push({ t: d, f: () => hurtEnemy(p, a, v, c, cls.auto.proj) }); }
        else { hurtEnemy(p, a, v, c, 'phys'); ev({ e: 'swing', id: p.id }); }
        if (cls.auto.wut) p.res = Math.min(p.maxRes, p.res + cls.auto.wut);
      }
    } else if (a && a.dead) p.auto = '';
  }
  // Gegner
  const pl = [...W.players.values()];
  for (const e of W.enemies.values()) {
    if (e.dead) {
      e.deadT -= dt;
      if (e.deadT <= 0 && !e.dungeon) { respawnEnemy(e); }
      continue;
    }
    if (!e.fight && e.state !== 'reset') {
      let near = false; for (const p of pl) if (Math.abs(p.x - e.x) < 110 && Math.abs(p.z - e.z) < 110) { near = true; break; }
      if (!near) continue;
    }
    enemyStep(e, dt, pl);
  }
  // Bodenmarkierungen der Bosse
  for (let i = W.tele.length - 1; i >= 0; i--) {
    const t = W.tele[i]; t.t -= dt;
    if (t.t <= 0) {
      W.tele.splice(i, 1);
      ev({ e: 'fx', k: 'boom', x: t.x, z: t.z, r: t.r });
      const src = W.enemies.get(t.src);
      for (const p of playersNear(t.x, t.z, t.r + .4)) hurtPlayer(p, t.dmg, src);
    }
  }
  // Dungeons zurücksetzen, wenn niemand drin ist
  for (const k in DUNGEONS) {
    const d = DUNGEONS[k];
    const inside = pl.some(p => p.x >= d.ox - 20 && p.x < d.ox + d.w * CELL + 20);
    if (inside) { W.dEmpty[k] = 0; continue; }
    W.dEmpty[k] += dt;
    if (W.dEmpty[k] > DUNGEON_RESET) { W.dEmpty[k] = 0; resetDungeon(k); }
  }
}
function respawnEnemy(e) {
  const s = e.spawn;
  Object.assign(e, { dead: false, state: 'idle', fight: false, x: s.x, z: s.z, sx: s.x, sz: s.z, y: ENEMY_TYPES[s.type].fly || 0, dots: [], slowT: 0, rootT: 0, stunT: 0, abT: {}, addsDone: [], enraged: false, tgt: '', taunt: null });
  e.threat.clear(); setEnemyHp(e, 1);
}
function resetDungeon(k) {
  let changed = false;
  for (const e of [...W.enemies.values()]) if (e.dungeon === k) {
    if (e.isAdd) { W.enemies.delete(e.id); changed = true; continue; }
    if (e.dead || e.hp < e.max || e.fight) { respawnEnemy(e); changed = true; }
  }
  if (changed) ev({ e: 'dreset', dg: k });
}
function enemyTarget(e) {
  if (e.taunt && e.taunt.t > 0) { const p = W.players.get(e.taunt.id); if (p && !p.dead) return p; }
  let best = null, bv = -1;
  for (const [id, v] of e.threat) { const p = W.players.get(id); if (!p || p.dead) { e.threat.delete(id); continue; } if (v > bv) { bv = v; best = p; } }
  return best;
}
function enemyStep(e, dt, pl) {
  const t = ENEMY_TYPES[e.type];
  if (e.taunt) { e.taunt.t -= dt; if (e.taunt.t <= 0) e.taunt = null; }
  e.slowT -= dt; e.rootT -= dt; e.stunT -= dt;
  // Gift
  for (let i = e.dots.length - 1; i >= 0; i--) {
    const d = e.dots[i]; d.t -= dt; d.acc += dt;
    if (d.acc >= 2) { d.acc -= 2; const p = W.players.get(d.src); if (p) hurtEnemy(p, e, Math.round(d.per), false, 'poison'); if (e.dead) return; }
    if (d.t <= 0) e.dots.splice(i, 1);
  }
  let speed = t.speed * (e.slowT > 0 ? .5 : 1);
  if (e.rootT > 0 || e.stunT > 0 || e.castT > 0) speed = 0;
  e.castT -= dt;
  let tx = e.x, tz = e.z;
  if (e.state === 'idle') {
    for (const p of pl) {
      if (p.dead || (p.dg || null) !== (e.dungeon || null) && e.dungeon) continue;
      const range = clamp(AGGRO_RANGE + (e.lvl - p.lvl) * .8, 4, 15);
      if (Math.hypot(p.x - e.x, p.z - e.z) < range && Math.abs(p.y - e.y) < 8) { aggro(e, p); break; }
    }
    if (e.state === 'idle') {
      if (!e.dungeon && !e.rare) {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = rnd(3, 8); e.gx = e.sx + rnd(-7, 7); e.gz = e.sz + rnd(-7, 7); }
        tx = e.gx; tz = e.gz; speed *= .35;
      } else { tx = e.sx; tz = e.sz; speed *= .5; }
    }
  }
  if (e.state === 'fight') {
    const p = enemyTarget(e);
    const far = Math.hypot(e.x - e.sx, e.z - e.sz) > (e.boss ? 70 : LEASH);
    if (!p || far) { e.state = 'reset'; e.fight = false; e.threat.clear(); e.tgt = ''; e.dots = []; W.tele = W.tele.filter(x => x.src !== e.id); }
    else {
      e.tgt = p.id;
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      const reach = t.ranged ? t.ranged.range : 1.7 + (t.size || 1) * .9;
      if (d > reach * .9) { tx = p.x; tz = p.z; } else { speed = 0; e.rot = Math.atan2(p.x - e.x, p.z - e.z); }
      e.atkT -= dt;
      if (d <= reach + .6 && e.atkT <= 0 && e.stunT <= 0 && e.castT <= 0) {
        e.atkT = t.atkCd * rnd(.9, 1.1); e.atkSeq++;
        let dmg = mobDmg(e.lvl) * (t.dmgMul || 1) * (e.elite ? ELITE.dmg : 1) * (e.enraged ? 1.5 : 1) * rnd(.85, 1.15);
        if (e.elite || e.boss || e.rare) dmg *= 1 + GROUP_SCALE.dmg * ((e.groupN || 1) - 1);
        if (t.ranged) { const tt = d / 30; ev({ e: 'proj', k: t.ranged.proj, from: 'e:' + e.id, to: 'p:' + p.id, t: tt }); W.pend.push({ t: tt, f: () => hurtPlayer(p, dmg, e) }); }
        else hurtPlayer(p, dmg, e);
      }
      if (t.abil) bossAbilities(e, t, dt);
    }
  }
  if (e.state === 'reset') {
    tx = e.sx; tz = e.sz; speed = t.speed * 1.6;
    e.hp = Math.min(e.max, e.hp + e.max * dt * .5);
    if (Math.hypot(e.x - e.sx, e.z - e.sz) < 1.5) { e.state = 'idle'; e.hp = e.max; e.abT = {}; e.addsDone = []; e.enraged = false; if (e.boss || e.rare) for (const o of [...W.enemies.values()]) if (o.isAdd && o.owner === e.id) W.enemies.delete(o.id); }
  }
  // bewegen
  const dx = tx - e.x, dz = tz - e.z, dd = Math.hypot(dx, dz);
  e.mv = 0;
  if (dd > .3 && speed > 0) {
    const step = Math.min(dd, speed * dt);
    e.x += dx / dd * step; e.z += dz / dd * step; e.mv = speed / 7;
    e.rot = Math.atan2(dx, dz);
    if (e.fight) for (const o of W.enemies.values()) { // nicht stapeln
      if (o === e || o.dead || !o.fight) continue;
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), min = 1.2 * ((ENEMY_TYPES[o.type].size || 1) + (t.size || 1)) / 2;
      if (od < min && od > .01) { e.x += ox / od * (min - od) * .5; e.z += oz / od * (min - od) * .5; }
    }
    collide(e, .6 * (t.size || 1));
  }
  e.y = t.fly || 0;
}
function bossAbilities(e, t, dt) {
  const pct = e.hp / e.max;
  t.abil.forEach((a, i) => {
    if (a.k === 'adds') {
      a.at.forEach((th, j) => {
        const key = i + '_' + j;
        if (pct <= th && !e.addsDone.includes(key)) {
          e.addsDone.push(key);
          ev({ e: 'yell', id: e.id, text: `${t.name} ruft Verstärkung!` });
          for (let n = 0; n < a.n; n++) {
            const ang = Math.random() * 6.28, x = e.x + Math.cos(ang) * 6, z = e.z + Math.sin(ang) * 6;
            const add = spawnEnemy({ type: a.type, lvl: Math.max(1, e.lvl - 1), x, z, dungeon: e.dungeon, elite: !!e.dungeon }, { isAdd: true, owner: e.id });
            const tp = enemyTarget(e); if (tp) aggro(add, tp);
          }
        }
      });
      return;
    }
    if (a.k === 'enrage') { if (!e.enraged && pct <= a.at) { e.enraged = true; ev({ e: 'yell', id: e.id, text: `${t.name} gerät in Raserei!` }); } return; }
    e.abT[i] = (e.abT[i] ?? a.cd * .6) - dt;
    if (e.abT[i] > 0) return;
    e.abT[i] = a.cd;
    const dmg = mobDmg(e.lvl) * (t.dmgMul || 1) * a.coef * (e.elite ? ELITE.dmg : 1);
    if (a.k === 'circles') {
      const targets = [...e.threat.keys()].map(id => W.players.get(id)).filter(p => p && !p.dead).sort(() => Math.random() - .5).slice(0, a.n);
      targets.forEach(p => W.tele.push({ id: W.nextId++, x: p.x, z: p.z, r: a.r, t: a.delay, max: a.delay, dmg, src: e.id }));
    }
    if (a.k === 'nova') {
      W.tele.push({ id: W.nextId++, x: e.x, z: e.z, r: a.r, t: a.delay, max: a.delay, dmg, src: e.id });
      e.castT = a.delay;
      ev({ e: 'yell', id: e.id, text: `${t.name} sammelt Kraft – geht weg!` });
    }
  });
}

// ---------- Zustand packen (für die Mitspieler) ----------
function packPlayer(p) {
  return { id: p.id, name: p.name, cls: p.cls, gen: p.gen, skin: p.skin, hair: p.hair, glow: p.glow, lvl: p.lvl, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), rot: +p.rot.toFixed(2), mv: p.mv, mounted: p.mounted, air: p.air, cast: p.cast,
    hp: Math.round(p.hp), maxHp: p.maxHp, res: Math.round(p.res), maxRes: p.maxRes, dead: p.dead, buffs: Object.keys(p.buffs), shield: p.buffs.shield ? Math.round(p.buffs.shield.v) : 0, auto: p.auto, dg: p.dg };
}
function packEnemy(e) {
  const f = (e.elite ? 1 : 0) | (e.boss ? 2 : 0) | (e.rare ? 4 : 0) | (e.dead ? 8 : 0) | (e.fight ? 16 : 0) | (e.state === 'reset' ? 32 : 0) | (e.slowT > 0 ? 64 : 0) | (e.rootT > 0 || e.stunT > 0 ? 128 : 0) | (e.enraged ? 256 : 0) | (e.castT > 0 ? 512 : 0);
  return [e.id, TYPE_LIST.indexOf(e.type), e.lvl, Math.round(e.x * 10), Math.round(e.y * 10), Math.round(e.z * 10), Math.round(e.rot * 100), Math.round(e.hp), e.max, f, e.tgt, e.atkSeq, Math.round(e.mv * 10)];
}
function packSnapshot(forId) {
  const me = W.players.get(forId);
  const en = [];
  for (const e of W.enemies.values()) if (!me || (Math.abs(e.x - me.x) < 100 && Math.abs(e.z - me.z) < 100)) en.push(packEnemy(e));
  return { t: 's', pl: [...W.players.values()].map(packPlayer), en, tg: W.tele.map(t => [t.id, +t.x.toFixed(1), +t.z.toFixed(1), t.r, +t.t.toFixed(2), t.max]) };
}
