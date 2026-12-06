// Track Player — sequencer / original track playback.
//
// Owns the <audio> element lifecycle plus the bottom-bar transport controls
// (#tp-play-btn, #tp-stop-btn, #tp-loop-btn, #tp-progress, #tp-vol, ...).
// Designed for live offline use: hard releases the audio element between
// loads so the OS audio decoder doesn't get exhausted across long sessions.
//
// State is module-private; the rest of the app interacts via the exported
// helpers (isTrackLoaded, isTrackPlaying) and the deps callbacks supplied
// once at boot by initTrackPlayer().

import { q } from '../utils/dom.js';
import { audioLatencyHint, registerAudioContext } from './dropoutMonitor.js';
import { panShort } from '../utils/format.js';
import { syncPanSlider } from '../utils/sliders.js';
import { PitchAudio, preloadAudio } from './pitchAudio.js';
import { createTruePan } from './truePan.js';
import { forceStereoOutput } from './stereoOut.js';
import { confirmDialogAsync } from '../ui/dialog.js';
import { isKeyLinked, setKeyLinked, reconcileLinkedPitch } from '../utils/keyLink.js';
import { bufferLoudness, gainFor, normalizeOn, autoMasterOn, bufferMaster } from './loudness.js';
import { mainBusInput } from './mainBus.js';
import { splitActive, splitLeft } from './splitOut.js';
import { registerInEarSource } from './inEarMix.js';

// Sin pista cargada la barra se compacta (sin progreso ni tiempos, ver
// _pads-clean.css) y el título indica cómo cargar una.
const EMPTY_TITLE = 'Sin pista · toca una canción de la lista para cargarla y pulsa Play';
function setHasTrack(on) {
  q('#track-player-bar')?.classList.toggle('has-track', on);
}

let audio = null;            // PitchAudio (API tipo HTMLAudioElement + pitchSemitones)
let currentType = null;
let currentSong = null;

// Web Audio graph: PitchAudio → makeupNode → limiterNode → pannerNode → destino.
// audioCtx es singleton; los nodos se reconstruyen por carga.
let audioCtx = null;
let pannerNode = null;
let makeupNode = null;       // ganancia de compensación (nivela la Pista con pads/batería)
let trackLimiter = null;     // limitador de seguridad para que el makeup no sature
let normNode = null;         // volumen igualado entre canciones (audio/loudness.js)
let trackMasterGain = null;
let leftGain = null;     // volumen del canal izquierdo (guía grabada de la secuencia)  // ganancia MAESTRA de la Pista (la controla el fader/mute "Maestro")
let trackMasterVol = 1;      // 0..1 — recordada para re-aplicarla al recrear el grafo por carga
let currentPitch = 0;        // semitonos aplicados al audio cargado
let liveOffset = 0;          // modulación en vivo («subir tono en el último coro»): NO se guarda en la canción

// El control "Maestro" del mixer afecta también a la Pista (que vive en su propio
// AudioContext). Lo aplica al nodo de ganancia maestra de la Pista, y recuerda el
// valor para los grafos que se recrean por carga. v en 0..1 (0 = mute).
export function setTrackMasterVolume(v) {
  trackMasterVol = Math.max(0, Math.min(1, isFinite(v) ? v : 1));
  if (trackMasterGain && audioCtx) {
    try { trackMasterGain.gain.setTargetAtTime(trackMasterVol, audioCtx.currentTime, 0.02); } catch (e) { trackMasterGain.gain.value = trackMasterVol; }
  }
}

// La Pista vive en su propio AudioContext (sin el master/limiter del SynthEngine),
// así que sale "en crudo" mientras pads/batería/click pasan por un limiter
// maximizador y suenan mucho más fuerte. Esta ganancia de compensación sube la
// Pista a un nivel comparable; el trackLimiter de abajo evita que sature.
const TRACK_MAKEUP = 1.9;    // ≈ +5.6 dB

// Loop/repeat is a persistent transport mode, not per-track. Held here so the
// button works whether or not a track is loaded, and every freshly loaded
// track inherits it.
let loopEnabled = false;

// True while the user is actively dragging the progress scrubber. Two reasons
// it matters: (1) ontimeupdate must NOT write progress.value while dragging or
// the thumb fights the user's finger; (2) we defer the real seek to drag-release
// so PitchAudio rebuilds its SoundTouch pipeline ONCE instead of ~once per pixel
// (rapid teardown/rebuild of ScriptProcessorNodes was breaking playback).
let isScrubbing = false;

// Injected at boot. Keeps the module decoupled from app.js's globals.
//   syncSlider(el)           : visual update for our sliders
//   onAudioPathAssigned(song, type, newPath)
//                            : called when the user picked a fresh file for
//                              a song that had no audio yet; host should
//                              persist the path and re-render any lists
let deps = {
  syncSlider: () => {},
  onAudioPathAssigned: () => {},
  // Decisión de "qué hace el botón Play" — la define app.js (play según la
  // fuente seleccionada). Fallback: toggle directo de la pista cargada.
  onPlayPauseButton: () => { toggleTrackAudio(); },
  // Notifica a app.js cada cambio de estado play/pause/fin de la pista, para
  // reflejar controles dependientes (botón "solo secuencia").
  onPlayState: () => {},
};

export function initTrackPlayer(d) {
  deps = { ...deps, ...d };
}

