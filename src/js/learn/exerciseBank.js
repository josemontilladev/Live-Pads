// Banco de ejercicios de «Entrena tu oído» (lógica pura, sin UI ni audio).
// Port fiel de GI Setlist (Flutter) lib/training/exercise_bank.dart: 44 ejercicios con niveles con nombre,
// agrupados por tema. Cada ejercicio tiene `gen(rng, level) → Question`.
//
// ── Question (objeto plano, espejo de la clase Question de Dart) ─────────────
// {
//   kind: 'choice' | 'piano' | 'fret' | 'rhythm' | 'sing',   // cómo se responde (QKIND)
//   prompt: string,            // la pregunta (corta)
//   tag: string | null,        // etiqueta pequeña sobre la pregunta
//   choices: string[],         // opciones (vacío si no es 'choice')
//   answer: number,            // índice de la opción correcta (0 si no es 'choice')
//   explanation: string,       // una línea, se muestra al responder (Dart `explain`)
//   hint: string | null,       // solo se muestra si fallas
//   audio: Audio | null,       // suena al empezar la pregunta (null = sin sonido)
//   revealAudio: Audio | null, // suena al responder (Dart lo lanza 650 ms después de corregir)
//   // Pistas de dibujo:
//   staff: number[] | null,    // notas MIDI a dibujar en el pentagrama
//   staffChord: boolean,       // true = apiladas (acorde); false = una tras otra
//   staffShown: boolean,       // true = el pentagrama se ve desde el principio (lectura)
//   pcs: number[] | null,      // clases de altura a iluminar en el piano al responder
//   root: number | null,       // clase de altura raíz (para resaltar)
//   fret: { strings, row, fret, capo, note, ask } | null,   // mástil dibujado (row 0 = cuerda más aguda)
//   beats: number[] | null,    // 2 acento · 1 pulso · 0 subdivisión suave · -1 espacio entre pulsos
//   hz: number | null,         // frecuencia a marcar en la barra
//   tab: { strings, notes: [{ row, fret }], labels } | null,
//   choiceRhythms: RhythmEvent[][] | null, // opciones dibujadas como ritmo escrito
//   notation: RhythmEvent[] | null,        // ritmo escrito que se revela al responder
//   // Especificaciones de respuesta:
//   piano: { low, high, answer: pc[], ordered, autoCheck } | null,
//   fretIn: { open: midi[], targetRow, targetPc, firstFret, strings } | null, // open[0] = cuerda más aguda
//   rhythm: { bpm, beats, subdiv, slots, toleranceMs, events, startBeat, hidden, beatSec } | null,
//   sing: { targetPc, toleranceCents, targetMidi } | null,  // targetMidi = la nota dibujada (cualquier octava vale)
// }
// RhythmEvent = { dur, rest }  (dur en semicorcheas: 4 negra, 2 corchea, 1 semicorchea, 3/6 con puntillo, 8 blanca)
//
// ── Audio declarativo (lo que el _Mix de Dart renderizaría) ──────────────────
// Audio = { duration: s, peak: 0.8, events: AudioEvent[] }
//   duration = largo del buffer en Dart: lo que pasaba de ahí se cortaba (los eventos que empiezan después ya se
//   omiten; las notas que se pasan hay que cortarlas en duration). peak = el WAV se normalizaba a 0,8 de pico.
// AudioEvent:
//   { inst: 'piano' | 'guitar' | 'bass', note: midi (puede ser fraccionario = cents/100), t: s, dur: s, vel }
//   { inst: 'drum', drum: 'kick' | 'snare' | 'hihat' | 'stick' | 'click' | 'clickAccent', t: s, vel }
//   { inst: 'noise', hz, t, dur, q, seed, vel: 1 }   // ruido pasa-banda biquad RBJ centrado en hz (frecuencias)
// vel = amplitud que se pasaba al mezclador (en Dart, a los samples se les aplicaba ×1,1; en acordes ya va
// dividida por √n). Los acordes con rasgueo traen cada nota con su propio t.

import { mod, noteName, noteLabel, LETTER_NAMES, SOLFEGE_NAMES, getLatinNames } from './answerCheck.js';

export { noteName, noteLabel, setLatinNames, getLatinNames } from './answerCheck.js';

// ── RNG con semilla (mulberry32), con la misma API que usa Dart Random ───────
export function makeRng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let s = seed >>> 0;
  const nextDouble = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    nextDouble,
    nextInt(n) {
      if (!(n > 0)) throw new RangeError(`nextInt: n debe ser > 0 (${n})`);
      return Math.floor(nextDouble() * n);
    },
    nextBool: () => nextDouble() < 0.5,
  };
}

/** Baraja en el sitio con el mismo algoritmo que List.shuffle de Dart. */
export function shuffle(list, rng) {
  for (let len = list.length; len > 1;) {
    const pos = rng.nextInt(len);
    len -= 1;
    const tmp = list[len];
    list[len] = list[pos];
    list[pos] = tmp;
  }
  return list;
}

// ── Constantes de catálogo ───────────────────────────────────────────────────
export const QKIND = Object.freeze({ CHOICE: 'choice', PIANO: 'piano', FRET: 'fret', RHYTHM: 'rhythm', SING: 'sing' });

export const ROLES = ['Voz', 'Guitarra', 'Bajo', 'Batería', 'Teclado', 'Director/a', 'Sonido'];

/** Icono (lucide) de cada rol. */
export function roleIcon(role) {
  return { Voz: 'mic', Guitarra: 'guitar', Bajo: 'audio-waveform', 'Batería': 'drum', Teclado: 'piano', 'Director/a': 'badge-check' }[role] ?? 'sliders-vertical';
}

/** Habilidad del perfil → rol de entrenamiento (null si no aplica). */
export function roleFromSkill(skill) {
  switch (skill) {
    case 'Voz': return 'Voz';
    case 'Guitarra': return 'Guitarra';
    case 'Bajo': return 'Bajo';
    case 'Batería': return 'Batería';
    case 'Teclado': case 'Pads': return 'Teclado';
    case 'Director/a': return 'Director/a';
    case 'Sonido': case 'Monitores': return 'Sonido';
    default: return null;
  }
}

/** Grupos (secciones de la pantalla de ejercicios), en el orden del enum de Dart. */
export const GROUPS = [
  { id: 'oido', title: 'Notas e intervalos', subtitle: 'Reconoce alturas y distancias', color: '#22C55E' },
  { id: 'acordes', title: 'Acordes y armonía', subtitle: 'Tipos, inversiones y progresiones', color: '#8B5CF6' },
  { id: 'melodia', title: 'Melodía y escalas', subtitle: 'Dictados y construcción en el teclado', color: '#06B6D4' },
  { id: 'ritmo', title: 'Ritmo', subtitle: 'Lectura, imitación y pulso', color: '#EAB308' },
  { id: 'lectura', title: 'Lectura musical', subtitle: 'Partituras, tablaturas y cifrado', color: '#F97316' },
  { id: 'instrumentos', title: 'Guitarra y bajo', subtitle: 'Cuerdas, mástil y cejilla', color: '#EF4444' },
  { id: 'voz', title: 'Voz', subtitle: 'Canta y la app te corrige', color: '#EC4899' },
  { id: 'sonido', title: 'Sonido y dirección', subtitle: 'Frecuencias y cambios de tono', color: '#3B82F6' },
];

// ── Mezclador declarativo (equivale a _Mix) ──────────────────────────────────
class Mix {
  constructor(seconds) {
    this.duration = seconds;
    this.events = [];
  }

  note(midi, start, dur, { amp = 0.5, inst = 'piano' } = {}) {
    this.events.push({ inst, note: midi, t: start, dur, vel: amp });
    return this;
  }

  midi(m, start, dur, opts) { return this.note(m, start, dur, opts); }

  chord(midis, start, dur, { amp = 0.6, inst = 'piano', strum = 0 } = {}) {
    midis.forEach((m, i) => this.note(m, start + i * strum, dur, { amp: amp / Math.sqrt(midis.length), inst }));
    return this;
  }

  drum(d, start, { amp = 0.8 } = {}) {
    this.events.push({ inst: 'drum', drum: d, t: start, vel: amp });
    return this;
  }

  noiseBand(fc, start, dur, { q = 4.5, seed = 1 } = {}) {
    this.events.push({ inst: 'noise', hz: fc, t: start, dur, q, seed, vel: 1 });
    return this;
  }

  // Lo que empieza después del final del buffer no sonaba en Dart (se cortaba): se descarta igual.
  out() { return { duration: this.duration, peak: 0.8, events: this.events.filter((e) => e.t < this.duration) }; }
}

