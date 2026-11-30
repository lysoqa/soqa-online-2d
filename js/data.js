// ============================================================
// Soqa Online 2D – ALLE Spielwerte stehen hier
// ============================================================
const GAME_VERSION = '0.1.1';
const SAVE_KEY = 'soqa-online-2d-save';
const MAX_LEVEL = 20;
const GCD = 1.2;                 // globale Abklingzeit (Sekunden)
const RUN_SPEED = 7.5;           // Laufgeschwindigkeit
const MOUNT_SPEED = 13;          // mit Reittier
const MOUNT_LEVEL = 10, MOUNT_PRICE = 80;
const HEARTH_CAST = 8, HEARTH_CD = 300;
const POTION_CD = 45;
const MAX_CHARS = 6, BAG_SIZE = 24;

// Erfahrung für die nächste Stufe
const xpNeed = l => Math.round(60 * l + 18 * l * l);
// Erfahrung pro Gegner (graue Gegner geben nichts)
function mobXp(mobLvl, myLvl, elite) {
  const diff = mobLvl - myLvl;
  if (diff <= -5) return 0;
  const base = 12 + mobLvl * 5;
  return Math.round(base * Math.max(.25, 1 + diff * .15) * (elite ? 2.5 : 1));
}

// ---------------- Klassen ----------------
// hp = hpBase + Stufe*hpLvl + Ausdauer*8
const CLASSES = {
  krieger: { name: 'Krieger', role: 'Tank', res: 'wut', hpBase: 75, hpLvl: 24, armorBonus: 1.5,
    auto: { range: 3.2, cd: 2.2, coef: .85, proj: null, wut: 10 }, armor: 'Platte',
    color: '#c8463a', desc: 'Schwert und Schild. Hält viel aus und zieht die Gegner auf sich. Erzeugt Wut, wenn er trifft oder getroffen wird.',
    skills: ['heldenstoss', 'sturmangriff', 'donnerschlag', 'spott', 'schildwall', 'wirbelwind'] },
  magier: { name: 'Magier', role: 'Schaden', res: 'mana', hpBase: 55, hpLvl: 17, armorBonus: .6,
    auto: { range: 25, cd: 2.0, coef: .55, proj: 'arcane' }, armor: 'Stoff',
    color: '#5a7ae8', desc: 'Feuer und Frost aus der Ferne. Großer Schaden, aber wenig Leben.',
    skills: ['feuerball', 'frostblitz', 'feuerschlag', 'frostnova', 'blinzeln', 'meteor'] },
  priester: { name: 'Priester', role: 'Heiler', res: 'mana', hpBase: 58, hpLvl: 18, armorBonus: .6,
    auto: { range: 25, cd: 2.0, coef: .5, proj: 'holy' }, armor: 'Stoff',
    color: '#e8d27a', desc: 'Heilt und schützt die Gruppe, straft Feinde mit Licht. Kann Gefallene wiederbeleben.',
    skills: ['heilung', 'lichtschlag', 'schild', 'erneuerung', 'gebet', 'auferstehung'] },
  jaeger: { name: 'Jäger', role: 'Schaden', res: 'fokus', hpBase: 62, hpLvl: 20, armorBonus: 1,
    auto: { range: 32, cd: 2.2, coef: .75, proj: 'arrow' }, armor: 'Leder',
    color: '#5aa83a', desc: 'Bogen, Gift und Fallen. Schnell, beweglich und tödlich auf Distanz.',
    skills: ['gezielt', 'giftpfeil', 'mehrfach', 'rueckzug', 'netz', 'pfeilhagel'] },
};
const SKILL_LEVELS = [1, 1, 3, 6, 10, 14];  // ab welcher Stufe Fähigkeit 1..6 freigeschaltet wird
const RES = {
  wut:   { name: 'Wut',   color: '#d8402a', max: () => 100, start: 0 },
  mana:  { name: 'Mana',  color: '#3a7ae0', max: l => 100 + l * 12, start: 1 },
  fokus: { name: 'Fokus', color: '#e8b23a', max: () => 100, start: 1 },
};
// Schaden-Grundwert: B = 8 + Stufe*3 + Macht*0.6; Fähigkeit = B * coef
const baseDmg = (lvl, power) => 8 + lvl * 3 + power * .6;

