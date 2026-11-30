// Pixel-Art im Code: Figuren, Gegner, Reittier, Deko, Gebäude (keine Bilddateien)
const PPU = 8;   // Bildpunkte pro Welteinheit

// ---------- Farben und Mal-Helfer ----------
const _css = new Map();
function css(n) { let s = _css.get(n); if (!s) { s = '#' + (n >>> 0).toString(16).padStart(6, '0'); _css.set(n, s); } return s; }
function shade(n, k) {
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255);
}
function mixN(a, b, t) {
  const f = s => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return { c, g }; }
function P(g, x, y, w, h, n) { g.fillStyle = css(n); g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
// Linie aus Pixeln (Winkel 0 = nach oben, positiv = im Uhrzeigersinn)
function pline(g, x, y, a, len, n, wd = 1) {
  const sx = Math.sin(a), sy = -Math.cos(a);
  g.fillStyle = css(n);
  for (let i = 0; i <= len; i++) g.fillRect(Math.round(x + sx * i), Math.round(y + sy * i), wd, wd);
  return [Math.round(x + sx * len), Math.round(y + sy * len)];
}
// Dreieck (Spitze oben) Zeile für Zeile
function tri(g, cx, top, bot, half, n, nl) {
  for (let y = top; y <= bot; y++) {
    const w = Math.round(half * (y - top + 1) / (bot - top + 1));
    if (nl != null) { P(g, cx - w, y, w, 1, nl); P(g, cx, y, w + 1, 1, n); } else P(g, cx - w, y, w * 2 + 1, 1, n);
  }
}
// Klumpen mit Licht von oben links (Baumkronen, Büsche, Felsen)
function blob(g, cx, cy, rx, ry, base, rnd, rough = .2) {
  const dk = shade(base, .66), md = base, lt = shade(base, 1.2), hl = shade(base, 1.42);
  for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 3); x <= cx + rx + 3; x++) {
    const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, d = dx * dx + dy * dy;
    const edge = 1 + noise2(x * .5 + cx * 1.3, y * .5 + cy * .7) * rough;
    if (d > edge) continue;
    const l = -dx * .55 - dy * .8 + (rnd() - .5) * .55;
    let col = l > .8 ? hl : l > .2 ? lt : l > -.5 ? md : dk;
    if (d > edge * .8 && dy > .2) col = dk;
    P(g, x, y, 1, 1, col);
  }
}
// dunkler Rand um alles Gemalte (macht die Pixel-Art lesbar)
function outline(c, rgba = [18, 12, 24, 255]) {
  const g = c.getContext('2d'), w = c.width, h = c.height, src = g.getImageData(0, 0, w, h), d = src.data, out = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (d[i + 3] > 40) continue;
    const on = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && d[(yy * w + xx) * 4 + 3] > 120;
    if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) { out[i] = rgba[0]; out[i + 1] = rgba[1]; out[i + 2] = rgba[2]; out[i + 3] = rgba[3]; }
  }
  src.data.set(out); g.putImageData(src, 0, 0); return c;
}
const SPR = new Map();
function cached(key, fn) { let s = SPR.get(key); if (!s) { s = fn(); SPR.set(key, s); } return s; }