// ── Utilidades de preguntas ──────────────────────────────────────────────────
const uniq = (l) => [...new Set(l)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const range = (n) => Array.from({ length: n }, (_, i) => i);
const pick = (r, l) => l[r.nextInt(l.length)];
const allNotes = () => range(12).map((i) => noteName(i));

function question(f) {
  return {
    kind: 'choice', prompt: '', tag: null, choices: [], answer: 0, explanation: '', hint: null,
    audio: null, revealAudio: null,
    staff: null, staffChord: false, staffShown: false, pcs: null, root: null, fret: null, beats: null, hz: null,
    tab: null, choiceRhythms: null, notation: null,
    piano: null, fretIn: null, rhythm: null, sing: null,
    ...f,
  };
}

const fretViz = ({ strings, row, fret, capo = null, note = null, ask = false }) => ({ strings, row, fret, capo, note, ask });
const pianoSpec = ({ low, high, answer, ordered = false, autoCheck = true }) => ({ low, high, answer, ordered, autoCheck });
const fretInput = (open, targetRow, targetPc) => ({ open, targetRow, targetPc, strings: open.length, firstFret: mod(targetPc - open[targetRow], 12) });
const rhythmSpec = ({ bpm, beats, subdiv, slots, toleranceMs, events = null, startBeat = 4, hidden = false }) => ({ bpm, beats, subdiv, slots, toleranceMs, events, startBeat, hidden, beatSec: 60 / bpm });

/** Arma las opciones: la correcta + otras al azar del [pool] (máx. [max]); en orden del pool si [ordered]. */
function mk(r, prompt, audio, pool, correct, explanation, { max = 5, ordered = false, ...rest } = {}) {
  const others = shuffle(uniq(pool.filter((e) => e !== correct)), r);
  const opts = [correct, ...others.slice(0, max - 1)];
  if (ordered) opts.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
  else shuffle(opts, r);
  return question({ prompt, audio, choices: opts, answer: opts.indexOf(correct), explanation, ...rest });
}

const QUALITY = {
  'Mayor': [0, 4, 7],
  'Menor': [0, 3, 7],
  'Séptima (dominante)': [0, 4, 7, 10],
  'Mayor 7': [0, 4, 7, 11],
  'Menor 7': [0, 3, 7, 10],
  'Sus4': [0, 5, 7],
  'Disminuido': [0, 3, 6],
  'Aumentado': [0, 4, 8],
};
const FORMULA = {
  'Mayor': 'tónica + 3ª mayor + 5ª justa',
  'Menor': 'tónica + 3ª menor + 5ª justa',
  'Séptima (dominante)': 'mayor + 7ª menor: suena «tenso», pide resolver',
  'Mayor 7': 'mayor + 7ª mayor: suena suave y abierto',
  'Menor 7': 'menor + 7ª menor: suena cálido y oscuro',
  'Sus4': 'la 3ª se cambia por la 4ª: suena «suspendido»',
  'Disminuido': 'dos 3ªs menores: suena inestable',
  'Aumentado': 'dos 3ªs mayores: suena etéreo e inquieto',
};
const SYMBOL = { 'Mayor': '', 'Menor': 'm', 'Séptima (dominante)': '7', 'Mayor 7': 'maj7', 'Menor 7': 'm7', 'Sus4': 'sus4', 'Disminuido': 'dim', 'Aumentado': 'aug' };
export const chordSymbol = (pc, quality) => `${noteName(pc)}${SYMBOL[quality]}`;
export const CHORD_QUALITIES = QUALITY;

/** Voz de guitarra de un acorde (forma abierta aproximada desde la 6ª cuerda). */
function guitarVoicing(rootPc, quality) {
  const low = 40 + mod(rootPc - 4, 12);
  const third = quality.length > 1 ? quality[1] : 4;
  return [low, low + 7, low + 12, low + 12 + third, low + 19];
}

// ── Oído: notas e intervalos ─────────────────────────────────────────────────
export const INTERVAL_NAMES = { 0: 'Unísono', 1: '2ª menor', 2: '2ª mayor', 3: '3ª menor', 4: '3ª mayor', 5: '4ª justa', 6: 'Tritono', 7: '5ª justa', 8: '6ª menor', 9: '6ª mayor', 10: '7ª menor', 11: '7ª mayor', 12: 'Octava' };
const IV = INTERVAL_NAMES;
const ALL_IV = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function intervalQ(r, pool, mode, max = 5) {
  const iv = pick(r, pool);
  const root = 55 + r.nextInt(14);
  const m = new Mix(3.4);
  if (mode === 0) {
    m.midi(root, 0, 1.2);
    m.midi(root + iv, 1.3, 1.6);
  } else if (mode === 1) {
    m.midi(root + iv, 0, 1.2);
    m.midi(root, 1.3, 1.6);
  } else {
    m.midi(root, 0, 2.6);
    m.midi(root + iv, 0, 2.6);
  }
  const names = pool.map((e) => IV[e]);
  const tag = mode === 2 ? 'Juntas' : mode === 1 ? 'Baja ↓' : 'Sube ↑';
  return mk(r, '¿Qué intervalo es?', m.out(), names, IV[iv], `${IV[iv]} · ${iv} semitonos`, {
    max, ordered: true, tag, pcs: uniq([root % 12, (root + iv) % 12]), root: root % 12,
    staff: mode === 1 ? [root + iv, root] : [root, root + iv], staffChord: mode === 2,
  });
}

function intervals(r, lv) {
  switch (lv) {
    case 1: return intervalQ(r, [3, 4, 7, 12], 0, 4);
    case 2: return intervalQ(r, [3, 4, 5, 7, 12], 0, 5);
    case 3: return intervalQ(r, [2, 3, 4, 5, 7, 9, 12], 0, 6);
    case 4: return intervalQ(r, ALL_IV, 0, 6);
    case 5: return intervalQ(r, ALL_IV, 1, 6);
    default: return intervalQ(r, ALL_IV, r.nextInt(3), 6);
  }
}

function harmonies(r, lv) {
  switch (lv) {
    case 1: return intervalQ(r, [3, 4, 7, 12], 2, 4);
    case 2: return intervalQ(r, [3, 4, 5, 7, 8, 9, 12], 2, 5);
    case 3: return intervalQ(r, [2, 3, 4, 5, 7, 8, 9, 10, 12], 2, 5);
    default: return intervalQ(r, ALL_IV, 2, 6);
  }
}

function higherLower(r, lv) {
  const diff = lv === 1 ? pick(r, [5, 7, 9, 12]) : lv === 2 ? pick(r, [2, 3, 4]) : lv === 3 ? pick(r, [1, 1, 2]) : pick(r, [1, 1, 2, 0]);
  const base = 56 + r.nextInt(10);
  const up = r.nextBool();
  const second = diff === 0 ? base : up ? base + diff : base - diff;
  const m = new Mix(3.4).midi(base, 0, 1.2).midi(second, 1.5, 1.4);
  const pool = ['Más aguda ↑', 'Más grave ↓', 'Igual ='];
  const correct = diff === 0 ? pool[2] : up ? pool[0] : pool[1];
  const shown = lv >= 4 ? pool : pool.slice(0, 2);
  return question({
    prompt: 'La 2ª nota es…',
    audio: m.out(),
    choices: shown,
    answer: shown.indexOf(correct),
    explanation: diff === 0 ? 'Eran la misma nota.' : `Estaba ${diff} ${diff === 1 ? 'semitono' : 'semitonos'} ${up ? 'arriba' : 'abajo'}.`,
    tag: 'Compara las dos notas',
    pcs: uniq([base % 12, second % 12]),
    root: second % 12,
    staff: [base, second],
  });
}

function tuning(r, lv) {
  const spread = [50, 35, 25, 15, 10][clamp(lv - 1, 0, 4)];
  const kind = pick(r, [0, 1, 2, 1, 2]); // 0 afinada, 1 alta, 2 baja
  const cents = kind === 0 ? 0 : kind === 1 ? spread : -spread;
  const base = 57 + r.nextInt(12);
  const m = new Mix(3.6).note(base, 0, 1.3).note(base + cents / 100, 1.7, 1.6);
  return question({
    prompt: 'La 2ª nota está…',
    audio: m.out(),
    choices: ['Alta ↑', 'Afinada ✓', 'Baja ↓'],
    answer: [1, 0, 2][kind],
    explanation: kind === 0 ? 'Estaba afinada.' : `Estaba ${spread} cents ${kind === 1 ? 'arriba' : 'abajo'}.`,
    tag: 'Referencia → tu nota',
    hint: 'Si dos notas casi iguales «laten» (vibran), están cerca pero no iguales.',
  });
}

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

function degrees(r, lv) {
  const pool = lv === 1 ? [1, 3, 5] : lv === 2 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
  const deg = pool[r.nextInt(pool.length)];
  const key = r.nextInt(12);
  const m = new Mix(4.2);
  const root = 48 + key;
  m.chord([root, root + 4, root + 7], 0.1, 1.6);
  const noteMidi = 60 + key + MAJOR_SCALE[deg - 1] - (lv >= 4 && r.nextBool() ? 12 : 0);
  m.midi(noteMidi, 2.0, 1.8, { amp: 0.55 });
  const names = pool.map((e) => `${e}°`);
  const notePc = (key + MAJOR_SCALE[deg - 1]) % 12;
  return mk(r, '¿Qué grado es?', m.out(), names, `${deg}°`, `Grado ${deg}° de ${noteName(key)} · ${noteName(notePc)}`, {
    max: 7, ordered: true, tag: 'Primero la tónica, luego una nota', pcs: uniq([key % 12, notePc]), root: notePc,
    staff: [60 + key, noteMidi], hint: '1° = «en casa», 5° = estable y abierto, 3° = dulce.',
  });
}

function pianoNotes(r, lv) {
  const naturals = [0, 2, 4, 5, 7, 9, 11];
  const target = lv === 1 || lv === 3 ? naturals[r.nextInt(naturals.length)] : r.nextInt(12);
  const noRef = lv >= 5;
  const refPc = lv >= 3 ? r.nextInt(12) : 0;
  const ref = 60 + refPc;
  const tm = 60 + target;
  const m = new Mix(noRef ? 2.2 : 3.4);
  if (!noRef) m.midi(ref, 0.1, 1.2);
  m.midi(tm, noRef ? 0.1 : 1.5, 1.6);
  return question({
    kind: 'piano',
    prompt: '¿Qué nota suena?',
    tag: noRef ? 'Sin referencia: confía en tu memoria' : `Primero suena ${noteLabel(refPc)}, luego la nota a descubrir`,
    audio: m.out(),
    explanation: `Era ${noteLabel(target)}`,
    hint: 'Compara con la nota de referencia: ¿está más arriba o más abajo, y cuánto?',
    staff: noRef ? [tm] : [ref, tm],
    piano: pianoSpec({ low: 60, high: 72, answer: [target] }),
  });
}

// ── Acordes y armonía ────────────────────────────────────────────────────────
const invert = (midis) => [...midis.slice(1), midis[0] + 12];

function chordQuality(r, lv) {
  const pool = lv === 1 ? ['Mayor', 'Menor']
    : lv === 2 ? ['Mayor', 'Menor', 'Disminuido', 'Aumentado']
      : lv === 3 ? ['Mayor', 'Menor', 'Disminuido', 'Aumentado', 'Sus4']
        : lv === 4 ? ['Mayor', 'Menor', 'Séptima (dominante)', 'Mayor 7', 'Menor 7']
          : Object.keys(QUALITY);
  const q = pool[r.nextInt(pool.length)];
  const root = 48 + r.nextInt(12);
  let midis = QUALITY[q].map((e) => root + e);
  if (lv >= 5) {
    for (let i = r.nextInt(midis.length); i > 0; i--) midis = invert(midis);
  }
  const m = new Mix(3.0).chord(midis, 0.1, 2.4);
  return mk(r, '¿Qué acorde es?', m.out(), pool, q, `${q} · ${FORMULA[q]}`, {
    max: 5, pcs: uniq(QUALITY[q].map((e) => (root + e) % 12)), root: root % 12, tag: lv >= 5 ? 'Puede venir invertido' : null, staff: midis, staffChord: true,
  });
}

const NUMERALS = { I: [0, false], ii: [2, true], iii: [4, true], IV: [5, false], V: [7, false], vi: [9, true] };

function playNumeral(m, key, numeral, at, dur) {
  const [deg, minor] = NUMERALS[numeral];
  const root = 48 + ((key + deg) % 12);
  m.chord(minor ? [root, root + 3, root + 7] : [root, root + 4, root + 7], at, dur);
}

function progressions(r, lv) {
  const l1 = ['I – IV – V – I', 'I – V – vi – IV', 'I – vi – IV – V', 'vi – IV – I – V'];
  const l2 = ['I – IV – vi – V', 'ii – V – I – I', 'I – iii – IV – V', 'vi – V – IV – V', 'I – IV – I – V'];
  const l3 = ['IV – V – iii – vi', 'I – ii – IV – V', 'vi – ii – V – I', 'I – V – IV – V', 'IV – I – V – vi', 'ii – IV – I – V'];
  const pool = lv === 1 ? l1 : lv === 2 ? [...l1, ...l2] : [...l1, ...l2, ...l3];
  const prog = pool[r.nextInt(pool.length)];
  const key = r.nextInt(12);
  const step = lv >= 4 ? 1.15 : 1.7;
  const m = new Mix(2.2 + step * 4 + 1.2);
  playNumeral(m, key, 'I', 0.1, 1.4);
  prog.split(' – ').forEach((p, i) => playNumeral(m, key, p, 2.0 + i * step, step - 0.1));
  return mk(r, '¿Qué progresión es?', m.out(), pool, prog, `${prog} · tono de ${noteName(key)}`, {
    max: 4, tag: 'Primero la tónica (I) y luego 4 acordes', hint: 'Los números son los grados de la escala; en minúscula, acordes menores.',
  });
}

function chordRoot(r, lv) {
  const names = lv === 1 || lv === 3 ? ['Mayor', 'Menor'] : ['Mayor', 'Menor', 'Séptima (dominante)', 'Mayor 7', 'Menor 7'];
  const q = names[r.nextInt(names.length)];
  const root = 48 + r.nextInt(12);
  let midis = QUALITY[q].map((e) => root + e);
  let inv = 0;
  if (lv >= 3) {
    inv = r.nextInt(midis.length);
    for (let i = 0; i < inv; i++) midis = invert(midis);
  }
  const m = new Mix(3.0).chord(midis, 0.1, 2.4);
  return mk(r, '¿Cuál es la nota raíz?', m.out(), allNotes(), noteName(root), `${noteName(root)} ${q.toLowerCase()}${inv > 0 ? ' · invertido' : ''}`, {
    max: lv === 1 ? 4 : 5, tag: 'La que da nombre al acorde', pcs: uniq(midis.map((e) => e % 12)), root: root % 12, staff: midis, staffChord: true,
  });
}

function inversions(r, lv) {
  const seventh = lv === 3;
  const qs = lv === 1 ? ['Mayor'] : seventh ? ['Séptima (dominante)', 'Menor 7'] : ['Mayor', 'Menor'];
  const q = qs[r.nextInt(qs.length)];
  const root = 48 + r.nextInt(8);
  let midis = QUALITY[q].map((e) => root + e);
  const inv = r.nextInt(midis.length);
  for (let i = 0; i < inv; i++) midis = invert(midis);
  const m = new Mix(3.0).chord(midis, 0.1, 2.4);
  const pool = seventh ? ['Estado fundamental', '1ª inversión', '2ª inversión', '3ª inversión'] : ['Estado fundamental', '1ª inversión', '2ª inversión'];
  return mk(r, '¿En qué posición está?', m.out(), pool, pool[inv], inv === 0 ? 'La nota más grave es la raíz' : 'La nota más grave ya no es la raíz', {
    max: 4, ordered: true, tag: 'Escucha la nota más grave', pcs: uniq(midis.map((e) => e % 12)), root: midis[0] % 12, staff: midis, staffChord: true,
  });
}

// ── Melodía y escalas (en el teclado) ────────────────────────────────────────
function seqAudio(midis, step = 0.62, dur = 0.6) {
  const m = new Mix(midis.length * step + 1.2);
  midis.forEach((x, i) => m.midi(x, 0.1 + i * step, dur));
  return m.out();
}

const chordAudio = (midis) => new Mix(3.0).chord(midis, 0.1, 2.4).out();

function dictation(r, lv) {
  const n = [3, 4, 4, 5, 5, 6][clamp(lv - 1, 0, 5)];
  const out = [];
  if (lv >= 5) {
    // Cromático, saltos de hasta 5 semitonos
    let cur = r.nextInt(8);
    out.push(cur);
    while (out.length < n) {
      const nx = cur + (r.nextInt(11) - 5);
      if (nx < 0 || nx > 12 || nx === cur) continue;
      out.push(nx);
      cur = nx;
    }
  } else {
    const sc = [0, 2, 4, 5, 7, 9, 11, 12];
    const hi = lv === 1 ? 4 : 7; // grados disponibles
    let idx = r.nextInt(hi - 1);
    out.push(sc[idx]);
    while (out.length < n) {
      const maxLeap = lv <= 2 ? 1 : 3;
      const d = r.nextInt(maxLeap * 2 + 1) - maxLeap;
      const ni = idx + d;
      if (d === 0 || ni < 0 || ni > hi) continue;
      idx = ni;
      out.push(sc[idx]);
    }
  }
  const midis = out.map((o) => 60 + o);
  const m = new Mix(2.2 + n * 0.8).chord([60, 64, 67], 0.1, 1.2);
  for (let i = 0; i < n; i++) m.midi(midis[i], 1.7 + i * 0.8, 0.75);
  return question({
    kind: 'piano',
    prompt: 'Toca la melodía',
    tag: `Primero el acorde de ${noteLabel(0)} · después ${n} notas, en orden`,
    audio: m.out(),
    explanation: out.map((o) => noteName(o)).join(' – '),
    hint: 'Canta la melodía en tu cabeza antes de buscar las notas.',
    staff: midis,
    piano: pianoSpec({ low: 60, high: 76, answer: out.map((o) => o % 12), ordered: true }),
  });
}

function buildInterval(r, lv) {
  const pool = lv === 1 ? [3, 4, 7, 12] : lv === 2 ? [2, 3, 4, 5, 7, 9, 12] : ALL_IV;
  const iv = pick(r, pool);
  const up = lv < 4 ? true : r.nextBool();
  const rootPc = lv === 1 ? pick(r, [0, 2, 4, 5, 7, 9, 11]) : r.nextInt(12);
  const root = (up ? 60 : 72) + (rootPc % 12) - (up ? 0 : rootPc > 4 ? 12 : 0);
  const target = up ? root + iv : root - iv;
  const tpc = mod(target, 12);
  const m = new Mix(2.8).midi(root, 0.1, 1.0).midi(target, 1.3, 1.3);
  return question({
    kind: 'piano',
    prompt: `${IV[iv]} ${up ? '↑' : '↓'} de ${noteLabel(rootPc)}`,
    tag: 'Toca la nota que forma el intervalo',
    explanation: `${IV[iv]} ${up ? 'arriba' : 'abajo'} de ${noteName(rootPc)} = ${noteName(tpc)} (${iv} semitonos)`,
    hint: 'Cuenta los semitonos: cada tecla, blanca o negra, es uno.',
    staff: [root, target],
    revealAudio: m.out(),
    piano: pianoSpec({ low: 60, high: 72, answer: [tpc] }),
  });
}

function buildChord(r, lv) {
  const quals = lv === 1 ? ['Mayor', 'Menor']
    : lv === 2 ? ['Mayor', 'Menor', 'Disminuido', 'Aumentado', 'Sus4']
      : lv === 3 ? ['Séptima (dominante)', 'Mayor 7', 'Menor 7']
        : Object.keys(QUALITY);
  const q = quals[r.nextInt(quals.length)];
  const rootPc = lv === 1 ? pick(r, [0, 2, 4, 5, 7, 9]) : r.nextInt(12);
  const midis = QUALITY[q].map((e) => 60 + rootPc + e);
  const pcs = midis.map((e) => e % 12);
  return question({
    kind: 'piano',
    prompt: chordSymbol(rootPc, q),
    tag: 'Forma el acorde: toca todas sus notas',
    explanation: `${chordSymbol(rootPc, q)} = ${pcs.map((p) => noteName(p)).join(' – ')}`,
    hint: `${FORMULA[q]}.`,
    staff: midis,
    staffChord: true,
    revealAudio: chordAudio(midis),
    piano: pianoSpec({ low: 60, high: 79, answer: pcs, autoCheck: false }),
  });
}

function buildScale(r, lv) {
  const roots = lv === 1 ? [0, 7, 5, 2] : range(12);
  const kind = lv === 1 || lv === 2 ? 0 : lv === 3 ? 1 : lv === 4 ? 2 : r.nextInt(3); // 0 mayor · 1 menor natural · 2 menor armónica
  const root = roots[r.nextInt(roots.length)];
  const steps = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11]][kind];
  const pcs = steps.map((x) => (root + x) % 12);
  const midis = [...steps.map((x) => 60 + root + x), 72 + root];
  return question({
    kind: 'piano',
    prompt: `Escala de ${noteLabel(root)} ${['mayor', 'menor', 'menor armónica'][kind]}`,
    tag: 'Toca las 7 notas, de la raíz hacia arriba',
    explanation: pcs.map((p) => noteName(p)).join(' – '),
    hint: ['Mayor: T–T–S–T–T–T–S (T = tono, S = semitono).', 'Menor natural: T–S–T–T–S–T–T.', 'Menor armónica: como la natural pero con la 7ª subida medio tono.'][kind],
    staff: midis,
    revealAudio: seqAudio(midis, 0.34, 0.32),
    piano: pianoSpec({ low: 60, high: 83, answer: pcs, ordered: true }),
  });
}

