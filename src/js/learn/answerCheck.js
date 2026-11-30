// Comprobación de respuestas de «Entrena tu oído» (lógica pura, sin UI ni audio).
// Port de GI Setlist (Flutter): exercise_widgets.dart (scoreRhythm, SingTracker, FretInput.hit),
// exercise_screen.dart (_pianoOk, _tapKey, _pianoColors), audio/pitch.dart (detectPitch) y notation.dart
// (noteName / noteLabel).
//
// Los tiempos del ritmo se miden en ms desde que arranca el audio de la pregunta (question.audio), que empieza
// con 0,1 s de aire y 4 clics de cuenta (igual que en Dart).

// ── Nombres de notas ─────────────────────────────────────────────────────────
export const LETTER_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const SOLFEGE_NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

// Preferencia global (como NoteNaming.latin en Dart): true = Do Re Mi · false = C D E (por defecto).
let latinNames = false;
export function setLatinNames(v) { latinNames = !!v; }
export function getLatinNames() { return latinNames; }

/** Módulo con resultado siempre positivo (como `%` de Dart con divisor positivo). */
export const mod = (a, n) => ((a % n) + n) % n;

/** Nombre corto de una nota (MIDI o clase de altura): «C» o «Do» según [latin] (por defecto, la preferencia). */
export function noteName(midi, latin = latinNames) {
  const pc = mod(Math.round(midi), 12);
  return latin ? SOLFEGE_NAMES[pc] : LETTER_NAMES[pc];
}

/** Nombre largo: «Do (C)» con cifrado americano, o solo «Do» con el sistema latino. */
export function noteLabel(midi, latin = latinNames) {
  const pc = mod(Math.round(midi), 12);
  return latin ? SOLFEGE_NAMES[pc] : `${SOLFEGE_NAMES[pc]} (${LETTER_NAMES[pc]})`;
}

// ── Opción ───────────────────────────────────────────────────────────────────
export function checkChoice(question, index) {
  return Number.isInteger(index) && index === question.answer;
}

// ── Teclado ──────────────────────────────────────────────────────────────────
const pianoSpec = (q) => (q && q.piano ? q.piano : q);

/**
 * ¿Es correcta la respuesta en el teclado? [pressedMidis] = teclas tocadas, en orden.
 * ordered: mismas clases de altura en el mismo orden y misma cantidad.
 * sin orden: sin repetir clase de altura, todas las pedidas y la misma cantidad (cualquier octava).
 */
export function checkPiano(question, pressedMidis) {
  const spec = pianoSpec(question);
  const pcs = pressedMidis.map((m) => mod(m, 12));
  if (spec.ordered) {
    if (pcs.length !== spec.answer.length) return false;
    return pcs.every((pc, i) => pc === spec.answer[i]);
  }
  const set = new Set(pcs);
  return set.size === pcs.length && spec.answer.every((a) => set.has(a)) && pcs.length === spec.answer.length;
}

/**
 * Aplica una pulsación de tecla como en Dart (_tapKey) y devuelve { taps, complete }.
 * ordered: se añade hasta completar · una sola nota: reemplaza · acorde: alterna la clase de altura.
 * complete = true cuando hay que comprobar solo (autoCheck y ya están todas las notas; Dart espera 280 ms).
 */
export function pianoTap(question, taps, midi) {
  const spec = pianoSpec(question);
  let out = [...taps];
  if (spec.ordered) {
    if (out.length < spec.answer.length) out.push(midi);
  } else if (spec.answer.length === 1) {
    out = [midi];
  } else {
    const at = out.findIndex((m) => mod(m, 12) === mod(midi, 12));
    if (at >= 0) out.splice(at, 1);
    else if (out.length < spec.answer.length) out.push(midi);
  }
  return { taps: out, complete: spec.autoCheck !== false && out.length === spec.answer.length };
}

/** Colores al corregir (Dart _pianoColors): { midi: 'good' | 'bad' | 'missing' } ('missing' = nota que faltó, en su primera tecla del rango). */
export function pianoFeedback(question, taps) {
  const spec = pianoSpec(question);
  const map = {};
  taps.forEach((m, i) => {
    const pc = mod(m, 12);
    const good = spec.ordered ? i < spec.answer.length && spec.answer[i] === pc : spec.answer.includes(pc);
    map[m] = good ? 'good' : 'bad';
  });
  for (const pc of spec.answer) {
    if (!taps.some((m) => mod(m, 12) === pc)) {
      for (let m = spec.low; m <= spec.high; m++) {
        if (mod(m, 12) === pc) { map[m] = 'missing'; break; }
      }
    }
  }
  return map;
}

// ── Mástil ───────────────────────────────────────────────────────────────────
/**
 * Toque en el mástil: acierta si es la cuerda pedida (fila 0 = la más aguda) y la nota (al aire + traste) tiene la
 * clase de altura pedida, en cualquier traste/octava de esa cuerda (p. ej. traste 0 o 12).
 */
