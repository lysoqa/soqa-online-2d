// Start, Eingabe, Spielschleife
let INGAME = false, LAST = performance.now(), SAVE_T = 0, MENU_T = 0;

function boot() {
  loadSave();
  renderInit();
  setVolume(SAVE.opts.vol, SAVE.opts.music);
  menu('<div class="logo">SOQA ONLINE 2D<small>Die Welt wird erschaffen…</small></div>');
  setTimeout(() => {
    worldInit();
    buildWorld();
    buildMapImage();
    spawnNpcs();
    tipInit();
    inputInit();
    showTitle();
    requestAnimationFrame(frame);
    startBackgroundTick();
  }, 30);
}

// ---------- Welt betreten / verlassen ----------
function resetMe() {
  Object.assign(ME, { vy: 0, air: false, mv: 0, mounted: false, dead: false, target: '', cast: null, gcd: 0, cds: {}, potCd: 0, tpCd: 1, dash: null, zone: '', autorun: false });
  const p = CHAR.pos;
  if (p && Math.hypot(p.x, p.z) < WORLD_R) { ME.x = p.x; ME.z = p.z; ME.rot = p.rot || 0; } else { ME.x = 3; ME.z = 7; ME.rot = Math.PI; }
  ME.y = 0; ME.name = CHAR.name; MOUSE.walk = null;
}
function startWorld(mode, code) {
  audioInit();
  CHAR = SAVE.chars[UI.sel]; if (!CHAR) return;
  resetMe();
  W.players.clear(); W.enemies.clear(); W.tele = []; W.pend = []; W.events = []; W.nextId = 1;
  const errEl = $('menuerr');
  if (mode === 'join') {
    if (!code || code.trim().length < 5) { errEl.textContent = 'Gib den 5-stelligen Code ein.'; return; }
    errEl.textContent = 'Verbinde…';
    netJoin(code, { ...myState(), hpPct: CHAR.hpPct ?? 1 }, () => enterGame(), m => { errEl.textContent = m; netClose(); });
    return;
  }
  simInit();
  if (mode === 'host') {
    errEl.textContent = 'Erstelle Welt…';
    netHost(c => { enterGame(); chatLine(`Deine Welt ist online! Code: <b style="color:#ffd84a">${c}</b> – gib ihn deinen Freunden.`, '#ffd84a'); }, m => { errEl.textContent = m + ' (Ohne Internet geht nur „Allein spielen“.)'; netClose(); });
    return;
  }
  NET.mode = 'solo'; NET.myId = 'h';
  enterGame();
}
function enterGame() {
  INGAME = true; menuHide(); setPreview(null);
  setZoom(SAVE.opts.zoom || 300); prewarmChunks(ME.x, ME.z);
  if (NET.mode !== 'client') hostAddPlayer(NET.myId, { ...myState(), hpPct: CHAR.hpPct ?? 1 });
  $('hud').hidden = false; $('chatlog').innerHTML = '';
  $('code').hidden = NET.mode !== 'host'; if (NET.mode === 'host') $('code').innerHTML = `Welt-Code: <b style="color:#ffd84a">${NET.code}</b>`;
  buildActionBar(); UI.dirty = true;
  chatLine(`Willkommen in Soqa, ${esc(CHAR.name)}!`, '#ffd84a');
  if (!CHAR.done.length && !Object.keys(CHAR.quests).length) chatLine('Sprich mit den Leuten mit gelbem <b>!</b> über dem Kopf (Rechtsklick oder F).', '#e8e0ff');
  chatLine('F1 oder ? zeigt die Steuerung.', '#9a8ab8');
}
function leaveWorld() {
  if (!INGAME) return;
  saveGame(); INGAME = false;
  netClose();
  W.players.clear(); W.enemies.clear(); W.tele = []; W.pend = []; W.events = [];
  R.ents.clear(); R.tele.clear();
  for (const [, p] of R.plates) p.d.remove(); R.plates.clear();
  for (const t of R.texts) t.d.remove(); R.texts = [];
  R.projs = []; R.parts = []; R.meteors = []; R.rings = [];
  closeAll(); $('hud').hidden = true; $('death').hidden = true;
  CHAR = null; showSelect();
}

