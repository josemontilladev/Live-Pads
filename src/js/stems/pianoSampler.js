// Sampler de los instrumentos del piano virtual (Pads y Stems).
//
// Instrumentos con samples reales, todo offline:
//   · Piano de cola — Salamander Grand Piano V3 (CC-BY 3.0, Alexander Holm),
//     cada ~3 semitonos y en 4 capas de velocidad (assets/Instruments/Grand).
//   · Órganos, cuerdas, coro, pad cálido, guitarra nylon y piano FM — FluidR3_GM
//     (CC-BY 3.0, Frank Wen), con bucle de sostenido (assets/Instruments/*).
//   · Rhodes (FluidR3 EP1), chelo y bajo (VCSL/CC0) — bancos anteriores en mp3.
// Las notas intermedias salen del sample más cercano con playbackRate.
//
// Suena por el AudioContext y el master del engine de Stems, así que pasa por
// la misma mezcla/VU y un mismo Esc/pánico lo corta. Efectos en pianoFx.js.

import * as engine from './engine.js';
import { buildFxChain, loadFx, saveFx, normalizeFx, fxTail, DEFAULT_FX } from './pianoFx.js';
import { INSTRUMENTS, MAX_LAYERS, SOUND_PRESETS, normalizeLayers, layerOpts, loadRig, saveRig } from './pianoRig.js';
export { INSTRUMENTS };

// Bancos. `manifest` = carpeta con bank.json (formato nuevo: capas y bucles);
// `map` = lista fija de [nombre, midi] en mp3 (bancos anteriores).
// release: cola al soltar (s) · gain: nivel relativo · bright: el filtro sigue a
// la velocidad (bancos de una sola capa, para emular capas) · attack: entrada suave (s).
// Las ganancias igualan el volumen (RMS) de todos al del piano de cola en Do central.
const SAMPLE_BANKS = {
  piano:    { manifest: 'Instruments/Grand', release: 0.36, gain: 1.15, bright: false },
  fmpiano:  { manifest: 'Instruments/FMPiano', release: 0.4, gain: 0.95, bright: true },
  organ:    { manifest: 'Instruments/ChurchOrgan', release: 0.22, gain: 0.7, bright: false },
  b3:       { manifest: 'Instruments/DrawbarOrgan', release: 0.06, gain: 0.62, bright: false },
  ensemble: { manifest: 'Instruments/StringEnsemble', release: 0.6, gain: 1.0, bright: true, attack: 0.08 },
  choir:    { manifest: 'Instruments/Choir', release: 0.7, gain: 1.0, bright: true, attack: 0.1 },
  warmpad:  { manifest: 'Instruments/WarmPad', release: 1.3, gain: 0.8, bright: false, attack: 0.25 },
  nylon:    { manifest: 'Instruments/NylonGuitar', release: 0.25, gain: 1.1, bright: true },
  rhodes: {
    folder: 'Rhodes', release: 0.32, gain: 4.5, bright: true,
    map: [
      ['C2', 36], ['Eb2', 39], ['Gb2', 42], ['A2', 45],
      ['C3', 48], ['Eb3', 51], ['Gb3', 54], ['A3', 57],
      ['C4', 60], ['Eb4', 63], ['Gb4', 66], ['A4', 69],
      ['C5', 72], ['Eb5', 75], ['Gb5', 78], ['A5', 81],
      ['C6', 84],
    ],
  },
  strings: {
    folder: 'Strings', release: 0.32, gain: 0.6, bright: true,
    map: [['C2', 36], ['D2', 38], ['F2', 41], ['A2', 45], ['C3', 48], ['D3', 50], ['F3', 53], ['A3', 57], ['C4', 60], ['D4', 62], ['F4', 65], ['A4', 69], ['C5', 72]],
  },
  bass: {
    folder: 'Bass', release: 0.32, gain: 1, bright: true,
    map: [['As1', 34], ['Cs2', 37], ['E2', 40], ['G2', 43], ['As2', 46], ['Cs3', 49], ['E3', 52], ['G3', 55], ['As3', 58], ['Cs4', 61]],
  },
};