export const isTrackLoaded  = () => !!(audio && audio.src);
export const isTrackPlaying = () => !!(audio && !audio.paused);
export const getCurrentSong = () => currentSong;
export const getTrackAudio  = () => audio;        // PitchAudio (su .buffer es el AudioBuffer ya decodificado)
export const getCurrentType = () => currentType;
export const getTrackPitch  = () => currentPitch + liveOffset;   // incluye la modulación en vivo (live/modulation.js)

// Ajusta el tono del audio cargado en semitonos (sin alterar el tempo).
// Se acota a ±12 semitonos. Persiste por canción vía deps.persistSong (si existe).
// Transporte automático por el tono del SERVICIO: la grabación está en el tono
// de la librería; si ese día se toca en otro (p. ej. G → F), el audio se mueve
// solo esos semitonos. Lo que se guarda en la canción es únicamente el ajuste
// manual (▼ ▲), para no acumularlo ni llevarlo a otros servicios.
function keyShiftFor(song) {
  try { return Math.round(Number(deps.getKeyShift ? deps.getKeyShift(song) : 0) || 0); } catch (_) { return 0; }
}
/**
 * Modulación en vivo: suma d semitonos al audio (y el pad lo sigue) SIN guardarlo en la canción.
 * La usa live/modulation.js al llegar al punto marcado; se vuelve a 0 al cargar otra pista.
 */
export function setLiveKeyOffset(d) {
  const v = Math.max(-5, Math.min(5, Math.round(Number(d) || 0)));
  if (v === liveOffset) return;
  liveOffset = v;
  if (audio) { try { audio.pitchSemitones = Math.max(-12, Math.min(12, currentPitch + v)); } catch (_) {} }
  if (typeof deps.onPitchChange === 'function') { try { deps.onPitchChange(currentPitch + v, currentSong); } catch (_) {} }
}
export const getLiveKeyOffset = () => liveOffset;

export function setTrackPitch(n) {
  const v = Math.max(-12, Math.min(12, Math.round(Number(n) || 0)));
  currentPitch = v;
  if (audio) { try { audio.pitchSemitones = v; } catch (_) {} }
  if (currentSong) {
    if (!currentSong.audio) currentSong.audio = {};
    currentSong.audio.pitch = v - keyShiftFor(currentSong);
    if (typeof deps.persistSong === 'function') {
      try { deps.persistSong(currentSong); } catch (_) {}
    }
  }
  paintPitchUI();
  // Notifica a app.js para que actualice el pad de notas activo/preparado.
  if (typeof deps.onPitchChange === 'function') {
    try { deps.onPitchChange(v, currentSong); } catch (_) {}
  }
}

/** Vuelve a aplicar el transporte del servicio a la pista cargada (el tono del
 *  servicio o el de la librería cambió). Conserva el ajuste manual. */
export function reapplyKeyShift(song) {
  if (!audio || !currentSong) return;
  if (song && currentSong !== song && !((song.cloudId && song.cloudId === currentSong.cloudId) || String(song.id) === String(currentSong.id))) return;
  const manual = Number((currentSong.audio && currentSong.audio.pitch) || 0) || 0;
  currentPitch = Math.max(-12, Math.min(12, keyShiftFor(currentSong) + manual));
  try { audio.pitchSemitones = currentPitch; } catch (_) {}
  paintPitchUI();
  if (typeof deps.onPitchChange === 'function') { try { deps.onPitchChange(currentPitch, currentSong); } catch (_) {} }
}

// El contador marca cuánto se movió la canción DESDE QUE SE ABRIÓ: al abrirla
// siempre está en 0 (suena en el tono de su tarjeta / del servicio). Lo que se
// mueve con el tono ligado pasa a la tarjeta, así que la próxima vez vuelve a 0.
let pitchBase = 0;
function paintPitchUI() {
  const lbl = q('#tp-pitch-val');
  if (!lbl) return;
  const shown = currentPitch - pitchBase;
  lbl.textContent = shown > 0 ? '+' + shown : String(shown);
  lbl.title = shown
    ? `Movida ${shown > 0 ? '+' : ''}${shown} semitono(s) desde que la abriste · doble clic: volver`
    : 'En el tono de la tarjeta · doble clic: volver aquí';
  const shifted = shown !== 0;
  lbl.classList.toggle('shifted', shifted);
  // Borde del grupo también se tinta para feedback visible aun sin mirar
  // el número.
  const group = lbl.closest('.tp-pitch-group');
  if (group) group.classList.toggle('shifted', shifted);
}