// ---------------- Fähigkeiten ----------------
// cost: Wut/Fokus absolut, Mana in % vom Maximum.  cast: Zauberzeit (0 = sofort)
// target: enemy / friend / self / none.  kind: was passiert (siehe SKILL_FX in sim.js)
const SKILLS = {
  // Krieger
  heldenstoss:  { name: 'Heldenstoß', cost: 15, cd: 0, cast: 0, range: 3.4, target: 'enemy', kind: 'dmg', coef: 1.6, icon: 'sword', col: '#a83030', desc: 'Ein kräftiger Hieb.' },
  sturmangriff: { name: 'Sturmangriff', cost: 0, gain: 20, cd: 14, cast: 0, range: 25, minRange: 6, target: 'enemy', kind: 'charge', coef: .5, stun: 1.5, icon: 'dash', col: '#c86a2a', desc: 'Stürmt zum Ziel, betäubt es kurz und erzeugt 20 Wut.' },
  donnerschlag: { name: 'Donnerschlag', cost: 20, cd: 6, cast: 0, range: 0, target: 'none', kind: 'aoeSelf', r: 7, coef: 1.0, slow: 6, icon: 'ring', col: '#5a6ad8', desc: 'Trifft alle Gegner in der Nähe und verlangsamt sie.' },
  spott:        { name: 'Spott', cost: 0, cd: 8, cast: 0, range: 22, target: 'enemy', kind: 'taunt', icon: 'skull', col: '#8a5a2a', desc: 'Zwingt den Gegner, dich anzugreifen.' },
  schildwall:   { name: 'Schildwall', cost: 0, cd: 60, cast: 0, range: 0, target: 'self', kind: 'buffSelf', buff: 'schildwall', dur: 10, icon: 'shield', col: '#8a8aa8', desc: 'Halbiert 10 Sekunden lang den erlittenen Schaden.' },
  wirbelwind:   { name: 'Wirbelwind', cost: 25, cd: 10, cast: 0, range: 0, target: 'none', kind: 'aoeSelf', r: 7.5, coef: 2.2, icon: 'whirl', col: '#c83a3a', desc: 'Wirbelt herum und trifft alle Gegner in der Nähe hart.' },
  // Magier
  feuerball:    { name: 'Feuerball', cost: 7, cd: 0, cast: 1.6, range: 30, target: 'enemy', kind: 'dmg', proj: 'fire', coef: 2.1, icon: 'fire', col: '#d85a1a', desc: 'Schleudert einen Feuerball.' },
  frostblitz:   { name: 'Frostblitz', cost: 8, cd: 0, cast: 1.8, range: 30, target: 'enemy', kind: 'dmg', proj: 'frost', coef: 1.8, slow: 6, icon: 'frost', col: '#3a9ad8', desc: 'Schaden und Verlangsamung.' },
  feuerschlag:  { name: 'Feuerschlag', cost: 9, cd: 7, cast: 0, range: 25, target: 'enemy', kind: 'dmg', fx: 'burst', coef: 1.6, icon: 'fire', col: '#e8a020', desc: 'Sofortiger Flammenstoß.' },
  frostnova:    { name: 'Frostnova', cost: 12, cd: 20, cast: 0, range: 0, target: 'none', kind: 'aoeSelf', r: 8, coef: .4, root: 5, icon: 'ring', col: '#7ad8f8', desc: 'Friert Gegner in der Nähe 5 Sekunden fest.' },
  blinzeln:     { name: 'Blinzeln', cost: 10, cd: 15, cast: 0, range: 0, target: 'self', kind: 'blink', dist: 13, icon: 'dash', col: '#9a6ae8', desc: 'Teleportiert dich ein Stück nach vorn.' },
  meteor:       { name: 'Meteor', cost: 22, cd: 18, cast: 2.2, range: 30, target: 'enemy', kind: 'aoeTarget', r: 6, coef: 3.2, fx: 'meteor', icon: 'star', col: '#e85a1a', desc: 'Ruft einen Meteor auf das Ziel und alles um es herum.' },
  // Priester
  heilung:      { name: 'Heilung', cost: 10, cd: 0, cast: 1.8, range: 35, target: 'friend', kind: 'heal', coef: 2.6, icon: 'cross', col: '#e8d27a', desc: 'Heilt ein Gruppenmitglied (oder dich).' },
  lichtschlag:  { name: 'Lichtschlag', cost: 7, cd: 0, cast: 1.5, range: 30, target: 'enemy', kind: 'dmg', proj: 'holy', coef: 1.7, icon: 'star', col: '#f8e07a', desc: 'Heiliges Licht trifft den Feind.' },
  schild:       { name: 'Machtschild', cost: 12, cd: 6, cast: 0, range: 35, target: 'friend', kind: 'shield', coef: 2.4, dur: 15, icon: 'shield', col: '#f8f0c0', desc: 'Ein Schild, der Schaden abfängt.' },
  erneuerung:   { name: 'Erneuerung', cost: 9, cd: 0, cast: 0, range: 35, target: 'friend', kind: 'hot', coef: 2.6, dur: 12, icon: 'cross', col: '#7ae08a', desc: 'Heilt 12 Sekunden lang nach und nach.' },
  gebet:        { name: 'Gebet der Heilung', cost: 22, cd: 4, cast: 2.2, range: 0, target: 'none', kind: 'groupHeal', r: 30, coef: 1.9, icon: 'cross', col: '#f8f8f8', desc: 'Heilt alle Gruppenmitglieder in der Nähe.' },
  auferstehung: { name: 'Auferstehung', cost: 30, cd: 10, cast: 4, range: 30, target: 'dead', kind: 'rez', icon: 'star', col: '#ffffff', desc: 'Belebt einen gefallenen Spieler wieder.' },
  // Jäger
  gezielt:      { name: 'Gezielter Schuss', cost: 25, cd: 0, cast: 0, range: 32, target: 'enemy', kind: 'dmg', proj: 'arrow', coef: 1.7, icon: 'arrow', col: '#8a6a3a', desc: 'Ein präziser Pfeil.' },
  giftpfeil:    { name: 'Giftpfeil', cost: 15, cd: 0, cast: 0, range: 32, target: 'enemy', kind: 'dot', proj: 'poison', coef: 2.4, dur: 12, icon: 'arrow', col: '#5ac83a', desc: 'Vergiftet das Ziel 12 Sekunden lang.' },
  mehrfach:     { name: 'Mehrfachschuss', cost: 30, cd: 8, cast: 0, range: 32, target: 'enemy', kind: 'multi', n: 3, r: 10, coef: 1.2, proj: 'arrow', icon: 'arrow', col: '#c8a03a', desc: 'Trifft das Ziel und zwei Gegner daneben.' },
  rueckzug:     { name: 'Rückzugssprung', cost: 10, cd: 15, cast: 0, range: 0, target: 'self', kind: 'leap', dist: -12, icon: 'dash', col: '#6a9a5a', desc: 'Springt ein Stück nach hinten.' },
  netz:         { name: 'Netzfalle', cost: 15, cd: 20, cast: 0, range: 30, target: 'enemy', kind: 'dmg', coef: .3, root: 5, proj: 'net', icon: 'net', col: '#a8a8a8', desc: 'Fesselt das Ziel 5 Sekunden lang.' },
  pfeilhagel:   { name: 'Pfeilhagel', cost: 40, cd: 15, cast: 0, range: 32, target: 'enemy', kind: 'aoeTarget', r: 7, coef: 2.4, fx: 'rain', icon: 'rain', col: '#c87a3a', desc: 'Lässt Pfeile auf das Ziel und seine Umgebung regnen.' },
  // Sonstiges (Tränke)
  trank_hp:     { name: 'Heiltrank', kind: 'potion', stat: 'hp', pct: .4 },
  trank_mp:     { name: 'Manatrank', kind: 'potion', stat: 'res', pct: .4 },
};