// ============================================================
// Menschen (Spieler, NPCs, menschliche Gegner)
// dir: 0 = nach unten (zu uns), 1 = nach oben (Rücken), 2 = zur Seite (nach rechts)
// ============================================================
const HUM = { w: 44, h: 56, ox: 22, oy: 50 };
const WPN_IDLE = { sword: .35, axe: .3, club: .3, mace: .3, staff: 0, claws: 2.6 };
function paintHumanoid(o, dir, walk, swing, cast, mounted) {
  const { c, g } = mk(HUM.w, HUM.h), OX = HUM.ox, OY = HUM.oy;
  const b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const F = o.female, side = dir === 2, up = dir === 1;
  const body = o.body, legC = o.legs ?? body, boots = o.boots ?? 0x4a3020, skin = o.skin ?? 0xd8a878, hair = o.hair ?? 0x3a2414;
  const sleeve = o.bones ? skin : (o.sleeve ?? body), hand = o.gloves ?? skin;
  const glow = o.glowWeapon;
  const tw = F ? 3 : 4;                    // halbe Rumpfbreite
  const armX = F ? 4 : 5;
  const lift = [0, 1, 0, 2][walk];         // 1: linkes Bein hoch, 2: rechtes Bein hoch
  const hy = cast ? -21 : -9;              // Höhe der Hände
  // Waffenwinkel
  const W = o.weapon;
  let wa = WPN_IDLE[W] ?? .3;
  if (swing) wa = [0, -.9, .9, 2.0][swing];
  if (cast && W === 'staff') wa = 0;
  const weapon = (hx, hy2, ang) => {
    const gc = glow ?? null;
    if (W === 'sword') { pline(g, OX + hx, OY + hy2, ang + Math.PI, 2, 0x4a3020); const e = pline(g, OX + hx, OY + hy2, ang, 11, gc ?? 0xd0d8e0); pline(g, OX + hx + 1, OY + hy2, ang, 9, gc ? shade(gc, .8) : 0xa8b0bc); pline(g, OX + hx - Math.cos(ang) * 2, OY + hy2 - 2 - Math.sin(ang) * 2, ang + Math.PI / 2, 4, 0xe8b23a); if (gc) P(g, e[0], e[1], 1, 1, 0xffffff); }
    if (W === 'axe') { pline(g, OX + hx, OY + hy2 + 2, ang, 13, 0x5a3a20); const sx = Math.sin(ang), sy = -Math.cos(ang); const ex = OX + hx + sx * 11, ey = OY + hy2 + 2 + sy * 11; for (let i = 0; i < 4; i++) pline(g, ex + sx * (i - 1.5), ey + sy * (i - 1.5), ang + Math.PI / 2, 4, gc ?? (i ? 0xb8c0c8 : 0xe8eef4)); }
    if (W === 'club') { pline(g, OX + hx, OY + hy2 + 1, ang, 9, 0x6a4a2a, 2); const sx = Math.sin(ang), sy = -Math.cos(ang); P(g, OX + hx + sx * 10 - 1, OY + hy2 + sy * 10 - 1, 4, 4, 0x5a3a1a); }
    if (W === 'mace') { pline(g, OX + hx, OY + hy2 + 1, ang, 8, 0x6a4a2a); const sx = Math.sin(ang), sy = -Math.cos(ang); P(g, OX + hx + sx * 9 - 1, OY + hy2 + sy * 9 - 1, 3, 3, gc ?? 0xe8c060); P(g, OX + hx + sx * 9 - 1, OY + hy2 + sy * 9 - 1, 1, 1, 0xffffff); }
    if (W === 'staff') { pline(g, OX + hx, OY + hy2, ang + Math.PI, 5, 0x6a4a2a); const e = pline(g, OX + hx, OY + hy2, ang, 15, 0x6a4a2a); const oc = gc ?? o.orb ?? 0x9ae0ff; P(g, e[0] - 1, e[1] - 2, 3, 3, oc); P(g, e[0] - 1, e[1] - 2, 1, 1, 0xffffff); }
    if (W === 'claws') { for (const d of [-1, 0, 1]) pline(g, OX + hx + d, OY + hy2 + 1, ang + d * .2, 3, 0xe8e8e8); }
  };
  const shield = (x, y, front) => {
    const sc = o.shieldC ?? 0x2e5aa8;
    if (front) { b(x, y, 5, 7, sc); b(x, y, 5, 1, shade(sc, 1.3)); b(x, y + 6, 5, 1, shade(sc, .7)); b(x + 4, y, 1, 7, shade(sc, .75)); b(x + 2, y + 2, 1, 2, 0xe8b23a); }
    else { b(x, y, 5, 7, 0x6a4a2a); b(x + 2, y + 2, 1, 2, 0x8a8a8a); }
  };
  const bow = (x, front) => {
    const bc = 0x7a5030;
    for (let i = 0; i < 12; i++) { const yy = -17 + i, xx = Math.round(Math.sin(i / 11 * Math.PI) * 2); b(x + (front ? xx : -xx), yy, 1, 1, bc); }
    for (let i = 0; i < 12; i++) b(x, -17 + i, 1, 1, i % 2 ? 0xe8e8e8 : 0xc8c8c8);
    if (glow) b(x + (front ? 2 : -2), -12, 1, 2, glow);
  };
  // ---- hinter dem Körper ----
  if (up && o.offhand !== 'shield' && W && W !== 'claws') weapon(-armX - 1, hy, -wa);
  if (side && o.offhand === 'shield') shield(-5, -16, false);
  if (side && o.cape != null) { b(-4, -16, 2, 12, shade(o.cape, .8)); }
  if (side) { b(-1, -16, 2, 7, shade(sleeve, .72)); b(-1, -9, 2, 1, shade(hand, .8)); }   // hinterer Arm
  if (up && W === 'bow') { /* Bogen auf dem Rücken */ }
  // ---- Beine ----
  if (!mounted) {
    if (o.robe) {
      for (let y = -8; y <= -2; y++) { const ww = (side ? 3 : tw) + Math.round((y + 8) / 3); b(-ww, y, ww * 2 + (side ? 0 : 1), 1, y === -2 ? shade(body, .7) : body); }
      if (!side) { b(-3, -1 - (lift === 1 ? 1 : 0), 3, 1, boots); b(1, -1 - (lift === 2 ? 1 : 0), 3, 1, boots); }
      else { const s = [0, 1, 0, -1][walk]; b(-1 + s, -1, 3, 1, boots); }
    } else if (o.bones) {
      if (!side) { b(-2, -8, 1, 8 - (lift === 1 ? 1 : 0), skin); b(2, -8, 1, 8 - (lift === 2 ? 1 : 0), skin); }
      else { const s = [0, 1, 0, -1][walk]; b(-1 - s, -8, 1, 8, shade(skin, .75)); b(1 + s, -8, 1, 8, skin); }
    } else if (!side) {
      const lh = 8 - (lift === 1 ? 1 : 0), rh = 8 - (lift === 2 ? 1 : 0);
      b(-3, -8, 3, lh, legC); b(-3, -8 + lh - 2, 3, 2, boots);
      b(1, -8, 3, rh, shade(legC, .9)); b(1, -8 + rh - 2, 3, 2, shade(boots, .9));
    } else {
      const s = [0, 1, 0, -1][walk];
      b(-2 - s, -8, 3, 8, shade(legC, .72)); b(-2 - s, -2, 3, 2, shade(boots, .72));
      b(-1 + s, -8, 3, 8, legC); b(-1 + s + (s > 0 ? 1 : 0), -2, 3, 2, boots);
    }
  } else {
    if (!side) { b(-tw - 1, -8, 2, 4, legC); b(tw, -8, 2, 4, legC); b(-tw - 1, -4, 2, 2, boots); b(tw, -4, 2, 2, boots); }
    else { b(0, -8, 3, 3, legC); b(1, -5, 2, 4, legC); b(1, -2, 3, 2, boots); }
  }
  // ---- Rumpf ----
  if (side) {
    b(-3, -16, 6, 9, o.bones ? 0x5a5448 : body); b(-3, -16, 1, 9, shade(body, .82));
    if (o.bones) for (const y of [-15, -13, -11]) b(-2, y, 5, 1, skin);
    if (o.accent != null && !o.bones) b(2, -15, 1, 7, o.accent);
    if (o.belt != null) b(-3, -9, 6, 1, o.belt);
    if (o.apron) b(1, -14, 2, 8, 0x5a3a20);
  } else {
    const tc = o.bones ? 0x5a5448 : body;
    b(-tw, -16, tw * 2 + 1, 9, tc);
    b(tw, -16, 1, 9, shade(tc, .8)); b(-tw, -16, 1, 9, shade(tc, 1.1));
    if (o.bones) for (const y of [-15, -13, -11]) b(-tw + 1, y, tw * 2 - 1, 1, skin);
    if (!up && o.accent != null && !o.bones) b(-1, -15, 3, 6, o.accent);
    if (o.belt != null) { b(-tw, -9, tw * 2 + 1, 1, o.belt); if (!up) b(0, -9, 1, 1, 0xe8c060); }
    if (!up && o.apron) b(-3, -14, 7, 9, 0x5a3a20);
    if (up && o.cape != null) { b(-tw - 1, -16, tw * 2 + 3, 13, o.cape); b(-tw - 1, -16, 1, 13, shade(o.cape, .8)); b(tw + 1, -16, 1, 13, shade(o.cape, .75)); }
    if (!up && o.cape != null) { b(-tw - 2, -15, 1, 9, shade(o.cape, .8)); b(tw + 1, -15, 1, 9, shade(o.cape, .8)); }
    if (up && W === 'bow') { b(1, -19, 3, 8, 0x6a4020); b(1, -20, 1, 1, 0xe8e8e8); b(3, -21, 1, 1, 0xe8e8e8); }
  }
  if (o.fur) b(side ? -4 : -tw - 2, -17, side ? 8 : tw * 2 + 5, 3, o.accent ?? 0xffffff);
  // ---- Arme ----
  if (side) {
    const s = cast ? 0 : [0, 1, 0, -1][walk];
    if (cast) { b(0, -21, 2, 6, sleeve); b(1, -22, 2, 1, hand); }
    else { b(0 + s, -16, 2, 7, sleeve); b(0 + s, -9, 2, 1, hand); }
    if (o.pauldron != null) b(-1, -17, 4, 2, o.pauldron);
  } else {
    const ly = cast ? 0 : (walk === 1 ? 1 : walk === 3 ? -1 : 0);
    for (const [x, d] of [[-armX - 1, ly], [armX, -ly]]) {
      if (cast) { b(x, -21, 2, 6, sleeve); b(x, -22, 2, 1, hand); }
      else { b(x, -16 + d, 2, 7, x > 0 ? shade(sleeve, .88) : sleeve); b(x, -9 + d, 2, 1, hand); }
    }
    if (o.pauldron != null) { b(-armX - 2, -17, 4, 2, o.pauldron); b(armX - 1, -17, 4, 2, shade(o.pauldron, .88)); }
  }
  // ---- Kopf ----
  const hx0 = -3, hy0 = -23;
  b(hx0, hy0, 7, 7, skin);
  b(hx0 + 6, hy0, 1, 7, shade(skin, .85));
  const eye = o.bones ? 0x8a3ad8 : 0x1a1a22;
  const covered = o.helmet || o.hood || o.bones;
  if (!up) { if (side) b(1, -20, 1, 1, eye); else { b(-2, -20, 1, 1, eye); b(1, -20, 1, 1, eye); } }
  if (!covered) {
    if (up) { b(-4, -24, 9, 8, hair); if (F) b(-3, -16, 7, 4, hair); b(4, -24, 1, 8, shade(hair, .8)); }
    else if (side) {
      b(-4, -24, 8, 2, hair); b(-4, -22, 3, 5, hair); b(3, -23, 1, 1, hair);
      if (F) b(-5, -22, 3, 8, hair); else if (o.beard) b(0, -18, 4, 2, hair);
    } else {
      b(-3, -24, 7, 1, hair); b(-4, -23, 9, 2, hair); b(-4, -21, 1, 3, hair); b(4, -21, 1, 3, hair);
      if (F) { b(-5, -22, 2, 8, hair); b(4, -22, 2, 8, shade(hair, .85)); }
      else if (o.beard) b(-2, -18, 5, 2, hair);
    }
  }
  if (o.helmet) {
    const hc = o.helmet;
    if (up) b(-4, -24, 9, 8, hc);
    else if (side) { b(-4, -24, 8, 3, hc); b(-4, -21, 3, 4, hc); b(3, -21, 1, 2, shade(hc, .8)); }
    else { b(-4, -24, 9, 3, hc); b(-4, -21, 1, 4, hc); b(4, -21, 1, 4, shade(hc, .8)); b(0, -21, 1, 2, shade(hc, .8)); b(-2, -24, 1, 1, 0xffffff); }
    if (o.plume) { if (side) { b(-3, -26, 4, 2, o.plume); b(-4, -25, 1, 2, o.plume); } else b(-1, -27, 3, 3, o.plume); }
    if (F) {   // Zöpfe unter dem Helm
      if (up) { b(-1, -17, 3, 6, hair); b(0, -11, 1, 1, shade(hair, .7)); }
      else if (side) { b(-5, -21, 2, 8, hair); b(-5, -13, 2, 1, shade(hair, .7)); }
      else { b(-6, -21, 2, 8, hair); b(5, -21, 2, 8, shade(hair, .85)); b(-6, -13, 2, 1, shade(hair, .7)); b(5, -13, 2, 1, shade(hair, .6)); }
    }
  }
  if (o.hood) {
    const hc = o.hood;
    if (up) { b(-4, -24, 9, 9, hc); b(4, -24, 1, 9, shade(hc, .8)); }
    else if (side) { b(-4, -24, 8, 2, hc); b(-4, -22, 4, 6, hc); b(3, -22, 1, 1, shade(hc, .7)); }
    else { b(-4, -24, 9, 2, hc); b(-4, -22, 2, 6, hc); b(3, -22, 2, 6, shade(hc, .85)); b(-2, -22, 5, 1, shade(skin, .6)); }
  }
  if (o.hat) {
    const hc = o.hat;
    b(-6, -23, 13, 1, hc); b(-6, -23, 13, 1, hc);
    const rows = [9, 9, 7, 7, 5, 5, 3, 3, 1];
    rows.forEach((w, i) => b(-Math.floor(w / 2) + (i > 5 ? (side ? -1 : 1) : 0), -24 - i, w, 1, i === 0 ? shade(hc, 1.35) : i % 3 === 2 ? shade(hc, .85) : hc));
  }
  if (o.strawhat) { b(-6, -23, 13, 1, 0xd8c070); b(-3, -26, 7, 3, 0xd8c070); b(-3, -24, 7, 1, 0xa8803a); b(-6, -22, 13, 1, shade(0xd8c070, .7)); }
  if (o.crown) { b(-3, -25, 7, 2, 0xe8b23a); for (const x of [-3, 0, 3]) b(x, -26, 1, 1, 0xe8b23a); if (!up) b(0, -24, 1, 1, 0xd83a3a); }
  // ---- vorne: Waffe, Schild, Buch, Bogen ----
  if (!up) {
    if (side) {
      if (W === 'bow') bow(4, true);
      else if (W) weapon(1, hy, wa);
      if (o.offhand === 'book') b(2, -11, 3, 3, 0x8a2a2a);
    } else {
      if (W === 'bow') bow(-armX - 2, false);
      else if (W) weapon(armX + 1, hy, wa);
      if (o.offhand === 'shield') shield(-armX - 4, -16, true);
      if (o.offhand === 'book') { b(-armX - 2, -11, 3, 4, 0x8a2a2a); b(-armX - 2, -11, 3, 1, 0xe8c060); }
    }
  } else if (o.offhand === 'shield') { shield(armX - 1, -16, false); if (W) weapon(-armX - 1, hy, -wa); }
  return outline(c);
}
// Aussehen der Spielerklassen (wie im 3D-Spiel)
function heroLook(cls, female, skin, hair, glow) {
  const base = { female, skin: SKIN[skin] ?? SKIN[0], hair: HAIR[hair] ?? HAIR[0], glowWeapon: glow };
  if (cls === 'krieger') return { ...base, body: 0xa8afb8, accent: 0xa83030, legs: 0x7a8088, helmet: 0xb8bfc8, plume: 0xd83a3a, pauldron: 0x9098a0, gloves: 0x8a9098, weapon: 'sword', offhand: 'shield', shieldC: 0xa83030, belt: 0x4a3020, beard: true };
  if (cls === 'magier') return { ...base, body: 0x3a4ab8, accent: 0xe8c060, robe: true, legs: 0x2a3a98, hat: 0x2a3290, weapon: 'staff', orb: 0x9ae0ff, belt: 0xe8c060, boots: 0x2a2a4a };
  if (cls === 'priester') return { ...base, body: 0xe8e4d8, accent: 0xe8b23a, robe: true, legs: 0xd8d4c8, weapon: 'mace', offhand: 'book', belt: 0xe8b23a, boots: 0x8a7050, cape: 0xe8b23a };
  return { ...base, body: 0x6a4a2a, accent: 0x3a6a2a, legs: 0x5a3e22, hood: female ? null : 0x3a6a2a, weapon: 'bow', belt: 0x3a2414, cape: 0x3a6a2a, gloves: 0x4a3020, beard: true };
}
function heroLookOf(p) {
  const glow = p.glow ? parseInt(RARITY[p.glow].color.slice(1), 16) : null;
  const look = heroLook(p.cls, p.gen === 'w', p.skin, p.hair, glow);
  const sh = HERO_SHEETS[p.cls + '|' + (p.gen === 'w' ? 'w' : 'm')];
  if (sh) look.sheet = sh;
  return look;
}