// Asegura un AudioContext antes de crear cualquier nodo. Si el host inyectó
// deps.getSharedCtx (el contexto del SynthEngine), lo REUSAMOS: un solo hilo
// de audio para Pads+Pista en vez de dos. La Pista conserva su camino "crudo"
// (su cadena conecta directo a ctx.destination, sin pasar por el limiter
// maximizador del engine, que es una cadena de nodos, no el destino).
function ensureAudioCtx() {
  if (audioCtx) return audioCtx;
  const shared = typeof deps.getSharedCtx === 'function' ? deps.getSharedCtx() : null;
  if (shared) { audioCtx = shared; return audioCtx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { audioCtx = new AC({ latencyHint: audioLatencyHint() }); } catch (_) { audioCtx = null; }
  if (audioCtx) { forceStereoOutput(audioCtx); registerAudioContext(audioCtx); }
  return audioCtx;
}

// Salida de la Pista. Normal: al bus principal. Con la salida dividida
// (audio/splitOut.js) una SECUENCIA ya trae click y guía a la izquierda y la
// banda a la derecha: la izquierda va al canal del click y la derecha a la mezcla
// (que sale por la derecha). El original va entero a la mezcla.
let seqSplit = null;
function routeTrackOut() {
  if (!trackMasterGain || !audioCtx) return;
  try { trackMasterGain.disconnect(); } catch (_) {}
  if (seqSplit) { try { seqSplit.disconnect(); } catch (_) {} seqSplit = null; }
  if (splitActive(audioCtx) && currentType === 'sequence') {
    seqSplit = audioCtx.createChannelSplitter(2);
    trackMasterGain.connect(seqSplit);
    seqSplit.connect(splitLeft(audioCtx), 0);
    seqSplit.connect(mainBusInput(audioCtx), 1);
  } else {
    trackMasterGain.connect(mainBusInput(audioCtx));
  }
  // Los in-ears (3-4) leen la misma ganancia: se vuelve a registrar tras desconectar.
  try { registerInEarSource(audioCtx, 'track', trackMasterGain); } catch (_) {}
}
if (typeof window !== 'undefined') window.addEventListener('livepads:audio-routing', () => routeTrackOut());

// Inserta makeup → limiter → panner entre la fuente (audio.output) y el destino.
// audio.output es el nodo de ganancia de PitchAudio; el makeup nivela la Pista
// con los demás canales y el limiter la protege de saturar. El pan no afecta el
// volumen.
function connectPanGraph() {
  if (!audio || !audioCtx) return;
  try {
    makeupNode = audioCtx.createGain();
    makeupNode.gain.value = TRACK_MAKEUP;
    normNode = audioCtx.createGain();
    normNode.gain.value = 1;

    // Limitador de seguridad: solo actúa en los picos que el makeup empuja
    // por encima de ~-1 dB, así sube el cuerpo de la Pista sin clipear.
    trackLimiter = audioCtx.createDynamicsCompressor();
    trackLimiter.threshold.value = -1;
    trackLimiter.knee.value = 0;
    trackLimiter.ratio.value = 20;
    trackLimiter.attack.value = 0.003;
    trackLimiter.release.value = 0.1;

    // Paneo REAL (aísla canales). Con StereoPannerNode, panear la secuencia a
    // la derecha PLEGABA el canal izquierdo encima → el click grabado en ese
    // canal se oía también en el oído derecho. Ver audio/truePan.js.
    pannerNode = createTruePan(audioCtx);
    const panEl = els.panSlider;
    pannerNode.setPan(panEl ? (parseFloat(panEl.value) || 0) / 100 : 0);

    // Ganancia maestra de la Pista: el fader/mute "Maestro" del mixer la controla
    // (con el valor recordado, para que un master bajo siga aplicando tras recargar).
    trackMasterGain = audioCtx.createGain();
    trackMasterGain.gain.value = trackMasterVol;

    audio.output.connect(makeupNode);
    makeupNode.connect(normNode);
    // Canal izquierdo aparte (en las secuencias lleva el click y la guía hablada): permite
    // callar una palabra de la guía grabada cuando el arreglo en vivo cambia de sección.
    const split = audioCtx.createChannelSplitter(2), merge = audioCtx.createChannelMerger(2);
    leftGain = audioCtx.createGain();
    normNode.connect(split);
    // Masterizado automático: graves / barro / brillo por canal (audio/autoMasterCore.js).
    // En las secuencias el canal izquierdo (click y guía) se queda plano.
    eqL = makeEq(audioCtx); eqR = makeEq(audioCtx);
    split.connect(leftGain, 0); leftGain.connect(eqL.input); eqL.output.connect(merge, 0, 0);
    split.connect(eqR.input, 1); eqR.output.connect(merge, 0, 1);
    merge.connect(trackLimiter);
    trackLimiter.connect(pannerNode.input);
    pannerNode.output.connect(trackMasterGain);
    routeTrackOut();   // bus principal (audio/mainBus.js) o salida dividida
    registerInEarSource(audioCtx, 'track', trackMasterGain);   // también a los in-ears (3-4), a su volumen
  } catch (e) {
    console.warn('Track pan graph unavailable:', e);
    pannerNode = null;
    makeupNode = null;
    normNode = null;
    trackLimiter = null;
    trackMasterGain = null;
  }
}

// Volumen igualado: cuando la pista termina de decodificarse se mide (una vez por pista, con caché)
// y el nodo de nivelado la lleva al nivel común. Desactivado → ganancia 1.
function applyLoudness() {
  const a = audio, node = normNode, song = currentSong, type = currentType;
  if (!a || !node || !audioCtx) return;
  const set = () => {
    if (audio !== a || normNode !== node) return;
    let g = 1;
    if (normalizeOn() && a.buffer) {
      const id = `${(song && (song.id || song.title)) || 'pista'}.${type || ''}.${Math.round(a.buffer.duration)}`;
      try { g = gainFor(bufferLoudness(id, a.buffer), type); } catch (_) { g = 1; }
    }
    try { node.gain.setTargetAtTime(g, audioCtx.currentTime, 0.05); } catch (_) { node.gain.value = g; }
  };
  if (a.buffer) set(); else a.addEventListener('loadedmetadata', set, { once: true });
}
window.addEventListener('livepads:normalize', () => applyLoudness());

// ── Masterizado automático ─────────────────────────────────────────────────
let eqL = null, eqR = null;
function makeEq(ctx) {
  const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120; low.gain.value = 0;
  const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 350; mud.Q.value = 1; mud.gain.value = 0;
  const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6000; high.gain.value = 0;
  low.connect(mud); mud.connect(high);
  return { input: low, output: high, low, mud, high };
}
function setEq(eq, g) {
  if (!eq || !audioCtx) return;
  const t = audioCtx.currentTime;
  for (const k of ['low', 'mud', 'high']) { try { eq[k].gain.setTargetAtTime(g[k] || 0, t, 0.08); } catch (_) { eq[k].gain.value = g[k] || 0; } }
}
/** Correcciones del masterizado de la pista cargada ({ low, mud, high } en dB) o null. */
export const getTrackMaster = () => (eqR ? { low: eqR.low.gain.value, mud: eqR.mud.gain.value, high: eqR.high.gain.value } : null);
function applyMaster() {
  const a = audio, song = currentSong, type = currentType, L = eqL, R = eqR;
  if (!a || !L || !R) return;
  const set = () => {
    if (audio !== a || eqL !== L) return;
    const flat = { low: 0, mud: 0, high: 0 };
    if (!autoMasterOn() || !a.buffer) { setEq(L, flat); setEq(R, flat); return; }
    const id = `${(song && (song.id || song.title)) || 'pista'}.${type || ''}.${Math.round(a.buffer.duration)}`;
    let g = flat;
    try { g = bufferMaster(id, a.buffer, type === 'sequence'); } catch (_) {}
    setEq(R, g);
    setEq(L, type === 'sequence' ? flat : g);
  };
  if (a.buffer) set(); else a.addEventListener('loadedmetadata', set, { once: true });
}
window.addEventListener('livepads:automaster', () => applyMaster());

const TRACK_SWITCH_FADE_S = 0.14;  // fade-out al cambiar de canción (evita el corte/click seco)

// Libera la fuente actual y el panner para que la siguiente carga arranque limpia.
// Si la pista estaba SONANDO, hace un fade-out corto antes de desconectar: la
// siguiente carga arranca de inmediato, así el viejo se desvanece mientras el
// nuevo entra (mini-crossfade) en vez de cortar en seco.
export function cleanupTrackAudio() {
  try { window.dispatchEvent(new CustomEvent('livepads:track-cleared')); } catch (_) {}
  if (!audio) return;
  const old = audio;
  const oldMakeup = makeupNode, oldNorm = normNode, oldLimiter = trackLimiter, oldPanner = pannerNode, oldMaster = trackMasterGain;
  // Liberamos las referencias del módulo YA, para que la próxima carga cree su
  // propio grafo y los dos puedan sonar a la vez durante el fade.
  audio = null; makeupNode = null; normNode = null; trackLimiter = null; pannerNode = null; trackMasterGain = null; eqL = null; eqR = null;

  const dispose = () => {
    try { old.output && old.output.disconnect(); } catch (e) {}
    [oldMakeup, oldNorm, oldLimiter, oldPanner, oldMaster].forEach(n => { try { n && n.disconnect(); } catch (e) {} });
    try { old.pause(); old.src = ''; old.onerror = null; old.ontimeupdate = null; old.onended = null; } catch (e) {}
  };

  const g = old.output && old.output.gain;
  if (!old.paused && g && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0.0001, now + TRACK_SWITCH_FADE_S);
    } catch (e) {}
    setTimeout(dispose, TRACK_SWITCH_FADE_S * 1000 + 40);
  } else {
    dispose();
  }
}

