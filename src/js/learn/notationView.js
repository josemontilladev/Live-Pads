// ─────────────────────────────────────────────────────────────────────────
// Dibujos de «Aprender» (SVG, sin dependencias; los mismos que GI App): pentagrama con clave
// de sol o de fa, ritmo escrito en una línea, tablatura, teclado y mástil (para responder)
// y medidor de frecuencias. Los glifos (claves, silencios, ♯) son de la fuente Noto Music.
// ─────────────────────────────────────────────────────────────────────────

const LETTER_OF = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARP_PC = new Set([1, 3, 6, 8, 10]);
const pc = (m) => ((m % 12) + 12) % 12;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Posición diatónica absoluta de una nota (Do central = 28). */
export const staffStep = (midi) => (Math.floor(midi / 12) - 1) * 7 + LETTER_OF[pc(midi)];
export const staffIsBass = (midis) => midis.length > 0 && midis.reduce((a, b) => a + b, 0) / midis.length < 57;

const glyph = (g, x, y, size, color, anchor = 'middle', baseline = 'central') => `<text x="${x}" y="${y}" font-family="NotoMusic, 'Noto Music', serif" font-size="${size}" fill="${color}" text-anchor="${anchor}" dominant-baseline="${baseline}">${g}</text>`;

/**
 * Pentagrama. midis: notas; chord: apiladas; colors: color por nota (null = normal); dim: sin notas.
 * → SVG (ancho 100 %, alto h).
 */