// ============================================================
// Helden-Bilder aus SpriteCook (assets/helden). Fehlt ein Bild, wird die Figur im Code gezeichnet.
// Bilder liegen nebeneinander (frame = Breite/Höhe eines Bildes). Seite = Blick nach rechts.
// Zwei Arten:
//   'einzeln': je Richtung eine Datei  <name>_<vorne|hinten|seite>_<anim>.png  (Krieger)
//   'drei':    alle 3 Richtungen in jedem Bild nebeneinander (vorne | hinten | seite, je cell breit)
//              Datei <name>_<anim>.png  (Magierin)
//   'eine':    nur eine Ansicht (schräg von vorne, Blick nach rechts), nach links gespiegelt
//              Datei <name>_<anim>.png  (Priester)
// Weitere Animationen, wenn vorhanden: angriff (Schlag/Schuss), zaubern, sprung, tod
// foot = Höhe der Füße im Bild, top = Kopf/Hut oben, scale = Größe im Spiel (1 = Original)
// anims: zaubern ist freiwillig; fehlt es, wird beim Zaubern "stehen" gezeigt.
// ============================================================
const HERO_SHEET_FPS = { stehen: 6, laufen: 11, zaubern: 10, angriff: 14, sprung: 11, tod: 10 };
const HERO_SHEET_FILES = {
  'krieger|m': { name: 'krieger', art: 'einzeln', frame: 80, foot: 77, top: 7, scale: .5, anims: ['stehen', 'laufen'] },
  'priester|m': { name: 'priester', art: 'eine', frame: 84, foot: 80, top: 5, scale: .47, anims: ['stehen', 'laufen', 'angriff', 'sprung', 'tod'] },
  'jaeger|w': { name: 'jaegerin', art: 'einzeln', frame: 86, foot: 82, top: 6, scale: .47, anims: ['stehen', 'laufen'] },
  'magier|w': { name: 'magierin', art: 'drei', frame: 72, cell: 24, foot: 64, top: 8, scale: .6, anims: ['stehen', 'laufen', 'zaubern'] },
};
const HERO_SHEETS = {};
function loadHeroSheets() {
  for (const key in HERO_SHEET_FILES) {
    const def = HERO_SHEET_FILES[key], sh = { ...def, ready: false, img: {} };
    let left = 0;
    const load = (k, file) => { const im = new Image(); left++; im.onload = () => { if (--left === 0) sh.ready = true; }; im.onerror = () => { sh.broken = true; }; im.src = 'assets/helden/' + file; sh.img[k] = im; };
    for (const anim of def.anims) {
      if (def.art !== 'einzeln') load(anim, `${def.name}_${anim}.png`);
      else for (const dir of ['vorne', 'hinten', 'seite']) load(dir + '_' + anim, `${def.name}_${dir}_${anim}.png`);
    }
    HERO_SHEETS[key] = sh;
  }
}
loadHeroSheets();
const NPC_LOOKS = {
  guard: { body: 0xa8afb8, accent: 0x2e5aa8, helmet: 0xb8bfc8, plume: 0x2e5aa8, weapon: 'sword', offhand: 'shield', pauldron: 0x9098a0, skin: 0xd8a878, hair: 0x3a2414, beard: true },
  farmer: { body: 0x8a6a3a, accent: 0x5a8a3a, legs: 0x5a4a3a, strawhat: true, skin: 0xe8b890, hair: 0x8a5a2a, female: true },
  mage: { body: 0x5a3a8a, accent: 0xe8c060, robe: true, hat: 0x4a2a7a, weapon: 'staff', orb: 0xc89aff, skin: 0xe8c8a0, hair: 0xd8d8d8, beard: true },
  ranger: { body: 0x5a4028, accent: 0x3a6a2a, hood: 0x3a6a2a, weapon: 'bow', cape: 0x3a6a2a, skin: 0xd8a878, hair: 0x8a5a2a, female: true },
  merchant: { body: 0x8a6a2a, accent: 0xd8b83a, legs: 0x4a3a2a, belt: 0x3a2414, skin: 0xe8c8a0, hair: 0x3a2414, beard: true },
  smith: { body: 0x7a5a40, apron: true, sleeve: 0xd8a878, legs: 0x4a3a2a, weapon: 'mace', skin: 0xd8a878, hair: 0xc84a1a, female: true },
  witch: { body: 0x2a4a2a, accent: 0x6a8a3a, robe: true, hat: 0x1a3a1a, weapon: 'staff', orb: 0x7ae08a, skin: 0xc8d8a8, hair: 0x5a5a5a },
};
function enemyHumanLook(t) {
  return { body: t.c1, accent: t.c2, skin: t.skin, hair: 0x2a1a10, hood: t.hood ? t.c2 : null, robe: t.robe, bones: t.bones, crown: t.crown, fur: t.fur,
    weapon: t.weapon || (t.ranged ? 'staff' : null), orb: t.ranged ? (t.ranged.proj === 'fire' ? 0xff7a2a : 0x9ae0ff) : null, belt: 0x3a2414 };
}