// Abre el selector de archivo, copia/asigna el audio a la canción y lo reproduce.
// Reutilizado tanto al asignar un slot vacío como al REASIGNAR uno cuyo archivo
// falta o se movió (ver el manejo de onerror en startTrackPlayback).
function pickAssignAndPlay(song, type) {
  if (window.electronAPI && window.electronAPI.openAudioFile) {
    window.electronAPI.openAudioFile().then(async (file) => {
      if (file && file.path) {
        const newPath = await window.electronAPI.assignAudioFile({ sourcePath: file.path, type });
        if (!song.audio) song.audio = {};
        song.audio[type] = newPath;
        deps.onAudioPathAssigned(song, type, newPath);
        startTrackPlayback(newPath, song.title, type);
      }
    });
  } else {
    const input = q('#tp-file-input');
    if (!input) return;
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (file) startTrackPlayback(URL.createObjectURL(file), song.title, type);
      input.value = '';
    };
    input.click();
  }
}

export function loadAndPlayTrack(song, type) {
  cleanupTrackAudio();
  currentSong = song;
  const path = (song.audio && song.audio[type]) ? song.audio[type] : null;

  if (!path) {
    // Song has no audio yet for this slot — let the user pick a file.
    pickAssignAndPlay(song, type);
  } else {
    startTrackPlayback(path, song.title, type);
  }
}