export function staffSvg(midis = [], { chord = false, colors = null, h = 150, w = 520, dim = false, bass = null } = {}) {
  const isBass = bass != null ? bass : staffIsBass(midis);
  const notes = dim ? [] : midis;
  const gap = h / 10.5, bottomY = h / 2 + gap * 2, bottomStep = isBass ? 18 : 30;
  const yOf = (step) => bottomY - (step - bottomStep) * gap / 2;
  const left = 14, right = w - 14;
  const ink = 'currentColor';
  let s = '';
  for (let i = 0; i < 5; i++) { const y = bottomY - i * gap; s += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.3"/>`; }
  // Clave (medidas de Noto Music: la espiral de sol rodea la 2.ª línea; los puntos de fa, la 4.ª).
  const clefSize = gap * (isBass ? 4.5 : 4.05);
  const clefBase = isBass ? (bottomY - 3 * gap) + 0.668 * clefSize - 0.0 : (bottomY - gap) + 0.251 * clefSize;
  s += glyph(isBass ? '&#x1D122;' : '&#x1D11E;', left + 4, clefBase, clefSize, ink, 'start', 'alphabetic');
  const x0 = left + 4 + clefSize * (isBass ? 0.62 : 0.5) + gap * 1.8;
  if (notes.length) {
    const headW = gap * 1.35, headH = gap * 0.98, usable = right - x0 - 10;
    const col = (i) => (colors && colors[i]) || ink;
    const ledger = (x, step) => {
      const top = bottomStep + 8; let out = '';
      if (step < bottomStep) for (let k = bottomStep - 2; k >= step; k -= 2) out += `<line x1="${x - headW * 0.95}" y1="${yOf(k)}" x2="${x + headW * 0.95}" y2="${yOf(k)}" stroke="${ink}" stroke-opacity=".5" stroke-width="1.3"/>`;
      else if (step > top) for (let k = top + 2; k <= step; k += 2) out += `<line x1="${x - headW * 0.95}" y1="${yOf(k)}" x2="${x + headW * 0.95}" y2="${yOf(k)}" stroke="${ink}" stroke-opacity=".5" stroke-width="1.3"/>`;
      return out;
    };
    const head = (cx, m, c, open, stem) => {
      const st = staffStep(m), y = yOf(st);
      let out = ledger(cx, st);
      out += `<ellipse cx="${cx}" cy="${y}" rx="${headW / 2}" ry="${headH / 2}" transform="rotate(-21.8 ${cx} ${y})" ${open ? `fill="none" stroke="${c}" stroke-width="2.1"` : `fill="${c}"`}/>`;
      if (stem) {
        const up = st < bottomStep + 4;
        out += up ? `<line x1="${cx + headW * 0.46}" y1="${y - 1}" x2="${cx + headW * 0.46}" y2="${y - gap * 3.4}" stroke="${c}" stroke-width="1.7"/>`
          : `<line x1="${cx - headW * 0.46}" y1="${y + 1}" x2="${cx - headW * 0.46}" y2="${y + gap * 3.4}" stroke="${c}" stroke-width="1.7"/>`;
      }
      if (SHARP_PC.has(pc(m))) out += glyph('&#x266F;', cx - headW * 0.5 - gap * 0.75, y, gap * 2.5, c);
      return out;
    };
    if (chord) {
      const cx = x0 + usable / 2;
      const order = notes.map((_, i) => i).sort((a, b) => notes[a] - notes[b]);
      let prev = null, shifted = false;
      for (const i of order) {
        const st = staffStep(notes[i]);
        let dx = 0;
        if (prev != null && st - prev <= 1 && !shifted) { dx = headW * 0.98; shifted = true; } else shifted = false;
        s += head(cx + dx, notes[i], col(i), true, false);
        prev = st;
      }
    } else {
      const n = notes.length;
      const step = n <= 1 ? 0 : Math.max(30, Math.min(62, usable / (n - 0.2)));
      const start = n <= 1 ? x0 + usable / 2 : x0 + (usable - step * (n - 1)) / 2;
      notes.forEach((m, i) => { s += head(start + i * step, m, col(i), false, true); });
    }
  }
  return `<svg class="ln-staff" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Pentagrama">${s}</svg>`;
}

/**
 * Ritmo escrito en una línea. events: [{ dur (semicorcheas: 16 redonda, 8 blanca, 6, 4 negra, 3, 2 corchea, 1), rest? }].
 * progress: 0..1 (línea de lectura) · colors por figura.
 */
export function rhythmSvg(events = [], { beats = 4, colors = null, progress = null, h = 120, w = 520, dim = false } = {}) {
  const ink = 'currentColor', base = dim ? 'currentColor' : 'currentColor';
  const lineY = h * 0.62, gap = h * 0.085, left = 10, right = w - 10;
  let s = `<line x1="${left}" y1="${lineY}" x2="${right}" y2="${lineY}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.3"/>`;
  s += `<line x1="${left}" y1="${lineY - gap * 2.6}" x2="${left}" y2="${lineY + gap * 2.6}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.3"/>`;
  s += `<line x1="${right}" y1="${lineY - gap * 2.6}" x2="${right}" y2="${lineY + gap * 2.6}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.3"/>`;
  s += `<text x="${left + 16}" y="${lineY - gap * 1.25}" font-size="${gap * 2.4}" font-weight="700" fill="${ink}" fill-opacity=".7" text-anchor="middle" dominant-baseline="central">${beats}</text>`;
  s += `<text x="${left + 16}" y="${lineY + gap * 1.25}" font-size="${gap * 2.4}" font-weight="700" fill="${ink}" fill-opacity=".7" text-anchor="middle" dominant-baseline="central">4</text>`;
  const x0 = left + 40, x1 = right - 12, total = beats * 4, unit = (x1 - x0) / total;
  const xOf = (t) => x0 + t * unit + unit * 0.5;
  const stemH = gap * 3.6, headW = gap * 1.45, headH = gap * 1.05;
  const starts = []; let t = 0; for (const e of events) { starts.push(t); t += e.dur; }
  const col = (i) => (colors && colors[i]) || base;
  const op = dim ? ' opacity=".25"' : '';
  const beamed = new Set();
  for (let b = 0; b < beats; b++) {
    const idx = events.map((e, i) => i).filter((i) => !events[i].rest && events[i].dur < 4 && Math.floor(starts[i] / 4) === b && starts[i] + events[i].dur <= (b + 1) * 4);
    if (idx.length < 2) continue;
    idx.forEach((i) => beamed.add(i));
    const sx = idx.map((i) => xOf(starts[i]) + headW * 0.42), top = lineY - stemH, c = col(idx[0]);
    s += `<line x1="${sx[0]}" y1="${top}" x2="${sx[sx.length - 1]}" y2="${top}" stroke="${c}" stroke-width="${gap * 0.55}"${op}/>`;
    idx.forEach((i, k) => {
      if (events[i].dur !== 1) return;
      const y2 = top + gap * 0.8;
      if (k + 1 < idx.length && events[idx[k + 1]].dur === 1) s += `<line x1="${sx[k]}" y1="${y2}" x2="${sx[k + 1]}" y2="${y2}" stroke="${c}" stroke-width="${gap * 0.55}"${op}/>`;
      else if (!(k > 0 && events[idx[k - 1]].dur === 1)) { const dir = k + 1 < idx.length ? 1 : -1; s += `<line x1="${sx[k]}" y1="${y2}" x2="${sx[k] + dir * unit * 0.7}" y2="${y2}" stroke="${c}" stroke-width="${gap * 0.55}"${op}/>`; }
    });
  }
  events.forEach((e, i) => {
    const x = xOf(starts[i]), c = col(i);
    if (e.rest) {
      const g = e.dur >= 16 ? '&#x1D13B;' : e.dur >= 6 ? '&#x1D13C;' : e.dur >= 3 ? '&#x1D13D;' : e.dur === 2 ? '&#x1D13E;' : '&#x1D13F;';
      s += `<g${op}>${glyph(g, x, lineY - gap * 0.2, gap * 4.2, c)}</g>`;
      return;
    }
    const hollow = e.dur >= 8;
    s += `<ellipse cx="${x}" cy="${lineY}" rx="${headW / 2}" ry="${headH / 2}" transform="rotate(-20 ${x} ${lineY})" ${hollow ? `fill="none" stroke="${c}" stroke-width="${gap * 0.28}"` : `fill="${c}"`}${op}/>`;
    if (e.dur < 16) {
      const sx = x + headW * 0.42;
      s += `<line x1="${sx}" y1="${lineY - headH * 0.2}" x2="${sx}" y2="${lineY - stemH}" stroke="${c}" stroke-width="${gap * 0.17}"${op}/>`;
      if (e.dur < 4 && !beamed.has(i)) {
        const flags = e.dur === 1 ? 2 : 1;
        for (let f = 0; f < flags; f++) { const y = lineY - stemH + f * gap * 0.9; s += `<path d="M${sx} ${y} C${sx + gap * 0.3} ${y + gap} ${sx + gap * 1.5} ${y + gap * 1.2} ${sx + gap} ${y + gap * 2.4}" fill="none" stroke="${c}" stroke-width="${gap * 0.32}"${op}/>`; }
      }
    }
    if (e.dur === 3 || e.dur === 6 || e.dur === 12) s += `<circle cx="${x + headW * 0.95}" cy="${lineY - gap * 0.3}" r="${gap * 0.24}" fill="${c}"${op}/>`;
  });
  for (let b = 0; b < beats; b++) s += `<text x="${xOf(b * 4)}" y="${lineY + gap * 3.3}" font-size="${gap * 1.25}" font-weight="700" fill="${ink}" fill-opacity=".3" text-anchor="middle" dominant-baseline="central">${b + 1}</text>`;
  if (progress != null) { const px = x0 + Math.max(0, Math.min(1, progress)) * (x1 - x0); s += `<line class="ln-play" x1="${px}" y1="${lineY - gap * 5}" x2="${px}" y2="${lineY + gap * 2.6}" stroke="var(--accent)" stroke-width="2.5"/>`; }
  return `<svg class="ln-rhythm" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Ritmo escrito">${s}</svg>`;
}
/** Inicios (semicorcheas) de las figuras que suenan. */
export function rhythmOnsets(events) { const out = []; let t = 0; for (const e of events) { if (!e.rest) out.push(t); t += e.dur; } return out; }

/** Tablatura. notes: [{ row (0 = cuerda aguda arriba), fret }] de izquierda a derecha (o apiladas). */
export function tabSvg(notes = [], { strings = 6, labels = null, colors = null, stacked = false, w = 520 } = {}) {
  const h = strings * 22 + 36, top = 18, left = 12, rowH = (h - top * 2) / Math.max(1, strings - 1);
  const x0 = left + 46, x1 = w - 14, ink = 'currentColor';
  let s = '';
  ['T', 'A', 'B'].forEach((l, i) => { s += `<text x="${left + 8}" y="${top + rowH * (strings - 1) * [0.18, 0.5, 0.82][i]}" font-size="15" font-weight="800" fill="${ink}" fill-opacity=".55" text-anchor="middle" dominant-baseline="central">${l}</text>`; });
  for (let r = 0; r < strings; r++) {
    const y = top + r * rowH;
    s += `<line x1="${x0 - 14}" y1="${y}" x2="${x1}" y2="${y}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.2"/>`;
    if (labels && labels[r]) s += `<text x="${x0 - 24}" y="${y}" font-size="11.5" fill="${ink}" fill-opacity=".4" text-anchor="middle" dominant-baseline="central">${esc(labels[r])}</text>`;
  }
  s += `<line x1="${x0 - 14}" y1="${top}" x2="${x0 - 14}" y2="${top + rowH * (strings - 1)}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.2"/><line x1="${x1}" y1="${top}" x2="${x1}" y2="${top + rowH * (strings - 1)}" stroke="${ink}" stroke-opacity=".38" stroke-width="1.2"/>`;
  const step = (x1 - x0 - 20) / Math.max(1, stacked ? 1 : notes.length);
  notes.forEach((n, i) => {
    const x = x0 + 10 + step * ((stacked ? 0 : i) + 0.5), y = top + n.row * rowH, c = (colors && colors[i]) || ink;
    const txt = String(n.fret), bw = 8 + txt.length * 10;
    s += `<rect x="${x - bw / 2}" y="${y - 11}" width="${bw}" height="22" rx="4" fill="var(--ln-surface, #1c1f26)"/><text x="${x}" y="${y + 1}" font-size="17" font-weight="700" fill="${c}" text-anchor="middle" dominant-baseline="central">${esc(txt)}</text>`;
  });
  return `<svg class="ln-tab" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tablatura">${s}</svg>`;
}

/**
 * Teclado (para ver y para responder). from/to: MIDI de la primera y última tecla.
 * lit: { midi → 'on'|'ok'|'bad'|'hint' } · pcs: clases de altura a marcar (cualquier octava) · labels: mostrar nombres.
 * Cada tecla lleva data-midi (el que lo usa escucha los clics).
 */
export function keyboardHtml({ from = 48, to = 72, lit = {}, pcs = null, root = null, names = null } = {}) {
  const whites = [];
  for (let m = from; m <= to; m++) if (!SHARP_PC.has(pc(m))) whites.push(m);
  const ww = 100 / whites.length;
  let wk = '', bk = '';
  whites.forEach((m, i) => {
    const st = lit[m] || (pcs && pcs.includes(pc(m)) ? (root != null && pc(m) === pc(root) ? 'root' : 'on') : '');
    wk += `<button type="button" class="ln-key ln-key--w${st ? ' is-' + st : ''}" data-midi="${m}" style="left:${i * ww}%;width:${ww}%" aria-label="${names ? esc(names(m)) : m}">${names && pc(m) === 0 ? `<small>${esc(names(m))}</small>` : ''}</button>`;
    const b = m + 1;
    if (b <= to && SHARP_PC.has(pc(b))) {
      const sb = lit[b] || (pcs && pcs.includes(pc(b)) ? (root != null && pc(b) === pc(root) ? 'root' : 'on') : '');
      bk += `<button type="button" class="ln-key ln-key--b${sb ? ' is-' + sb : ''}" data-midi="${b}" style="left:${(i + 1) * ww - ww * 0.3}%;width:${ww * 0.6}%" aria-label="${names ? esc(names(b)) : b}"></button>`;
    }
  });
  return `<div class="ln-keys">${wk}${bk}</div>`;
}

/**
 * Mástil (guitarra 6 cuerdas o bajo 4). Filas de arriba (cuerda aguda) a abajo; trastes 0..frets.
 * marks: [{ row, fret, kind: 'q'|'ok'|'bad'|'dot' }] · cada casilla lleva data-row / data-fret.
 */
export function fretboardHtml({ strings = 6, frets = 12, marks = [], labels = null, from = 0 } = {}) {
  const rows = [];
  for (let r = 0; r < strings; r++) {
    let cells = '';
    for (let f = from; f <= frets; f++) {
      const mk = marks.find((x) => x.row === r && x.fret === f);
      cells += `<button type="button" class="ln-fret${f === 0 ? ' is-open' : ''}${mk ? ' is-' + mk.kind : ''}" data-row="${r}" data-fret="${f}" aria-label="Cuerda ${r + 1}, traste ${f}">${mk ? (mk.kind === 'q' ? '?' : mk.label != null ? esc(mk.label) : '') : ''}</button>`;
    }
    rows.push(`<div class="ln-string"><b>${labels ? esc(labels[r]) : ''}</b><div class="ln-frets" style="--n:${frets - from + 1}">${cells}</div></div>`);
  }
  let dots = '';
  for (let f = from; f <= frets; f++) dots += `<span>${[3, 5, 7, 9, 15, 17].includes(f) ? '•' : f === 12 ? '••' : ''}<small>${f || ''}</small></span>`;
  return `<div class="ln-board">${rows.join('')}<div class="ln-dots" style="--n:${frets - from + 1}">${dots}</div></div>`;
}

/** Barra de frecuencias (20 Hz – 20 kHz, escala logarítmica) con una marca en hz. */
export function freqBarHtml(hz, { reveal = false } = {}) {
  const pos = (f) => (Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20)) * 100;
  const ticks = [50, 100, 250, 500, 1000, 2000, 4000, 8000, 16000].map((f) => `<span style="left:${pos(f)}%">${f >= 1000 ? f / 1000 + 'k' : f}</span>`).join('');
  return `<div class="ln-freq"><div class="ln-freq-bar">${reveal && hz ? `<i style="left:${pos(hz)}%"></i>` : ''}</div><div class="ln-freq-ticks">${ticks}</div></div>`;
}

/** Pulsos (círculos) con uno marcado. */
export function beatsHtml(n, { on = -1, accent = 0 } = {}) {
  return `<div class="ln-beats">${Array.from({ length: n }, (_, i) => `<span class="${i === on ? 'is-on' : ''}${i === accent ? ' is-accent' : ''}">${i + 1}</span>`).join('')}</div>`;
}
