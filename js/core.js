// Mathe, Zufall, Rauschen, Eingabe, kleine HTML-Helfer
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function hashStr(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// Werte-Rauschen (für alle Spieler gleich)
function hash2(x, z) { let h = Math.imul((x | 0) + 9173, 374761393) + Math.imul((z | 0) - 4271, 668265263) + 1013904223; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
function fbm(x, z) { return noise2(x, z) * .6 + noise2(x * 2.1, z * 2.1) * .28 + noise2(x * 4.3, z * 4.3) * .12; }

// ---------- HTML ----------
const $ = id => document.getElementById(id);
function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = n => '#' + n.toString(16).padStart(6, '0');
function fmtGold(g) { return `<span class="gold">${Math.floor(g)} G</span>`; }

function toast(text, color = '#ffd84a', big = false) {
  const d = h('div', 'toast' + (big ? ' big' : ''), esc(text));
  d.style.color = color;
  $('toasts').appendChild(d);
  setTimeout(() => d.classList.add('fade'), big ? 2600 : 1800);
  setTimeout(() => d.remove(), big ? 3400 : 2600);
}
function chatLine(text, color = '#e8e0ff') {
  const box = $('chatlog'); if (!box) return;
  const d = h('div', null, text); d.style.color = color;
  box.appendChild(d);
  while (box.children.length > 60) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}

// ---------- Eingabe ----------
const KEYS = {};
const MOUSE = { x: 0, y: 0, l: false, r: false, moved: 0 };
function typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