async function resolvePlayableUrl(url) {
  if (!url || typeof url !== 'string') return url;

  // NUBE (navegador): las pistas viven en R2, no en disco. Sin esto la URL
  // livepads:// salía intacta (está en la lista de "ya resueltas" de abajo,
  // pensada para Electron) y el <audio> fallaba SIEMPRE con "Audio no
  // encontrado", aunque el archivo estuviera descargado en la caché.
  // En Electron __cloudResolve no existe → no cambia nada.
  if (window.__cloudResolve && /^livepads:\/\//i.test(url)) {
    try { return await window.__cloudResolve(url); } catch (_) { return url; }
  }
  // Old paths sometimes wrote '../assets/...' — normalize.
  let safeUrl = url.replace('../assets/', 'assets/');

  const needsResolve = (!safeUrl.startsWith('blob:') &&
                       !safeUrl.startsWith('http') &&
                       !safeUrl.startsWith('file:') &&
                       !safeUrl.startsWith('livepads://'))
                       || safeUrl.includes('/livepads/');

  if (needsResolve) {
    if (window.electronAPI && window.electronAPI.getAbsolutePath) {
      try {
        const absPath = await window.electronAPI.getAbsolutePath(safeUrl);
        const fileUrl = 'file:///' + absPath.replace(/\\/g, '/');
        safeUrl = encodeURI(fileUrl).replace(/#/g, '%23').replace(/\?/g, '%3F');
      } catch (e) {
        console.error('Error resolving absolute path:', e);
      }
    } else {
      safeUrl = encodeURI(url).replace(/#/g, '%23').replace(/\?/g, '%3F');
      if (!safeUrl.startsWith('./') && !safeUrl.startsWith('/')) safeUrl = './' + safeUrl;
    }
  }
  return safeUrl;
}

const PLAY_ICON  = '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><polygon points="5,3 19,12 5,21"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';

// Fija el icono del botón Play a un estado dado (reproduciendo → pausa, si no →
// play). Exportado para que app.js lo pinte según la FUENTE: en Click el estado
// lo da el metrónomo (no hay pista de audio que emita eventos).
export function setPlayBtnIcon(playing) {
  const btn = q('#tp-play-btn');
  if (!btn) return;
  btn.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
  btn.style.transform = playing ? 'scale(0.96)' : 'scale(1)';
}

// Pinta el icono según el estado REAL de la PISTA (secuencia/original). Lo usan
// los eventos play/pause/ended del audio y el toggle directo. Además notifica a
// app.js (onPlayState) para reflejar el botón "solo secuencia".
function paintPlayBtn() {
  setPlayBtnIcon(!!(audio && !audio.paused));
  try { deps.onPlayState && deps.onPlayState(); } catch (e) {}
}

function formatTime(seconds) {
  // !isFinite covers both NaN (no metadata yet) and Infinity (streams whose
  // length the decoder can't determine) so we never render "Infinity:NaN".
  if (!isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Pinta el "tiempo restante" (-m:ss) — lo que el director mira para anticipar el
// final. cur/dur en segundos.
function setRemaining(cur, dur) {
  const el = els.timeRemain;
  if (!el) return;
  const remain = (isFinite(dur) && dur > 0) ? Math.max(0, dur - cur) : 0;
  el.textContent = '-' + formatTime(remain);
}

// DOM element refs are cached lazily — populated on first track playback and
// reused across all subsequent renders so ontimeupdate (firing ~4×/sec)
// doesn't hit querySelector on every tick.
const els = {};
function cacheTrackPlayerEls() {
  if (els.cached) return;
  els.title    = q('#tp-title');
  els.timeCur  = q('#tp-time-current');
  els.timeTot  = q('#tp-time-total');
  els.timeRemain = q('#tp-time-remain');
  els.progress = q('#tp-progress');
  els.playBtn  = q('#tp-play-btn');
  els.stopBtn  = q('#tp-stop-btn');
  els.restartBtn = q('#tp-restart-btn');
  els.loopBtn  = q('#tp-loop-btn');
  els.closeBtn = q('#tp-close-btn');
  els.volSlider = q('#tp-vol');
  els.panSlider = q('#tp-pan');
  els.panVal   = q('#tp-pan-val');
  els.cached = true;
}

async function startTrackPlayback(url, title, type) {
  const safeUrl = await resolvePlayableUrl(url);
  cacheTrackPlayerEls();

  // PitchAudio: fuente Web Audio con desplazamiento de tono (SoundTouchJS).
  // Requiere el audioCtx creado de antemano (a diferencia del flujo anterior
  // basado en HTMLAudioElement + createMediaElementSource lazy).
  if (!ensureAudioCtx()) { console.warn('Web Audio no disponible'); return; }
  audio = new PitchAudio(audioCtx);
  // Restaurar tono guardado en la canción (si lo hay) antes de cargar el audio.
  {
    let manual = Number((currentSong && currentSong.audio && currentSong.audio.pitch) || 0) || 0;
    const shift = keyShiftFor(currentSong);
    // Paso al transporte automático (1.0.275): antes el tono del servicio no movía
    // el audio y había quien lo compensaba a mano con ▼ ▲. Si lo guardado es
    // EXACTAMENTE el transporte del servicio, era esa compensación: se pone a 0
    // (una sola vez por canción) para no transportar el doble.
    if (currentSong && currentSong.audio && !currentSong.audio.pitchAuto) {
      if (manual !== 0 && manual === shift) {
        manual = 0;
        currentSong.audio.pitch = 0;
      }
      currentSong.audio.pitchAuto = true;
      if (typeof deps.persistSong === 'function') { try { deps.persistSong(currentSong); } catch (_) {} }
    }
    // Tono ligado: el tono de la tarjeta manda. Un ajuste manual guardado que no
    // está reflejado en la tarjeta (restos de antes del tono ligado, o de ▼ ▲ con
    // el 🔗 apagado) se descarta: la canción suena en el tono que dice la tarjeta.
    if (currentSong && isKeyLinked()) {
      if (!currentSong.audio) currentSong.audio = {};
      const r = reconcileLinkedPitch(currentSong.audio);
      if (r.changed) {
        manual = r.pitch;
        currentSong.audio.pitch = r.pitch;
        currentSong.audio.keyPitch = r.keyPitch;
        if (typeof deps.persistSong === 'function') { try { deps.persistSong(currentSong); } catch (_) {} }
      }
    }
    currentPitch = Math.max(-12, Math.min(12, shift + manual));
    pitchBase = currentPitch;   // al abrir, el contador marca 0
  }
  liveOffset = 0;
  audio.pitchSemitones = currentPitch;
  audio.src = safeUrl;
  currentType = type;
  connectPanGraph();
  applyLoudness();
  applyMaster();
  paintPitchUI();
  // El pad sigue al tono real del audio (incluido el transporte del servicio).
  if (typeof deps.onPitchChange === 'function') { try { deps.onPitchChange(currentPitch, currentSong); } catch (_) {} }
  // La onda con secciones (ui/seqWaveform.js) escucha este evento.
  try { window.dispatchEvent(new CustomEvent('livepads:track-loaded', { detail: { audio, song: currentSong, type } })); } catch (_) {}

  // The pan graph routes audio through the context, so a suspended context
  // means silence. Resume on every play start, whatever triggered it
  // (manual button, master transport, auto-advance).
  audio.addEventListener('play', () => {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  });

  audio.onerror = async (e) => {
    console.error('Error loading audio:', safeUrl, e);
    if (els.title) els.title.textContent = 'Audio no encontrado';
    setHasTrack(false);
    // El archivo falta/se movió/está dañado: ofrecer REASIGNAR aquí mismo en vez
    // de mandar al usuario a editar la canción. La canción + slot ya los tenemos.
    const song = currentSong;
    const slot = type === 'sequence' ? 'la secuencia' : 'el original';
    // En el navegador no hay disco donde reasignar: si falla, es que ese
    // archivo aún no está subido a la nube. Se dice eso y no se ofrece un
    // botón que aquí no puede hacer nada.
    if (window.__cloudResolve) {
      await confirmDialogAsync({
        title: 'Audio no disponible en la nube',
        message: `“${title}” no tiene ${slot} subida a la nube todavía.\n\nAbre LivePads en la PC donde está el archivo y usa Sincronizar → Subir audio; luego vuelve a entrar aquí.`,
        confirmLabel: 'Entendido',
        cancelLabel: null,
        danger: false,
      });
      return;
    }
    const ok = await confirmDialogAsync({
      title: 'Audio no encontrado',
      message: `No se pudo cargar ${slot} de “${title}”. El archivo puede faltar, haberse movido o estar dañado.\n\n¿Reasignar el archivo ahora?`,
      confirmLabel: 'Reasignar…',
      danger: false,
    });
    if (ok && song) pickAssignAndPlay(song, type);
  };

  if (els.title) els.title.textContent = title + (type === 'sequence' ? ' (Secuencia)' : ' (Original)');
  setHasTrack(true);

  // El icono SIEMPRE refleja el estado real, aunque play/pause venga por otra
  // vía (fin de pista, auto-avance, atajos): así no queda "pegado". Incluye
  // 'ended' (fin natural de la pista) para volver al triángulo de play.
  audio.addEventListener('play', paintPlayBtn);
  audio.addEventListener('pause', paintPlayBtn);
  audio.addEventListener('ended', paintPlayBtn);

  // El botón #tp-play-btn se cablea UNA sola vez en bindTrackPlayerControls
  // (delega en la lógica de "play según fuente" de app.js). Aquí solo dejamos
  // que el icono siga el estado real vía los eventos play/pause de arriba.

  // Pause (keeps the playhead where it is). Returning to the start is the
  // restart button's job now.
  if (els.stopBtn) els.stopBtn.onclick = () => {
    audio.pause();
    paintPlayBtn();
  };

  // Restart: jump back to the start while preserving the play/pause state —
  // if it was playing it keeps playing from 0, distinct from Stop (which
  // halts and resets).
  if (els.restartBtn) els.restartBtn.onclick = () => {
    const wasPlaying = !audio.paused;
    audio.currentTime = 0;
    if (wasPlaying) {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      audio.play();
    }
    paintPlayBtn();
    if (els.progress) { els.progress.value = 0; deps.syncSlider(els.progress); }
    if (els.timeCur) els.timeCur.textContent = '0:00';
  };

  // The freshly loaded track inherits the persistent loop mode. The button
  // itself is wired once in bindTrackPlayerControls().
  audio.loop = loopEnabled;

  // Capture refs locally to skip repeated property access on hot path.
  const { timeCur, timeTot, progress } = els;
  const syncSlider = deps.syncSlider;

  audio.ontimeupdate = () => {
    // While the user is scrubbing, the progress bar + time label reflect the
    // drag target, not the (still-old) playhead — don't overwrite them.
    if (isScrubbing) return;
    if (timeCur) timeCur.textContent = formatTime(audio.currentTime);
    if (audio.duration) {
      if (timeTot) timeTot.textContent = formatTime(audio.duration);
      setRemaining(audio.currentTime, audio.duration);
      if (progress) {
        progress.value = (audio.currentTime / audio.duration) * 100;
        syncSlider(progress);
      }
    }
  };

  // Some encodings (notably VBR MP3 served without a Content-Length) report
  // duration === Infinity until the decoder scans to the end. Nudge it: seek
  // far past the end so the browser computes the real duration, then snap
  // (The old Infinity-duration "seek to the end and back" hack was removed: it
  // fought with playback and caused the track to jump back to 0 mid-song. With
  // the livepads:// protocol now honouring byte ranges, the media element gets
  // the real duration on its own and can seek normally.)

  // Stamp the duration onto the song + the readout once it's known. The
  // service-list total-time estimate (updateServiceMeta) sums these so the
  // user sees a real ETA instead of a 4-min heuristic per song.
  const stampDuration = () => {
    if (!isFinite(audio.duration) || audio.duration <= 0) return;
    if (timeTot) timeTot.textContent = formatTime(audio.duration);
    setRemaining(audio.currentTime || 0, audio.duration);
    if (currentSong && (!currentSong.durationSec || currentSong.durationSec !== Math.round(audio.duration))) {
      currentSong.durationSec = Math.round(audio.duration);
      if (typeof deps.onDurationDiscovered === 'function') {
        deps.onDurationDiscovered(currentSong);
      }
    }
  };
  audio.addEventListener('loadedmetadata', stampDuration);
  audio.addEventListener('durationchange', stampDuration);

  if (els.volSlider) audio.volume = els.volSlider.value / 100;

  if (els.closeBtn) els.closeBtn.onclick = () => {
    cleanupTrackAudio();
    if (els.title)    els.title.textContent = EMPTY_TITLE;
    setHasTrack(false);
    if (els.timeCur)  els.timeCur.textContent = '0:00';
    if (els.timeTot)  els.timeTot.textContent = '0:00';
    if (els.progress) { els.progress.value = 0; deps.syncSlider(els.progress); }
    if (els.playBtn)  els.playBtn.innerHTML = PLAY_ICON;
  };

  audio.onended = () => {
    paintPlayBtn();
    if (els.progress) { els.progress.value = 0; deps.syncSlider(els.progress); }
    if (els.timeCur)  els.timeCur.textContent = '0:00';
    if (deps.onTrackEnded) deps.onTrackEnded();
  };

  paintPlayBtn();
}

function paintLoopBtn(btn, on) {
  btn.classList.toggle('active', on);
  btn.title = on ? 'Repetir: activado' : 'Repetir (Loop)';
}

// Wire the volume slider and seek bar once at boot.
export function bindTrackPlayerControls() {
  // Play/Pause: cableado UNA vez. Delega en app.js (play según la fuente
  // seleccionada: secuencia/original = solo esa pista; click = metro + pad).
  const playBtn = q('#tp-play-btn');
  if (playBtn) playBtn.onclick = () => deps.onPlayPauseButton();

  const tpVolSlider = q('#tp-vol');
  const tpVolVal = q('#tp-vol-val');
  if (tpVolSlider && tpVolVal) {
    tpVolSlider.oninput = (e) => {
      if (audio) audio.volume = e.target.value / 100;
      tpVolVal.textContent = e.target.value + '%';
      deps.syncSlider(e.target);
    };
    deps.syncSlider(tpVolSlider);
  }

  // Loop/repeat toggle — wired once. Works with or without a track loaded;
  // a track applies the mode on load (see startTrackPlayback).
  const tpLoopBtn = q('#tp-loop-btn');
  if (tpLoopBtn) {
    paintLoopBtn(tpLoopBtn, loopEnabled);
    tpLoopBtn.onclick = () => {
      loopEnabled = !loopEnabled;
      if (audio) audio.loop = loopEnabled;
      paintLoopBtn(tpLoopBtn, loopEnabled);
    };
  }

  const tpPanSlider = q('#tp-pan');
  const tpPanVal = q('#tp-pan-val');
  if (tpPanSlider && tpPanVal) {
    tpPanSlider.oninput = (e) => {
      const v = parseFloat(e.target.value) || 0;
      if (pannerNode) pannerNode.setPan(v / 100);
      tpPanVal.textContent = panShort(v);
      syncPanSlider(e.target);
    };
    syncPanSlider(tpPanSlider);
  }

  const tpProgress = q('#tp-progress');
  if (tpProgress) {
    // oninput fires continuously during a drag — only give visual feedback
    // (fill + time preview). Committing audio.currentTime here would rebuild
    // the SoundTouch pipeline dozens of times/sec and break playback.
    tpProgress.oninput = (e) => {
      isScrubbing = true;
      deps.syncSlider(e.target);
      if (audio && isFinite(audio.duration)) {
        const t = (e.target.value / 100) * audio.duration;
        const tc = q('#tp-time-current');
        if (tc) tc.textContent = formatTime(t);
        setRemaining(t, audio.duration); // el restante también sigue el arrastre
      }
    };
    // onchange fires once, on drag-release (or click / keyboard) — this is where
    // the real seek happens, so the shifter is rebuilt a single time.
    tpProgress.onchange = (e) => {
      if (audio && isFinite(audio.duration)) {
        audio.currentTime = (e.target.value / 100) * audio.duration;
      }
      isScrubbing = false;
      deps.syncSlider(e.target);
    };
    deps.syncSlider(tpProgress);
  }

  // Pitch (tono): ±1 semitono sin alterar el tempo (SoundTouchJS).
  const tpPitchUp = q('#tp-pitch-up');
  const tpPitchDown = q('#tp-pitch-down');
  const tpPitchReset = q('#tp-pitch-val');
  // Ajuste A MANO (▼ ▲, doble clic, MIDI): con «Tono ligado», app.js mueve también
  // el tono de la tarjeta y los acordes de la letra (deps.onManualPitchStep).
  const manualPitch = (target) => {
    const prev = currentPitch;
    setTrackPitch(target);
    const d = currentPitch - prev;
    if (d && currentSong && typeof deps.onManualPitchStep === 'function') {
      try { deps.onManualPitchStep(currentSong, d); } catch (e) { console.warn('[trackPlayer] tono ligado:', e); }
    }
  };
  if (tpPitchUp)   tpPitchUp.onclick   = () => manualPitch(currentPitch + 1);
  if (tpPitchDown) tpPitchDown.onclick = () => manualPitch(currentPitch - 1);
  // Doble-clic en el contador para resetear a 0.
  // Doble clic: volver a como estaba al abrirla (el tono de su tarjeta).
  if (tpPitchReset) tpPitchReset.ondblclick = () => manualPitch(pitchBase);
  // 🔗 Tono ligado: encadena tarjeta + pad + acordes de la letra + audio.
  const tpLink = q('#tp-pitch-link');
  const paintLink = () => {
    if (!tpLink) return;
    const on = isKeyLinked();
    tpLink.classList.toggle('on', on);
    tpLink.setAttribute('aria-pressed', on ? 'true' : 'false');
    tpLink.title = on
      ? 'Tono ligado: ▼ ▲ mueve también el tono de la canción y los acordes de la letra (en el Servicio, el tono del día). Clic para desligar.'
      : 'Tono desligado: ▼ ▲ solo transporta el audio y el pad; el tono y la letra no cambian. Clic para ligar.';
  };
  if (tpLink) tpLink.onclick = () => {
    setKeyLinked(!isKeyLinked()); paintLink();
    // Al volver a ligar, lo que suena AHORA queda como el tono de la tarjeta: el
    // ajuste hecho con el 🔗 apagado pasa a formar parte del tono ligado (sin
    // semitonos sueltos). Para dejar una canción limpia: 🔗 apagado → 0 → 🔗.
    if (isKeyLinked() && currentSong) {
      if (!currentSong.audio) currentSong.audio = {};
      currentSong.audio.keyPitch = Number(currentSong.audio.pitch) || 0;
      currentSong.audio.keyPitchSet = true;
      if (typeof deps.persistSong === 'function') { try { deps.persistSong(currentSong); } catch (_) {} }
      if (typeof deps.onKeyLinkAdopted === 'function') { try { deps.onKeyLinkAdopted(currentSong); } catch (_) {} }
    }
  };
  paintLink();
  paintPitchUI();
}

// Used by master play/stop logic for the "Sin pista seleccionada" reset.
export function clearTrackUI() {
  cleanupTrackAudio();
  // Sin pista = sin transposición que mostrar. Reseteamos el contador a 0 para
  // que NO arrastre el ±N de la canción anterior (la transposición es por
  // canción; una sin pista cargada no hereda la de otra).
  currentPitch = 0; pitchBase = 0;
  paintPitchUI();
  const tt = q('#tp-title'); if (tt) tt.textContent = 'Sin pista seleccionada';
  const tc = q('#tp-time-current'); if (tc) tc.textContent = '0:00';
  const tot = q('#tp-time-total'); if (tot) tot.textContent = '0:00';
  const rem = q('#tp-time-remain'); if (rem) rem.textContent = '-0:00';
  const prog = q('#tp-progress'); if (prog) prog.value = 0;
  const playBtn = q('#tp-play-btn');
  if (playBtn) playBtn.innerHTML = PLAY_ICON;
}

// Toggle de BAJO NIVEL de la pista cargada (reproduce/pausa el AudioElement).
// Separado del onclick del botón para que las decisiones de "qué reproducir"
// (play según fuente, solo-secuencia) vivan en app.js sin bucles de click.
export function toggleTrackAudio() {
  if (!audio) return false;
  if (audio.paused) {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    audio.play();
  } else {
    audio.pause();
  }
  paintPlayBtn();   // refresco inmediato, sin depender del timing del evento
  return true;
}

// Toggle programático usado por la lógica maestra de play/stop. Antes hacía
// btn.click(); ahora togglea el audio directo (el botón delega en app.js).
export function clickPlayPause() {
  toggleTrackAudio();
}

/** Lee y decodifica ya la pista `type` de una canción (la siguiente de un medley) para que abra al instante. */
export async function preloadTrack(song, type) {
  const path = song && song.audio && song.audio[type];
  if (!path || !ensureAudioCtx()) return false;
  try { preloadAudio(audioCtx, await resolvePlayableUrl(path)); return true; } catch (_) { return false; }
}


/** Calla el canal izquierdo de la pista entre dos instantes de la pista (s): la guía grabada. */
export function muteTrackLeft(fromMedia, toMedia) {
  if (!leftGain || !audioCtx || !audio) return;
  const rate = audio.playbackRate || 1, now = audioCtx.currentTime, pos = audio.currentTime || 0;
  const a = now + Math.max(0, (fromMedia - pos) / rate), b = now + Math.max(0, (toMedia - pos) / rate);
  if (b <= a) return;
  const g = leftGain.gain;
  try {
    g.setTargetAtTime(0, a, 0.008);
    g.setTargetAtTime(1, b, 0.015);
  } catch (_) {}
}
