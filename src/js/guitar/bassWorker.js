// Hilo aparte de Guitarra y bajo: escucha la pista de bajo separada y la divide en notas
// (mismo detector de tono que el Estudio de voces, ajustado al registro del bajo).
import { trackPitch, segmentNotes } from '../voices/harmonyCore.js';

self.onmessage = (e) => {
  const { mono, sr } = e.data || {};
  try {
    const tr = trackPitch(mono, sr, { fmin: 35, fmax: 420, onProgress: (p) => self.postMessage({ type: 'progress', p }) });
    // Sin el ligado de la voz (rms): en el bajo cada nota empieza donde se pulsa la cuerda.
    const notes = segmentNotes({ hop: tr.hop, f0: tr.f0, conf: tr.conf }, { minDur: 0.06 });
    self.postMessage({ type: 'done', notes });
  } catch (err) {
    self.postMessage({ type: 'error', error: String((err && err.message) || err) });
  }
};
