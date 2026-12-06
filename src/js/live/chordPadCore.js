// ─────────────────────────────────────────────────────────────────────────
// «Acordes» (idea de Chord Lab): la teoría, sin audio ni DOM (se prueba en Node).
//   · Los 7 acordes del tono (mayor o menor natural) con su grado.
//   · 8 variaciones (sus4, add9, 7, maj7, sus2, 6, mayor↔menor, bajo en la 3ª).
//   · Voicing: bajo aparte y acorde cerrado que se mueve lo mínimo entre acordes
//     (conducción de voces), como lo haría un tecladista.
// ─────────────────────────────────────────────────────────────────────────

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, DO: 0, RE: 2, MI: 4, FA: 5, SOL: 7, LA: 9, SI: 11 };
// Tonos que se escriben con bemoles.
const FLAT_MAJ = new Set([5, 10, 3, 8, 1, 6]);      // F Bb Eb Ab Db Gb
const FLAT_MIN = new Set([2, 7, 0, 5, 10, 3]);      // Dm Gm Cm Fm Bbm Ebm

/** «F#m», «Bb», «Sol», «Re menor» → { pc, minor } (null si no se entiende). */
export function parseKey(s) {
  const t = String(s || '').trim();
  const m = /^(do|re|mi|fa|sol|la|si|[a-g])\s*(#|♯|b|♭)?\s*(.*)$/i.exec(t);
  if (!m) return null;
  let pc = PC[m[1].toUpperCase()];
  if (pc == null) return null;
  if (m[2] === '#' || m[2] === '♯') pc += 1;
  else if (m[2] === 'b' || m[2] === '♭') pc -= 1;
  const rest = (m[3] || '').trim();
  const minor = /^(m(?!aj)|min|menor|-)/i.test(rest);
  return { pc: (pc + 12) % 12, minor };
}

export function useFlats(key) { return key.minor ? FLAT_MIN.has(key.pc) : FLAT_MAJ.has(key.pc); }
export function noteName(pc, flats = false, latin = false) {
  const n = (flats ? FLAT : SHARP)[((pc % 12) + 12) % 12];
  return latin ? LATIN[n[0]] + n.slice(1).replace('#', '#').replace('b', 'b') : n;
}
export function keyName(key, latin = false) { return noteName(key.pc, useFlats(key), latin) + (key.minor ? 'm' : ''); }

// Escalas y calidades de los 7 grados.
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const Q_MAJ = ['', 'm', 'm', '', '', 'm', 'dim'], Q_MIN = ['m', 'dim', '', 'm', 'm', '', ''];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Los 7 acordes del tono: [{ degree:'ii', pc, quality:''|'m'|'dim' }]. */
export function diatonic(key) {
  const sc = key.minor ? MINOR : MAJOR, q = key.minor ? Q_MIN : Q_MAJ;
  return sc.map((iv, i) => {
    const quality = q[i];
    const r = ROMAN[i];
    return { degree: quality === '' ? r : quality === 'm' ? r.toLowerCase() : r.toLowerCase() + '°', pc: (key.pc + iv) % 12, quality };
  });
}

const TRIAD = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6] };

// Variaciones: las 8 direcciones del «joystick» (y «normal» en el centro).
export const VARIATIONS = [
  { id: 'sus4', label: 'sus4', dir: 'n' },
  { id: 'add9', label: 'add9', dir: 'ne' },
  { id: '7', label: '7', dir: 'e' },
  { id: 'maj7', label: '7M', dir: 'se' },
  { id: 'sus2', label: 'sus2', dir: 's' },
  { id: '6', label: '6', dir: 'sw' },
  { id: 'swap', label: 'M↔m', dir: 'w' },
  { id: 'inv', label: '/3ª', dir: 'nw' },
];

/**
 * Acorde con su variación: { pc, intervals, bassPc, name }.
 * name se escribe como en un cifrado: «Dm7», «Gsus4», «C/E», «Fmaj7», «Am(add9)».
 */