// ============================================================
// Tiere und Monster (meist Seitenansicht, schauen nach rechts)
// ============================================================
function legOff(walk) { return [0, 1, 0, -1][walk]; }
function paintBeast(t, walk, swing) {
  const { c, g } = mk(36, 26), OX = 17, OY = 24, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const c1 = t.c1, c2 = t.c2, boar = !!t.tusks, s = legOff(walk), bite = swing ? [0, 0, 2, 1][swing] : 0;
  const lh = boar ? 4 : 6, top = boar ? -13 : -12;
  // hintere Beine (fern)
  b(1 - s, -lh, 2, lh, shade(c2, .7)); b(-4 + s, -lh, 2, lh, shade(c2, .7));
  // Schwanz
  if (boar) { b(-9, top + 1, 2, 1, c1); b(-10, top, 1, 1, c1); }
  else { const wag = walk % 2; b(-10, top - wag, 3, 2, c1); b(-12, top - 1 - wag, 2, 2, c2); }
  // Körper
  b(-8, top, 14, -top - lh + 1, c1);
  b(-8, -lh, 14, 1, shade(c1, .7));
  b(-6, top - 1, 10, 2, c2);
  if (boar) for (let x = -6; x < 4; x += 2) b(x, top - 2, 1, 1, c2);
  // vordere Beine (nah)
  b(3 + s, -lh, 2, lh, c2); b(-7 - s, -lh, 2, lh, c2);
  b(3 + s, -1, 2, 1, shade(c2, .6)); b(-7 - s, -1, 2, 1, shade(c2, .6));
  // Kopf
  const hx = 5 + bite, hy = top - 2 + (bite ? 1 : 0);
  b(hx, hy, 5, 5, c1);
  b(hx + 4, hy + 2, boar ? 3 : 4, boar ? 4 : 3, c2);
  b(hx + (boar ? 6 : 7), hy + 2, 1, 1, 0x1a1010);
  b(hx + 1, hy - 2, 2, 2, c1); if (!boar) b(hx + 3, hy - 1, 1, 1, shade(c1, .8));
  b(hx + 3, hy + 1, 1, 1, t.eye ?? 0xffd84a);
  if (boar) { b(hx + 6, hy + 5, 1, 2, 0xf0e8d0); b(hx + 5, hy + 6, 1, 1, 0xf0e8d0); }
  if (bite && !boar) b(hx + 4, hy + 5, 4, 1, 0xf0e8d0);
  return outline(c);
}
function paintLizard(t, walk, swing) {
  const { c, g } = mk(40, 16), OX = 20, OY = 14, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const s = legOff(walk), bite = swing ? [0, 0, 2, 1][swing] : 0;
  b(-4 + s, -3, 2, 3, shade(t.c1, .7)); b(4 - s, -3, 2, 3, shade(t.c1, .7));
  for (let i = 0; i < 8; i++) b(-16 + i, -5 + (i < 3 ? 1 : 0), 1, i < 3 ? 1 : 2, t.c1);
  b(-8, -6, 14, 4, t.c1); b(-8, -3, 14, 1, shade(t.c1, .7)); b(-6, -6, 10, 1, shade(t.c1, 1.2));
  for (const x of [-6, -3, 0, 3]) { b(x, -8, 1, 2, t.c2); b(x + 1, -7, 1, 1, shade(t.c2, .8)); }
  b(-6 - s, -2, 2, 2, t.c1); b(2 + s, -2, 2, 2, t.c1);
  b(6 + bite, -7, 5, 4, t.c1); b(10 + bite, -5, 2, 2, t.c1); b(8 + bite, -6, 1, 1, 0xffe060);
  return outline(c);
}
function paintSlime(t) {
  const { c, g } = mk(22, 16), OX = 11, OY = 14, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  for (let y = -10; y <= -1; y++) { const w = Math.round(7.5 * Math.sqrt(1 - Math.pow((y + 1) / 10.5, 2))); b(-w, y, w * 2, 1, y > -3 ? shade(t.c1, .8) : t.c1); }
  b(-3, -5, 6, 3, t.c2);
  b(-5, -8, 2, 2, shade(t.c1, 1.4)); b(-4, -9, 1, 1, 0xffffff);
  b(-3, -7, 1, 2, 0x101010); b(2, -7, 1, 2, 0x101010); b(-3, -7, 1, 1, 0xffffff);
  return outline(c);
}
function paintFrog(t, walk) {
  const { c, g } = mk(26, 18), OX = 13, OY = 16, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const ext = walk === 1 || walk === 2;
  if (ext) { b(-10, -3, 3, 2, t.c1); b(7, -3, 3, 2, t.c1); b(-11, -1, 3, 1, t.c1); b(8, -1, 3, 1, t.c1); }
  else { b(-8, -4, 3, 4, t.c1); b(5, -4, 3, 4, t.c1); }
  for (let y = -8; y <= -1; y++) { const w = Math.round(6.5 * Math.sqrt(1 - Math.pow((y + 4) / 5, 2))); if (w > 0) b(-w, y, w * 2, 1, t.c1); }
  b(-4, -4, 8, 3, t.c2); b(-3, -5, 6, 1, shade(t.c1, .6));
  for (const x of [-5, 2]) { b(x, -11, 3, 3, t.c1); b(x + 1, -10, 1, 1, 0x101010); b(x, -11, 1, 1, shade(t.c1, 1.3)); }
  return outline(c);
}
function paintGolem(t, dir, walk, swing) {
  const { c, g } = mk(36, 34), OX = 18, OY = 32, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const c1 = t.c1, c2 = t.c2, lift = [0, 1, 0, 2][walk], up = dir === 1;
  b(-6, -8, 4, 8 - (lift === 1 ? 1 : 0), shade(c1, .9)); b(2, -8, 4, 8 - (lift === 2 ? 1 : 0), shade(c1, .8));
  b(-8, -20, 16, 12, c1); b(-8, -20, 16, 1, shade(c1, 1.25)); b(7, -20, 1, 12, shade(c1, .75));
  b(-6, -14, 12, 1, c2); b(2, -18, 1, 8, c2); b(-4, -11, 1, 3, c2);
  b(-3, -25, 6, 5, c1); if (!up) b(-2, -23, 4, 1, c2);
  const ry = swing === 1 ? -8 : swing === 2 ? 2 : swing === 3 ? 3 : 0;
  b(-12, -20, 4, 11, shade(c1, .95)); b(-13, -10, 6, 5, c1); b(-12, -16, 4, 1, c2);
  b(8, -20 + Math.min(0, ry), 4, 11, shade(c1, .85)); b(7, -10 + ry, 6, 5, shade(c1, .9)); b(8, -16 + Math.min(0, ry), 4, 1, c2);
  return outline(c);
}
function paintSpider(t, walk, swing) {
  const { c, g } = mk(40, 24), OX = 20, OY = 21, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const c1 = t.c1, c2 = t.c2;
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
    const k = ((i + (sd > 0 ? 1 : 0) + walk) % 2) ? 1 : 0;
    const x0 = sd * 4, y0 = -8 + i, kx = sd * (9 + i * 2), ky = -13 + i - k, fx = sd * (11 + i * 2), fy = -1;
    const lc = shade(c1, i % 2 ? .8 : 1);
    for (let s2 = 0; s2 <= 6; s2++) { const f = s2 / 6; b(Math.round(x0 + (kx - x0) * f), Math.round(y0 + (ky - y0) * f), 1, 1, lc); }
    for (let s2 = 0; s2 <= 6; s2++) { const f = s2 / 6; b(Math.round(kx + (fx - kx) * f), Math.round(ky + (fy - ky) * f), 1, 1, lc); }
  }
  for (let y = -17; y <= -8; y++) { const w = Math.round(6 * Math.sqrt(1 - Math.pow((y + 12.5) / 5.5, 2))); if (w > 0) b(-w, y, w * 2, 1, c1); }
  b(-2, -15, 4, 3, c2); b(-1, -16, 2, 1, c2);
  const by = swing ? 1 : 0;
  b(-4, -9 + by, 8, 5, shade(c1, 1.15)); b(-4, -5 + by, 8, 1, shade(c1, .7));
  for (const x of [-3, -1, 1, 2]) b(x, -8 + by, 1, 1, c2);
  b(-2, -4 + by, 1, 2, 0xe8e8e8); b(1, -4 + by, 1, 2, 0xe8e8e8);
  return outline(c);
}
function paintHorse(walk) {
  const { c, g } = mk(42, 34), OX = 21, OY = 32, b = (x, y, w, h, n) => P(g, OX + x, OY + y, w, h, n);
  const br = 0x7a5030, dk = 0x2a1a10, s = legOff(walk);
  b(3 - s, -12, 2, 11, shade(0x6a4024, .7)); b(-7 + s, -12, 2, 11, shade(0x6a4024, .7));
  b(3 - s, -2, 2, 2, dk); b(-7 + s, -2, 2, 2, dk);
  for (let i = 0; i < 9; i++) b(-13 + (i % 3 === 1 ? -1 : 0), -20 + i, 2, 1, dk);
  b(-10, -20, 18, 9, br); b(-10, -12, 18, 1, shade(br, .7)); b(-10, -20, 18, 1, shade(br, 1.2));
  b(-3, -21, 6, 3, 0x8a2a2a); b(-3, -18, 6, 4, shade(0x8a2a2a, .8)); b(-2, -21, 4, 1, shade(0x8a2a2a, 1.3));
  for (let i = 0; i < 8; i++) b(6 + Math.floor(i / 3), -26 + i, 4, 1, br);
  for (let i = 0; i < 7; i++) b(5 + Math.floor(i / 3), -27 + i, 1, 1, dk);
  b(8, -29, 6, 4, br); b(12, -27, 3, 3, br); b(14, -26, 1, 1, dk); b(10, -28, 1, 1, dk); b(9, -30, 1, 1, br);
  b(5 + s, -12, 2, 11, 0x6a4024); b(-9 - s, -12, 2, 11, 0x6a4024);
  b(5 + s, -2, 2, 2, dk); b(-9 - s, -2, 2, 2, dk);
  return outline(c);
}
// Wie groß die Figuren sind (für Klicks, Namen, Schatten): Breite, Höhe in Welteinheiten
const MODEL_BOX = { humanoid: [1.8, 3.2], beast: [3, 2.2], lizard: [3.6, 1.4], slime: [2, 1.6], frog: [2.2, 1.6], wisp: [1.6, 2.6], golem: [3.2, 3.6], spider: [3.4, 2.2] };