// ── Guitarra y bajo ──────────────────────────────────────────────────────────
const G_STR = [40, 45, 50, 55, 59, 64];
const G_LABEL = ['6ª · Mi grave', '5ª · La', '4ª · Re', '3ª · Sol', '2ª · Si', '1ª · Mi agudo'];

function guitarStrings(r, lv) {
  const idx = lv === 1 ? r.nextInt(3) : lv === 2 ? 3 + r.nextInt(3) : r.nextInt(6);
  const m = new Mix(2.8).midi(G_STR[idx], 0.1, 2.4, { inst: 'guitar', amp: 0.6 });
  const pool = lv === 1 ? G_LABEL.slice(0, 3) : lv === 2 ? G_LABEL.slice(3) : G_LABEL;
  return mk(r, '¿Qué cuerda suena?', m.out(), pool, G_LABEL[idx], `Cuerda ${G_LABEL[idx]} (${noteName(G_STR[idx])})`, {
    max: 6, ordered: true, tag: 'Al aire', fret: fretViz({ strings: 6, row: 5 - idx, fret: 0, note: noteName(G_STR[idx]) }),
  });
}

const B_STR = [28, 33, 38, 43];
const B_LABEL = ['4ª · Mi', '3ª · La', '2ª · Re', '1ª · Sol'];

function bassStrings(r, lv) {
  const idx = lv === 1 ? r.nextInt(2) : r.nextInt(4);
  const m = new Mix(2.8).midi(B_STR[idx], 0.1, 2.4, { inst: 'bass', amp: 0.7 });
  const pool = lv === 1 ? B_LABEL.slice(0, 2) : B_LABEL;
  return mk(r, '¿Qué cuerda suena?', m.out(), pool, B_LABEL[idx], `Cuerda ${B_LABEL[idx]} (${noteName(B_STR[idx])})`, {
    max: 4, ordered: true, tag: 'Al aire', fret: fretViz({ strings: 4, row: 3 - idx, fret: 0, note: noteName(B_STR[idx]) }),
  });
}

function fretQ(r, lv, open, labels, inst) {
  const strings = lv === 1 ? Math.min(2, open.length) : open.length;
  const maxFret = lv === 1 || lv === 2 ? 5 : lv === 3 ? 7 : 12;
  const s = r.nextInt(strings);
  const idx = open.length - 1 - s; // la cuerda 1 es la más aguda
  const fret = r.nextInt(maxFret + 1);
  const midi = open[idx] + fret;
  const pc = midi % 12;
  return mk(r, '¿Qué nota es?', null, allNotes(), noteName(pc), `${noteName(open[idx])} + ${fret} trastes = ${noteName(pc)}`, {
    max: lv >= 5 ? 12 : 4, ordered: lv >= 5, tag: `Cuerda ${labels[idx].split(' ')[0]} · traste ${fret}`,
    fret: fretViz({ strings: open.length, row: s, fret, note: noteName(pc), ask: true }),
    hint: 'Cada traste sube un semitono. Entre Mi–Fa (E–F) y Si–Do (B–C) no hay sostenido.',
    revealAudio: new Mix(2.2).midi(midi, 0.05, 1.9, { inst, amp: 0.7 }).out(),
  });
}

const guitarFrets = (r, lv) => fretQ(r, lv, G_STR, G_LABEL, 'guitar');
const bassFrets = (r, lv) => fretQ(r, lv, B_STR, B_LABEL, 'bass');

function capo(r, lv) {
  const shapes = [['C', 0, false], ['D', 2, false], ['E', 4, false], ['G', 7, false], ['A', 9, false], ['Am', 9, true], ['Em', 4, true], ['Dm', 2, true]];
  const sh = shapes[r.nextInt(lv === 1 ? 5 : shapes.length)];
  const cp = 1 + r.nextInt(lv === 1 ? 4 : lv === 2 ? 7 : 9);
  const chord = (c) => `${noteName(sh[1] + c)}${sh[2] ? 'm' : ''}`;
  const correct = chord(cp);
  const pool = uniq([-2, -1, 1, 2, 3, -3].map((d) => chord(cp + d)));
  const rootPc = (sh[1] + cp) % 12;
  const voicing = guitarVoicing(rootPc, sh[2] ? [0, 3, 7] : [0, 4, 7]);
  const strum = new Mix(3.0).chord(voicing, 0.05, 2.4, { inst: 'guitar', strum: 0.035, amp: 1.0 }).out();
  return mk(r, '¿Qué acorde suena?', null, [correct, ...pool], correct, `${sh[0]} + ${cp} trastes = ${correct}`, {
    max: 4, tag: `Forma ${sh[0]} · cejilla en el ${cp}`, fret: fretViz({ strings: 6, row: 2, fret: cp, capo: cp }),
    hint: 'Cada traste de cejilla sube un semitono.', revealAudio: strum,
  });
}

const G_OPEN = [64, 59, 55, 50, 45, 40];
const B_OPEN = [43, 38, 33, 28];
const G_TAB_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'];
const B_TAB_LABELS = ['G', 'D', 'A', 'E'];

function findFret(r, lv, open) {
  const rows = open.length;
  const lowRows = lv === 1 || lv === 3;
  const candRows = lowRows ? [rows - 2, rows - 1] : range(rows);
  const row = candRows[r.nextInt(candRows.length)];
  const naturals = [0, 2, 4, 5, 7, 9, 11];
  const pc = lv <= 2 ? naturals[r.nextInt(naturals.length)] : r.nextInt(12);
  const fi = fretInput(open, row, pc);
  return question({
    kind: 'fret',
    prompt: `Toca ${noteLabel(pc)}`,
    tag: `En la cuerda ${row + 1}ª`,
    explanation: `${noteName(pc)} en la cuerda ${row + 1}ª: traste ${fi.firstFret}${fi.firstFret === 0 ? ' (al aire)' : ''}`,
    hint: `Parte de la cuerda al aire (${noteName(open[row])}) y sube un semitono por traste.`,
    fretIn: fi,
  });
}

const findFretGuitar = (r, lv) => findFret(r, lv, G_OPEN);
const findFretBass = (r, lv) => findFret(r, lv, B_OPEN);

// ── Lectura musical ──────────────────────────────────────────────────────────
const NATURAL_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const staffPlace = (m) => (m >= 60 && m <= 77 ? 'octava central' : m < 60 ? 'debajo del Do central' : 'arriba, con líneas adicionales');

function readNotes(r, lv) {
  const [lo, hi, sharps] = {
    1: [60, 67, false], // Do4–Sol4
    2: [60, 72, false], // una octava
    3: [55, 81, false], // con líneas adicionales
    4: [48, 60, false], // clave de fa
    5: [40, 62, false], // clave de fa con líneas adicionales
  }[lv] ?? [43, 79, true]; // ambas claves y alteraciones
  const cands = [];
  for (let m = lo; m <= hi; m++) if (sharps || NATURAL_PCS.has(m % 12)) cands.push(m);
  const m = cands[r.nextInt(cands.length)];
  const low = Math.floor(m / 12) * 12;
  return question({
    kind: 'piano',
    prompt: '¿Qué nota es?',
    tag: lv >= 4 && lv <= 5 ? 'Clave de fa · tócala en el teclado' : 'Léela en el pentagrama y tócala',
    explanation: `${noteLabel(m % 12)} · ${staffPlace(m)}`,
    hint: m < 57 ? 'En clave de fa, la 4ª línea (donde están los puntos de la clave) es Fa.' : 'En clave de sol, la 2ª línea (donde se enrosca la clave) es Sol.',
    staff: [m],
    staffShown: true,
    revealAudio: new Mix(2.0).midi(m, 0.05, 1.7).out(),
    piano: pianoSpec({ low, high: low + 16, answer: [m % 12] }),
  });
}

function readIntervals(r, lv) {
  const pool = lv === 1 ? [3, 4, 5, 7, 12] : lv === 2 ? [2, 3, 4, 5, 7, 8, 9, 12] : ALL_IV;
  const iv = pick(r, pool);
  const root = 60 + pick(r, [0, 2, 4, 5, 7, 9]);
  const harmonic = lv >= 3 && r.nextBool();
  const m = new Mix(3.0);
  if (harmonic) {
    m.chord([root, root + iv], 0.05, 2.2);
  } else {
    m.midi(root, 0.05, 1.0);
    m.midi(root + iv, 1.1, 1.4);
  }
  return mk(r, '¿Qué intervalo ves?', null, pool.map((e) => IV[e]), IV[iv], `${IV[iv]} · ${iv} semitonos (${noteName(root)} → ${noteName(root + iv)})`, {
    max: 6, ordered: true, tag: 'Cuenta líneas y espacios', staff: [root, root + iv], staffChord: harmonic, staffShown: true, revealAudio: m.out(),
    hint: 'De línea a línea (o de espacio a espacio) es una 3ª; de línea a espacio contiguo, una 2ª.',
  });
}

function readChords(r, lv) {
  const quals = lv === 1 ? ['Mayor', 'Menor'] : lv === 2 ? ['Mayor', 'Menor', 'Disminuido', 'Aumentado'] : ['Mayor', 'Menor', 'Séptima (dominante)', 'Mayor 7', 'Menor 7'];
  const q = quals[r.nextInt(quals.length)];
  const rootPc = pick(r, [0, 2, 4, 5, 7, 9]);
  const midis = QUALITY[q].map((e) => 60 + rootPc + e);
  const correct = chordSymbol(rootPc, q);
  const pool = uniq([correct, ...quals.map((qq) => chordSymbol(rootPc, qq)), chordSymbol((rootPc + 2) % 12, q), chordSymbol((rootPc + 5) % 12, q)]);
  return mk(r, '¿Qué acorde es?', null, pool, correct, `${correct} = ${midis.map((x) => noteName(x)).join(' – ')}`, {
    max: 4, tag: 'La nota de abajo es la raíz', staff: midis, staffChord: true, staffShown: true, revealAudio: chordAudio(midis),
    pcs: uniq(midis.map((e) => e % 12)), root: rootPc,
  });
}

function readTab(r, lv, bass) {
  const open = bass ? B_OPEN : G_OPEN;
  const labels = bass ? B_TAB_LABELS : G_TAB_LABELS;
  const rows = open.length;
  const [rowPool, maxFret] = lv === 1 ? [bass ? [2, 3] : [3, 4, 5], 3] : lv === 2 ? [range(rows), 5] : lv === 3 ? [range(rows), 7] : [range(rows), 12];
  const row = rowPool[r.nextInt(rowPool.length)];
  const fret = r.nextInt(maxFret + 1);
  const pc = (open[row] + fret) % 12;
  return question({
    kind: 'fret',
    prompt: 'Toca lo que dice la tablatura',
    tag: `Cuerda ${labels[row]} (${row + 1}ª) · traste ${fret}`,
    explanation: `Traste ${fret} de la cuerda ${row + 1}ª = ${noteLabel(pc)}`,
    hint: 'En la tablatura la línea de arriba es la cuerda más aguda (1ª) y el número es el traste (0 = al aire).',
    fretIn: fretInput(open, row, pc),
    tab: { strings: rows, notes: [{ row, fret }], labels },
  });
}