// ---------------- Gegner ----------------
// hp = (30 + Stufe*21) * hpMul, Schaden je Treffer = (2 + Stufe*2.2) * dmgMul
const mobHp = (lvl) => 30 + lvl * 21;
const mobDmg = (lvl) => 2 + lvl * 2.2;
const ELITE = { hp: 2.6, dmg: 1.5 };            // Dungeon-Gegner
const GROUP_SCALE = { hp: .55, dmg: .1 };        // pro weiterem Spieler in der Nähe (Elite/Bosse)
const AGGRO_RANGE = 9, LEASH = 45, RESPAWN = 35;
const ENEMY_TYPES = {
  schleim:      { name: 'Schleim', model: 'slime', c1: 0x5ad848, c2: 0x2f8a22, size: 1, speed: 4.5, atkCd: 2.0, drop: 'Schleimklumpen' },
  waldwolf:     { name: 'Waldwolf', model: 'beast', c1: 0x7a6a58, c2: 0x4e4236, size: 1, speed: 7, atkCd: 1.8, drop: 'Wolfsfell' },
  wildschwein:  { name: 'Wildschwein', model: 'beast', c1: 0x6a4a30, c2: 0x3e2a1a, size: 1.1, tusks: true, speed: 6.5, atkCd: 2.0, drop: 'Borstiges Fell' },
  wegelagerer:  { name: 'Wegelagerer', model: 'humanoid', c1: 0x6a4a2a, c2: 0x8a2a2a, skin: 0xd8a878, weapon: 'sword', hood: true, speed: 6, atkCd: 2.0, drop: 'Zerrissener Umhang' },
  grauzahn:     { name: 'Grauzahn', model: 'beast', c1: 0xa8a8a8, c2: 0x5a5a5a, size: 2, speed: 7.5, atkCd: 1.8, hpMul: 5, dmgMul: 1.6, rare: true, respawn: 150,
                  abil: [{ k: 'adds', at: [.5], type: 'waldwolf', n: 2 }, { k: 'nova', cd: 14, r: 7, delay: 2.2, coef: 1.6 }] },
  sumpfkroete:  { name: 'Sumpfkröte', model: 'frog', c1: 0x6a8a3a, c2: 0xc8b85a, size: 1.1, speed: 5, atkCd: 2.0, drop: 'Krötenschleim' },
  irrlicht:     { name: 'Irrlicht', model: 'wisp', c1: 0x9ae0ff, c2: 0x3a8ac8, size: 1, speed: 5, atkCd: 2.6, ranged: { range: 16, proj: 'arcane' }, fly: 1.5, drop: 'Glimmstaub' },
  sumpftroll:   { name: 'Sumpftroll', model: 'humanoid', c1: 0x4a7a5a, c2: 0x5a4a2a, skin: 0x5a8a6a, size: 1.5, weapon: 'club', speed: 5.5, atkCd: 2.6, hpMul: 1.4, dmgMul: 1.3, drop: 'Trollhauer' },
  glutechse:    { name: 'Glutechse', model: 'lizard', c1: 0xc0502a, c2: 0xf8a03a, size: 1.1, speed: 6.5, atkCd: 1.8, drop: 'Glühende Schuppe' },
  feuerkultist: { name: 'Feuerkultist', model: 'humanoid', c1: 0x8a1a1a, c2: 0x2a1a1a, skin: 0xd8a878, robe: true, hood: true, speed: 5.5, atkCd: 2.6, ranged: { range: 18, proj: 'fire' }, drop: 'Kultistenmaske' },
  lavagolem:    { name: 'Lavagolem', model: 'golem', c1: 0x4a3a30, c2: 0xff6a20, size: 1.3, speed: 4.5, atkCd: 2.8, hpMul: 1.4, dmgMul: 1.3, drop: 'Magmakern' },
  magmor:       { name: 'Magmor der Glutfürst', model: 'golem', c1: 0x3a2a24, c2: 0xff4a10, size: 3, speed: 4.5, atkCd: 2.6, hpMul: 9, dmgMul: 1.7, rare: true, respawn: 240,
                  abil: [{ k: 'circles', cd: 8, n: 2, r: 4.5, delay: 2, coef: 1.8 }, { k: 'nova', cd: 18, r: 10, delay: 2.8, coef: 2.6 }, { k: 'adds', at: [.6, .3], type: 'glutechse', n: 2 }, { k: 'enrage', at: .2 }] },
  eiswolf:      { name: 'Eiswolf', model: 'beast', c1: 0xe8f0f8, c2: 0x8aa8c8, size: 1.1, speed: 7.5, atkCd: 1.8, drop: 'Frostfell' },
  frostbestie:  { name: 'Frostbestie', model: 'humanoid', c1: 0xe8eef8, c2: 0xb8c8e0, skin: 0x9ab0d0, size: 1.6, weapon: 'claws', fur: true, speed: 6, atkCd: 2.4, hpMul: 1.4, dmgMul: 1.3, drop: 'Bestienklaue' },
  eisgolem:     { name: 'Eisgolem', model: 'golem', c1: 0x9ac8e8, c2: 0xe8f8ff, size: 1.4, speed: 4.5, atkCd: 2.8, hpMul: 1.5, dmgMul: 1.3, drop: 'Ewiges Eis' },
  // Dungeon: Moderhöhle
  hoehlenspinne:{ name: 'Höhlenspinne', model: 'spider', c1: 0x3a2a3a, c2: 0x8a3a8a, size: 1.1, speed: 6.5, atkCd: 1.8, drop: 'Spinnenseide' },
  skelett:      { name: 'Modriges Skelett', model: 'humanoid', c1: 0xd8d0b8, c2: 0x4a4a4a, skin: 0xd8d0b8, bones: true, weapon: 'sword', speed: 5.5, atkCd: 2.0, drop: 'Alter Knochen' },
  vexa:         { name: 'Spinnenkönigin Vexa', model: 'spider', c1: 0x4a1a4a, c2: 0xd83ad8, size: 2.8, speed: 6, atkCd: 2.0, hpMul: 1, dmgMul: 1.2,
                  abil: [{ k: 'circles', cd: 7, n: 2, r: 4, delay: 2, coef: 1.5 }, { k: 'adds', at: [.7, .4], type: 'hoehlenspinne', n: 3 }] },
  morak:        { name: 'Knochenfürst Morak', model: 'humanoid', c1: 0xe8e0c8, c2: 0x5a2a8a, skin: 0xe8e0c8, bones: true, crown: true, weapon: 'axe', size: 2.4, speed: 5.5, atkCd: 2.4, hpMul: 1.2, dmgMul: 1.3,
                  abil: [{ k: 'nova', cd: 15, r: 9, delay: 2.6, coef: 2.2 }, { k: 'circles', cd: 9, n: 3, r: 4, delay: 2, coef: 1.4 }, { k: 'adds', at: [.5], type: 'skelett', n: 3 }, { k: 'enrage', at: .2 }] },
  // Dungeon: Frostzitadelle
  frostkultist: { name: 'Frostkultist', model: 'humanoid', c1: 0x2a4a8a, c2: 0xc8d8f8, skin: 0xd8b898, robe: true, hood: true, speed: 5.5, atkCd: 2.6, ranged: { range: 18, proj: 'frost' }, drop: 'Gefrorene Rune' },
  eiswaechter:  { name: 'Eiswächter', model: 'golem', c1: 0x7ab0d8, c2: 0xe8f8ff, size: 1.3, speed: 4.5, atkCd: 2.6, drop: 'Ewiges Eis' },
  kryonis:      { name: 'Kryonis der Eisbrecher', model: 'golem', c1: 0x5a8ab8, c2: 0xd8f0ff, size: 3, speed: 4.5, atkCd: 2.6, hpMul: 1.1, dmgMul: 1.3,
                  abil: [{ k: 'circles', cd: 7, n: 3, r: 4.5, delay: 2, coef: 1.6 }, { k: 'nova', cd: 16, r: 10, delay: 2.8, coef: 2.4 }] },
  hrimgar:      { name: 'Hrimgar der Frostwächter', model: 'humanoid', c1: 0x9ac8f0, c2: 0x2a3a6a, skin: 0xb8d8f0, crown: true, weapon: 'axe', fur: true, size: 2.8, speed: 6, atkCd: 2.2, hpMul: 1.4, dmgMul: 1.4,
                  abil: [{ k: 'circles', cd: 6, n: 3, r: 4.5, delay: 1.8, coef: 1.6 }, { k: 'nova', cd: 14, r: 11, delay: 2.8, coef: 2.6 }, { k: 'adds', at: [.66, .33], type: 'frostkultist', n: 2 }, { k: 'enrage', at: .2 }] },
};
const BOSS_HP = { base: 7, perPlayer: 4 };  // Dungeon-Boss: hp = mobHp * hpMul * (base + perPlayer*Spieler)