// ============================================================
// Deko (Bäume, Felsen …) – je 3 Größen und 3 Varianten
// ============================================================
const DECOR_SOLID = { eiche: .9, birke: .5, busch: 0, fels: .85, palme: .5, sumpfbaum: 1, pilz: .3, totbaum: .5, lavafels: .85, obsidian: .6, tanne: .7, eiskristall: .5, schneefels: .85 };
const DECOR_FLAT = { blumen: 1, gras: 1, schilf: 1 };
function decorSprite(kind, si, v) {
  return cached(`d|${kind}|${si}|${v}`, () => {
    const f = [.82, 1, 1.22][si], rnd = seeded(hashStr(kind + si + 'v' + v) + 7);
    let W = 48, H = 64;
    const { c, g } = mk(W, H), cx = W / 2, by = H - 3;
    const trunk = (h, w, col) => { P(g, cx - Math.floor(w / 2), by - h, w, h, col); P(g, cx + Math.ceil(w / 2) - 1, by - h, 1, h, shade(col, .75)); P(g, cx - Math.floor(w / 2) - 1, by - 1, w + 2, 1, shade(col, .8)); };
    switch (kind) {
      case 'eiche': { const th = Math.round(9 * f); trunk(th + 4, 4, 0x6b4426); const r = 10 * f, yy = by - th - r + 2; blob(g, cx, yy, r * 1.05, r * .85, 0x3d8a2e, rnd); blob(g, cx - r * .35, yy - r * .35, r * .6, r * .5, 0x4ca238, rnd); blob(g, cx + r * .45, yy - r * .1, r * .5, r * .45, 0x449a32, rnd); break; }
      case 'birke': { const th = Math.round(15 * f); trunk(th, 3, 0xe8e4d8); for (let y = by - th; y < by; y += 3 + (rnd() * 2 | 0)) P(g, cx - 1 + (rnd() * 2 | 0), y, 2, 1, 0x2a2a2a); const r = 7 * f; blob(g, cx, by - th - r + 4, r, r * 1.15, 0x8ac848, rnd); break; }
      case 'busch': { const r = 7 * f; blob(g, cx, by - r * .7, r, r * .72, 0x3a7a28, rnd); if (v === 0) for (let i = 0; i < 5; i++) P(g, cx + (rnd() - .5) * r * 1.4, by - r * .7 + (rnd() - .7) * r, 1, 1, 0xd83a3a); break; }
      case 'fels': { const r = 6.5 * f; blob(g, cx, by - r * .6, r, r * .72, 0x8a8a84, rnd, .3); break; }
      case 'schneefels': { const r = 6.5 * f; blob(g, cx, by - r * .6, r, r * .72, 0x9aa4b0, rnd, .3); for (let x = -r; x < r; x++) { const hh = Math.round((1 - Math.abs(x / r)) * r * .7); P(g, cx + x, by - r * 1.25, 1, hh * .6, 0xf4f8ff); } break; }
      case 'lavafels': { const r = 6.5 * f; blob(g, cx, by - r * .6, r, r * .72, 0x3a2c28, rnd, .3); pline(g, cx - r * .4, by - r * .3, .6, r * .9, 0xff6a20); P(g, cx, by - r * .6, 1, 1, 0xffc040); break; }
      case 'palme': { const th = Math.round(22 * f); let x = cx; for (let i = 0; i < th; i++) { x = cx + Math.sin(i / th * 1.3) * 5; P(g, x - 1, by - i, 3, 1, i % 3 ? 0x8a6a3a : 0x6a4a2a); } const tx = Math.round(x), ty = by - th; for (let k = 0; k < 6; k++) { const a = -2.4 + k * .95; for (let i = 0; i < 11 * f; i++) P(g, tx + Math.sin(a) * i, ty - Math.cos(a) * i * .7 + i * i * .04, 2, 1, k % 2 ? 0x3a9a3a : 0x4aaa44); } P(g, tx - 1, ty + 1, 2, 2, 0x5a3a1a); P(g, tx + 1, ty + 2, 2, 2, 0x5a3a1a); break; }
      case 'sumpfbaum': { const th = Math.round(12 * f); trunk(th + 3, 6, 0x3a3020); P(g, cx + 3, by - 4, 3, 2, 0x3a3020); P(g, cx - 6, by - 3, 3, 2, 0x3a3020); const r = 13 * f; blob(g, cx, by - th - 4, r, r * .45, 0x2a4a22, rnd); blob(g, cx - 2, by - th - 7, r * .7, r * .3, 0x34582a, rnd); for (let i = 0; i < 6; i++) { const mx = cx - r * .8 + i * r * .32; P(g, mx, by - th - 1, 1, 3 + (rnd() * 5 | 0), 0x5a6a3a); } break; }
      case 'pilz': { const col = [0x7ad8e8, 0xd87ae8, 0x9ae87a][v]; P(g, cx - 1, by - 8 * f, 3, 8 * f, 0xe8e0c8); const r = 6 * f; for (let y = 0; y < r * .7; y++) { const w = Math.round(r * Math.sqrt(1 - Math.pow(1 - y / (r * .7), 2))); P(g, cx - w, by - 8 * f - r * .7 + y, w * 2 + 1, 1, y < 2 ? shade(col, 1.25) : col); } P(g, cx - r + 1, by - 8 * f - 1, r * 2 - 1, 1, shade(col, .6)); P(g, cx - 2, by - 8 * f - r * .5, 1, 1, 0xffffff); P(g, cx + 2, by - 8 * f - r * .3, 1, 1, 0xffffff); break; }
      case 'totbaum': { const th = Math.round(17 * f); trunk(th, 4, 0x2a2220); pline(g, cx + 1, by - th * .6, .9, 7 * f, 0x2a2220); pline(g, cx - 2, by - th * .45, -1, 6 * f, 0x2a2220); pline(g, cx, by - th, -.3, 4 * f, 0x2a2220); P(g, cx, by - 5, 1, 1, 0xff6a20); break; }
      case 'obsidian': { const sh = [[0, 18, 3], [-4, 12, 2], [4, 10, 2]]; for (const [ox, hh, hw] of sh) { tri(g, cx + ox, by - hh * f, by - 1, hw * f + 1, 0x1a1420, 0x4a3a60); } break; }
      case 'tanne': { const th = 5; trunk(th + 2, 3, 0x4a3020); const tiers = 4, hgt = 26 * f; for (let i = 0; i < tiers; i++) { const top = by - th - hgt + i * hgt / tiers * .8, bot = top + hgt / tiers + 3, hw = (5 + i * 2.6) * f; tri(g, cx, Math.round(top), Math.round(bot), hw, 0x2a5a3a, 0x3a7048); for (let x = -hw * .7; x < hw * .7; x++) if (rnd() < .6) P(g, cx + x, Math.round(top) + Math.abs(x) * .9 + 1, 1, 1, 0xf0f4ff); } break; }
      case 'eiskristall': { for (const [ox, hh, hw, a] of [[0, 18, 2, 0], [-4, 11, 2, -.3], [4, 9, 1, .35]]) { const e = pline(g, cx + ox, by - 1, a, hh * f, 0xa8e0ff, 1); for (let i = -hw; i <= hw; i++) pline(g, cx + ox + i, by - 1, a, hh * f - Math.abs(i) * 2, i < 0 ? 0xd8f4ff : 0x88c8f0); P(g, e[0], e[1], 1, 1, 0xffffff); } break; }
    }
    outline(c);
    // leeren Rand nicht abschneiden, aber Anker merken
    return { c, ax: cx, ay: by + 1, h: H / PPU };
  });
}
// Flache Deko wird direkt in den Boden gemalt
function paintFlatDecor(g, kind, x, y, rnd) {
  if (kind === 'blumen') { const col = [0xe8d83a, 0xe85a8a, 0xffffff, 0x8a6ae8][(rnd() * 4) | 0]; for (let i = 0; i < 4; i++) { const a = x + (rnd() - .5) * 14, b = y + (rnd() - .5) * 14; P(g, a, b, 1, 2, 0x3a8a2a); P(g, a - 1, b - 1, 3, 1, col); P(g, a, b - 2, 1, 3, col); P(g, a, b - 1, 1, 1, 0xffe890); } }
  if (kind === 'gras') { for (let i = 0; i < 6; i++) { const a = x + (rnd() - .5) * 10, b = y + (rnd() - .5) * 8, hh = 2 + (rnd() * 3 | 0); P(g, a, b - hh, 1, hh, rnd() < .5 ? 0x2a6a1a : 0x5aaa3a); } }
  if (kind === 'schilf') { for (let i = 0; i < 5; i++) { const a = x + (rnd() - .5) * 10, b = y + (rnd() - .5) * 6, hh = 5 + (rnd() * 6 | 0); P(g, a, b - hh, 1, hh, 0x7a8a4a); P(g, a, b - hh - 2, 1, 2, 0x6a4a2a); } }
}

