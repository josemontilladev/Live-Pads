// ─────────────────────────────────────────────────────────────────────────
// Sonido de «Aprender»: toca las descripciones de audio de los ejercicios y de los cursos
// interactivos (listas de eventos { inst, note | drum, t, dur?, vel? } y { inst: 'noise', hz, t, dur }).
// Piano, guitarra y bajo con la muestra más cercana (cada 2-3 semitonos) movida de tono, como
// en GI App; batería con sus golpes. Sale por la salida de audio elegida en Ajustes.
// También: el micrófono para los ejercicios de cantar (cuadros de 2048 muestras).
// ─────────────────────────────────────────────────────────────────────────

import { getSavedOutput } from '../audio/audioOutput.js';

const BASE = new URL('../../assets/learn/', import.meta.url);
const BANKS = {
  piano: { A1: 33, C2: 36, Ds2: 39, Fs2: 42, A2: 45, C3: 48, Ds3: 51, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69, C5: 72, Ds5: 75, Fs5: 78, A5: 81, C6: 84 },
  guitar: { E2: 40, G2: 43, A2: 45, C3: 48, E3: 52, G3: 55, A3: 57, C4: 60, E4: 64, G4: 67, A4: 69, C5: 72, D5: 74 },
  bass: { As1: 34, Cs2: 37, E2: 40, G2: 43, As2: 46, Cs3: 49, E3: 52, G3: 55, As3: 58 },
};
const DRUMS = ['kick', 'snare', 'hihat', 'stick', 'click', 'clickAccent'];
const DEF_DUR = { piano: 1.6, guitar: 1.8, bass: 1.2 };

let ctx = null, out = null;
const buffers = {};          // 'piano:C4' → AudioBuffer
const loading = {};
let live = [];               // nodos que suenan (para parar)

export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination);
    try { const o = getSavedOutput(); if (o && o.id && ctx.setSinkId) ctx.setSinkId(o.id).catch(() => {}); } catch (_) {}
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

async function load(key, url) {
  if (buffers[key]) return buffers[key];
  if (!loading[key]) loading[key] = fetch(url).then((r) => r.arrayBuffer()).then((a) => audioCtx().decodeAudioData(a)).then((b) => (buffers[key] = b)).catch(() => null);
  return loading[key];
}
/** Carga las muestras de un instrumento (o la batería). */
export function preload(inst) {
  if (inst === 'drum') return Promise.all(DRUMS.map((d) => load('drum:' + d, new URL(`drums/${d}.wav`, BASE))));
  const bank = BANKS[inst];
  if (!bank) return Promise.resolve();
  return Promise.all(Object.keys(bank).map((n) => load(`${inst}:${n}`, new URL(`${inst}/${n}.wav`, BASE))));
}

function nearest(inst, midi) {
  let best = null, bd = 1e9;
  for (const [n, m] of Object.entries(BANKS[inst] || BANKS.piano)) { const d = Math.abs(m - midi); if (d < bd) { bd = d; best = [n, m]; } }
  return best;
}
function noteNode(inst, midi, when, dur, vel) {
  const c = audioCtx();
  const bank = BANKS[inst] ? inst : 'piano';
  const [n, m] = nearest(bank, midi);
  const buf = buffers[`${bank}:${n}`];
  const g = c.createGain();
  const v = Math.max(0, Math.min(1, vel == null ? 0.8 : vel));
  const d = dur || DEF_DUR[bank] || 1.5;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(v, when + 0.005);
  g.gain.setValueAtTime(v, when + Math.max(0.01, d - 0.08));
  g.gain.linearRampToValueAtTime(0, when + d);
  g.connect(out);
  if (buf) {
    const s = c.createBufferSource();
    s.buffer = buf; s.playbackRate.value = Math.pow(2, (midi - m) / 12);
    s.connect(g); s.start(when); s.stop(when + d + 0.02);
    return [s, g];
  }
  // Sin muestras todavía: un tono suave (como el respaldo de GI App).
  const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
  o.connect(g); o.start(when); o.stop(when + d + 0.02);
  return [o, g];
}
function drumNode(name, when, vel) {
  const c = audioCtx();
  const buf = buffers['drum:' + name];
  if (!buf) return [];
  const s = c.createBufferSource(); s.buffer = buf;
  const g = c.createGain(); g.gain.value = vel == null ? 0.9 : vel;
  s.connect(g); g.connect(out); s.start(when);
  return [s, g];
}
function noiseNode(hz, when, dur, q) {
  const c = audioCtx();
  const len = Math.ceil(c.sampleRate * dur);
  const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q || 4.3;   // ~1/3 de octava
  const g = c.createGain();
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.9, when + 0.05);
  g.gain.setValueAtTime(0.9, when + dur - 0.08); g.gain.linearRampToValueAtTime(0, when + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(when); s.stop(when + dur + 0.02);
  return [s, g];
}