// ---------- Eingabe ----------
function inputInit() {
  const cv = R.cv;
  addEventListener('keydown', e => {
    audioInit();
    if (typing()) {
      if (e.code === 'Enter') { const v = $('chatin').value.trim(); if (v) sendAction({ t: 'chat', text: v }); $('chatin').value = ''; $('chatin').blur(); }
      if (e.code === 'Escape') $('chatin').blur();
      return;
    }
    if (e.code === 'Tab' || e.code.startsWith('F') && e.code.length <= 3) e.preventDefault();
    KEYS[e.code] = true;
    if (!INGAME) { if (e.code === 'Enter' && UI.screen === 'create') createChar(); return; }
    if (e.repeat) return;
    const c = e.code;
    if (c === 'Enter') { $('chatin').focus(); return; }
    if (/^Digit[1-6]$/.test(c)) useSkill(+c[5] - 1);
    if (c === 'Digit7') usePotion('trank_hp');
    if (c === 'Digit8') usePotion('trank_mp');
    if (c === 'Tab') tabTarget();
    if (c === 'Escape') { if (ME.cast) interruptCast(); else if (closeAll()) {} else if (ME.target) setTarget(''); else toggleWin('menu'); }
    if (c === 'KeyC') toggleWin('char');
    if (c === 'KeyB' || c === 'KeyI') toggleWin('bag');
    if (c === 'KeyL') toggleWin('quests');
    if (c === 'KeyM') toggleWin('map');
    if (c === 'F1' && !e.shiftKey) { if (KEYS.ShiftLeft) toggleWin('help'); else setTarget('p:' + NET.myId); }
    if (/^F[2-5]$/.test(c)) { const o = [...VIEW().players.values()].filter(p => p.id !== NET.myId)[+c[1] - 2]; if (o) setTarget('p:' + o.id); }
    if (c === 'KeyX') toggleMount();
    if (c === 'KeyH') hearth();
    if (c === 'KeyR' || c === 'NumLock') ME.autorun = !ME.autorun;
    if (c === 'KeyF') interactNearest();
  });
  addEventListener('keyup', e => { KEYS[e.code] = false; });
  addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; MOUSE.l = MOUSE.r = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => {
    audioInit();
    if (document.activeElement) document.activeElement.blur();
    if (e.button === 0) MOUSE.l = true; if (e.button === 2) MOUSE.r = true;
    MOUSE.x = e.clientX; MOUSE.y = e.clientY; MOUSE.moved = 0;
  });
  addEventListener('mouseup', e => {
    if (INGAME && MOUSE.moved < 5 && e.target === cv) clickWorld(e.clientX, e.clientY, e.button === 2);
    if (e.button === 0) MOUSE.l = false; if (e.button === 2) MOUSE.r = false;
  });
  addEventListener('mousemove', e => {
    if (!INGAME || !(MOUSE.l || MOUSE.r)) return;
    const dx = e.clientX - MOUSE.x, dy = e.clientY - MOUSE.y; MOUSE.x = e.clientX; MOUSE.y = e.clientY;
    MOUSE.moved += Math.abs(dx) + Math.abs(dy);
  });
  cv.addEventListener('wheel', e => { if (!INGAME) return; SAVE.opts.zoom = clamp((SAVE.opts.zoom || 300) + Math.sign(e.deltaY) * 30, 180, 480); setZoom(SAVE.opts.zoom); }, { passive: true });
  $('menubtns').addEventListener('click', e => { const w = e.target.dataset.w; if (w) toggleWin(w); });
  $('chatin').addEventListener('focus', () => { for (const k in KEYS) KEYS[k] = false; });
}
function clickWorld(x, y, right) {
  const id = pickAt(x, y);
  if (!id) {
    if (!right) setTarget('');
    else if (!ME.dead) { const w = screenToWorld(x, y); MOUSE.walk = w; if (ME.cast && !ME.cast.mount) interruptCast(ME.cast.gather ? null : 'Unterbrochen.'); ringFx(w.x, w.z, .8, 0xffd84a, .35); }
    return;
  }
  if (id.startsWith('g:')) { interact(id); return; }
  if (id.startsWith('n:')) { interact(id); return; }
  setTarget(id);
  if (right && id.startsWith('e:')) { const t = targetObj(); if (t && !t.dead) { if (ME.mounted) dismount(); sendAction({ t: 'auto', tgt: id }); ME.rot = Math.atan2(t.x - ME.x, t.z - ME.z); } }
}
function interactNearest() {
  let best = null, bd = 6;
  for (const n of NPCS) { const d = Math.hypot(n.x - ME.x, n.z - ME.z); if (d < bd) { bd = d; best = 'n:' + n.id; } }
  for (const g of GATHER_NODES) { if (GATHER_PICKED.has(g.id) || !gatherNeeded(g.item)) continue; const d = Math.hypot(g.x - ME.x, g.z - ME.z); if (d < Math.min(bd, 4.5)) { bd = d; best = 'g:' + g.id; } }
  if (best) interact(best); else err('Niemand in der Nähe.');
}

// ---------- Spielschleife ----------
function logicStep(dt) {
  updateMe(dt);
  if (NET.mode !== 'client') {
    hostPlayerState(NET.myId, myState());
    hostStep(dt);
    const evs = W.events.splice(0);
    for (const e of evs) applyEvent(e);
    if (NET.mode === 'host') NET.outEvents.push(...evs);
  }
  netTick(dt, myState());
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - LAST) / 1000); LAST = now;
  if (INGAME && CHAR) {
    logicStep(dt);
    musicTick(ME.zone);
    if (SHAKE > 0) { SHAKE = Math.max(0, SHAKE - dt); }
    renderFrame(dt);
    uiTick(dt);
    SAVE_T += dt; if (SAVE_T > 15) { SAVE_T = 0; saveGame(); }
  } else {
    // Menü: Kamera schwebt über Eichenhain
    MENU_T += dt;
    renderMenu(dt);
    musicTick('menu');
  }
}
// Wenn das Fenster im Hintergrund ist, steht requestAnimationFrame – der Host rechnet trotzdem weiter
function startBackgroundTick() {
  try {
    const blob = new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' });
    const wk = new Worker(URL.createObjectURL(blob));
    let last = performance.now();
    wk.onmessage = () => {
      const now = performance.now();
      if (INGAME && CHAR && now - LAST > 250) { logicStep(Math.min(.1, (now - last) / 1000)); }
      last = now;
    };
  } catch (e) {}
}
boot();