// ---------------- Gebiete ----------------
const ZONES = {
  eichental:  { name: 'Eichental', lvl: '1-6', sky: 0x8fc7ff, fog: [60, 150], grass: [0x5fa83a, 0x4a8f2e] },
  nebelsumpf: { name: 'Nebelsumpf', lvl: '6-11', sky: 0x8a9a88, fog: [25, 95], grass: [0x4a6a34, 0x3a5228] },
  glutberge:  { name: 'Glutberge', lvl: '11-16', sky: 0xc8806a, fog: [40, 130], grass: [0x9a6a4a, 0x7a4e3a] },
  frostgipfel:{ name: 'Frostgipfel', lvl: '15-20', sky: 0xc8d8f0, fog: [35, 120], grass: [0xe0e8f0, 0xc8d4e0] },
  kueste:     { name: 'Sonnenküste', lvl: '1-6', sky: 0x9fd0ff, fog: [60, 160], grass: [0xd8c890, 0xc8b878] },
  moderhoehle:{ name: 'Moderhöhle', lvl: '9-11', sky: 0x1a1420, fog: [10, 55], dungeon: true },
  frostzitadelle: { name: 'Frostzitadelle', lvl: '19-20', sky: 0x1a2030, fog: [12, 60], dungeon: true },
};
const WORLD_R = 330;
const CAMPS = {
  eichenhain: { name: 'Eichenhain', x: 0, z: 0 },
  moorwacht:  { name: 'Moorwacht', x: 0, z: -228 },
  glutfeste:  { name: 'Glutfeste', x: 228, z: 0 },
  frosthof:   { name: 'Frosthof', x: -228, z: 0 },
};
// Seen und Lava-Becken {x, z, r, kind}
const POOLS = [
  { x: 55, z: 55, r: 16, kind: 'water' }, { x: -100, z: 30, r: 12, kind: 'water' },
  { x: -50, z: -230, r: 18, kind: 'water' }, { x: 45, z: -250, r: 14, kind: 'water' }, { x: -20, z: -290, r: 12, kind: 'water' }, { x: 70, z: -190, r: 10, kind: 'water' },
  { x: 260, z: 40, r: 12, kind: 'lava' }, { x: 200, z: -100, r: 10, kind: 'lava' }, { x: 300, z: -30, r: 9, kind: 'lava' },
  { x: -260, z: -40, r: 12, kind: 'ice' }, { x: -180, z: 90, r: 9, kind: 'ice' },
];
// Gegnergebiete: n Gegner im Kreis (x,z,r), Stufen lvl[0]..lvl[1]
const SPAWNS = [
  { type: 'schleim', x: 25, z: -45, r: 22, n: 10, lvl: [1, 2] },
  { type: 'schleim', x: -42, z: 32, r: 18, n: 8, lvl: [1, 2] },
  { type: 'waldwolf', x: -75, z: -40, r: 28, n: 10, lvl: [2, 4] },
  { type: 'waldwolf', x: 80, z: -15, r: 22, n: 8, lvl: [2, 3] },
  { type: 'wildschwein', x: 60, z: -85, r: 24, n: 9, lvl: [3, 4] },
  { type: 'wildschwein', x: -60, z: 95, r: 20, n: 7, lvl: [4, 5] },
  { type: 'wegelagerer', x: 100, z: 90, r: 20, n: 9, lvl: [4, 6] },
  { type: 'grauzahn', x: -100, z: -100, r: 2, n: 1, lvl: [6, 6] },
  { type: 'sumpfkroete', x: -55, z: -180, r: 28, n: 10, lvl: [6, 7] },
  { type: 'sumpfkroete', x: 65, z: -205, r: 24, n: 8, lvl: [6, 8] },
  { type: 'irrlicht', x: -85, z: -265, r: 28, n: 10, lvl: [7, 8] },
  { type: 'sumpftroll', x: 75, z: -280, r: 24, n: 8, lvl: [8, 10] },
  { type: 'glutechse', x: 180, z: -65, r: 28, n: 10, lvl: [11, 12] },
  { type: 'glutechse', x: 190, z: 75, r: 24, n: 8, lvl: [11, 12] },
  { type: 'feuerkultist', x: 280, z: 70, r: 24, n: 10, lvl: [12, 13] },
  { type: 'lavagolem', x: 285, z: -75, r: 24, n: 8, lvl: [13, 14] },
  { type: 'magmor', x: 310, z: 10, r: 2, n: 1, lvl: [15, 15] },
  { type: 'eiswolf', x: -185, z: 70, r: 28, n: 10, lvl: [15, 16] },
  { type: 'eiswolf', x: -190, z: -70, r: 24, n: 8, lvl: [15, 16] },
  { type: 'frostbestie', x: -280, z: 75, r: 24, n: 8, lvl: [17, 18] },
  { type: 'eisgolem', x: -280, z: -85, r: 24, n: 8, lvl: [18, 19] },
];
// Sammel-Objekte (leuchten, mit Klick einsammeln)
const GATHER = [
  { item: 'Kohlkopf', model: 'kohl', x: 38, z: 30, r: 12, n: 14 },
  { item: 'Moorkraut', model: 'kraut', x: -25, z: -215, r: 30, n: 16 },
  { item: 'Glutkristall', model: 'kristall', x: 250, z: -30, r: 28, n: 14 },
  { item: 'Eisblume', model: 'eisblume', x: -250, z: 15, r: 30, n: 14 },
];