const SAMPLE_RATE = 44100;    // para el render offline
const MAX_VOICES = 80;        // tope de polifonía (con pedal se acumulan)

const banks = new Map();      // id → { layers: [[{midi,buffer,loopStart,loopEnd}]], nominal: [vel] | null, promise }
let outputGain = null;        // bus del piano (pre-efectos) → master del engine
let liveFx = null;            // cadena de efectos en vivo
let pianoVolume = 0.9;        // 0..1, ajustable por el usuario
let fxState = loadFx();
let tempoProvider = () => 120;
let fxBpm = 0;                // tempo con el que está montado el delay en vivo
const activeVoices = new Map(); // midi → voz
const layerBus = [];          // capas del rig: [{ gain, meter, data }] → outputGain
let rig = loadRig();          // { soundId, layers } (piano de Pads)
// Primera vez: el sonido por defecto trae también sus efectos.
if (rig.fresh) fxState = normalizeFx({ ...DEFAULT_FX, ...(SOUND_PRESETS.find(p => p.id === rig.soundId)?.fx || {}) });

// ── Efectos ───────────────────────────────────────────────────────
export function getFx() { return { ...fxState }; }
export function setFx(next) {
  fxState = normalizeFx({ ...fxState, ...next });
  saveFx(fxState);
  if (liveFx) liveFx.update(fxState, currentBpm());
  try { window.dispatchEvent(new CustomEvent('lp-piano-fx')); } catch (_) {}
  return getFx();
}
/** Quién da el tempo para sincronizar el delay (Pads o Stems, el que tenga el piano abierto). */
export function setTempoProvider(fn) {
  tempoProvider = typeof fn === 'function' ? fn : () => 120;
  if (liveFx) liveFx.update(fxState, currentBpm());
}
export function currentBpm() {
  let b = 120;
  try { b = Number(tempoProvider()); } catch (_) {}
  return Number.isFinite(b) && b > 0 ? b : 120;
}
/** Vuelve a leer el tempo (al cambiar el BPM con el piano abierto). */
export function refreshTempo() { if (liveFx) liveFx.update(fxState, currentBpm()); }

// ── Tacto (curva de velocidad del controlador) ────────────────────
export const TOUCH_CURVES = [
  { id: 'light', name: 'Ligero', hint: 'Suena fuerte tocando suave' },
  { id: 'normal', name: 'Normal', hint: 'Tal como llega del teclado' },
  { id: 'heavy', name: 'Pesado', hint: 'Hay que tocar fuerte para que suene fuerte' },
  { id: 'fixed', name: 'Fijo', hint: 'Todas las notas igual de fuertes' },
];
let touch = 'normal';
try { const t = localStorage.getItem('livepads.piano.touch'); if (TOUCH_CURVES.some(c => c.id === t)) touch = t; } catch (_) {}
export function getTouch() { return touch; }
export function setTouch(id) {
  if (!TOUCH_CURVES.some(c => c.id === id)) return;
  touch = id;
  try { localStorage.setItem('livepads.piano.touch', id); } catch (_) {}
}
/** Velocidad del controlador → velocidad que suena, según el tacto. */
const recentVel = [];          // últimas fuerzas que llegaron del teclado
/** Últimas fuerzas recibidas del controlador (para detectar teclados sin dinámica). */
export function recentVelocities() { return recentVel.slice(); }
// Sin `curve` = nota del teclado (se anota para detectar teclados sin dinámica);
// con `curve` = solo un cálculo (p. ej. para dibujar la curva).
export function shapeVelocity(v, curve) {
  if (curve === undefined) {
    curve = touch;
    if (Number.isFinite(+v)) { recentVel.push(+v); if (recentVel.length > 16) recentVel.shift(); }
  }
  if (curve === 'fixed') return 100;
  const x = Math.max(1, Math.min(127, Number(v) || 100)) / 127;
  const k = curve === 'light' ? 0.6 : curve === 'heavy' ? 1.6 : 1;
  return Math.max(1, Math.min(127, Math.round(127 * Math.pow(x, k))));
}