const readTabGuitar = (r, lv) => readTab(r, lv, false);
const readTabBass = (r, lv) => readTab(r, lv, true);

/** Cifrado americano ↔ nombres latinos. */
function cipher(r, lv) {
  if (lv === 3) {
    const q = pick(r, [0, 1]) === 0 ? 'Mayor' : 'Menor';
    const pc = r.nextInt(12);
    const sym = `${LETTER_NAMES[pc]}${q === 'Menor' ? 'm' : ''}`;
    const latin = (p) => `${SOLFEGE_NAMES[p]} ${q.toLowerCase()}`;
    const pool = uniq([latin(pc), ...[2, 5, 7, 9].map((d) => latin((pc + d) % 12)), `${SOLFEGE_NAMES[pc]} ${q === 'Mayor' ? 'menor' : 'mayor'}`]);
    return mk(r, `¿Qué acorde es ${sym}?`, null, pool, latin(pc), `${sym} = ${latin(pc)}${q === 'Menor' ? ' (la «m» significa menor)' : ' (sin letra = mayor)'}`, {
      max: 4, tag: 'Cifrado americano → nombre latino', hint: 'A = La · B = Si · C = Do · D = Re · E = Mi · F = Fa · G = Sol',
    });
  }
  const nat = [0, 2, 4, 5, 7, 9, 11];
  const pc = lv === 1 ? nat[r.nextInt(7)] : r.nextInt(12);
  if (r.nextBool()) {
    return mk(r, `¿Cómo se llama ${LETTER_NAMES[pc]}?`, null, lv === 1 ? nat.map((p) => SOLFEGE_NAMES[p]) : SOLFEGE_NAMES, SOLFEGE_NAMES[pc], `${LETTER_NAMES[pc]} = ${SOLFEGE_NAMES[pc]}`, {
      max: 4, tag: 'Cifrado americano → latino', hint: 'Las letras empiezan en La: A = La, B = Si, C = Do, D = Re, E = Mi, F = Fa, G = Sol.',
    });
  }
  return mk(r, `¿Qué letra es ${SOLFEGE_NAMES[pc]}?`, null, lv === 1 ? nat.map((p) => LETTER_NAMES[p]) : LETTER_NAMES, LETTER_NAMES[pc], `${SOLFEGE_NAMES[pc]} = ${LETTER_NAMES[pc]}`, {
    max: 4, tag: 'Latino → cifrado americano', hint: 'Do = C, Re = D, Mi = E, Fa = F, Sol = G, La = A, Si = B.',
  });
}

// ── Ritmo ────────────────────────────────────────────────────────────────────
const ev = (dur, rest = false) => ({ dur, rest });

/** Inicio (en semicorcheas) de cada nota que suena (sin contar silencios). */
export function rhythmOnsets(evs) {
  const out = [];
  let t = 0;
  for (const e of evs) {
    if (!e.rest) out.push(t);
    t += e.dur;
  }
  return out;
}

export function rhythmEventName(e) {
  const base = { 16: 'redonda', 8: 'blanca', 6: 'negra con puntillo', 4: 'negra', 3: 'corchea con puntillo', 2: 'corchea' }[e.dur] ?? 'semicorchea';
  return e.rest ? `silencio de ${base}` : base;
}

/** Figuras por pulso según el nivel (en semicorcheas; rest = silencio). */
function cells(lv) {
  const n = (d) => ev(d);
  const s = (d) => ev(d, true);
  const c = [[n(4)], [n(4)]];
  if (lv >= 2) c.push([s(4)], [n(2), n(2)], [n(2), n(2)]);
  if (lv >= 3) c.push([s(2), n(2)], [n(2), s(2)]);
  if (lv >= 4) c.push([n(1), n(1), n(1), n(1)], [n(2), n(1), n(1)], [n(1), n(1), n(2)]);
  if (lv >= 5) c.push([n(3), n(1)], [n(1), n(2), n(1)], [n(1), n(3)]);
  if (lv >= 6) c.push([s(1), n(1), n(1), n(1)], [n(1), n(1), s(2)], [s(2), n(1), n(1)]);
  return c;
}

/** Un compás de 4/4 al azar para el nivel (blancas y negras con puntillo cuando caben). */
function bar(r, lv) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const out = [];
    let beat = 0;
    while (beat < 4) {
      if ((beat === 0 || beat === 2) && r.nextInt(lv <= 2 ? 4 : 7) === 0) {
        out.push(lv >= 4 && r.nextBool() ? ev(6) : ev(8));
        if (out[out.length - 1].dur === 6) out.push(ev(2));
        beat += 2;
        continue;
      }
      const cs = cells(lv);
      out.push(...cs[r.nextInt(cs.length)].map((e) => ({ ...e })));
      beat++;
    }
    const notes = out.filter((e) => !e.rest).length;
    // Que haya al menos 3 golpes, que empiece con golpe en niveles bajos y que use las figuras nuevas del nivel.
    if (notes < 3 || (lv <= 3 && out[0].rest)) continue;
    if (lv >= 4 && !out.some((e) => e.dur === 1 || e.dur === 3)) continue;
    if (lv === 2 && !out.some((e) => e.dur === 2)) continue;
    return out;
  }
  return [ev(4), ev(4), ev(4), ev(4)];
}

const bpmFor = (lv) => [70, 76, 82, 72, 78, 84][clamp(lv - 1, 0, 5)];

/** Cuenta de 4 con clic y luego [bars] compases con hi-hat suave en cada pulso; si [pattern], la tarola toca el ritmo en el 1er compás tras la cuenta. */
function rhythmAudio(beat, { pattern = null, bars = 1, sixteenth = 0 } = {}) {
  const m = new Mix(0.1 + (4 + bars * 4) * beat + 1.0);
  for (let i = 0; i < 4; i++) m.drum(i === 0 ? 'clickAccent' : 'click', 0.1 + i * beat, { amp: 0.9 });
  for (let i = 0; i < bars * 4; i++) m.drum('hihat', 0.1 + (4 + i) * beat, { amp: i % 4 === 0 ? 0.45 : 0.3 });
  if (pattern) for (const o of pattern) m.drum('snare', 0.1 + 4 * beat + o * sixteenth, { amp: 0.85 });
  return m.out();
}

function rhythmTap(r, lv) {
  const evs = bar(r, lv);
  const subdiv = lv === 1 ? 1 : lv <= 3 ? 2 : 4;
  const onsets = rhythmOnsets(evs);
  const per = Math.trunc(4 / subdiv);
  // En niveles con negras/corcheas, la rejilla solo tiene esas casillas.
  const ok = onsets.every((o) => o % per === 0);
  const slots = ok ? onsets.map((o) => Math.trunc(o / per)) : onsets;
  const sd = ok ? subdiv : 4;
  const bpm = bpmFor(lv) + (lv >= 6 ? 8 : 0);
  const spec = rhythmSpec({ bpm, beats: 4, subdiv: sd, slots, toleranceMs: [140, 120, 110, 100, 90, 85][clamp(lv - 1, 0, 5)] });
  const syl = ['', 'e', 'y', 'a'];
  return question({
    kind: 'rhythm',
    prompt: 'Toca el ritmo',
    tag: 'Cuatro golpes de cuenta y luego un compás: golpea donde hay puntos',
    audio: rhythmAudio(spec.beatSec),
    explanation: `Los golpes caían en: ${slots.map((x) => (sd === 1 ? `${x + 1}` : `${Math.trunc(x / sd) + 1}${syl[(x % sd) * Math.trunc(4 / sd)]}`)).join(' · ')}`,
    hint: 'Siente el pulso y deja que el hi-hat te guíe; no corras.',
    rhythm: spec,
    notation: evs,
  });
}

function rhythmRead(r, lv) {
  const evs = bar(r, lv);
  const spec = rhythmSpec({ bpm: bpmFor(lv), beats: 4, subdiv: 4, slots: rhythmOnsets(evs), toleranceMs: [140, 125, 115, 100, 92, 85][clamp(lv - 1, 0, 5)], events: evs });
  return question({
    kind: 'rhythm',
    prompt: 'Lee y toca el ritmo',
    tag: 'Cuenta de 4 y luego toca lo que está escrito',
    audio: rhythmAudio(spec.beatSec),
    explanation: evs.map(rhythmEventName).join(' · '),
    hint: 'Negra = 1 pulso · corchea = ½ · semicorchea = ¼. Los silencios también cuentan: no toques en ellos.',
    rhythm: spec,
    notation: evs,
  });
}

function rhythmImitate(r, lv) {
  const evs = bar(r, lv);
  const bpm = bpmFor(lv);
  const beat = 60 / bpm;
  const onsets = rhythmOnsets(evs);
  // Cuenta (4) + compás que suena + compás para tu respuesta
  const spec = rhythmSpec({ bpm, beats: 4, subdiv: 4, slots: onsets, toleranceMs: [140, 125, 115, 100, 90][clamp(lv - 1, 0, 4)], events: evs, startBeat: 8, hidden: true });
  return question({
    kind: 'rhythm',
    prompt: 'Escucha y repite',
    tag: 'Suena el ritmo en la tarola; en el compás siguiente, tócalo tú',
    audio: rhythmAudio(beat, { pattern: onsets, bars: 2, sixteenth: beat / 4 }),
    explanation: evs.map(rhythmEventName).join(' · '),
    hint: 'Memoriza el ritmo como una frase («ta ta ti-ti ta») y repítelo igual.',
    rhythm: spec,
    notation: evs,
  });
}

function rhythmDictation(r, lv) {
  const evs = bar(r, lv);
  const keyOf = (l) => l.map((e) => `${e.dur}${e.rest ? 'r' : ''}`).join(',');
  const options = [evs];
  const keys = new Set([keyOf(evs)]);
  let guard = 0;
  while (options.length < 3 && guard++ < 60) {
    const o = bar(r, lv);
    const k = keyOf(o);
    if (!keys.has(k)) {
      keys.add(k);
      options.push(o);
    }
  }
  shuffle(options, r);
  const answer = options.indexOf(evs);
  const beat = 60 / bpmFor(lv);
  return question({
    prompt: '¿Cuál ritmo suena?',
    tag: 'Escucha la tarola después de la cuenta',
    audio: rhythmAudio(beat, { pattern: rhythmOnsets(evs), sixteenth: beat / 4 }),
    choices: options.map((_, i) => `Opción ${i + 1}`),
    choiceRhythms: options,
    answer,
    explanation: evs.map(rhythmEventName).join(' · '),
    hint: 'Fíjate primero dónde hay golpes juntos (corcheas o semicorcheas) y dónde hay silencios.',
  });
}

function meter(r, lv) {
  const pool = lv === 1 ? ['4/4', '3/4'] : lv === 2 ? ['4/4', '3/4', '2/4'] : lv === 3 ? ['4/4', '3/4', '2/4', '6/8'] : ['4/4', '3/4', '2/4', '6/8', '5/4'];
  const c = pool[r.nextInt(pool.length)];
  const m = new Mix(9.0);
  const bpm = 104;
  const beat = 60 / bpm;
  if (c === '6/8') {
    const eighth = beat / 1.5;
    for (let i = 0; i < 24; i++) {
      const t = 0.1 + i * eighth;
      m.drum('hihat', t, { amp: 0.35 });
      if (i % 6 === 0) m.drum('kick', t, { amp: 0.9 });
      if (i % 6 === 3) m.drum('snare', t, { amp: 0.6 });
    }
  } else {
    const n = parseInt(c.split('/')[0], 10);
    for (let i = 0; i < n * 4; i++) {
      const t = 0.1 + i * beat;
      m.drum('hihat', t, { amp: 0.35 });
      if (i % n === 0) m.drum('kick', t, { amp: 0.95 });
      else m.drum('stick', t, { amp: 0.4 });
    }
  }
  const top = c.split('/')[0];
  const beats = c === '6/8' ? [2, 0, 0, 1, 0, 0] : [2, ...Array(parseInt(top, 10) - 1).fill(1)];
  return mk(r, '¿Qué compás es?', m.out(), pool, c, c === '6/8' ? '6/8 · dos grupos de tres' : `${c} · el bombo vuelve cada ${top}`, {
    max: 5, ordered: true, tag: 'Busca el bombo (el pulso fuerte)', beats,
  });
}

function subdivision(r, lv) {
  const pool = lv === 1 ? ['Negras', 'Corcheas', 'Semicorcheas'] : lv === 2 ? ['Negras', 'Corcheas', 'Tresillos', 'Semicorcheas'] : ['Negras', 'Corcheas', 'Tresillos', 'Semicorcheas', 'Shuffle (swing)'];
  const c = pool[r.nextInt(pool.length)];
  const bpm = lv >= 4 ? 100 : 84;
  const beat = 60 / bpm;
  const m = new Mix(8 * beat + 1.0);
  const offs = { Corcheas: [0.5], Tresillos: [1 / 3, 2 / 3], Semicorcheas: [0.25, 0.5, 0.75], 'Shuffle (swing)': [2 / 3] }[c] ?? [];
  for (let b = 0; b < 8; b++) {
    const t0 = 0.1 + b * beat;
    m.drum('kick', t0, { amp: 0.95 });
    if (b % 2 === 1) m.drum('snare', t0, { amp: 0.55 });
    for (const o of offs) m.drum('hihat', t0 + o * beat, { amp: 0.4 });
    if (c !== 'Negras') m.drum('hihat', t0, { amp: 0.5 });
  }
  const one = { Corcheas: [2, 1], Tresillos: [2, 1, 1], Semicorcheas: [2, 1, 1, 1], 'Shuffle (swing)': [2, 0, 1] }[c] ?? [2];
  const explain = {
    Negras: '1 golpe por pulso',
    Corcheas: '2 golpes por pulso · «1 y 2 y»',
    Tresillos: '3 golpes por pulso · «tri-pi-let»',
    Semicorcheas: '4 golpes por pulso · «1 e y a»',
  }[c] ?? '2 desiguales: largo–corto';
  return mk(r, '¿Qué subdivisión es?', m.out(), pool, c, explain, {
    max: 5, ordered: true, tag: 'Bombo y tarola en el pulso · cuenta el hi-hat', beats: [...one, -1, ...one, -1, ...one, -1, ...one],
  });
}

