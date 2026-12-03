// «Sonidos» del piano de Pads: hasta 4 capas de instrumentos que suenan a la
// vez (piano + pad, órgano + coro…), cada una con su volumen, más los efectos.
// Preajustes de adoración listos y sonidos propios guardados por el usuario.
// Solo datos y guardado (sin audio): lo usa pianoSampler y se prueba en Node.

export const INSTRUMENTS = [
  { id: 'piano', name: 'Piano de cola', group: 'Pianos' },
  { id: 'rhodes', name: 'Rhodes', group: 'Pianos' },
  { id: 'fmpiano', name: 'Piano eléctrico FM', group: 'Pianos' },
  { id: 'organ', name: 'Órgano de iglesia', group: 'Órganos' },
  { id: 'b3', name: 'Órgano B3', group: 'Órganos' },
  { id: 'ensemble', name: 'Cuerdas', group: 'Cuerdas y coro' },
  { id: 'strings', name: 'Chelo', group: 'Cuerdas y coro' },
  { id: 'choir', name: 'Coro', group: 'Cuerdas y coro' },
  { id: 'warmpad', name: 'Pad cálido', group: 'Pads y sintes' },
  { id: 'pad', name: 'Pad sintético', group: 'Pads y sintes' },
  { id: 'lead', name: 'Synth lead', group: 'Pads y sintes' },
  { id: 'nylon', name: 'Guitarra nylon', group: 'Otros' },
  { id: 'bass', name: 'Bajo eléctrico', group: 'Otros' },
];
const INST_IDS = new Set(INSTRUMENTS.map(i => i.id));

export const MAX_LAYERS = 4;

// Capa: instrumento + volumen y, opcionalmente, su carácter dentro del sonido:
//   oct  octavas arriba/abajo (-2..2)      atk  entrada lenta en s (0..3), para que
//   rel  cola propia (×, 0,25..3)               el pad crezca detrás sin tapar el ataque
//   vel  cuánto sigue a la fuerza (0..1;   lo/hi  zona del teclado (división bajo/piano)
//        los pads van parejos, 0,3)        pan  posición estéreo (-1..1)
const L = (inst, vol = 1, x = {}) => ({ inst, vol, on: true, ...x });
const LAYER_OPTS = { oct: [-2, 2, 0], atk: [0, 3, 0], rel: [0.25, 3, 1], vel: [0, 1, 1], lo: [0, 127, 0], hi: [0, 127, 127], pan: [-1, 1, 0] };
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, +v));
/** Carácter de la capa con sus valores por defecto (para el audio). */
export function layerOpts(l) {
  const o = {};
  for (const [k, [lo, hi, d]] of Object.entries(LAYER_OPTS)) o[k] = Number.isFinite(+(l && l[k])) && l[k] !== null && l[k] !== '' ? clampN(l[k], lo, hi) : d;
  o.oct = Math.round(o.oct); o.lo = Math.round(o.lo); o.hi = Math.round(o.hi);
  return o;
}
/** Resumen corto del carácter de una capa («8va ↓ · entra lenta»), o ''. */
export function layerTraits(l) {
  const o = layerOpts(l), t = [];
  if (o.oct) t.push(o.oct > 0 ? `${o.oct > 1 ? '2 ' : ''}8va ↑` : `${o.oct < -1 ? '2 ' : ''}8va ↓`);
  if (o.lo > 0 || o.hi < 127) t.push(o.hi < 127 && o.lo === 0 ? `hasta ${noteName(o.hi)}` : o.lo > 0 && o.hi === 127 ? `desde ${noteName(o.lo)}` : `${noteName(o.lo)}–${noteName(o.hi)}`);
  if (o.atk >= 0.15) t.push('entra lenta');
  if (o.pan <= -0.2) t.push('izq.'); else if (o.pan >= 0.2) t.push('der.');
  return t.join(' · ');
}
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }

// Preajustes. `fx` solo lleva lo que cambia respecto a DEFAULT_FX (pianoFx.js).
// Cada uno tiene su carácter: mezcla de capas (con entradas lentas, octavas y
// zonas), su ecualización y su sala, como los programas de un teclado de escenario.
export const SOUND_PRESETS = [
  // ── Piano ──
  { id: 'grand-worship', group: 'Piano', name: 'Piano de adoración',
    desc: 'Cola grande con un pad cálido que crece detrás. Iglesia amplia y eco suave a tempo.',
    layers: [L('piano', 0.9), L('warmpad', 0.32, { atk: 0.7, rel: 1.6, vel: 0.35 })],
    fx: { reverbType: 'church', reverbMix: 0.32, delayDiv: '1/8d', delayFeedback: 0.26, delayMix: 0.1, pingPong: true, low: 1, mid: -1.5, brightness: 1.5, comp: 0.15 } },
  { id: 'grand-intimate', group: 'Piano', name: 'Piano íntimo',
    desc: 'Cercano, cálido y apagado, para la oración y la voz sola.',
    layers: [L('piano', 1)],
    fx: { reverbType: 'hall', reverbMix: 0.2, low: 2.5, mid: -1, brightness: -3.5, filter: 0.8, comp: 0.12, release: 1.25 } },
  { id: 'grand-strings', group: 'Piano', name: 'Piano y cuerdas',
    desc: 'Piano al frente, cuerdas que entran lentas y un chelo una octava abajo.',
    layers: [L('piano', 0.9), L('ensemble', 0.4, { atk: 0.45, rel: 1.4, vel: 0.6, pan: 0.15 }), L('strings', 0.28, { oct: -1, atk: 0.5, rel: 1.3, vel: 0.5, pan: -0.15 })],
    fx: { reverbType: 'hall', reverbMix: 0.3, low: 1, mid: -1, brightness: 1 } },
  { id: 'grand-shimmer', group: 'Piano', name: 'Piano celestial',
    desc: 'Piano con un brillo una octava arriba y catedral larga, para intros y momentos espontáneos.',
    layers: [L('piano', 0.88), L('pad', 0.2, { oct: 1, atk: 1.1, rel: 2, vel: 0.25 }), L('warmpad', 0.24, { atk: 0.8, rel: 1.8, vel: 0.3 })],
    fx: { reverbType: 'cathedral', reverbMix: 0.42, delayDiv: '1/4', delayFeedback: 0.38, delayMix: 0.14, pingPong: true, low: -1, brightness: 2, release: 1.3 } },
  { id: 'grand-band', group: 'Piano', name: 'Piano con banda',
    desc: 'Brillante y compacto para abrirse paso entre batería y guitarras.',
    layers: [L('piano', 1)],
    fx: { reverbType: 'room', reverbMix: 0.12, brightness: 5, mid: 2.5, low: -4, comp: 0.5, release: 0.8 } },
  { id: 'piano-bass', group: 'Piano', name: 'Piano y bajo (dividido)',
    desc: 'Mano izquierda: bajo eléctrico hasta el B2. Mano derecha: piano. Para tocar sin bajista.',
    layers: [L('bass', 0.95, { hi: 47 }), L('piano', 0.9, { lo: 48 })],
    fx: { reverbType: 'room', reverbMix: 0.14, low: 1, brightness: 1.5, comp: 0.3 } },
  // ── Eléctricos ──
  { id: 'rhodes-pad', group: 'Eléctricos', name: 'Rhodes y pad',
    desc: 'Rhodes redondo sobre un colchón de pad, con eco que va de lado a lado.',
    layers: [L('rhodes', 0.9), L('warmpad', 0.36, { atk: 0.6, rel: 1.6, vel: 0.35 })],
    fx: { reverbType: 'hall', reverbMix: 0.28, delayDiv: '1/8d', delayFeedback: 0.3, delayMix: 0.14, pingPong: true, low: 1.5, mid: -2, brightness: 1, comp: 0.25 } },
  { id: 'rhodes-soft', group: 'Eléctricos', name: 'Rhodes suave',
    desc: 'Rhodes cálido y apagado, con placa corta. Para baladas y ministración.',
    layers: [L('rhodes', 1)],
    fx: { reverbType: 'plate', reverbMix: 0.24, filter: 0.7, low: 2, brightness: -2, delayDiv: '1/4', delayFeedback: 0.2, delayMix: 0.08, pingPong: true, comp: 0.2 } },
  { id: 'ep-ballad', group: 'Eléctricos', name: 'Eléctrico de balada',
    desc: 'Piano eléctrico de campana con cuerdas suaves detrás; brilla en las baladas.',
    layers: [L('fmpiano', 0.9), L('ensemble', 0.28, { atk: 0.5, rel: 1.4, vel: 0.5 })],
    fx: { reverbType: 'plate', reverbMix: 0.3, delayDiv: '1/4d', delayFeedback: 0.22, delayMix: 0.12, pingPong: false, mid: -1, brightness: 3 } },
  // ── Pads y ambiente ──
  { id: 'ambient-pad', group: 'Pads y ambiente', name: 'Pad ambiente',
    desc: 'Colchón oscuro y envolvente con un coro lejano. Sostiene la armonía sin cortes.',
    layers: [L('warmpad', 0.9, { atk: 0.3, vel: 0.3 }), L('choir', 0.3, { atk: 1, rel: 1.3, vel: 0.3 })],
    fx: { reverbType: 'cathedral', reverbMix: 0.5, delayDiv: '1/4', delayFeedback: 0.45, delayMix: 0.22, pingPong: true, release: 1.6, filter: 0.85, low: -1 } },
  { id: 'bright-pad', group: 'Pads y ambiente', name: 'Pad brillante',
    desc: 'Sintetizador abierto con una octava arriba, para levantar el coro.',
    layers: [L('pad', 0.7, { vel: 0.3 }), L('warmpad', 0.5, { vel: 0.3 }), L('pad', 0.22, { oct: 1, atk: 0.6, vel: 0.3 })],
    fx: { reverbType: 'cathedral', reverbMix: 0.46, brightness: 3, low: -3, delayDiv: '1/8d', delayFeedback: 0.4, delayMix: 0.2, pingPong: true, release: 1.4 } },
  { id: 'choir-strings', group: 'Pads y ambiente', name: 'Coro y cuerdas',
    desc: 'Coro y cuerdas como una orquesta de fondo, con el chelo abajo.',
    layers: [L('choir', 0.8, { atk: 0.3, vel: 0.5 }), L('ensemble', 0.55, { atk: 0.4, vel: 0.6 }), L('strings', 0.3, { oct: -1, atk: 0.4, vel: 0.6 })],
    fx: { reverbType: 'church', reverbMix: 0.4, release: 1.3, low: 1, mid: -1 } },
  { id: 'strings-cello', group: 'Pads y ambiente', name: 'Cuerdas y chelo',
    desc: 'Sección de cuerdas con el chelo una octava abajo para sostener la armonía.',
    layers: [L('ensemble', 0.8, { atk: 0.15, pan: 0.15 }), L('strings', 0.55, { oct: -1, pan: -0.15 })],
    fx: { reverbType: 'hall', reverbMix: 0.34, low: 2, brightness: -1, release: 1.2 } },
  // ── Órganos ──
  { id: 'b3-gospel', group: 'Órganos', name: 'Órgano B3 gospel',
    desc: 'Órgano de barras con mordida: corto, percusivo y al frente.',
    layers: [L('b3', 1)],
    fx: { reverbType: 'room', reverbMix: 0.14, comp: 0.4, low: -1, mid: 2, brightness: 2, release: 0.7 } },
  { id: 'church-organ', group: 'Órganos', name: 'Órgano de iglesia',
    desc: 'Tubos grandes en una catedral; solemne para himnos.',
    layers: [L('organ', 1)],
    fx: { reverbType: 'cathedral', reverbMix: 0.4, low: 2, brightness: -1, release: 1.2 } },
  { id: 'organ-choir', group: 'Órganos', name: 'Órgano y coro',
    desc: 'Órgano con un coro que entra detrás, para cierres majestuosos.',
    layers: [L('organ', 0.8), L('choir', 0.45, { atk: 0.4, rel: 1.3, vel: 0.5 })],
    fx: { reverbType: 'church', reverbMix: 0.4, low: 1 } },
  // ── Otros ──
  { id: 'nylon', group: 'Otros', name: 'Guitarra nylon',
    desc: 'Guitarra de cuerdas de nylon, íntima y con ataque de uña.',
    layers: [L('nylon', 1)],
    fx: { reverbType: 'room', reverbMix: 0.2, low: -1, mid: 1, brightness: 1.5, comp: 0.2 } },
];
export const DEFAULT_SOUND_ID = 'grand-worship';

