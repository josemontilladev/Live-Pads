// Efectos del piano: delay (sincronizado al tempo, con ping-pong) + reverb por
// convolución con 5 salas sintéticas + brillo. La misma cadena sirve en vivo y
// en el render offline de Stems, así que lo grabado suena como lo que se tocó.
//
//   entrada ─► filtro ─► EQ (graves/medios/agudos) ─► compresor ─┐
//   ┌──────────────────────────────────────────────────────────────┘
//   ├─────────────── seco ─────────────┬─► salida
//   ├─► delay (ida y vuelta) ─► mezcla ┤
//   └──────┬───────────────────────────┘
//          └─► (seco + delay) ─► reverb ─► mezcla ─► salida

export const REVERB_TYPES = [
  { id: 'room',      name: 'Habitación', sec: 0.9, pre: 0.004, damp: 5200, early: 0.5 },
  { id: 'hall',      name: 'Sala',       sec: 2.3, pre: 0.018, damp: 6500, early: 0.35 },
  { id: 'church',    name: 'Iglesia',    sec: 3.6, pre: 0.03,  damp: 4800, early: 0.3 },
  { id: 'cathedral', name: 'Catedral',   sec: 6.5, pre: 0.045, damp: 3800, early: 0.22 },
  { id: 'plate',     name: 'Placa',      sec: 2.0, pre: 0,     damp: 11000, early: 0 },
];

// Divisiones del delay en negras (1 = una negra a tempo).
export const DELAY_DIVS = [
  { id: 'off',  name: 'Apagado',            beats: 0 },
  { id: '1/4',  name: 'Negra (1/4)',        beats: 1 },
  { id: '1/8d', name: 'Corchea con puntillo', beats: 0.75 },
  { id: '1/8',  name: 'Corchea (1/8)',      beats: 0.5 },
  { id: '1/4d', name: 'Negra con puntillo', beats: 1.5 },
  { id: '1/16', name: 'Semicorchea (1/16)', beats: 0.25 },
];

export const DEFAULT_FX = {
  reverbType: 'hall', reverbMix: 0.28,
  delayDiv: 'off', delayFeedback: 0.32, delayMix: 0.18, pingPong: true,
  brightness: 0,            // «Agudos»: dB de la repisa de agudos (-12..+12)
  low: 0,                   // «Graves»: dB de la repisa de graves (-12..+12)
  mid: 0,                   // «Medios»: dB del pico de medios (-12..+12)
  filter: 1,                // «Filtro»: pasa-bajos 0 (oscuro, 300 Hz) .. 1 (abierto)
  comp: 0,                  // «Compresor»: 0 (apagado) .. 1
  release: 1,               // «Release»: multiplica la cola al soltar (0,25..3)
};

/** Frecuencia del pasa-bajos del «Filtro» (0..1 → 300 Hz..20 kHz). */
export function filterHz(t) { return 300 * Math.pow(20000 / 300, Math.max(0, Math.min(1, t))); }

const STORE_KEY = 'livepads.piano.fx';

export function normalizeFx(o) {
  const fx = { ...DEFAULT_FX, ...(o || {}) };
  if (!REVERB_TYPES.some(r => r.id === fx.reverbType)) fx.reverbType = DEFAULT_FX.reverbType;
  if (!DELAY_DIVS.some(d => d.id === fx.delayDiv)) fx.delayDiv = 'off';
  const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
  fx.reverbMix = clamp(fx.reverbMix, 0, 1, DEFAULT_FX.reverbMix);
  fx.delayFeedback = clamp(fx.delayFeedback, 0, 0.85, DEFAULT_FX.delayFeedback);
  fx.delayMix = clamp(fx.delayMix, 0, 1, DEFAULT_FX.delayMix);
  fx.brightness = clamp(fx.brightness, -12, 12, 0);
  fx.low = clamp(fx.low, -12, 12, 0);
  fx.mid = clamp(fx.mid, -12, 12, 0);
  fx.filter = clamp(fx.filter, 0, 1, 1);
  fx.comp = clamp(fx.comp, 0, 1, 0);
  fx.release = clamp(fx.release, 0.25, 3, 1);
  fx.pingPong = !!fx.pingPong;
  return fx;
}