function tempo(r, lv) {
  const spacing = [30, 20, 15, 10, 6][clamp(lv - 1, 0, 4)];
  const all = [];
  for (let v = 60; v <= 160; v += spacing) all.push(v);
  const correct = all[r.nextInt(all.length)];
  const m = new Mix((8 * 60) / correct + 0.5);
  const beat = 60 / correct;
  for (let i = 0; i < 8; i++) m.drum(i % 4 === 0 ? 'clickAccent' : 'click', 0.1 + i * beat, { amp: 0.9 });
  return mk(r, '¿Cuántos BPM?', m.out(), all.map((e) => `${e} BPM`), `${correct} BPM`, `${correct} BPM · ${Math.round(60000 / correct)} ms por pulso`, {
    max: 4, ordered: true, tag: 'Cuenta los pulsos', beats: [2, 1, 1, 1], hint: 'Caminar tranquilo ≈ 100 BPM.',
  });
}

// ── Sonido y dirección ───────────────────────────────────────────────────────
const THIRDS = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000];
/** Como Dart: (f / 1000).toString() da «1.0» para enteros → «1,0 kHz». */
function hzLabel(f) {
  if (f < 1000) return `${f} Hz`;
  const k = f / 1000;
  return `${(Number.isInteger(k) ? k.toFixed(1) : String(k)).replace('.', ',')} kHz`;
}

function frequencies(r, lv) {
  let idx;
  let choiceIdx;
  if (lv === 1) {
    choiceIdx = [0, 6, 12, 18];
    idx = choiceIdx[r.nextInt(4)];
  } else if (lv === 2) {
    choiceIdx = [0, 3, 6, 9, 12, 15, 18];
    idx = choiceIdx[r.nextInt(choiceIdx.length)];
  } else {
    idx = 2 + r.nextInt(16);
    choiceIdx = lv === 3 ? [idx - 2, idx - 1, idx, idx + 1, idx + 2] : [idx - 1, idx, idx + 1];
  }
  const f = THIRDS[idx];
  const m = new Mix(2.2).noiseBand(f, 0.1, 1.9, { q: lv >= 3 ? 9 : 5, seed: r.nextInt(9999) });
  const pool = choiceIdx.map((i) => hzLabel(THIRDS[i]));
  const desc = f < 250 ? 'graves, cuerpo' : f < 1000 ? 'medios bajos, calidez' : f < 4000 ? 'medios altos, presencia' : 'agudos, brillo';
  return mk(r, '¿Qué frecuencia es?', m.out(), pool, hzLabel(f), `${hzLabel(f)} · ${desc}`, {
    max: lv === 1 ? 4 : 5, ordered: true, tag: 'Ruido filtrado', hz: f,
  });
}

function transposition(r, lv) {
  const key = r.nextInt(12);
  const mode = lv === 4 ? r.nextInt(3) + 1 : lv;
  if (mode <= 2) {
    const degs = mode === 1 ? ['I', 'IV', 'V'] : ['ii', 'iii', 'IV', 'V', 'vi'];
    const d = degs[r.nextInt(degs.length)];
    const [deg, minor] = NUMERALS[d];
    const correct = `${noteName(key + deg)}${minor ? 'm' : ''}`;
    const pool = range(12).map((i) => `${noteName(i)}${minor ? 'm' : ''}`);
    return mk(r, `En ${noteName(key)}, ¿cuál es el ${d}?`, null, pool, correct, `En ${noteName(key)}: ${d} = ${correct}`, {
      max: 4, tag: 'Acorde por grado', pcs: uniq([key % 12, (key + deg) % 12]), root: (key + deg) % 12,
    });
  }
  const shift = (1 + r.nextInt(6)) * (r.nextBool() ? 1 : -1);
  const a = Math.abs(shift);
  const correct = noteName(key + shift);
  return mk(r, `${noteName(key)} ${shift > 0 ? '↑' : '↓'} ${a} ${a === 1 ? 'semitono' : 'semitonos'} = ?`, null, allNotes(), correct, `${noteName(key)} ${shift > 0 ? '+' : '−'} ${a} semitonos = ${correct}`, {
    max: 4, tag: '¿En qué tono queda la canción?', pcs: uniq([key % 12, mod(key + shift, 12)]), root: mod(key + shift, 12),
  });
}

// ── Voz ──────────────────────────────────────────────────────────────────────
function singNote(r, lv) {
  const tol = [50, 35, 25, 40, 35][clamp(lv - 1, 0, 4)]; // margen en cents (más tolerante)
  const refPc = r.nextInt(12);
  const ref = 52 + mod(refPc - 52, 12);
  let target = refPc;
  let prompt = 'Canta esta nota';
  if (lv >= 4) {
    const iv = lv === 4 ? pick(r, [4, 7]) : pick(r, [3, 4, 5, 7, 8, 9, 12]);
    target = (refPc + iv) % 12;
    prompt = `Canta una ${IV[iv]} arriba`;
  }
  const m = new Mix(2.4).midi(ref, 0.1, 2.0, { amp: 0.6 });
  const staffMidi = lv >= 4 ? ref + mod(target - refPc, 12) : ref;
  return question({
    kind: 'sing',
    prompt,
    tag: lv >= 4 ? 'Escucha la nota de referencia' : 'Escucha la nota y cántala (en la octava que te acomode)',
    audio: m.out(),
    explanation: lv >= 4 ? `Había que cantar ${noteLabel(target)}` : `Era ${noteLabel(target)}`,
    hint: 'Hum suave, sin forzar: deja que la voz se acomode a la nota.',
    staff: [staffMidi],
    staffShown: true,
    sing: { targetPc: target, toleranceCents: tol, targetMidi: staffMidi },
  });
}

/** Canta un intervalo a partir de una nota de referencia. */
function singInterval(r, lv) {
  const pool = { 1: [0], 2: [3, 4], 3: [5, 7], 4: [12, 7], 5: [2, 3, 4, 5, 7, 9, 12] }[lv] ?? [3, 4, 5, 7, 12];
  const iv = pick(r, pool);
  const down = lv >= 6;
  const refPc = r.nextInt(12);
  const base = down ? 57 : 50;
  const ref = base + mod(refPc - base, 12);
  const target = mod(refPc + (down ? -iv : iv), 12);
  const m = new Mix(2.6).midi(ref, 0.1, 2.2, { amp: 0.6 });
  const what = iv === 0 ? 'la misma nota (unísono)' : `una ${IV[iv]} ${down ? 'abajo' : 'arriba'}`;
  const staffTarget = ref + (down ? -iv : iv);
  return question({
    kind: 'sing',
    prompt: iv === 0 ? 'Canta al unísono' : `Canta ${IV[iv].toLowerCase()} ${down ? '↓' : '↑'}`,
    tag: `Escucha ${noteLabel(refPc)} y canta ${what}`,
    audio: m.out(),
    explanation: `Desde ${noteLabel(refPc)}, ${what} = ${noteLabel(target)}`,
    hint: iv === 0 ? 'Iguala la nota que escuchas: tararéala suave hasta que «se funda» con ella.' : 'Canta primero la nota de referencia en tu mente y luego sube (o baja) por la escala hasta llegar.',
    staff: [ref, staffTarget],
    staffShown: true,
    sing: { targetPc: target, toleranceCents: lv <= 2 ? 40 : 32, targetMidi: staffTarget },
  });
}

// ── Ejercicios nuevos ────────────────────────────────────────────────────────
const SCALE_TYPES = {
  'Mayor': [0, 2, 4, 5, 7, 9, 11, 12],
  'Menor natural': [0, 2, 3, 5, 7, 8, 10, 12],
  'Menor armónica': [0, 2, 3, 5, 7, 8, 11, 12],
  'Pentatónica mayor': [0, 2, 4, 7, 9, 12],
  'Pentatónica menor': [0, 3, 5, 7, 10, 12],
};
const SCALE_WHY = {
  'Mayor': 'suena alegre y luminosa (la 3ª es mayor)',
  'Menor natural': 'suena triste u oscura (3ª, 6ª y 7ª menores)',
  'Menor armónica': 'menor con la 7ª subida: un salto «exótico» al final',
  'Pentatónica mayor': '5 notas, sin semitonos: suena abierta, muy usada en alabanza',
  'Pentatónica menor': '5 notas: la base de los solos y los adornos',
};

function scaleType(r, lv) {
  const pool = lv === 1 ? ['Mayor', 'Menor natural'] : lv === 2 ? ['Mayor', 'Menor natural', 'Menor armónica'] : Object.keys(SCALE_TYPES);
  const t = pool[r.nextInt(pool.length)];
  const root = 55 + r.nextInt(8);
  let midis = SCALE_TYPES[t].map((i) => root + i);
  const down = lv >= 4 && r.nextBool();
  if (down) midis = [...midis].reverse();
  return mk(r, '¿Qué escala es?', seqAudio(midis, lv >= 3 ? 0.42 : 0.5, 0.5), pool, t, `${t} de ${noteName(root)}: ${SCALE_WHY[t]}`, {
    max: 5, tag: lv >= 4 ? (down ? 'Esta vez suena bajando' : 'Puede sonar subiendo o bajando') : 'Escucha la escala completa',
    staff: midis, pcs: uniq(midis.map((m) => m % 12)), root: root % 12, hint: 'Fíjate en la 3ª nota: si suena alegre es mayor; si suena triste, menor.',
  });
}

const CONTOURS = ['Sube ↗', 'Baja ↘', 'Sube y baja ⌃', 'Baja y sube ⌄', 'Se queda igual →'];

function contour(r, lv) {
  const pool = lv === 1 ? CONTOURS.slice(0, 2) : lv === 2 ? CONTOURS.slice(0, 4) : CONTOURS;
  const c = pool[r.nextInt(pool.length)];
  const n = [4, 5, 6, 7][clamp(lv - 1, 0, 3)];
  const step = () => (lv <= 2 ? 2 + r.nextInt(3) : 1 + r.nextInt(2));
  let m = 60 + r.nextInt(5);
  const midis = [m];
  const half = Math.trunc(n / 2);
  for (let i = 1; i < n; i++) {
    const up = c === 'Sube ↗' ? 1 : c === 'Baja ↘' ? -1 : c === 'Sube y baja ⌃' ? (i <= half ? 1 : -1) : c === 'Baja y sube ⌄' ? (i <= half ? -1 : 1) : 0;
    m += up * step();
    midis.push(m);
  }
  return mk(r, '¿Qué hace la melodía?', seqAudio(midis, lv >= 4 ? 0.36 : 0.48, 0.45), pool, c, `${midis.length} notas: ${c.toLowerCase()}`, {
    max: 5, tag: 'Sigue la «forma» de la melodía', staff: midis, pcs: uniq(midis.map((x) => x % 12)), root: midis[midis.length - 1] % 12,
    hint: 'Imagina que dibujas la melodía con la mano: ¿va hacia arriba o hacia abajo?',
  });
}

const CADENCE_INFO = {
  'Auténtica (V → I)': [['V', 'I'], 'el V resuelve a casa (I): el final más fuerte'],
  'Plagal (IV → I)': [['IV', 'I'], 'el «Amén»: IV a I, un final suave'],
  'Rota (V → vi)': [['V', 'vi'], 'parece que va a casa, pero cae al vi: sorpresa'],
  'Semicadencia (→ V)': [['IV', 'V'], 'termina en el V: queda «en suspenso», pide seguir'],
};

function cadences(r, lv) {
  const keys = Object.keys(CADENCE_INFO);
  const pool = lv === 1 ? keys.slice(0, 2) : lv === 2 ? keys.slice(0, 3) : keys;
  const c = pool[r.nextInt(pool.length)];
  const [chords, why] = CADENCE_INFO[c];
  const key = r.nextInt(12);
  const step = lv >= 4 ? 1.0 : 1.35;
  const m = new Mix(1.6 + step * 2 + 2.2);
  playNumeral(m, key, 'I', 0.1, step - 0.1);
  playNumeral(m, key, chords[0], 0.1 + step, step - 0.1);
  playNumeral(m, key, chords[1], 0.1 + step * 2, 2.0);
  return mk(r, '¿Qué cadencia es?', m.out(), pool, c, `${c}: ${why}`, {
    max: 4, tag: 'Escucha cómo termina la frase', hint: '¿Suena a final (cadencia auténtica o plagal) o se queda abierto (semicadencia, rota)?',
  });
}

function chordDegree(r, lv) {
  const pool = lv === 1 ? ['I', 'IV', 'V'] : lv === 2 ? ['I', 'IV', 'V', 'vi'] : ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
  const d = pool[r.nextInt(pool.length)];
  const key = r.nextInt(12);
  const dur = lv >= 4 ? 1.2 : 1.7;
  const m = new Mix(1.8 + dur + 1.6);
  const t = 48 + key;
  m.chord([t, t + 4, t + 7], 0.1, 1.5);
  const [deg, minor] = NUMERALS[d];
  const root = 48 + ((key + deg) % 12);
  const midis = minor ? [root, root + 3, root + 7] : [root, root + 4, root + 7];
  m.chord(midis, 1.8, dur);
  const name = `${noteName(root)}${minor ? 'm' : ''}`;
  return mk(r, '¿Qué grado es el 2º acorde?', m.out(), pool, d, `${d} en el tono de ${noteName(key)} = ${name}`, {
    max: 6, ordered: true, tag: 'Primero la tónica (I), luego otro acorde', pcs: uniq(midis.map((x) => x % 12)), root: root % 12, staff: midis, staffChord: true,
    hint: 'En minúscula los acordes menores (ii, iii, vi). El V «pide» volver al I.',
  });
}