const clamp01 = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : d);

/** Capas válidas: 1..4, instrumentos conocidos, volumen 0..1. */
export function normalizeLayers(arr) {
  const out = [];
  for (const l of Array.isArray(arr) ? arr : []) {
    if (!l || !INST_IDS.has(l.inst)) continue;
    const o = { inst: l.inst, vol: clamp01(l.vol, 1), on: l.on !== false };
    const x = layerOpts(l);
    for (const k of Object.keys(LAYER_OPTS)) if (x[k] !== LAYER_OPTS[k][2]) o[k] = x[k];
    out.push(o);
    if (out.length >= MAX_LAYERS) break;
  }
  return out.length ? out : [L('piano', 1)];
}

/** Sonido propio guardado: { id, name, layers, fx, custom: true }. */
export function normalizeSound(o) {
  if (!o || typeof o !== 'object') return null;
  const name = String(o.name || '').trim().slice(0, 40);
  if (!name) return null;
  const id = /^u-[\w-]{1,40}$/.test(o.id) ? o.id : `u-${Date.now().toString(36)}`;
  return { id, name, group: 'Mis sonidos', custom: true, layers: normalizeLayers(o.layers), fx: { ...(o.fx || {}) } };
}

/** ¿Las capas y los efectos de ahora coinciden con los del sonido? (para marcar «modificado»). */
export function sameSound(layersA, fxA, sound, normalizeFx) {
  if (!sound) return false;
  const a = normalizeLayers(layersA), b = normalizeLayers(sound.layers);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].inst !== b[i].inst || a[i].on !== b[i].on || Math.abs(a[i].vol - b[i].vol) > 0.005) return false;
    const oa = layerOpts(a[i]), ob = layerOpts(b[i]);
    if (Object.keys(LAYER_OPTS).some(k => Math.abs(oa[k] - ob[k]) > 0.005)) return false;
  }
  const fa = normalizeFx(fxA), fb = normalizeFx(sound.fx);
  return Object.keys(fb).every(k => (typeof fb[k] === 'number' ? Math.abs(fa[k] - fb[k]) < 0.005 : fa[k] === fb[k]));
}