export function buildChord(ch, variation = '', { flats = false, latin = false } = {}) {
  let q = ch.quality;
  if (variation === 'swap') q = q === '' ? 'm' : q === 'm' ? '' : 'm';
  let iv = TRIAD[q].slice();
  let suffix = q === 'dim' ? 'dim' : q;
  switch (variation) {
    case 'sus4': iv = [0, 5, 7]; suffix = 'sus4'; break;
    case 'sus2': iv = [0, 2, 7]; suffix = 'sus2'; break;
    case '7': iv.push(q === 'dim' ? 10 : 10); suffix = q === 'dim' ? 'm7(b5)' : q + '7'; break;
    case 'maj7': iv.push(11); suffix = q === 'm' ? 'm(maj7)' : q === 'dim' ? 'dim(maj7)' : 'maj7'; break;
    case 'add9': iv.push(14); suffix = q === 'dim' ? 'dim(add9)' : q + (q ? '(add9)' : 'add9'); break;
    case '6': iv.push(9); suffix = q === 'm' ? 'm6' : q === 'dim' ? 'dim6' : '6'; break;
    default: break;
  }
  const root = noteName(ch.pc, flats, latin);
  const bassPc = variation === 'inv' ? (ch.pc + iv[1]) % 12 : ch.pc;
  const name = root + suffix + (variation === 'inv' ? '/' + noteName(bassPc, flats, latin) : '');
  return { pc: ch.pc, intervals: iv, bassPc, name };
}

/**
 * Notas MIDI del acorde: un bajo (octava 2–3) y el acorde cerrado cerca de `center`,
 * eligiendo la inversión que menos se mueve respecto a `prev` (las notas de arriba
 * del acorde anterior). opts = { bass: true, center: 62, octave: 0 }.
 * Devuelve { bass: midi|null, upper: [midi…] } con upper ordenado de grave a agudo.
 */
export function voice(chord, prev = null, { bass = true, center = 62, octave = 0 } = {}) {
  const c = center + octave * 12;
  const pcs = chord.intervals.map((i) => (chord.pc + i) % 12);
  // Todas las posiciones cerradas (cada nota de las del acorde como la más grave), en 3 octavas.
  const cands = [];
  for (let base = c - 14; base <= c + 2; base++) {
    if (!pcs.includes(((base % 12) + 12) % 12)) continue;
    const notes = [base];
    for (let k = 1; k < pcs.length; k++) {
      let n = notes[notes.length - 1] + 1;
      while (!pcs.includes(((n % 12) + 12) % 12) || notes.some((x) => (x - n) % 12 === 0)) n++;
      notes.push(n);
    }
    cands.push(notes);
  }
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const cost = (notes) => {
    if (prev && prev.length) {
      // Movimiento total de las voces (con el mismo número de notas, nota a nota; si no, por el centro).
      if (prev.length === notes.length) return notes.reduce((s, n, i) => s + Math.abs(n - prev[i]), 0) + Math.abs(avg(notes) - c) * 0.25;
      return Math.abs(avg(notes) - avg(prev)) * notes.length + Math.abs(avg(notes) - c) * 0.25;
    }
    return Math.abs(avg(notes) - c);
  };
  let best = cands[0], bc = Infinity;
  for (const n of cands) { const k = cost(n); if (k < bc) { bc = k; best = n; } }
  let b = null;
  if (bass) {
    b = 36 + chord.bassPc + octave * 12;            // C2..B2
    if (b < 40 + octave * 12) b += 12;              // del E2 al D#3: grave pero sin barro
    while (b >= best[0]) b -= 12;
  }
  return { bass: b, upper: best };
}

/** Orden de las notas de un arpegio (sube y baja, con la octava de la nota grave arriba). */
export function arpOrder(upper) {
  const up = [...upper, upper[0] + 12];
  return [...up, ...up.slice(1, -1).reverse()];
}