// ── Pitch bend (±2 semitonos) ─────────────────────────────────────
let bendCents = 0;
export function setPitchBend(norm) {
  bendCents = Math.max(-1, Math.min(1, Number(norm) || 0)) * 200;
  const at = engine.getAudioContext().currentTime;
  for (const v of activeVoices.values()) v.bend?.(bendCents, at);
}

// ── Rueda de modulación (CC 1): vibrato, como en un teclado de escenario ──
// Un solo LFO para todas las voces en vivo; la rueda fija su profundidad
// (0 → nada, 1 → ±35 cents). Cada voz lo recibe en su «detune» y lo suelta al acabar.
const MOD_CENTS = 35;
let modValue = 0, modLfo = null, modDepth = null;
function modFor(ctx) {
  if (modDepth && modDepth.context === ctx) return modDepth;
  if (ctx !== engine.getAudioContext()) return null;     // el render offline no lleva vibrato
  modLfo = ctx.createOscillator(); modLfo.type = 'sine'; modLfo.frequency.value = 5.6;
  modDepth = ctx.createGain(); modDepth.gain.value = modValue * MOD_CENTS;
  modLfo.connect(modDepth); modLfo.start();
  return modDepth;
}
function attachMod(ctx, param, src) {
  const m = modFor(ctx);
  if (!m || !param) return;
  try { m.connect(param); } catch (_) { return; }
  const free = () => { try { m.disconnect(param); } catch (_) {} };
  if (src && 'onended' in src) src.addEventListener('ended', free);
}
/** Rueda de modulación: 0..1 (vibrato). */
export function setModulation(v) {
  modValue = Math.max(0, Math.min(1, Number(v) || 0));
  if (modDepth) { try { modDepth.gain.setTargetAtTime(modValue * MOD_CENTS, modDepth.context.currentTime, 0.03); } catch (_) { modDepth.gain.value = modValue * MOD_CENTS; } }
}
export const getModulation = () => modValue;
export const getPitchBend = () => bendCents / 200;

// ── Bancos ────────────────────────────────────────────────────────
export function isSampled(id) { return !!SAMPLE_BANKS[id]; }

async function fetchBuffer(ctx, url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`${resp.status} ${url}`);
  return ctx.decodeAudioData(await resp.arrayBuffer());
}

/**
 * Segundos de silencio al principio de un sample (los mp3 traen ~25 ms del
 * codificador): la voz arranca desde ahí para que la tecla suene al instante.
 * Umbral: 2 % del pico del primer medio segundo, retrocediendo 1 ms.
 */
export function leadInSeconds(channels, sampleRate) {
  const n = Math.min(channels[0].length, Math.round(sampleRate * 0.5));
  let peak = 0;
  for (const d of channels) for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  if (peak <= 0) return 0;
  const thr = peak * 0.02;
  for (let i = 0; i < n; i++) for (const d of channels) if (Math.abs(d[i]) > thr) return Math.max(0, i - Math.round(sampleRate * 0.001)) / sampleRate;
  return 0;
}
const leadIn = (buf) => leadInSeconds(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), buf.sampleRate);

// Carga + decodifica el banco (idempotente). Para sintéticos resuelve de inmediato.
export function loadSamples(id = currentInstrument) {
  const def = SAMPLE_BANKS[id];
  if (!def) return Promise.resolve();
  let bank = banks.get(id);
  if (bank && bank.promise) return bank.promise;
  const ctx = engine.getAudioContext();
  bank = bank || {};
  banks.set(id, bank);
  bank.promise = (async () => {
    if (def.manifest) {
      const resp = await fetch(`assets/${def.manifest}/bank.json`);
      if (!resp.ok) throw new Error('bank.json ' + resp.status);
      const man = await resp.json();
      const layers = Array.from({ length: (man.layers || [0]).length }, () => []);
      await Promise.all(man.samples.map(async (s) => {
        const buffer = await fetchBuffer(ctx, `assets/${def.manifest}/${s.file}`);
        layers[s.layer || 0].push({ midi: s.midi, buffer, offset: leadIn(buffer), loopStart: s.loopStart, loopEnd: s.loopEnd });
      }));
      layers.forEach(l => l.sort((a, b) => a.midi - b.midi));
      bank.nominal = man.layers || null;
      bank.layers = layers;
    } else {
      const loaded = await Promise.all(def.map.map(async ([name, midi]) => {
        const buffer = await fetchBuffer(ctx, `assets/${def.folder}/${name}.mp3`);
        return { midi, buffer, offset: leadIn(buffer) };
      }));
      bank.nominal = null;
      bank.layers = [loaded.sort((a, b) => a.midi - b.midi)];
    }
    return bank.layers;
  })();
  bank.promise.catch(() => { bank.promise = null; });   // reintentar la próxima vez
  return bank.promise;
}