// ---------------- Dungeons ----------------
// Räume in Zellen (je 4 Weltpixel), Gänge verbinden die Räume der Reihe nach.
const CELL = 4;
const DUNGEONS = {
  moderhoehle: { zone: 'moderhoehle', name: 'Moderhöhle', ox: 2000, oz: 0, lvl: 10, w: 40, h: 46,
    door: { x: 0, z: -312 }, wall: 0x4a3e3a, floor: 0x3a302c, torch: 0x8a4ad8,
    rooms: [
      { x: 2, z: 2, w: 7, h: 7, start: true },
      { x: 14, z: 2, w: 10, h: 8, mobs: [['hoehlenspinne', 3], ['skelett', 2]] },
      { x: 28, z: 4, w: 9, h: 9, mobs: [['skelett', 3], ['hoehlenspinne', 2]] },
      { x: 26, z: 18, w: 11, h: 11, boss: 'vexa' },
      { x: 10, z: 18, w: 10, h: 9, mobs: [['hoehlenspinne', 2], ['skelett', 3]] },
      { x: 3, z: 32, w: 10, h: 10, mobs: [['skelett', 3], ['skelett', 2]] },
      { x: 20, z: 33, w: 14, h: 11, boss: 'morak', end: true },
    ] },
  frostzitadelle: { zone: 'frostzitadelle', name: 'Frostzitadelle', ox: 3000, oz: 0, lvl: 20, w: 44, h: 46,
    door: { x: -316, z: 0 }, wall: 0x8aa8c8, floor: 0x5a6a80, torch: 0x7ad8f8,
    rooms: [
      { x: 2, z: 2, w: 7, h: 7, start: true },
      { x: 14, z: 2, w: 11, h: 9, mobs: [['frostkultist', 2], ['eiswaechter', 2]] },
      { x: 30, z: 2, w: 10, h: 10, mobs: [['eiswaechter', 3], ['frostkultist', 2]] },
      { x: 28, z: 17, w: 13, h: 12, boss: 'kryonis' },
      { x: 12, z: 18, w: 10, h: 10, mobs: [['frostkultist', 3], ['eiswaechter', 2]] },
      { x: 2, z: 32, w: 10, h: 10, mobs: [['eiswaechter', 2], ['frostkultist', 3]] },
      { x: 20, z: 32, w: 16, h: 12, boss: 'hrimgar', end: true },
    ] },
};
const DUNGEON_RESET = 90;   // Sekunden ohne Spieler, dann wird der Dungeon zurückgesetzt