export function loadFx() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return normalizeFx(JSON.parse(raw));
    // Migración del antiguo botón «Reverb» (más profundidad).
    if (localStorage.getItem('piano-reverb-deep') === '1') return normalizeFx({ reverbType: 'church', reverbMix: 0.5 });
  } catch (_) {}
  return normalizeFx();
}
export function saveFx(fx) { try { localStorage.setItem(STORE_KEY, JSON.stringify(normalizeFx(fx))); } catch (_) {} }

/** Segundos de un delay a `bpm` (null si está apagado). Se limita a 2,5 s. */
export function delaySeconds(div, bpm) {
  const d = DELAY_DIVS.find(x => x.id === div);
  if (!d || !d.beats) return null;
  const b = Math.max(30, Math.min(300, Number(bpm) || 120));
  return Math.min(2.5, d.beats * 60 / b);
}

/** Cola máxima (s) que deja la cadena, para el render offline. */
export function fxTail(fx, bpm) {
  const r = REVERB_TYPES.find(t => t.id === fx.reverbType) || REVERB_TYPES[1];
  const d = delaySeconds(fx.delayDiv, bpm);
  const delayTail = d ? d * Math.ceil(Math.log(0.001) / Math.log(Math.max(0.05, fx.delayFeedback))) : 0;
  return Math.min(14, r.sec + r.pre + Math.min(8, delayTail));
}

// ── Impulsos ──────────────────────────────────────────────────────
const irCache = new Map();   // `${type}@${rate}` → AudioBuffer

// Ruido estéreo decorrelacionado con caída a -60 dB en `sec`, filtrado cada vez
// más oscuro con el tiempo (absorción del aire/paredes) y algunas reflexiones
// tempranas para las salas «reales». Determinista (semilla fija): mismo sonido
// en vivo y en el render.
export function makeImpulse(ctx, typeId) {
  const rate = ctx.sampleRate;
  const key = `${typeId}@${rate}`;
  if (irCache.has(key)) return irCache.get(key);
  const t = REVERB_TYPES.find(r => r.id === typeId) || REVERB_TYPES[1];
  const pre = Math.round(t.pre * rate);
  const len = pre + Math.round(t.sec * rate);
  const ir = ctx.createBuffer(2, len, rate);
  let seed = 0x9e3779b9 ^ len;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296) * 2 - 1; };
  const k60 = Math.log(1000) / (t.sec * rate);     // amplitud: e^(-k·n) → -60 dB al final
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len - pre; i++) {
      const frac = i / (len - pre);
      // Pasa-bajos de un polo cuyo corte baja de `damp` a ~damp/6.
      const fc = t.damp * (1 - 0.83 * frac);
      const a = Math.exp(-2 * Math.PI * fc / rate);
      lp = (1 - a) * rnd() + a * lp;
      // Ataque suave de 8 ms para que la cola no «chasquee».
      const att = Math.min(1, i / (rate * 0.008));
      d[pre + i] = lp * Math.exp(-k60 * i) * att * 1.6;
    }
    if (t.early > 0) {
      // 8 reflexiones tempranas, distintas por canal.
      for (let r = 0; r < 8; r++) {
        const at = pre + Math.round((0.004 + Math.abs(rnd()) * 0.06) * rate);
        if (at < len) d[at] += (rnd() > 0 ? 1 : -1) * t.early * (1 - r / 10);
      }
    }
  }
  // Normaliza la energía para que todas las salas suenen parejas al mismo «Mezcla».
  let e = 0;
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) e += d[i] * d[i]; }
  const g = 1 / Math.sqrt(Math.max(1e-9, e / 2)) * 0.9;
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= g; }
  irCache.set(key, ir);
  return ir;
}

// ── Cadena ────────────────────────────────────────────────────────
/**
 * Monta la cadena entre `input` y `destination`. Devuelve { update(fx, bpm) }
 * para cambiar los ajustes en caliente (con rampas cortas, sin clics).
 */