function harmonicField(r, lv) {
  const common = [0, 7, 2, 5, 9, 4]; // C G D F A E: tonos frecuentes en alabanza
  const key = lv === 1 ? common[r.nextInt(common.length)] : r.nextInt(12);
  const diatonic = [[0, false], [2, true], [4, true], [5, false], [7, false], [9, true]];
  const name = ([s, minor]) => `${noteName(key + s)}${minor ? 'm' : ''}`;
  const inKey = diatonic.map(name);
  // Acordes de fuera: mayores donde el tono tiene menores y al revés, y raíces fuera de la escala
  const outside = uniq([
    ...diatonic.map(([s, minor]) => `${noteName(key + s)}${minor ? '' : 'm'}`),
    ...[1, 3, 6, 8, 10].map((s) => noteName(key + s)),
  ]).filter((x) => !inKey.includes(x));
  const askOut = lv === 2 || (lv >= 3 && r.nextBool());
  if (askOut) {
    const correct = outside[r.nextInt(outside.length)];
    const opts = shuffle([...inKey], r);
    const choices = shuffle([correct, ...opts.slice(0, 3)], r);
    return question({ prompt: `¿Qué acorde NO es del tono de ${noteName(key)}?`, choices, answer: choices.indexOf(correct), explanation: `En ${noteName(key)}: ${inKey.join(' · ')}`, tag: 'Campo armónico', hint: 'Los acordes del tono mayor: I, ii, iii, IV, V y vi.' });
  }
  const correct = inKey[1 + r.nextInt(inKey.length - 1)];
  const opts = shuffle([...outside], r);
  const choices = shuffle([correct, ...opts.slice(0, 3)], r);
  return question({ prompt: `¿Qué acorde SÍ es del tono de ${noteName(key)}?`, choices, answer: choices.indexOf(correct), explanation: `En ${noteName(key)}: ${inKey.join(' · ')}`, tag: 'Campo armónico', hint: 'I, IV y V son mayores; ii, iii y vi, menores.' });
}

// Armaduras: tonos con sostenidos y con bemoles (nombres escritos a mano: los bemoles no salen de noteName)
const SHARP_ORDER = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'];
const SHARP_ORDER_LATIN = ['Fa#', 'Do#', 'Sol#', 'Re#', 'La#', 'Mi#', 'Si#'];
const FLAT_ORDER = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'];
const FLAT_ORDER_LATIN = ['Sib', 'Mib', 'Lab', 'Reb', 'Solb', 'Dob', 'Fab'];
const SHARP_KEYS = [['C', 'Do', 'Am', 'Lam'], ['G', 'Sol', 'Em', 'Mim'], ['D', 'Re', 'Bm', 'Sim'], ['A', 'La', 'F#m', 'Fa#m'], ['E', 'Mi', 'C#m', 'Do#m'], ['B', 'Si', 'G#m', 'Sol#m']];
const FLAT_KEYS = [['F', 'Fa', 'Dm', 'Rem'], ['Bb', 'Sib', 'Gm', 'Solm'], ['Eb', 'Mib', 'Cm', 'Dom'], ['Ab', 'Lab', 'Fm', 'Fam'], ['Db', 'Reb', 'Bbm', 'Sibm']];

function keySignatures(r, lv) {
  const latin = getLatinNames();
  const mode = lv === 4 ? 1 + r.nextInt(3) : lv;
  const k = (t) => (latin ? t[1] : t[0]);
  const rel = (t) => (latin ? t[3] : t[2]);
  if (mode === 1 || mode === 2) {
    const sharps = mode === 1;
    const list = sharps ? SHARP_KEYS : FLAT_KEYS;
    const i = r.nextInt(list.length);
    const n = sharps ? i : i + 1;
    const what = sharps ? 'sostenidos (#)' : 'bemoles (b)';
    const order = sharps ? (latin ? SHARP_ORDER_LATIN : SHARP_ORDER) : latin ? FLAT_ORDER_LATIN : FLAT_ORDER;
    const pool = range(7).map((c) => `${c}`);
    const which = n === 0 ? 'ninguno' : order.slice(0, n).join(', ');
    return mk(r, `¿Cuántos ${what} tiene ${k(list[i])} mayor?`, null, pool, `${n}`, `${k(list[i])} mayor: ${n} (${which})`, {
      max: 4, ordered: true, tag: 'Armadura de clave', hint: sharps ? 'Orden de los sostenidos: Fa, Do, Sol, Re, La, Mi, Si.' : 'Orden de los bemoles: Si, Mi, La, Re, Sol, Do, Fa.',
    });
  }
  const all = [...SHARP_KEYS, ...FLAT_KEYS];
  const t = all[r.nextInt(all.length)];
  const pool = all.map(rel);
  return mk(r, `¿Cuál es la relativa menor de ${k(t)}?`, null, pool, rel(t), `${k(t)} y ${rel(t)} comparten armadura: la relativa menor está 3 semitonos abajo (el 6° grado)`, {
    max: 4, tag: 'Tonalidades relativas', hint: 'Cuenta 3 semitonos hacia abajo desde la tónica mayor.',
  });
}

// ── Coros, mezcla y dirección (ampliación) ─────────────────────────────────
const CHORD_SHAPE = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10] };
const TONE_NAME = ['Fundamental', '3ª', '5ª', '7ª'];
const chordLabel = (pc, type) => `${noteName(pc)}${type === 'M' ? '' : type}`;
const toneOf = (i) => (i === 0 ? 'la fundamental' : `la ${TONE_NAME[i]}`);

/** Coros: suena un acorde y luego una voz. ¿Qué nota del acorde canta? */
function chordTone(r, lv) {
  const type = lv <= 2 ? 'M' : lv === 4 ? pick(r, ['M', 'm', '7']) : pick(r, ['M', 'm']);
  const rootPc = r.nextInt(12);
  const root = 48 + mod(rootPc - 48, 12);
  const shape = CHORD_SHAPE[type];
  const pool = lv === 1 ? [0, 2] : type === '7' ? [0, 1, 2, 3] : [0, 1, 2];
  const which = pick(r, pool);
  const voice = root + 12 + shape[which];
  const chord = shape.map((i) => root + i);
  const together = lv >= 5;
  const m = new Mix(together ? 3.2 : 4.4).chord(chord, 0.1, together ? 2.9 : 2.0);
  m.note(voice, together ? 0.1 : 2.4, together ? 2.9 : 1.8, { amp: 0.62 });
  const choices = pool.map((i) => TONE_NAME[i]);
  const name = chordLabel(rootPc, type);
  return question({
    prompt: together ? '¿Qué nota del acorde canta la voz?' : '¿Qué nota del acorde cantó la voz?',
    tag: together ? `Acorde de ${name} con una voz encima` : `Primero el acorde de ${name}, después la voz`,
    audio: m.out(),
    choices,
    answer: choices.indexOf(TONE_NAME[which]),
    explanation: `Cantaba ${toneOf(which)} de ${name}: ${noteLabel(mod(rootPc + shape[which], 12))}`,
    hint: 'La fundamental «descansa» con el bajo; la 3ª da el color (mayor o menor); la 5ª suena abierta y estable; la 7ª pide moverse.',
    pcs: shape.map((i) => mod(rootPc + i, 12)),
    root: mod(rootPc + shape[which], 12),
  });
}

/** Coros: escucha el acorde y canta la nota que se pide. */
function singChordTone(r, lv) {
  const type = lv >= 4 ? pick(r, ['M', 'm']) : 'M';
  const which = lv === 1 ? 0 : lv === 2 ? 2 : lv <= 4 ? 1 : pick(r, [0, 1, 2]);
  const rootPc = r.nextInt(12);
  const root = 48 + mod(rootPc - 48, 12);
  const shape = CHORD_SHAPE[type];
  const targetPc = mod(rootPc + shape[which], 12);
  const staffMidi = root + 12 + shape[which];
  const name = chordLabel(rootPc, type);
  return question({
    kind: 'sing',
    prompt: `Canta ${toneOf(which)} de ${name}`,
    tag: 'Escucha el acorde y encuentra tu voz dentro de él',
    audio: new Mix(3.0).chord(shape.map((i) => root + i), 0.1, 2.7).out(),
    explanation: `${toneOf(which).replace(/^la/, 'La')} de ${name} es ${noteLabel(targetPc)}`,
    hint: which === 1 ? 'Tararea la fundamental y sube por la escala: la 3ª es la segunda nota a la que llegas.' : which === 2 ? 'Tararea la fundamental y salta como en el comienzo de «Estrellita»: esa es la 5ª.' : 'La fundamental es la nota en la que el acorde «descansa»; suele ser la más grave.',
    staff: [staffMidi],
    staffShown: lv <= 2,
    sing: { targetPc, toleranceCents: 40, targetMidi: staffMidi },
  });
}

/** Sonido: dos veces la misma nota con distinto nivel. ¿Cuál suena más fuerte? */
function loudness(r, lv) {
  const db = [6, 4, 3, 2, 1][clamp(lv - 1, 0, 4)];
  const same = lv >= 3 && r.nextInt(5) === 0;
  const first = r.nextBool();
  const hi = 0.5, lo = hi * Math.pow(10, -db / 20);
  const note = 55 + r.nextInt(10);
  const a1 = same || first ? hi : lo, a2 = same || !first ? hi : lo;
  const m = new Mix(3.4).note(note, 0.1, 1.3, { amp: a1 }).note(note, 1.8, 1.3, { amp: a2 });
  const choices = lv >= 3 ? ['La 1ª', 'Iguales', 'La 2ª'] : ['La 1ª', 'La 2ª'];
  const correct = same ? 'Iguales' : first ? 'La 1ª' : 'La 2ª';
  return question({
    prompt: '¿Cuál suena más fuerte?',
    tag: 'La misma nota dos veces',
    audio: m.out(),
    choices,
    answer: choices.indexOf(correct),
    explanation: same ? 'Sonaban igual.' : `${first ? 'La 1ª' : 'La 2ª'} estaba ${db} dB más fuerte.`,
    hint: 'Unos 3 dB es un cambio pequeño pero claro; 1 dB es lo mínimo que distingue un oído entrenado. Así de fino se mueve un fader.',
  });
}