export function isLoaded(id = currentInstrument) {
  if (!SAMPLE_BANKS[id]) return true;
  return !!banks.get(id)?.layers;
}

function ensureOutput() {
  const ctx = engine.getAudioContext();
  if (!outputGain) {
    outputGain = ctx.createGain();
    outputGain.gain.value = pianoVolume;
    fxBpm = currentBpm();
    liveFx = buildFxChain(ctx, outputGain, engine.getMasterGain(), fxState, fxBpm);
    // Un bus por capa (volumen + medidor), todos al bus del piano.
    for (let i = 0; i < MAX_LAYERS; i++) {
      const gain = ctx.createGain();
      const meter = ctx.createAnalyser(); meter.fftSize = 512;
      gain.connect(meter); gain.connect(outputGain);
      layerBus.push({ gain, meter, data: new Float32Array(meter.fftSize) });
    }
    applyLayerGains(true);
  }
  return outputGain;
}

// ── Capas (rig del piano de Pads) ─────────────────────────────────
function applyLayerGains(initial) {
  if (!layerBus.length) return;
  const at = engine.getAudioContext().currentTime;
  layerBus.forEach((b, i) => {
    const l = rig.layers[i];
    const v = l && l.on ? Math.pow(l.vol, 1.6) : 0;    // fader con curva (más fino abajo)
    if (initial) b.gain.gain.value = v; else b.gain.gain.setTargetAtTime(v, at, 0.02);
  });
}
export function getRig() { return { soundId: rig.soundId, layers: rig.layers.map(l => ({ ...l })) }; }
/** Cambia capas y/o sonido elegido. Carga los samples de las capas nuevas. */
export function setRig(next) {
  rig = { soundId: next.soundId !== undefined ? next.soundId : rig.soundId, layers: normalizeLayers(next.layers || rig.layers) };
  saveRig(rig);
  applyLayerGains(false);
  for (const l of rig.layers) if (SAMPLE_BANKS[l.inst]) loadSamples(l.inst).catch(() => {});
  return getRig();
}
/** Pone un sonido (preajuste o propio): sus capas y sus efectos. */
export function applySound(sound) {
  if (!sound) return getRig();
  setFx({ ...DEFAULT_FX, ...(sound.fx || {}) });
  return setRig({ soundId: sound.id, layers: sound.layers });
}
/** Carga todo lo que necesitan las capas (para el «Cargando…»). */
export function loadRigSamples() {
  return Promise.all(rig.layers.filter(l => SAMPLE_BANKS[l.inst]).map(l => loadSamples(l.inst)));
}
export function isRigLoaded() { return rig.layers.every(l => isLoaded(l.inst)); }
/** Nivel (RMS 0..1) de cada capa, para los medidores. */
export function layerLevels() {
  return rig.layers.map((_, i) => {
    const b = layerBus[i];
    if (!b) return 0;
    b.meter.getFloatTimeDomainData(b.data);
    let s = 0; for (let j = 0; j < b.data.length; j++) s += b.data[j] * b.data[j];
    return Math.sqrt(s / b.data.length);
  });
}