// ============================================================
// Gebäude und Lager
// ============================================================
// Haus mit Walmdach; sw/sd: Grundfläche in Welteinheiten, front: Tür vorne
function houseSprite(sw, sd, wall, roof, front) {
  return cached(`h|${sw}|${sd}|${wall}|${roof}|${front}`, () => {
    const Wp = sw * PPU, Dp = sd * PPU, WH = 22, w = Wp + 8, h = Dp + 4 + WH + 2;
    const { c, g } = mk(w, h);
    // Wand vorne
    const wy = Dp + 4;
    P(g, 4, wy, Wp, WH, wall);
    for (let y = wy + 4; y < wy + WH - 3; y += 5) P(g, 4, y, Wp, 1, shade(wall, .9));
    P(g, 4, wy + WH - 3, Wp, 3, 0x7a7a70); P(g, 4, wy + WH - 1, Wp, 1, 0x5a5a54);
    for (const x of [4, 4 + Wp - 3, 4 + Math.floor(Wp / 2) - 1]) P(g, x, wy, 3, WH - 3, 0x5a3a20);
    P(g, 4, wy, Wp, 2, 0x5a3a20);
    if (front) { const dx = 4 + Math.floor(Wp / 2) - 4; P(g, dx, wy + WH - 15, 8, 12, 0x4a2a14); P(g, dx + 1, wy + WH - 14, 6, 11, 0x6a4024); P(g, dx + 5, wy + WH - 9, 1, 1, 0xe8b23a); }
    for (const fx of front ? [.2, .8] : [.25, .75]) { const x = 4 + Math.round(Wp * fx) - 3; P(g, x, wy + 6, 6, 6, 0x3a2414); P(g, x + 1, wy + 7, 4, 4, 0xffd88a); P(g, x + 1, wy + 9, 4, 1, 0x3a2414); P(g, x + 3, wy + 7, 1, 4, 0x3a2414); }
    // Dach
    const rx0 = 1, rx1 = w - 2, ry0 = 1, ry1 = Dp + 6;
    for (let y = ry0; y <= ry1; y++) for (let x = rx0; x <= rx1; x++) {
      const dl = x - rx0, dr = rx1 - x, dt = (y - ry0) * 1.1, db = (ry1 - y) * 1.1, m = Math.min(dl, dr, dt, db);
      let k = m === dt ? 1.18 : m === db ? .78 : m === dl ? 1.02 : .88;
      if ((y - ry0) % 3 === 0) k *= .9;
      if (m < 1) k *= .7;
      P(g, x, y, 1, 1, shade(roof, k));
    }
    P(g, rx0, ry1 + 1, rx1 - rx0 + 1, 1, shade(wall, .55));
    outline(c);
    return { c, ax: w / 2, ay: h - 1, h: h / PPU };
  });
}
function tentSprite(col) {
  return cached('tent|' + col, () => {
    const { c, g } = mk(48, 34), cx = 24, by = 32;
    for (let y = 0; y < 28; y++) { const hw = Math.round(2 + y * .75); P(g, cx - hw, by - 28 + y, hw, 1, shade(col, 1.12)); P(g, cx, by - 28 + y, hw + 1, 1, shade(col, .82)); }
    tri(g, cx, by - 13, by - 1, 5, 0x1a1208);
    P(g, cx, by - 31, 1, 4, 0x5a3a20);
    outline(c); return { c, ax: cx, ay: by + 1, h: 4.2 };
  });
}
function towerSprite() {
  return cached('tower', () => {
    const { c, g } = mk(64, 96), cx = 32, by = 93, r = 25, bodyH = 46;
    for (let x = -r; x <= r; x++) { const k = 1.15 - (x + r) / (2 * r) * .45; const bot = by - Math.round(Math.sqrt(1 - (x / r) ** 2) * 6); for (let y = by - bodyH; y <= bot; y++) P(g, cx + x, y, 1, 1, shade(0x8c8278, k * (((y + (x % 6 < 3 ? 0 : 2)) % 5 === 0) ? .85 : 1))); }
    P(g, cx - 3, by - 14, 7, 14, 0x3a2414); P(g, cx - 2, by - 34, 4, 6, 0x2a1a10);
    const rr = r + 4; for (let y = 0; y < 34; y++) { const hw = Math.round(rr * y / 33); P(g, cx - hw, by - bodyH - 34 + y, hw, 1, shade(0x6b3a22, 1.15)); P(g, cx, by - bodyH - 34 + y, hw + 1, 1, shade(0x6b3a22, .85)); }
    outline(c); return { c, ax: cx, ay: by - 2, h: 12 };
  });
}
function wellSprite() {
  return cached('well', () => {
    const { c, g } = mk(40, 44), cx = 20, by = 41;
    for (let y = -8; y <= 0; y++) { const w = Math.round(15 * Math.sqrt(1 - ((y + 4) / 4.5) ** 2)); if (w > 0) P(g, cx - w, by - 4 + y, w * 2, 1, y > -3 ? 0x7a7470 : 0x9a9490); }
    for (let y = -6; y <= -3; y++) { const w = Math.round(10 * Math.sqrt(1 - ((y + 4.5) / 2.5) ** 2)); if (w > 0) P(g, cx - w, by - 4 + y, w * 2, 1, 0x3a7ac8); }
    P(g, cx - 14, by - 30, 2, 26, 0x5a3a20); P(g, cx + 12, by - 30, 2, 26, 0x5a3a20);
    for (let y = 0; y < 8; y++) { const hw = 6 + y * 1.6; P(g, cx - hw, by - 38 + y, hw * 2, 1, shade(0x8a3a2a, y < 4 ? 1.1 : .9)); }
    P(g, cx - 12, by - 27, 24, 1, 0x4a2a14);
    outline(c); return { c, ax: cx, ay: by, h: 5 };
  });
}
function stallSprite(col) {
  return cached('stall|' + col, () => {
    const { c, g } = mk(32, 36), cx = 16, by = 34;
    P(g, cx - 13, by - 28, 2, 28, 0x5a3a20); P(g, cx + 11, by - 28, 2, 28, 0x5a3a20);
    P(g, cx - 12, by - 8, 24, 8, 0x6a4a2a); P(g, cx - 12, by - 8, 24, 1, 0x8a6a3a);
    for (const [x, n] of [[-9, 0xd83a3a], [-5, 0xe8c040], [-1, 0x6ab83a], [3, 0xd88a3a], [7, 0x8a5ad8]]) P(g, cx + x, by - 10, 3, 2, n);
    for (let i = 0; i < 26; i++) P(g, cx - 13 + i, by - 32, 1, 7, (Math.floor(i / 4) % 2) ? col : 0xf0e8d8);
    P(g, cx - 13, by - 25, 26, 1, shade(col, .6));
    outline(c); return { c, ax: cx, ay: by, h: 4.4 };
  });
}
function postSprite(col) {
  return cached('post|' + col, () => {
    const { c, g } = mk(9, 30), by = 28;
    P(g, 2, by - 22, 5, 22, col); P(g, 6, by - 22, 1, 22, shade(col, .7)); P(g, 2, by - 22, 1, 22, shade(col, 1.2));
    P(g, 3, by - 24, 3, 2, col); P(g, 4, by - 25, 1, 1, col);
    P(g, 2, by - 17, 5, 1, shade(col, .6)); P(g, 2, by - 7, 5, 1, shade(col, .6));
    outline(c); return { c, ax: 4.5, ay: by, h: 3.4 };
  });
}
function bannerSprite(col) {
  return cached('banner|' + col, () => {
    const { c, g } = mk(20, 46), by = 44;
    P(g, 4, by - 40, 2, 40, 0x5a3a20); P(g, 3, by - 42, 4, 2, 0xe8b23a);
    for (let y = 0; y < 18; y++) { const wv = Math.round(Math.sin(y * .4) * 1); P(g, 6 + wv, by - 38 + y, 10, 1, y > 14 ? shade(col, .75) : col); }
    P(g, 9, by - 32, 4, 4, 0xe8b23a); P(g, 10, by - 31, 2, 2, shade(col, .7));
    outline(c); return { c, ax: 5, ay: by, h: 5.5 };
  });
}
function anvilSprite() { return cached('anvil', () => { const { c, g } = mk(16, 12), by = 10; P(g, 5, by - 4, 6, 4, 0x5a5a5a); P(g, 2, by - 7, 12, 3, 0x3a3a3a); P(g, 1, by - 7, 2, 1, 0x3a3a3a); P(g, 3, by - 7, 10, 1, 0x6a6a6a); outline(c); return { c, ax: 8, ay: by, h: 1.5 }; }); }
function fireBaseSprite() {
  return cached('firebase', () => {
    const { c, g } = mk(24, 14), cx = 12, by = 11;
    P(g, cx - 7, by - 4, 14, 2, 0x4a2a14); P(g, cx - 6, by - 2, 12, 2, 0x5a3a1a);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P(g, cx + Math.cos(a) * 9 - 1, by - 3 + Math.sin(a) * 3.5, 3, 2, i % 2 ? 0x777777 : 0x8a8a8a); }
    outline(c); return { c, ax: cx, ay: by, h: 1 };
  });
}
// Dungeon-Tor: zwei Säulen und ein Balken; across = Tor quer zum Weg (Säulen untereinander)
function gateSprite(col, across) {
  return cached(`gate|${col}|${across}`, () => {
    if (!across) {
      const { c, g } = mk(96, 64), cx = 48, by = 61;
      for (const x of [-36, 24]) { P(g, cx + x, by - 44, 12, 44, col); P(g, cx + x + 9, by - 44, 3, 44, shade(col, .75)); P(g, cx + x, by - 44, 2, 44, shade(col, 1.15)); for (let y = by - 40; y < by; y += 8) P(g, cx + x, y, 12, 1, shade(col, .8)); }
      P(g, cx - 40, by - 54, 80, 12, col); P(g, cx - 40, by - 54, 80, 2, shade(col, 1.2)); P(g, cx - 40, by - 43, 80, 1, shade(col, .6));
      for (let x = -36; x < 36; x += 9) P(g, cx + x, by - 50, 1, 6, shade(col, .8));
      outline(c); return { c, ax: cx, ay: by, h: 7.5 };
    }
    const { c, g } = mk(32, 128), cx = 16, by = 125;
    for (const z of [-64, 0]) { P(g, cx - 6, by + z - 44, 12, 44, col); P(g, cx + 3, by + z - 44, 3, 44, shade(col, .75)); for (let y = by + z - 40; y < by + z; y += 8) P(g, cx - 6, y, 12, 1, shade(col, .8)); }
    P(g, cx - 8, by - 64 - 52, 16, 64 + 8, col); P(g, cx - 8, by - 64 - 52, 2, 72, shade(col, 1.2)); P(g, cx + 6, by - 64 - 52, 2, 72, shade(col, .7));
    outline(c); return { c, ax: cx, ay: by, h: 15 };
  });
}
// Sammelobjekte
function gatherSprite(kind) {
  return cached('g|' + kind, () => {
    const { c, g } = mk(16, 16), cx = 8, by = 14, rnd = seeded(hashStr(kind));
    if (kind === 'kohl') { blob(g, cx, by - 3, 5, 3.5, 0x6ab83a, rnd, .1); blob(g, cx, by - 4, 3, 2.2, 0x9ad85a, rnd, .1); }
    if (kind === 'kraut') { for (let i = 0; i < 5; i++) pline(g, cx - 3 + i * 1.5, by, (i - 2) * .25, 5 + (i % 2) * 2, i % 2 ? 0x5ae8b8 : 0x3ac898); }
    if (kind === 'kristall') { P(g, cx - 5, by - 2, 10, 2, 0x4a3028); pline(g, cx, by - 2, .15, 8, 0xff8a2a, 2); pline(g, cx + 3, by - 2, .6, 5, 0xffc04a, 2); pline(g, cx - 3, by - 2, -.5, 4, 0xff6a1a, 1); }
    if (kind === 'eisblume') { P(g, cx, by - 6, 1, 6, 0x8ab8d8); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; P(g, cx + Math.cos(a) * 2, by - 8 + Math.sin(a) * 2, 2, 2, 0xc8f0ff); } P(g, cx, by - 8, 1, 1, 0xffffff); }
    outline(c); return { c, ax: cx, ay: by, h: 2 };
  });
}