// [nivel, situación, respuesta correcta, [otras], por qué]
const MIX_CASES = [
  [1, 'El medidor del canal de la voz llega al rojo en cada frase fuerte. ¿Qué haces primero?', 'Bajo la ganancia del canal', ['Bajo el fader', 'Subo el volumen general', 'Quito los graves'], 'El rojo es saturación en la entrada: se corrige con la ganancia. El fader solo cambia cuánto sale.'],
  [1, '¿Cuándo se ajusta la ganancia de un canal?', 'En la prueba, con el músico tocando lo más fuerte que lo hará', ['En medio del culto, cuando suena bajo', 'Nunca: se deja en el centro', 'Después de ecualizar'], 'Con el nivel más fuerte real, el medidor queda alto sin llegar al rojo y el resto de la mezcla se hace con los faders.'],
  [1, 'Un canal se oye con soplido (ruido) aunque el fader está alto. ¿Qué pasa probablemente?', 'La ganancia está muy baja y el fader compensa', ['La ganancia está muy alta', 'Falta reverb', 'El micrófono es demasiado bueno'], 'Si entra poca señal, subir el fader sube también el ruido. Mejor más ganancia y menos fader.'],
  [1, 'Fader en «0» (0 dB) significa…', 'Que el canal sale al mismo nivel con el que entra', ['Que el canal está apagado', 'Que está al máximo', 'Que no tiene ecualización'], 'El 0 es la ganancia unitaria: ni sube ni baja. Es el punto de trabajo ideal del fader.'],
  [1, 'Antes de cambiar un micrófono de un músico a otro, ¿qué conviene hacer?', 'Bajar el fader o silenciar el canal (mute)', ['Subir la ganancia', 'Apagar la consola', 'Quitar el filtro pasa-altos'], 'Así evitas golpes y ruidos fuertes en la sala mientras se mueve el micrófono.'],
  [1, 'La mezcla entera suena distorsionada aunque ningún canal llega al rojo. ¿Dónde miras?', 'En el medidor del máster (la salida general)', ['En la ganancia del bombo', 'En la reverb', 'En los monitores'], 'Muchos canales sumados pueden saturar la salida. Baja el máster o los faders en conjunto.'],
  [1, '¿Para qué sirve el botón PFL / Solo de un canal?', 'Para escuchar ese canal solo en los auriculares del técnico', ['Para apagar el canal', 'Para mandarlo a los monitores', 'Para subirlo al máximo'], 'PFL te deja revisar un canal sin cambiar lo que escucha la sala.'],
  [2, 'La voz suena «encerrada» o nasal. ¿Qué zona recortas un poco?', 'Medios bajos (300–800 Hz)', ['Agudos (8–12 kHz)', 'Graves (40–80 Hz)', 'Ninguna: subo los agudos'], 'El exceso de medios bajos da sensación de caja o nariz. Recortar ahí aclara.'],
  [2, 'No se entiende la letra de lo que canta la voz principal. ¿Qué zona ayuda?', 'Presencia (2–4 kHz)', ['Graves (60–120 Hz)', 'Medios bajos (250–400 Hz)', 'Subgraves (por debajo de 40 Hz)'], 'La inteligibilidad de las consonantes vive en 2–4 kHz. Antes de subirla, prueba a bajar esa zona en guitarras y teclados.'],
  [2, '¿En qué canales se suele activar el filtro pasa-altos (HPF)?', 'En casi todos, menos bombo y bajo', ['Solo en el bombo', 'En ninguno', 'Solo en el máster'], 'Quita graves que no aportan (golpes, ruido de escenario) y deja espacio para bombo y bajo.'],
  [2, 'Bombo y bajo suenan como una masa sin definición. ¿Qué pruebas?', 'Darle a cada uno su zona de graves y recortar la del otro', ['Subir los dos', 'Quitar el bajo', 'Poner más reverb'], 'Por ejemplo: bombo con cuerpo en 60 Hz y bajo en 100 Hz, recortando un poco cada zona en el otro.'],
  [2, 'Los platillos y la voz «cansan» y suenan chillones. ¿Qué haces?', 'Recorto un poco los agudos altos (5–8 kHz)', ['Subo los graves de todo', 'Subo la ganancia', 'Quito el filtro pasa-altos'], 'Demasiado brillo fatiga al oído. Un recorte suave en esa zona lo calma.'],
  [2, 'La regla de oro al ecualizar es…', 'Recortar antes de subir', ['Subir todo un poco', 'Ecualizar solo con los ojos', 'Usar siempre los mismos ajustes'], 'Casi siempre sobra algo antes de que falte. Recortar limpia sin sumar ruido ni acoples.'],
  [2, 'La guitarra acústica suena retumbante en la sala. ¿Qué zona revisas?', 'Graves y medios bajos (100–250 Hz)', ['Agudos (10 kHz)', 'Presencia (3 kHz)', 'Ninguna: subo el volumen'], 'La caja de la acústica resuena en graves. Un pasa-altos y un recorte suave la limpian.'],
  [3, 'Empieza un pitido agudo y continuo en el monitor de la voz. ¿Qué es lo más rápido?', 'Bajar ese envío de monitor y buscar la frecuencia', ['Subir el máster', 'Pedir al cantante que cante más fuerte', 'Apagar la reverb'], 'Es un acople (feedback). Baja primero lo que lo alimenta y luego recorta esa frecuencia con el ecualizador del monitor.'],
  [3, '¿Dónde se coloca un monitor de piso respecto al micrófono de voz?', 'Detrás del micrófono, en la zona donde el micrófono menos capta', ['Delante del micrófono', 'Apuntando a la congregación', 'Pegado a la batería'], 'Los micrófonos cardioides rechazan lo que llega por detrás: ahí el monitor acopla menos.'],
  [3, 'El cantante pide «más de todo» en su monitor. ¿Qué haces?', 'Le pregunto qué necesita oír y subo solo eso, o bajo lo que estorba', ['Subo todos los envíos', 'Le subo la reverb', 'Le apago el monitor'], 'Subir todo lleva al acople y al ruido. Menos es más: lo esencial y claro.'],
  [3, '¿Qué suele necesitar el baterista en su monitor?', 'Bajo y la voz guía (o el click)', ['Solo su batería', 'Toda la mezcla al máximo', 'Solo los coros'], 'Para tocar en tiempo necesita su ancla rítmica (el bajo) y saber dónde va la canción.'],
  [3, '¿Qué ventaja tienen los in-ears frente a los monitores de piso?', 'Menos volumen en el escenario y menos acoples', ['Suenan siempre más fuerte', 'No necesitan mezcla', 'No cuestan nada'], 'Con in-ears el escenario queda más silencioso y la sala se mezcla mejor; además protegen el oído si se usan a volumen moderado.'],
  [3, 'Un micrófono de mano acopla cuando el cantante lo baja hacia el monitor. ¿Qué le enseñas?', 'A no apuntar el micrófono hacia el monitor ni taparle la rejilla', ['A cantar más lejos', 'A gritar', 'A subirle la ganancia'], 'Apuntar al monitor o tapar la cápsula con la mano cambia el patrón del micrófono y provoca acoples.'],
  [4, 'Durante el coro la banda tapa la voz principal. ¿Qué es lo primero?', 'Bajar un poco los instrumentos que compiten con la voz', ['Subir la voz al máximo', 'Ponerle más reverb', 'Subir el máster'], 'La voz debe ir por encima. A veces bajar 2–3 dB de guitarras y teclados abre más espacio que subir la voz.'],
  [4, 'Entre una canción y la oración el pastor habla y no se entiende. ¿Qué revisas?', 'Que su canal esté abierto, con presencia y sin la reverb de la música', ['Que la batería siga sonando', 'Que la reverb esté al máximo', 'Que el bajo esté alto'], 'La voz hablada necesita claridad: sin efectos largos y con la banda bajando o en silencio.'],
  [4, '¿En qué orden armas la mezcla en la prueba de sonido?', 'Batería y bajo, luego armonía (guitarras, teclados) y al final voces', ['Primero la reverb', 'Todo a la vez', 'Primero los coros'], 'Construir desde la base rítmica deja ver qué espacio queda para cada cosa.'],
  [4, 'Los coros se oyen más que la voz principal. ¿Qué haces?', 'Bajo los coros por debajo de la voz principal', ['Subo la voz principal al máximo', 'Quito los coros', 'Subo la reverb'], 'Los coros acompañan: deben arropar la voz principal, no competir con ella.'],
  [4, 'La reverb de las voces hace que todo suene lejano y confuso. ¿Qué ajustas?', 'Menos cantidad o un tiempo de reverb más corto', ['Más reverb', 'Más graves', 'Más ganancia'], 'La reverb da ambiente, pero en exceso aleja la voz y le quita claridad, sobre todo en salas que ya resuenan.'],
  [4, '¿Cuál es la mejor prueba de que la mezcla funciona?', 'Caminar por la sala y comprobar que la letra se entiende', ['Mirar los medidores', 'Que suene fuerte en la consola', 'Que los músicos no se quejen'], 'La mezcla sirve a la congregación: que se entienda la letra y nadie se canse.'],
];
const MIX_TAGS = ['Ganancia y niveles', 'Ecualización', 'Monitores y acoples', 'Mezcla en vivo'];

function mixCases(r, lv) {
  const pool = lv >= 5 ? MIX_CASES : MIX_CASES.filter((c) => c[0] === lv);
  const [lvl, prompt, correct, others, why] = pick(r, pool);
  return mk(r, prompt, null, [correct, ...others], correct, why, { max: 4, tag: MIX_TAGS[lvl - 1] });
}

