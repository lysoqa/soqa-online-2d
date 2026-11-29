// Töne und Musik, alles im Code erzeugt
const SFX = { ctx: null, master: null, music: null, vol: 0.5, musicVol: 0.35, zone: null, nextNote: 0, step: 0 };
function audioInit() {
  if (SFX.ctx) return;
  try {
    SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    SFX.master = SFX.ctx.createGain(); SFX.master.gain.value = SFX.vol; SFX.master.connect(SFX.ctx.destination);
    SFX.music = SFX.ctx.createGain(); SFX.music.gain.value = SFX.musicVol * .25; SFX.music.connect(SFX.master);
  } catch (e) { SFX.ctx = null; }
}
function setVolume(v, m) {
  SFX.vol = v; SFX.musicVol = m;
  if (SFX.master) { SFX.master.gain.value = v; SFX.music.gain.value = m * .25; }
}
function tone(freq, dur, type = 'square', vol = .2, slide = 0, delay = 0, dest) {
  if (!SFX.ctx) return;
  const t = SFX.ctx.currentTime + delay;
  const o = SFX.ctx.createOscillator(), g = SFX.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(dest || SFX.master); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol = .2, freq = 1200, delay = 0) {
  if (!SFX.ctx) return;
  const t = SFX.ctx.currentTime + delay, n = Math.floor(SFX.ctx.sampleRate * dur);
  const buf = SFX.ctx.createBuffer(1, n, SFX.ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = SFX.ctx.createBufferSource(); s.buffer = buf;
  const f = SFX.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = SFX.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(SFX.master); s.start(t);
}
const SOUNDS = {
  hit: () => { noise(.12, .25, 900); tone(140, .1, 'square', .1, -60); },
  hitMe: () => { noise(.15, .2, 500); tone(110, .15, 'sawtooth', .12, -50); },
  swing: () => noise(.1, .12, 2500),
  fire: () => { noise(.35, .2, 700); tone(220, .3, 'sawtooth', .08, -120); },
  frost: () => { tone(1200, .25, 'triangle', .12, -600); tone(1600, .2, 'sine', .08, -800, .03); },
  arcane: () => tone(700, .15, 'sine', .12, 300),
  holy: () => { tone(880, .3, 'sine', .12, 0); tone(1320, .3, 'sine', .08, 0, .05); },
  arrow: () => { noise(.08, .15, 4000); tone(500, .08, 'triangle', .06, 400); },
  heal: () => { tone(660, .25, 'sine', .12, 200); tone(990, .3, 'sine', .1, 200, .08); },
  cast: () => tone(440, .2, 'sine', .06, 220),
  death: () => { tone(300, .5, 'sawtooth', .15, -250); },
  loot: () => { tone(1200, .08, 'square', .08); tone(1600, .1, 'square', .08, 0, .06); },
  coin: () => { tone(1800, .06, 'square', .06); tone(2400, .1, 'square', .05, 0, .05); },
  quest: () => { [523, 659, 784].forEach((f, i) => tone(f, .25, 'triangle', .14, 0, i * .09)); },
  questDone: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .35, 'triangle', .15, 0, i * .1)); },
  level: () => { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .45, 'square', .1, 0, i * .08)); },
  boom: () => { noise(.6, .35, 400); tone(80, .5, 'sawtooth', .2, -40); },
  click: () => tone(900, .05, 'square', .05),
  error: () => tone(160, .15, 'square', .08),
  warn: () => { tone(330, .2, 'sawtooth', .1); tone(330, .2, 'sawtooth', .1, 0, .25); },
};
function sfx(name) { if (SOUNDS[name]) SOUNDS[name](); }

// --- Musik: ruhige Melodie, Tonleiter je nach Gebiet ---
const SCALES = {
  eichental: [0, 2, 4, 7, 9], kueste: [0, 2, 4, 7, 9], nebelsumpf: [0, 3, 5, 7, 10], glutberge: [0, 1, 4, 5, 7, 8],
  frostgipfel: [0, 2, 3, 7, 8], moderhoehle: [0, 1, 3, 6, 7], frostzitadelle: [0, 2, 3, 6, 7], menu: [0, 2, 4, 7, 9],
};
const ROOTS = { eichental: 196, kueste: 220, nebelsumpf: 174, glutberge: 165, frostgipfel: 220, moderhoehle: 147, frostzitadelle: 165, menu: 196 };
function musicTick(zone) {
  if (!SFX.ctx || SFX.musicVol <= 0) return;
  const now = SFX.ctx.currentTime;
  if (SFX.nextNote < now) SFX.nextNote = now + .1;
  while (SFX.nextNote < now + .3) {
    const sc = SCALES[zone] || SCALES.menu, root = ROOTS[zone] || 196, st = SFX.step++;
    const t = SFX.nextNote - now;
    if (st % 16 === 0) { const f = root / 2 * Math.pow(2, sc[(st / 16 | 0) % 3 * 2 % sc.length] / 12); tone(f, 3.2, 'triangle', .35, 0, t, SFX.music); tone(f * 1.5, 3.2, 'sine', .15, 0, t, SFX.music); }
    if (Math.random() < .45) {
      const deg = sc[Math.floor(Math.random() * sc.length)], oct = Math.random() < .3 ? 2 : 1;
      tone(root * oct * Math.pow(2, deg / 12), .6, 'sine', .22, 0, t, SFX.music);
    }
    SFX.nextNote += .4;
  }
}