// ---------------- NPCs ----------------
const NPCS = [
  { id: 'brandt', name: 'Hauptmann Brandt', title: 'Wache', x: 6, z: -10, look: 'guard' },
  { id: 'hilde', name: 'Bäuerin Hilde', title: '', x: 17, z: 15, look: 'farmer' },
  { id: 'olvar', name: 'Magister Olvar', title: 'Gelehrter', x: -12, z: -4, look: 'mage' },
  { id: 'wenna', name: 'Jägerin Wenna', title: '', x: -16, z: 14, look: 'ranger' },
  { id: 'tobin', name: 'Tobin', title: 'Händler', x: 12, z: 6, look: 'merchant', vendor: 'potions' },
  { id: 'grete', name: 'Grete', title: 'Schmiedin', x: -6, z: 16, look: 'smith', vendor: 'gear' },
  { id: 'rolf', name: 'Rolf', title: 'Stallmeister', x: 18, z: -6, look: 'farmer', vendor: 'mount' },
  { id: 'sela', name: 'Kommandantin Sela', title: 'Moorwacht', x: 4, z: -234, look: 'guard' },
  { id: 'morla', name: 'Kräuterhexe Morla', title: '', x: -8, z: -222, look: 'witch' },
  { id: 'fenn', name: 'Späher Fenn', title: '', x: 14, z: -225, look: 'ranger' },
  { id: 'mara', name: 'Mara', title: 'Händlerin', x: -14, z: -230, look: 'merchant', vendor: 'potions' },
  { id: 'durgan', name: 'Feldherr Durgan', title: 'Glutfeste', x: 234, z: -6, look: 'guard' },
  { id: 'ysra', name: 'Alchemistin Ysra', title: '', x: 222, z: 10, look: 'mage' },
  { id: 'kolm', name: 'Kolm', title: 'Schmied', x: 229, z: 13, look: 'smith', vendor: 'gear' },
  { id: 'jarla', name: 'Jarla Eisherz', title: 'Frosthof', x: -234, z: 6, look: 'guard' },
  { id: 'olaf', name: 'Eremit Olaf', title: '', x: -224, z: -15, look: 'witch' },
  { id: 'sigrun', name: 'Sigrun', title: 'Händlerin', x: -232, z: -16, look: 'merchant', vendor: 'gear' },
];