function nearestSample(list, midi) {
  let best = list[0], bestDist = Infinity;
  for (const s of list) {
    const d = Math.abs(s.midi - midi);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  return best;
}

/** Capa de velocidad: la de velocidad nominal más cercana. */
export function pickLayer(nominal, velocity) {
  if (!nominal || nominal.length < 2) return 0;
  let best = 0;
  for (let i = 1; i < nominal.length; i++) if (Math.abs(nominal[i] - velocity) < Math.abs(nominal[best] - velocity)) best = i;
  return best;
}

function velToGain(velocity) {
  const v = Math.max(0, Math.min(127, velocity)) / 127;
  return Math.pow(v, 1.5);
}
// Velocidad → corte del pasa-bajos (suave = más oscuro): 700 Hz → 16 kHz.
function velToCutoff(velocity) {
  const v = Math.max(0, Math.min(127, velocity)) / 127;
  return 700 * Math.pow(16000 / 700, v);
}

export function setVolume(v) {
  pianoVolume = Math.max(0, Math.min(1, v));
  if (outputGain) outputGain.gain.value = pianoVolume;
}

// ── Instrumentos ──────────────────────────────────────────────────
const SYNTH = {
  pad:  { gain: 0.5, osc: [{ type: 'sawtooth', gain: 0.5, detune: -7 }, { type: 'sawtooth', gain: 0.5, detune: 7 }], filter: { base: 520, vel: 2600, q: 0.5 }, adsr: { a: 0.6, d: 1.0, s: 0.8, r: 1.4 } },
  lead: { gain: 0.5, osc: [{ type: 'sawtooth', gain: 0.6 }, { type: 'square', gain: 0.2, detune: 5 }], filter: { base: 1300, vel: 5200, q: 1.1 }, adsr: { a: 0.008, d: 0.25, s: 0.7, r: 0.28 } },
};
/** <option>s agrupadas para los selectores de instrumento. */
export function instrumentOptionsHtml() {
  const groups = [];
  for (const i of INSTRUMENTS) {
    let g = groups.find(x => x.name === i.group);
    if (!g) groups.push(g = { name: i.group, items: [] });
    g.items.push(i);
  }
  return groups.map(g => `<optgroup label="${g.name}">${g.items.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}</optgroup>`).join('');
}

let currentInstrument = 'piano';
try { const s = localStorage.getItem('livepads.piano.instrument'); if (SAMPLE_BANKS[s] || SYNTH[s]) currentInstrument = s; } catch (_) {}
export function setInstrument(id) {
  if (!(SAMPLE_BANKS[id] || SYNTH[id])) return;
  currentInstrument = id;
  try { localStorage.setItem('livepads.piano.instrument', id); } catch (_) {}
  if (SAMPLE_BANKS[id]) loadSamples(id).catch(() => {});
}
export function getInstrument() { return currentInstrument; }
export function instrumentName(id) { return (INSTRUMENTS.find(i => i.id === id) || {}).name || 'Piano'; }

let sustainOn = false;
const sustained = new Set();

// Voz por SAMPLES. Vivo y offline.
function buildSampleVoice(ctx, midi, velocity, dest, when, instrumentId, cents = 0, rs = 1) {
  const def = SAMPLE_BANKS[instrumentId];
  const bank = banks.get(instrumentId);
  if (!bank || !bank.layers) return null;
  const li = pickLayer(bank.nominal, velocity);
  const list = bank.layers[li].length ? bank.layers[li] : bank.layers.find(l => l.length);
  if (!list) return null;
  const s = nearestSample(list, midi);
  const src = ctx.createBufferSource();
  src.buffer = s.buffer;
  src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
  if (cents) src.detune.value = cents;
  attachMod(ctx, src.detune, src);
  if (s.loopEnd > s.loopStart) { src.loop = true; src.loopStart = s.loopStart; src.loopEnd = s.loopEnd; }
  let head = src;
  if (def.bright) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = velToCutoff(velocity); filter.Q.value = 0.7;
    src.connect(filter); head = filter;
  }
  // Con capas reales la dinámica ya viene en el sample: solo un ajuste fino
  // dentro de la capa. Sin capas, la velocidad manda en el volumen.
  const peak = (bank.nominal
    ? Math.max(0.3, Math.min(1.35, Math.pow(velocity / bank.nominal[li], 0.8)))
    : velToGain(velocity)) * (def.gain || 1);
  const gain = ctx.createGain();
  const atk = def.attack || 0;
  if (atk) { gain.gain.setValueAtTime(0.0001, when); gain.gain.linearRampToValueAtTime(peak, when + atk); }
  else gain.gain.value = peak;
  head.connect(gain); gain.connect(dest);
  src.start(when, s.offset || 0);
  return {
    release(at, fast) {
      const rel = fast ? 0.03 : (def.release || 0.32) * rs;
      try {
        gain.gain.cancelScheduledValues(at);
        gain.gain.setValueAtTime(peak, at);
        gain.gain.setTargetAtTime(0, at, rel / 4);   // caída exponencial, como un apagador
        src.stop(at + rel + 0.1);
      } catch (_) {}
    },
    bend(c, at) { try { src.detune.setTargetAtTime(c, at, 0.01); } catch (_) {} },
  };
}