/** Dirección: señas de números (cuántos dedos = qué grado). ¿A qué acorde vamos? */
const SIGN_DEG = { 1: [0, false, 'I'], 2: [2, true, 'ii'], 3: [4, true, 'iii'], 4: [5, false, 'IV'], 5: [7, false, 'V'], 6: [9, true, 'vi'] };
function handSigns(r, lv) {
  const key = lv <= 2 ? pick(r, [0, 7, 2]) : lv === 3 ? pick(r, [0, 7, 2, 9, 4, 5, 10]) : r.nextInt(12);
  const degs = lv === 1 ? [1, 4, 5] : lv === 2 ? [1, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
  const n = pick(r, degs);
  const chordOf = (d) => `${noteName(key + SIGN_DEG[d][0])}${SIGN_DEG[d][1] ? 'm' : ''}`;
  const pool = degs.map(chordOf);
  const correct = chordOf(n);
  return mk(r, `Tono de ${noteName(key)}: el director muestra ${n} ${n === 1 ? 'dedo' : 'dedos'}`, null, pool, correct, `${n} = ${SIGN_DEG[n][2]} → ${correct}`, {
    max: 4, ordered: true, tag: '¿A qué acorde vamos?',
    hint: 'Los dedos dicen el grado: 1 = I, 4 = IV, 5 = V, 6 = vi (menor). En el tono de G: 4 dedos = C.',
    pcs: uniq([mod(key, 12), mod(key + SIGN_DEG[n][0], 12)]), root: mod(key + SIGN_DEG[n][0], 12),
  });
}

// ── Catálogo ─────────────────────────────────────────────────────────────────
const ALL = ['Voz', 'Guitarra', 'Bajo', 'Teclado', 'Director/a'];

const ex = ({ id, title, subtitle, icon, roles, gen, group, levelNames, listens = true, sound = 'piano', isNew = false }) =>
  Object.freeze({ id, title, subtitle, icon, roles, gen, group, levelNames, levels: levelNames.length, listens, sound, isNew });

export const EXERCISES = [
  // Notas e intervalos
  ex({ id: 'notas-piano', title: 'Nota en el piano', subtitle: 'Escucha y toca la nota en el teclado', icon: 'piano', roles: ALL, gen: pianoNotes, group: 'oido', levelNames: ['Notas naturales', 'Con sostenidos', 'Otra referencia', 'Todo cromático', 'Sin referencia'] }),
  ex({ id: 'intervalos', title: 'Intervalos', subtitle: 'Reconoce la distancia entre dos notas', icon: 'arrow-up-down', roles: ALL, gen: intervals, group: 'oido', levelNames: ['3ª, 5ª y octava', '+ 4ª justa', '+ 2ª y 6ª', 'Todos, subiendo', 'Todos, bajando', 'Todos, juntos'] }),
  ex({ id: 'agudo-grave', title: 'Más agudo o más grave', subtitle: 'Compara dos alturas', icon: 'move-vertical', roles: ['Voz', 'Batería', 'Director/a', 'Sonido'], gen: higherLower, group: 'oido', levelNames: ['Saltos grandes', '2 a 4 semitonos', 'Medio tono', '¿O son iguales?'] }),
  ex({ id: 'afinacion', title: 'Afinación', subtitle: '¿Está alta, baja o afinada?', icon: 'target', roles: ['Voz', 'Guitarra', 'Bajo', 'Sonido'], gen: tuning, group: 'oido', levelNames: ['50 cents', '35 cents', '25 cents', '15 cents', '10 cents'] }),
  ex({ id: 'grados', title: 'Grados de la escala', subtitle: '¿Qué número es esta nota?', icon: 'hash', roles: ALL, gen: degrees, group: 'oido', levelNames: ['1°, 3° y 5°', '1° a 5°', 'Toda la escala', 'Escala en 2 octavas'] }),
  // Acordes y armonía
  ex({ id: 'acordes', title: 'Tipo de acorde', subtitle: 'Mayor, menor, séptima, sus4…', icon: 'layers', roles: ALL, gen: chordQuality, group: 'acordes', levelNames: ['Mayor y menor', '+ disminuido y aumentado', '+ sus4', 'Acordes de 7ª', 'Todos, invertidos'] }),
  ex({ id: 'fundamental', title: 'Nota fundamental', subtitle: 'Encuentra la raíz del acorde', icon: 'anchor', roles: ['Bajo', 'Guitarra', 'Teclado'], gen: chordRoot, group: 'acordes', levelNames: ['Mayor y menor', '+ acordes de 7ª', 'Invertidos', 'Todo'] }),
  ex({ id: 'inversiones', title: 'Inversiones', subtitle: 'Fundamental, 1ª y 2ª inversión', icon: 'repeat-2', roles: ['Teclado', 'Director/a'], gen: inversions, group: 'acordes', levelNames: ['Acordes mayores', 'Mayores y menores', 'Acordes de 7ª'] }),
  ex({ id: 'progresiones', title: 'Progresiones', subtitle: 'I–V–vi–IV y compañía, de oído', icon: 'workflow', roles: ALL, gen: progressions, group: 'acordes', levelNames: ['Las básicas', 'Las más usadas', 'Avanzadas', 'Avanzadas y rápidas'] }),
  ex({ id: 'armonias', title: 'Armonías a dos voces', subtitle: '3ras y 5tas que suenan juntas', icon: 'users', roles: ['Voz', 'Teclado'], gen: harmonies, group: 'acordes', levelNames: ['3ª, 5ª y octava', '+ 4ª y 6ª', '+ 2ª y 7ª', 'Todas'] }),
  // Melodía y escalas
  ex({ id: 'dictado', title: 'Dictado melódico', subtitle: 'Toca en el teclado la melodía que oyes', icon: 'music-4', roles: ['Voz', 'Guitarra', 'Teclado', 'Director/a'], gen: dictation, group: 'melodia', levelNames: ['3 notas por grados', '4 notas por grados', '4 notas con saltos', '5 notas con saltos', '5 notas cromáticas', '6 notas cromáticas'] }),
  ex({ id: 'escalas', title: 'Toca la escala', subtitle: 'Mayores y menores, nota por nota', icon: 'footprints', roles: ['Teclado', 'Voz', 'Guitarra', 'Bajo', 'Director/a'], gen: buildScale, listens: false, group: 'melodia', levelNames: ['Mayores fáciles', 'Todas las mayores', 'Menores naturales', 'Menores armónicas', 'Mezcladas'] }),
  ex({ id: 'construir-intervalo', title: 'Construye el intervalo', subtitle: '«5ª justa arriba de Re»: tócala', icon: 'ruler', roles: ['Teclado', 'Voz', 'Director/a', 'Guitarra'], gen: buildInterval, listens: false, group: 'melodia', levelNames: ['3ª, 5ª y octava', 'Más intervalos', 'Todos, subiendo', 'Subiendo y bajando'] }),
  ex({ id: 'construir-acorde', title: 'Forma el acorde', subtitle: 'Toca las notas de Em7, G, Dsus4…', icon: 'blocks', roles: ['Teclado', 'Guitarra', 'Bajo', 'Director/a', 'Voz'], gen: buildChord, listens: false, group: 'melodia', levelNames: ['Mayor y menor', '+ dim, aug y sus4', 'Acordes de 7ª', 'Todos'] }),
  // Ritmo
  ex({ id: 'lectura-ritmica', title: 'Lectura rítmica', subtitle: 'Lee el ritmo escrito y tócalo', icon: 'file-music', roles: ROLES, gen: rhythmRead, group: 'ritmo', sound: 'drums', levelNames: ['Negras y blancas', '+ corcheas', '+ silencios', '+ semicorcheas', '+ puntillos', 'Todo mezclado'] }),
  ex({ id: 'imitacion-ritmica', title: 'Imitación rítmica', subtitle: 'Escucha el ritmo y repítelo', icon: 'repeat', roles: ROLES, gen: rhythmImitate, group: 'ritmo', sound: 'drums', levelNames: ['Negras y blancas', '+ corcheas', '+ silencios', '+ semicorcheas', '+ puntillos'] }),
  ex({ id: 'dictado-ritmico', title: 'Dictado rítmico', subtitle: '¿Cuál de estos ritmos suena?', icon: 'list-music', roles: ROLES, gen: rhythmDictation, group: 'ritmo', sound: 'drums', levelNames: ['Negras y blancas', '+ corcheas', '+ silencios', '+ semicorcheas', '+ puntillos'] }),
  ex({ id: 'ritmo-tap', title: 'Toca el ritmo', subtitle: 'Sigue la cuenta y golpea el patrón', icon: 'drumstick', roles: ROLES, gen: rhythmTap, group: 'ritmo', sound: 'drums', levelNames: ['Negras', 'Corcheas', 'Con silencios', 'Semicorcheas', 'Síncopas', 'Todo, más rápido'] }),
  ex({ id: 'compas', title: 'Compás', subtitle: '4/4, 3/4, 6/8… ¿cuál es?', icon: 'timer', roles: ['Batería', 'Bajo', 'Director/a', 'Sonido'], gen: meter, group: 'ritmo', sound: 'drums', levelNames: ['4/4 y 3/4', '+ 2/4', '+ 6/8', '+ 5/4'] }),
  ex({ id: 'subdivision', title: 'Subdivisión', subtitle: 'Corcheas, tresillos, semicorcheas', icon: 'drum', roles: ['Batería', 'Bajo'], gen: subdivision, group: 'ritmo', sound: 'drums', levelNames: ['Negras a semicorcheas', '+ tresillos', '+ shuffle', 'Todas, más rápido'] }),
  ex({ id: 'tempo', title: 'Tempo (BPM)', subtitle: 'Calcula los BPM del pulso', icon: 'gauge', roles: ['Batería', 'Bajo', 'Director/a', 'Sonido'], gen: tempo, group: 'ritmo', sound: 'drums', levelNames: ['De 30 en 30', 'De 20 en 20', 'De 15 en 15', 'De 10 en 10', 'De 6 en 6'] }),
  // Lectura musical
  ex({ id: 'lectura-notas', title: 'Lectura de notas', subtitle: 'Lee la nota en el pentagrama y tócala', icon: 'file-music', roles: ALL, gen: readNotes, listens: false, group: 'lectura', levelNames: ['Clave de sol · Do a Sol', 'Clave de sol · una octava', 'Con líneas adicionales', 'Clave de fa', 'Clave de fa · líneas adicionales', 'Ambas claves y sostenidos'] }),
  ex({ id: 'lectura-intervalos', title: 'Lectura de intervalos', subtitle: '¿Qué intervalo está escrito?', icon: 'ruler', roles: ALL, gen: readIntervals, listens: false, group: 'lectura', levelNames: ['3ª, 4ª, 5ª y 8ª', 'Más intervalos', 'Todos'] }),
  ex({ id: 'lectura-acordes', title: 'Lectura de acordes', subtitle: '¿Qué acorde está escrito?', icon: 'layers', roles: ALL, gen: readChords, listens: false, group: 'lectura', levelNames: ['Mayor y menor', '+ dim y aug', 'Acordes de 7ª'] }),
  ex({ id: 'lectura-tab', title: 'Lectura de tablatura', subtitle: 'Lee la tablatura y tócala en el mástil', icon: 'list-ordered', roles: ['Guitarra'], gen: readTabGuitar, listens: false, group: 'lectura', sound: 'guitar', levelNames: ['Cuerdas agudas · 0–3', 'Todas · 0–5', 'Todas · 0–7', 'Todo el mástil'] }),
  ex({ id: 'lectura-tab-bajo', title: 'Tablatura de bajo', subtitle: 'Lee la tablatura del bajo', icon: 'list-ordered', roles: ['Bajo'], gen: readTabBass, listens: false, group: 'lectura', sound: 'bass', levelNames: ['Cuerdas graves · 0–3', 'Todas · 0–5', 'Todas · 0–7', 'Todo el mástil'] }),
  ex({ id: 'cifrado', title: 'Cifrado americano', subtitle: 'C = Do, D = Re… y los acordes', icon: 'languages', roles: ROLES, gen: cipher, listens: false, group: 'lectura', levelNames: ['Notas naturales', 'Con sostenidos', 'Acordes (Am = La menor)'] }),
  // Guitarra y bajo
  ex({ id: 'cuerdas-guitarra', title: 'Cuerdas de la guitarra', subtitle: '¿Cuál cuerda al aire suena?', icon: 'guitar', roles: ['Guitarra'], gen: guitarStrings, group: 'instrumentos', sound: 'guitar', levelNames: ['Graves (6ª–4ª)', 'Agudas (3ª–1ª)', 'Las 6 cuerdas'] }),
  ex({ id: 'mastil-guitarra', title: 'Notas del mástil', subtitle: 'Cuerda + traste = nota', icon: 'grip-horizontal', roles: ['Guitarra'], gen: guitarFrets, listens: false, group: 'instrumentos', sound: 'guitar', levelNames: ['6ª y 5ª · trastes 0–5', 'Todas · 0–5', 'Todas · 0–7', 'Todo el mástil', 'Todo el mástil · 12 opciones'] }),
  ex({ id: 'encuentra-traste', title: 'Encuentra la nota (guitarra)', subtitle: 'Toca la nota en el mástil', icon: 'pointer', roles: ['Guitarra'], gen: findFretGuitar, listens: false, group: 'instrumentos', sound: 'guitar', levelNames: ['6ª y 5ª · naturales', 'Todas · naturales', '6ª y 5ª · con sostenidos', 'Todas · con sostenidos'] }),
  ex({ id: 'capo', title: 'Cejilla (capo)', subtitle: '¿Qué acorde suena con cejilla?', icon: 'pin', roles: ['Guitarra', 'Director/a'], gen: capo, listens: false, group: 'instrumentos', sound: 'guitar', levelNames: ['Formas abiertas · 1–4', 'Todas · 1–7', 'Todas · 1–9'] }),
  ex({ id: 'cuerdas-bajo', title: 'Cuerdas del bajo', subtitle: 'Mi · La · Re · Sol al aire', icon: 'audio-waveform', roles: ['Bajo'], gen: bassStrings, group: 'instrumentos', sound: 'bass', levelNames: ['Mi y La', 'Las 4 cuerdas'] }),
  ex({ id: 'mastil-bajo', title: 'Notas del mástil (bajo)', subtitle: 'Cuerda + traste = nota', icon: 'grip-horizontal', roles: ['Bajo'], gen: bassFrets, listens: false, group: 'instrumentos', sound: 'bass', levelNames: ['4ª y 3ª · trastes 0–5', 'Todas · 0–5', 'Todas · 0–7', 'Todo el mástil'] }),
  ex({ id: 'encuentra-traste-bajo', title: 'Encuentra la nota (bajo)', subtitle: 'Toca la nota en el mástil', icon: 'pointer', roles: ['Bajo'], gen: findFretBass, listens: false, group: 'instrumentos', sound: 'bass', levelNames: ['4ª y 3ª · naturales', 'Todas · naturales', '4ª y 3ª · con sostenidos', 'Todas · con sostenidos'] }),
  // Voz
  ex({ id: 'canta-nota', title: 'Canta la nota', subtitle: 'Escucha, cántala y la app te corrige', icon: 'mic-vocal', roles: ROLES, gen: singNote, group: 'voz', levelNames: ['Afinación ±50 cents', 'Afinación ±35 cents', 'Afinación ±25 cents', 'Canta una 3ª o 5ª', 'Canta otros intervalos'] }),
  ex({ id: 'canta-intervalo', title: 'Canta el intervalo', subtitle: 'Escucha una nota y canta la que se pide', icon: 'audio-lines', roles: ROLES, gen: singInterval, group: 'voz', levelNames: ['Unísono', '3ª mayor y menor', '4ª y 5ª', 'Octava y 5ª', 'Todos, subiendo', 'Todos, bajando'] }),
  // Sonido y dirección
  ex({ id: 'frecuencias', title: 'Frecuencias', subtitle: 'Reconoce graves, medios y agudos', icon: 'sliders-vertical', roles: ['Sonido', 'Batería'], gen: frequencies, group: 'sonido', levelNames: ['4 bandas', '7 bandas', 'Bandas vecinas', 'Tercios de octava'] }),
  // Nuevos
  ex({ id: 'tipo-escala', title: 'Tipo de escala', subtitle: 'Mayor, menor, armónica o pentatónica', icon: 'chart-no-axes-column-increasing', roles: ALL, gen: scaleType, group: 'melodia', isNew: true, levelNames: ['Mayor o menor', '+ Menor armónica', '+ Pentatónicas', 'Subiendo o bajando'] }),
  ex({ id: 'forma-melodia', title: 'Forma de la melodía', subtitle: '¿Sube, baja o sube y baja?', icon: 'chart-spline', roles: ALL, gen: contour, group: 'melodia', isNew: true, levelNames: ['Sube o baja', 'Con giros', 'Pasos pequeños', 'Más notas y más rápido'] }),
  ex({ id: 'cadencias', title: 'Cadencias', subtitle: 'Auténtica, plagal, rota y semicadencia', icon: 'flag-triangle-right', roles: ['Teclado', 'Guitarra', 'Bajo', 'Director/a', 'Voz'], gen: cadences, group: 'acordes', isNew: true, levelNames: ['Auténtica o plagal', '+ Rota', '+ Semicadencia', 'Más rápido'] }),
  ex({ id: 'grado-acorde', title: 'Grado del acorde', subtitle: 'Tónica y luego… ¿I, IV, V, vi?', icon: 'list-ordered', roles: ['Teclado', 'Guitarra', 'Bajo', 'Director/a'], gen: chordDegree, group: 'acordes', isNew: true, levelNames: ['I, IV y V', '+ vi', 'Todos los grados', 'Más rápido'] }),
  ex({ id: 'campo-armonico', title: 'Campo armónico', subtitle: '¿Qué acordes son del tono?', icon: 'layout-grid', roles: ['Teclado', 'Guitarra', 'Bajo', 'Director/a', 'Voz'], gen: harmonicField, listens: false, group: 'acordes', isNew: true, levelNames: ['Tonos comunes', '¿Cuál no pertenece?', 'Todos los tonos'] }),
  ex({ id: 'armaduras', title: 'Armaduras y relativas', subtitle: 'Sostenidos, bemoles y relativa menor', icon: 'hash', roles: ALL, gen: keySignatures, listens: false, group: 'lectura', isNew: true, levelNames: ['Sostenidos', 'Bemoles', 'Relativa menor', 'Mezclado'] }),
  ex({ id: 'nota-del-acorde', title: 'Tu nota en el acorde', subtitle: 'Para coros: ¿fundamental, 3ª o 5ª?', icon: 'users-round', roles: ['Voz', 'Director/a', 'Teclado'], gen: chordTone, group: 'voz', isNew: true, levelNames: ['Fundamental o 5ª', '+ la 3ª', 'Mayores y menores', '+ acordes con 7ª', 'Voz y acorde a la vez'] }),
  ex({ id: 'canta-acorde', title: 'Canta dentro del acorde', subtitle: 'Escucha el acorde y canta tu voz', icon: 'mic-vocal', roles: ['Voz', 'Director/a'], gen: singChordTone, group: 'voz', isNew: true, levelNames: ['La fundamental', 'La 5ª', 'La 3ª', '3ª en mayor y menor', 'Cualquiera'] }),
  ex({ id: 'volumen', title: 'Oído para el volumen', subtitle: '¿Cuál suena más fuerte? En decibelios', icon: 'volume-2', roles: ['Sonido', 'Director/a', 'Batería'], gen: loudness, group: 'sonido', isNew: true, levelNames: ['6 dB', '4 dB', '3 dB · o iguales', '2 dB', '1 dB'] }),
  ex({ id: 'mezcla-casos', title: 'Casos de mezcla', subtitle: '¿Qué harías en la consola?', icon: 'sliders-horizontal', roles: ['Sonido', 'Director/a'], gen: mixCases, listens: false, group: 'sonido', isNew: true, levelNames: MIX_TAGS.concat('Todo mezclado') }),
  ex({ id: 'senas-numeros', title: 'Señas de números', subtitle: 'Dedos del director = grado del acorde', icon: 'hand', roles: ['Director/a', 'Guitarra', 'Bajo', 'Teclado', 'Voz'], gen: handSigns, listens: false, group: 'sonido', isNew: true, levelNames: ['I, IV y V', '+ vi', 'Todos · tonos comunes', 'Todos los tonos'] }),
  ex({ id: 'transposicion', title: 'Transposición', subtitle: 'Acordes por grado y cambios de tono', icon: 'arrow-left-right', roles: ['Director/a', 'Teclado', 'Guitarra', 'Voz', 'Bajo'], gen: transposition, listens: false, group: 'sonido', levelNames: ['I, IV y V', 'ii, iii y vi', 'Subir o bajar el tono', 'Mezclado'] }),
];

export const exerciseById = (id) => EXERCISES.find((e) => e.id === id) ?? null;
export const exercisesFor = (role) => (role == null ? EXERCISES : EXERCISES.filter((e) => e.roles.includes(role)));
