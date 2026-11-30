// ─────────────────────────────────────────────────────────────────────────
// Guitarra y bajo (núcleo, sin DOM: se prueba en Node).
//  · Compases de la pista (rejilla de pulsos) y en qué parte del compás va la canción.
//  · Acordes de cada compás (los de la franja del espectro: letra + detectados).
//  · Patrones de rasgueo por compás (corcheas: ↓ ↑ × ·), por canción y por sección.
//  · Bajo: notas de la pista de bajo → tablatura (cuerda y traste con poco movimiento).
//  · Tablatura editable (riffs, punteos, correcciones): celdas por semicorchea.
// ─────────────────────────────────────────────────────────────────────────

export const GUITAR_TUNING = [64, 59, 55, 50, 45, 40];   // e B G D A E (de arriba abajo, como se lee una tab)
export const GUITAR_NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
export const BASS_TUNING = [43, 38, 33, 28];             // G D A E
export const BASS_NAMES = ['G', 'D', 'A', 'E'];
const mod12 = (v) => ((v % 12) + 12) % 12;

// ── Compases ─────────────────────────────────────────────────────────────
/**
 * grid: { beats, downbeats, beatsPerBar, beatSec } (analysis/beatGrid.gridFrom) · dur: s.
 * → [{ i, s, e, beats: [t…] }]: un compás por cada tiempo fuerte; los pulsos de dentro son
 * los reales (si el modelo los dio), así la línea que avanza sigue a la banda aunque acelere.
 */
export function buildBars(grid, dur = 0) {
  if (!grid || !(grid.beatSec > 0)) return [];
  const bpb = grid.beatsPerBar || 4;
  const beats = Array.isArray(grid.beats) && grid.beats.length ? grid.beats.slice().sort((a, b) => a - b) : null;
  let downs = Array.isArray(grid.downbeats) && grid.downbeats.length ? grid.downbeats.slice().sort((a, b) => a - b) : null;
  if (!downs && beats) downs = beats.filter((_, i) => i % bpb === 0);
  if (!downs || !downs.length) {
    downs = [];
    for (let t = grid.off || 0; t < (dur || 0); t += grid.beatSec * bpb) downs.push(t);
  }
  const barSec = grid.beatSec * bpb;
  // Hasta el final de la canción con el último compás repetido.
  const end = Math.max(dur || 0, downs[downs.length - 1] + barSec);
  while (downs[downs.length - 1] + barSec < end - 0.05) downs.push(downs[downs.length - 1] + barSec);
  const bars = [];
  for (let i = 0; i < downs.length; i++) {
    const s = downs[i], e = i + 1 < downs.length ? downs[i + 1] : s + barSec;
    let bb = beats ? beats.filter((t) => t >= s - 0.02 && t < e - 0.02) : [];
    if (bb.length !== bpb) bb = Array.from({ length: bpb }, (_, k) => s + ((e - s) * k) / bpb);
    bars.push({ i, s, e, beats: bb });
  }
  return bars;
}

/** Índice del compás que suena en t (−1 antes del primero). */
export function barIndexAt(bars, t) {
  if (!bars.length || t < bars[0].s) return -1;
  let lo = 0, hi = bars.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].s <= t) lo = m; else hi = m - 1; }
  return lo;
}

/** Posición dentro del compás en tiempos (0 … bpb), siguiendo los pulsos reales. */
export function beatPos(bar, t) {
  if (!bar) return 0;
  const b = bar.beats, n = b.length;
  if (t <= b[0]) return 0;
  for (let k = 0; k < n; k++) {
    const a = b[k], z = k + 1 < n ? b[k + 1] : bar.e;
    if (t < z) return k + Math.max(0, Math.min(1, (t - a) / Math.max(1e-6, z - a)));
  }
  return n;
}
/** Tiempo (s) de una posición del compás en tiempos (inversa de beatPos). */
export function timeAtPos(bar, pos) {
  const b = bar.beats, n = b.length, k = Math.max(0, Math.min(n - 1, Math.floor(pos)));
  const a = b[k], z = k + 1 < n ? b[k + 1] : bar.e;
  return a + (z - a) * Math.max(0, Math.min(1, pos - k));
}