// ---------------- Quests ----------------
// kill: {type, n}  collect: {item, n, from (Gegnertyp) oder gather}  talk: {npc}
const QUESTS = [
  { id: 'q1', name: 'Schleimplage', giver: 'brandt', lvl: 1, kill: { type: 'schleim', n: 6 }, area: [25, -45, 25],
    text: 'Abenteurer! Gerade recht. Schleime kriechen aus dem Wald und verkleben unsere Felder. Vernichte sechs von ihnen nördlich des Dorfes.', done: 'Gut gemacht. Die Felder sind wieder sicher – fürs Erste.', xp: 110, gold: 5 },
  { id: 'q3', name: 'Verlorene Ernte', giver: 'hilde', lvl: 1, collect: { item: 'Kohlkopf', n: 6, gather: true }, area: [38, 30, 14],
    text: 'Der Sturm hat meine Kohlköpfe übers ganze Feld verstreut. Sammelst du mir sechs Stück ein? Sie liegen östlich vom Dorf.', done: 'Ach, wunderbar! Heute Abend gibt es Kohlsuppe.', xp: 110, gold: 4, item: 'Beine' },
  { id: 'q5', name: 'Schleimproben', giver: 'olvar', lvl: 2, collect: { item: 'Schleimkern', n: 5, from: 'schleim', chance: .6 }, area: [-42, 32, 20],
    text: 'Faszinierend, diese Schleime! Bring mir fünf Schleimkerne. Die Schleime westlich vom Dorf tragen sie in sich.', done: 'Ausgezeichnet! Diese Proben werden meine Forschung voranbringen.', xp: 160, gold: 6, item: 'Kopf' },
  { id: 'q2', name: 'Wölfe vor dem Tor', giver: 'brandt', lvl: 2, after: 'q1', kill: { type: 'waldwolf', n: 7 }, area: [-75, -40, 28],
    text: 'Die Waldwölfe werden immer dreister. Im Westen streifen ganze Rudel umher. Dünne sie aus.', done: 'Die Wachen schlafen heute ruhiger. Danke.', xp: 200, gold: 8, item: 'Brust' },
  { id: 'q4', name: 'Wildschweinplage', giver: 'hilde', lvl: 3, after: 'q3', kill: { type: 'wildschwein', n: 6 }, collect: { item: 'Hauer', n: 4, from: 'wildschwein', chance: .5 }, area: [60, -85, 25],
    text: 'Wildschweine wühlen meine Äcker im Nordosten um! Erlege sechs und bring mir vier Hauer als Beweis.', done: 'Mit den Hauern mache ich mir einen hübschen Zaunschmuck. Hier, für dich.', xp: 260, gold: 10, item: 'Waffe' },
  { id: 'q6', name: 'Wegelagerer', giver: 'brandt', lvl: 4, after: 'q2', kill: { type: 'wegelagerer', n: 8 }, area: [100, 90, 22],
    text: 'Im Südosten haben Wegelagerer ein Lager aufgeschlagen und überfallen Händler. Mach dem ein Ende.', done: 'Die Händler werden es dir danken. Und ich auch.', xp: 340, gold: 14, item: 'Hände' },
  { id: 'q7', name: 'Grauzahn', giver: 'wenna', lvl: 5, kill: { type: 'grauzahn', n: 1 }, area: [-100, -100, 12], group: true,
    text: 'Ein riesiger grauer Wolf führt die Rudel an. Grauzahn. Er haust tief im Nordwesten. Nimm Freunde mit – allein ist er kaum zu schaffen.', done: 'Grauzahn ist tot? Du bist wahrlich ein Held. Nimm das.', xp: 500, gold: 25, item: 'Waffe', rar: 3 },
  { id: 'q8', name: 'Brief nach Moorwacht', giver: 'brandt', lvl: 5, after: 'q6', talk: { npc: 'sela' }, area: [0, -228, 10],
    text: 'Kommandantin Sela in Moorwacht braucht Verstärkung. Bring ihr diesen Brief. Folge dem Weg nach Norden in den Nebelsumpf.', done: 'Ein Brief von Brandt? Und Verstärkung dazu. Willkommen in Moorwacht.', xp: 300, gold: 10 },
  { id: 'q9', name: 'Krötenplage', giver: 'sela', lvl: 6, kill: { type: 'sumpfkroete', n: 8 }, area: [-55, -180, 28],
    text: 'Riesige Sumpfkröten fressen unsere Vorräte. Erledige acht von ihnen südwestlich vom Lager.', done: 'Weniger Kröten, mehr Brot. So mag ich das.', xp: 450, gold: 16, item: 'Füße' },
  { id: 'q10', name: 'Moorkraut', giver: 'morla', lvl: 6, collect: { item: 'Moorkraut', n: 7, gather: true }, area: [-25, -215, 30],
    text: 'Hihi, ein frisches Gesicht! Sammle mir sieben Moorkraut. Es leuchtet im Nebel westlich von hier.', done: 'Riecht herrlich modrig! Genau richtig für meinen Trank.', xp: 450, gold: 14, item: 'Schmuck' },
  { id: 'q11', name: 'Irrlichter', giver: 'morla', lvl: 7, after: 'q10', kill: { type: 'irrlicht', n: 7 }, collect: { item: 'Glimmstaub', n: 5, from: 'irrlicht', chance: .6 }, area: [-85, -265, 28],
    text: 'Die Irrlichter im Nordwesten locken Wanderer in den Tod. Lösche sieben und bring mir ihren Glimmstaub.', done: 'Oh, wie das glitzert! Du hast was gut bei mir.', xp: 600, gold: 20, item: 'Brust' },
  { id: 'q12', name: 'Trollspuren', giver: 'sela', lvl: 8, after: 'q9', kill: { type: 'sumpftroll', n: 6 }, area: [75, -280, 24],
    text: 'Sumpftrolle sammeln sich im Nordosten. Wenn sie angreifen, fällt Moorwacht. Schlag zuerst zu.', done: 'Die Trolle ziehen sich zurück. Gut gekämpft, Soldat.', xp: 750, gold: 26, item: 'Waffe' },
  { id: 'q13', name: 'Die Moderhöhle', giver: 'fenn', lvl: 9, kill: { type: 'morak', n: 1 }, area: [0, -312, 8], group: true,
    text: 'Im Norden liegt die Moderhöhle. Dort erhebt Knochenfürst Morak die Toten. Sucht ihn in der Tiefe und vernichtet ihn. Geht als Gruppe!', done: 'Morak ist gefallen! Die Toten ruhen wieder. Nimm dies als Dank.', xp: 1400, gold: 50, item: 'Brust', rar: 3 },
  { id: 'q14', name: 'Bericht an die Glutfeste', giver: 'sela', lvl: 10, after: 'q12', talk: { npc: 'durgan' }, area: [228, 0, 10],
    text: 'Feldherr Durgan in der Glutfeste braucht jeden Kämpfer. Reise nach Osten in die Glutberge.', done: 'Sela schickt dich? Gut. Hier brennt die Luft – im wahrsten Sinne.', xp: 500, gold: 15 },
  { id: 'q15', name: 'Echsenjagd', giver: 'durgan', lvl: 11, kill: { type: 'glutechse', n: 8 }, area: [180, -65, 28],
    text: 'Glutechsen fressen sich durch unsere Vorräte. Erlege acht im Nordwesten.', done: 'Ihre Schuppen glühen noch. Gute Arbeit.', xp: 900, gold: 30, item: 'Kopf' },
  { id: 'q17', name: 'Glutkristalle', giver: 'ysra', lvl: 11, collect: { item: 'Glutkristall', n: 7, gather: true }, area: [250, -30, 28],
    text: 'Für meine Tränke brauche ich Glutkristalle. Sie wachsen nördlich der Feste aus dem Fels.', done: 'Herrlich heiß! Vorsicht, nicht anfassen. Ach, zu spät.', xp: 900, gold: 28, item: 'Hände' },
  { id: 'q16', name: 'Kultisten', giver: 'durgan', lvl: 12, after: 'q15', kill: { type: 'feuerkultist', n: 8 }, area: [280, 70, 24],
    text: 'Feuerkultisten beten im Südosten zu einem Glutfürsten. Beende ihre Rituale.', done: 'Das Feuer ihrer Rituale ist erloschen. Fürs Erste.', xp: 1100, gold: 36, item: 'Beine' },
  { id: 'q18', name: 'Lavagolems', giver: 'ysra', lvl: 13, after: 'q17', kill: { type: 'lavagolem', n: 6 }, collect: { item: 'Magmakern', n: 4, from: 'lavagolem', chance: .6 }, area: [285, -75, 24],
    text: 'Die Lavagolems im Nordosten tragen Magmakerne in sich. Ich brauche vier davon.', done: 'Damit kann ich arbeiten! Hier, deine Belohnung.', xp: 1250, gold: 40, item: 'Waffe' },
  { id: 'q19', name: 'Magmor', giver: 'durgan', lvl: 14, after: 'q16', kill: { type: 'magmor', n: 1 }, area: [310, 10, 12], group: true,
    text: 'Magmor der Glutfürst ist erwacht – am äußersten Rand der Berge. Er ist gewaltig. Sammle eine Gruppe!', done: 'Magmor ist besiegt! Die Berge atmen auf. Nimm diese Waffe, du hast sie dir verdient.', xp: 2200, gold: 80, item: 'Waffe', rar: 3 },
  { id: 'q20', name: 'Nach Frosthof', giver: 'durgan', lvl: 15, after: 'q18', talk: { npc: 'jarla' }, area: [-228, 0, 10],
    text: 'Jarla Eisherz in Frosthof bittet um Hilfe. Der Weg führt durch Eichental nach Westen in die Frostgipfel.', done: 'Ein Kämpfer aus dem Süden! Wärm dich am Feuer auf, dann reden wir.', xp: 800, gold: 25 },
  { id: 'q21', name: 'Eiswölfe', giver: 'jarla', lvl: 15, kill: { type: 'eiswolf', n: 8 }, area: [-185, 70, 28],
    text: 'Eiswölfe reißen unser Vieh. Jag acht von ihnen im Südosten.', done: 'Ihre Felle halten uns den Winter warm. Danke.', xp: 1400, gold: 45, item: 'Füße' },
  { id: 'q23', name: 'Eisblumen', giver: 'olaf', lvl: 16, collect: { item: 'Eisblume', n: 7, gather: true }, area: [-250, 15, 30],
    text: 'Eisblumen blühen nur hier oben. Pflück mir sieben – vorsichtig, sie zerbrechen leicht.', done: 'Wunderschön. Und so kalt. Hab Dank, Wanderer.', xp: 1400, gold: 42, item: 'Schmuck' },
  { id: 'q22', name: 'Frostbestien', giver: 'jarla', lvl: 17, after: 'q21', kill: { type: 'frostbestie', n: 6 }, area: [-280, 75, 24],
    text: 'Frostbestien kommen aus den Bergen im Südwesten. Treib sie zurück.', done: 'Die Bestien fliehen in die Berge. Du bist stark.', xp: 1700, gold: 55, item: 'Brust' },
  { id: 'q24', name: 'Eisgolems', giver: 'olaf', lvl: 18, after: 'q23', kill: { type: 'eisgolem', n: 6 }, area: [-280, -85, 24],
    text: 'Eisgolems wandern im Nordwesten. Etwas Altes hat sie erweckt. Zerschlag sechs davon.', done: 'Die Kälte weicht ein wenig. Etwas regt sich in der Zitadelle...', xp: 1900, gold: 60, item: 'Kopf' },
  { id: 'q25', name: 'Die Frostzitadelle', giver: 'jarla', lvl: 19, after: 'q22', kill: { type: 'hrimgar', n: 1 }, area: [-316, 0, 8], group: true,
    text: 'Ganz im Westen steht die Frostzitadelle. Hrimgar der Frostwächter will das ganze Land einfrieren. Stellt euch ihm – als Gruppe!', done: 'Hrimgar ist gefallen! Das Land ist gerettet. Du bist ein Held von Soqa. Nimm diese Waffe – sie ist legendär.', xp: 4000, gold: 150, item: 'Waffe', rar: 4 },
];

