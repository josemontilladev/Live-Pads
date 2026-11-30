// Tono de una cifra a partir de sus acordes ([G], [Em7], [D/F#]…).
// Para cada uno de los 24 tonos se cuenta cuántos acordes son de su armonía
// (I ii iii IV V vi vii° en mayor; i ii° III iv v/V VI VII en menor), con más peso
// para el primero y el último acorde (suelen ser la tónica).
// Sirve para avisar cuando la cifra pegada está en otro tono que la grabación.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = new Set([5, 10, 3, 8, 1]);   // F, Bb, Eb, Ab, Db (mayores)

/** «F#m7» → { pc: 6, minor: true } (null si no es un acorde). */
export function parseChord(name) {
  const m = String(name || '').trim().match(/^([A-G])([#b]?)(.*)$/);
  if (!m) return null;
  if (!/^(?:maj|min|m|dim|aug|sus|add|°|º|ø|\+|-|\d|[#b]\d|\(|\)|,)*(?:\/[A-G][#b]?)?$/.test(m[3])) return null;   // «Coro» no es C
  let pc = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  pc = (pc + 12) % 12;
  const rest = m[3].split('/')[0];
  const minor = /^m(?!aj)/.test(rest) || /^min/.test(rest);
  const dim = /^(dim|°|º|m7b5|ø)/.test(rest);
  return { pc, minor: minor && !dim, dim };
}

/** Acordes de la letra en orden: entre corchetes ([G]) y en líneas solo de acordes. */
export function chordsOfLyrics(text) {
  const out = [];
  const tokenRe = /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add|°|º|ø|\+|\d|[#b]\d|\(|\)|\/[A-G][#b]?)*$/;
  for (const line of String(text || '').split('\n')) {
    if (/^\s*\[[^\]]*[a-z]{3,}[^\]]*\]\s*$/i.test(line) && !/\[[A-G]/.test(line)) continue;   // [Coro]
    const br = line.match(/\[([^\]]+)\]/g);
    if (br) {
      for (const b of br) { const c = parseChord(b.slice(1, -1)); if (c && tokenRe.test(b.slice(1, -1).replace(/\s/g, ''))) out.push(c); }
      continue;
    }
    const toks = line.trim().split(/\s+/).filter(Boolean);
    if (toks.length && toks.every((t) => tokenRe.test(t) || /^[|\-–x\d.:()]+$/.test(t))) {
      for (const t of toks) { const c = tokenRe.test(t) ? parseChord(t) : null; if (c) out.push(c); }
    }
  }
  return out;
}

/** Tono más probable de una lista de acordes → { pc, minor, name, score } o null. */
export function keyOfChords(chords) {
  if (!chords || chords.length < 3) return null;
  let best = null;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      // [grado en semitonos, ¿menor?, peso]
      const diat = minor
        ? [[0, true, 1.2], [3, false, 1], [5, true, 1], [7, true, 0.8], [7, false, 1], [8, false, 1], [10, false, 1]]
        : [[0, false, 1.2], [2, true, 1], [4, true, 0.8], [5, false, 1], [7, false, 1.1], [9, true, 1], [11, false, 0.2]];
      let s = 0;
      chords.forEach((c, i) => {
        const deg = (c.pc - tonic + 12) % 12;
        const hit = diat.find(([d, mi]) => d === deg && (c.dim ? deg === (minor ? 2 : 11) : mi === c.minor));
        let w = hit ? hit[2] : -0.6;
        if ((i === 0 || i === chords.length - 1) && deg === 0 && c.minor === minor) w += 1.5;
        s += w;
      });
      if (!best || s > best.score) best = { pc: tonic, minor, score: s };
    }
  }
  const names = !best.minor && FLAT_KEYS.has(best.pc) ? FLAT_NAMES : (best.minor && FLAT_KEYS.has((best.pc + 3) % 12) ? FLAT_NAMES : SHARP_NAMES);
  best.name = names[best.pc] + (best.minor ? 'm' : '');
  return best;
}

export const keyOfLyrics = (text) => keyOfChords(chordsOfLyrics(text));

/** Semitonos para pasar de un tono a otro (relativos mayor/menor cuentan como el mismo). -5…+6 */
export function keyShift(fromKey, toKey) {
  const a = parseChord(fromKey), b = parseChord(toKey);
  if (!a || !b) return null;
  const tonicMajor = (k) => (k.minor ? (k.pc + 3) % 12 : k.pc);   // Am ≡ C
  let d = (tonicMajor(b) - tonicMajor(a) + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}