// ── Acordes por compás ───────────────────────────────────────────────────
/**
 * segs: [{ s, e, name }] (ordenados). → por compás: [{ name, at (tiempos, a la corchea), carried }].
 * El primero de cada compás es el que suena al empezar (carried: venía del anterior).
 */
export function chordsInBars(bars, segs) {
  const list = (segs || []).filter((x) => x && x.name).slice().sort((a, b) => a.s - b.s);
  return bars.map((bar) => {
    const out = [];
    let k = 0;
    while (k < list.length && list[k].e <= bar.s + 0.02) k++;
    for (; k < list.length && list[k].s < bar.e - 0.05; k++) {
      const c = list[k];
      const at = c.s <= bar.s + 0.05 ? 0 : Math.round(beatPos(bar, c.s) * 2) / 2;   // a la corchea
      if (out.length && out[out.length - 1].at === at) { out[out.length - 1] = { name: c.name, at, carried: false }; continue; }
      if (out.length && out[out.length - 1].name === c.name) continue;
      out.push({ name: c.name, at, carried: at === 0 && c.s < bar.s - 0.05 });
    }
    return out;
  });
}

// ── Rasgueo ──────────────────────────────────────────────────────────────
// Una casilla por corchea: 'D' abajo, 'U' arriba, 'X' apagado (chasquido), '' nada.
export const PATTERNS = {
  balada: { label: 'Balada (↓ ↓↑ ↑↓↑)', slots: ['D', '', 'D', 'U', '', 'U', 'D', 'U'] },
  worship: { label: 'Worship en corcheas', slots: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'] },
  pop: { label: 'Pop con chasquido', slots: ['D', '', 'X', 'U', '', 'U', 'X', 'U'] },
  rock: { label: 'Corcheas abajo (rock)', slots: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D'] },
  negras: { label: 'Negras (un golpe por tiempo)', slots: ['D', '', 'D', '', 'D', '', 'D', ''] },
  suave: { label: 'Suave (un golpe por compás)', slots: ['D', '', '', '', '', '', '', ''] },
  ternario: { label: 'Ternario / 6/8 (↓ ↓↑ ↓↑)', slots: ['D', '', 'D', 'U', 'D', 'U'] },
};
export const SLOT_CYCLE = ['D', 'U', 'X', ''];
export const nextSlot = (v) => SLOT_CYCLE[(SLOT_CYCLE.indexOf(v || '') + 1) % SLOT_CYCLE.length];

/** Ajusta un patrón a `n` corcheas (repite o recorta). */
export function fitSlots(slots, n) {
  const src = Array.isArray(slots) && slots.length ? slots : PATTERNS.balada.slots;
  return Array.from({ length: n }, (_, i) => src[i % src.length] || '');
}
/** Patrón de rasgueo para una sección: el propio de la sección, si no el de la canción, si no uno según el compás. */
export function patternFor(gdata, section, bpb = 4) {
  const n = Math.max(2, bpb * 2);
  const pick = (p) => (Array.isArray(p) ? p : PATTERNS[p] ? PATTERNS[p].slots : null);
  const sec = gdata && gdata.sections && section ? pick(gdata.sections[normSection(section)]) : null;
  const song = gdata ? pick(gdata.pattern) : null;
  return fitSlots(sec || song || (bpb === 3 || bpb === 6 ? PATTERNS.ternario.slots : PATTERNS.balada.slots), n);
}
/** «Verso 2» y «Verso 1» comparten patrón: se guarda por tipo de sección. */
export function normSection(label) { return String(label || '').trim().toLowerCase().replace(/\s*\d+$/, ''); }

// ── Tablatura ────────────────────────────────────────────────────────────
// Evento: { bar, p (semicorchea dentro del compás, 0…bpb*4-1), s (cuerda, 0 = la de arriba), f (traste), l? (semicorcheas) }
export function tabCells(events, bar) { return (events || []).filter((e) => e.bar === bar); }
/** Pone (o quita, con fret null) el traste de una casilla. Devuelve la lista nueva (ordenada). */
export function setTabCell(events, bar, p, s, fret) {
  const out = (events || []).filter((e) => !(e.bar === bar && e.p === p && e.s === s));
  if (fret != null && fret !== '' && Number.isFinite(+fret) && +fret >= 0 && +fret <= 24) out.push({ bar, p, s, f: Math.round(+fret) });
  return out.sort((a, b) => a.bar - b.bar || a.p - b.p || a.s - b.s);
}

// ── Bajo: notas → tablatura ──────────────────────────────────────────────
/** Notas del detector → en el registro del bajo (E1 = 28 … A3 = 57), sin saltos de octava falsos. */
export function cleanBassNotes(notes, { lo = 28, hi = 57 } = {}) {
  const out = [];
  for (const n of notes || []) {
    let m = n.m;
    while (m > hi) m -= 12;
    while (m < lo) m += 12;
    const p = out[out.length - 1];
    if (p && p.m === m && n.s - p.e < 0.04) { p.e = n.e; continue; }
    out.push({ s: n.s, e: n.e, m });
  }
  return out;
}

/**
 * Notas MIDI → [{ s, f }] en la afinación dada, con el menor movimiento de mano
 * (programación dinámica: salto de traste + preferencia por trastes bajos y cuerdas al aire).
 */
export function fretPositions(midis, tuning = BASS_TUNING, maxFret = 20) {
  const opts = midis.map((m) => {
    const o = [];
    tuning.forEach((open, s) => { const f = m - open; if (f >= 0 && f <= maxFret) o.push({ s, f }); });
    return o.length ? o : [{ s: tuning.length - 1, f: Math.max(0, m - tuning[tuning.length - 1]) }];
  });
  if (!opts.length) return [];
  const own = (o) => (o.f === 0 ? 0 : 0.4 + o.f * 0.06);
  const move = (a, b) => (b.f === 0 || a.f === 0 ? 0.6 : Math.abs(a.f - b.f)) + Math.abs(a.s - b.s) * 0.3;
  let cost = opts[0].map(own), back = [opts[0].map(() => -1)];
  for (let i = 1; i < opts.length; i++) {
    const c = [], bk = [];
    opts[i].forEach((o) => {
      let best = Infinity, arg = 0;
      opts[i - 1].forEach((p, j) => { const v = cost[j] + move(p, o); if (v < best) { best = v; arg = j; } });
      c.push(best + own(o)); bk.push(arg);
    });
    cost = c; back.push(bk);
  }
  let j = cost.indexOf(Math.min(...cost));
  const out = new Array(opts.length);
  for (let i = opts.length - 1; i >= 0; i--) { out[i] = opts[i][j]; j = back[i][j]; }
  return out;
}

/**
 * Notas del bajo (s, e, m en segundos) → eventos de tab por compás (a la semicorchea).
 * Las notas que caen en la misma casilla se quedan con la más larga.
 */
export function bassToTab(notes, bars, { tuning = BASS_TUNING } = {}) {
  if (!bars.length) return [];
  const placed = [];
  for (const n of cleanBassNotes(notes)) {
    const bi = barIndexAt(bars, n.s + 0.01);
    if (bi < 0) continue;
    const bar = bars[bi], q = bar.beats.length * 4;
    let p = Math.round(beatPos(bar, n.s) * 4);
    let b = bi;
    if (p >= q) { if (bi + 1 >= bars.length) continue; b = bi + 1; p = 0; }
    const endPos = beatPos(bars[b], Math.min(n.e, bars[b].e));
    const l = Math.max(1, Math.round(endPos * 4) - p);
    const prev = placed.find((x) => x.bar === b && x.p === p);
    if (prev) { if (n.e - n.s > prev.dur) Object.assign(prev, { m: n.m, l, dur: n.e - n.s }); continue; }
    placed.push({ bar: b, p, m: n.m, l, dur: n.e - n.s });
  }
  placed.sort((a, b) => a.bar - b.bar || a.p - b.p);
  const pos = fretPositions(placed.map((x) => x.m), tuning);
  return placed.map((x, i) => ({ bar: x.bar, p: x.p, s: pos[i].s, f: pos[i].f, l: x.l }));
}