export function checkFret(question, { string, row, fret }) {
  const f = question && question.fretIn ? question.fretIn : question;
  const r = string ?? row;
  return r === f.targetRow && mod(f.open[r] + fret, 12) === f.targetPc;
}

// ── Ritmo ────────────────────────────────────────────────────────────────────
export const RHYTHM_LEAD_MS = 100; // aire al inicio del audio
export const DEFAULT_LATENCY_MS = 45; // sin golpes en la cuenta: tiempo típico de reacción

/** Tiempos (ms desde el inicio del audio) de un RhythmSpec: clics de cuenta, golpes esperados, ventana y final. */
export function rhythmTimeline(spec) {
  const beatMs = 60000 / spec.bpm;
  const lead = RHYTHM_LEAD_MS;
  const startBeat = spec.startBeat ?? 4;
  const clicksMs = [0, 1, 2, 3].map((k) => lead + k * beatMs);
  const slotMs = spec.slots.map((s) => lead + (startBeat + s / spec.subdiv) * beatMs);
  const barStartMs = lead + startBeat * beatMs;
  return {
    beatMs,
    clicksMs,
    slotMs,
    barStartMs,
    windowMs: [barStartMs - beatMs * 0.5, lead + (startBeat + spec.beats) * beatMs + beatMs * 0.5],
    endMs: barStartMs + spec.beats * beatMs + beatMs * 0.75, // cuándo puntuar (Dart _startRhythm)
  };
}

/**
 * Puntúa golpes. [expectedEventsMs] = instantes esperados; [tapsMs] = golpes del usuario (mismo reloj).
 * Calibración de latencia: con [countInClicksMs] (instantes de los clics de cuenta) se busca, para cada clic, el
 * golpe más cercano de [countInTapsMs] (por defecto, todos los golpes) a menos de 0,45 pulsos; si no se pasan los
 * clics, [countInTapsMs] se toman ya como desfases (golpe − clic). Con 2+ desfases se usa la mediana (la superior,
 * como en Dart) acotada a −120…320 ms; si no, 45 ms.
 * Reglas para pasar: niveles 1–2 → 0 fallos y ≤ 1 golpe de más; niveles altos → ≤ 1 fallo y ≤ 1 de más.
 * Devuelve { hits, total, misses, extras, hitIndices, offsetMs, ok }.
 */
export function scoreRhythm(expectedEventsMs, tapsMs, { toleranceMs = 100, countInTapsMs, countInClicksMs, beatMs, level = 1, windowMs } = {}) {
  const beat = beatMs ?? (countInClicksMs && countInClicksMs.length >= 2 ? countInClicksMs[1] - countInClicksMs[0] : 500);
  const deltas = [];
  if (countInClicksMs) {
    const pool = countInTapsMs ?? tapsMs;
    for (const c of countInClicksMs) {
      let best = null;
      for (const t of pool) {
        const d = t - c;
        if (Math.abs(d) < beat * 0.45 && (best === null || Math.abs(d) < Math.abs(best))) best = d;
      }
      if (best !== null) deltas.push(best);
    }
  } else if (countInTapsMs) {
    deltas.push(...countInTapsMs);
  }
  let offset = DEFAULT_LATENCY_MS;
  if (deltas.length >= 2) {
    deltas.sort((a, b) => a - b);
    offset = Math.min(320, Math.max(-120, deltas[deltas.length >> 1]));
  }
  const adj = tapsMs.map((t) => t - offset);
  const [winLo, winHi] = windowMs ?? (expectedEventsMs.length
    ? [Math.min(...expectedEventsMs) - beat * 0.5, Math.max(...expectedEventsMs) + beat * 0.5]
    : [-Infinity, Infinity]);
  const inWin = adj.filter((t) => t >= winLo && t <= winHi);
  const used = inWin.map(() => false);
  const hitIndices = [];
  expectedEventsMs.forEach((target, si) => {
    let bi = -1;
    let bd = Infinity;
    for (let i = 0; i < inWin.length; i++) {
      if (used[i]) continue;
      const d = Math.abs(inWin[i] - target);
      if (d <= toleranceMs && d < bd) { bd = d; bi = i; }
    }
    if (bi >= 0) { used[bi] = true; hitIndices.push(si); }
  });
  const extras = used.filter((u) => !u).length;
  const misses = expectedEventsMs.length - hitIndices.length;
  const ok = level <= 2 ? misses === 0 && extras <= 1 : misses <= 1 && extras <= 1;
  return { hits: hitIndices.length, total: expectedEventsMs.length, misses, extras, hitIndices, offsetMs: Math.round(offset), ok };
}