// ---------------- Gegenstände ----------------
const SLOTS = ['Waffe', 'Kopf', 'Brust', 'Hände', 'Beine', 'Füße', 'Schmuck'];
const RARITY = [
  { name: 'Schrott', color: '#9d9d9d', mul: 0 },
  { name: 'Gewöhnlich', color: '#ffffff', mul: 1 },
  { name: 'Selten', color: '#1eff00', mul: 1.35 },
  { name: 'Rar', color: '#2a8aff', mul: 1.7 },
  { name: 'Episch', color: '#b84aff', mul: 2.2 },
];
const ITEM_NAMES = {
  Waffe: { krieger: ['Schwert', 'Breitschwert', 'Langschwert', 'Klinge'], magier: ['Stab', 'Zauberstab', 'Runenstab'], priester: ['Streitkolben', 'Lichtstab', 'Hammer'], jaeger: ['Bogen', 'Langbogen', 'Kurzbogen'] },
  Kopf: { Platte: 'Helm', Stoff: 'Kapuze', Leder: 'Lederkappe' },
  Brust: { Platte: 'Brustplatte', Stoff: 'Robe', Leder: 'Lederwams' },
  Hände: { Platte: 'Panzerhandschuhe', Stoff: 'Handschuhe', Leder: 'Lederhandschuhe' },
  Beine: { Platte: 'Beinschienen', Stoff: 'Hose', Leder: 'Lederhose' },
  Füße: { Platte: 'Eisenstiefel', Stoff: 'Sandalen', Leder: 'Lederstiefel' },
  Schmuck: ['Ring', 'Amulett', 'Talisman'],
};
const ITEM_PREFIX = ['des Rekruten', 'des Wanderers', 'des Kämpfers', 'des Veteranen', 'des Champions', 'des Meisters'];
const ITEM_SUFFIX = ['des Bären', 'des Adlers', 'des Wolfs', 'der Flamme', 'des Frosts', 'des Lichts', 'der Eiche', 'des Sturms'];
const EPIC_NAMES = { krieger: 'Frostbrecher', magier: 'Stab des Ewigen Winters', priester: 'Morgenröte', jaeger: 'Hrimgars Sehne' };
const LOOT = { gold: .9, itemChance: .1, junkChance: .3, eliteItem: .3, rar: [0, .6, .36, .04] };
const SHOP_POTIONS = [
  { id: 'trank_hp', name: 'Heiltrank', price: l => 2 + l, desc: 'Heilt 40% deines Lebens.' },
  { id: 'trank_mp', name: 'Manatrank', price: l => 2 + l, desc: 'Füllt 40% deiner Ressource auf.' },
];
const gearPrice = (item) => Math.round(item.lvl * (item.rar === 2 ? 4 : 2) + 3);
const sellPrice = (item) => Math.max(1, Math.round((item.lvl || 1) * (1 + (item.rar || 0)) * .5));

// Aussehen beim Erstellen
const SKIN = [0xf0c8a0, 0xd8a878, 0xa87850, 0x6a4a30];
const HAIR = [0x3a2414, 0x8a5a2a, 0xe8c060, 0xc84a1a, 0x1a1a1a, 0xd8d8d8];