/**
 * Toca una lista de eventos. → { start (tiempo del contexto en que empieza), end, stop() }.
 * Antes carga lo que haga falta (la primera vez tarda un instante).
 */
export async function playEvents(events, { delay = 0.06 } = {}) {
  stopAll();
  // Acepta la lista sola o el Audio de los ejercicios { duration, events }: lo que pasa de duration se corta (como en GI App).
  const cut = events && !Array.isArray(events) && Number.isFinite(events.duration) ? events.duration : Infinity;
  const list = (Array.isArray(events) ? events : (events && events.events) || []).filter((e) => !(Number(e.t) >= cut));
  const need = new Set(list.map((e) => (e.inst === 'drum' ? 'drum' : e.inst === 'noise' ? null : e.inst || 'piano')).filter(Boolean));
  await Promise.all([...need].map(preload));
  const c = audioCtx();
  const t0 = c.currentTime + delay;
  let end = t0;
  const nodes = [];
  for (const e of list) {
    const when = t0 + (Number(e.t) || 0);
    if (e.inst === 'drum') nodes.push(...drumNode(e.drum, when, e.vel));
    else if (e.inst === 'noise') { const d = Math.min(e.dur || 2, cut - (Number(e.t) || 0)); nodes.push(...noiseNode(e.hz, when, d, e.q)); end = Math.max(end, when + d); continue; }
    else nodes.push(...noteNode(e.inst || 'piano', e.note, when, Math.min(e.dur || DEF_DUR[e.inst] || 1.5, cut - (Number(e.t) || 0)), e.vel));
    end = Math.max(end, when + (e.dur || (e.inst === 'drum' ? 0.3 : DEF_DUR[e.inst] || 1.5)));
  }
  live = nodes;
  return { start: t0, end, stop: stopAll };
}
/** Una nota suelta (teclado o mástil al tocarlos). */
export async function playNote(inst, midi, dur) {
  await preload(inst);
  const c = audioCtx();
  noteNode(inst, midi, c.currentTime + 0.005, dur || 1.2, 0.85);
}
export function stopAll() {
  const c = ctx;
  for (const n of live) { try { if (n.stop) n.stop(); else if (n.gain && c) { n.gain.cancelScheduledValues(c.currentTime); n.gain.setTargetAtTime(0, c.currentTime, 0.02); } } catch (_) {} }
  live = [];
}
export const now = () => (ctx ? ctx.currentTime : 0);

/** Sonido de acierto / fallo (sintetizado, corto). */
export function feedback(ok) {
  const c = audioCtx(), t = c.currentTime + 0.01;
  const notes = ok ? [76, 83] : [52, 49];
  notes.forEach((m, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = ok ? 'sine' : 'triangle'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
    const w = t + i * 0.09;
    g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(0.18, w + 0.01); g.gain.exponentialRampToValueAtTime(0.001, w + 0.28);
    o.connect(g); g.connect(out); o.start(w); o.stop(w + 0.3);
  });
}

// ── Micrófono (ejercicios de cantar) ─────────────────────────────────────
/** Abre el micrófono y llama onFrame(Float32Array de 2048, sampleRate) ~20 veces por segundo. → stop() */
export async function openMic(onFrame) {
  const c = audioCtx();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const src = c.createMediaStreamSource(stream);
  const an = c.createAnalyser(); an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(2048);
  let on = true;
  const tick = () => { if (!on) return; an.getFloatTimeDomainData(buf); try { onFrame(buf, c.sampleRate); } catch (_) {} setTimeout(tick, 46); };
  tick();
  return () => { on = false; try { src.disconnect(); } catch (_) {} stream.getTracks().forEach((t) => t.stop()); };
}

// Para las pruebas: nivel (RMS) de lo que suena ahora en «Aprender».
let probe = null;
export function _learnLevel() {
  const c = audioCtx();
  if (!probe) { probe = c.createAnalyser(); probe.fftSize = 2048; out.connect(probe); }
  const b = new Float32Array(2048); probe.getFloatTimeDomainData(b);
  let e = 0; for (const v of b) e += v * v;
  return Math.sqrt(e / b.length);
}