function buildSynthVoice(ctx, midi, velocity, dest, def, when, cents = 0, rs = 1) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const peak = Math.max(0.0004, velToGain(velocity) * (def.gain || 0.4));
  const amp = ctx.createGain(); amp.gain.value = 0.0001;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = def.filter.base + def.filter.vel * (velocity / 127);
  filter.Q.value = def.filter.q || 0.7;
  filter.connect(amp); amp.connect(dest);
  const oscs = [];
  for (const o of def.osc) {
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.value = freq * (o.ratio || 1) * Math.pow(2, o.octave || 0);
    osc.detune.value = (o.detune || 0) + cents;
    const g = ctx.createGain(); g.gain.value = o.gain;
    osc.connect(g); g.connect(filter);
    attachMod(ctx, osc.detune, osc);
    osc.start(when); oscs.push({ osc, base: o.detune || 0 });
  }
  const { a, d, s } = def.adsr;
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(peak, when + Math.max(0.002, a));
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0004, peak * (s > 0 ? s : 0.0004)), when + a + Math.max(0.01, d));
  return {
    release(at, fast) {
      const r = fast ? 0.03 : (def.adsr.r || 0.3) * rs;
      try {
        amp.gain.cancelScheduledValues(at);
        amp.gain.setValueAtTime(Math.max(0.0004, peak * (s > 0 ? s : 0.02)), at);
        amp.gain.exponentialRampToValueAtTime(0.0001, at + r);
        for (const n of oscs) n.osc.stop(at + r + 0.05);
      } catch (_) {}
    },
    bend(c, at) { for (const n of oscs) { try { n.osc.detune.setTargetAtTime(n.base + c, at, 0.01); } catch (_) {} } },
  };
}

function makeVoice(ctx, midi, velocity, dest, when, instrumentId, cents = 0, rs = 1) {
  return SAMPLE_BANKS[instrumentId]
    ? buildSampleVoice(ctx, midi, velocity, dest, when, instrumentId, cents, rs)
    : buildSynthVoice(ctx, midi, velocity, dest, SYNTH[instrumentId] || SYNTH.pad, when, cents, rs);
}

// Una voz por capa encendida, tratadas como una sola nota.
function makeRigVoice(ctx, midi, velocity, when, cents) {
  const parts = [];
  rig.layers.forEach((l, i) => {
    if (!l.on || l.vol <= 0 || !layerBus[i]) return;
    const o = layerOpts(l);
    if (midi < o.lo || midi > o.hi) return;                 // fuera de su zona (división)
    const m = Math.max(0, Math.min(127, midi + 12 * o.oct));
    // Fuerza: 1 = sigue al teclado; menos = más pareja (pads de fondo).
    const vel = o.vel >= 1 ? velocity : Math.max(1, Math.min(127, Math.round(84 + (velocity - 84) * o.vel)));
    let dest = layerBus[i].gain;
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; p.connect(dest); dest = p; }
    if (o.atk > 0) {
      // Entrada lenta: la capa crece detrás sin tapar el ataque de las demás.
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(1, when + o.atk);
      g.connect(dest); dest = g;
    }
    const v = makeVoice(ctx, m, vel, dest, when, l.inst, cents, fxState.release * o.rel);
    if (v) parts.push(v);
  });
  if (!parts.length) return null;
  return {
    release(at, fast) { for (const p of parts) p.release(at, fast); },
    bend(c, at) { for (const p of parts) p.bend(c, at); },
  };
}