// ── Guardado ──────────────────────────────────────────────────────
const RIG_KEY = 'livepads.piano.rig';
const SOUNDS_KEY = 'livepads.piano.sounds';
const TRANSPOSE_KEY = 'livepads.piano.transpose';

function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }

/**
 * Estado del rig: { soundId, layers }. Sin rig guardado: quien ya usaba el
 * piano conserva su instrumento (una capa); quien empieza, «Piano de adoración».
 */
export function loadRig() {
  try {
    const raw = lsGet(RIG_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      return { soundId: typeof o.soundId === 'string' ? o.soundId : null, layers: normalizeLayers(o.layers) };
    }
  } catch (_) {}
  const old = lsGet('livepads.piano.instrument');
  if (old && INST_IDS.has(old)) {
    const match = SOUND_PRESETS.find(p => p.layers.length === 1 && p.layers[0].inst === old);
    return { soundId: match ? match.id : null, layers: [L(old, 1)], migrated: true };
  }
  const def = SOUND_PRESETS.find(p => p.id === DEFAULT_SOUND_ID);
  return { soundId: def.id, layers: normalizeLayers(def.layers), fresh: true };
}
export function saveRig(rig) {
  lsSet(RIG_KEY, JSON.stringify({ soundId: rig.soundId || null, layers: normalizeLayers(rig.layers) }));
}

export function loadCustomSounds() {
  try {
    const arr = JSON.parse(lsGet(SOUNDS_KEY) || '[]');
    return (Array.isArray(arr) ? arr : []).map(normalizeSound).filter(Boolean);
  } catch (_) { return []; }
}
export function saveCustomSounds(list) {
  lsSet(SOUNDS_KEY, JSON.stringify((list || []).map(normalizeSound).filter(Boolean)));
}

export function loadTranspose() {
  const n = parseInt(lsGet(TRANSPOSE_KEY), 10);
  return Number.isFinite(n) ? Math.max(-12, Math.min(12, n)) : 0;
}
export function saveTranspose(n) { lsSet(TRANSPOSE_KEY, String(Math.max(-12, Math.min(12, n | 0)))); }

/** Todos los sonidos (preajustes + propios) en el orden del selector. */
export function allSounds(custom = []) { return [...SOUND_PRESETS, ...custom]; }

/** <option>s agrupadas de los sonidos. */
export function soundOptionsHtml(custom = [], esc = (s) => s) {
  const groups = [];
  for (const s of allSounds(custom)) {
    let g = groups.find(x => x.name === s.group);
    if (!g) groups.push(g = { name: s.group, items: [] });
    g.items.push(s);
  }
  return groups.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(s => s.desc
    ? `<option value="${esc(s.id)}"><span class="pk-sopt"><b>${esc(s.name)}</b><small>${esc(s.desc)}</small></span></option>`
    : `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
}
