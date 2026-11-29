// Online-Spiel über PeerJS: ein Spieler ist Host (rechnet die Welt), die anderen treten mit Code bei
const NET = { mode: 'solo', peer: null, conns: new Map(), host: null, myId: 'h', code: '', outEvents: [], sendT: 0, stT: 0, ok: false };
const MIRROR = { players: new Map(), enemies: new Map(), tele: [] };
const PEER_PREFIX = 'soqa-online2d-';
const MAX_PLAYERS = 12;
function VIEW() { return NET.mode === 'client' ? MIRROR : W; }

function makeCode() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }

function netHost(onReady, onError) {
  NET.mode = 'host'; NET.myId = 'h';
  if (typeof Peer === 'undefined') { onError('PeerJS fehlt.'); return; }
  NET.code = makeCode();
  const peer = new Peer(PEER_PREFIX + NET.code);
  NET.peer = peer;
  peer.on('open', () => { NET.ok = true; onReady(NET.code); });
  peer.on('error', err => { if (err.type === 'unavailable-id') { peer.destroy(); netHost(onReady, onError); } else onError('Verbindung: ' + err.type); });
  peer.on('connection', conn => {
    conn.on('open', () => {
      if (W.players.size >= MAX_PLAYERS) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      NET.conns.set(conn.peer, conn);
    });
    conn.on('data', m => hostOnMsg(conn, m));
    conn.on('close', () => { NET.conns.delete(conn.peer); hostRemovePlayer(conn.peer); });
    conn.on('error', () => { NET.conns.delete(conn.peer); hostRemovePlayer(conn.peer); });
  });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
}
function hostOnMsg(conn, m) {
  const id = conn.peer;
  switch (m.t) {
    case 'hello':
      if (m.ver !== GAME_VERSION) { conn.send({ t: 'ver', ver: GAME_VERSION }); setTimeout(() => conn.close(), 500); return; }
      hostAddPlayer(id, m.info);
      conn.send({ t: 'welcome', id, ver: GAME_VERSION });
      break;
    case 'st': hostPlayerState(id, m); break;
    case 'cast': hostCast(id, m); break;
    case 'auto': hostAuto(id, m.tgt); break;
    case 'release': hostRelease(id); break;
    case 'chat': { const p = W.players.get(id); if (p) ev({ e: 'chat', name: p.name, text: String(m.text).slice(0, 160) }); break; }
  }
}
function netJoin(code, info, onReady, onError) {
  NET.mode = 'client'; NET.code = code.toUpperCase().trim();
  if (typeof Peer === 'undefined') { onError('PeerJS fehlt.'); return; }
  const peer = new Peer(); NET.peer = peer;
  let done = false;
  const timer = setTimeout(() => { if (!done) onError('Keine Welt mit diesem Code gefunden.'); }, 12000);
  peer.on('open', () => {
    const conn = peer.connect(PEER_PREFIX + NET.code, { reliable: true });
    NET.host = conn;
    conn.on('open', () => conn.send({ t: 'hello', ver: GAME_VERSION, info }));
    conn.on('data', m => {
      if (m.t === 'welcome') { done = true; clearTimeout(timer); NET.myId = m.id; NET.ok = true; onReady(); }
      else if (m.t === 'ver') { done = true; clearTimeout(timer); onError(`Andere Spielversion (Host: ${m.ver}, du: ${GAME_VERSION}).`); }
      else if (m.t === 'full') { done = true; clearTimeout(timer); onError('Die Welt ist voll.'); }
      else if (m.t === 's') clientSnapshot(m);
    });
    conn.on('close', () => { if (NET.ok) netLost(); });
  });
  peer.on('error', err => { if (!done) { done = true; clearTimeout(timer); onError(err.type === 'peer-unavailable' ? 'Keine Welt mit diesem Code gefunden.' : 'Verbindung: ' + err.type); } });
}
function netClose() {
  try { if (NET.peer) NET.peer.destroy(); } catch (e) {}
  NET.peer = null; NET.host = null; NET.conns.clear(); NET.ok = false; NET.mode = 'solo';
  MIRROR.players.clear(); MIRROR.enemies.clear(); MIRROR.tele = [];
}

// Client: Zustand vom Host übernehmen
function clientSnapshot(m) {
  MIRROR.players.clear();
  for (const p of m.pl) MIRROR.players.set(p.id, p);
  const seen = new Set();
  for (const a of m.en) {
    const id = a[0]; seen.add(id);
    let e = MIRROR.enemies.get(id);
    if (!e) { e = { id }; MIRROR.enemies.set(id, e); }
    e.type = TYPE_LIST[a[1]]; e.lvl = a[2]; e.x = a[3] / 10; e.y = a[4] / 10; e.z = a[5] / 10; e.rot = a[6] / 100; e.hp = a[7]; e.max = a[8];
    const f = a[9]; e.elite = !!(f & 1); e.boss = !!(f & 2); e.rare = !!(f & 4); e.dead = !!(f & 8); e.fight = !!(f & 16); e.state = f & 32 ? 'reset' : e.fight ? 'fight' : 'idle';
    e.slowT = f & 64 ? 1 : 0; e.rootT = f & 128 ? 1 : 0; e.enraged = !!(f & 256); e.castT = f & 512 ? 1 : 0;
    e.tgt = a[10]; e.atkSeq = a[11]; e.mv = a[12] / 10;
  }
  for (const id of [...MIRROR.enemies.keys()]) if (!seen.has(id)) MIRROR.enemies.delete(id);
  MIRROR.tele = m.tg.map(t => ({ id: t[0], x: t[1], z: t[2], r: t[3], t: t[4], max: t[5] }));
  if (m.ev) for (const e of m.ev) applyEvent(e);
}

// In jedem Bild: senden
function netTick(dt, myState) {
  if (NET.mode === 'client' && NET.host && NET.ok) {
    NET.stT -= dt;
    if (NET.stT <= 0) { NET.stT = 1 / 15; NET.host.send({ t: 'st', ...myState }); }
  }
  if (NET.mode === 'host') {
    NET.sendT -= dt;
    if (NET.sendT <= 0) {
      NET.sendT = 1 / 15;
      if (NET.conns.size) for (const [id, c] of NET.conns) { if (!W.players.has(id)) continue; const s = packSnapshot(id); s.ev = NET.outEvents; try { c.send(s); } catch (e) {} }
      NET.outEvents = [];
    }
  }
}
// Aktionen meiner Figur (Host: direkt, Client: an den Host schicken)
function sendAction(m) {
  if (NET.mode === 'client') { if (NET.host && NET.ok) NET.host.send(m); return; }
  if (m.t === 'cast') hostCast(NET.myId, m);
  else if (m.t === 'auto') hostAuto(NET.myId, m.tgt);
  else if (m.t === 'release') hostRelease(NET.myId);
  else if (m.t === 'chat') ev({ e: 'chat', name: ME.name, text: m.text.slice(0, 160) });
}
function netLost() {
  NET.ok = false;
  toast('Verbindung zum Host verloren.', '#ff7070', true);
  setTimeout(() => leaveWorld(), 1500);
}