// Toca una nota. `velocity` es la que suena (los paneles aplican el tacto con
// shapeVelocity a lo que llega del controlador). Retrigger = corta la anterior.
// instrumentId = 'rig' → todas las capas del sonido de Pads.
export const RIG = 'rig';
export function noteOn(midi, velocity = 100, instrumentId = currentInstrument) {
  const ctx = engine.getAudioContext();
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch (_) {} }
  if (instrumentId === RIG) { if (!isRigLoaded()) loadRigSamples().catch(() => {}); }
  else if (SAMPLE_BANKS[instrumentId] && !isLoaded(instrumentId)) loadSamples(instrumentId).catch(() => {});
  const prev = activeVoices.get(midi);
  if (prev) { prev.release(ctx.currentTime, true); activeVoices.delete(midi); }
  sustained.delete(midi);
  // Tope de polifonía: suelta rápido la voz más antigua (el Map conserva el orden).
  if (activeVoices.size >= MAX_VOICES) {
    const [oldMidi, oldVoice] = activeVoices.entries().next().value;
    oldVoice.release(ctx.currentTime, true); activeVoices.delete(oldMidi); sustained.delete(oldMidi);
  }
  const out = ensureOutput();
  // El tempo puede haber cambiado (canción nueva, tap tempo): el delay lo sigue.
  const bpm = currentBpm();
  if (bpm !== fxBpm) { fxBpm = bpm; liveFx.update(fxState, bpm); }
  const voice = instrumentId === RIG
    ? makeRigVoice(ctx, midi, velocity, ctx.currentTime, bendCents)
    : makeVoice(ctx, midi, velocity, out, ctx.currentTime, instrumentId, bendCents, fxState.release);
  if (voice) activeVoices.set(midi, voice);
}

export function setSustain(on) {
  sustainOn = !!on;
  if (!sustainOn) {
    const at = engine.getAudioContext().currentTime;
    for (const m of sustained) { const v = activeVoices.get(m); if (v) { v.release(at); activeVoices.delete(m); } }
    sustained.clear();
  }
}

export function noteOff(midi) {
  if (sustainOn) { if (activeVoices.has(midi)) sustained.add(midi); return; }
  const voice = activeVoices.get(midi);
  if (!voice) return;
  activeVoices.delete(midi);
  voice.release(engine.getAudioContext().currentTime);
}

/** Voces sonando ahora mismo. */
export function activeVoiceCount() { return activeVoices.size; }
/** Notas que suenan ahora mismo (ya transportadas). */
export function activeNotes() { return [...activeVoices.keys()]; }

export function panic() {
  const at = engine.getAudioContext().currentTime;
  for (const voice of activeVoices.values()) voice.release(at, true);
  activeVoices.clear();
  sustained.clear();
  sustainOn = false;
  if (bendCents) setPitchBend(0);
}

// Renderiza eventos a un AudioBuffer (bounce offline) con el instrumento y los
// efectos actuales. events: [{ midi, velocity, startSec, endSec | durationSec }].
export async function renderEventsToBuffer(events, durationSec, instrumentId = currentInstrument, opts = {}) {
  if (!events.length) return null;
  if (SAMPLE_BANKS[instrumentId]) { try { await loadSamples(instrumentId); } catch (_) {} if (!isLoaded(instrumentId)) return null; }
  const fx = normalizeFx(opts.fx || fxState);
  const bpm = opts.bpm || currentBpm();
  const length = Math.max(1, Math.ceil((durationSec + fxTail(fx, bpm) + 1.5) * SAMPLE_RATE));
  const offline = new OfflineAudioContext(2, length, SAMPLE_RATE);
  const bus = offline.createGain();
  bus.gain.value = pianoVolume;
  buildFxChain(offline, bus, offline.destination, fx, bpm);
  for (const ev of events) {
    const start = Math.max(0, ev.startSec);
    const evEnd = (ev.endSec != null) ? ev.endSec : start + (ev.durationSec || 0);
    const end = Math.max(start + 0.02, evEnd);
    const voice = makeVoice(offline, ev.midi, ev.velocity, bus, start, instrumentId, 0, fx.release);
    if (voice) voice.release(end);
  }
  return await offline.startRendering();
}
