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

const L = (inst, vol = 1) => ({ inst, vol, on: true });

// Preajustes. `fx` solo lleva lo que cambia respecto a DEFAULT_FX (pianoFx.js).
export const SOUND_PRESETS = [
  { id: 'grand-worship', group: 'Piano', name: 'Piano de adoración', layers: [L('piano', 0.9), L('warmpad', 0.32)],
    fx: { reverbType: 'church', reverbMix: 0.32, delayDiv: '1/8d', delayFeedback: 0.26, delayMix: 0.1, pingPong: true } },
  { id: 'grand-intimate', group: 'Piano', name: 'Piano íntimo', layers: [L('piano', 1)],
    fx: { reverbType: 'hall', reverbMix: 0.22, low: 1, brightness: -1 } },
  { id: 'grand-strings', group: 'Piano', name: 'Piano y cuerdas', layers: [L('piano', 0.9), L('ensemble', 0.42)],
    fx: { reverbType: 'hall', reverbMix: 0.3 } },
  { id: 'grand-band', group: 'Piano', name: 'Piano con banda', layers: [L('piano', 1)],
    fx: { reverbType: 'room', reverbMix: 0.14, brightness: 4, mid: 2, low: -2, comp: 0.45 } },
  { id: 'rhodes-pad', group: 'Eléctricos', name: 'Rhodes y pad', layers: [L('rhodes', 0.9), L('warmpad', 0.38)],
    fx: { reverbType: 'hall', reverbMix: 0.3, delayDiv: '1/8d', delayFeedback: 0.3, delayMix: 0.14, pingPong: true } },
  { id: 'rhodes-soft', group: 'Eléctricos', name: 'Rhodes suave', layers: [L('rhodes', 1)],
    fx: { reverbType: 'plate', reverbMix: 0.26, filter: 0.78, delayDiv: '1/4', delayFeedback: 0.22, delayMix: 0.1, pingPong: true } },
  { id: 'ep-ballad', group: 'Eléctricos', name: 'Eléctrico de balada', layers: [L('fmpiano', 0.9), L('ensemble', 0.3)],
    fx: { reverbType: 'plate', reverbMix: 0.3, delayDiv: '1/4d', delayFeedback: 0.22, delayMix: 0.12, pingPong: false } },
  { id: 'ambient-pad', group: 'Pads y ambiente', name: 'Pad ambiente', layers: [L('warmpad', 0.9), L('choir', 0.32)],
    fx: { reverbType: 'cathedral', reverbMix: 0.5, delayDiv: '1/4', delayFeedback: 0.45, delayMix: 0.22, pingPong: true, release: 1.6 } },
  { id: 'bright-pad', group: 'Pads y ambiente', name: 'Pad brillante', layers: [L('pad', 0.7), L('warmpad', 0.6)],
    fx: { reverbType: 'cathedral', reverbMix: 0.48, brightness: 3, delayDiv: '1/8d', delayFeedback: 0.4, delayMix: 0.2, pingPong: true, release: 1.4 } },
  { id: 'choir-strings', group: 'Pads y ambiente', name: 'Coro y cuerdas', layers: [L('choir', 0.8), L('ensemble', 0.6)],
    fx: { reverbType: 'church', reverbMix: 0.4, release: 1.3 } },
  { id: 'strings-cello', group: 'Pads y ambiente', name: 'Cuerdas y chelo', layers: [L('ensemble', 0.8), L('strings', 0.5)],
    fx: { reverbType: 'hall', reverbMix: 0.34 } },
  { id: 'b3-gospel', group: 'Órganos', name: 'Órgano B3 gospel', layers: [L('b3', 1)],
    fx: { reverbType: 'room', reverbMix: 0.14, comp: 0.3 } },
  { id: 'church-organ', group: 'Órganos', name: 'Órgano de iglesia', layers: [L('organ', 1)],
    fx: { reverbType: 'cathedral', reverbMix: 0.4 } },
  { id: 'organ-choir', group: 'Órganos', name: 'Órgano y coro', layers: [L('organ', 0.8), L('choir', 0.45)],
    fx: { reverbType: 'church', reverbMix: 0.4 } },
  { id: 'nylon', group: 'Otros', name: 'Guitarra nylon', layers: [L('nylon', 1)],
    fx: { reverbType: 'room', reverbMix: 0.2 } },
];
export const DEFAULT_SOUND_ID = 'grand-worship';

const clamp01 = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : d);

/** Capas válidas: 1..4, instrumentos conocidos, volumen 0..1. */
export function normalizeLayers(arr) {
  const out = [];
  for (const l of Array.isArray(arr) ? arr : []) {
    if (!l || !INST_IDS.has(l.inst)) continue;
    out.push({ inst: l.inst, vol: clamp01(l.vol, 1), on: l.on !== false });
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
  return groups.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
}
