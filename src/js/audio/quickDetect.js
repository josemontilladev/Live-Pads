// BPM y tono de una grabación, rápido: se analiza un trozo del centro (60 s para el
// tempo, 120 s para el tono) en mono. Lo usan la subida por lotes de multitracks y
// la canción nueva cuando su pista original llega de YouTube.

import { normKey } from '../stems/batchCore.js';

export async function decodeAudio(bytes) {
  const ctx = new OfflineAudioContext(2, 1, 44100);
  return ctx.decodeAudioData(bytes.slice ? bytes.slice(0) : bytes);
}

/** Un trozo (del centro) de un AudioBuffer, en mono: basta para BPM y tono y es mucho más rápido. */
export function excerpt(buf, secs) {
  const len = Math.min(buf.length, Math.round(secs * buf.sampleRate));
  const from = Math.max(0, Math.floor((buf.length - len) / 2));
  const out = new AudioBuffer({ length: len, sampleRate: buf.sampleRate, numberOfChannels: 1 });
  const o = out.getChannelData(0);
  const n = buf.numberOfChannels;
  for (let c = 0; c < n; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) o[i] += d[from + i] / n; }
  return out;
}

export async function detectBpm(buf) {
  const { detectTempoMeter } = await import('../stems/bpmDetector.js');
  const r = detectTempoMeter(excerpt(buf, 60));
  return r && r.bpmFloat > 0 ? r.bpmFloat : null;
}

export async function detectKey(buf) {
  const { analyzeChords, keyName, CHORD_SR } = await import('../chords/chordEngine.js');
  const ex = excerpt(buf, 120);
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(ex.duration * CHORD_SR)), CHORD_SR);
  const src = off.createBufferSource(); src.buffer = ex; src.connect(off.destination); src.start();
  const mono = await off.startRendering();
  return normKey(keyName(analyzeChords(new Float32Array(mono.getChannelData(0))))) || null;
}