/** Port exacto de scoreRhythm de Dart a partir del RhythmSpec de la pregunta. Añade hitSlots (casillas acertadas). */
export function scoreRhythmSpec(spec, tapsMs, level) {
  const tl = rhythmTimeline(spec);
  const res = scoreRhythm(tl.slotMs, tapsMs, { toleranceMs: spec.toleranceMs, countInClicksMs: tl.clicksMs, beatMs: tl.beatMs, level, windowMs: tl.windowMs });
  return { ...res, hitSlots: res.hitIndices.map((i) => spec.slots[i]) };
}

// ── Voz ──────────────────────────────────────────────────────────────────────
/** Desviación en cents de [freq] respecto a la clase de altura [targetPc], en cualquier octava (−600…600). */
export function centsFromTarget(freq, targetPc) {
  const midi = 69 + (12 * Math.log(freq / 440)) / Math.LN2;
  let d = mod(midi - targetPc, 12);
  if (d > 6) d -= 12;
  return d * 100;
}

export const SING_FRAMES_NEEDED = 18; // lecturas seguidas dentro de la tolerancia (Dart: needed: 18)
export const SING_TIMEOUT_MS = 14000; // lo gestiona quien llama
export const SING_FRAME_SIZE = 2048; // muestras por lectura a 44,1 kHz en Dart

/**
 * Seguidor de afinación: se alimenta con el Hz detectado en cada lectura (≤ 0 = silencio; > 1500 Hz se descarta
 * como silencio, igual que la pantalla de Dart). done = 18 lecturas seguidas a ±tolerancia de la clase de altura
 * de [targetMidi] en cualquier octava.
 */
export function createSingTracker(targetMidi, toleranceCents, { needed = SING_FRAMES_NEEDED } = {}) {
  const targetPc = mod(targetMidi, 12);
  const t = {
    targetPc,
    toleranceCents,
    needed,
    streak: 0,
    lastCents: null,
    get done() { return this.streak >= this.needed; },
    feed(freq) {
      if (!(freq > 0) || freq > 1500) {
        this.streak = 0;
        return this;
      }
      this.lastCents = centsFromTarget(freq, targetPc);
      this.streak = Math.abs(this.lastCents) <= toleranceCents ? this.streak + 1 : 0;
      return this;
    },
    reset() { this.streak = 0; this.lastCents = null; },
  };
  return t;
}

// ── Detección de tono (ACF2+) ────────────────────────────────────────────────
/** Frecuencia fundamental en Hz de un bloque de muestras, o −1 si hay silencio / no se detecta. */
export function detectPitch(input, sampleRate, { minHz = 50, maxHz = 1200 } = {}) {
  const size = input.length;
  if (!size) return -1;
  let rms = 0;
  for (let i = 0; i < size; i++) rms += input[i] * input[i];
  rms = Math.sqrt(rms / size);
  if (rms < 0.01) return -1;

  let r1 = 0;
  let r2 = size - 1;
  const thres = 0.2;
  const half = size >> 1;
  for (let i = 0; i < half; i++) {
    if (Math.abs(input[i]) < thres) { r1 = i; break; }
  }
  for (let i = 1; i < half; i++) {
    if (Math.abs(input[size - i]) < thres) { r2 = size - i; break; }
  }
  const buf = input.subarray ? input.subarray(r1, r2) : input.slice(r1, r2);
  const n = buf.length;
  const maxLag = Math.min(n - 1, Math.ceil(sampleRate / minHz) + 1);
  if (maxLag < 4) return -1;

  const c = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let sum = 0;
    for (let j = 0; j < n - lag; j++) sum += buf[j] * buf[j + lag];
    c[lag] = sum;
  }

  let d = 0;
  while (d < maxLag - 1 && c[d] > c[d + 1]) d++;
  const minLag = Math.max(d, Math.floor(sampleRate / maxHz));
  let maxVal = -Infinity;
  let t0 = -1;
  for (let i = minLag; i < maxLag; i++) {
    if (c[i] > maxVal) { maxVal = c[i]; t0 = i; }
  }
  if (t0 <= 0 || t0 >= maxLag) return -1;

  const x1 = c[t0 - 1];
  const x2 = c[t0];
  const x3 = c[t0 + 1];
  const a = (x1 + x3 - 2 * x2) / 2;
  const b = (x3 - x1) / 2;
  const t = a !== 0 ? t0 - b / (2 * a) : t0;
  return sampleRate / t;
}

/** Nota MIDI más cercana (A4 = 69). */
export const midiFromFreq = (f) => Math.round((12 * Math.log(f / 440)) / Math.LN2) + 69;

/** Desviación en cents respecto a [midi]. */
export function centsOff(f, midi) {
  const ref = 440 * 2 ** ((midi - 69) / 12);
  return (1200 * Math.log(f / ref)) / Math.LN2;
}
