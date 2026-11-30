// Gebäude-Set aus SpriteCook zerschneiden: verschwommenen Hintergrund entfernen, 3x3 Gebäude einzeln speichern
// node tools/cut-buildings.js <quelle.png> <zielordner> [schwelle]
const { readPNG, writePNG } = require('./png.js');
const [src, out, thrArg] = process.argv.slice(2);
const THR = +(thrArg || 14);
const im = readPNG(src), { w, h, d } = im;
const lum = new Float32Array(w * h);
for (let i = 0; i < w * h; i++) lum[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
// Unruhe: größter Farbsprung zu Nachbarn im Umkreis von 1
const rough = new Float32Array(w * h);
for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
  const i = y * w + x; let m = 0;
  for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) {
    const dd = Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2]);
    if (dd > m) m = dd;
  }
  rough[i] = m;
}
// Vom Rand aus alles Glatte als Hintergrund fluten
const bg = new Uint8Array(w * h), st = [];
for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); }
for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
while (st.length) {
  const i = st.pop(); if (bg[i]) continue;
  if (rough[i] > THR) continue;
  bg[i] = 1;
  const x = i % w, y = (i / w) | 0;
  if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (y > 0) st.push(i - w); if (y < h - 1) st.push(i + w);
}
// Säubern: kleine Inseln im Hintergrund entfernen, Rand um 1 Pixel abtragen (weicher Saum)
const keep = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) keep[i] = bg[i] ? 0 : 1;
const ero = new Uint8Array(keep);
for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (keep[i] && (!keep[i - 1] || !keep[i + 1] || !keep[i - w] || !keep[i + w])) ero[i] = 0; }
// Pro Zelle die zusammenhängenden Teile suchen (nur innerhalb der Zelle), große behalten
const cell = Math.floor(w / 3);
const files = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const cx0 = c * cell, cy0 = r * cell, cx1 = c === 2 ? w : cx0 + cell, cy1 = r === 2 ? h : cy0 + cell;
  const lab = new Int32Array(w * h), sizes = [0];
  let L = 0;
  for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) {
    const s = y * w + x; if (!ero[s] || lab[s]) continue;
    L++; let n = 0; const q = [s]; lab[s] = L;
    while (q.length) { const i = q.pop(); n++; const xx = i % w, yy = (i / w) | 0;
      for (const [j, ok] of [[i - 1, xx > cx0], [i + 1, xx < cx1 - 1], [i - w, yy > cy0], [i + w, yy < cy1 - 1]]) if (ok && ero[j] && !lab[j]) { lab[j] = L; q.push(j); } }
    sizes.push(n);
  }
  const maxS = Math.max(...sizes);
  // Hauptgebäude + Teile, die mindestens 2 % so groß sind und nicht am Zellrand kleben (Schnipsel der Nachbarn)
  const touches = new Set();
  for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) if ((x === cx0 || x === cx1 - 1 || y === cy0 || y === cy1 - 1) && lab[y * w + x]) touches.add(lab[y * w + x]);
  const big = []; for (let l = 1; l <= L; l++) if (sizes[l] === maxS || (sizes[l] > maxS * .02 && !touches.has(l))) big.push(l);
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) if (big.includes(lab[y * w + x])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const ow = x1 - x0 + 1, oh = y1 - y0 + 1, o = Buffer.alloc(ow * oh * 4);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * w + x, k = ((y - y0) * ow + (x - x0)) * 4;
    if (!big.includes(lab[i])) continue;
    o[k] = d[i * 4]; o[k + 1] = d[i * 4 + 1]; o[k + 2] = d[i * 4 + 2]; o[k + 3] = 255;
  }
  const name = out + '/gebaeude_' + (r * 3 + c + 1) + '.png';
  writePNG(name, { w: ow, h: oh, d: o }); files.push(name + ' ' + ow + 'x' + oh);
}
console.log(files.join('\n'));