export function buildFxChain(ctx, input, destination, fxIn, bpm) {
  let fx = normalizeFx(fxIn);
  // Inserción (antes de delay y reverb): filtro → graves → medios → agudos → compresor.
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 200;
  const md = ctx.createBiquadFilter(); md.type = 'peaking'; md.frequency.value = 1000; md.Q.value = 0.8;
  const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3200;
  const comp = ctx.createDynamicsCompressor();
  comp.knee.value = 12; comp.attack.value = 0.005; comp.release.value = 0.2;
  const makeup = ctx.createGain();
  // El compresor de Web Audio retrasa la señal ~6 ms (mira por delante): con la
  // perilla en «No» se salta del todo para que la tecla suene al instante.
  const byp = ctx.createGain(), compOut = ctx.createGain();
  const pre = ctx.createGain();                        // señal ya ecualizada
  input.connect(lp); lp.connect(lo); lo.connect(md); md.connect(hi);
  hi.connect(byp); byp.connect(pre);
  hi.connect(comp); comp.connect(makeup); makeup.connect(compOut); compOut.connect(pre);
  const nyq = ctx.sampleRate / 2 - 100;

  const out = ctx.createGain();
  out.connect(destination);

  const dry = ctx.createGain(); dry.gain.value = 1;
  pre.connect(dry); dry.connect(out);

  // Delay estéreo con ida y vuelta. Pasa-bajos en la realimentación (repeticiones
  // cada vez más oscuras, como un delay analógico).
  //   ping-pong: tono → L ─► R ─► (realim.) ─► tono      L al canal izq., R al der.
  //   normal:    tono → L ─► (realim.) ─► tono           L a los dos canales
  const dSend = ctx.createGain();
  const dl = ctx.createDelay(3), dr = ctx.createDelay(3);
  const lToR = ctx.createGain(), lMono = ctx.createGain();
  const fbPing = ctx.createGain(), fbMono = ctx.createGain();
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4200;
  const merge = ctx.createChannelMerger(2);
  const dWet = ctx.createGain();
  pre.connect(dSend);
  dSend.connect(tone); tone.connect(dl);
  dl.connect(merge, 0, 0);
  dl.connect(lMono); lMono.connect(merge, 0, 1);
  dl.connect(lToR); lToR.connect(dr); dr.connect(merge, 0, 1);
  dr.connect(fbPing); fbPing.connect(tone);
  dl.connect(fbMono); fbMono.connect(tone);
  merge.connect(dWet); dWet.connect(out);

  // Reverb (recibe seco + delay).
  const conv = ctx.createConvolver();
  const rWet = ctx.createGain();
  pre.connect(conv); dWet.connect(conv);
  conv.connect(rWet); rWet.connect(out);

  const now = () => ctx.currentTime;
  const ramp = (p, v) => { try { p.setTargetAtTime(v, now(), 0.02); } catch (_) { p.value = v; } };
  let lastType = null;
  const apply = (initial) => {
    const set = initial ? ((p, v) => { p.value = v; }) : ramp;
    // Reasignar el buffer reinicia el convolver (corta la cola): solo si cambió la sala.
    if (fx.reverbType !== lastType) { conv.buffer = makeImpulse(ctx, fx.reverbType); lastType = fx.reverbType; }
    // La reverb se mezcla con ley de potencia: 50 % ya se oye muy «mojado».
    set(rWet.gain, Math.pow(fx.reverbMix, 1.4) * 1.1);
    set(dry.gain, 1 - fx.reverbMix * 0.35);
    set(lp.frequency, Math.min(nyq, filterHz(fx.filter)));
    set(lo.gain, fx.low);
    set(md.gain, fx.mid);
    set(hi.gain, fx.brightness);
    // Compresor: 0 = transparente; 1 = umbral -36 dB, 6:1, +10 dB de compensación.
    set(comp.threshold, -36 * fx.comp);
    set(comp.ratio, 1 + 5 * fx.comp);
    set(makeup.gain, Math.pow(10, (10 * fx.comp) / 20));
    const useComp = fx.comp > 0.005;
    set(byp.gain, useComp ? 0 : 1);
    set(compOut.gain, useComp ? 1 : 0);
    const sec = delaySeconds(fx.delayDiv, bpm);
    const on = sec != null;
    set(dSend.gain, on ? 1 : 0);
    set(dWet.gain, on ? fx.delayMix * 1.2 : 0);
    const pp = fx.pingPong;
    set(lToR.gain, pp ? 1 : 0);
    set(lMono.gain, pp ? 0 : 1);
    if (on) {
      set(dl.delayTime, sec); set(dr.delayTime, sec);
      set(fbPing.gain, pp ? fx.delayFeedback : 0);
      set(fbMono.gain, pp ? 0 : fx.delayFeedback);
    } else { set(fbPing.gain, 0); set(fbMono.gain, 0); }
  };
  apply(true);
  return {
    update(next, nextBpm) {
      fx = normalizeFx(next);
      if (nextBpm) bpm = nextBpm;
      apply(false);
    },
    get fx() { return fx; },
  };
}
